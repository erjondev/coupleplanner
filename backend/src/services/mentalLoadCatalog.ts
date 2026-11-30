/**
 * Bibliothèque de suggestions d'items de charge mentale.
 *
 * Liste exhaustive des choses auxquelles un couple doit penser (source :
 * chargemental.pdf), organisée en 12 catégories. Chaque suggestion propose
 * un type par défaut (RECURRING / STOCK / DEADLINE / ONE_OFF) et des
 * paramètres raisonnables (fréquence, seuil de stock, fenêtre d'alerte...)
 * que l'utilisateur peut ensuite personnaliser.
 *
 * Sert à :
 *  - GET /api/mental-load/catalog (l'UI propose ces items en un clic)
 *  - le seed de démo
 */
import { MentalLoadCategoryValue, MentalLoadItemTypeValue } from '../lib/enums';

export interface CatalogItemSuggestion {
  title: string;
  description?: string;
  type: MentalLoadItemTypeValue;
  /** RECURRING : tous les X jours. */
  frequencyDays?: number;
  /** DEADLINE : alerte J-X avant l'échéance. */
  remindBeforeDays?: number;
  /** DEADLINE : après validation, l'échéance est repoussée de X jours. */
  renewEveryDays?: number;
  /** STOCK : quantité initiale (= fullQuantity), seuil d'alerte, quantité cible. */
  quantity?: number;
  threshold?: number;
  fullQuantity?: number;
  unit?: string;
}

export interface CatalogCategory {
  category: MentalLoadCategoryValue;
  label: string;
  items: CatalogItemSuggestion[];
}

const R = (title: string, frequencyDays: number, description?: string): CatalogItemSuggestion => ({
  title,
  description,
  type: 'RECURRING',
  frequencyDays,
});

const S = (
  title: string,
  unit: string,
  threshold: number,
  fullQuantity: number,
  description?: string
): CatalogItemSuggestion => ({
  title,
  description,
  type: 'STOCK',
  quantity: fullQuantity,
  threshold,
  fullQuantity,
  unit,
});

const D = (
  title: string,
  renewEveryDays: number | null,
  remindBeforeDays = 30,
  description?: string
): CatalogItemSuggestion => ({
  title,
  description,
  type: 'DEADLINE',
  renewEveryDays: renewEveryDays ?? undefined,
  remindBeforeDays,
});

const O = (title: string, description?: string): CatalogItemSuggestion => ({
  title,
  description,
  type: 'ONE_OFF',
});

