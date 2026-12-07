#!/usr/bin/env bash
# Prépare un paquet de déploiement du backend pour un hébergement PARTAGÉ
# Hostinger (hPanel) : aucune installation ni build côté serveur, hPanel ne
# fait tourner que `node dist/server.js`.
#
# Spécificités Hostinger partagé :
#  - pas de PostgreSQL proposé → on embarque la base SQLite embarquée
#    (prisma/dev/dev.db, seedée en local avec les comptes de démo) ;
#  - le process tourne sur CloudLinux (base RHEL) → on génère le client Prisma
#    SQLite avec plusieurs moteurs Linux (debian/rhel/musl, openssl 1.x/3.x)
#    pour couvrir ce que Prisma détectera au runtime.
#
# Usage : ./scripts/pack-for-hostinger.sh
# Produit : backend/coupleplanner-backend-hostinger.tar.gz
set -euo pipefail
cd "$(dirname "$0")/.."

STAGING="$(mktemp -d)"
SCHEMA_DEV=prisma/dev/schema.prisma
cp "$SCHEMA_DEV" "$SCHEMA_DEV.pack-bak"
trap 'mv "$SCHEMA_DEV.pack-bak" "$SCHEMA_DEV"; rm -rf "$STAGING"' EXIT

echo "==> Installation des dépendances (génère aussi les 2 clients Prisma via postinstall)"
yarn install

echo "==> Re-génération du client SQLite (prisma/dev-client) avec moteurs LINUX uniquement"
# Prisma 5.22 ignore PRISMA_CLI_BINARY_TARGETS : on patche temporairement le
# schéma dev (restauré par le trap) pour embarquer toutes les cibles Linux.
# CloudLinux (Hostinger) est détecté rhel-openssl-*; on embarque large.
sed -i 's/binaryTargets = \["native"\]/binaryTargets = ["native", "debian-openssl-3.0.x", "rhel-openssl-3.0.x", "rhel-openssl-1.1.x", "rhel-openssl-1.0.x", "linux-musl-openssl-3.0.x", "linux-musl"]/' "$SCHEMA_DEV"
npx prisma generate --schema="$SCHEMA_DEV"

echo "==> Compilation TypeScript"
yarn build

echo "==> Copie vers le paquet de déploiement"
cp -r dist package.json yarn.lock node_modules "$STAGING/"
# Le code fait require('../../prisma/dev-client') depuis dist/lib/ et le chemin
# SQLite file:./dev.db est résolu relativement au dossier du schéma : on recrée
# l'arborescence prisma/dev-client + prisma/dev/dev.db à la racine du paquet.
mkdir -p "$STAGING/prisma/dev"
cp -r prisma/dev-client "$STAGING/prisma/"
cp prisma/dev/dev.db "$STAGING/prisma/dev/"

echo "==> Suppression des dépendances de dev (inutiles à l'exécution)"
rm -rf \
  "$STAGING/node_modules/typescript" \
  "$STAGING/node_modules/ts-node" \
  "$STAGING/node_modules/ts-node-dev" \
  "$STAGING/node_modules/prisma" \
  "$STAGING/node_modules/@types"

echo "==> Suppression des moteurs Prisma macOS (inutiles sur Linux)"
find "$STAGING/prisma/dev-client" -iname "*darwin*" -delete || true
find "$STAGING/node_modules/.prisma/client" -iname "*darwin*" -delete || true

echo "==> Suppression des moteurs PostgreSQL (jamais instanciés : DATABASE_URL=file:... => client SQLite)"
# @prisma/client reste requis (import statique dans src/lib/prisma.ts) mais son
# moteur n'est chargé qu'à l'instanciation, qui n'a jamais lieu en SQLite.
rm -f "$STAGING/node_modules/.prisma/client"/libquery_engine-* || true

OUT="coupleplanner-backend-hostinger.tar.gz"
# COPYFILE_DISABLE évite que le tar de macOS n'ajoute des fichiers "._xxx"
# (métadonnées AppleDouble) qui polluent l'archive une fois extraite sur le serveur.
COPYFILE_DISABLE=1 tar czf "$OUT" -C "$STAGING" .

echo "==> Vérification du contenu de l'archive (évite un déploiement d'un paquet cassé)"
VERIFY="$(mktemp -d)"
tar xzf "$OUT" -C "$VERIFY"
ok=1
[ -f "$VERIFY/dist/server.js" ] || { echo "ERREUR : dist/server.js absent !" >&2; ok=0; }
[ -f "$VERIFY/prisma/dev/dev.db" ] || { echo "ERREUR : prisma/dev/dev.db absent !" >&2; ok=0; }
[ -d "$VERIFY/prisma/dev-client" ] || { echo "ERREUR : prisma/dev-client absent !" >&2; ok=0; }
if ! find "$VERIFY/prisma/dev-client" -iname "libquery_engine-*" ! -iname "*darwin*" -print -quit | grep -q .; then
  echo "ERREUR : aucun moteur Prisma Linux dans dev-client !" >&2; ok=0
fi
rm -rf "$VERIFY"
[ "$ok" = 1 ] || exit 1
echo "==> OK : dist/server.js, la base SQLite seedée et les moteurs Linux sont présents."

echo
echo "==> Paquet prêt : backend/$OUT ($(du -sh "$OUT" | cut -f1))"
echo "    Upload : scp $OUT <user>@<hote-ssh>:~/"
echo "    Puis extraction dans ~/coupleplanner-backend (voir DEPLOY-HOSTINGER.md)."
