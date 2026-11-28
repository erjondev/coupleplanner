/**
 * API « Charge mentale » : items récurrents / stocks / échéances du couple,
 * organisés en 9 catégories et assignables à chaque membre, avec statistiques
 * de répartition de la charge.
 *
 * Tous les endpoints sont scopés au couple de l'utilisateur authentifié.
 * Le champ `owner` accepte 'me' | 'partner' | 'none' et est résolu en id.
 */
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import {
  isMentalLoadCategory,
  isMentalLoadItemType,
  isTaskStatus,
  MENTAL_LOAD_CATEGORIES,
  MENTAL_LOAD_CATEGORY_LABELS,
  MentalLoadCategoryValue,
} from '../lib/enums';
import { MENTAL_LOAD_CATALOG, CatalogItemSuggestion } from '../services/mentalLoadCatalog';
import {
  completionPatch,
  deriveItem,
  effectiveFrequencyDays,
  effectiveFullQuantity,
  effectiveRemindBeforeDays,
  effectiveThreshold,
  DerivedItem,
  MentalLoadItemRow,
} from '../services/mentalLoad.service';

type ItemWithOwner = Prisma.MentalLoadItemGetPayload<{
  include: { owner: { select: { id: true; name: true } } };
}>;

type OwnerKey = 'me' | 'partner' | 'none';

/** Résout le champ `owner` ('me'|'partner'|'none') en ownerId. */
async function resolveOwner(owner: OwnerKey | undefined, userId: string, coupleId: string) {
  if (owner === undefined) return undefined;
  if (owner === 'me') return userId;
  if (owner === 'none') return null;
  const partner = await prisma.user.findFirst({
    where: { coupleId, id: { not: userId } },
    select: { id: true },
  });
  return partner?.id ?? null;
}

async function getPartner(userId: string, coupleId: string) {
  return prisma.user.findFirst({
    where: { coupleId, id: { not: userId } },
    select: { id: true, name: true },
  });
}

/** Sérialise un item + son owner en ajoutant les champs dérivés. */
function serialize(item: ItemWithOwner, now = new Date()): DerivedItem {
  return deriveItem(item as unknown as MentalLoadItemRow, item.owner, now);
}

/** Trie les items dérivés : en retard d'abord, puis échéance croissante. */
function sortDerived(items: DerivedItem[]): DerivedItem[] {
  return [...items].sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    const da = a.dueAt ? a.dueAt.getTime() : null;
    const db = b.dueAt ? b.dueAt.getTime() : null;
    if (da !== db) {
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    }
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
}

/**
 * GET /api/mental-load/items?category=FOOD&owner=me|partner|none|all&filter=all|overdue|due_soon|low_stock|todo
 */
export async function listItems(req: Request, res: Response) {
  const { userId, coupleId } = req.auth!;
  const { category, owner, filter } = req.query as Record<string, string | undefined>;

  if (category !== undefined && !isMentalLoadCategory(category)) {
    return res.status(400).json({ error: 'Catégorie inconnue' });
  }

  const where: Prisma.MentalLoadItemWhereInput = { coupleId };
  if (category) where.category = category;
  if (owner === 'me') where.ownerId = userId;
  else if (owner === 'partner') {
    const partner = await getPartner(userId, coupleId);
    where.ownerId = partner?.id ?? '__none__';
  } else if (owner === 'none') where.ownerId = null;

  const rows = await prisma.mentalLoadItem.findMany({
    where,
    include: { owner: { select: { id: true, name: true } } },
  });

  let items = rows.map((r) => serialize(r));

  // Les filtres portent sur des champs dérivés : appliqués en JS après lecture.
  switch (filter) {
    case 'overdue':
      items = items.filter((i) => i.isOverdue);
      break;
    case 'due_soon':
      items = items.filter((i) => i.isDueSoon && !i.isOverdue);
      break;
    case 'low_stock':
      items = items.filter((i) => i.isLowStock);
      break;
    case 'todo':
      items = items.filter((i) => i.status === 'TODO' && !i.isOverdue && !i.isDueSoon);
      break;
  }

  return res.json({ items: sortDerived(items) });
}

/**
 * GET /api/mental-load/stats
 * Répartition de la charge mentale : par porteur (moi / partenaire / non assigné)
 * et par catégorie, avec compteurs dérivés (en retard, à venir, stock bas).
 */