export const MENTAL_LOAD_CATALOG: CatalogCategory[] = [
  {
    category: 'FOOD',
    label: 'Alimentation & courses / Cuisine',
    items: [
      R('Vérifier les stocks (placards, frigo, congélateur)', 7, 'Savoir ce qu’il reste'),
      R('Planifier les repas de la semaine', 7, 'Goûts, régimes et envies de chacun'),
      R('Lister ce qui manque et anticiper les ruptures de stock', 7),
      R('Choisir où acheter (promos, parcours…)', 7),
      R('Faire la liste des courses', 7),
      R('Faire les courses', 7),
      R('Gérer les dates de péremption et trier le frigo', 30),
      R('Prévoir un repas pour les imprévus (maladie, retard, invités surprise)', 30),
      R('Laver, trier et ranger les courses à l’arrivée', 7),
      R('Entretenir les appareils (frigo, congélateur, filtre machine à café)', 30),
      R('Arroser les plantes (cuisine)', 3),
      R('Gestion des poubelles / tri (cuisine)', 3),
      R('Cuisiner', 1),
      R('Faire la vaisselle', 1),
      R('Ranger et nettoyer la cuisine', 7),
      R('Sortir le compost', 3),
      R('Laver le compost', 14),
    ],
  },
  {
    category: 'HYGIENE',
    label: 'Hygiène & santé',
    items: [
      S('Dentifrice', 'tubes', 1, 3),
      S('Gel douche', 'flacons', 1, 2),
      S('Shampoing', 'flacons', 1, 2),
      S('Papier toilette', 'rouleaux', 2, 6),
      S('Boîte à pharmacie (paracétamol, pansements, thermomètre)', 'articles', 2, 6),
      R('Prendre les rendez-vous médicaux', 30),
      R('Se souvenir des résultats, ordonnances, renouvellements', 30),
      R('Vérifier les dates de péremption des médicaments', 90),
      R('Suivre les vaccins, bilans et dépistages', 365),
      O('Savoir qui appeler en cas de problème (médecin de garde, pharmacie de nuit)'),
      R('Laver et changer les serviettes à bonne fréquence', 7),
      R('Nettoyer / changer brosses à dents, brossettes, peignes, éponges', 14),
      R('Changer les rouleaux de papier toilette (et jeter les vides)', 7),
      R('Ménage de la salle de bain (siphon, évier, WC)', 7),
    ],
  },
  {
    category: 'HOME',
    label: 'Ménage & logement',
    items: [
      O('Savoir ce qui doit être nettoyé et à quelle fréquence (planning de ménage)'),
      R('Laver, étendre, plier et ranger le linge', 3),
      R('Trier le linge sale (couleurs, délicat, 30°/40°/60°)', 3),
      R('Repasser (ou choisir ce qui peut ne pas l’être)', 7),
      R('Changer les draps', 14),
      R('Nettoyer vitres, four, hotte, micro-ondes', 30),
      R('Dépoussiérer les surfaces invisibles (meubles, plinthes, radiateurs)', 30),
      R('Sortir les poubelles et le tri au bon jour', 3),
      R('Rentrer les poubelles / le bac de tri', 3),
      S('Sacs poubelle de rechange', 'sacs', 2, 10, 'Changer le sac avant qu’il soit plein'),
      R('Aérer, gérer l’humidité et le chauffage', 7),
      R('Entretenir les plantes (arrosage, rempotage, lumière)', 7),
      R('Nettoyer les filtres (lave-linge, lave-vaisselle, clim, VMC)', 90),
      R('Détartrer bouilloire, machine à café, douche', 30),
      R('Passer l’aspirateur', 7),
      R('Passer la serpillère', 7),
      R('Laver les tables et chaises', 14),
    ],
  },
  {
    category: 'ADMIN',
    label: 'Administratif & financier',
    items: [
      R('Payer les factures avant les relances (électricité, internet, téléphone, assurances)', 30),
      R('Vérifier les prélèvements automatiques (les montants ont-ils changé ?)', 30),
      D('Déclarer les impôts et rassembler les justificatifs', 365, 30),
      R('Gérer les abonnements (renouvellements, encore utiles ?)', 90),
      D('Renouveler le passeport', 3650, 180),
      D('Renouveler la carte d’identité', 3650, 180),
      R('Suivre les échéances (passeport, carte d’identité, assurance auto)', 90),
      R('Lire et répondre au courrier (convocations, relances, pubs)', 7),
      O('Gérer un litige en cours (colis perdu, facture erronée, SAV)'),
      R('Archiver les documents importants', 90),
      R('Gérer les comptes bancaires (virements, découvert, épargne)', 7),
      R('Vérifier la mensualisation de la taxe foncière', 30),
    ],
  },
  {
    category: 'SOCIAL',
    label: 'Social & relationnel',
    items: [
      R('Se souvenir des anniversaires, mariages, naissances', 7),
      R('Acheter les cadeaux (trouver quoi offrir)', 30),
      R('Écrire les cartes et les messages', 30),
      O('Organiser un repas de famille ou une réunion'),
      R('Maintenir le lien avec les proches (appeler, répondre aux messages)', 7),
      O('Gérer une relation avec la belle-famille'),
      R('Savoir qui est malade ou traverse un moment difficile', 7),
      O('Préparer les invitations et répondre aux invitations reçues'),
      R('Gérer la vie sociale du couple (qui voit qui, quand, comment)', 7),
      R('Gérer l’organisation des vacances', 30),
      R('Gérer les sorties à deux', 7),
      R('Gérer les loisirs', 30),
      R('Gérer les sorties sportives', 7),
    ],
  },
  {
    category: 'LOGISTICS',
    label: 'Logistique & transport',
    items: [
      R('Vérifier le niveau d’essence / la recharge du véhicule', 7),
      D('Prendre rendez-vous pour l’entretien et le contrôle technique', 365, 30),
      D('Renouveler l’assurance auto', 365, 30),
      R('Gérer les transports (billets, abonnements, grèves, retards)', 7),
      R('Planifier les trajets (courses, rendez-vous, déplacements)', 7),
      R('Gérer le courrier postal et les colis (aller chercher, renvoyer)', 3),
      R('Anticiper les RDV garage', 30),
      R('Anticiper les paiements', 30),
    ],
  },
  {
    category: 'CLOTHING',
    label: 'Vêtements & objets',
    items: [
      R('Savoir ce qui est troué, usé, trop petit', 30),
      R('Acheter les vêtements de rechange avant la rupture de stock', 30),
      R('Gérer les chaussures (usure, imperméabilisation, entretien)', 90),
      R('Réparer ou décider de jeter (bouton, couture, semelle)', 30),
      R('Gérer les vêtements saisonniers (ranger les manteaux, sortir les shorts)', 180),
      R('Entretenir bijoux, montres et accessoires', 180),
    ],
  },
  {
    category: 'DIGITAL',
    label: 'Énergie & numérique',
    items: [
      S('Piles et ampoules de rechange', 'articles', 2, 6, 'Télécommandes, détecteurs de fumée…'),
      R('Changer les ampoules et les piles (télécommandes, détecteurs de fumée)', 30),
      R('Gérer les mots de passe et les mises à jour', 90),
      R('Sauvegarder les données importantes', 30),
      R('Nettoyer les appareils (clavier, écran, téléphone)', 30),
      R('Gérer le stockage (photos, fichiers, espace cloud)', 90),
      R('Renouveler ou résilier les abonnements numériques', 90),
    ],
  },
  {
    category: 'SAFETY',
    label: 'Sécurité & prévention',
    items: [
      R('Vérifier les détecteurs de fumée et l’extincteur', 180),
      R('Avoir un kit de premiers secours à jour', 180),
      R('Connaître les numéros d’urgence et les garanties constructeur', 365),
      R('Vérifier les serrures et les clés de secours', 365),
      R('Anticiper les saisons (chauffage, clim, neige)', 180),
    ],
  },
  {
    category: 'POELE',
    label: 'Poêle à pellets',
    items: [
      S('Pellets', 'sacs', 2, 10, 'Acheter les pellets avant la rupture'),
      D('Gestion du ramonage annuel', 365, 30),
      R('Remplir la réserve de pellets', 7),
      R('Nettoyer et remplir le poêle', 7),
      R('Programmer le poêle', 30),
      R('Nettoyer la vitre du poêle', 7),
    ],
  },
  {
    category: 'PETS',
    label: 'Animaux de compagnie',
    items: [
      S('Stock animal (croquettes, pâtée, litière, produits vétérinaires)', 'articles', 3, 10),
      R('Gestion des rendez-vous vétérinaire', 90),
      D('Paiement de la mutuelle animale', 365, 30),
      R('S’occuper de l’animal (jeu, brosse)', 7),
      R('Remettre des croquettes', 3),
      R('Mettre de la pâtée', 1),
      R('Mettre de l’eau', 1),
      R('Vider la litière', 2),
      R('Remettre de la litière propre', 7),
      S('Sacs poubelle pour la litière', 'sacs', 2, 10),
    ],
  },
  {
    category: 'GARDEN',
    label: 'Jardin',
    items: [
      R('Enlever les feuilles mortes', 14),
      R('Nettoyer la terrasse', 30),
      R('Tailler les plantes', 30),
      R('Planter', 30),
      R('Faire des semis et boutures', 30),
      R('Arroser le jardin', 2),
      R('Tondre', 7),
      R('Ramasser / cueillir', 7),
      R('S’occuper des cabanes et mangeoires', 30),
      R('S’occuper du compost', 14),
      R('Enlever les mauvaises herbes', 14),
      R('Nettoyer le mobilier de jardin', 30),
      R('Préparer l’hiver (paillages…)', 180),
      R('Débroussailler', 30),
      R('Gestion des fossés / de l’eau', 30),
      R('Gestion de la microstation', 90),
    ],
  },
];

/** Aplatit le catalogue (utile pour le seed). */
export function allCatalogItems(): (CatalogItemSuggestion & { category: MentalLoadCategoryValue })[] {
  return MENTAL_LOAD_CATALOG.flatMap((c) => c.items.map((i) => ({ ...i, category: c.category })));
}
