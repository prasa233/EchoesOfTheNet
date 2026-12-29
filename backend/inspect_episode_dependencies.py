
from getpass import getpass

from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import make_url

database_url = getpass("Paste NEW Render External Database URL: ").strip()

url = make_url(database_url)
url = url.set(
    drivername="postgresql+psycopg2"
).update_query_dict({"sslmode": "require"})

engine = create_engine(url, pool_pre_ping=True)

try:
    inspector = inspect(engine)

    print("\nTables referencing episodes:")

    for table in inspector.get_table_names(schema="public"):
        for fk in inspector.get_foreign_keys(table, schema="public"):
            if fk.get("referred_table") == "episodes":
                print({
                    "table": table,
                    "foreign_key": fk["name"],
                    "columns": fk["constrained_columns"],
                    "options": fk.get("options"),
                })

    print("\nEpisode table columns:")
    for column in inspector.get_columns("episodes", schema="public"):
        print(column["name"], column["type"])

finally:
    engine.dispose()
