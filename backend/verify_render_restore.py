
from getpass import getpass

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url

EXPECTED_DATABASE = "echoes11_db_wie2"

raw_url = getpass("Paste the NEW Render External Database URL: ")
url = make_url(raw_url)

if url.database != EXPECTED_DATABASE:
    raise SystemExit("Wrong database. Verification cancelled.")

url = url.set(drivername="postgresql+psycopg2")
url = url.update_query_dict({"sslmode": "require"})

engine = create_engine(url, pool_pre_ping=True)

try:
    with engine.connect() as conn:
        database = conn.execute(
            text("SELECT current_database()")
        ).scalar_one()

        print("\nConnected database:", database)

        tables = inspect(conn).get_table_names(schema="public")

        print("Total tables:", len(tables))
        print("\nTABLE RECORD COUNTS")
        print("-" * 40)

        total_records = 0

        for table in sorted(tables):
            quoted = engine.dialect.identifier_preparer.quote(table)

            count = conn.execute(
                text(f"SELECT COUNT(*) FROM public.{quoted}")
            ).scalar_one()

            total_records += count
            print(f"{table}: {count}")

        print("-" * 40)
        print("Total records across tables:", total_records)

        if len(tables) == 22:
            print("\nSUCCESS: All 22 tables verified.")
        else:
            print("\nWARNING: Expected 22 tables.")

finally:
    engine.dispose()
