# Déploiement sur Hostinger — hébergement partagé (hPanel)

Cible : domaine **`coupleplanner.fr`** (créé via Hostinger, DNS pointant sur l'hébergement partagé hPanel).

Hostinger partagé ne propose **pas PostgreSQL** (MySQL uniquement) et ne permet
pas de lancer `yarn install`/`tsc` sur le serveur. Stratégie retenue :

- **Base de données** : la base **MySQL** offerte par Hostinger (créée dans hPanel).
  Le schéma Prisma de production (`backend/prisma/schema.prisma`) est passé de
  PostgreSQL à MySQL (provider `mysql`, `utf8mb4`, ENUM natifs, `@db.Text` pour les
  textes libres, `@db.Char(36)` pour les UUID). Le backend choisit automatiquement le
  client Prisma MySQL quand `DATABASE_URL` commence par `mysql://`
  ([backend/src/lib/prisma.ts](backend/src/lib/prisma.ts)) — aucun changement de code
  applicatif (aucune requête SQL brute dans le projet). **Les données sont persistantes**
  entre les déploiements.
- **Tout se compile en local** : on upload seulement le paquet précompilé. Le serveur
  ne fait tourner que `node dist/server.js`.

## Architecture retenue

| Brique | Où (hPanel) | URL |
|---|---|---|
| Frontend (web) | Déploiement **GitHub automatique** (build `frontend/` → servi à la racine) | `https://coupleplanner.fr/ ` |
| Backend (API) | App Node.js sur le sous-domaine `api.coupleplanner.fr` (upload manuel du paquet) | `https://api.coupleplanner.fr/` |
| Base de données | Base **MySQL** `uXXXX_coupleplanner` (hPanel > Databases) | — |

Le frontend et l'API étant sur **deux domaines différents**, le frontend appelle l'API
en URL absolue (`EXPO_PUBLIC_API_URL=https://api.coupleplanner.fr`) et le CORS est restreint
via `CORS_ORIGIN=https://coupleplanner.fr,https://www.coupleplanner.fr`.

> ⚠️ **Plan Premium = pas d'app Node.js.** La fonctionnalité hPanel
> *Setup Node.js App* n'existe que sur les plans **Business** et **Cloud** (sur Premium,
> la recherche hPanel « node » ne renvoie rien). Deux options :
> 1. **Upgrader le plan en Business** → la procédure ci-dessous s'applique telle quelle
>    (sous-domaine `api.coupleplanner.fr` + app Node.js chez Hostinger) ;
> 2. **Garder le plan Premium** et héberger l'API sur un hébergeur Node gratuit externe
>    (ex: alwaysdata — voir `DEPLOY.md`), le frontend Hostinger pointant alors vers
>    `EXPO_PUBLIC_API_URL=https://<api-externe>` avec `CORS_ORIGIN` ajusté côté API.

---

## 0. Prérequis dans hPanel (à faire une fois)

1. **Activer SSH** : hPanel → *Advanced* → *SSH Access* → ON, définir un mot de passe.
   Noter : **hôte SSH**, **port** et **user** (affichés dans cette page ou sur le Dashboard).
   Remplacer ci-dessous `__SSH_USER__` et `__SSH_HOST__`.
   > **Le port 22 est fermé** sur l'hébergement partagé Hostinger (testé :
   > `91.108.101.47:22` ne répond pas). Le SSH écoute sur le **port 65002**
   > (ouvert, confirmé) — hPanel l'indique dans *SSH Access*. Utilise
   > systématiquement `-p 65002` (ssh) / `-P 65002` (scp, P majuscule) :
   > `ssh -p 65002 __SSH_USER__@__SSH_HOST__`.
   > Si même le 65002 est filtré par ton FAI, passe par le **plan B sans SSH**
   > ci-dessous (File Manager hPanel ou FTP port 21, lui ouvert).
