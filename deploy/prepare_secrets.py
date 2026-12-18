"""Provision a new protected Compose secret directory on the Linux deployment host."""
import argparse
import os
from pathlib import Path
import secrets

VARIABLES = {
    "pg_bootstrap": "SCHOOL_PG_BOOTSTRAP_PASSWORD",
    "pg_owner": "SCHOOL_PG_OWNER_PASSWORD",
    "pg_api": "SCHOOL_PG_API_PASSWORD",
    "pg_worker": "SCHOOL_PG_WORKER_PASSWORD",
    "redis_pass": "SCHOOL_REDIS_PASSWORD",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    directory = args.directory.resolve()
    if os.name != "posix" or not args.directory.is_absolute() or directory.is_relative_to(Path(__file__).resolve().parents[1]):
        parser.error("Choose an absolute directory on the Linux host outside the source checkout")
    values = {name: os.environ[key] if key in os.environ else secrets.token_urlsafe(40)
              for name, key in VARIABLES.items()}
    if any(len(v) < 24 or any(c in v for c in "\x00\r\n") for v in values.values()):
        parser.error("Use independent single-line credentials of at least 24 characters")
    if len(set(values.values())) != len(values):
        parser.error("Use a different secret for each role")
    os.umask(0o077)
    directory.mkdir(mode=0o700)
    for name, value in values.items():
        path = directory / name
        path.write_text(value, encoding="utf8")
        # The host directory is traversable only by its owner. Docker bind
        # mounts each selected file so non-root processes can read their own.
        path.chmod(0o444)
    project_key = os.getenv("OPENAI_API_KEY", "").strip()
    path = directory / "openai_project"
    path.write_text(project_key, encoding="utf8")
    path.chmod(0o444)
    print("Created database, Redis and OpenAI service secret files")


if __name__ == "__main__":
    main()