export async function getStats(req: Request, res: Response) {
  const { userId, coupleId } = req.auth!;
  const [me, partner, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } }),
    getPartner(userId, coupleId),
    prisma.mentalLoadItem.findMany({
      where: { coupleId },
      include: { owner: { select: { id: true, name: true } } },
    }),
  ]);

  const items = rows.map((r) => serialize(r));

  const emptyOwner = () => ({ total: 0, overdue: 0, dueSoon: 0, lowStock: 0, byCategory: {} as Record<string, number> });
  const owners: Record<'me' | 'partner' | 'unassigned', ReturnType<typeof emptyOwner> & { userId: string | null; name: string }> = {
    me: { ...emptyOwner(), userId: me?.id ?? userId, name: me?.name ?? 'Moi' },
    partner: { ...emptyOwner(), userId: partner?.id ?? null, name: partner?.name ?? 'Partenaire' },
    unassigned: { ...emptyOwner(), userId: null, name: 'Non assigné' },
  };

  const categories = MENTAL_LOAD_CATEGORIES.map((c) => ({
    category: c as MentalLoadCategoryValue,
    label: MENTAL_LOAD_CATEGORY_LABELS[c as MentalLoadCategoryValue],
    total: 0,
    overdue: 0,
    owners: { me: 0, partner: 0, unassigned: 0 },
  }));
  const catIndex = new Map(categories.map((c, i) => [c.category, i]));

  const bump = (bucket: ReturnType<typeof emptyOwner>, item: DerivedItem) => {
    bucket.total += 1;
    if (item.isOverdue) bucket.overdue += 1;
    if (item.isDueSoon && !item.isOverdue) bucket.dueSoon += 1;
    if (item.isLowStock) bucket.lowStock += 1;
    bucket.byCategory[item.category] = (bucket.byCategory[item.category] ?? 0) + 1;
  };

  for (const item of items) {
    const key = item.ownerId === userId ? 'me' : item.ownerId && item.ownerId === partner?.id ? 'partner' : 'unassigned';
    bump(owners[key], item);
    const cat = categories[catIndex.get(item.category as MentalLoadCategoryValue)!];
    cat.total += 1;
    if (item.isOverdue) cat.overdue += 1;
    cat.owners[key] += 1;
  }

  return res.json({
    total: items.length,
    overdue: items.filter((i) => i.isOverdue).length,
    dueSoon: items.filter((i) => i.isDueSoon && !i.isOverdue).length,
    lowStock: items.filter((i) => i.isLowStock).length,
    owners,
    categories,
  });
}

/**
 * GET /api/mental-load/catalog
 * La bibliothèque de suggestions, avec `alreadyAdded` par item (titre déjà
 * présent dans les items du couple, insensible à la casse).
 */
export async function getCatalog(req: Request, res: Response) {
  const { coupleId } = req.auth!;
  const existing = await prisma.mentalLoadItem.findMany({
    where: { coupleId },
    select: { title: true },
  });
  const existingTitles = new Set(existing.map((e) => e.title.trim().toLowerCase()));

  const categories = MENTAL_LOAD_CATALOG.map((c) => ({
    category: c.category,
    label: c.label,
    items: c.items.map((item: CatalogItemSuggestion) => ({
      ...item,
      alreadyAdded: existingTitles.has(item.title.trim().toLowerCase()),
    })),
  }));

  return res.json({ categories });
}

/**
 * POST /api/mental-load/items
 * Body : { category, type, title, description?, frequencyDays?, dueDate?,
 *   remindBeforeDays?, renewEveryDays?, quantity?, threshold?, fullQuantity?,
 *   unit?, owner?: 'me'|'partner'|'none' }
 */
