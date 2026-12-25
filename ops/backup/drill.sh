#!/usr/bin/env bash
# Tests the scripts on a local database: back up, restore under a new name, compare.
#
#   MONGODB_URI=mongodb://127.0.0.1:27017/qrpay_e2e ops/backup/drill.sh
set -euo pipefail
: "${MONGODB_URI:?is not set}"
[[ $MONGODB_URI =~ ^mongodb://(127\.0\.0\.1|localhost|host\.docker\.internal)(:[0-9]+)?/([a-z0-9_]+) ]] ||
  { echo 'Local databases only' >&2; exit 1; }
source_db=${BASH_REMATCH[3]}
copy="${source_db}_drill_$$"
here=$(dirname "$0")
image=${MONGO_IMAGE:-mongo:8}
read -ra net <<<"${BACKUP_DOCKER_ARGS:-}"
work=$(mktemp -d)
shell() {
  docker run --rm -e MONGODB_URI ${net[@]+"${net[@]}"} "$image" \
    sh -c 'exec mongosh "$MONGODB_URI" --quiet --eval "$0"' "$1"
}
cleanup() {
  # The copy made here, named after this process.
  shell "db.getSiblingDB('$copy').dropDatabase()" >/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT
fail() { echo "FAILED: $1" >&2; exit 1; }

bash "$here/new-key.sh" "$work/right"
bash "$here/new-key.sh" "$work/wrong"
bash "$here/backup.sh" "$work/right/certificate.pem" "$work/backup.cms"
restore() { bash "$here/restore.sh" "$1" "$work/$2/private-key.pem" "$3" 2>&1; }

restore "$work/backup.cms" wrong "$copy" >/dev/null && fail 'another key opened the backup'
# One changed byte near the end.
size=$(wc -c <"$work/backup.cms")
head -c $((size - 200)) "$work/backup.cms" >"$work/bad.cms"
printf 'X' >>"$work/bad.cms"
tail -c 199 "$work/backup.cms" >>"$work/bad.cms"
cmp -s "$work/backup.cms" "$work/bad.cms" || {
  restore "$work/bad.cms" right "$copy" >/dev/null && fail 'a changed backup was accepted'
}
restore "$work/backup.cms" right "$copy"
restore "$work/backup.cms" right "$copy" >/dev/null && fail 'a full database was overwritten'

shell "
  const state = (name) => {
    const base = db.getSiblingDB(name);
    return JSON.stringify(base.getCollectionNames().sort().map((c) => [
      c,
      base.getCollection(c).countDocuments(),
      base.getCollection(c).getIndexes().map((i) => i.name).sort(),
    ]));
  };
  const hash = (name) => JSON.stringify(db.getSiblingDB(name).runCommand({ dbHash: 1 }).collections);
  if (state('$source_db') !== state('$copy')) { print('collections differ'); quit(1); }
  if (hash('$source_db') !== hash('$copy')) { print('documents differ'); quit(1); }
" || fail 'the copy is not the same'
echo 'The restored copy is identical'
