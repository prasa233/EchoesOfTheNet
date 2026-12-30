
import os
import uuid
from pathlib import Path
from functools import lru_cache
from urllib.parse import urlparse, unquote

from dotenv import load_dotenv
from fastapi import HTTPException, UploadFile
from supabase import create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")
SUPABASE_BUCKET = os.getenv(
    "SUPABASE_BUCKET",
    "echoes-media"
)

MAX_FILE_SIZE = (
    int(os.getenv("SUPABASE_MAX_FILE_SIZE_MB", "50"))
    * 1024 * 1024
)

ALLOWED_CATEGORIES = {
    "movies",
    "episodes",
    "reels",
    "short-videos",
    "music",
    "photos",
    "subtitles",
}


@lru_cache(maxsize=1)
def get_supabase_client():
    if not SUPABASE_URL or not SUPABASE_SECRET_KEY:
        raise HTTPException(
            status_code=503,
            detail="Supabase credentials are missing."
        )

    return create_client(
        SUPABASE_URL,
        SUPABASE_SECRET_KEY
    )


async def upload_to_supabase(file: UploadFile, category: str):
    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid category.")

    extension = Path(file.filename or "").suffix.lower()

    if not extension:
        raise HTTPException(status_code=400, detail="File extension required.")

    try:
        file_bytes = await file.read(MAX_FILE_SIZE + 1)

        if not file_bytes or len(file_bytes) > MAX_FILE_SIZE:
            raise HTTPException(status_code=413, detail="File is empty or exceeds upload limit.")

        content_type = file.content_type or "application/octet-stream"
        object_path = f"{category}/{uuid.uuid4().hex}{extension}"

        client = get_supabase_client()

        client.storage.from_(SUPABASE_BUCKET).upload(
            path=object_path,
            file=file_bytes,
            file_options={
                "content-type": content_type,
                "cache-control": "3600",
                "upsert": "false",
            }
        )

        public_url = client.storage.from_(
            SUPABASE_BUCKET
        ).get_public_url(object_path)

        return {
            "url": public_url,
            "path": object_path,
            "size": len(file_bytes),
            "content_type": content_type,
        }

    except HTTPException:
        raise
    except Exception as exc:
        print("Supabase upload error:", str(exc))
        raise HTTPException(status_code=502, detail="Supabase upload failed.")
    finally:
        await file.close()


def upload_bytes_to_supabase(
    image_bytes: bytes,
    category: str,
    extension: str,
    content_type: str
):
    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid category.")

    if not image_bytes or len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="Invalid file size.")

    if not extension.startswith(".") or "/" in extension or "\\" in extension:
        raise HTTPException(status_code=400, detail="Invalid extension.")

    object_path = f"{category}/{uuid.uuid4().hex}{extension}"

    try:
        client = get_supabase_client()

        client.storage.from_(SUPABASE_BUCKET).upload(
            path=object_path,
            file=image_bytes,
            file_options={
                "content-type": content_type,
                "cache-control": "3600",
                "upsert": "false",
            }
        )

        public_url = client.storage.from_(
            SUPABASE_BUCKET
        ).get_public_url(object_path)

        return {
            "url": public_url,
            "path": object_path
        }

    except HTTPException:
        raise
    except Exception as exc:
        print("Supabase upload error:", str(exc))
        raise HTTPException(status_code=502, detail="Supabase upload failed.")


def delete_from_supabase(object_path: str) -> bool:
    if not object_path:
        return False

    marker = f"/storage/v1/object/public/{SUPABASE_BUCKET}/"

    if object_path.startswith(("http://", "https://")):
        parsed = urlparse(object_path)
        base = urlparse(SUPABASE_URL or "")

        if parsed.netloc != base.netloc or marker not in parsed.path:
            return False

        object_path = unquote(parsed.path.split(marker, 1)[1])

    if object_path.startswith("/") or ".." in object_path.split("/"):
        return False

    try:
        client = get_supabase_client()
        client.storage.from_(SUPABASE_BUCKET).remove([object_path])
        return True

    except Exception as exc:
        print("Supabase delete error:", str(exc))
        return False
