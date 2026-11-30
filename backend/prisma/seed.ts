/**
 * Seed de démonstration :
 *  - 1 couple : Alice & Bob (mot de passe : "password123")
 *  - 3 environnements : privé Alice, privé Bob, commun
 *  - Quelques tâches, dont une tâche PRIVÉE de Bob samedi prochain (10h-12h)
 *    pour tester la détection de conflit lors de la création d'une tâche SHARED.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
// Instance partagée avec l'app : choisit automatiquement le client dev (SQLite)
// ou prod (PostgreSQL) selon DATABASE_URL (voir src/lib/prisma.ts).
import { prisma } from '../src/lib/prisma';
import { allCatalogItems } from '../src/services/mentalLoadCatalog';

/** Retourne le prochain jour de la semaine demandé (0 = dimanche ... 6 = samedi). */
function nextWeekday(day: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  let diff = (day - d.getDay() + 7) % 7;
  if (diff === 0) diff = 7;
  d.setDate(d.getDate() + diff);
  return d;
}

function at(base: Date, hours: number, minutes = 0): Date {
  const d = new Date(base);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

async function main() {
  // Nettoyage (idempotent)
  await prisma.mentalLoadItem.deleteMany();
  await prisma.task.deleteMany();
  await prisma.notificationToken.deleteMany();
  await prisma.environment.deleteMany();
  await prisma.user.deleteMany();
  await prisma.couple.deleteMany();

  const passwordHash = await bcrypt.hash('password123', 10);

  const couple = await prisma.couple.create({ data: {} });

  const alice = await prisma.user.create({
    data: { email: 'alice@demo.fr', name: 'Alice', passwordHash, coupleId: couple.id },
  });
  const bob = await prisma.user.create({
    data: { email: 'bob@demo.fr', name: 'Bob', passwordHash, coupleId: couple.id },
  });

  const envAlice = await prisma.environment.create({
    data: { coupleId: couple.id, userId: alice.id, type: 'PRIVATE' },
  });
  const envBob = await prisma.environment.create({
    data: { coupleId: couple.id, userId: bob.id, type: 'PRIVATE' },
  });
  const envShared = await prisma.environment.create({
    data: { coupleId: couple.id, userId: null, type: 'SHARED' },
  });

  const saturday = nextWeekday(6);

  await prisma.task.createMany({
    data: [
      // Tâche privée d'Alice
      {
        environmentId: envAlice.id,
        title: 'Séance de yoga',
        status: 'TODO',
        createdBy: alice.id,
        assignedTo: alice.id,
        startDatetime: at(saturday, 8),
        endDatetime: at(saturday, 9),
      },
      // Tâche privée de Bob -> déclenche le conflit si Alice crée une tâche
      // SHARED samedi entre 10h et 12h
      {
        environmentId: envBob.id,
        title: 'Rendez-vous surprise (secret)',
        status: 'TODO',
        createdBy: bob.id,
        assignedTo: bob.id,
        startDatetime: at(saturday, 10),
        endDatetime: at(saturday, 12),
      },
      // Tâches communes
      {
        environmentId: envShared.id,
        title: 'Faire les courses de la semaine',
        status: 'TODO',
        createdBy: alice.id,
        isAllDay: true,
        startDatetime: saturday,
        endDatetime: at(saturday, 23, 59),
      },
      {
        environmentId: envShared.id,
        title: 'Appeler le plombier',
        status: 'IN_PROGRESS',
        createdBy: alice.id,
        assignedTo: bob.id, // apparaît dans "Son Espace" côté Alice
      },
    ],
  });

  // --- Charge mentale : on instancie toute la bibliothèque de suggestions ---
  // Répartition de démo entre Alice, Bob et « non assigné » (tous les 7e items).
  const catalog = allCatalogItems();
  const dayMs = 86400000;
  const now = new Date();

  await prisma.mentalLoadItem.createMany({
    data: catalog.map((item, i) => {
      const ownerId = i % 7 === 6 ? null : i % 2 === 0 ? alice.id : bob.id;
      const freq = item.frequencyDays ?? 7;
      const data: any = {
        coupleId: couple.id,
        category: item.category,
        type: item.type,
        title: item.title,
        description: item.description ?? null,
        frequencyDays: item.type === 'RECURRING' ? freq : null,
        remindBeforeDays: item.remindBeforeDays ?? (item.type === 'DEADLINE' ? 30 : null),
        renewEveryDays: item.renewEveryDays ?? null,
        quantity: item.type === 'STOCK' ? (item.quantity ?? 5) : null,
        threshold: item.type === 'STOCK' ? (item.threshold ?? 1) : null,
        fullQuantity: item.type === 'STOCK' ? (item.fullQuantity ?? 5) : null,
        unit: item.unit ?? null,
        ownerId,
        status: 'TODO',
        // Récurrents : prochaine échéance = création + fréquence
        nextDueAt: item.type === 'RECURRING' ? new Date(now.getTime() + freq * dayMs) : null,
      };

      // Quelques états dérivés de démo
      if (item.title === 'Papier toilette') data.quantity = 1; // stock bas (seuil 2)
      if (item.title === 'Dentifrice') data.quantity = 0; // rupture
      if (item.title === 'Sortir les poubelles et le tri au bon jour') {
        data.lastDoneAt = new Date(now.getTime() - 10 * dayMs);
        data.nextDueAt = new Date(now.getTime() - 3 * dayMs); // en retard
      }
      if (item.title === 'Changer les draps') {
        data.lastDoneAt = new Date(now.getTime() - 13 * dayMs);
        data.nextDueAt = new Date(now.getTime() + 1 * dayMs); // à venir demain
      }
      if (item.title.startsWith('Déclarer les impôts')) {
        data.dueDate = new Date(now.getTime() + 20 * dayMs); // échéance dans 20 j (alerte J-30)
      }
      if (item.title === 'Renouveler l’assurance auto') {
        data.dueDate = new Date(now.getTime() - 10 * dayMs); // échéance dépassée
      }
      return data;
    }),
  });

  console.log('✅ Seed terminé.');
  console.log('   Comptes : alice@demo.fr / bob@demo.fr — mot de passe : password123');
  console.log(`   Conflit de démo : Bob est occupé (privé) samedi ${saturday.toLocaleDateString('fr-FR')} de 10h à 12h`);
  console.log(`   Charge mentale : ${catalog.length} items de la bibliothèque instanciés (onglet « Charge mentale »)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
