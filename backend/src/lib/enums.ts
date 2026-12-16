/**
 * Valeurs des « enums » métier, déclarées comme constantes partagées.
 *
 * Pourquoi pas les enums Prisma directement ?
 *  - En production (PostgreSQL, prisma/schema.prisma) ce sont de vrais enums,
 *    importés depuis '@prisma/client'.
 *  - En dev local (SQLite, prisma/dev/schema.prisma) SQLite ne supporte pas les
 *    enums : les colonnes sont des String. Ces constantes remplacent alors les
 *    enums Prisma, et `as const` donne le même niveau de typage strict.
 *
 * Règle : quand une valeur d'enum est utilisée dans le code, importer depuis ce
 * fichier plutôt que depuis '@prisma/client' (sauf les enums qui restent réels
 * en prod — voir le commentaire de chaque bloc).
 */

// --- Valeurs (identiques des deux côtés) ---

export const ENVIRONMENT_TYPES = ['PRIVATE', 'SHARED'] as const;
export type EnvironmentTypeValue = (typeof ENVIRONMENT_TYPES)[number];

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;
export type TaskStatusValue = (typeof TASK_STATUSES)[number];

export const PROPOSAL_STATUSES = ['NONE', 'PENDING', 'ACCEPTED', 'DECLINED'] as const;
export type ProposalStatusValue = (typeof PROPOSAL_STATUSES)[number];

export const DEVICE_TYPES = ['IOS', 'ANDROID', 'WEB'] as const;
export type DeviceTypeValue = (typeof DEVICE_TYPES)[number];

export const EVENT_OUTCOMES = ['NONE', 'DONE', 'MISSED'] as const;
export type EventOutcomeValue = (typeof EVENT_OUTCOMES)[number];

// --- Charge mentale ---

export const MENTAL_LOAD_CATEGORIES = [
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
] as const;
export type MentalLoadCategoryValue = (typeof MENTAL_LOAD_CATEGORIES)[number];

export const MENTAL_LOAD_ITEM_TYPES = ['RECURRING', 'STOCK', 'DEADLINE', 'ONE_OFF'] as const;
export type MentalLoadItemTypeValue = (typeof MENTAL_LOAD_ITEM_TYPES)[number];

/** Libellés français des 12 catégories de charge mentale. */
export const MENTAL_LOAD_CATEGORY_LABELS: Record<MentalLoadCategoryValue, string> = {
  FOOD: 'Alimentation & courses / Cuisine',
  HYGIENE: 'Hygiène & santé',
  HOME: 'Ménage & logement',
  ADMIN: 'Administratif & financier',
  SOCIAL: 'Social & relationnel',
  LOGISTICS: 'Logistique & transport',
  CLOTHING: 'Vêtements & objets',
  DIGITAL: 'Énergie & numérique',
  SAFETY: 'Sécurité & prévention',
  POELE: 'Poêle à pellets',
  PETS: 'Animaux de compagnie',
  GARDEN: 'Jardin',
};

// --- Helpers de validation (utilisés à la place de Object.values(EnumPrisma)) ---

export function isTaskStatus(value: unknown): value is TaskStatusValue {
  return typeof value === 'string' && (TASK_STATUSES as readonly string[]).includes(value);
}

export function isDeviceType(value: unknown): value is DeviceTypeValue {
  return typeof value === 'string' && (DEVICE_TYPES as readonly string[]).includes(value);
}

export function isEventOutcome(value: unknown): value is EventOutcomeValue {
  return typeof value === 'string' && (EVENT_OUTCOMES as readonly string[]).includes(value);
}

export function isMentalLoadCategory(value: unknown): value is MentalLoadCategoryValue {
  return (
    typeof value === 'string' && (MENTAL_LOAD_CATEGORIES as readonly string[]).includes(value)
  );
}

export function isMentalLoadItemType(value: unknown): value is MentalLoadItemTypeValue {
  return typeof value === 'string' && (MENTAL_LOAD_ITEM_TYPES as readonly string[]).includes(value);
}
