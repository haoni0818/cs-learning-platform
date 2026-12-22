"""Recreate earlier schemas only in disposable migration test fixtures."""
from production_store import rollback_schema_30, rollback_schema_31


async def rollback_to_29(db):
    # Keep the whole fixture unchanged when either guarded downgrade refuses.
    async with db.transaction():
        await rollback_schema_31(db)
        await rollback_schema_30(db)
