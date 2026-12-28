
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
HEADER_SIZE = 32


def validate_video_signature(extension: str, header: bytes) -> bool:
    """
    Basic file-signature validation.
    MP4 and MOV use the ISO BMFF ftyp box.
    WebM uses the EBML signature.
    """

    if extension in {".mp4", ".mov"}:
        return len(header) >= 8 and header[4:8] == b"ftyp"

    if extension == ".webm":
        return header.startswith(b"\x1A\x45\xDF\xA3")

    return False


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

    if max_size_bytes <= 0:
        raise HTTPException(
            status_code=500,
            detail="Invalid video upload size configuration",
        )

    original_filename = upload.filename or ""
    extension = Path(original_filename).suffix.lower()

    if extension not in ALLOWED_VIDEO_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only MP4, WebM and MOV videos are allowed",
        )

    expected_content_type = ALLOWED_VIDEO_TYPES[extension]

    actual_content_type = (
        upload.content_type or ""
    ).lower().strip()

    if actual_content_type != expected_content_type:
        raise HTTPException(
            status_code=400,
            detail="Video file type does not match its extension",
        )

    # Validate the actual file header.
    header = await upload.read(HEADER_SIZE)

    await upload.seek(0)

    if not validate_video_signature(extension, header):
        raise HTTPException(
            status_code=400,
            detail="Invalid video file content or file signature",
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

def delete_local_video(category: str, video_url: str | None) -> bool:
    """
    Delete a previously uploaded local video.
    Never deletes external URLs or files outside the category folder.
    """

    allowed_categories = {
        "movies",
        "episodes",
        "reels",
        "short-videos",
    }

    if category not in allowed_categories or not video_url:
        return False

    expected_prefix = f"/uploads/{category}/"

    if not video_url.startswith(expected_prefix):
        return False

    filename = video_url[len(expected_prefix):]

    # Reject directory traversal and nested paths.
    if not filename or Path(filename).name != filename:
        return False

    storage_dir = (BACKEND_DIR / "uploads" / category).resolve()
    file_path = (storage_dir / filename).resolve()

    if file_path.parent != storage_dir:
        return False

    try:
        if file_path.is_file():
            file_path.unlink()
            return True
    except OSError:
        # Database update has already succeeded; cleanup can be retried.
        return False

    return False
