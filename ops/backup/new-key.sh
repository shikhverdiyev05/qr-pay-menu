#!/usr/bin/env bash
# Makes the key pair of the backups in a folder outside the repository.
#
#   ops/backup/new-key.sh <folder>
#
# certificate.pem locks and is not a secret. private-key.pem opens: keep it in two safe places,
# because without it no backup can be read.
set -euo pipefail
umask 077
dir=${1:?folder}
mkdir -p "$dir"
[[ ! -e $dir/private-key.pem ]] || { echo 'A key is already there' >&2; exit 1; }
# Git Bash on Windows would take the subject for a path.
MSYS2_ARG_CONV_EXCL='/CN=' openssl req -x509 -newkey rsa:4096 -nodes -days 36500 -subj '/CN=qrpay-backup' \
  -keyout "$dir/private-key.pem" -out "$dir/certificate.pem" 2>"$dir/openssl.log" ||
  { cat "$dir/openssl.log" >&2; exit 1; }
rm "$dir/openssl.log"
echo "Keys are in $dir"
