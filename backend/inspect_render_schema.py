
from getpass import getpass

from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import make_url


database_url = getpass("Paste NEW Render External Database URL: ").strip()

url = make_url(database_url)

url = url.set(
    drivername="postgresql+psycopg2"
).update_query_dict({
    "sslmode": "require"
})

engine = create_engine(url, pool_pre_ping=True)

try:
    inspector = inspect(engine)

    print("\nConnected database:", engine.url.database)
    print("Host:", engine.url.host)

    if not inspector.has_table("web_series"):
        print("\nweb_series table does not exist!")
    else:
        print("\nWeb Series columns:")

        columns = inspector.get_columns("web_series")

        for column in columns:
            print(
                f"- {column['name']} "
                f"({column['type']})"
            )

        column_names = {column["name"] for column in columns}

        print("\nwebsite_url exists:", "website_url" in column_names)
        print("video_url exists:", "video_url" in column_names)

    print("\nEpisode foreign keys:")
    if inspector.has_table("episodes"):
        for fk in inspector.get_foreign_keys("episodes"):
            print(fk)

finally:
    engine.dispose()
