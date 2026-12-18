"""Five distinct students across all API workers. Server time governs renewable leases."""
import hashlib
import secrets

LIMIT = 5
TTL_SECONDS = 90
PREFIX = "school:{students-v023}:"
ACTIVE = PREFIX + "active"

CLOCK = """
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
"""
CLAIM = CLOCK + """
local generation = redis.call('GET', KEYS[2])
if not generation or not redis.call('ZSCORE', KEYS[1], ARGV[1]) then
    if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then return false end
    generation = ARGV[2]
end
redis.call('SET', KEYS[2], generation, 'PX', ARGV[3])
redis.call('ZADD', KEYS[1], now + ARGV[3], ARGV[1])
return generation
"""
RENEW = CLOCK + """
if redis.call('GET', KEYS[2]) ~= ARGV[2] or not redis.call('ZSCORE', KEYS[1], ARGV[1]) then
    return 0
end
redis.call('PEXPIRE', KEYS[2], ARGV[3])
redis.call('ZADD', KEYS[1], now + ARGV[3], ARGV[1])
return 1
"""
LEAVE = """
redis.call('DEL', KEYS[2])
return redis.call('ZREM', KEYS[1], ARGV[1])
"""

def scope_id(tenant, subject):
    return hashlib.sha256((tenant + '/' + subject).encode()).hexdigest()

async def claim(redis, scope):
    result = await redis.eval(CLAIM, 2, ACTIVE, PREFIX + scope, scope, secrets.token_urlsafe(18),
                              TTL_SECONDS * 1000, LIMIT)
    return result.decode() if isinstance(result, bytes) else result

async def renew(redis, scope, generation):
    return bool(await redis.eval(RENEW, 2, ACTIVE, PREFIX + scope, scope, generation, TTL_SECONDS * 1000))

async def leave(redis, scope):
    await redis.eval(LEAVE, 2, ACTIVE, PREFIX + scope, scope)

