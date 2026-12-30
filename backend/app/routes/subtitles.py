
from fastapi import (
    APIRouter,
    Depends,
    UploadFile,
    File,
    Form,
    HTTPException
)
from sqlalchemy.orm import Session
from pathlib import Path

from app.database import get_db
from app.models import Subtitle, Language, Movie, Episode, Video
from app.auth.routes import get_current_user
from app.storage.supabase_storage import (
    upload_to_supabase,
    delete_from_supabase
)

router = APIRouter(
    prefix="/api/subtitles",
    tags=["Subtitles"]
)

ALLOWED_EXTENSIONS = {".vtt"}
MAX_FILE_SIZE = 2 * 1024 * 1024


@router.post("/upload")
async def upload_subtitle(
    content_type: str = Form(...),
    content_id: int = Form(...),
    language_id: int = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    content_type = content_type.lower().strip()

    if content_type not in {"movie", "episode", "video"}:
        raise HTTPException(
            status_code=400,
            detail="Invalid content_type"
        )

    if content_type == "movie":
        content = db.query(Movie).filter(
            Movie.id == content_id
        ).first()
    elif content_type == "episode":
        content = db.query(Episode).filter(
            Episode.id == content_id
        ).first()
    else:
        content = db.query(Video).filter(
            Video.id == content_id
        ).first()

    if not content:
        raise HTTPException(
            status_code=404,
            detail="Content not found"
        )

    language = db.query(Language).filter(
        Language.id == language_id
    ).first()

    if not language:
        raise HTTPException(
            status_code=400,
            detail="Invalid language_id"
        )

    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only VTT subtitle files are supported"
        )

    subtitle_upload = None

    try:
        # Read and enforce the existing 2 MB limit.
        file_bytes = await file.read(MAX_FILE_SIZE + 1)

        if not file_bytes:
            raise HTTPException(
                status_code=400,
                detail="Subtitle file is empty"
            )

        if len(file_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Subtitle file exceeds 2 MB"
            )

        # Basic WebVTT file validation.
        if not file_bytes.startswith(b"WEBVTT"):
            raise HTTPException(
                status_code=400,
                detail="Invalid WebVTT subtitle file"
            )

        # Upload to Supabase Storage.
        from app.storage.supabase_storage import (
            upload_bytes_to_supabase
        )

        subtitle_upload = upload_bytes_to_supabase(
            image_bytes=file_bytes,
            category="subtitles",
            extension=".vtt",
            content_type="text/vtt"
        )

        subtitle = Subtitle(
            content_type=content_type,
            content_id=content_id,
            language_id=language_id,
            subtitle_url=subtitle_upload["url"],
            format="vtt"
        )

        db.add(subtitle)
        db.commit()
        db.refresh(subtitle)

        return {
            "message": "Subtitle uploaded successfully",
            "subtitle_id": subtitle.id,
            "content_type": subtitle.content_type,
            "content_id": subtitle.content_id,
            "language_id": subtitle.language_id,
            "subtitle_url": subtitle.subtitle_url
        }

    except Exception:
        db.rollback()

        if subtitle_upload:
            delete_from_supabase(
                subtitle_upload["path"]
            )

        raise

    finally:
        await file.close()


@router.get("/")
def get_subtitles(
    content_type: str,
    content_id: int,
    db: Session = Depends(get_db)
):
    content_type = content_type.lower().strip()

    if content_type not in {"movie", "episode", "video"}:
        raise HTTPException(
            status_code=400,
            detail="Invalid content_type"
        )

    subtitles = (
        db.query(Subtitle, Language)
        .join(Language, Subtitle.language_id == Language.id)
        .filter(
            Subtitle.content_type == content_type,
            Subtitle.content_id == content_id
        )
        .all()
    )

    return [
        {
            "id": subtitle.id,
            "content_type": subtitle.content_type,
            "content_id": subtitle.content_id,
            "language_id": subtitle.language_id,
            "language_code": language.code,
            "subtitle_url": subtitle.subtitle_url,
            "format": subtitle.format
        }
        for subtitle, language in subtitles
    ]
