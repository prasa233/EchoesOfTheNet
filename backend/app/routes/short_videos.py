
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import desc
import mimetypes

from app.storage.supabase_storage import (
    upload_bytes_to_supabase,
    delete_from_supabase,
)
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
MAX_VIDEO_SIZE = 50 * 1024 * 1024  # 50 MB 


def upload_short_video_to_supabase(saved_upload):
    upload_dir = get_upload_dir("short-videos").resolve()

    filename = Path(saved_upload["filename"]).name
    local_file = (upload_dir / filename).resolve()

    if local_file.parent != upload_dir or not local_file.is_file():
        raise HTTPException(
            status_code=400,
            detail="Uploaded video file not found"
        )

    file_size = local_file.stat().st_size

    if file_size <= 0 or file_size > MAX_VIDEO_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Short video must be between 1 byte and 50 MB"
        )

    extension = local_file.suffix.lower()

    content_type, _ = mimetypes.guess_type(local_file.name)

    if not content_type:
        content_type = "application/octet-stream"

    with open(local_file, "rb") as video_file:
        video_bytes = video_file.read()

    result = upload_bytes_to_supabase(
        image_bytes=video_bytes,
        category="short-videos",
        extension=extension,
        content_type=content_type
    )

    return {
        "video_url": result["url"],
        "path": result["path"],
        "file_size": file_size
    }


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
    local_upload = None
    supabase_upload = None

    try:
        if not title.strip():
            raise HTTPException(
                status_code=400,
                detail="Short video title cannot be empty"
            )

        local_upload = await save_video_upload(
            upload=file,
            category="short-videos",
            max_size_bytes=MAX_VIDEO_SIZE
        )

        supabase_upload = upload_short_video_to_supabase(
            local_upload
        )

        video = Video(
            user_id=current_user.id,
            title=title.strip(),
            description=description,
            video_url=supabase_upload["video_url"],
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
            "video_url": video.video_url,
            "file_size": supabase_upload["file_size"]
        }

    except Exception:
        db.rollback()

        if supabase_upload:
            try:
                delete_from_supabase(supabase_upload["path"])
            except Exception:
                pass

        raise

    finally:
        if local_upload:
            upload_dir = get_upload_dir("short-videos").resolve()
            filename = Path(local_upload["filename"]).name
            local_file = (upload_dir / filename).resolve()

            if local_file.parent == upload_dir and local_file.is_file():
                try:
                    local_file.unlink()
                except OSError:
                    pass

        await file.close()

    
            

   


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

    if (
        video.user_id != current_user.id
        and current_user.role.lower() != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to delete this video"
        )

    old_video_url = video.video_url

    try:
        db.query(ReelLike).filter(
            ReelLike.video_id == video_id
        ).delete(synchronize_session=False)

        db.query(ReelComment).filter(
            ReelComment.video_id == video_id
        ).delete(synchronize_session=False)

        db.query(ReelShare).filter(
            ReelShare.video_id == video_id
        ).delete(synchronize_session=False)

        db.delete(video)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to delete short video"
        )

    # Delete stored media after successful database deletion.
    if old_video_url:
        parsed_url = urlparse(old_video_url)

        if parsed_url.path.startswith("/uploads/short-videos/"):
            filename = Path(parsed_url.path).name
            upload_dir = get_upload_dir("short-videos").resolve()
            local_file = (upload_dir / filename).resolve()

            if local_file.parent == upload_dir and local_file.is_file():
                try:
                    local_file.unlink()
                except OSError:
                    pass
        else:
            try:
                delete_from_supabase(old_video_url)
            except Exception:
                pass

    return {
        "message": "Short video deleted successfully",
        "video_id": video_id
    }

   
       
   
