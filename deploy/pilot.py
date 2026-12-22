"""Plan an offline seven-seat identity map and provision empty school profiles.

The plan command uses the standard library only. The apply command reads the
plan from stdin in a dedicated school_owner migration container. See PILOT.md.
"""
import argparse
import asyncio
import hashlib
import json
import os
from pathlib import Path
import sys
from uuid import UUID, uuid4


SIZE = 7
VERSION = 29
MAX_BYTES = 8192
BLANK = '{"materials":0,"records":[],"topics":[]}'
# Existing questions, paper-topic metadata and schema versions may be present.
# This command must not silently start a parallel set of school identities.
PERSONAL_TABLES = (
    "school_accounts", "school_tokens", "school_registration", "school_login_sessions",
    "school_ai_permissions", "school_learning_evidence", "school_attempts", "school_reviews",
    "school_turns", "school_revision_checks", "school_revision_notes", "school_practice_sets",
    "school_practice_items", "school_material_reads", "school_community_posts",
    "school_community_interactions", "school_card_checks", "school_card_drafts",
    "school_peer_checkpoints", "school_relay_lessons", "school_followups", "school_daily_paths",
    "school_daily_checks", "school_chapter_checks", "school_recall_checks", "school_paper_checks",
    "school_timed_sessions", "school_timed_items", "school_timed_marks", "school_quick_checks",
    "school_network_checks",
)


class Stop(Exception):
    """An expected failure whose message is safe for the operator."""


def entry(tenant, learner):
    # Keep the offline planner dependency-free. Recheck with the application
    # implementation in the migration container before writing anything.
    slot = hashlib.sha256(f"roster/{tenant}/{learner}".encode()).hexdigest()[:32]
    return {"learner_id":learner, "account_slot":slot, "nickname":"Student "+slot[:6]}


def create_plan():
    tenant = str(uuid4())
    teacher = str(uuid4())
    students = []
    while len(students) < SIZE:
        candidate = entry(tenant, str(uuid4()))
        if candidate["nickname"] not in {r["nickname"] for r in students}:
            students.append(candidate)
    return {"format":"cs-class-pilot-v1", "tenant_id":tenant,
            "teacher_id":teacher, "students":students}


def validate(plan):
    invalid = Stop("Invalid mapping. Use the original roster.json.")
    if not isinstance(plan, dict) or set(plan)!={"format","tenant_id","teacher_id","students"}:
        raise invalid
    if plan["format"]!="cs-class-pilot-v1" or not isinstance(plan["students"],list) or len(plan["students"])!=SIZE:
        raise invalid
    tenant = plan["tenant_id"]
    ids = [tenant, plan["teacher_id"]]
    labels = set()
    for row in plan["students"]:
        if not isinstance(row,dict) or "learner_id" not in row or not isinstance(row["learner_id"],str):
            raise invalid
        learner = row["learner_id"]
        expected = entry(tenant,learner)
        suffix = expected["account_slot"][:6]
        # Accept exactly the labels the previous offline generator produced.
        # Do not rewrite a school's existing file or change its identities.
        legacy = dict(expected, nickname="学生 "+suffix)
        if row not in (expected, legacy) or suffix in labels:
            raise invalid
        labels.add(suffix)
        ids.append(learner)
    for value in ids:
        if not isinstance(value,str):
            raise invalid
        try:
            parsed = UUID(value)
        except ValueError:
            raise invalid from None
        if str(parsed)!=value or parsed.version!=4:
            raise invalid
    if len(set(ids))!=SIZE+2:
        raise invalid
    return plan


