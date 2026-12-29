
import os
import ipaddress
from pathlib import Path
from urllib.parse import urlparse
from uuid import uuid4
import base64
import json

from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from fastapi import (
    APIRouter,
    Depends,
    UploadFile,
    File,
    Form,
    HTTPException,
)
from pydantic import BaseModel, HttpUrl
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Photo, PhotoAlbum
from app.auth.routes import get_current_user, get_current_admin
from app.storage.upload_paths import get_upload_dir


router = APIRouter(
    prefix="/api/photos",
    tags=["Photos"]
)

PHOTO_DIR = get_upload_dir("photos")

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

MAX_FILE_SIZE = 10 * 1024 * 1024


# ========================================
# REQUEST MODELS
# ========================================

class PhotoURLRequest(BaseModel):
    image_url: HttpUrl


class GeminiPhotoRequest(BaseModel):
    prompt: str


# ========================================
# COMMON HELPERS
# ========================================

def photo_response(photo):
    return {
        "id": photo.id,
        "user_id": photo.user_id,
        "title": photo.title,
        "description": photo.description,
        "image_url": photo.image_url,
        "album_id": photo.album_id,
        "is_published": photo.is_published,
        "created_at": photo.created_at,
    }


def check_photo_access(photo, current_user):
    if (
        photo.user_id != current_user.id
        and (current_user.role or "").lower() != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to manage this photo."
        )


def validate_album(album_id, current_user, db):
    if album_id is None:
        return

    query = db.query(PhotoAlbum).filter(
        PhotoAlbum.id == album_id
    )

    if (current_user.role or "").lower() != "admin":
        query = query.filter(
            PhotoAlbum.user_id == current_user.id
        )

    if not query.first():
        raise HTTPException(
            status_code=404,
            detail="Photo album not found."
        )


def validate_external_image_url(image_url):
    parsed = urlparse(str(image_url))

    if parsed.scheme != "https" or not parsed.hostname:
        raise HTTPException(
            status_code=400,
            detail="Only valid HTTPS image URLs are allowed."
        )

    if parsed.username or parsed.password:
        raise HTTPException(
            status_code=400,
            detail="URLs containing credentials are not allowed."
        )

    hostname = parsed.hostname.lower()

    if hostname in {"localhost", "localhost.localdomain"}:
        raise HTTPException(
            status_code=400,
            detail="Localhost URLs are not allowed."
        )

    if hostname.endswith((".local", ".internal")):
        raise HTTPException(
            status_code=400,
            detail="Private network URLs are not allowed."
        )

    try:
        address = ipaddress.ip_address(hostname)

        if not address.is_global:
            raise HTTPException(
                status_code=400,
                detail="Private or non-public IP addresses are not allowed."
            )

    except ValueError:
        pass

    return str(image_url)


def get_local_photo_file(image_url):
    if not image_url:
        return None

    parsed_url = urlparse(image_url)
    url_path = parsed_url.path

    if not url_path.startswith("/uploads/photos/"):
        return None

    filename = Path(url_path).name

    if not filename:
        return None

    upload_dir = PHOTO_DIR.resolve()
    candidate = (upload_dir / filename).resolve()

    if candidate.parent != upload_dir:
        return None

    if candidate.is_file():
        return candidate

    return None


def delete_local_photo_file(image_url):
    file_path = get_local_photo_file(image_url)

    if file_path:
        try:
            file_path.unlink()
        except OSError:
            pass


# ========================================
# SAVE UPLOADED PHOTO
# ========================================

