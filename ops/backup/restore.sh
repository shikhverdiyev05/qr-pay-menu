#!/usr/bin/env bash
# Opens a backup and writes it into a new, empty database. It never changes an existing one.
#
#   MONGODB_URI=... ops/backup/restore.sh <backup file> <private key.pem> <new database name>
#
# The database in MONGODB_URI is ignored. Afterwards point the API at the new name.
set -euo pipefail
umask 077
: "${MONGODB_URI:?is not set}"
file=${1:?backup file}
key=${2:?private key}
TARGET_DB=${3:?new database name}
[[ $TARGET_DB =~ ^[A-Za-z0-9_-]{1,38}$ ]] || { echo 'Bad database name' >&2; exit 1; }
image=${MONGO_IMAGE:-mongo:8}
read -ra net <<<"${BACKUP_DOCKER_ARGS:-}"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Without the database part: mongorestore would take it as a filter.
MONGODB_URI=$(sed -E 's#^(mongodb(\+srv)?://[^/?]+)/?[^?]*#\1/#' <<<"$MONGODB_URI")
export MONGODB_URI TARGET_DB

# To a file first, so a damaged backup stops here and nothing is written.
openssl cms -decrypt -binary -inform DER -in "$file" -inkey "$key" -out "$work/dump"

run() { docker run --rm -i -e MONGODB_URI -e TARGET_DB ${net[@]+"${net[@]}"} "$image" "$@"; }
run sh -c 'mongosh --quiet --nodb --eval '\''
  const target = new Mongo(process.env.MONGODB_URI).getDB(process.env.TARGET_DB);
  if (target.getCollectionNames().length > 0) { print("This database is not empty"); quit(1); }'\''' </dev/null
run sh -c '
  umask 077
  printf "uri: \"%s\"\n" "$MONGODB_URI" >/tmp/config
  exec mongorestore --config=/tmp/config --archive --gzip --stopOnError --quiet \
    --nsFrom="\$db\$.\$collection\$" --nsTo="$TARGET_DB.\$collection\$"' <"$work/dump"
echo "Restored into $TARGET_DB"
