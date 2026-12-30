
import asyncio
import json
import os
import shutil
import subprocess
from pathlib import Path
from typing import Optional
from urllib.parse import unquote, urlparse

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.auth.routes import get_current_user
from app.database import get_db
from app.models import (
    ReelComment,
    ReelLike,
    ReelShare,
    User,
    Video,
)
from app.schemas import ReelCommentCreate, ReelCreate, ReelUpdate
from app.storage.video_storage import save_video_upload
from app.storage.upload_paths import get_upload_dir

from app.storage.supabase_storage import (
    upload_bytes_to_supabase,
    delete_from_supabase,
)
MAX_REEL_VIDEO_SIZE = 50 * 1024 * 1024

router = APIRouter(prefix="/api/reels", tags=["Reels"])


# ---------------------------------------------------------
# COMMON HELPERS
# ---------------------------------------------------------

def get_reel_or_404(video_id: int, db: Session):
    reel = db.query(Video).filter(
        Video.id == video_id,
        Video.video_type == "reel",
        Video.is_published == True
    ).first()

    if not reel:
        raise HTTPException(
            status_code=404,
            detail="Reel not found"
        )

    return reel


def validate_reel_url(url: str):
    url = url.strip()
    parsed = urlparse(url)

    if not (
        (parsed.scheme in ("http", "https") and parsed.netloc)
        or url.startswith("/uploads/reels/")
    ):
        raise HTTPException(
            status_code=400,
            detail="Enter a valid HTTP/HTTPS video URL or uploaded reel path"
        )

    return url
def get_local_reel_file(video_url: str):
    """Return a safe local Reel file path, or None for external URLs."""

    if not video_url:
        return None

    parsed = urlparse(video_url)
    url_path = unquote(parsed.path)

    if not url_path.startswith("/uploads/reels/"):
        return None

    filename = Path(url_path).name

    if not filename or filename in {".", ".."}:
        return None

    reels_directory = get_upload_dir("reels").resolve()
    candidate = (reels_directory / filename).resolve()

    if candidate.parent != reels_directory:
        return None

    return candidate





def cleanup_uploaded_files(*uploads):
    """Clean up temporary local files and failed Supabase uploads."""

    reels_directory = get_upload_dir("reels").resolve()

    for upload in uploads:
        if not upload:
            continue

        # Remove uploaded Supabase object if present.
        storage_path = upload.get("path")
        if storage_path:
            try:
                delete_from_supabase(storage_path)
            except Exception:
                pass

        # Remove local temporary video.
        video_path = get_local_reel_file(
            upload.get("video_url", "")
        )

        if video_path and video_path.is_file():
            try:
                video_path.unlink()
            except OSError:
                pass

        filename = upload.get("filename")

        if filename:
            file_path = (reels_directory / filename).resolve()

            if file_path.parent == reels_directory and file_path.is_file():
                try:
                    file_path.unlink()
                except OSError:
                    pass


def upload_normalized_reel_to_supabase(normalized_upload):
    """Upload an FFmpeg-normalized local MP4 to Supabase."""

    reels_directory = get_upload_dir("reels").resolve()

    file_path = (
        reels_directory / normalized_upload["filename"]
    ).resolve()

    if file_path.parent != reels_directory or not file_path.is_file():
        raise HTTPException(
            status_code=500,
            detail="Normalized Reel video was not found."
        )

    file_size = file_path.stat().st_size

    if file_size == 0:
        raise HTTPException(
            status_code=400,
            detail="Normalized Reel video is empty."
        )

    if file_size > MAX_REEL_VIDEO_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Converted Reel video exceeds the Supabase 50 MB limit. Use a smaller video."
        )

    video_bytes = file_path.read_bytes()

    result = upload_bytes_to_supabase(
        image_bytes=video_bytes,
        category="reels",
        extension=".mp4",
        content_type="video/mp4"
    )

    return {
        "video_url": result["url"],
        "path": result["path"],
        "file_size": len(video_bytes)
    }

        
            


# ---------------------------------------------------------
# GET ALL REELS
# ---------------------------------------------------------