def save_photo_upload(file):
    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, JPEG, PNG and WEBP images are allowed."
        )

    PHOTO_DIR.mkdir(parents=True, exist_ok=True)

    filename = f"{uuid4().hex}{extension}"
    file_path = PHOTO_DIR / filename

    total_size = 0

    try:
        with file_path.open("wb") as buffer:

            header = file.file.read(12)

            if not header:
                raise HTTPException(
                    status_code=400,
                    detail="The uploaded image is empty."
                )

            valid_image = False

            if extension in {".jpg", ".jpeg"}:
                valid_image = header.startswith(b"\xff\xd8\xff")

            elif extension == ".png":
                valid_image = header.startswith(
                    b"\x89PNG\r\n\x1a\n"
                )

            elif extension == ".webp":
                valid_image = (
                    header.startswith(b"RIFF")
                    and header[8:12] == b"WEBP"
                )

            if not valid_image:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid image file or extension mismatch."
                )

            total_size += len(header)
            buffer.write(header)

            while True:
                chunk = file.file.read(1024 * 1024)

                if not chunk:
                    break

                total_size += len(chunk)

                if total_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Image exceeds the 10 MB limit."
                    )

                buffer.write(chunk)

        return filename, file_path

    except Exception:
        if file_path.exists():
            file_path.unlink()
        raise

    finally:
        file.file.close()


# ========================================
# SAVE GEMINI GENERATED IMAGE
# ========================================

def save_generated_image(image_bytes, mime_type):
    extension_map = {
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/webp": ".webp",
    }

    extension = extension_map.get(mime_type)

    if not extension:
        raise HTTPException(
            status_code=502,
            detail="Gemini returned an unsupported image format."
        )

    if not image_bytes or len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Generated image is empty or exceeds 10 MB."
        )

    if extension == ".png" and not image_bytes.startswith(
        b"\x89PNG\r\n\x1a\n"
    ):
        raise HTTPException(
            status_code=502,
            detail="Invalid PNG image returned by Gemini."
        )

    if extension == ".jpg" and not image_bytes.startswith(b"\xff\xd8\xff"):
        raise HTTPException(
            status_code=502,
            detail="Invalid JPEG image returned by Gemini."
        )

    if extension == ".webp" and not (
        image_bytes.startswith(b"RIFF")
        and image_bytes[8:12] == b"WEBP"
    ):
        raise HTTPException(
            status_code=502,
            detail="Invalid WEBP image returned by Gemini."
        )

    PHOTO_DIR.mkdir(parents=True, exist_ok=True)

    filename = f"{uuid4().hex}{extension}"
    file_path = PHOTO_DIR / filename

    try:
        file_path.write_bytes(image_bytes)
        return filename, file_path

    except Exception:
        if file_path.exists():
            file_path.unlink()
        raise


# ========================================
# PUBLIC - PUBLISHED PHOTOS
# ========================================

@router.get("/")
def get_photos(
    album_id: int | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Photo).filter(
        Photo.is_published.is_(True)
    )

    if album_id is not None:
        query = query.filter(
            Photo.album_id == album_id
        )

    records = query.order_by(
        Photo.created_at.desc()
    ).all()

    return [
        photo_response(photo)
        for photo in records
    ]


# ========================================
# USER - OWN PHOTOS
# ========================================

