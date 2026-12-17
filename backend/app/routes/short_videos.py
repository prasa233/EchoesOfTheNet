from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from pathlib import Path
from uuid import uuid4
import shutil
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.database import get_db
from app.models import Video, User
from app.schemas import ShortVideoCreate
from app.auth.routes import get_current_user

router = APIRouter(
    prefix="/api/short-videos",
    tags=["Short Videos"]
)
# ========================================
# PHASE 8 - LOCAL VIDEO UPLOAD SETTINGS
# ========================================

BASE_DIR = Path(__file__).resolve().parents[2]
UPLOAD_DIR = BASE_DIR / "uploads" / "short-videos"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_VIDEO_TYPES = {
    "video/mp4",
    "video/webm",
    "video/quicktime"
}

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

# CREATE SHORT VIDEO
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

# ========================================
# UPLOAD SHORT VIDEO FROM PC / MOBILE
# ========================================

@router.post("/upload")
def upload_short_video(
    title: str = Form(...),
    file: UploadFile = File(...),
    description: str = Form(""),
    thumbnail_url: str = Form(""),
    language_id: int | None = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if file.content_type not in ALLOWED_VIDEO_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only MP4, WebM and MOV videos are allowed"
        )

    extension = Path(file.filename or "").suffix.lower()

    allowed_extensions = {".mp4", ".webm", ".mov"}

    if extension not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail="Unsupported video file extension"
        )

    filename = f"{uuid4().hex}{extension}"
    file_path = UPLOAD_DIR / filename
    file_size = 0

    try:
        with open(file_path, "wb") as destination:
            while True:
                chunk = file.file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_VIDEO_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Video size must not exceed 100 MB"
                    )

                destination.write(chunk)

        if file_size == 0:
            raise HTTPException(
                status_code=400,
                detail="Uploaded video is empty"
            )

        video = Video(
            user_id=current_user.id,
            title=title,
            description=description,
            video_url=f"/uploads/short-videos/{filename}",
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

        if file_path.exists():
            file_path.unlink()

        raise

    finally:
        file.file.close()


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