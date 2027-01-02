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
from app.storage.upload_paths import get_upload_dir
import mimetypes

from app.storage.supabase_storage import (
    upload_bytes_to_supabase,
    delete_from_supabase,
)
router = APIRouter(
    prefix="/api/music",
    tags=["Music"]
)



MUSIC_DIR = get_upload_dir("music")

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

    if music.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You are not allowed to delete this music"
        )

    audio_url = music.audio_url or ""

    try:
        db.delete(music)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to delete music"
        )

    # Delete old local or Supabase media after DB deletion.
    if audio_url.startswith("/uploads/music/"):
        filename = Path(audio_url).name
        file_path = (MUSIC_DIR / filename).resolve()
        music_dir = MUSIC_DIR.resolve()

        if file_path.parent == music_dir and file_path.is_file():
            try:
                file_path.unlink()
            except OSError:
                pass

    elif audio_url.startswith("https://"):
        try:
            delete_from_supabase(audio_url)
        except Exception:
            pass

    return {
        "message": "Music deleted successfully",
        "music_id": music_id
    }

    
           

    
    
        
            
          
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

# ========================================
# UPLOAD MUSIC TO SUPABASE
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

    supabase_upload = None

    try:
        if not title:
            raise HTTPException(400, "Music title cannot be empty")

        extension = Path(file.filename or "").suffix.lower()

        if extension not in ALLOWED_EXTENSIONS:
            raise HTTPException(400, "Unsupported audio format")

        if music_type not in ALLOWED_MUSIC_TYPES:
            raise HTTPException(400, "music_type must be song or background")

        if category not in ALLOWED_CATEGORIES:
            raise HTTPException(400, "Invalid music category")

        if category == "background":
            music_type = "background"
        elif music_type == "background" and category == "other":
            category = "background"

        language_exists = db.query(Language).filter_by(
            id=language_id
        ).first()

        if not language_exists:
            raise HTTPException(400, "Invalid language_id")

        audio_data = bytearray()

        while True:
            chunk = file.file.read(1024 * 1024)

            if not chunk:
                break

            audio_data.extend(chunk)

            if len(audio_data) > MAX_FILE_SIZE:
                raise HTTPException(413, "Audio file exceeds 25 MB")

        if not audio_data:
            raise HTTPException(400, "Audio file is empty")

        content_type, _ = mimetypes.guess_type(file.filename or "")

        if not content_type:
            content_type = "application/octet-stream"

        supabase_upload = upload_bytes_to_supabase(
            image_bytes=bytes(audio_data),
            category="music",
            extension=extension,
            content_type=content_type
        )

        music = Music(
            user_id=current_user.id,
            title=title,
            artist=artist.strip(),
            description=description.strip(),
            audio_url=supabase_upload["url"],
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
            "category": music.category,
            "file_size": len(audio_data)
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
        file.file.close()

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


# ========================================
# YOUTUBE MUSIC SEARCH
# ========================================

YOUTUBE_API_URL = "https://www.googleapis.com/youtube/v3/search"

# In-memory cache: reduces repeated API quota usage.
YOUTUBE_SEARCH_CACHE = {}
YOUTUBE_CACHE_TTL = 300
YOUTUBE_CACHE_MAX_SIZE = 100

YOUTUBE_LANGUAGES = {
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


@router.get("/youtube/search")
def search_youtube_music(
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

    if not 1 <= limit <= 10:
        raise HTTPException(
            status_code=400,
            detail="Limit must be between 1 and 10"
        )

    if language_code:
        language_code = language_code.strip().lower()

        if language_code not in YOUTUBE_LANGUAGES:
            raise HTTPException(
                status_code=400,
                detail="Unsupported language code"
            )

    api_key = os.getenv("YOUTUBE_API_KEY")

    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="YouTube API is not configured"
        )

    cache_key = (
        q.lower(),
        limit,
        language_code or ""
    )

    now = time.time()
    cached = YOUTUBE_SEARCH_CACHE.get(cache_key)

    if cached and now - cached["time"] < YOUTUBE_CACHE_TTL:
        return cached["data"]

    params = {
        "part": "snippet",
        "q": q,
        "type": "video",
        "maxResults": limit,
        "videoEmbeddable": "true",
        "videoSyndicated": "true",
        "regionCode": "IN",
        "safeSearch": "moderate",
        "order": "relevance",
        "key": api_key
    }

    if language_code:
        params["relevanceLanguage"] = language_code

    try:
        response = httpx.get(
            YOUTUBE_API_URL,
            params=params,
            timeout=15
        )

        response.raise_for_status()
        data = response.json()

        results = []

        for item in data.get("items", []):
            video_id = item.get("id", {}).get("videoId")
            snippet = item.get("snippet", {})

            if not video_id:
                continue

            thumbnails = snippet.get("thumbnails", {})

            thumbnail = (
                thumbnails.get("high")
                or thumbnails.get("medium")
                or thumbnails.get("default")
                or {}
            )

            results.append({
                "provider": "youtube",
                "video_id": video_id,
                "title": snippet.get("title", ""),
                "artist": snippet.get("channelTitle", ""),
                "description": snippet.get("description", ""),
                "thumbnail": thumbnail.get("url"),
                "published_at": snippet.get("publishedAt"),
                "external_url": (
                    f"https://www.youtube.com/watch?v={video_id}"
                ),
                "embed_url": (
                    f"https://www.youtube.com/embed/{video_id}"
                )
            })

        result_data = {
            "provider": "youtube",
            "query": q,
            "language_code": language_code,
            "language_name": YOUTUBE_LANGUAGES.get(
                language_code,
                "All languages"
            ),
            "total": len(results),
            "results": results
        }

        if len(YOUTUBE_SEARCH_CACHE) >= YOUTUBE_CACHE_MAX_SIZE:
            oldest_key = next(iter(YOUTUBE_SEARCH_CACHE))
            YOUTUBE_SEARCH_CACHE.pop(oldest_key, None)

        YOUTUBE_SEARCH_CACHE[cache_key] = {
            "time": now,
            "data": result_data
        }

        return result_data

  
        
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code

        try:
            error_data = exc.response.json()
            error_info = error_data.get("error", {})
            errors = error_info.get("errors", [])

            error_reason = (
    errors[0].get("reason", "")
    if errors else ""
)
            print("YOUTUBE ERROR DETAILS:", error_data)

            

        except (ValueError, IndexError, AttributeError):
            error_reason = ""
            error_message = "Invalid error response"

        # Never print or expose the API key.
        print(
            "YOUTUBE API DIAGNOSTIC:",
            {
                "status": status_code,
                "reason": error_reason,
                "message": error_message
            }
        )

        if error_reason in (
            "quotaExceeded",
            "dailyLimitExceeded"
        ):
            raise HTTPException(
                status_code=429,
                detail="YouTube API daily quota exceeded"
            )

        if error_reason in (
            "keyInvalid",
            "API_KEY_INVALID",
            "ipRefererBlocked",
            "accessNotConfigured"
        ):
            raise HTTPException(
                status_code=503,
                detail="YouTube API key or configuration error"
            )

        raise HTTPException(
            status_code=502,
            detail=f"YouTube API error: {error_reason or 'unknown'}"
        )









