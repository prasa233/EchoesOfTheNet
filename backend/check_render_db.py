

from getpass import getpass
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url

# Enter the COMPLETE External Database URL.
# Input is hidden so credentials aren't displayed.
database_url = getpass("Paste Render External Database URL: ").strip()

try:
    url = make_url(database_url)

    # Use psycopg2 driver
    url = url.set(drivername="postgresql+psycopg2")

    # Require encrypted connection
    url = url.update_query_dict({"sslmode": "require"})

    engine = create_engine(url, pool_pre_ping=True)

    with engine.connect() as conn:
        inspector = inspect(conn)
        tables = inspector.get_table_names()

        print("\nRENDER DATABASE CONNECTION: SUCCESS")
        print("TOTAL TABLES:", len(tables))
        print("\nTABLES:")

        for table in tables:
            print("-", table)

        print("\nRECORD COUNTS:")

        for table in tables:
            count = conn.execute(
                text(f'SELECT COUNT(*) FROM "{table}"')
            ).scalar()

            print(f"{table}: {count}")

    engine.dispose()

except Exception as error:
    print("\nDATABASE CONNECTION FAILED")
    print(type(error).__name__, str(error)[:500])
