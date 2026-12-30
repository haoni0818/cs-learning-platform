"""Additive versioned schema migration for authenticated class databases."""
from platform_core import db
VERSION=5

def upgrade(path):
    with db(path) as c:
        c.execute('BEGIN IMMEDIATE')
        current=c.execute('PRAGMA user_version').fetchone()[0]
        if current>VERSION:raise ValueError('Database schema is newer than this application')
        if current<0:raise ValueError('Database schema version is invalid')
        if current==0:
            c.execute('''CREATE TABLE IF NOT EXISTS imported_history(
                source_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL,
                attempt_id TEXT UNIQUE NOT NULL REFERENCES attempts(id),
                old_ai_score INTEGER, old_ai_feedback TEXT NOT NULL)''')
            c.execute('''CREATE TABLE IF NOT EXISTS review_audit(
                id INTEGER PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts(id),
                reviewer TEXT NOT NULL, previous_score INTEGER, new_score INTEGER NOT NULL,
                independent INTEGER NOT NULL, created REAL NOT NULL)''')
            c.execute('PRAGMA user_version=1')

        if current<2:
            from study_planner import SCHEMA
            # Execute each statement within the existing migration transaction.
            for statement in SCHEMA.split(';'):
                if statement.strip():c.execute(statement)
            c.execute('PRAGMA user_version=2')

        if current<3:
            from teacher_knowledge import SCHEMA
            for statement in SCHEMA.split(';'):
                if statement.strip():c.execute(statement)
            c.execute('PRAGMA user_version=3')

        if current<4:
            from misconception_mining import SCHEMA
            for statement in SCHEMA.split(';'):
                if statement.strip():c.execute(statement)
            c.execute('PRAGMA user_version=4')

        if current<5:
            from adaptive_teaching import SCHEMA
            for statement in SCHEMA.split(';'):
                if statement.strip():c.execute(statement)
            c.execute('PRAGMA user_version=5')