def write_plan(folder):
    if not folder.is_absolute() or folder.resolve().is_relative_to(Path(__file__).resolve().parents[1]):
        raise Stop("Specify the absolute path of a new directory outside the source tree.")
    if os.name!="posix" and not (os.name=="nt" and sys.version_info>=(3,13)):
        raise Stop("Create the mapping on a Linux management host or a Windows host with Python 3.13 or later.")
    data = json.dumps(validate(create_plan()),ensure_ascii=False,indent=2)+"\n"
    try:
        folder.mkdir(mode=0o700)
    except FileExistsError:
        raise Stop("Directory already exists. Reuse the existing mapping. Never provision the same class twice.") from None
    if os.name=="posix" and folder.stat().st_mode & 0o077:
        raise Stop("Could not restrict access to the current user. No roster was written.")
    with os.fdopen(os.open(folder/"roster.json", os.O_CREAT|os.O_EXCL|os.O_WRONLY, 0o600),
                   "w",encoding="utf8") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def load_plan(raw):
    def unique(pairs):
        result = dict(pairs)
        if len(result)!=len(pairs):
            raise Stop("The mapping contains a duplicate field.")
        return result
    if not raw or len(raw)>MAX_BYTES:
        raise Stop("Provide a valid roster.json on standard input.")
    try:
        return validate(json.loads(raw.decode("utf8"), object_pairs_hook=unique))
    except (ValueError,RecursionError):
        raise Stop("The mapping must be a UTF-8 JSON document.") from None


async def provision(db, plan):
    from production_store import SCHEMA_VERSION
    from student_accounts import account_slot

    validate(plan)
    tenant = plan["tenant_id"]
    people = [(tenant,row["learner_id"]) for row in plan["students"]]
    if any(account_slot(*key)!=row["account_slot"] for key,row in zip(people,plan["students"])):
        raise Stop("The account mapping in the container differs from the plan.")
    async with db.transaction(isolation="read_committed"):
        await db.execute("SET LOCAL lock_timeout='5s'")
        await db.execute("SET LOCAL search_path=public")
        if not await db.fetchval("""SELECT session_user='school_owner' AND current_user='school_owner'
                AND current_database()='learning' AND current_schema()='public'
                AND NOT rolsuper FROM pg_roles WHERE rolname=current_user"""):
            raise Stop("Connect directly to the school learning database as school_owner.")
        await db.execute("SELECT pg_advisory_xact_lock(9618022)")
        if SCHEMA_VERSION!=VERSION or await db.fetchval("SELECT max(version) FROM school_schema")!=VERSION:
            raise Stop("Schema mismatch. Run the migration for this release first.")
        await db.execute("LOCK TABLE school_revision_profiles IN SHARE ROW EXCLUSIVE MODE")
        found = await db.fetch("SELECT tenant_id, learner_id FROM school_revision_profiles LIMIT 8")
        if found:
            if {tuple(row) for row in found}==set(people):
                return "unchanged"
            raise Stop("Existing profiles differ from the plan or are incomplete. Check the school roster. No profiles were changed.")
        await db.execute("LOCK TABLE "+", ".join(PERSONAL_TABLES)+" IN SHARE MODE")
        if await db.fetchval("SELECT EXISTS("+" UNION ALL ".join(
                "SELECT 1 FROM "+table for table in PERSONAL_TABLES)+")"):
            raise Stop("Existing accounts or learning history detected. Use the school migration and reconciliation process.")
        digest = hashlib.sha256(BLANK.encode()).hexdigest()
        await db.executemany("""INSERT INTO school_revision_profiles
                (tenant_id,learner_id,evidence,source_digest) VALUES($1,$2,$3::jsonb,$4)""",
                [(t,u,BLANK,digest) for t,u in people])
        if await db.fetchval("""SELECT count(*) FROM school_revision_profiles
                WHERE tenant_id=$1 AND evidence=$2::jsonb AND source_digest=$3""",tenant,BLANK,digest)!=SIZE:
            raise Stop("Profile verification failed. Changes rolled back.")
        return "created"


async def apply(plan):
    if os.environ.get("DB_ROLE")!="school_owner" or not os.environ.get("DATABASE_URL"):
        raise Stop("Run apply through the Compose migrate service.")
    from production_store import connect
    db = await connect()
    try:
        return await provision(db,plan)
    finally:
        await db.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("plan").add_argument("directory",type=Path)
    commands.add_parser("apply")
    args = parser.parse_args()
    try:
        if args.command=="plan":
            write_plan(args.directory)
            print("plan=created students=7 accounts=0")
        else:
            plan = load_plan(sys.stdin.buffer.read(MAX_BYTES+1))
            result = asyncio.run(apply(plan))
            print(f"profiles={SIZE} result={result} accounts_created=0")
    except Stop as error:
        raise SystemExit(str(error)) from None
    except Exception:
        # Never dump the plan, database connection or record values on failure.
        raise SystemExit("Operation failed. Check local permissions, database role, locks and migration status.") from None


if __name__=="__main__":
    main()
