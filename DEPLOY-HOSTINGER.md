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

## 1. Backend — build local + upload

```bash
cd backend
./scripts/pack-for-hostinger.sh
# Produit : coupleplanner-backend-hostinger.tar.gz (~146 Mo)
# Le script génère le client Prisma SQLite avec 6 moteurs Linux (debian/rhel/musl,
# openssl 1.x/3.x) pour couvrir CloudLinux, compile le TypeScript, embarque la base
# seedée prisma/dev/dev.db, et retire les dépendances de dev + les moteurs macOS/PostgreSQL.

scp -P 65002 coupleplanner-backend-hostinger.tar.gz __SSH_USER__@__SSH_HOST__:~/
ssh -p 65002 __SSH_USER__@__SSH_HOST__
mkdir -p ~/coupleplanner-backend
tar xzf ~/coupleplanner-backend-hostinger.tar.gz -C ~/coupleplanner-backend
rm ~/coupleplanner-backend-hostinger.tar.gz
exit
# (sans SSH : plan B File Manager, section 0)
```

## 2. Créer l'application Node.js dans hPanel

> **Le sous-domaine `api.coupleplanner.fr` répond actuellement en PHP** (« Bientôt
> disponible », `x-powered-by: PHP/8.3.x`) : c'est le placeholder par défaut de tout
> sous-domaine hPanel. **Ce n'est pas un conflit** — dès que l'app Node.js est créée
> ci-dessous avec ce sous-domaine en *Application URL*, hPanel branche le sous-domaine
> en reverse proxy vers le port de l'app Node et le PHP n'est plus servi. Si hPanel
> refuse en disant que le domaine est déjà utilisé par un « site », supprime d'abord ce
> site : hPanel → *Websites* → `api.coupleplanner.fr` → *Delete*, puis reviens créer
> l'app Node.js.

hPanel → *Advanced* → *Setup Node.js App* → *Create Application* :

| Champ | Valeur |
|---|---|
| Node.js version | 20.x (ou 22.x) |
| Application mode | **Production** |
| Application root | `/home/__SSH_USER__/coupleplanner-backend` |
| Application URL | `api.coupleplanner.fr` |
| Application startup file | `dist/server.js` |

→ **Save**, puis ouvrir la configuration de l'app et remplir **Environment variables** :

| Clé | Valeur |
|---|---|
| `DATABASE_URL` | `file:./dev.db` (résolu relativement au dossier du schéma → `prisma/dev/dev.db`) |
| `JWT_SECRET` | `openssl rand -hex 32` (générer une valeur aléatoire longue) |
| `CORS_ORIGIN` | `https://coupleplanner.fr,https://www.coupleplanner.fr` |
| `GEMINI_API_KEY` | votre clé Gemini (optionnel — sans clé, repli automatique sur le mock) |

> `PORT` est injecté automatiquement par hPanel ; [server.ts](backend/src/server.ts)
> écoute dessus. Ne pas définir `IP`.

→ **Restart application** (bouton en haut de la page de l'app).

Vérification :
```bash
curl https://api.coupleplanner.fr/health        # {"status":"ok"}
curl https://api.coupleplanner.fr/api/health    # idem (routes montées avec et sans /api)
```

## 3. Frontend — déploiement automatique depuis GitHub (recommandé)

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
rsync -az --delete -e "ssh -p 65002" dist/ __SSH_USER__@__SSH_HOST__:~/public_html/
```

## 4. Vérifications

- `https://api.coupleplanner.fr/health` → `{"status":"ok"}`
- `https://coupleplanner.fr/` → écran de connexion
- `https://coupleplanner.fr/login` en direct → pas de 404 (fallback SPA)
- Connexion `bob@demo.fr` / `password123` → succès, **aucune erreur CORS** dans la console navigateur
- Le dashboard affiche les tâches de démo (seed embarquée)

---

## 5. Mettre à jour après un nouveau commit

```bash
# Backend (en local)
cd backend
./scripts/pack-for-hostinger.sh
scp -P 65002 coupleplanner-backend-hostinger.tar.gz __SSH_USER__@__SSH_HOST__:~/

# Sur le serveur : NE PAS écraser la base de prod par celle du paquet
ssh -p 65002 __SSH_USER__@__SSH_HOST__ "cp ~/coupleplanner-backend/prisma/dev/dev.db /tmp/dev.db.bak \
  && tar xzf ~/coupleplanner-backend-hostinger.tar.gz -C ~/coupleplanner-backend \
  && mv /tmp/dev.db.bak ~/coupleplanner-backend/prisma/dev/dev.db \
  && rm ~/coupleplanner-backend-hostinger.tar.gz"
# Puis "Restart application" dans hPanel (l'ancien process continue sinon)

# Frontend : RIEN à faire — le prochain `git push` sur master redéploie
# automatiquement le site via le déploiement GitHub (section 3).
# Secours manuel : cd frontend && EXPO_PUBLIC_API_URL="https://api.coupleplanner.fr" yarn build
# puis rsync -az --delete -e "ssh -p 65002" dist/ __SSH_USER__@__SSH_HOST__:~/public_html/
```

Pour repartir d'une base vierge en prod : ne restaure pas le `dev.db` ci-dessus et
la base embarquée (seedée) fera l'affaire ; ou re-seedez en local
(`yarn prisma:reset-dev`) puis re-déployez le paquet.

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
