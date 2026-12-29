
from getpass import getpass
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url

database_url = getpass("Paste NEW Render External Database URL: ").strip()

url = make_url(database_url)
url = url.set(drivername="postgresql+psycopg2")
url = url.update_query_dict({"sslmode": "require"})

engine = create_engine(url, pool_pre_ping=True)

try:
    inspector = inspect(engine)
    tables = inspector.get_table_names()

    print("\nDatabase inspection successful!")
    print("Total tables:", len(tables))

    with engine.connect() as connection:
        for table in tables:
            quoted_table = (
                engine.dialect.identifier_preparer.quote(table)
            )
            count = connection.execute(
                text(f"SELECT COUNT(*) FROM {quoted_table}")
            ).scalar()

            print(f"{table}: {count} records")

finally:
    engine.dispose()
