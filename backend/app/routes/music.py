
from fastapi import (
    APIRouter, Depends, UploadFile,
    File, Form, HTTPException
)
from sqlalchemy.orm import Session
from pathlib import Path
from uuid import uuid4
import shutil

from app.database import get_db
from app.models import Music, Language
from app.auth.routes import get_current_user
router = APIRouter(
    prefix="/api/music",
    tags=["Music"]
)

BASE_DIR = Path(__file__).resolve().parents[2]
MUSIC_DIR = BASE_DIR / "uploads" / "music"
MUSIC_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".mp3", ".wav", ".aac", ".m4a", ".ogg"}
MAX_FILE_SIZE = 25 * 1024 * 1024


@router.post("/upload")
def upload_music(
    title: str = Form(...),
    artist: str = Form(""),
    description: str = Form(""),
    language_id: int = Form(...),
    music_type: str = Form("song"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported audio format"
        )

    if music_type not in {"song", "background"}:
        raise HTTPException(
            status_code=400,
            detail="music_type must be song or background"
        )
    language_exists = db.query(Language).filter_by(id=language_id).first()
    if not language_exists:
        raise HTTPException(
            status_code=400,
            detail="Invalid language_id"
        )

    filename = f"{uuid4().hex}{extension}"
    file_path = MUSIC_DIR / filename

    try:
        size = 0

        with file_path.open("wb") as buffer:
            while True:
                chunk = file.file.read(1024 * 1024)
                if not chunk:
                    break

                size += len(chunk)

                if size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Audio file exceeds 25 MB"
                    )

                buffer.write(chunk)

        music = Music(
            user_id=current_user.id,
            title=title,
            artist=artist,
            description=description,
            audio_url=f"/uploads/music/{filename}",
            language_id=language_id,
            music_type=music_type
        )

        db.add(music)
        db.commit()
        db.refresh(music)

        return {
            "message": "Music uploaded successfully",
            "music_id": music.id,
            "title": music.title,
            "audio_url": music.audio_url,
            "language_id": music.language_id,
            "music_type": music.music_type
        }

    except Exception:
        db.rollback()
        if file_path.exists():
            file_path.unlink()
        raise

    finally:
        file.file.close()


@router.get("/")
def get_music(
    language_id: int | None = None,
    music_type: str | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Music).filter(
        Music.is_published == True
    )

    if language_id is not None:
        query = query.filter(Music.language_id == language_id)

    if music_type is not None:
        if music_type not in {"song", "background"}:
            raise HTTPException(
                status_code=400,
                detail="Invalid music_type"
            )
        query = query.filter(Music.music_type == music_type)

    records = query.order_by(Music.created_at.desc()).all()

    return [
        {
            "id": item.id,
            "title": item.title,
            "artist": item.artist,
            "description": item.description,
            "audio_url": item.audio_url,
            "language_id": item.language_id,
            "music_type": item.music_type,
            "duration_seconds": item.duration_seconds
        }
        for item in records
    ]
