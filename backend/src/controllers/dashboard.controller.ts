/**
 * GET /api/dashboard — page d'accueil ("Accueil").
 *
 * Renvoie ce qui doit être fait AUJOURD'HUI pour l'utilisateur connecté :
 *  - `tasks`        : tâches non terminées, datées aujourd'hui ou en retard,
 *                     annotées de leur espace ('mine' | 'ours' | 'partner') et
 *                     d'un flag `isOverdue`. Seuls MON environnement privé et
 *                     l'environnement commun sont lus — JAMAIS le privé du
 *                     partenaire (même règle de confidentialité que /calendar).
 *  - `mentalLoad`   : items de charge mentale qui demandent attention
 *                     aujourd'hui (en retard, échéance proche, stock bas).
 *  - `pendingProposals` : nombre de propositions reçues en attente de validation.
 *  - `date`         : début du jour (heure serveur), pour le libellé d'accueil.
 */
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { deriveItem, MentalLoadItemRow } from '../services/mentalLoad.service';

type ItemWithOwner = Prisma.MentalLoadItemGetPayload<{
  include: { owner: { select: { id: true; name: true } } };
}>;

// Statuts de proposition cachés des espaces (mêmes littéraux que tasks.controller :
// compatibles enum Postgres prod et String dev SQLite).
const HIDDEN_PROPOSAL_STATUSES = {
  in: ['PENDING', 'DECLINED'] as ('PENDING' | 'DECLINED')[],
};

export async function getDashboard(req: Request, res: Response) {
  const { userId, coupleId } = req.auth!;

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const partner = await prisma.user.findFirst({
    where: { coupleId, id: { not: userId } },
    select: { id: true },
  });
  const partnerId = partner?.id ?? null;

  // Tâches non terminées dont le début est aujourd'hui ou avant (en retard).
  const rows = await prisma.task.findMany({
    where: {
      environment: { coupleId },
      OR: [
        { environment: { type: 'PRIVATE', userId } },
        { environment: { type: 'SHARED' } },
      ],
      status: { not: 'DONE' },
      NOT: { proposalStatus: HIDDEN_PROPOSAL_STATUSES },
      startDatetime: { lte: endOfToday },
    },
    orderBy: [{ startDatetime: 'asc' }, { createdAt: 'desc' }],
    include: {
      assignee: { select: { id: true, name: true } },
      environment: { select: { type: true } },
    },
  });

  const tasks = rows.map(({ environment, ...task }) => ({
    ...task,
    // Espace perçu par l'utilisateur connecté (même mapping que les onglets).
    space: (environment.type === 'PRIVATE'
      ? 'mine'
      : task.assignedTo && task.assignedTo === partnerId
        ? 'partner'
        : 'ours') as 'mine' | 'ours' | 'partner',
    isOverdue: task.startDatetime !== null && task.startDatetime < startOfToday,
  }));

  // Charge mentale : items qui demandent attention aujourd'hui, triés comme
  // l'onglet Charge mentale (en retard d'abord, puis échéance croissante).
  const mlRows: ItemWithOwner[] = await prisma.mentalLoadItem.findMany({
    where: { coupleId },
    include: { owner: { select: { id: true, name: true } } },
  });
  const mentalLoad = mlRows
    .map((r) => deriveItem(r as unknown as MentalLoadItemRow, r.owner, now))
    .filter((i) => i.isOverdue || i.isDueSoon || i.isLowStock)
    .sort((a, b) => {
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

  const pendingProposals = await prisma.task.count({
    where: {
      environment: { coupleId },
      proposalStatus: 'PENDING',
      createdBy: { not: userId },
    },
  });

  return res.json({
    date: startOfToday.toISOString(),
    tasks,
    mentalLoad,
    pendingProposals,
  });
}
