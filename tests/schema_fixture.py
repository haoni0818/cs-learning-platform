"""Recreate earlier schemas only in disposable migration test fixtures."""
from production_store import rollback_schema_30, rollback_schema_31, rollback_schema_32, rollback_schema_33


async def rollback_to_31(db):
    # Keep the whole fixture unchanged when any guarded downgrade refuses.
    async with db.transaction():
        await rollback_schema_33(db)
        await rollback_schema_32(db)


async def rollback_to_30(db):
    async with db.transaction():
        await rollback_to_31(db)
        await rollback_schema_31(db)


async def rollback_to_29(db):
    async with db.transaction():
        await rollback_to_30(db)
        await rollback_schema_30(db)
