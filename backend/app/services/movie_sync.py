
from datetime import datetime, timezone

from app.models import Movie, MovieExternalMetadata
from app.services.omdb import get_movie_by_imdb_id


def refresh_existing_movies(db, commit=True):
    """
    Refresh metadata for movies already linked to OMDb.

    Only updates description, poster URL and release year.
    Does not modify video URLs, publication status, ratings,
    reviews, watchlists or viewing history.
    """
    mappings = (
        db.query(MovieExternalMetadata, Movie)
        .join(Movie, Movie.id == MovieExternalMetadata.movie_id)
        .filter(MovieExternalMetadata.provider == "omdb")
        .all()
    )

    result = {
        "total": len(mappings),
        "updated": 0,
        "failed": 0,
        "errors": [],
    }

    for mapping, movie in mappings:
        try:
            metadata = get_movie_by_imdb_id(mapping.external_id)

            description = metadata.get("description")
            poster_url = metadata.get("poster_url")
            year_text = str(metadata.get("year") or "")

            if description and description != "N/A":
                movie.description = description

            if poster_url and poster_url != "N/A":
                movie.poster_url = poster_url

            if year_text[:4].isdigit():
                movie.release_year = int(year_text[:4])

            mapping.last_synced_at = datetime.now(timezone.utc)
            result["updated"] += 1

        except (RuntimeError, ValueError) as exc:
            result["failed"] += 1
            result["errors"].append({
                "movie_id": movie.id,
                "error": str(exc),
            })

    if commit:
        try:
            db.commit()
        except Exception:
            db.rollback()
            raise

    result["last_synced_at"] = datetime.now(timezone.utc).isoformat()

    return result
