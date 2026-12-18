#!/bin/sh
# Write a custom-format archive to an existing, school-managed encrypted directory.
set -eu
umask 077
dest=${1:?Pass the local encrypted backup directory}
test -d "$dest"
config=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)/compose.yaml
part=$(mktemp "$dest/cs-learning-XXXXXXXX")
trap 'rm -f -- "$part"' EXIT
docker compose -f "$config" exec -T postgres sh -ec '
    export PGPASSWORD="$(cat /run/secrets/pg_owner)"
    exec pg_dump -h 127.0.0.1 -U school_owner -d learning --format=custom --no-owner --no-privileges
' > "$part"
docker compose -f "$config" exec -T postgres pg_restore --list < "$part" > /dev/null
archive="$(basename -- "$part").dump"
(cd "$dest" && mv -- "$(basename -- "$part")" "$archive" && sha256sum "$archive" > "$archive.sha256")
printf 'Completed %s\n' "$archive"