@router.get("/")
def get_reels(db: Session = Depends(get_db)):
    reels = db.query(Video).filter(
        Video.video_type == "reel",
        Video.is_published == True
    ).order_by(desc(Video.created_at)).all()

    result = []

    for reel in reels:
        creator = db.query(User).filter(
            User.id == reel.user_id
        ).first()

        likes = db.query(ReelLike).filter(
            ReelLike.video_id == reel.id
        ).count()

        comments = db.query(ReelComment).filter(
            ReelComment.video_id == reel.id
        ).count()

        result.append({
            "id": reel.id,
            "user_id": reel.user_id,
            "username": creator.username if creator else "Unknown",
            "title": reel.title,
            "description": reel.description,
            "video_url": reel.video_url,
            "language_id": reel.language_id,
            "thumbnail_url": reel.thumbnail_url,
            "views": reel.views,
            "likes_count": likes,
            "comments_count": comments,
            "created_at": reel.created_at
        })

    return result


# ---------------------------------------------------------
# CREATE REEL USING A VIDEO URL
# ---------------------------------------------------------

@router.post("/")
def create_reel(
    data: ReelCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    reel = Video(
        user_id=current_user.id,
        title=data.title,
        description=data.description,
        video_url=validate_reel_url(data.video_url),
        thumbnail_url=data.thumbnail_url,
        language_id=data.language_id,
        video_type="reel",
        is_published=True
    )

    db.add(reel)
    db.commit()
    db.refresh(reel)

    return {
        "message": "Reel created successfully",
        "reel_id": reel.id
    }


# ---------------------------------------------------------
# UPLOAD REEL VIDEO
# ---------------------------------------------------------

@router.post("/upload")
async def upload_reel_video(
    file: UploadFile = File(...),
    title: str = Form(...),
    description: str = Form(""),
    language_id: Optional[int] = Form(None),
    thumbnail_url: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    original_upload = None
    normalized_upload = None
    saved_upload = None

    if language_id is not None and language_id <= 0:
        language_id = None

    if thumbnail_url and thumbnail_url.strip().lower() in {
        "", "string", "null", "none"
    }:
        thumbnail_url = None

    if not title.strip():
        raise HTTPException(
            status_code=400,
            detail="Reel title cannot be empty"
        )

    try:
        original_upload = await save_video_upload(
            upload=file,
            category="reels",
            max_size_bytes=MAX_REEL_VIDEO_SIZE
        )

        normalized_upload = await normalize_reel_upload(
            original_upload
        )

        saved_upload = upload_normalized_reel_to_supabase(
            normalized_upload
        )

        reel = Video(
            user_id=current_user.id,
            title=title.strip(),
            description=description.strip(),
            video_url=saved_upload["video_url"],
            thumbnail_url=thumbnail_url,
            language_id=language_id,
            video_type="reel",
            is_published=True
        )

        db.add(reel)
        db.commit()
        db.refresh(reel)

        cleanup_uploaded_files(
            normalized_upload,
            original_upload
        )

        return {
            "message": "Reel video uploaded successfully",
            "reel_id": reel.id,
            "title": reel.title,
            "video_url": reel.video_url,
            "file_size": saved_upload["file_size"]
        }

    except Exception:
        db.rollback()

        cleanup_uploaded_files(
            saved_upload,
            normalized_upload,
            original_upload
        )

        raise

    finally:
        await file.close()



       
       

    

# ---------------------------------------------------------
# REPLACE AN EXISTING REEL VIDEO
# ---------------------------------------------------------

@router.put("/{video_id}/upload")
async def replace_reel_video(
    video_id: int,
    file: UploadFile = File(...),
    title: str = Form(...),
    description: str = Form(""),
    language_id: Optional[int] = Form(0),
    thumbnail_url: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    original_upload = None
    normalized_upload = None
    saved_upload = None

    try:
        reel = get_reel_or_404(video_id, db)

        if (
            reel.user_id != current_user.id
            and current_user.role != "admin"
        ):
            raise HTTPException(
                status_code=403,
                detail="You can only update your own reels"
            )

        if not title.strip():
            raise HTTPException(
                status_code=400,
                detail="Reel title cannot be empty"
            )

        if language_id is not None and language_id <= 0:
            language_id = None

        if thumbnail_url and thumbnail_url.strip().lower() in {
            "", "string", "null", "none"
        }:
            thumbnail_url = None

        old_video_url = reel.video_url

        original_upload = await save_video_upload(
            upload=file,
            category="reels",
            max_size_bytes=MAX_REEL_VIDEO_SIZE
        )

        normalized_upload = await normalize_reel_upload(
            original_upload
        )

        saved_upload = upload_normalized_reel_to_supabase(
            normalized_upload
        )

        reel.title = title.strip()
        reel.description = description.strip()
        reel.video_url = saved_upload["video_url"]
        reel.language_id = language_id
        reel.thumbnail_url = thumbnail_url

        db.commit()
        db.refresh(reel)

    except Exception:
        db.rollback()

        cleanup_uploaded_files(
            saved_upload,
            normalized_upload,
            original_upload
        )

        raise

    finally:
        await file.close()

    # Delete old video only after successful database commit.
    old_file = get_local_reel_file(old_video_url)

    if old_file and old_file.is_file():
        try:
            old_file.unlink()
        except OSError:
            pass
    elif old_video_url:
        try:
            delete_from_supabase(old_video_url)
        except Exception:
            pass

    # Remove temporary local files.
    cleanup_uploaded_files(
        normalized_upload,
        original_upload
    )

    return {
        "message": "Reel video replaced successfully",
        "reel_id": reel.id,
        "title": reel.title,
        "video_url": reel.video_url,
        "file_size": saved_upload["file_size"]
    }


   

# ---------------------------------------------------------
# LIKE / UNLIKE REEL
# ---------------------------------------------------------

@router.post("/{video_id}/like")
def toggle_reel_like(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    get_reel_or_404(video_id, db)

    existing_like = db.query(ReelLike).filter(
        ReelLike.video_id == video_id,
        ReelLike.user_id == current_user.id
    ).first()

    if existing_like:
        db.delete(existing_like)
        db.commit()

        return {
            "message": "Reel unliked",
            "liked": False
        }

    like = ReelLike(
        video_id=video_id,
        user_id=current_user.id
    )

    db.add(like)
    db.commit()

    return {
        "message": "Reel liked",
        "liked": True
    }


# ---------------------------------------------------------
# UPDATE REEL METADATA OR EXTERNAL VIDEO URL
# ---------------------------------------------------------

@router.put("/{video_id}")
def update_reel(
    video_id: int,
    data: ReelUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    reel = get_reel_or_404(video_id, db)

    if (
        reel.user_id != current_user.id
        and current_user.role != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="You can only update your own reels"
        )

    update_data = data.dict(exclude_unset=True)

    if not update_data:
        raise HTTPException(
            status_code=400,
            detail="No update information provided"
        )

    if "title" in update_data and update_data["title"] is not None:
        update_data["title"] = update_data["title"].strip()

        if not update_data["title"]:
            raise HTTPException(
                status_code=400,
                detail="Title cannot be empty"
            )

    if "video_url" in update_data and update_data["video_url"] is not None:
        update_data["video_url"] = validate_reel_url(
            update_data["video_url"]
        )

    for field, value in update_data.items():
        setattr(reel, field, value)

    db.commit()
    db.refresh(reel)

    return {
        "message": "Reel updated successfully",
        "reel_id": reel.id,
        "title": reel.title,
        "video_url": reel.video_url
    }


# ---------------------------------------------------------
# DELETE REEL
# ---------------------------------------------------------

@router.delete("/{video_id}")
def delete_reel(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    reel = get_reel_or_404(video_id, db)

    if (
        reel.user_id != current_user.id
        and current_user.role != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="You can only update your own reels"
        )

    old_video_url = reel.video_url

    db.query(ReelLike).filter(
        ReelLike.video_id == video_id
    ).delete(synchronize_session=False)

    db.query(ReelComment).filter(
        ReelComment.video_id == video_id
    ).delete(synchronize_session=False)

    db.query(ReelShare).filter(
        ReelShare.video_id == video_id
    ).delete(synchronize_session=False)

    db.delete(reel)
    db.commit()

    # Delete old video after successful database deletion.
    old_file = get_local_reel_file(old_video_url)

    if old_file and old_file.is_file():
        try:
            old_file.unlink()
        except OSError:
            pass
    elif old_video_url:
        try:
            delete_from_supabase(old_video_url)
        except Exception:
            pass

    return {
        "message": "Reel deleted successfully",
        "reel_id": video_id
    }





# ---------------------------------------------------------
# GET REEL COMMENTS
# ---------------------------------------------------------

@router.get("/{video_id}/comments")
def get_reel_comments(
    video_id: int,
    db: Session = Depends(get_db)
):
    get_reel_or_404(video_id, db)

    comments = db.query(ReelComment).filter(
        ReelComment.video_id == video_id
    ).order_by(ReelComment.created_at.asc()).all()

    result = []

    for comment in comments:
        user = db.query(User).filter(
            User.id == comment.user_id
        ).first()

        result.append({
            "id": comment.id,
            "user_id": comment.user_id,
            "username": user.username if user else "Unknown",
            "comment_text": comment.comment_text,
            "created_at": comment.created_at
        })

    return result


# ---------------------------------------------------------
# ADD REEL COMMENT
# ---------------------------------------------------------

@router.post("/{video_id}/comments")
def add_reel_comment(
    video_id: int,
    data: ReelCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    get_reel_or_404(video_id, db)

    comment_text = data.comment_text.strip()

    if not comment_text:
        raise HTTPException(
            status_code=400,
            detail="Comment cannot be empty"
        )

    comment = ReelComment(
        video_id=video_id,
        user_id=current_user.id,
        comment_text=comment_text
    )

    db.add(comment)
    db.commit()
    db.refresh(comment)

    return {
        "message": "Comment added successfully",
        "comment_id": comment.id
    }


# ---------------------------------------------------------
# SHARE REEL
# ---------------------------------------------------------

@router.post("/{video_id}/share")
def share_reel(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    get_reel_or_404(video_id, db)

    share = ReelShare(
        video_id=video_id,
        user_id=current_user.id
    )

    db.add(share)
    db.commit()

    share_count = db.query(ReelShare).filter(
        ReelShare.video_id == video_id
    ).count()

    return {
        "message": "Reel shared successfully",
        "shares_count": share_count
    }


# ---------------------------------------------------------
# INCREMENT REEL VIEW
# ---------------------------------------------------------

@router.post("/{video_id}/view")
def view_reel(
    video_id: int,
    db: Session = Depends(get_db)
):
    reel = get_reel_or_404(video_id, db)

    reel.views = (reel.views or 0) + 1
    db.commit()

    return {
        "message": "View counted",
        "views": reel.views
    }


# ---------------------------------------------------------
# FFMPEG / FFPROBE HELPERS
# ---------------------------------------------------------

async def run_media_command(command, timeout_seconds=3600):
    """Run FFmpeg/FFprobe in a Windows-compatible worker thread."""

    try:
        process = await asyncio.to_thread(
            subprocess.run,
            command,
            capture_output=True,
            text=True,
            timeout=timeout_seconds,
            check=False
        )

    except FileNotFoundError:
        raise HTTPException(
            status_code=500,
            detail="FFmpeg or FFprobe executable was not found. Check the configured paths."
        )

    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=504,
            detail="Video processing timed out."
        )

    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to start FFmpeg or FFprobe: {str(exc)}"
        )

    if process.returncode != 0:
        error_message = (process.stderr or "").strip()

        raise HTTPException(
            status_code=400,
            detail=(
                "Video processing failed: "
                + error_message[-1500:]
            )
        )

    return process.stdout or ""


async def get_video_streams(file_path, ffprobe_path):
    """Read video and audio codec information."""

    output = await run_media_command(
        [
            ffprobe_path,
            "-v",
            "error",
            "-show_entries",
            "stream=codec_type,codec_name",
            "-of",
            "json",
            str(file_path),
        ],
        timeout_seconds=120,
    )

    try:
        data = json.loads(output)

    except json.JSONDecodeError:
        raise HTTPException(
            status_code=400,
            detail="Unable to inspect the uploaded video."
        )

    streams = data.get("streams", [])

    video_stream = next(
        (
            stream
            for stream in streams
            if stream.get("codec_type") == "video"
        ),
        None,
    )

    audio_stream = next(
        (
            stream
            for stream in streams
            if stream.get("codec_type") == "audio"
        ),
        None,
    )

    if not video_stream:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file does not contain a valid video stream."
        )

    return video_stream, audio_stream


async def normalize_reel_upload(saved_upload):
    """
    Convert uploaded Reel videos to browser-compatible MP4:
    H.264 video and AAC audio when audio exists.
    """

    ffmpeg_path = (
        os.getenv("FFMPEG_PATH")
        or shutil.which("ffmpeg")
    )

    ffprobe_path = (
        os.getenv("FFPROBE_PATH")
        or shutil.which("ffprobe")
    )

    if not ffmpeg_path or not ffprobe_path:
        raise HTTPException(
            status_code=500,
            detail=(
                "FFmpeg and FFprobe are required for Reel video processing. "
                "Install them and add their bin directory to PATH."
            )
        )
    reels_directory = get_upload_dir("reels")
    source_path = (
    reels_directory / saved_upload["filename"]
).resolve()
    if source_path.parent != reels_directory.resolve():
        raise HTTPException(
        status_code=400,
        detail="Invalid Reel upload path."
    )

    if not source_path.is_file():
        raise HTTPException(
            status_code=500,
            detail="Uploaded video file was not found."
        )

    temporary_path = source_path.with_name(
        f"{source_path.stem}.converted.mp4"
    )

    final_path = (
        source_path
        if source_path.suffix.lower() == ".mp4"
        else source_path.with_suffix(".mp4")
    )

    try:
        video_stream, audio_stream = await get_video_streams(
            source_path,
            ffprobe_path
        )

        video_codec = video_stream.get(
            "codec_name", ""
        ).lower()

        audio_codec = (
            audio_stream.get("codec_name", "").lower()
            if audio_stream
            else None
        )

        already_compatible = (
            source_path.suffix.lower() == ".mp4"
            and video_codec == "h264"
            and (
                audio_stream is None
                or audio_codec == "aac"
            )
        )

        if already_compatible:
            return {
                "video_url": f"/uploads/reels/{source_path.name}",
                "filename": source_path.name,
                "file_size": source_path.stat().st_size
            }

        await run_media_command(
            [
                ffmpeg_path,
                "-nostdin",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(source_path),
                "-map",
                "0:v:0",
                "-map",
                "0:a:0?",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "23",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-movflags",
                "+faststart",
                str(temporary_path),
            ],
            timeout_seconds=3600
        )

        if (
            not temporary_path.is_file()
            or temporary_path.stat().st_size == 0
        ):
            raise HTTPException(
                status_code=500,
                detail="FFmpeg did not produce a valid converted video."
            )

        converted_video, converted_audio = await get_video_streams(
            temporary_path,
            ffprobe_path
        )

        converted_video_codec = converted_video.get(
            "codec_name", ""
        ).lower()

        converted_audio_codec = (
            converted_audio.get("codec_name", "").lower()
            if converted_audio
            else None
        )

        if (
            converted_video_codec != "h264"
            or (
                converted_audio is not None
                and converted_audio_codec != "aac"
            )
        ):
            raise HTTPException(
                status_code=500,
                detail="Converted video failed codec verification."
            )

        # Replace source only after conversion and verification succeed.
        os.replace(temporary_path, final_path)

        if source_path != final_path and source_path.exists():
            source_path.unlink()

        return {
            "video_url": f"/uploads/reels/{final_path.name}",
            "filename": final_path.name,
            "file_size": final_path.stat().st_size
        }

    except Exception:
        if temporary_path.exists():
            try:
                temporary_path.unlink()
            except OSError:
                pass

        raise