export async function createItem(req: Request, res: Response) {
  const { userId, coupleId } = req.auth!;
  const {
    category,
    type,
    title,
    description,
    frequencyDays,
    dueDate: dueDateRaw,
    remindBeforeDays,
    renewEveryDays,
    quantity,
    threshold,
    fullQuantity,
    unit,
    owner,
  } = req.body ?? {};

  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Le titre est requis' });
  }
  if (!isMentalLoadCategory(category)) {
    return res.status(400).json({ error: 'Catégorie inconnue (FOOD, HYGIENE, HOME, ADMIN, SOCIAL, LOGISTICS, CLOTHING, DIGITAL, SAFETY)' });
  }
  if (!isMentalLoadItemType(type)) {
    return res.status(400).json({ error: 'Type inconnu (RECURRING, STOCK, DEADLINE, ONE_OFF)' });
  }
  if (owner !== undefined && !['me', 'partner', 'none'].includes(owner)) {
    return res.status(400).json({ error: "owner doit être 'me', 'partner' ou 'none'" });
  }

  const ownerId = await resolveOwner(owner, userId, coupleId);
  const now = new Date();
  const freq = typeof frequencyDays === 'number' && frequencyDays > 0 ? Math.round(frequencyDays) : null;

  // Valeurs par défaut selon le type
  let nextDueAt: Date | null = null;
  let effQuantity = typeof quantity === 'number' ? Math.round(quantity) : null;
  let effThreshold = typeof threshold === 'number' && threshold >= 0 ? Math.round(threshold) : null;
  let effFull = typeof fullQuantity === 'number' && fullQuantity > 0 ? Math.round(fullQuantity) : null;

  if (type === 'RECURRING') {
    nextDueAt = new Date(now.getTime() + effectiveFrequencyDays({ frequencyDays: freq }) * 86400000);
  }
  if (type === 'STOCK') {
    effThreshold = effThreshold ?? 1;
    effFull = effFull ?? effThreshold * 3;
    effQuantity = effQuantity ?? effFull;
  }

  const item = await prisma.mentalLoadItem.create({
    data: {
      coupleId,
      category,
      type,
      title: title.trim(),
      description: description ?? null,
      frequencyDays: freq,
      dueDate: dueDateRaw ? new Date(dueDateRaw) : null,
      remindBeforeDays: typeof remindBeforeDays === 'number' ? Math.round(remindBeforeDays) : null,
      renewEveryDays: typeof renewEveryDays === 'number' ? Math.round(renewEveryDays) : null,
      quantity: effQuantity,
      threshold: effThreshold,
      fullQuantity: effFull,
      unit: unit ?? null,
      ownerId: ownerId ?? null,
      status: 'TODO',
      nextDueAt,
    } as Prisma.MentalLoadItemUncheckedCreateInput,
    include: { owner: { select: { id: true, name: true } } },
  });

  return res.status(201).json({ item: serialize(item) });
}

/**
 * PATCH /api/mental-load/items/:id — mise à jour partielle.
 * Accepte tous les champs de création + `status` + `owner`.
 */
export async function updateItem(req: Request, res: Response) {
  const { userId, coupleId } = req.auth!;
  const { id } = req.params;
  const {
    category,
    type,
    title,
    description,
    frequencyDays,
    dueDate: dueDateRaw,
    remindBeforeDays,
    renewEveryDays,
    quantity,
    threshold,
    fullQuantity,
    unit,
    owner,
    status,
  } = req.body ?? {};

  const existing = await prisma.mentalLoadItem.findFirst({
    where: { id, coupleId },
    include: { owner: { select: { id: true, name: true } } },
  });
  if (!existing) return res.status(404).json({ error: 'Item introuvable' });

  if (category !== undefined && !isMentalLoadCategory(category)) {
    return res.status(400).json({ error: 'Catégorie inconnue' });
  }
  if (type !== undefined && !isMentalLoadItemType(type)) {
    return res.status(400).json({ error: 'Type inconnu' });
  }
  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return res.status(400).json({ error: 'Le titre ne peut pas être vide' });
  }
  if (status !== undefined && !isTaskStatus(status)) {
    return res.status(400).json({ error: 'Statut invalide (TODO, IN_PROGRESS, DONE)' });
  }
  if (owner !== undefined && !['me', 'partner', 'none'].includes(owner)) {
    return res.status(400).json({ error: "owner doit être 'me', 'partner' ou 'none'" });
  }

  const data: Prisma.MentalLoadItemUncheckedUpdateInput = {};
  if (category !== undefined) data.category = category;
  if (type !== undefined) data.type = type;
  if (title !== undefined) data.title = title.trim();
  if (description !== undefined) data.description = description ?? null;
  if (dueDateRaw !== undefined) data.dueDate = dueDateRaw ? new Date(dueDateRaw) : null;
  if (remindBeforeDays !== undefined) data.remindBeforeDays = typeof remindBeforeDays === 'number' ? Math.round(remindBeforeDays) : null;
  if (renewEveryDays !== undefined) data.renewEveryDays = typeof renewEveryDays === 'number' ? Math.round(renewEveryDays) : null;
  if (quantity !== undefined) data.quantity = typeof quantity === 'number' ? Math.round(quantity) : null;
  if (threshold !== undefined) data.threshold = typeof threshold === 'number' ? Math.round(threshold) : null;
  if (fullQuantity !== undefined) data.fullQuantity = typeof fullQuantity === 'number' ? Math.round(fullQuantity) : null;
  if (unit !== undefined) data.unit = unit ?? null;
  if (status !== undefined) data.status = status;
  if (owner !== undefined) {
    const ownerId = await resolveOwner(owner, userId, coupleId);
    data.ownerId = ownerId ?? null;
  }
  if (frequencyDays !== undefined) {
    data.frequencyDays = typeof frequencyDays === 'number' && frequencyDays > 0 ? Math.round(frequencyDays) : null;
  }

  // Recalcule l'échéance si la récurrence change (type ou fréquence)
  const effType = (type ?? existing.type) as string;
  const effFreqProvided = frequencyDays !== undefined;
  if (effType === 'RECURRING' && (effFreqProvided || (type !== undefined && existing.nextDueAt === null))) {
    const newFreq: number | null =
      frequencyDays !== undefined
        ? typeof frequencyDays === 'number' && frequencyDays > 0
          ? Math.round(frequencyDays)
          : null
        : existing.frequencyDays;
    const freq = effectiveFrequencyDays({ frequencyDays: newFreq });
    const base = existing.lastDoneAt ?? new Date();
    data.nextDueAt = new Date(base.getTime() + freq * 86400000);
  }

  if (Object.keys(data).length === 0) {
    return res.status(400).json({ error: 'Aucun champ à mettre à jour' });
  }

  const item = await prisma.mentalLoadItem.update({
    where: { id },
    data,
    include: { owner: { select: { id: true, name: true } } },
  });

  return res.json({ item: serialize(item) });
}

