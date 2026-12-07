/**
 * Transfert des données SQLite -> MySQL (migration Hostinger).
 *
 * Contexte : la prod Hostinger tournait avec une base SQLite embarquée
 * (prisma/dev/prod.db, remise à l'état seedé à chaque déploiement). On migre
 * vers la base MySQL offerte par Hostinger : ce script copie l'intégralité du
 * contenu de la base SQLite (seed ou données réelles) vers MySQL.
 *
 * Usage :
 *   # DATABASE_URL doit pointer vers la base MySQL (pas file:...)
 *   DATABASE_URL="mysql://u123456789_user:password@localhost:3306/u123456789_coupleplanner" \
 *     yarn ts-node scripts/migrate-sqlite-to-mysql.ts prisma/dev/prod.db
 *
 * - La source SQLite est passée en argument (chemin du fichier .db).
 * - La cible MySQL est lue dans DATABASE_URL ; le client Prisma standard
 *   (@prisma/client, généré depuis prisma/schema.prisma = MySQL) est utilisé.
 * - Le script est idempotent : il vide d'abord les tables MySQL (ordre inverse
 *   des dépendances) puis réinsère tout, en conservant les IDs (uuid) pour
 *   préserver les relations.
 */
import 'dotenv/config';
import { PrismaClient as MysqlClient } from '@prisma/client';
// Client généré depuis prisma/dev/schema.prisma (SQLite) — ne dépend pas de DATABASE_URL.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient: SqliteClient } = require('../prisma/dev-client');

async function main() {
  const sqlitePath = process.argv[2];
  if (!sqlitePath) {
    console.error('Usage: ts-node scripts/migrate-sqlite-to-mysql.ts <chemin-fichier-sqlite>');
    process.exit(1);
  }
  const databaseUrl = process.env.DATABASE_URL ?? '';
  if (!databaseUrl.startsWith('mysql://')) {
    console.error(
      `DATABASE_URL doit être une URL mysql:// (reçu: "${databaseUrl || '(vide)'}"). ` +
        'Passez-la en environnement : DATABASE_URL="mysql://..." yarn ts-node scripts/...'
    );
    process.exit(1);
  }

  const sqlite = new SqliteClient({
    datasources: { db: { url: `file:${sqlitePath}` } },
  });
  const mysql = new MysqlClient();

  try {
    // --- Lecture de la source SQLite ---
    const couples = await sqlite.couple.findMany();
    const users = await sqlite.user.findMany();
    const environments = await sqlite.environment.findMany();
    const tasks = await sqlite.task.findMany();
    const mentalLoadItems = await sqlite.mentalLoadItem.findMany();
    const notificationTokens = await sqlite.notificationToken.findMany();

    console.log(
      `Source SQLite (${sqlitePath}) : ${couples.length} couple(s), ${users.length} user(s), ` +
        `${environments.length} environnement(s), ${tasks.length} tâche(s), ` +
        `${mentalLoadItems.length} item(s) de charge mentale, ${notificationTokens.length} token(s).`
    );

    // --- Vidage de la cible MySQL (ordre inverse des FK) ---
    await mysql.notificationToken.deleteMany();
    await mysql.mentalLoadItem.deleteMany();
    await mysql.task.deleteMany();
    await mysql.environment.deleteMany();
    await mysql.user.deleteMany();
    await mysql.couple.deleteMany();

    // --- Insertion dans MySQL, dans l'ordre des dépendances, IDs conservés ---
    for (const c of couples) {
      await mysql.couple.create({
        data: { id: c.id, createdAt: c.createdAt, inviteCode: c.inviteCode },
      });
    }
    for (const u of users) {
      await mysql.user.create({
        data: {
          id: u.id,
          email: u.email,
          passwordHash: u.passwordHash,
          name: u.name,
          coupleId: u.coupleId,
          calendarFeedToken: u.calendarFeedToken,
          resetTokenHash: u.resetTokenHash,
          resetTokenExpiresAt: u.resetTokenExpiresAt,
        },
      });
    }
    for (const e of environments) {
      await mysql.environment.create({
        data: { id: e.id, coupleId: e.coupleId, userId: e.userId, type: e.type },
      });
    }
    for (const t of tasks) {
      await mysql.task.create({
        data: {
          id: t.id,
          environmentId: t.environmentId,
          title: t.title,
          description: t.description,
          status: t.status,
          startDatetime: t.startDatetime,
          endDatetime: t.endDatetime,
          isAllDay: t.isAllDay,
          createdBy: t.createdBy,
          assignedTo: t.assignedTo,
          proposalStatus: t.proposalStatus,
          createdAt: t.createdAt,
        },
      });
    }
    for (const m of mentalLoadItems) {
      await mysql.mentalLoadItem.create({
        data: {
          id: m.id,
          coupleId: m.coupleId,
          category: m.category,
          type: m.type,
          title: m.title,
          description: m.description,
          frequencyDays: m.frequencyDays,
          dueDate: m.dueDate,
          remindBeforeDays: m.remindBeforeDays,
          renewEveryDays: m.renewEveryDays,
          quantity: m.quantity,
          threshold: m.threshold,
          fullQuantity: m.fullQuantity,
          unit: m.unit,
          ownerId: m.ownerId,
          status: m.status,
          lastDoneAt: m.lastDoneAt,
          nextDueAt: m.nextDueAt,
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
        },
      });
    }
    for (const n of notificationTokens) {
      await mysql.notificationToken.create({
        data: { id: n.id, userId: n.userId, token: n.token, deviceType: n.deviceType },
      });
    }

    console.log('Transfert terminé : MySQL contient maintenant les mêmes données que la source SQLite.');
  } finally {
    await sqlite.$disconnect();
    await mysql.$disconnect();
  }
}

main().catch((err) => {
  console.error('Échec du transfert SQLite -> MySQL :', err);
  process.exit(1);
});
