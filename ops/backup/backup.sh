#!/usr/bin/env bash
# Dumps the database, proves that the dump can be restored, and encrypts it.
#
#   MONGODB_URI=... ops/backup/backup.sh <certificate.pem> <output file>
#
# Needs Docker and OpenSSL 3. Only the owner of the private key can open the result, so the place
# that keeps it does not have to be trusted. Prints names and counts, never data or the address.
set -euo pipefail
umask 077
: "${MONGODB_URI:?is not set}"
cert=${1:?certificate}
out=${2:?output file}
image=${MONGO_IMAGE:-mongo:8}
# Extra options for the container that reads the database, such as "--network host".
read -ra net <<<"${BACKUP_DOCKER_ARGS:-}"

openssl x509 -in "$cert" -noout
work=$(mktemp -d)
check="qrpay-backup-check-$$"
cleanup() {
  docker rm -f "$check" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

echo 'Reading the database'
# The address holds a password: it goes in a file inside the container, not on a command line.
docker run --rm -e MONGODB_URI ${net[@]+"${net[@]}"} "$image" sh -c '
  umask 077
  printf "uri: \"%s\"\n" "$MONGODB_URI" >/tmp/config
  exec mongodump --config=/tmp/config --archive --gzip --quiet' >"$work/dump"

echo 'Restoring it into an empty database'
docker run -d --name "$check" "$image" >/dev/null
for _ in $(seq 60); do
  # Over TCP: while the image prepares itself, the server listens on a socket only.
  docker exec "$check" mongosh --quiet --host 127.0.0.1 --eval 'db.hello().ok' >/dev/null 2>&1 && break
  sleep 1
done
docker exec -i "$check" mongorestore --archive --gzip --stopOnError --quiet <"$work/dump"
docker exec "$check" mongosh --quiet --eval '
  const names = db.adminCommand({ listDatabases: 1, nameOnly: true }).databases.map((d) => d.name);
  const found = names.filter((n) => !["admin", "config", "local"].includes(n));
  if (found.length !== 1) { print(`expected one database, found ${found.length}`); quit(1); }
  const copy = db.getSiblingDB(found[0]);
  const count = (name) => copy.getCollection(name).countDocuments();
  for (const name of copy.getCollectionNames().sort()) print(`  ${name}: ${count(name)}`);
  const empty = ["venues", "users", "menuitems"].filter((name) => count(name) === 0);
  if (empty.length > 0) { print(`empty: ${empty.join(", ")}`); quit(1); }'

# Encrypted for the certificate. GCM also reveals a damaged or changed file when it is opened.
openssl cms -encrypt -binary -aes-256-gcm -in "$work/dump" -outform DER -out "$out" "$cert"
echo "Backup is ready: $(wc -c <"$out") bytes"
