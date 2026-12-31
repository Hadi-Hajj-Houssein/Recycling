"""Save a copy of the whole database:  python -m scripts.backup
Needs pg_dump (it comes with PostgreSQL) of the same version as the database, or newer.
Copies hold personal data: keep them somewhere private. The backups/ folder is never committed.
"""
import os
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

from sqlalchemy.engine import make_url

from config import DB_URL


def main():
    tool = shutil.which("pg_dump") or os.getenv("PG_DUMP")
    if not tool:
        sys.exit("pg_dump was not found. Install PostgreSQL's command line tools, or set PG_DUMP to its full path.")
    url = make_url(DB_URL)
    # Passed as variables, so the password never shows in the list of running programs.
    env = os.environ | {"PGHOST": url.host or "localhost", "PGPORT": str(url.port or 5432), "PGUSER": url.username or "",
                        "PGPASSWORD": url.password or "", "PGDATABASE": url.database or "",
                        "PGSSLMODE": url.query.get("sslmode", "prefer")}
    folder = Path("backups")
    folder.mkdir(exist_ok=True)
    file = folder / f"ecocollect-{datetime.now():%Y-%m-%d-%H%M%S}.dump"
    result = subprocess.run([tool, "--format=custom", "--no-owner", "--no-privileges", f"--file={file}"], env=env)
    if result.returncode or not file.exists():
        file.unlink(missing_ok=True)
        sys.exit("The backup failed.")
    print(f"Saved {file} ({file.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
