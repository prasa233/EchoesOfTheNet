from sqlalchemy import inspect

from app.database import engine
from app.models import ContentSyncSettings


def upgrade():
    inspector = inspect(engine)

    if not inspector.has_table("movies"):
        raise RuntimeError(
            "The movies table does not exist. Initialize the base database schema first."
        )

    ContentSyncSettings.__table__.create(
        bind=engine,
        checkfirst=True
    )

    print("Content sync settings migration completed successfully.")


if __name__ == "__main__":
    upgrade()