/**
 * POST /api/mental-load/items/:id/complete
 * « Valide » l'item selon son type : récurrent -> prochaine échéance recalculée ;
 * stock -> réapprovisionné au niveau cible ; échéance renouvelable -> date repoussée ;
 * ponctuel -> marqué fait.
 */
export async function completeItem(req: Request, res: Response) {
  const { coupleId } = req.auth!;
  const { id } = req.params;

  const existing = await prisma.mentalLoadItem.findFirst({
    where: { id, coupleId },
    include: { owner: { select: { id: true, name: true } } },
  });
  if (!existing) return res.status(404).json({ error: 'Item introuvable' });

  const patch = completionPatch(existing as unknown as MentalLoadItemRow);
  const item = await prisma.mentalLoadItem.update({
    where: { id },
    data: patch as Prisma.MentalLoadItemUncheckedUpdateInput,
    include: { owner: { select: { id: true, name: true } } },
  });

  return res.json({ item: serialize(item) });
}

/**
 * POST /api/mental-load/items/:id/consume
 * Décrémente le stock de 1 (plancher 0) ; repasse l'item en TODO s'il était fait.
 */
export async function consumeStock(req: Request, res: Response) {
  const { coupleId } = req.auth!;
  const { id } = req.params;

  const existing = await prisma.mentalLoadItem.findFirst({
    where: { id, coupleId },
    include: { owner: { select: { id: true, name: true } } },
  });
  if (!existing) return res.status(404).json({ error: 'Item introuvable' });
  if (existing.type !== 'STOCK') {
    return res.status(400).json({ error: 'Seuls les items de type STOCK peuvent être consommés' });
  }

  const current = existing.quantity ?? effectiveFullQuantity(existing);
  const data: Prisma.MentalLoadItemUncheckedUpdateInput = {
    quantity: Math.max(0, current - 1),
  };
  if (existing.status === 'DONE') data.status = 'TODO';

  const item = await prisma.mentalLoadItem.update({
    where: { id },
    data,
    include: { owner: { select: { id: true, name: true } } },
  });

  return res.json({ item: serialize(item) });
}

/** DELETE /api/mental-load/items/:id */
export async function deleteItem(req: Request, res: Response) {
  const { coupleId } = req.auth!;
  const { id } = req.params;

  const existing = await prisma.mentalLoadItem.findFirst({ where: { id, coupleId } });
  if (!existing) return res.status(404).json({ error: 'Item introuvable' });

  await prisma.mentalLoadItem.delete({ where: { id } });
  return res.status(204).send();
}
