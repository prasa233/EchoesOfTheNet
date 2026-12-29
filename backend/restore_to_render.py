
import os
import subprocess
from getpass import getpass
from pathlib import Path
from sqlalchemy.engine import make_url

BACKUP_FILE = Path("backups/echoes11_local_backup.dump")
PG_RESTORE = Path(
    r"C:\Program Files\PostgreSQL\17\bin\pg_restore.exe"
)

EXPECTED_DATABASE = "echoes11_db_wie2"

if not BACKUP_FILE.is_file():
    raise SystemExit(f"Backup file not found: {BACKUP_FILE}")

if not PG_RESTORE.is_file():
    raise SystemExit(f"pg_restore not found: {PG_RESTORE}")

print("Local backup found.")
print("Target: New Render PostgreSQL database")

raw_url = getpass("Paste the NEW Render External Database URL: ")
url = make_url(raw_url)

if url.database != EXPECTED_DATABASE:
    raise SystemExit(
        f"Wrong database! Expected {EXPECTED_DATABASE}, "
        f"received {url.database}"
    )

if not url.host or not url.username or not url.password:
    raise SystemExit("The database URL is missing connection details.")

print("\nConnection details:")
print("Host:", url.host)
print("Database:", url.database)
print("Username:", url.username)
print("Password: hidden")

confirmation = input(
    f"\nType {EXPECTED_DATABASE} to confirm the restore: "
).strip()

if confirmation != EXPECTED_DATABASE:
    raise SystemExit("Confirmation did not match. Restore cancelled.")

env = os.environ.copy()
env["PGPASSWORD"] = url.password
env["PGSSLMODE"] = "require"

command = [
    str(PG_RESTORE),
    "--verbose",
    "--no-owner",
    "--no-acl",
    "--exit-on-error",
    "--single-transaction",
    "--no-password",
    "-h", url.host,
    "-p", str(url.port or 5432),
    "-U", url.username,
    "-d", url.database,
    str(BACKUP_FILE),
]

print("\nStarting database restore...")

result = subprocess.run(command, env=env)

if result.returncode == 0:
    print("\nSUCCESS: Database restore completed.")
else:
    print("\nRESTORE FAILED. Return code:", result.returncode)
    print("The single transaction should have rolled back.")
