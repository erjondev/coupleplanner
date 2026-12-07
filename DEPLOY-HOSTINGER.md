# Déploiement sur Hostinger — hébergement partagé (hPanel)

Cible : domaine **`coupleplanner.fr`** (créé via Hostinger, DNS pointant sur l'hébergement partagé hPanel).

Hostinger partagé ne propose **pas PostgreSQL** (MySQL uniquement) et ne permet
pas de lancer `yarn install`/`tsc` sur le serveur. Stratégie retenue :

- **Base de données** : SQLite embarquée, exactement comme en dev local. Le backend
  choisit automatiquement le client SQLite quand `DATABASE_URL` commence par `file:`
  ([backend/src/lib/prisma.ts](backend/src/lib/prisma.ts)) — aucun changement de code.
  La base seedée (`prisma/dev/dev.db`, comptes Alice & Bob) est embarquée dans le paquet.
- **Tout se compile en local** : on upload seulement le paquet précompilé. Le serveur
  ne fait tourner que `node dist/server.js`.

## Architecture retenue

| Brique | Où (hPanel) | URL |
|---|---|---|
| Frontend (web) | Déploiement **GitHub automatique** (build `frontend/` → servi à la racine) | `https://coupleplanner.fr/ ` |
| Backend (API) | App Node.js sur le sous-domaine `api.coupleplanner.fr` (upload manuel du paquet) | `https://api.coupleplanner.fr/` |
| Base de données | Fichier SQLite `~/coupleplanner-backend/prisma/dev/dev.db` | — |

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
3. hPanel émet automatiquement un **certificat SSL gratuit** (Let's Encrypt) pour le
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
| `DATABASE_URL` | `file:./prod.db` — base SQLite seedée **committée** dans le dépôt (`backend/prisma/dev/prod.db`), résolue relativement au dossier du schéma dev |
| `JWT_SECRET` | `f991e3c9a3c1e76b00fa74dd0c1b66eb1c1a0292e0aaa16133e36c5764921d2c` (généré via `openssl rand -hex 32`) |
| `PORT` | **laisser vide** — injecté automatiquement par Hostinger (`server.ts` écoute sur `process.env.PORT`) |
| `GEMINI_API_KEY` | optionnel (sans clé, repli automatique sur le mock regex) |
| `CORS_ORIGIN` | **`https://coupleplanner.fr,https://www.coupleplanner.fr`** — à ajouter via le bouton « + Ajouter » |

> ⚠️ **Persistance de la base** : à chaque push, le redéploiement repart du contenu du
> dépôt, donc `prod.db` revient à l'état seedé (comptes Alice & Bob). Conséquence concrète
> : **un code d'invitation créé avant un push devient « invalide » après le push** (le couple
> qui le portait a été remis à zéro). Test du code d'invitation : créer le compte A, noter le
> code, faire rejoindre le compte B **sans push entre les deux**. Vérifié en prod : signup A
> → `inviteCode` renvoyé, `/api/auth/me` le renvoie aussi, signup B avec ce code → rejoint le
> couple. Pour persister les vraies données entre les déploiements, il faudra passer la
> prod sur la base **MySQL** offerte par Hostinger (changement de schéma Prisma) ou un
> stockage externe.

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
(avec `DATABASE_URL=file:./prod.db`). Redémarrer l'app dans hPanel après chaque déploiement.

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
- Le dashboard affiche les tâches de démo (seed embarquée)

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

> Rappel : chaque redéploiement remet la base SQLite `prod.db` à l'état seedé
> (voir avertissement section 1). Pour repartir d'une base vierge en local :
> `cd backend && yarn prisma:reset-dev`, puis copier `prisma/dev/dev.db` → `prisma/dev/prod.db`
> et committer.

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
- **Base SQLite** : un seul process Node écrit dans le fichier — pas de souci de
  concurrence ici. Les sauvegardes = copier `prisma/dev/dev.db`.
- **Notifications push / IA vocale (Gemini)** : optionnelles, l'app fonctionne sans
  (repli mock déjà en place).
- **Mot de passe oublié (email)** : non configuré — le code est loggé côté serveur.
  Hostinger permet de créer une boîte email et d'utiliser son SMTP si besoin plus tard.
