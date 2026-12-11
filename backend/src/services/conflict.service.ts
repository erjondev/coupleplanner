import { prisma } from '../lib/prisma';

/**
 * Détection de conflit d'agenda.
 *
 * Règle métier : lorsqu'un événement SHARED est créé sur un créneau,
 * on vérifie si le PARTENAIRE a un événement PRIVÉ qui chevauche ce créneau.
 * Si oui, on signale un conflit générique SANS divulguer le contenu
 * de l'événement privé (confidentialité de "Mon Espace").
 */
export async function hasPartnerPrivateConflict(
  currentUserId: string,
  coupleId: string,
  start: Date,
  end: Date
): Promise<boolean> {
  const partner = await prisma.user.findFirst({
    where: { coupleId, id: { not: currentUserId } },
    select: { id: true },
  });
  if (!partner) return false;

  // Chevauchement classique : (start < existing.end) ET (end > existing.start)
  const conflictingEvent = await prisma.calendarEvent.findFirst({
    where: {
      environment: { coupleId, type: 'PRIVATE', userId: partner.id },
      startDatetime: { lt: end },
      endDatetime: { gt: start },
    },
    select: { id: true }, // on ne récupère volontairement PAS le titre
  });

  return conflictingEvent !== null;
}
