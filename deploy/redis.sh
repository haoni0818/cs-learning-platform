#!/bin/sh
set -eu
umask 077
password=$(cat /run/secrets/redis_pass)
[ -n "$password" ] || exit 1
digest=$(printf '%s' "$password" | sha256sum | cut -d ' ' -f 1)
unset password
printf 'user default on #%s ~school:* ~cs:{voice-v023}:* +auth +hello +ping +eval +incr +expire +pexpire +psetex +time +get +set +del +exists +zadd +zcard +zscore +zrem +zremrangebyscore +client|setinfo\n' "$digest" >/tmp/school.acl
exec redis-server --bind 0.0.0.0 --protected-mode yes --aclfile /tmp/school.acl --save '' --appendonly no --maxmemory 256mb --maxmemory-policy noeviction
