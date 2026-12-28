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
from uuid import uuid4
from pydantic import BaseModel
from urllib.parse import urlparse

from app.database import get_db
from app.models import Music, Language
from app.auth.routes import get_current_user
import os
import time
import httpx
from dotenv import load_dotenv

router = APIRouter(
    prefix="/api/music",
    tags=["Music"]
)


BASE_DIR = Path(__file__).resolve().parents[2]
MUSIC_DIR = BASE_DIR / "uploads" / "music"
MUSIC_DIR.mkdir(parents=True, exist_ok=True)


ALLOWED_EXTENSIONS = {".mp3", ".wav", ".aac", ".m4a", ".ogg"}
MAX_FILE_SIZE = 25 * 1024 * 1024

ALLOWED_MUSIC_TYPES = {"song", "background"}

ALLOWED_CATEGORIES = {
    "movie",
    "folk",
    "devotional",
    "background",
    "independent",
    "other"
}
class MusicURLCreate(BaseModel):
    title: str
    artist: str = ""
    description: str = ""
    audio_url: str
    language_id: int
    music_type: str = "song"
    category: str = "other"

# ========================================
# UPLOAD MUSIC
# ========================================

@router.post("/upload")
def upload_music(
    title: str = Form(...),
    artist: str = Form(""),
    description: str = Form(""),
    language_id: int = Form(...),
    music_type: str = Form("song"),
    category: str = Form("other"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    title = title.strip()
    music_type = music_type.strip().lower()
    category = category.strip().lower()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Music title cannot be empty"
        )

    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported audio format"
        )

    if music_type not in ALLOWED_MUSIC_TYPES:
        raise HTTPException(
            status_code=400,
            detail="music_type must be song or background"
        )

    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(
            status_code=400,
            detail="Invalid music category"
        )

    # Keep music type and category consistent.
    if category == "background":
        music_type = "background"
    elif music_type == "background" and category == "other":
        category = "background"

    language_exists = db.query(Language).filter_by(
        id=language_id
    ).first()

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
            artist=artist.strip(),
            description=description.strip(),
            audio_url=f"/uploads/music/{filename}",
            language_id=language_id,
            music_type=music_type,
            category=category
        )

        db.add(music)
        db.commit()
        db.refresh(music)

        return {
            "message": "Music uploaded successfully",
            "music_id": music.id,
            "title": music.title,
            "artist": music.artist,
            "audio_url": music.audio_url,
            "language_id": music.language_id,
            "music_type": music.music_type,
            "category": music.category
        }

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise

    finally:
        file.file.close()


# ========================================
# GET MUSIC LIBRARY
# ========================================

@router.get("/")
def get_music(
    language_id: int | None = None,
    music_type: str | None = None,
    category: str | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Music).filter(
        Music.is_published == True
    )

    if language_id is not None:
        query = query.filter(
            Music.language_id == language_id
        )

    if music_type is not None:
        music_type = music_type.strip().lower()

        if music_type not in ALLOWED_MUSIC_TYPES:
            raise HTTPException(
                status_code=400,
                detail="Invalid music_type"
            )

        query = query.filter(
            Music.music_type == music_type
        )

    if category is not None:
        category = category.strip().lower()

        if category not in ALLOWED_CATEGORIES:
            raise HTTPException(
                status_code=400,
                detail="Invalid music category"
            )

        query = query.filter(
            Music.category == category
        )

    records = query.order_by(
        Music.created_at.desc()
    ).all()

    return [
        {
            "id": item.id,
            "title": item.title,
            "artist": item.artist,
            "description": item.description,
            "audio_url": item.audio_url,
            "language_id": item.language_id,
            "music_type": item.music_type,
            "category": item.category,
            "duration_seconds": item.duration_seconds
        }
        for item in records
    ]
# ========================================
# ADD MUSIC USING DIRECT AUDIO URL
# ========================================

