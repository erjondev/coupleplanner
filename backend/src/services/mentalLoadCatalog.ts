/**
 * Bibliothèque de suggestions d'items de charge mentale.
 *
 * C'est la liste exhaustive des choses auxquelles un couple doit penser,
 * organisée en 9 catégories. Chaque suggestion propose un type par défaut
 * (RECURRING / STOCK / DEADLINE / ONE_OFF) et des paramètres raisonnables
 * (fréquence, seuil de stock, fenêtre d'alerte...) que l'utilisateur peut
 * ensuite personnaliser.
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
    label: 'Alimentation & courses',
    items: [
      R('Vérifier les stocks (placards, frigo, congélateur)', 7, 'Savoir ce qu’il reste'),
      R('Planifier les repas de la semaine', 7, 'Goûts, régimes et envies de chacun'),
      R('Faire la liste de courses', 7, 'Ce qui manque, en anticipant les ruptures'),
      R('Faire les courses', 7, 'Choisir le magasin (promo, qualité, distance)'),
      R('Vérifier les dates de péremption', 30),
      R('Prévoir un repas de secours (maladie, retard, invités surprise)', 30),
      R('Mettre à jour allergies, intolérances et préférences de chacun', 90),
      R('Laver, trier et ranger les courses à l’arrivée', 7),
      R('Nettoyer le frigo', 30),
      R('Dégivrer le congélateur', 180),
      R('Changer le filtre de la machine à café', 90),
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
      S('Produits d’hygiène féminine (règles)', 'unités', 2, 8, 'Tailles et préférences de chacun'),
      S('Boîte à pharmacie (paracétamol, pansements, thermomètre)', 'articles', 2, 6),
      R('Prendre les rendez-vous médicaux (les siens + ceux du partenaire)', 30),
      R('Suivre résultats, ordonnances et renouvellements', 30),
      R('Vérifier les dates de péremption des médicaments', 90),
      R('Suivre vaccins, bilans et dépistages', 365),
      O('Noter qui appeler en cas de problème (médecin de garde, pharmacie de nuit)'),
      R('Laver et changer les serviettes à bonne fréquence', 7),
      R('Nettoyer brosses à dents, peignes et éponges', 14),
    ],
  },
  {
    category: 'HOME',
    label: 'Ménage & logement',
    items: [
      O('Définir le planning de ménage (quoi nettoyer, à quelle fréquence)'),
      R('Laver, étendre, plier et ranger le linge', 3),
      R('Trier le linge sale (couleurs, délicat, 30°/40°/60°)', 3),
      R('Repasser (ou choisir ce qui peut ne pas l’être)', 7),
      R('Changer les draps', 14),
      R('Nettoyer vitres, four, hotte et micro-ondes', 30),
      R('Dépoussiérer les surfaces invisibles (meubles, plinthes, radiateurs)', 30),
      R('Sortir les poubelles le bon jour', 3),
      S('Sacs poubelle de rechange', 'sacs', 2, 10, 'Changer le sac avant qu’il soit plein'),
      R('Aérer, gérer l’humidité et le chauffage', 7),
      R('Entretenir les plantes (arrosage, rempotage, lumière)', 7),
      R('Nettoyer les filtres (lave-linge, lave-vaisselle, clim, VMC)', 90),
      R('Détartrer bouilloire, machine à café et douche', 30),
    ],
  },
  {
    category: 'ADMIN',
    label: 'Administratif & financier',
    items: [
      R('Payer les factures avant les relances (électricité, internet, téléphone, assurances)', 30),
      R('Vérifier les prélèvements automatiques (les montants ont-ils changé ?)', 30),
      D('Déclarer les impôts et rassembler les justificatifs', 365, 30),
      R('Vérifier les abonnements (renouvellements, encore utiles ?)', 90),
      D('Renouveler le passeport', 3650, 180),
      D('Renouveler la carte d’identité', 3650, 180),
      D('Renouveler l’assurance auto', 365, 30),
      R('Lire et répondre au courrier (convocations, relances, pubs)', 7),
      O('Gérer un litige en cours (colis perdu, facture erronée, SAV)'),
      R('Archiver les documents importants', 90),
      R('Gérer les comptes bancaires (virements, découvert, épargne)', 7),
    ],
  },
  {
    category: 'SOCIAL',
    label: 'Social & relationnel',
    items: [
      R('Vérifier les anniversaires, mariages et naissances à venir', 7),
      R('Prévoir les cadeaux (trouver quoi offrir)', 30),
      R('Écrire cartes et messages (remerciements, vœux)', 30),
      O('Organiser un repas de famille ou une réunion'),
      R('Maintenir le lien avec les proches (appeler, répondre aux messages)', 7),
      O('Gérer une relation avec la belle-famille'),
      R('Savoir qui est malade ou traverse un moment difficile', 7),
      O('Préparer les invitations et répondre aux invitations reçues'),
      R('Suivre la vie sociale du couple (qui voit qui, quand, comment)', 7),
    ],
  },
  {
    category: 'LOGISTICS',
    label: 'Logistique & transport',
    items: [
      R('Vérifier le niveau d’essence / la recharge du véhicule', 7),
      D('Prendre rendez-vous pour l’entretien et le contrôle technique', 365, 30),
      D('Renouveler la vignette', 365, 30),
      R('Gérer les transports (billets, abonnements, grèves, retards)', 7),
      R('Planifier les trajets (courses, rendez-vous, déplacements)', 7),
      R('Gérer le courrier postal et les colis (aller chercher, renvoyer)', 3),
      R('Entretenir les vélos (pression, chaîne, freins)', 30),
    ],
  },
  {
    category: 'CLOTHING',
    label: 'Vêtements & objets',
    items: [
      R('Repérer ce qui est troué, usé ou trop petit', 30),
      R('Acheter les vêtements de rechange avant la rupture de stock', 30),
      R('Gérer les chaussures (usure, imperméabilisation, entretien)', 90),
      R('Réparer ou décider de jeter (bouton, couture, semelle)', 30),
      R('Ranger les vêtements saisonniers (manteaux ↔ shorts)', 180),
      R('Entretenir bijoux, montres et accessoires', 180),
    ],
  },
  {
    category: 'DIGITAL',
    label: 'Énergie & numérique',
    items: [
      S('Piles et ampoules de rechange', 'articles', 2, 6, 'Télécommandes, détecteurs de fumée…'),
      R('Changer ampoules et piles quand nécessaire', 30),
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
      R('Mettre à jour le kit de premiers secours', 180),
      R('Vérifier numéros d’urgence et garanties constructeur', 365),
      R('Vérifier les serrures et les clés de secours', 365),
      R('Anticiper les saisons (chauffage, clim, neige)', 180),
    ],
  },
];

/** Aplatit le catalogue (utile pour le seed). */
export function allCatalogItems(): (CatalogItemSuggestion & { category: MentalLoadCategoryValue })[] {
  return MENTAL_LOAD_CATALOG.flatMap((c) => c.items.map((i) => ({ ...i, category: c.category })));
}