@router.get("/mine")
def get_my_photos(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    records = db.query(Photo).filter(
        Photo.user_id == current_user.id
    ).order_by(
        Photo.created_at.desc()
    ).all()

    return [
        photo_response(photo)
        for photo in records
    ]


# ========================================
# ADMIN - ALL USERS' PHOTOS
# ========================================

@router.get("/users/all")
def admin_get_all_photos(
    db: Session = Depends(get_db),
    admin=Depends(get_current_admin)
):
    records = db.query(Photo).order_by(
        Photo.created_at.desc()
    ).all()

    return [
        photo_response(photo)
        for photo in records
    ]


# ========================================
# UPLOAD PHOTO FROM COMPUTER
# ========================================

@router.post("/upload")
def upload_photo(
    file: UploadFile = File(...),
    title: str = Form("Photo"),
    description: str = Form(""),
    album_id: int | None = Form(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    validate_album(album_id, current_user, db)

    filename, file_path = save_photo_upload(file)

    try:
        photo = Photo(
            user_id=current_user.id,
            title=(title or "Photo").strip() or "Photo",
            description=(description or "").strip(),
            image_url=f"/uploads/photos/{filename}",
            album_id=album_id,
        )

        db.add(photo)
        db.commit()
        db.refresh(photo)

        return {
            "message": "Photo uploaded successfully.",
            "photo": photo_response(photo)
        }

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise


# ========================================
# ADD PHOTO FROM WEBSITE URL
# ========================================

@router.post("/from-url")
def add_photo_from_url(
    payload: PhotoURLRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    image_url = validate_external_image_url(payload.image_url)

    photo = Photo(
        user_id=current_user.id,
        title="Photo",
        description="Added using an image URL",
        image_url=image_url,
        album_id=None,
    )

    try:
        db.add(photo)
        db.commit()
        db.refresh(photo)

        return {
            "message": "Photo URL added successfully.",
            "photo": photo_response(photo)
        }

    except Exception:
        db.rollback()
        raise


# ========================================
# GENERATE IMAGE USING CLOUDFLARE WORKERS AI
# ========================================

@router.post("/generate-ai")
def generate_cloudflare_photo(
    payload: GeminiPhotoRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    prompt = payload.prompt.strip()

    if not prompt:
        raise HTTPException(
            status_code=400,
            detail="Please enter an image description."
        )

    if len(prompt) > 1000:
        raise HTTPException(
            status_code=400,
            detail="Prompt cannot exceed 1000 characters."
        )

    account_id = os.getenv("CLOUDFLARE_ACCOUNT_ID")
    api_token = os.getenv("CLOUDFLARE_API_TOKEN")

    if not account_id or not api_token:
        raise HTTPException(
            status_code=503,
            detail="Cloudflare AI credentials are not configured."
        )

    model = "@cf/black-forest-labs/flux-1-schnell"

    api_url = (
        f"https://api.cloudflare.com/client/v4/accounts/"
        f"{account_id}/ai/run/{model}"
    )

    request_body = json.dumps({
        "prompt": prompt,
        "steps": 4
    }).encode("utf-8")

    cloudflare_request = Request(
        api_url,
        data=request_body,
        headers={
            "Authorization": f"Bearer {api_token}",
            "Content-Type": "application/json"
        },
        method="POST"
    )

    try:
        with urlopen(cloudflare_request, timeout=120) as response:
            response_data = json.loads(
                response.read().decode("utf-8")
            )

        if not response_data.get("success", False):
            errors = response_data.get("errors", [])
            error_text = str(errors).upper()

            if "3036" in error_text:
                raise HTTPException(
                    status_code=429,
                    detail="Cloudflare's daily free AI allowance has been used. Try again after the daily reset."
                )

            if "5035" in error_text:
                raise HTTPException(
                    status_code=503,
                    detail="This Cloudflare model requires a paid plan. No paid upgrade has been configured."
                )

            raise HTTPException(
                status_code=502,
                detail="Cloudflare could not generate the image."
            )

        result = response_data.get("result") or {}
        image_base64 = result.get("image")

        if not image_base64:
            raise HTTPException(
                status_code=502,
                detail="Cloudflare did not return an image. Try another prompt."
            )

        try:
            image_bytes = base64.b64decode(
                image_base64,
                validate=True
            )
        except Exception:
            raise HTTPException(
                status_code=502,
                detail="Cloudflare returned invalid image data."
            )

        filename, file_path = save_generated_image(
            image_bytes,
            "image/jpeg"
        )

    except HTTPException:
        raise

    except HTTPError as exc:
        error_body = exc.read().decode(
            "utf-8",
            errors="replace"
        )

        print("Cloudflare HTTP error:", exc.code, error_body)

        if exc.code == 429:
            raise HTTPException(
                status_code=429,
                detail="Cloudflare AI quota or capacity limit reached. Please try again later."
            )

        if exc.code == 403:
            raise HTTPException(
                status_code=403,
                detail="Cloudflare rejected the request. Check your API token permissions and model access."
            )

        raise HTTPException(
            status_code=502,
            detail="Cloudflare image generation failed. Check backend logs."
        )

    except URLError as exc:
        print("Cloudflare connection error:", str(exc))

        raise HTTPException(
            status_code=502,
            detail="Could not connect to Cloudflare AI. Please try again."
        )

    except Exception as exc:
        print("Cloudflare generation error:", str(exc))

        raise HTTPException(
            status_code=502,
            detail="Cloudflare image generation failed. Check backend logs."
        )

    # Save generated image details in the database.
    try:
        photo = Photo(
            user_id=current_user.id,
            title="AI Generated Photo",
            description=prompt,
            image_url=f"/uploads/photos/{filename}",
            album_id=None,
        )

        db.add(photo)
        db.commit()
        db.refresh(photo)

        return {
            "message": "Cloudflare AI image generated successfully.",
            "photo": photo_response(photo)
        }

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise

          

   
# ========================================
# UPDATE PHOTO DETAILS
# ========================================

@router.put("/{photo_id}")
def update_photo(
    photo_id: int,
    title: str | None = Form(None),
    description: str | None = Form(None),
    album_id: int | None = Form(None),
    is_published: bool | None = Form(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    photo = db.query(Photo).filter(
        Photo.id == photo_id
    ).first()

    if not photo:
        raise HTTPException(
            status_code=404,
            detail="Photo not found."
        )

    check_photo_access(photo, current_user)

    is_admin = (current_user.role or "").lower() == "admin"

    if is_published is not None and not is_admin:
        raise HTTPException(
            status_code=403,
            detail="Only admins can change publishing status."
        )

    if title is not None:
        photo.title = title.strip() or "Photo"

    if description is not None:
        photo.description = description.strip()

    if album_id is not None:
        validate_album(album_id, current_user, db)
        photo.album_id = album_id

    if is_published is not None:
        photo.is_published = is_published

    db.commit()
    db.refresh(photo)

    return {
        "message": "Photo updated successfully.",
        "photo": photo_response(photo)
    }


# ========================================
# REPLACE PHOTO IMAGE
# ========================================

@router.put("/{photo_id}/image")
def replace_photo_image(
    photo_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    photo = db.query(Photo).filter(
        Photo.id == photo_id
    ).first()

    if not photo:
        raise HTTPException(
            status_code=404,
            detail="Photo not found."
        )

    check_photo_access(photo, current_user)

    filename, file_path = save_photo_upload(file)

    old_image_url = photo.image_url

    try:
        photo.image_url = f"/uploads/photos/{filename}"

        db.commit()
        db.refresh(photo)

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise

    delete_local_photo_file(old_image_url)

    return {
        "message": "Photo image replaced successfully.",
        "photo": photo_response(photo)
    }


# ========================================
# ADMIN - PUBLISH / UNPUBLISH
# ========================================

@router.patch("/{photo_id}/publish")
def update_photo_publishing(
    photo_id: int,
    is_published: bool = Form(...),
    db: Session = Depends(get_db),
    admin=Depends(get_current_admin)
):
    photo = db.query(Photo).filter(
        Photo.id == photo_id
    ).first()

    if not photo:
        raise HTTPException(
            status_code=404,
            detail="Photo not found."
        )

    photo.is_published = is_published

    db.commit()
    db.refresh(photo)

    return {
        "message": (
            "Photo published successfully."
            if is_published
            else "Photo unpublished successfully."
        ),
        "photo": photo_response(photo)
    }


# ========================================
# DELETE PHOTO
# ========================================

@router.delete("/{photo_id}")
def delete_photo(
    photo_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    photo = db.query(Photo).filter(
        Photo.id == photo_id
    ).first()

    if not photo:
        raise HTTPException(
            status_code=404,
            detail="Photo not found."
        )

    check_photo_access(photo, current_user)

    old_image_url = photo.image_url

    try:
        db.delete(photo)
        db.commit()

    except Exception:
        db.rollback()
        raise

    delete_local_photo_file(old_image_url)

    return {
        "message": "Photo deleted successfully.",
        "photo_id": photo_id
    }