@router.post("/add-url")
def add_music_url(
    data: MusicURLCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    title = data.title.strip()
    audio_url = data.audio_url.strip()
    music_type = data.music_type.strip().lower()
    category = data.category.strip().lower()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Music title cannot be empty"
        )

    parsed_url = urlparse(audio_url)

    if (
        parsed_url.scheme not in {"http", "https"}
        or not parsed_url.netloc
    ):
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid HTTP or HTTPS audio URL"
        )

    if music_type not in ALLOWED_MUSIC_TYPES:
        raise HTTPException(
            status_code=400,
            detail="music_type must be song or background"
        )

    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(
            status_code=400,
            detail="Invalid music category"
        )

    if category == "background":
        music_type = "background"
    elif music_type == "background" and category == "other":
        category = "background"

    language_exists = db.query(Language).filter_by(
        id=data.language_id
    ).first()

    if not language_exists:
        raise HTTPException(
            status_code=400,
            detail="Invalid language_id"
        )

    music = Music(
        user_id=current_user.id,
        title=title,
        artist=data.artist.strip(),
        description=data.description.strip(),
        audio_url=audio_url,
        language_id=data.language_id,
        music_type=music_type,
        category=category
    )

    try:
        db.add(music)
        db.commit()
        db.refresh(music)

        return {
            "message": "Music URL added successfully",
            "music_id": music.id,
            "title": music.title,
            "artist": music.artist,
            "audio_url": music.audio_url,
            "language_id": music.language_id,
            "music_type": music.music_type,
            "category": music.category
        }

    except Exception:
        db.rollback()
        raise

load_dotenv()

@router.get("/catalog/search")
def search_jamendo_catalog(
    q: str,
    limit: int = 10
):
    q = q.strip()

    if len(q) < 2:
        raise HTTPException(
            status_code=400,
            detail="Search query must contain at least 2 characters"
        )

    if len(q) > 100:
        raise HTTPException(
            status_code=400,
            detail="Search query cannot exceed 100 characters"
        )

    if not 1 <= limit <= 20:
        raise HTTPException(
            status_code=400,
            detail="Limit must be between 1 and 20"
        )

    client_id = os.getenv("JAMENDO_CLIENT_ID")

    if not client_id:
        raise HTTPException(
            status_code=503,
            detail="Jamendo Client ID is not configured"
        )

    try:
        response = httpx.get(
            "https://api.jamendo.com/v3.0/tracks/",
            params={
                "client_id": client_id,
                "format": "json",
                "namesearch": q,
                "limit": limit,
                "imagesize": 300,
                "audioformat": "mp32",
                "type": "single albumtrack"
            },
            timeout=20
        )

        response.raise_for_status()

        data = response.json()

        headers = data.get("headers", {})

        if headers.get("status") != "success":
            raise HTTPException(
                status_code=502,
                detail=headers.get(
                    "error_message",
                    "Jamendo catalogue search failed"
                )
            )

        tracks = data.get("results", [])
        results = []

        for track in tracks:
            download_allowed = track.get(
                "audiodownload_allowed", False
            )

            results.append({
                "provider": "jamendo",
                "external_id": track.get("id"),
                "title": track.get("name"),
                "artist": track.get("artist_name", ""),
                "album": track.get("album_name"),
                "artwork_url": (
                    track.get("image")
                    or track.get("album_image")
                ),
                "external_url": track.get("shareurl"),
                "audio_url": track.get("audio"),
                "download_url": (
                    track.get("audiodownload")
                    if download_allowed else None
                ),
                "download_allowed": download_allowed,
                "license_url": track.get("license_ccurl"),
                "duration_seconds": track.get("duration")
            })

        return {
            "provider": "jamendo",
            "query": q,
            "total": len(results),
            "results": results
        }

    except HTTPException:
        raise

    except httpx.HTTPStatusError as exc:
        print("JAMENDO HTTP ERROR:", exc.response.text[:500])
        raise HTTPException(
            status_code=502,
            detail="Jamendo API returned an HTTP error"
        )

    except httpx.RequestError as exc:
        print("JAMENDO CONNECTION ERROR:", repr(exc))
        raise HTTPException(
            status_code=502,
            detail="Could not connect to Jamendo API"
        )

    except ValueError:
        raise HTTPException(
            status_code=502,
            detail="Invalid response received from Jamendo"
        )

# ========================================
# JAMENDO MUSIC CATALOGUE SEARCH
# ========================================

JAMENDO_LANGUAGES = {
    "te": "Telugu",
    "en": "English",
    "hi": "Hindi",
    "ta": "Tamil",
    "ml": "Malayalam",
    "kn": "Kannada",
    "bn": "Bengali",
    "mr": "Marathi",
    "es": "Spanish",
    "fr": "French",
    "ko": "Korean",
    "ja": "Japanese",
    "ar": "Arabic",
    "zh": "Chinese"
}


