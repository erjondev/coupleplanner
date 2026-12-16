/** Types partagés du frontend (miroir de l'API backend). */

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type EnvironmentType = 'PRIVATE' | 'SHARED';

/** Statut de « proposition » d'une activité au partenaire (cf. backend). */
export type ProposalStatus = 'NONE' | 'PENDING' | 'ACCEPTED' | 'DECLINED';

/** Issue d'un événement : 'NONE' (pas tranché), 'DONE' (« Fait »), 'MISSED' (« Manqué »). */
export type EventOutcome = 'NONE' | 'DONE' | 'MISSED';

/** Les 3 espaces de l'application. */
export type Space = 'mine' | 'ours' | 'partner';

/** Événement du calendrier du couple (miroir de l'API /events). Toujours daté. */
export interface Event {
  id: string;
  title: string;
  description: string | null;
  startDatetime: string | null;
  endDatetime: string | null;
  isAllDay: boolean;
  assignedTo: string | null;
  /** Issue de l'événement (« Fait » / « Manqué »). */
  outcome: EventOutcome;
  proposalStatus?: ProposalStatus;
  assignee?: { id: string; name: string } | null;
  /** Émetteur de la proposition (présent dans les propositions reçues). */
  creator?: { id: string; name: string } | null;
}

export interface VoiceAnalysis {
  title: string;
  environment_type: EnvironmentType;
  due_date: string | null;
  due_datetime: string | null;
  is_all_day: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  coupleId: string;
}

export interface Partner {
  id: string;
  name: string;
}

/** Réponse commune de /login, /signup et /me. */
export interface AuthSession {
  user: AuthUser;
  partner: Partner | null;
  couple: { inviteCode: string | null };
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  /** Fourni pour rejoindre le couple d'un partenaire existant. */
  invite_code?: string;
}

/** Événement du calendrier (miroir de l'API /calendar). */
export type CalendarEvent =
  | {
      id: string;
      visibility: 'mine' | 'ours';
      title: string;
      description: string | null;
      start: string;
      end: string | null;
      isAllDay: boolean;
      assignedTo: string | null;
      /** Issue de l'événement (« Fait » / « Manqué »). */
      outcome: EventOutcome;
    }
  | {
      id: string;
      visibility: 'partner_busy';
      start: string;
      end: string | null;
      isAllDay: boolean;
    };

export interface CreateEventPayload {
  title: string;
  description?: string;
  environment_type: EnvironmentType;
  assign_to_partner?: boolean;
  /** Crée l'événement comme proposition en attente de validation du partenaire. */
  is_proposal?: boolean;
  start_datetime?: string | null;
  end_datetime?: string | null;
  is_all_day?: boolean;
}

/** Réponse de GET /api/events/proposals. */
export interface ProposalsResponse {
  /** Propositions reçues à accepter/refuser. */
  received: Event[];
  /** Propositions que j'ai émises (en attente ou refusées). */
  sent: Event[];
}

export interface CreateEventResponse {
  event: Event;
  has_conflict: boolean;
  message?: string;
}

// --- Accueil (dashboard) ---

/** Événement du jour renvoyé par GET /api/dashboard, annoté de son espace. */
export interface DashboardEvent extends Event {
  space: Space;
  isOverdue: boolean;
}

/** GET /api/dashboard — contenu de la page d'accueil. */
export interface DashboardResponse {
  /** Début du jour courant (ISO, heure serveur). */
  date: string;
  /** Événements datés aujourd'hui ou en retard, par espace. */
  events: DashboardEvent[];
  /** Items de charge mentale qui demandent attention aujourd'hui. */
  mentalLoad: MentalLoadItem[];
  /** Propositions reçues en attente de validation. */
  pendingProposals: number;
}

/** Champs modifiables d'un événement (tous optionnels). */
export interface UpdateEventPayload {
  title?: string;
  description?: string | null;
  start_datetime?: string | null;
  end_datetime?: string | null;
  is_all_day?: boolean;
}

