
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, Movie, WebSeries, Episode, Video
from app.auth.routes import get_current_admin

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin Panel"]
)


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
