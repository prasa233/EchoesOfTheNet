
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.database import get_db
from app.models import (
    Video,
    User,
    ReelLike,
    ReelComment,
    ReelShare
)
from app.schemas import ShortVideoCreate
from app.auth.routes import get_current_user
from app.storage.video_storage import save_video_upload
from app.storage.upload_paths import get_upload_dir
import re
from urllib.parse import urlparse, parse_qs
from pathlib import Path
import requests

from app.models import Language
from app.schemas import YouTubeShortVideoImport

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


# EXTRACT YOUTUBE VIDEO ID
def extract_youtube_video_id(video_url: str):
    parsed = urlparse(video_url.strip())

    if parsed.scheme not in ("http", "https"):
        raise HTTPException(400, "Invalid YouTube URL")

    host = (parsed.hostname or "").lower()
    video_id = None

    if host == "youtu.be":
        video_id = parsed.path.strip("/").split("/")[0]

    elif host in (
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com"
    ):
        if parsed.path == "/watch":
            video_id = parse_qs(parsed.query).get("v", [None])[0]

        elif parsed.path.startswith(("/shorts/", "/embed/")):
            video_id = parsed.path.split("/")[2]

    if not video_id or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
        raise HTTPException(400, "Invalid or unsupported YouTube video URL")

    return video_id


# AUTOMATICALLY IMPORT YOUTUBE SHORT VIDEO
@router.post("/import-youtube")
def import_youtube_short_video(
    data: YouTubeShortVideoImport,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    video_id = extract_youtube_video_id(data.video_url)

    embed_url = f"https://www.youtube.com/embed/{video_id}"

    # Prevent duplicate imports
    existing = db.query(Video).filter(
        Video.video_url == embed_url,
        Video.video_type == "short"
    ).first()

    if existing:
        raise HTTPException(409, "This YouTube video already exists")

    # Validate language
    if data.language_id is not None:
        language = db.query(Language).filter(
            Language.id == data.language_id
        ).first()

        if not language:
            raise HTTPException(400, "Invalid language_id")

    # Fetch YouTube metadata using official oEmbed endpoint
    try:
        response = requests.get(
            "https://www.youtube.com/oembed",
            params={
                "url": f"https://www.youtube.com/watch?v={video_id}",
                "format": "json"
            },
            timeout=10
        )

        response.raise_for_status()
        metadata = response.json()

    except requests.exceptions.RequestException:
        raise HTTPException(
            status_code=400,
            detail="Unable to retrieve YouTube metadata. Check the URL and embedding availability."
        )

    except ValueError:
        raise HTTPException(
            status_code=502,
            detail="Invalid metadata response from YouTube"
        )

    video = Video(
        user_id=current_user.id,
        title=metadata.get("title", "YouTube Short")[:255],
        description=None,
        video_url=embed_url,
        thumbnail_url=metadata.get("thumbnail_url"),
        language_id=data.language_id,
        video_type="short",
        is_published=True
    )

    try:
        db.add(video)
        db.commit()
        db.refresh(video)

    except Exception:
        db.rollback()
        raise HTTPException(500, "Unable to save YouTube video")

    return {
        "message": "YouTube video imported successfully",
        "video_id": video.id,
        "title": video.title,
        "thumbnail_url": video.thumbnail_url,
        "video_url": video.video_url,
        "youtube_channel": metadata.get("author_name"),
        "provider": "YouTube"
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
            upload_dir = get_upload_dir("short-videos").resolve()
    file_path = (upload_dir / saved_upload["filename"]).resolve()

    if file_path.parent == upload_dir and file_path.is_file():
        file_path.unlink()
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

# DELETE SHORT VIDEO
@router.delete("/{video_id}")
def delete_short_video(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    video = db.query(Video).filter(
        Video.id == video_id,
        Video.video_type == "short"
    ).first()

    if not video:
        raise HTTPException(
            status_code=404,
            detail="Short video not found"
        )

    # Only the owner or admin can delete
    if (
        video.user_id != current_user.id
        and current_user.role.lower() != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to delete this video"
        )

    # Remember local upload path before deleting database record
    local_file = None
    parsed_url = urlparse(video.video_url or "")
    url_path = parsed_url.path
    if url_path.startswith("/uploads/short-videos/"):
        filename = Path(url_path).name
    upload_dir = get_upload_dir("short-videos").resolve()

    candidate = (upload_dir / filename).resolve()

    if candidate.parent == upload_dir and candidate.is_file():
        local_file = candidate
    try:
        # Delete related records for this video only
        db.query(ReelLike).filter(
            ReelLike.video_id == video_id
        ).delete(synchronize_session=False)

        db.query(ReelComment).filter(
            ReelComment.video_id == video_id
        ).delete(synchronize_session=False)

        db.query(ReelShare).filter(
            ReelShare.video_id == video_id
        ).delete(synchronize_session=False)

        # Delete the Short Video database record
        db.delete(video)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to delete short video"
        )

    # Delete the physical upload after successful database deletion
    if local_file and local_file.is_file():
        try:
            local_file.unlink()
        except OSError:
            pass

    return {
        "message": "Short video deleted successfully",
        "video_id": video_id
    }
