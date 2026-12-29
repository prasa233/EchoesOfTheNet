import os
from pathlib import Path

from dotenv import load_dotenv


BACKEND_DIR = Path(__file__).resolve().parents[2]

# Load backend/.env for local development.
load_dotenv(BACKEND_DIR / ".env")

# Local default: backend/uploads
# Future Render disk: UPLOAD_DIR=/var/data/uploads
_configured_upload_dir = os.getenv("UPLOAD_DIR", "").strip()

if _configured_upload_dir:
    configured_path = Path(_configured_upload_dir).expanduser()

    UPLOAD_ROOT = (
        configured_path
        if configured_path.is_absolute()
        else BACKEND_DIR / configured_path
    ).resolve()
else:
    UPLOAD_ROOT = (BACKEND_DIR / "uploads").resolve()


UPLOAD_CATEGORIES = {
    "movies",
    "episodes",
    "reels",
    "short-videos",
    "music",
    "photos",
    "subtitles",
    "slideshows",
}


def get_upload_dir(category: str) -> Path:
    """Return a validated media directory and create it if necessary."""

    if category not in UPLOAD_CATEGORIES:
        raise ValueError(f"Unsupported upload category: {category}")

    directory = (UPLOAD_ROOT / category).resolve()

    # Ensure the resolved directory remains inside UPLOAD_ROOT.
    if directory.parent != UPLOAD_ROOT:
        raise ValueError("Invalid upload directory")

    directory.mkdir(parents=True, exist_ok=True)

    return directory