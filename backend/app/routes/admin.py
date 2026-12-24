
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    User,
    Movie,
    WebSeries,
    Episode,
    Video,
    ContentSyncSettings,
)
from app.auth.routes import get_current_admin
from app.services.movie_sync import refresh_existing_movies


router = APIRouter(
    prefix="/api/admin",
    tags=["Admin Panel"]
)


class MovieSyncSettingsRequest(BaseModel):
    interval_hours: Literal[1, 2, 3]
    is_enabled: bool


def get_or_create_movie_sync_settings(db: Session):
    settings = (
        db.query(ContentSyncSettings)
        .filter(
            ContentSyncSettings.id == 1,
            ContentSyncSettings.content_type == "movies"
        )
        .first()
    )

    if not settings:
        settings = ContentSyncSettings(
            id=1,
            content_type="movies",
            interval_hours=1,
            is_enabled=False,
        )
        db.add(settings)
        db.commit()
        db.refresh(settings)

    return settings


@router.get("/dashboard")
def admin_dashboard(
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    total_users = db.query(User).count()
    active_users = db.query(User).filter(
        User.is_active.is_(True)
    ).count()

    total_movies = db.query(Movie).count()
    published_movies = db.query(Movie).filter(
        Movie.is_published.is_(True)
    ).count()

    total_series = db.query(WebSeries).count()
    published_series = db.query(WebSeries).filter(
        WebSeries.is_published.is_(True)
    ).count()

    total_episodes = db.query(Episode).count()

    total_reels = db.query(Video).filter(
        Video.video_type == "reel"
    ).count()

    total_short_videos = db.query(Video).filter(
        Video.video_type == "short"
    ).count()

    return {
        "admin": {
            "id": admin.id,
            "username": admin.username,
            "email": admin.email
        },
        "statistics": {
            "total_users": total_users,
            "active_users": active_users,
            "total_movies": total_movies,
            "published_movies": published_movies,
            "total_web_series": total_series,
            "published_web_series": published_series,
            "total_episodes": total_episodes,
            "total_reels": total_reels,
            "total_short_videos": total_short_videos
        }
    }


# ========================================
# PHASE 13 - AUTOMATIC MOVIE SYNC SETTINGS
# ========================================

@router.get("/movie-sync/settings")
def get_movie_sync_settings(
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    settings = get_or_create_movie_sync_settings(db)

    return {
        "content_type": settings.content_type,
        "interval_hours": settings.interval_hours,
        "is_enabled": settings.is_enabled,
        "last_synced_at": settings.last_synced_at,
        "next_sync_at": settings.next_sync_at,
    }


@router.put("/movie-sync/settings")
def update_movie_sync_settings(
    request: MovieSyncSettingsRequest,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    settings = get_or_create_movie_sync_settings(db)

    settings.interval_hours = request.interval_hours
    settings.is_enabled = request.is_enabled

    if request.is_enabled:
        settings.next_sync_at = (
            datetime.now(timezone.utc)
            + timedelta(hours=request.interval_hours)
        )
    else:
        settings.next_sync_at = None

    db.commit()
    db.refresh(settings)

    return {
        "message": "Movie sync settings updated successfully.",
        "interval_hours": settings.interval_hours,
        "is_enabled": settings.is_enabled,
        "next_sync_at": settings.next_sync_at,
    }


@router.post("/movie-sync/run")
def run_manual_movie_sync(
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    settings = get_or_create_movie_sync_settings(db)

    try:
        result = refresh_existing_movies(db, commit=False)

        now = datetime.now(timezone.utc)
        settings.last_synced_at = now

        if settings.is_enabled:
            settings.next_sync_at = (
                now + timedelta(hours=settings.interval_hours)
            )

        db.commit()

        return {
            "message": "Manual movie metadata sync completed.",
            "result": result,
            "last_synced_at": settings.last_synced_at,
            "next_sync_at": settings.next_sync_at,
        }

    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Movie sync failed: {str(exc)}"
        )
