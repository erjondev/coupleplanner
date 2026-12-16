/**
 * Client API minimaliste.
 * L'URL du backend se configure via la variable EXPO_PUBLIC_API_URL
 * (ex: EXPO_PUBLIC_API_URL=http://192.168.1.10:3000 pour un test sur mobile).
 */
import {
  AuthSession,
  CalendarEvent,
  CreateEventPayload,
  CreateEventResponse,
  CreateMentalLoadItemPayload,
  DashboardResponse,
  EventOutcome,
  MentalLoadCatalogCategory,
  MentalLoadFilter,
  MentalLoadItem,
  MentalLoadStats,
  ProposalsResponse,
  SignupPayload,
  Space,
  Event,
  UpdateEventPayload,
  UpdateMentalLoadItemPayload,
  VoiceAnalysis,
} from '../types';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...options.headers,
    },
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((body as { error?: string }).error ?? `Erreur HTTP ${res.status}`);
  }
  return body as T;
}

// --- Auth ---

type AuthResponse = AuthSession & { token: string };

export function login(email: string, password: string) {
  return request<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function signup(payload: SignupPayload) {
  return request<AuthResponse>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Profil courant à partir du token (pour restaurer une session). */
export function getMe() {
  return request<AuthSession>('/api/auth/me');
}

/** Demande un code de réinitialisation (réponse générique, anti-énumération). */
export function forgotPassword(email: string) {
  return request<{ message: string }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

/** Réinitialise le mot de passe via le code reçu ; renvoie une session connectée. */
export function resetPassword(email: string, code: string, password: string) {
  return request<AuthResponse>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, code, password }),
  });
}

// --- Accueil (dashboard) ---

/** Contenu de la page d'accueil : événements du jour, charge mentale du jour, propositions en attente. */
export function getDashboard() {
  return request<DashboardResponse>('/api/dashboard');
}

// --- Événements (agenda) ---

export function getEvents(space: Space) {
  return request<{ events: Event[] }>(`/api/events?space=${space}`);
}

export function createEvent(payload: CreateEventPayload) {
  return request<CreateEventResponse>('/api/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Mise à jour partielle d'un événement (titre, description, créneau...). */
export function updateEvent(id: string, payload: UpdateEventPayload) {
  return request<CreateEventResponse>(`/api/events/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** Suppression d'un événement. */
export function deleteEvent(id: string) {
  return request<void>(`/api/events/${id}`, { method: 'DELETE' });
}

/** Renseigne l'issue d'un événement : 'DONE' (« Fait »), 'MISSED' (« Manqué »), 'NONE' (reset). */
export function setEventOutcome(id: string, outcome: EventOutcome) {
  return request<{ event: Event }>(`/api/events/${id}/outcome`, {
    method: 'POST',
    body: JSON.stringify({ outcome }),
  });
}

// --- Propositions d'activité ---

/** Propositions reçues (à valider) et émises (en attente / refusées). */
export function getProposals() {
  return request<ProposalsResponse>('/api/events/proposals');
}

/** Accepte une proposition reçue : elle devient un événement commun. */
export function acceptProposal(id: string) {
  return request<CreateEventResponse>(`/api/events/${id}/proposal/accept`, { method: 'POST' });
}

/** Refuse une proposition reçue. */
export function declineProposal(id: string) {
  return request<{ event: Event }>(`/api/events/${id}/proposal/decline`, { method: 'POST' });
}

/** Événements du calendrier sur une fenêtre [from, to] (ISO). */
export function getCalendar(from: string, to: string) {
  return request<{ events: CalendarEvent[] }>(
    `/api/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  );
}

/** URL d'abonnement ICS de l'utilisateur (créée à la volée si absente). */
export function getCalendarFeedUrl() {
  return request<{ url: string }>('/api/calendar/feed');
}

/** Régénère le jeton du flux ICS : l'ancien lien cesse de fonctionner. */
export function rotateCalendarFeed() {
  return request<{ url: string }>('/api/calendar/feed/rotate', { method: 'POST' });
}

/** Envoie le texte "dicté" à l'endpoint d'analyse IA (mocké côté backend). */
export function voiceAnalyse(text: string) {
  return request<VoiceAnalysis>('/api/events/voice-analyse', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

// --- Charge mentale ---

export function getMentalLoadItems(params?: {
  category?: string;
  owner?: 'me' | 'partner' | 'none' | 'all';
  filter?: MentalLoadFilter;
}) {
  const q = new URLSearchParams();
  if (params?.category) q.set('category', params.category);
  if (params?.owner && params.owner !== 'all') q.set('owner', params.owner);
  if (params?.filter && params.filter !== 'all') q.set('filter', params.filter);
  const suffix = q.toString() ? `?${q.toString()}` : '';
  return request<{ items: MentalLoadItem[] }>(`/api/mental-load/${suffix}`);
}

/** Répartition de la charge mentale (par porteur et par catégorie). */
export function getMentalLoadStats() {
  return request<MentalLoadStats>('/api/mental-load/stats');
}

/** Bibliothèque de suggestions d'items (avec indicateur alreadyAdded). */
export function getMentalLoadCatalog() {
  return request<{ categories: MentalLoadCatalogCategory[] }>('/api/mental-load/catalog');
}

export function createMentalLoadItem(payload: CreateMentalLoadItemPayload) {
  return request<{ item: MentalLoadItem }>('/api/mental-load/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMentalLoadItem(id: string, payload: UpdateMentalLoadItemPayload) {
  return request<{ item: MentalLoadItem }>(`/api/mental-load/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** Valide l'item (récurrent -> prochaine échéance, stock -> réappro, etc.). */
export function completeMentalLoadItem(id: string) {
  return request<{ item: MentalLoadItem }>(`/api/mental-load/${id}/complete`, { method: 'POST' });
}

/** Décrémente le stock de 1. */
export function consumeMentalLoadStock(id: string) {
  return request<{ item: MentalLoadItem }>(`/api/mental-load/${id}/consume`, { method: 'POST' });
}

export function deleteMentalLoadItem(id: string) {
  return request<void>(`/api/mental-load/${id}`, { method: 'DELETE' });
}
