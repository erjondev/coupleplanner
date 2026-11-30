/**
 * Métadonnées d'affichage de la charge mentale (catégories, types) et
 * helpers de formatage (fréquence, échéance, retard).
 */
import { Ionicons } from '@expo/vector-icons';
import {
  MentalLoadCategory,
  MentalLoadItem,
  MentalLoadItemType,
} from '../types';

export type IconName = keyof typeof Ionicons.glyphMap;

export const CATEGORY_META: Record<
  MentalLoadCategory,
  { label: string; icon: IconName; color: string }
> = {
  FOOD: { label: 'Alimentation & courses / Cuisine', icon: 'cart', color: '#E67E22' },
  HYGIENE: { label: 'Hygiène & santé', icon: 'medical', color: '#3498DB' },
  HOME: { label: 'Ménage & logement', icon: 'home', color: '#9B59B6' },
  ADMIN: { label: 'Administratif & financier', icon: 'document-text', color: '#5D6D7E' },
  SOCIAL: { label: 'Social & relationnel', icon: 'people', color: '#E91E63' },
  LOGISTICS: { label: 'Logistique & transport', icon: 'car', color: '#16A085' },
  CLOTHING: { label: 'Vêtements & objets', icon: 'shirt', color: '#D35400' },
  DIGITAL: { label: 'Énergie & numérique', icon: 'phone-portrait', color: '#2980B9' },
  SAFETY: { label: 'Sécurité & prévention', icon: 'shield-checkmark', color: '#C0392B' },
  POELE: { label: 'Poêle à pellets', icon: 'flame', color: '#E74C3C' },
  PETS: { label: 'Animaux de compagnie', icon: 'paw', color: '#8E44AD' },
  GARDEN: { label: 'Jardin', icon: 'leaf', color: '#27AE60' },
};

/** Ordre d'affichage des catégories. */
export const CATEGORY_ORDER: MentalLoadCategory[] = [
  'FOOD',
  'HYGIENE',
  'HOME',
  'ADMIN',
  'SOCIAL',
  'LOGISTICS',
  'CLOTHING',
  'DIGITAL',
  'SAFETY',
  'POELE',
  'PETS',
  'GARDEN',
];

export const ITEM_TYPE_META: Record<
  MentalLoadItemType,
  { label: string; icon: IconName; color: string }
> = {
  RECURRING: { label: 'Récurrent', icon: 'repeat', color: '#3498DB' },
  STOCK: { label: 'Stock', icon: 'cube', color: '#F39C12' },
  DEADLINE: { label: 'Échéance', icon: 'alarm', color: '#E74C3C' },
  ONE_OFF: { label: 'Ponctuel', icon: 'flag', color: '#7F8C8D' },
};

export const ITEM_TYPE_ORDER: MentalLoadItemType[] = ['RECURRING', 'STOCK', 'DEADLINE', 'ONE_OFF'];

/** "tous les 3 jours", "toutes les semaines"… */
export function formatFrequency(days: number | null | undefined): string {
  const d = days && days > 0 ? days : 7;
  if (d === 1) return 'tous les jours';
  if (d === 7) return 'toutes les semaines';
  if (d % 7 === 0) return `toutes les ${d / 7} semaines`;
  if (d % 30 === 0) return `tous les ${Math.round(d / 30)} mois`;
  if (d % 365 === 0) return `tous les ${Math.round(d / 365)} an(s)`;
  return `tous les ${d} jours`;
}

function dayDiff(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

/**
 * Libellé d'échéance d'un item, avec sa couleur d'urgence.
 *  - en retard  -> rouge
 *  - à venir (fenêtre d'alerte) -> orange
 *  - sinon -> gris
 */
export function formatDue(item: MentalLoadItem): { label: string; color: string } | null {
  if (!item.dueAt) {
    if (item.type === 'RECURRING' && item.frequencyDays) {
      return { label: formatFrequency(item.frequencyDays), color: '#7F8C8D' };
    }
    return null;
  }
  const due = new Date(item.dueAt);
  const now = new Date();
  const diff = dayDiff(now, due); // >0 si dans le futur
  const label = due.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

  if (item.isOverdue) {
    const late = Math.max(1, -diff);
    return { label: `En retard de ${late} j · ${label}`, color: '#C0392B' };
  }
  if (item.isDueSoon) {
    if (diff <= 0) return { label: `Aujourd’hui · ${label}`, color: '#E67E22' };
    return { label: `Dans ${diff} j · ${label}`, color: '#E67E22' };
  }
  if (item.type === 'RECURRING' && item.status === 'DONE') {
    return { label: `Fait · prochain dans ${Math.max(1, diff)} j`, color: '#27AE60' };
  }
  return { label: `Prévu le ${label}`, color: '#7F8C8D' };
}

/** Libellé du stock : "3 rouleaux (seuil 2)". */
export function formatStock(item: MentalLoadItem): string | null {
  if (item.type !== 'STOCK' || item.quantity == null) return null;
  const unit = item.unit ? ` ${item.unit}` : '';
  const th = item.threshold ?? 1;
  return `${item.quantity}${unit} · seuil ${th}`;
}
