"""Compose secret-to-URL adapter. Never print credential values or connection URLs."""
import asyncio
import os
from pathlib import Path
import sys
from urllib.parse import quote


def secret(name):
    value = (Path("/run/secrets") / name).read_text(encoding="utf8").rstrip("\r\n")
    if not value:
        raise ValueError("Empty service credential")
    return quote(value, safe="")


async def migrate_and_grant(*, rollback=False):
    from production_store import connect, migrate, rollback_schema_30
    conn = await connect()
    try:
        if rollback:
            await rollback_schema_30(conn)
            return
        async with conn.transaction():
            await migrate(conn)
            await conn.execute(Path(__file__).with_name("grants.sql").read_text(encoding="utf8"))
    finally:
        await conn.close()


def main():
    role = os.environ["DB_ROLE"]
    name = {"school_owner": "pg_owner", "school_api": "pg_api", "school_worker": "pg_worker"}[role]
    os.environ["DATABASE_URL"] = f"postgresql://{role}:{secret(name)}@postgres:5432/learning"
    if role == "school_api":
        os.environ["REDIS_URL"] = f"redis://:{secret('redis_pass')}@redis:6379/0"
    command = sys.argv[1:]
    if command == ["migrate"]:
        asyncio.run(migrate_and_grant())
    elif command == ["rollback-schema-30"] and role == "school_owner":
        asyncio.run(migrate_and_grant(rollback=True))
    else:
        os.execvp(command[0], command)


if __name__ == "__main__":
    main()
