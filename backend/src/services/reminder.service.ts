import { prisma } from '../lib/prisma';
import { sendEventReminder } from './mailer.service';

/**
 * Rappels « 1 heure avant » les événements du calendrier.
 *
 * Un scheduler in-process (setInterval, toutes les minutes) cherche les
 * événements dont le début tombe dans l'heure qui vient et qui n'ont pas
 * encore de rappel envoyé (`reminder_sent_at` null), puis notifie les membres
 * du couple concernés :
 *  - événement PRIVÉ  -> seul son propriétaire est notifié ;
 *  - événement SHARED  -> les deux membres du couple sont notifiés.
 *
 * Canal de notification : push Expo (tokens enregistrés via
 * POST /api/notification-tokens) si l'utilisateur en a, sinon email via le
 * mailer (qui loggue côté serveur quand le SMTP n'est pas configuré). Dans tous
 * les cas, `reminder_sent_at` est horodaté pour ne notifier qu'une seule fois.
 *
 * Événement en journée entière : le début vaut 00:00, le rappel part donc à
 * 23:00 la veille avec un libellé « Demain ».
 */

const REMINDER_WINDOW_MS = 60 * 60 * 1000; // 1 heure
const TICK_MS = 60 * 1000; // 1 minute

/** Fenêtre des propositions cachées (mêmes littéraux que events.controller). */
const HIDDEN_PROPOSAL_STATUSES = {
  in: ['PENDING', 'DECLINED'] as ('PENDING' | 'DECLINED')[],
};

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Un token Expo push valide commence par l'un de ces préfixes. */
function isExpoPushToken(token: string): boolean {
  return token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[');
}

function formatStart(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Envoie les rappels aux tokens push Expo d'un utilisateur. */
async function sendPushReminder(
  tokens: string[],
  title: string,
  body: string,
  eventId: string
): Promise<void> {
  const messages = tokens.map((to) => ({
    to,
    sound: 'default',
    title,
    body,
    data: { type: 'event-reminder', eventId },
  }));
  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!res.ok) {
    console.error(`[reminder] Expo push HTTP ${res.status} pour l'événement ${eventId}`);
  }
}

/** Notifie un utilisateur : push si des tokens sont enregistrés, sinon email. */
async function notifyUser(
  user: { id: string; email: string; name: string; notificationTokens: { token: string }[] },
  event: { id: string; title: string; startDatetime: Date | null; isAllDay: boolean }
): Promise<void> {
  // Garde-fou : la requête ne remonte que des événements datés (start > now).
  if (!event.startDatetime) return;
  const startIso = event.startDatetime.toISOString();
  const body = event.isAllDay
    ? `Demain : « ${event.title} » (journée entière)`
    : `« ${event.title} » commence dans 1 heure (${formatStart(startIso)})`;

  const tokens = user.notificationTokens.map((t) => t.token).filter(isExpoPushToken);
  if (tokens.length > 0) {
    await sendPushReminder(tokens, 'Rappel : événement à venir', body, event.id);
  } else {
    await sendEventReminder(user.email, user.name, event.title, startIso, event.isAllDay);
  }
}

/**
 * Envoie les rappels dus et horodate `reminder_sent_at`.
 * Appelée à chaque tick ; ne lève jamais d'exception (loguée) pour ne pas
 * faire tomber le process.
 */
export async function sendDueEventReminders(): Promise<void> {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + REMINDER_WINDOW_MS);

  const due = await prisma.calendarEvent.findMany({
    where: {
      startDatetime: { gt: now, lte: windowEnd },
      reminderSentAt: null,
      NOT: { proposalStatus: HIDDEN_PROPOSAL_STATUSES },
    },
    include: { environment: { select: { type: true, userId: true, coupleId: true } } },
  });
  if (due.length === 0) return;

  for (const event of due) {
    try {
      const { environment } = event;
      // Destinataires : propriétaire seul (PRIVATE) ou tout le couple (SHARED).
      const recipients =
        environment.type === 'PRIVATE' && environment.userId
          ? await prisma.user.findMany({
              where: { id: environment.userId },
              select: { id: true, email: true, name: true, notificationTokens: { select: { token: true } } },
            })
          : await prisma.user.findMany({
              where: { coupleId: environment.coupleId },
              select: { id: true, email: true, name: true, notificationTokens: { select: { token: true } } },
            });

      for (const user of recipients) {
        try {
          await notifyUser(user, event);
        } catch (err) {
          console.error(`[reminder] échec de notification pour ${user.email} (événement ${event.id}):`, err);
        }
      }
    } catch (err) {
      console.error(`[reminder] échec du traitement de l'événement ${event.id}:`, err);
    } finally {
      // Horodatage dans tous les cas : un échec transitoire ne doit pas
      // provoquer un spam de rappels à chaque tick.
      await prisma.calendarEvent.update({
        where: { id: event.id },
        data: { reminderSentAt: now },
      });
    }
  }
}

/** Démarre le scheduler in-process (une exécution immédiate + toutes les minutes). */
export function startEventReminderScheduler(): void {
  const tick = () => {
    sendDueEventReminders().catch((err) =>
      console.error('[reminder] tick inattendu:', err)
    );
  };
  tick();
  const timer = setInterval(tick, TICK_MS);
  timer.unref(); // ne maintient pas le process en vie à lui seul
  console.log(`[reminder] scheduler démarré (rappel 1 h avant, tick toutes les ${TICK_MS / 1000}s)`);
}
