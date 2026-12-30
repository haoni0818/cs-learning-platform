"""Per-learner, per-purpose permissions owned by the school administrator."""
import argparse
import asyncio
from uuid import UUID

from fastapi import HTTPException
from student_presence import scope_id

PURPOSES = ('tutor','grading','voice')
SCHEMA = """
CREATE TABLE IF NOT EXISTS school_ai_permissions(
    tenant_id text NOT NULL, subject_id text NOT NULL,
    purpose text NOT NULL CHECK(purpose IN ('tutor','grading','voice')),
    grant_version uuid NOT NULL DEFAULT gen_random_uuid(),
    PRIMARY KEY(tenant_id,subject_id,purpose)
);
"""
GRANT_VERSION_SCHEMA = """
ALTER TABLE school_ai_permissions ADD COLUMN IF NOT EXISTS
    grant_version uuid NOT NULL DEFAULT gen_random_uuid();
"""

async def require_openai_access(request, who_or_scope, purpose):
    who = request.state.principal
    if isinstance(who_or_scope,str):
        same = who_or_scope == scope_id(who['tenant_id'],who['subject_id'])
    else:
        same = (who['tenant_id'],who['subject_id']) == (who_or_scope['tenant_id'],who_or_scope['subject_id'])
    if who['role'] != 'student' or not same or purpose not in PURPOSES:
        raise HTTPException(403,'OpenAI access is disabled for this account.')
    allowed = await request.app.state.pool.fetchval("""SELECT grant_version FROM school_ai_permissions
        WHERE tenant_id=$1 AND subject_id=$2 AND purpose=$3""",who['tenant_id'],who['subject_id'],purpose)
    if not allowed:
        raise HTTPException(403,'OpenAI access is disabled for this account.')
    return str(allowed)

async def set_permissions(conn, tenant, subject, purposes):
    tenant, subject = str(UUID(tenant)), str(UUID(subject))
    purposes = frozenset(purposes)
    if not purposes.issubset(PURPOSES):
        raise ValueError("Unknown AI purpose")
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", tenant + '/' + subject)
        await conn.execute("""DELETE FROM school_ai_permissions WHERE tenant_id=$1 AND subject_id=$2
            AND NOT (purpose=ANY($3::text[]))""",tenant,subject,list(purposes))
        await conn.executemany("""INSERT INTO school_ai_permissions(tenant_id,subject_id,purpose)
            VALUES($1,$2,$3) ON CONFLICT(tenant_id,subject_id,purpose) DO NOTHING""",
                               [(tenant,subject,p) for p in sorted(purposes)])

async def main(args):
    from production_store import connect
    conn = await connect()
    try:
        await set_permissions(conn,args.tenant,args.student,args.purposes)
    finally:
        try:
            await conn.close()
        except Exception:
            pass

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Replace OpenAI permissions for one school pseudonym. An empty list revokes all.')
    parser.add_argument('--tenant',required=True)
    parser.add_argument('--student',required=True)
    parser.add_argument('purposes',nargs='*')
    asyncio.run(main(parser.parse_args()))