@router.get("/catalog/search")
def search_jamendo_catalog(
    q: str,
    limit: int = 10,
    language_code: str | None = None
):
    q = q.strip()

    if len(q) < 2:
        raise HTTPException(
            status_code=400,
            detail="Search query must contain at least 2 characters"
        )

    if len(q) > 100:
        raise HTTPException(
            status_code=400,
            detail="Search query cannot exceed 100 characters"
        )

    if not 1 <= limit <= 20:
        raise HTTPException(
            status_code=400,
            detail="Limit must be between 1 and 20"
        )

    if language_code:
        language_code = language_code.strip().lower()

        if language_code not in JAMENDO_LANGUAGES:
            raise HTTPException(
                status_code=400,
                detail="Unsupported language code"
            )

    client_id = os.getenv("JAMENDO_CLIENT_ID")

    if not client_id:
        raise HTTPException(
            status_code=503,
            detail="Jamendo Client ID is not configured"
        )

    params = {
        "client_id": client_id,
        "format": "json",
        "namesearch": q,
        "limit": limit,
        "imagesize": 300,
        "audioformat": "mp32",
        "type": "single albumtrack",
        "include": "musicinfo"
    }

    if language_code:
        params["lang"] = language_code

    try:
        response = httpx.get(
            "https://api.jamendo.com/v3.0/tracks/",
            params=params,
            timeout=20
        )

        response.raise_for_status()

        data = response.json()
        headers = data.get("headers", {})

        if headers.get("status") != "success":
            raise HTTPException(
                status_code=502,
                detail=headers.get(
                    "error_message",
                    "Jamendo catalogue search failed"
                )
            )

        tracks = data.get("results", [])
        results = []

        for track in tracks:
            download_allowed = track.get(
                "audiodownload_allowed", False
            )

            music_info = track.get("musicinfo") or {}
            detected_language = music_info.get("lang") or None

            results.append({
                "provider": "jamendo",
                "external_id": track.get("id"),
                "title": track.get("name"),
                "artist": track.get("artist_name", ""),
                "album": track.get("album_name"),
                "artwork_url": (
                    track.get("image")
                    or track.get("album_image")
                ),
                "external_url": track.get("shareurl"),
                "audio_url": track.get("audio"),
                "download_url": (
                    track.get("audiodownload")
                    if download_allowed else None
                ),
                "download_allowed": download_allowed,
                "license_url": track.get("license_ccurl"),
                "duration_seconds": track.get("duration"),
                "language_code": detected_language,
                "language_name": JAMENDO_LANGUAGES.get(
                    detected_language,
                    "Unknown"
                )
            })

        return {
            "provider": "jamendo",
            "query": q,
            "language_code": language_code,
            "language_name": JAMENDO_LANGUAGES.get(language_code)
                if language_code else "All languages",
            "total": len(results),
            "results": results
        }

    except HTTPException:
        raise

    except httpx.HTTPStatusError as exc:
        print("JAMENDO HTTP ERROR:", exc.response.text[:500])
        raise HTTPException(
            status_code=502,
            detail="Jamendo API returned an HTTP error"
        )

    except httpx.RequestError as exc:
        print("JAMENDO CONNECTION ERROR:", repr(exc))
        raise HTTPException(
            status_code=502,
            detail="Could not connect to Jamendo API"
        )

    except ValueError:
        raise HTTPException(
            status_code=502,
            detail="Invalid response received from Jamendo"
        )

# ========================================
# DELETE MUSIC
# ========================================

@router.delete("/{music_id}")
def delete_music(
    music_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    music = db.query(Music).filter(
        Music.id == music_id
    ).first()

    if not music:
        raise HTTPException(
            status_code=404,
            detail="Music not found"
        )

    # Users can delete only their own music
    if music.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You are not allowed to delete this music"
        )

    audio_url = music.audio_url or ""

    # Delete the database record first
    db.delete(music)
    db.commit()

    # Remove the uploaded file, if it belongs to our music folder
    if audio_url.startswith("/uploads/music/"):
        filename = Path(audio_url).name
        file_path = (MUSIC_DIR / filename).resolve()
        music_dir = MUSIC_DIR.resolve()

        if file_path.parent == music_dir and file_path.is_file():
            try:
                file_path.unlink()
            except OSError:
                pass

    return {
        "message": "Music deleted successfully",
        "music_id": music_id
    }









