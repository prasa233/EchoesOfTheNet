from fastapi import (
    APIRouter, Depends, UploadFile,
    File, Form, HTTPException
)
from sqlalchemy.orm import Session
from pathlib import Path
from uuid import uuid4

from app.database import get_db
from app.models import Photo, PhotoAlbum
from app.auth.routes import get_current_user

router = APIRouter(
    prefix="/api/photos",
    tags=["Photos"]
)

BASE_DIR = Path(__file__).resolve().parents[2]
PHOTO_DIR = BASE_DIR / "uploads" / "photos"
PHOTO_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp"
}

MAX_FILE_SIZE = 10 * 1024 * 1024


@router.post("/upload")
def upload_photo(
    title: str = Form(...),
    description: str = Form(""),
    album_id: int | None = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported image format"
        )

    if album_id is not None:
        album = db.query(PhotoAlbum).filter(
            PhotoAlbum.id == album_id,
            PhotoAlbum.user_id == current_user.id
        ).first()

        if not album:
            raise HTTPException(
                status_code=404,
                detail="Photo album not found"
            )

    filename = f"{uuid4().hex}{extension}"
    file_path = PHOTO_DIR / filename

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
                        detail="Image exceeds 10 MB"
                    )

                buffer.write(chunk)

        photo = Photo(
            user_id=current_user.id,
            title=title,
            description=description,
            image_url=f"/uploads/photos/{filename}",
            album_id=album_id
        )

        db.add(photo)
        db.commit()
        db.refresh(photo)

        return {
            "message": "Photo uploaded successfully",
            "photo_id": photo.id,
            "title": photo.title,
            "image_url": photo.image_url,
            "album_id": photo.album_id
        }

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise

    finally:
        file.file.close()


@router.get("/")
def get_photos(
    album_id: int | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Photo).filter(
        Photo.is_published == True
    )

    if album_id is not None:
        query = query.filter(
            Photo.album_id == album_id
        )

    records = query.order_by(
        Photo.created_at.desc()
    ).all()

    return [
        {
            "id": item.id,
            "title": item.title,
            "description": item.description,
            "image_url": item.image_url,
            "album_id": item.album_id
        }
        for item in records
    ]