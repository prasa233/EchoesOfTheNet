
from pathlib import Path
from uuid import uuid4
from fastapi import HTTPException, UploadFile
BACKEND_DIR = Path(__file__).resolve().parents[2]

ALLOWED_VIDEO_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
}

CHUNK_SIZE = 1024 * 1024


async def save_video_upload(
    upload: UploadFile,
    category: str,
    max_size_bytes: int,
) -> dict:

    allowed_categories = {
        "movies",
        "episodes",
        "reels",
        "short-videos",
    }

    if category not in allowed_categories:
        raise HTTPException(
            status_code=400,
            detail="Invalid video storage category",
        )

    original_filename = upload.filename or ""
    extension = Path(original_filename).suffix.lower()

    if extension not in ALLOWED_VIDEO_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only MP4, WebM and MOV videos are allowed",
        )

    expected_content_type = ALLOWED_VIDEO_TYPES[extension]

    if upload.content_type != expected_content_type:
        raise HTTPException(
            status_code=400,
            detail="Video file type does not match its extension",
        )

    storage_dir = BACKEND_DIR / "uploads" / category
    storage_dir.mkdir(parents=True, exist_ok=True)

    filename = f"{uuid4().hex}{extension}"
    file_path = storage_dir / filename

    total_size = 0

    try:
        with file_path.open("wb") as destination:
            while True:
                chunk = await upload.read(CHUNK_SIZE)

                if not chunk:
                    break

                total_size += len(chunk)

                if total_size > max_size_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail="Video file exceeds the allowed size limit",
                    )

                destination.write(chunk)

        if total_size == 0:
            raise HTTPException(
                status_code=400,
                detail="Uploaded video file is empty",
            )

        return {
            "video_url": f"/uploads/{category}/{filename}",
            "file_size": total_size,
            "filename": filename,
        }

    except Exception:
        if file_path.exists():
            file_path.unlink()
        raise

    finally:
        await upload.close()
