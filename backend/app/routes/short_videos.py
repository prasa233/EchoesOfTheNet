
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.database import get_db
from app.models import Video, User
from app.schemas import ShortVideoCreate
from app.auth.routes import get_current_user
from app.storage.video_storage import save_video_upload, BACKEND_DIR


router = APIRouter(
    prefix="/api/short-videos",
    tags=["Short Videos"]
)

MAX_VIDEO_SIZE = 100 * 1024 * 1024  # 100 MB


def get_short_video_or_404(video_id: int, db: Session):
    video = db.query(Video).filter(
        Video.id == video_id,
        Video.video_type == "short",
        Video.is_published == True
    ).first()

    if not video:
        raise HTTPException(
            status_code=404,
            detail="Short video not found"
        )

    return video


# GET ALL SHORT VIDEOS
@router.get("/")
def get_short_videos(db: Session = Depends(get_db)):
    videos = db.query(Video).filter(
        Video.video_type == "short",
        Video.is_published == True
    ).order_by(desc(Video.created_at)).all()

    result = []

    for video in videos:
        creator = db.query(User).filter(
            User.id == video.user_id
        ).first()

        result.append({
            "id": video.id,
            "user_id": video.user_id,
            "username": creator.username if creator else "Unknown",
            "title": video.title,
            "description": video.description,
            "video_url": video.video_url,
            "thumbnail_url": video.thumbnail_url,
            "language_id": video.language_id,
            "views": video.views,
            "created_at": video.created_at
        })

    return result


# CREATE SHORT VIDEO USING URL
@router.post("/")
def create_short_video(
    data: ShortVideoCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    video = Video(
        user_id=current_user.id,
        title=data.title,
        description=data.description,
        video_url=data.video_url,
        thumbnail_url=data.thumbnail_url,
        language_id=data.language_id,
        video_type="short",
        is_published=True
    )

    db.add(video)
    db.commit()
    db.refresh(video)

    return {
        "message": "Short video created successfully",
        "video_id": video.id
    }


# UPLOAD SHORT VIDEO FROM PC / MOBILE
@router.post("/upload")
async def upload_short_video(
    title: str = Form(...),
    file: UploadFile = File(...),
    description: str = Form(""),
    thumbnail_url: str = Form(""),
    language_id: int | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    saved_upload = None

    try:
        saved_upload = await save_video_upload(
            upload=file,
            category="short-videos",
            max_size_bytes=MAX_VIDEO_SIZE
        )

        video = Video(
            user_id=current_user.id,
            title=title,
            description=description,
            video_url=saved_upload["video_url"],
            thumbnail_url=thumbnail_url or None,
            language_id=language_id,
            video_type="short",
            is_published=True
        )

        db.add(video)
        db.commit()
        db.refresh(video)

        return {
            "message": "Short video uploaded successfully",
            "video_id": video.id,
            "video_url": video.video_url
        }

    except Exception:
        db.rollback()

        if saved_upload:
            file_path = (
                BACKEND_DIR
                / "uploads"
                / "short-videos"
                / saved_upload["filename"]
            )

            if file_path.exists():
                file_path.unlink()

        raise


# INCREMENT SHORT VIDEO VIEW
@router.post("/{video_id}/view")
def view_short_video(
    video_id: int,
    db: Session = Depends(get_db)
):
    video = get_short_video_or_404(video_id, db)

    video.views = (video.views or 0) + 1
    db.commit()

    return {
        "message": "View counted",
        "views": video.views
    }
