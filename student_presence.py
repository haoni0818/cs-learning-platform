"""Opaque learner scopes and short-lived voice revocation generations.

Ordinary study never creates a generation. Only production_voice.Lease accounts
for concurrent calls. A bearer sign-out drops the generation, invalidating all
earlier tickets and sockets even if the same student starts another call.
"""
import hashlib
import secrets

TTL_SECONDS = 90
PREFIX = "school:{students-v023}:"

CLAIM = """
local generation = redis.call('GET', KEYS[1]) or ARGV[1]
redis.call('SET', KEYS[1], generation, 'EX', ARGV[2])
return generation
"""
RENEW = """
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
return redis.call('EXPIRE', KEYS[1], ARGV[2])
"""

def scope_id(tenant, subject):
    return hashlib.sha256((tenant + '/' + subject).encode()).hexdigest()

async def claim(redis, scope):
    result = await redis.eval(CLAIM, 1, PREFIX + scope, secrets.token_urlsafe(18), TTL_SECONDS)
    return result.decode() if isinstance(result, bytes) else result

async def renew(redis, scope, generation):
    return bool(await redis.eval(RENEW, 1, PREFIX + scope, generation, TTL_SECONDS))

async def leave(redis, scope):
    await redis.delete(PREFIX + scope)

