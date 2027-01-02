
from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.background import BackgroundScheduler

from app.database import SessionLocal
from app.models import ContentSyncSettings
from app.services.movie_sync import refresh_existing_movies
from app.services.free_movie_import import import_free_movies


scheduler = BackgroundScheduler(timezone="UTC")


def run_scheduled_movie_sync():
    """Refresh existing OMDb-linked movies when their sync is due."""

    db = SessionLocal()

    try:
        settings = (
            db.query(ContentSyncSettings)
            .filter(
                ContentSyncSettings.id == 1,
                ContentSyncSettings.content_type == "movies",
            )
            .with_for_update()
            .first()
        )

        if not settings or not settings.is_enabled:
            db.rollback()
            return

        now = datetime.now(timezone.utc)

        # Handle timezone-naive database timestamps.
        next_sync = settings.next_sync_at

        if next_sync is not None:
            if next_sync.tzinfo is None:
                next_sync = next_sync.replace(tzinfo=timezone.utc)

            if next_sync > now:
                db.rollback()
                return

        # Refresh existing movies without committing separately.
        metadata_result = refresh_existing_movies(db, commit=False)
        import_result = import_free_movies(db)

        settings.last_synced_at = now
        settings.next_sync_at = now + timedelta(
            hours=settings.interval_hours
        )

        db.commit()

        print(
            "Automatic movie sync completed:",
            {"metadata_sync": metadata_result, "free_movie_import": import_result},
        )

    except Exception as exc:
        db.rollback()
        print("Automatic movie sync failed:", str(exc))

    finally:
        db.close()


def start_movie_scheduler():
    """Start the background scheduler."""

    if not scheduler.running:
        scheduler.add_job(
            run_scheduled_movie_sync,
            trigger="interval",
            seconds=60,
            id="automatic_movie_sync",
            max_instances=1,
            coalesce=True,
            replace_existing=True,
        )

        scheduler.start()
        print("Automatic movie scheduler started.")


def stop_movie_scheduler():
    """Stop the background scheduler."""

    if scheduler.running:
        scheduler.shutdown(wait=False)
        print("Automatic movie scheduler stopped.")
