# 💑 CouplePlanner

Application web/mobile de gestion de tâches pour couples, basée sur le concept des **3 espaces** :

| Espace | Contenu | Visibilité |
|---|---|---|
| **Mon Espace** | Mes tâches privées (environnement `PRIVATE`) | Moi uniquement |
| **Notre Espace** | Tâches communes du couple (environnement `SHARED`) | Les deux |
| **Son Espace** | Tâches communes **assignées au partenaire** | Les deux |

**Stack** : Expo (React Native + Expo Router, iOS/Android/Web) · Node.js + Express + TypeScript · Prisma (SQLite en dev local, PostgreSQL en prod).

L'app va au-delà des tâches : l'onglet **Charge mentale** aide le couple à répartir la charge mentale du quotidien. Une bibliothèque de **131 items** en 12 catégories (alimentation & cuisine, hygiène & santé, ménage & logement, admin & finance, social, logistique & transport, vêtements, numérique, sécurité, poêle à pellets, animaux de compagnie, jardin) est instanciée en items suivis, chacun typé (`RECURRING` tous les X jours, `STOCK` avec seuil d'alerte, `DEADLINE` avec alerte J-X et renouvellement, `ONE_OFF`) et **assigné à un membre du couple** — le tableau de bord montre qui porte quoi, par catégorie, avec les retards/stocks bas.

## Arborescence

```
CouplePlanner/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # Modèle de données PROD (PostgreSQL, enums natifs)
│   │   ├── dev/schema.prisma      # Modèle DEV local (SQLite fichier, enums en String)
│   │   └── seed.ts                # Données de démo (Alice & Bob)
│   └── src/
│       ├── server.ts              # Point d'entrée
│       ├── app.ts                 # Config Express (CORS, routes, erreurs)
│       ├── lib/prisma.ts          # Client Prisma partagé
│       ├── middleware/auth.ts     # JWT (signToken + requireAuth)
│       ├── routes/                # auth, tasks, notifications
│       ├── controllers/           # Logique des endpoints
│       └── services/
│           ├── voiceAnalyse.service.ts   # IA vocale MOCKÉE (extraction titre/espace/date)
│           └── conflict.service.ts       # Détection de conflit d'agenda
└── frontend/
    ├── app/
    │   ├── _layout.tsx            # AuthProvider racine
    │   ├── index.tsx              # Redirection login / accueil
    │   ├── login.tsx              # Écran de connexion
    │   └── (tabs)/                # Onglets : Accueil + Espaces (sous-onglets Mon/Notre/Son) + Propositions + Agenda + Charge mentale
    ├── components/
    │   ├── HomeScreen.tsx         # Page d'accueil : bienvenue, tâches & charge mentale du jour, ajout rapide
    │   ├── EspacesScreen.tsx      # Onglet « Espaces » : sous-onglets Mon/Notre/Son au-dessus de SpaceScreen
    │   ├── SpaceScreen.tsx        # Liste de tâches + bouton micro flottant
    │   ├── TaskCard.tsx           # Carte de tâche (tap = changement de statut)
    │   └── VoiceModal.tsx         # Dictée simulée + POP-UP de validation IA
    ├── lib/                       # api.ts, auth-context.tsx, notify.ts
    └── types.ts
```

## Démarrage local

### 1. Base de données

**Aucune à lancer** : en dev local, la base est un simple fichier **SQLite** (`backend/prisma/dev/dev.db`), créé automatiquement. Plus besoin de Docker/PostgreSQL.

(La production sur alwaysdata reste sur PostgreSQL — voir `DEPLOY.md`.)

### 2. Backend

```bash
cd backend
cp .env.example .env          # DATABASE_URL="file:./dev.db" par défaut (SQLite)
yarn install                  # génère aussi le client Prisma dev (SQLite)
yarn prisma:migrate:dev-db    # crée le fichier SQLite + applique le schéma dev
yarn seed                     # comptes de démo + tâches
yarn dev                      # API sur http://localhost:3000
```

> Pour repartir d'une base vierge en dev : `yarn prisma:reset-dev` (reset SQLite + seed).
> Schéma modifié ? `yarn prisma:migrate:dev-db` régénère la migration SQLite.

### 3. Frontend

```bash
cd frontend
yarn install
yarn expo start                # puis "w" pour le web, ou scanner le QR code
```

> 📱 **Test sur téléphone** : le backend doit être joignable depuis le mobile.
> Lancez Expo avec l'IP de votre machine :
> `EXPO_PUBLIC_API_URL=http://192.168.1.X:3000 yarn expo start`

### Comptes de démo

- `alice@demo.fr` / `password123`
- `bob@demo.fr` / `password123`

### Création de comptes (couple lié)

Chaque partenaire a son propre compte, liés par un **code d'invitation** :

1. Personne A → « Créer un compte » → crée son couple → une bannière affiche un **code** (ex : `J5EK8K`).
2. Personne A partage le code.
3. Personne B → « Créer un compte » → active « J'ai un code d'invitation » → saisit le code → rejoint le couple.

Un couple est limité à **2 membres** ; l'espace commun est créé avec le 1er compte, l'espace privé de chacun à son inscription.

## Scénarios de test

**🎤 Création vocale (fonctionnalité phare)**
1. Connectez-vous avec Alice, appuyez sur le bouton micro flottant.
2. Appuyez sur **Dicter** et parlez (ex : « Ajoute à notre liste de réparer la voiture ce samedi »), ou tapez le texte.
3. L'IA (Gemini) extrait : titre « Réparer la voiture », espace « Notre Espace », date « Prochain samedi ».
4. Corrigez si besoin dans la pop-up, puis **Confirmer**.

> 🎙️ **Reconnaissance vocale** : fonctionne dans **Chrome** (`yarn web`) sans configuration, et sur iOS/Android via un **build de dev** (`npx expo run:ios` / `run:android`) — pas dans Expo Go (module natif). Sans micro disponible, le champ texte reste utilisable en repli.

**⚠️ Conflit d'agenda**
Le seed crée une tâche **privée** pour Bob samedi prochain de 10h à 12h.
Avec Alice, dictez : `Ajoute à notre liste un brunch samedi à 10h` → à la confirmation,
l'alerte « Le partenaire a déjà un engagement privé sur ce créneau » s'affiche,
**sans révéler le titre** de la tâche privée de Bob.

## API

| Méthode | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/login` | Connexion → JWT + infos partenaire |
| GET | `/api/dashboard` | Page d'accueil : tâches du jour (non terminées, datées aujourd'hui ou en retard), charge mentale du jour (en retard / à venir / stock bas) et propositions en attente |
| GET | `/api/auth/me` | Profil courant |
| GET | `/api/tasks?space=mine\|ours\|partner` | Tâches filtrées par espace |
| POST | `/api/tasks` | Création (renvoie `has_conflict` si créneau privé du partenaire) |
| PATCH | `/api/tasks/:id` | Changement de statut |
| POST | `/api/tasks/voice-analyse` | Analyse IA mockée d'un texte dicté |
| GET | `/api/calendar?from=…&to=…` | Événements datés du couple sur une plage (privés du partenaire opacifiés « Occupé ») |
| POST | `/api/notification-tokens` | Enregistrement d'un token push |
| GET | `/api/mental-load/?category=&owner=&filter=` | Items de charge mentale (filtres : `overdue`, `due_soon`, `low_stock`, `todo`) |
| GET | `/api/mental-load/stats` | Répartition de la charge par membre et par catégorie |
| GET | `/api/mental-load/catalog` | Bibliothèque de suggestions (avec indicateur `alreadyAdded`) |
| POST | `/api/mental-load/` | Création d'un item (`owner: me\|partner\|none`) |
| PATCH | `/api/mental-load/:id` | Mise à jour (dont réassignation du porteur) |
| POST | `/api/mental-load/:id/complete` | Valide l'item (récurrent → prochaine échéance, stock → réappro, échéance renouvelable → date repoussée) |
| POST | `/api/mental-load/:id/consume` | Décrémente un stock de 1 |
| DELETE | `/api/mental-load/:id` | Suppression |

## Limites du MVP / pistes d'évolution

- **IA vocale** : `voiceAnalyseAI.service.ts` appelle Google Gemini (palier gratuit) en extraction structurée ; sans `GEMINI_API_KEY`, repli automatique sur le mock regex `voiceAnalyse.service.ts`. Côté client, le Speech-to-Text reste à brancher (`expo-speech-recognition`).
- **Auth** : token JWT gardé en mémoire (perdu au refresh) — persister avec `expo-secure-store` ; ajouter l'inscription et l'invitation du partenaire.
- **Notifications** : les tokens sont stockés mais aucun push n'est envoyé (brancher Expo Push Notifications).
- **Fuseaux horaires** : dates gérées en heure locale du serveur — passer à un stockage UTC + TZ utilisateur.