// --- Charge mentale ---

/** Les 12 catégories de charge mentale (miroir du backend). */
export type MentalLoadCategory =
  | 'FOOD'
  | 'HYGIENE'
  | 'HOME'
  | 'ADMIN'
  | 'SOCIAL'
  | 'LOGISTICS'
  | 'CLOTHING'
  | 'DIGITAL'
  | 'SAFETY'
  | 'POELE'
  | 'PETS'
  | 'GARDEN';

/** Type d'item de charge mentale. */
export type MentalLoadItemType = 'RECURRING' | 'STOCK' | 'DEADLINE' | 'ONE_OFF';

/** Porteur d'un item : 'me' / 'partner' / 'none' (non assigné). */
export type MentalLoadOwner = 'me' | 'partner' | 'none';

/** Item de charge mentale + champs dérivés calculés par le backend. */
export interface MentalLoadItem {
  id: string;
  coupleId: string;
  category: MentalLoadCategory;
  type: MentalLoadItemType;
  title: string;
  description: string | null;
  frequencyDays: number | null;
  dueDate: string | null;
  remindBeforeDays: number | null;
  renewEveryDays: number | null;
  quantity: number | null;
  threshold: number | null;
  fullQuantity: number | null;
  unit: string | null;
  ownerId: string | null;
  owner: { id: string; name: string } | null;
  status: TaskStatus;
  lastDoneAt: string | null;
  nextDueAt: string | null;
  createdAt: string;
  updatedAt: string;
  // --- champs dérivés (backend) ---
  dueAt: string | null;
  isOverdue: boolean;
  isDueSoon: boolean;
  isLowStock: boolean;
  isOutOfStock: boolean;
}

/** Filtres de liste supportés par GET /api/mental-load. */
export type MentalLoadFilter = 'all' | 'overdue' | 'due_soon' | 'low_stock' | 'todo';

/** Une suggestion de la bibliothèque (GET /api/mental-load/catalog). */
export interface MentalLoadCatalogItem {
  title: string;
  description?: string;
  type: MentalLoadItemType;
  frequencyDays?: number;
  remindBeforeDays?: number;
  renewEveryDays?: number;
  quantity?: number;
  threshold?: number;
  fullQuantity?: number;
  unit?: string;
  /** true si un item de même titre existe déjà dans le couple. */
  alreadyAdded: boolean;
}

export interface MentalLoadCatalogCategory {
  category: MentalLoadCategory;
  label: string;
  items: MentalLoadCatalogItem[];
}

export interface MentalLoadOwnerStats {
  userId: string | null;
  name: string;
  total: number;
  overdue: number;
  dueSoon: number;
  lowStock: number;
  byCategory: Record<string, number>;
}

export interface MentalLoadCategoryStats {
  category: MentalLoadCategory;
  label: string;
  total: number;
  overdue: number;
  owners: { me: number; partner: number; unassigned: number };
}

/** GET /api/mental-load/stats — répartition de la charge mentale. */
export interface MentalLoadStats {
  total: number;
  overdue: number;
  dueSoon: number;
  lowStock: number;
  owners: {
    me: MentalLoadOwnerStats;
    partner: MentalLoadOwnerStats;
    unassigned: MentalLoadOwnerStats;
  };
  categories: MentalLoadCategoryStats[];
}

export interface CreateMentalLoadItemPayload {
  category: MentalLoadCategory;
  type: MentalLoadItemType;
  title: string;
  description?: string | null;
  frequencyDays?: number | null;
  dueDate?: string | null;
  remindBeforeDays?: number | null;
  renewEveryDays?: number | null;
  quantity?: number | null;
  threshold?: number | null;
  fullQuantity?: number | null;
  unit?: string | null;
  owner?: MentalLoadOwner;
}

export type UpdateMentalLoadItemPayload = Partial<CreateMentalLoadItemPayload> & {
  status?: TaskStatus;
};
