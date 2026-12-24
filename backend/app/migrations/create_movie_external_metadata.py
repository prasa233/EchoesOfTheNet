from sqlalchemy import inspect

from app.database import engine
from app.models import MovieExternalMetadata


def upgrade():
    inspector = inspect(engine)

    if not inspector.has_table("movies"):
        raise RuntimeError(
            "The movies table does not exist. Initialize the base database schema first."
        )

    MovieExternalMetadata.__table__.create(
        bind=engine,
        checkfirst=True
    )

    print("Movie external metadata migration completed successfully.")


if __name__ == "__main__":
    upgrade()