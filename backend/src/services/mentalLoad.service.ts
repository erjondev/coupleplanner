/**
 * Logique métier de la charge mentale : calcul des champs dérivés
 * (échéance effective, retard, alerte imminente, stock bas) et règles de
 * validation d'un item selon son type.
 *
 * Les champs dérivés ne sont PAS stockés : ils sont recalculés à la lecture,
 * ce qui évite tout cron/background job.
 */
import { MentalLoadItemTypeValue, TaskStatusValue } from '../lib/enums';

export interface MentalLoadItemRow {
  id: string;
  coupleId: string;
  category: string;
  type: string;
  title: string;
  description: string | null;
  frequencyDays: number | null;
  dueDate: Date | null;
  remindBeforeDays: number | null;
  renewEveryDays: number | null;
  quantity: number | null;
  threshold: number | null;
  fullQuantity: number | null;
  unit: string | null;
  ownerId: string | null;
  status: string;
  lastDoneAt: Date | null;
  nextDueAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DerivedItem extends MentalLoadItemRow {
  /** Échéance effective du cycle courant (RECURRING -> nextDueAt, sinon dueDate). */
  dueAt: Date | null;
  isOverdue: boolean;
  isDueSoon: boolean;
  isLowStock: boolean;
  isOutOfStock: boolean;
  owner: { id: string; name: string } | null;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Fréquence effective d'un item récurrent (7 jours par défaut). */
export function effectiveFrequencyDays(item: { frequencyDays: number | null }): number {
  return item.frequencyDays && item.frequencyDays > 0 ? item.frequencyDays : 7;
}

/** Fenêtre d'alerte effective (1 jour pour les récurrents, 30 pour les échéances). */
export function effectiveRemindBeforeDays(item: {
  type: string;
  remindBeforeDays: number | null;
}): number {
  if (item.remindBeforeDays && item.remindBeforeDays > 0) return item.remindBeforeDays;
  return item.type === 'DEADLINE' ? 30 : 1;
}

/** Seuil de stock effectif (1 par défaut). */
export function effectiveThreshold(item: { threshold: number | null }): number {
  return item.threshold != null && item.threshold >= 0 ? item.threshold : 1;
}

/** Quantité cible au réapprovisionnement. */
export function effectiveFullQuantity(item: {
  fullQuantity: number | null;
  threshold: number | null;
}): number {
  if (item.fullQuantity && item.fullQuantity > 0) return item.fullQuantity;
  return effectiveThreshold(item) * 3;
}

/**
 * Calcule les champs dérivés d'un item à la date `now`.
 *
 * Règles :
 *  - RECURRING : la validation repousse nextDueAt (lastDoneAt + fréquence), donc
 *    « en retard » = now > nextDueAt, indépendamment du statut.
 *  - DEADLINE / ONE_OFF avec dueDate : « en retard » = now > dueDate ET statut
 *    != DONE (une échéance ponctuelle validée ne repasse pas en retard).
 *  - « à venir » = dans la fenêtre d'alerte (remindBeforeDays) sans être en retard.
 *  - STOCK : stock bas = quantity <= threshold ; rupture = quantity <= 0.
 */
export function deriveItem<T extends MentalLoadItemRow>(
  item: T,
  owner: { id: string; name: string } | null,
  now = new Date()
): DerivedItem {
  const type = item.type as MentalLoadItemTypeValue;
  const dueAt = type === 'RECURRING' ? item.nextDueAt : item.dueDate;

  let isOverdue = false;
  let isDueSoon = false;
  if (dueAt) {
    if (type === 'RECURRING') {
      isOverdue = now > dueAt;
    } else {
      isOverdue = now > dueAt && item.status !== 'DONE';
    }
    if (!isOverdue) {
      isDueSoon = now >= addDays(dueAt, -effectiveRemindBeforeDays(item));
    }
  }

  const isLowStock =
    type === 'STOCK' && item.quantity != null && item.quantity <= effectiveThreshold(item);
  const isOutOfStock = type === 'STOCK' && item.quantity != null && item.quantity <= 0;

  return {
    ...item,
    dueAt,
    isOverdue,
    isDueSoon,
    isLowStock,
    isOutOfStock,
    owner,
  };
}

/**
 * Prochaine échéance d'un item récurrent après validation à `now`.
 */
export function nextDueAfterCompletion(item: { frequencyDays: number | null }, now: Date): Date {
  return addDays(now, effectiveFrequencyDays(item));
}

/**
 * Données de mise à jour à appliquer quand on « valide » (fait) un item,
 * selon son type. Renvoie le patch Prisma partiel.
 */
export function completionPatch(
  item: MentalLoadItemRow,
  now = new Date()
): {
  status: TaskStatusValue;
  lastDoneAt: Date;
  nextDueAt?: Date | null;
  dueDate?: Date;
  quantity?: number;
} {
  const type = item.type as MentalLoadItemTypeValue;
  const base = { lastDoneAt: now };

  switch (type) {
    case 'RECURRING':
      return { ...base, status: 'DONE', nextDueAt: nextDueAfterCompletion(item, now) };
    case 'STOCK':
      // « Valider » un stock = réapprovisionner au niveau cible.
      return { ...base, status: 'DONE', quantity: effectiveFullQuantity(item) };
    case 'DEADLINE': {
      // Échéance renouvelable : on repousse la date butoir depuis l'ancienne
      // échéance (rythme calendaire conservé) et on rouvre le cycle.
      if (item.renewEveryDays && item.renewEveryDays > 0 && item.dueDate) {
        return {
          ...base,
          status: 'TODO',
          dueDate: addDays(item.dueDate, item.renewEveryDays),
        };
      }
      // Échéance ponctuelle : validée définitivement.
      return { ...base, status: 'DONE' };
    }
    case 'ONE_OFF':
    default:
      return { ...base, status: 'DONE' };
  }
}
