
from getpass import getpass
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

database_url = getpass("Paste NEW Render External Database URL: ").strip()

url = make_url(database_url)
url = url.set(drivername="postgresql+psycopg2")
url = url.update_query_dict({"sslmode": "require"})

engine = create_engine(url, pool_pre_ping=True)

try:
    with engine.connect() as connection:
        print("Connection successful!")
        print("Database:", connection.execute(
            text("SELECT current_database()")
        ).scalar())
        print("PostgreSQL version:", connection.execute(
            text("SELECT version()")
        ).scalar())
finally:
    engine.dispose()
