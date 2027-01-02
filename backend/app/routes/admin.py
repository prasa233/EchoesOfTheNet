
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import Base, get_db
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
from app.services.free_movie_import import import_free_movies
from app.routes.analytics import ensure_analytics_table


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
        metadata_result = refresh_existing_movies(db, commit=False)
        import_result = import_free_movies(db)

        now = datetime.now(timezone.utc)
        settings.last_synced_at = now

        if settings.is_enabled:
            settings.next_sync_at = (
                now + timedelta(hours=settings.interval_hours)
            )

        db.commit()

        return {
            "message": (
                "Free movie import completed. "
                f"Published {import_result['imported']} new verified public-domain/CC0 movies."
            ),
            "result": {
                "metadata_sync": metadata_result,
                "free_movie_import": import_result,
            },
            "last_synced_at": settings.last_synced_at,
            "next_sync_at": settings.next_sync_at,
        }

    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Movie sync failed: {str(exc)}"
        )


# ========================================
# WEBSITE VISITOR ANALYTICS
# ========================================

@router.get("/analytics/overview")
def website_analytics_overview(
    days: int = Query(default=30, ge=1, le=365),
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    ensure_analytics_table(db)

    summary = db.execute(
        text("""
            SELECT
                COUNT(*) AS total_page_views,
                COUNT(DISTINCT visitor_id) AS unique_visitors,
                COUNT(*) FILTER (WHERE page_name = 'home') AS home_views,
                COUNT(DISTINCT visitor_id) FILTER (WHERE page_name = 'home') AS home_unique_visitors,
                COUNT(*) FILTER (WHERE page_name = 'movies') AS movies_views,
                COUNT(DISTINCT visitor_id) FILTER (WHERE page_name = 'movies') AS movies_unique_visitors,
                COUNT(*) FILTER (WHERE page_name = 'movie_detail') AS movie_detail_views,
                COUNT(DISTINCT visitor_id) FILTER (WHERE page_name = 'movie_detail') AS movie_detail_unique_visitors,
                COUNT(DISTINCT visitor_id) FILTER (WHERE is_authenticated = FALSE) AS guest_visitors,
                COUNT(DISTINCT visitor_id) FILTER (WHERE is_authenticated = TRUE) AS signed_in_visitors
            FROM website_page_views
            WHERE created_at >= NOW() - (:days * INTERVAL '1 day')
        """),
        {"days": days},
    ).mappings().one()

    daily_rows = db.execute(
        text("""
            SELECT
                DATE(created_at) AS visit_date,
                COUNT(*) AS page_views,
                COUNT(DISTINCT visitor_id) AS unique_visitors,
                COUNT(*) FILTER (WHERE page_name = 'home') AS home_views,
                COUNT(*) FILTER (WHERE page_name = 'movies') AS movies_views
            FROM website_page_views
            WHERE created_at >= NOW() - (:days * INTERVAL '1 day')
            GROUP BY DATE(created_at)
            ORDER BY visit_date
        """),
        {"days": days},
    ).mappings().all()

    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.is_active.is_(True)).count()

    return {
        "period_days": days,
        "registered_users": total_users,
        "active_users": active_users,
        "total_page_views": int(summary["total_page_views"] or 0),
        "unique_visitors": int(summary["unique_visitors"] or 0),
        "home_views": int(summary["home_views"] or 0),
        "home_unique_visitors": int(summary["home_unique_visitors"] or 0),
        "movies_views": int(summary["movies_views"] or 0),
        "movies_unique_visitors": int(summary["movies_unique_visitors"] or 0),
        "movie_detail_views": int(summary["movie_detail_views"] or 0),
        "movie_detail_unique_visitors": int(summary["movie_detail_unique_visitors"] or 0),
        "guest_visitors": int(summary["guest_visitors"] or 0),
        "signed_in_visitors": int(summary["signed_in_visitors"] or 0),
        "daily": [
            {
                "date": row["visit_date"].isoformat(),
                "page_views": int(row["page_views"]),
                "unique_visitors": int(row["unique_visitors"]),
                "home_views": int(row["home_views"]),
                "movies_views": int(row["movies_views"]),
            }
            for row in daily_rows
        ],
    }


@router.get("/analytics/visitors")
def website_analytics_visitors(
    days: int = Query(default=30, ge=1, le=365),
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    ensure_analytics_table(db)
    rows = db.execute(
        text("""
            SELECT
                u.id AS user_id,
                u.username,
                u.email,
                u.role,
                u.created_at AS registered_at,
                MAX(p.created_at) AS last_visit,
                COUNT(p.id) AS page_views,
                COUNT(*) FILTER (WHERE p.page_name = 'home') AS home_views,
                COUNT(*) FILTER (WHERE p.page_name = 'movies') AS movies_views
            FROM users u
            INNER JOIN website_page_views p ON p.user_id = u.id
            WHERE p.created_at >= NOW() - (:days * INTERVAL '1 day')
            GROUP BY u.id, u.username, u.email, u.role, u.created_at
            ORDER BY MAX(p.created_at) DESC
            LIMIT 500
        """),
        {"days": days},
    ).mappings().all()

    return {
        "period_days": days,
        "users": [
            {
                "user_id": row["user_id"],
                "username": row["username"],
                "email": row["email"],
                "role": row["role"],
                "registered_at": row["registered_at"].isoformat() if row["registered_at"] else None,
                "last_visit": row["last_visit"].isoformat() if row["last_visit"] else None,
                "page_views": int(row["page_views"] or 0),
                "home_views": int(row["home_views"] or 0),
                "movies_views": int(row["movies_views"] or 0),
            }
            for row in rows
        ],
    }


@router.get("/users/overview")
def admin_users_overview(
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    users = db.query(User).order_by(User.created_at.desc()).limit(1000).all()
    return {
        "total_users": db.query(User).count(),
        "active_users": db.query(User).filter(User.is_active.is_(True)).count(),
        "inactive_users": db.query(User).filter(User.is_active.is_(False)).count(),
        "users": [
            {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "role": user.role,
                "is_active": bool(user.is_active),
                "registered_at": user.created_at.isoformat() if user.created_at else None,
            }
            for user in users
        ],
    }


@router.delete("/users/{user_id}")
def delete_admin_managed_user(
    user_id: int,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Permanently delete a regular user and rows directly owned by that user."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User account not found.")

    if target.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account.")

    if target.role == "admin":
        raise HTTPException(status_code=403, detail="Admin accounts cannot be deleted from this screen.")

    username = target.username
    try:
        # Remove rows in tables with a direct foreign key to users.id, then the account.
        # Reverse dependency order ensures child records are removed before parent records.
        for table in reversed(Base.metadata.sorted_tables):
            if table.name == User.__tablename__:
                continue
            user_fk_columns = [
                column for column in table.columns
                if any(fk.target_fullname == "users.id" for fk in column.foreign_keys)
            ]
            for column in user_fk_columns:
                db.execute(table.delete().where(column == user_id))

        db.delete(target)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Unable to delete this user account. No changes were saved.")

    return {"message": f"User '{username}' and their account details were deleted successfully."}