2. **Créer le sous-domaine API** : hPanel → *Domains* → *Subdomains* → créer `api.coupleplanner.fr`.
   (Son document root sera ignoré : l'app Node.js prend le relais sur ce sous-domaine.)
3. **Créer la base MySQL** : hPanel → *Databases* → *MySQL Databases* → *Create a new database*.
   Noter le **nom de la base**, le **nom d'utilisateur** créé et son **mot de passe** —
   Hostinger préfixe automatiquement (`u123456789_...`). L'hôte de connexion depuis le
   serveur Node est `localhost`, port `3306` (hPanel l'indique à côté de la base).
   Créer aussi un **utilisateur MySQL** avec tous les privilèges sur cette base si ce
   n'est pas déjà le vôtre.
4. hPanel émet automatiquement un **certificat SSL gratuit** (Let's Encrypt) pour le
   domaine et ses sous-domaines — rien à faire, vérifier juste qu'il est actif
   (hPanel → *Security* → *SSL*).

En local : `yarn` installé, `rsync` (préinstallé sur macOS/Linux).

### Plan B : upload sans SSH (File Manager hPanel)

Si le SSH est bloqué des deux côtés, tout se fait dans le navigateur :
1. hPanel → *Files* → *File Manager* → créer le dossier `coupleplanner-backend` à la racine.
2. Bouton **Upload** → envoyer `backend/coupleplanner-backend-hostinger.tar.gz` (~146 Mo).
3. Clic droit sur l'archive → **Extract** → extraire dans `coupleplanner-backend/`.
4. Supprimer l'archive. Le reste (app Node.js + variables) se fait entièrement dans hPanel.

Variante si l'upload web est limité en taille : hPanel → *Files* → *FTP Accounts* →
créer un compte FTP (hôte = `__SSH_HOST__`, **port 21**, ouvert), uploader l'archive
avec FileZilla, puis l'extraire via le File Manager comme ci-dessus.

---

## 1. Backend — déploiement GitHub sur `api.coupleplanner.fr` (méthode retenue)

Même mécanisme que le frontend, mais pour une **app Node.js** : Hostinger clone le dépôt,
fait `yarn install` (le `postinstall` génère les deux clients Prisma avec **tous les
moteurs Linux** — cf. `binaryTargets` dans `backend/prisma/dev/schema.prisma`) puis
`yarn build` (`tsc` → `dist/`), et démarre `node dist/server.js` sur le sous-domaine.

Création : hPanel → *Websites* → `api.coupleplanner.fr` → *GitHub* (déploiement lié au dépôt
`erjondev/coupleplanner`, branche `master`). Si le sous-domaine existe déjà comme site PHP
placeholder, supprime-le d'abord : hPanel → *Websites* → `api.coupleplanner.fr` → *Delete*.

Réglages du formulaire « Paramètres de compilation et de sortie » (détectés : Express,
Node 22.x, `dist/server.js`) :

| Champ | Valeur |
|---|---|
| Préréglage de framework | Express (détecté, OK) |
| Version de Node | `22.x` (OK) |
| Répertoire root | `backend` (détecté, OK) |
| Gestionnaire de paquets | `yarn` (OK) |
| Commande de compilation | laissée à « none » volontairement (voir ci-dessous) |
| Fichier d'entrée | `dist/server.js` (détecté, OK) |

> **Pourquoi le build échoue sans ça** : avec le préréglage « Express », hPanel met
> *Build command: none* et **verrouille le champ** (non modifiable). Le TypeScript n'est
> alors pas compilé → `ERROR: Entry file not found`. Contournement retenu, côté code :
> le `postinstall` de `backend/package.json` fait désormais
> `prisma generate && prisma generate --schema=prisma/dev/schema.prisma && yarn build`,
> donc `yarn install` (toujours exécuté au build) génère `dist/` via `tsc` même avec
> « Build command: none ». Alternative si hPanel le permet : passer le préréglage en
> « Autre/Personnalisé » et saisir `yarn build` comme commande de compilation.

**Variables d'environnement** :

| Clé | Valeur |
|---|---|
| `DATABASE_URL` | `mysql://u123456789_cplanner:<mot-de-passe>@localhost:3306/u123456789_coupleplanner` — base créée à l'étape 0.3 (adapter user/base) |
| `JWT_SECRET` | `f991e3c9a3c1e76b00fa74dd0c1b66eb1c1a0292e0aaa16133e36c5764921d2c` (généré via `openssl rand -hex 32`) |
| `PORT` | **laisser vide** — injecté automatiquement par Hostinger (`server.ts` écoute sur `process.env.PORT`) |
| `GEMINI_API_KEY` | optionnel (sans clé, repli automatique sur le mock regex) |
| `CORS_ORIGIN` | **`https://coupleplanner.fr,https://www.coupleplanner.fr`** — à ajouter via le bouton « + Ajouter » |

> ✅ **Persistance de la base** : la prod tourne sur la base **MySQL** de Hostinger,
> externe au dépôt — les données (comptes, tâches, codes d'invitation) **survivent aux
> redéploiements** (résout l'ancien écueil de la base SQLite embarquée remise à zéro à
> chaque push).

### 1bis. Mise en place du schéma et des données dans MySQL (à faire une fois)

Le schéma Prisma de prod est passé à MySQL : la migration initiale générée est
`backend/prisma/migrations/20261207161112_init_mysql/migration.sql` (l'ancien historique
PostgreSQL est archivé dans `backend/prisma/migrations-postgres-archive/`).

**Créer les tables** — deux méthodes :

1. *Recommandée* : en local, avec `DATABASE_URL` pointant vers la base Hostinger :
   ```bash
   cd backend
   DATABASE_URL="mysql://u123456789_cplanner:<mdp>@<hôte-public-mysql>:3306/u123456789_coupleplanner" \
     yarn prisma:deploy        # applique prisma/migrations/* (init_mysql)
   ```
   Hostinger autorise parfois la connexion MySQL distante (hPanel → MySQL Databases →
   *Remote MySQL*, à activer avec ton IP) ; sinon utiliser la méthode 2.
2. *Via phpMyAdmin* : hPanel → *Databases* → *phpMyAdmin* (icône à côté de la base) →
   onglet *SQL* → copier-coller le contenu de
   `backend/prisma/migrations/20261207161112_init_mysql/migration.sql` → Exécuter.

**Transférer les données existantes** (si la prod SQLite embarquée contenait des vraies
données, ex. `backend/prisma/dev/prod.db`) :

```bash
cd backend
DATABASE_URL="mysql://..." yarn migrate:sqlite-to-mysql prisma/dev/prod.db
```

Le script ([backend/scripts/migrate-sqlite-to-mysql.ts](backend/scripts/migrate-sqlite-to-mysql.ts))
lit la base SQLite passée en argument et recopie toutes les lignes dans MySQL (IDs
conservés, tables vidées puis remplies — idempotent). Sans données à transférer, le seed
démo peut être rejoué directement contre MySQL : `DATABASE_URL="mysql://..." yarn seed`.

Vérification :
```bash
curl https://api.coupleplanner.fr/health        # {"status":"ok"}
curl https://api.coupleplanner.fr/api/health    # idem (routes montées avec et sans /api)
curl -s -X POST https://api.coupleplanner.fr/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"bob@demo.fr","password":"password123"}'   # doit renvoyer un JWT
```

### Annexe — méthode manuelle (paquet précompilé, plan Business requis)

Sur un plan **Business**, *Advanced → Setup Node.js App* permet de faire tourner un dossier
uploadé manuellement (sans GitHub) : build local via [backend/scripts/pack-for-hostinger.sh](backend/scripts/pack-for-hostinger.sh)
(paquet `coupleplanner-backend-hostinger.tar.gz`), upload par `scp -P 65002` (le port 22 est
fermé sur Hostinger partagé — 65002 ouvert) ou par le File Manager hPanel (plan B sans SSH),
extraction dans `~/coupleplanner-backend`, puis app Node.js : root `/home/__SSH_USER__/coupleplanner-backend`,
URL `api.coupleplanner.fr`, startup `dist/server.js`, mêmes variables d'environnement que ci-dessus
(avec `DATABASE_URL=mysql://...` — voir étape 1). Redémarrer l'app dans hPanel après chaque déploiement.

Vérification :
```bash
curl https://api.coupleplanner.fr/health        # {"status":"ok"}
curl https://api.coupleplanner.fr/api/health    # idem (routes montées avec et sans /api)
```

## 2. Frontend — déploiement automatique depuis GitHub (recommandé)

hPanel → *Websites* → *coupleplanner.fr* → *GitHub* (déploiement lié au dépôt
`erjondev/coupleplanner`, branche `master`) : à chaque push, Hostinger fait
`yarn install` + la commande de compilation dans le répertoire root, puis sert
le répertoire de sortie à la racine du domaine.

### Réglages du formulaire « Paramètres de compilation et de sortie »

| Champ | Valeur | Commentaire |
|---|---|---|
| Préréglage de framework | React (détecté) | OK, on surcharge par la commande ci-dessous |
| Version de Node | **22.x** | OK pour Expo SDK 56 |
| Répertoire root | `frontend` | détecté, correct |
| Commande de compilation | `yarn run build` | fonctionne grâce au script `build` ajouté dans `frontend/package.json` (`expo export -p web --clear`) |
| Gestionnaire de paquets | `yarn` | correct |
| **Répertoire de sortie** | **`dist`** | **à corriger** : la détection propose `build`, mais `expo export` sort dans `dist/` par défaut |
| Variables d'environnement | `EXPO_PUBLIC_API_URL` = `https://api.coupleplanner.fr` | **indispensable** — sinon le bundle embarque `http://localhost:3000`. Seules les variables préfixées `EXPO_PUBLIC_` sont embarquées dans le build web. |

> Les 4 variables pré-remplies par la détection (`DATABASE_URL`, `JWT_SECRET`,
> `PORT`, `GEMINI_API_KEY`) concernent le **backend** : elles sont inutiles pour
> le build frontend (elles ne sont pas préfixées `EXPO_PUBLIC_`). Supprimez-les
> ici et saisissez-les à la place dans les variables d'environnement de l'app
> Node.js (étape 2).

Le répertoire servi contiendra le `.htaccess` de fallback SPA (copié depuis
`frontend/public/` dans `dist/`) — lu nativement par LiteSpeed, donc
`https://coupleplanner.fr/login` ne fera pas 404 au rafraîchissement.

### Déploiement manuel (secours)

```bash
cd frontend
yarn install
EXPO_PUBLIC_API_URL="https://api.coupleplanner.fr" yarn build   # --clear déjà dans le script (évite le cache Metro)
rsync -az --delete -e "ssh -p 65002" dist/ __SSH_USER__@__SSH_HOST__:~/domains/coupleplanner.fr/public_html/
```

## 3. Vérifications

- `https://api.coupleplanner.fr/health` → `{"status":"ok"}`
- `https://coupleplanner.fr/` → 403 + `/index.html` → 404 = **docroot vide** : le build
  GitHub est vert mais les fichiers ne sont pas dans le dossier servi. Diagnostic SSH
  (`ssh -p 65002 <user>@<hote>`) : `find ~ -maxdepth 5 -name metadata.json -not -path "*/node_modules/*"`
  pour trouver où le déploiement publie, comparer avec `ls ~/public_html` et
  `ls ~/domains/coupleplanner.fr/public_html`. Correctifs : repointer le document root du
  domaine (hPanel → Websites → coupleplanner.fr) vers le dossier de publication, ou publier
  manuellement : `rsync -az --delete -e "ssh -p 65002" frontend/dist/ <user>@<hote>:~/domains/coupleplanner.fr/public_html/`
- `https://coupleplanner.fr/` → écran de connexion
- `https://coupleplanner.fr/login` en direct → pas de 404 (fallback SPA)
- Connexion `bob@demo.fr` / `password123` → succès, **aucune erreur CORS** dans la console navigateur
- Le dashboard affiche les tâches de démo (seed en base MySQL)

---

## 4. Mettre à jour après un nouveau commit

**Backend : un `git push` suffit** — le déploiement GitHub Node redéploie `api.coupleplanner.fr`
(vérifié en prod : `/health` OK après push).

```bash
git push origin master
```

**Frontend : publication manuelle par rsync** — constaté en prod : le déploiement GitHub
statique ne publie que le `.htaccess` dans le docroot (le contenu de `dist/` n'arrive pas,
`https://coupleplanner.fr/` → 403). À chaque changement de frontend :

```bash
cd frontend
EXPO_PUBLIC_API_URL="https://api.coupleplanner.fr" yarn build
rsync -az --delete -e "ssh -p 65002" dist/ u734212313@91.108.101.47:~/domains/coupleplanner.fr/public_html/
curl -s -o /dev/null -w "%{http_code}\n" https://coupleplanner.fr/   # 200 attendu
```

> Si un push redéploie le frontend et casse le site (403 de retour), c'est que le déploiement
> GitHub a vidé le docroot sans tout republier — refaire le `rsync` ci-dessus.

> Rappel : la base de prod est la base **MySQL** Hostinger — les données persistent
> entre les redéploiements. Pour repartir d'une base de démo vierge en local :
> `cd backend && yarn prisma:reset-dev` (SQLite local), ou reseder directement la base
> MySQL : `DATABASE_URL="mysql://..." yarn seed`.

---

## Notes et points de vigilance

- **Moteur Prisma** : si l'app plante au démarrage avec une erreur
  `libquery_engine` / `binaryTarget`, consultez les logs de l'app dans hPanel —
  les 6 moteurs Linux embarqués couvrent CloudLinux (rhel-openssl-1.0.x/1.1.x/3.0.x),
  Debian (3.0.x) et Alpine (musl).
- **Le sous-domaine `api.coupleplanner.fr` doit exister avant** de créer l'app Node.js
  (hPanel ne propose que les domaines déjà créés dans *Application URL*).
- **Variables d'environnement** : si la section s'appelle différemment selon la version
  de hPanel, cherchez « Environment variables » dans l'édition de l'app. Alternative :
  déposer un fichier `.env` à la racine de `~/coupleplanner-backend/` (dotenv ne
  écrase pas les variables déjà définies par hPanel).
- **Redémarrage obligatoire** après chaque déploiement backend via hPanel.
- **Base MySQL** : les sauvegardes = export SQL via hPanel → *phpMyAdmin* → onglet *Export*
  (ou planifier un cron Hostinger qui fait `mysqldump`). La base est externe au dépôt :
  un push ne la remet jamais à zéro.
- **Notifications push / IA vocale (Gemini)** : optionnelles, l'app fonctionne sans
  (repli mock déjà en place).
- **Mot de passe oublié (email)** : non configuré — le code est loggé côté serveur.
  Hostinger permet de créer une boîte email et d'utiliser son SMTP si besoin plus tard.
