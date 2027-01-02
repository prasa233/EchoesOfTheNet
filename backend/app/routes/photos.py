
import os
import ipaddress
import json
import re
from pathlib import Path
from urllib.parse import urlparse, quote, urlencode
from uuid import uuid4
from html import unescape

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
from app.storage.supabase_storage import (
    upload_bytes_to_supabase,
    delete_from_supabase,
)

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
    style: str = "photorealistic"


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

    total_size = 0
    chunks = []

    try:
        header = file.file.read(12)

        if not header:
            raise HTTPException(
                status_code=400,
                detail="The uploaded image is empty."
            )

        if extension in {".jpg", ".jpeg"}:
            valid = header.startswith(b"\xff\xd8\xff")
            content_type = "image/jpeg"

        elif extension == ".png":
            valid = header.startswith(b"\x89PNG\r\n\x1a\n")
            content_type = "image/png"

        else:
            valid = (
                header.startswith(b"RIFF")
                and header[8:12] == b"WEBP"
            )
            content_type = "image/webp"

        if not valid:
            raise HTTPException(
                status_code=400,
                detail="Invalid image file or extension mismatch."
            )

        chunks.append(header)
        total_size += len(header)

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

            chunks.append(chunk)

        image_bytes = b"".join(chunks)

        result = upload_bytes_to_supabase(
            image_bytes=image_bytes,
            category="photos",
            extension=extension,
            content_type=content_type
        )

        return result["url"], result["path"]

    finally:
        file.file.close()

    
                
           
            

                


# ========================================
# SAVE GEMINI GENERATED IMAGE
# ========================================


def save_generated_image(image_bytes, mime_type):
    extension_map = {
        "image/png": (".png", "image/png"),
        "image/jpeg": (".jpg", "image/jpeg"),
        "image/webp": (".webp", "image/webp"),
    }

    image_format = extension_map.get(mime_type)

    if not image_format:
        raise HTTPException(
            status_code=502,
            detail="Gemini returned an unsupported image format."
        )

    extension, content_type = image_format

    if not image_bytes or len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Generated image is empty or exceeds 10 MB."
        )

    if extension == ".png":
        valid = image_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    elif extension == ".jpg":
        valid = image_bytes.startswith(b"\xff\xd8\xff")
    else:
        valid = (
            image_bytes.startswith(b"RIFF")
            and image_bytes[8:12] == b"WEBP"
        )

    if not valid:
        raise HTTPException(
            status_code=502,
            detail="Invalid image data returned by Cloudflare."
        )

    result = upload_bytes_to_supabase(
        image_bytes=image_bytes,
        category="photos",
        extension=extension,
        content_type=content_type
    )

    return result["url"], result["path"]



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

    image_url, storage_path = save_photo_upload(file)

    try:
        photo = Photo(
            user_id=current_user.id,
            title=(title or "Photo").strip() or "Photo",
            description=(description or "").strip(),
            image_url=image_url,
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
        delete_from_supabase(storage_path)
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
# GENERATE IMAGE USING POLLINATIONS CLASSIC (NO API KEY)
# ========================================

@router.post("/generate-ai")
def generate_pollinations_photo(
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

    # Free, keyless generation with server-validated photo styles.
    style_prompts = {
        "photorealistic": "photorealistic professional photography, realistic natural textures, accurate anatomy, crisp focus, balanced exposure, natural color grading",
        "cinematic": "cinematic movie still, dramatic composition, atmospheric depth, professional film lighting, rich natural color grading, high detail",
        "anime": "high-quality anime illustration, expressive clean linework, detailed background, coherent character design, vibrant color",
        "3d": "premium 3D render, physically based materials, realistic global illumination, refined textures, clean geometry, professional studio quality",
        "watercolor": "traditional watercolor painting, delicate pigment washes, visible paper texture, beautiful color blending, refined artistic composition",
        "fantasy": "high-detail fantasy concept art, imaginative environment, atmospheric lighting, intricate worldbuilding details, polished digital painting",
        "portrait": "professional portrait photography, flattering softbox lighting, natural skin texture, sharp eyes, realistic facial proportions, 85mm lens look",
        "nature": "professional nature and wildlife photography, realistic environment, natural lighting, fine environmental detail, telephoto photography quality",
    }

    style = (payload.style or "photorealistic").strip().lower()
    if style not in style_prompts:
        raise HTTPException(status_code=400, detail="Please choose one of the available photo styles.")

    enhanced_prompt = (
        f"{prompt}. Style: {style_prompts[style]}. "
        "Create one coherent image with a clear main subject, intentional composition, fine details, and clean edges. "
        "Avoid blurry output, distorted anatomy, extra fingers or limbs, duplicated subjects, random letters, captions, logos, and watermarks."
    )
    encoded_prompt = quote(enhanced_prompt, safe="")
    api_url = (
        f"https://image.pollinations.ai/prompt/{encoded_prompt}"
        "?width=768&height=768"
    )

    image_request = Request(
        api_url,
        headers={
            "Accept": "image/jpeg,image/png,image/webp",
            "User-Agent": "EchoesOfTheNet/1.0"
        },
        method="GET"
    )

    try:
        with urlopen(image_request, timeout=120) as response:
            content_type = response.headers.get(
                "Content-Type", ""
            ).split(";")[0].strip().lower()

            if content_type not in {
                "image/jpeg", "image/png", "image/webp"
            }:
                raise HTTPException(
                    status_code=502,
                    detail="Pollinations did not return a valid image. Please try again."
                )

            image_bytes = response.read(MAX_FILE_SIZE + 1)

        if len(image_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Generated image exceeds the 10 MB limit."
            )

        image_url, storage_path = save_generated_image(
            image_bytes,
            content_type
        )

    except HTTPException:
        raise

    except HTTPError as exc:
        error_body = exc.read(2048).decode(
            "utf-8",
            errors="replace"
        )
        print("Pollinations HTTP error:", exc.code, error_body)

        if exc.code in (402, 429):
            retry_after = exc.headers.get("Retry-After", "45")
            raise HTTPException(
                status_code=429,
                detail=f"Free image limit reached. Please wait {retry_after} seconds before generating another image."
            )

        if exc.code in (502, 503, 504):
            raise HTTPException(
                status_code=503,
                detail="Pollinations image generation is temporarily unavailable. Please try again later."
            )

        raise HTTPException(
            status_code=502,
            detail="Pollinations image generation failed. Please try again."
        )

    except URLError as exc:
        print("Pollinations connection error:", str(exc))
        raise HTTPException(
            status_code=503,
            detail="Could not connect to Pollinations AI. Please try again later."
        )

    except Exception as exc:
        print("Pollinations generation error:", str(exc))
        raise HTTPException(
            status_code=502,
            detail="Image generation failed. Check backend logs."
        )

    try:
        photo = Photo(
            user_id=current_user.id,
            title="AI Generated Photo",
            description=prompt,
            image_url=image_url,
            album_id=None,
        )

        db.add(photo)
        db.commit()
        db.refresh(photo)

        return {
            "message": "AI image generated successfully using Pollinations.",
            "photo": photo_response(photo)
        }

    except Exception:
        db.rollback()
        delete_from_supabase(storage_path)
        raise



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

    new_image_url, new_storage_path = save_photo_upload(file)
    old_image_url = photo.image_url

    try:
        photo.image_url = new_image_url

        db.commit()
        db.refresh(photo)

    except Exception:
        db.rollback()
        delete_from_supabase(new_storage_path)
        raise

    delete_from_supabase(old_image_url)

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
        if old_image_url and old_image_url.startswith("/uploads/photos/"):
            delete_local_photo_file(old_image_url)
    else:
        delete_from_supabase(old_image_url)
    
    return {
        "message": "Photo deleted successfully.",
        "photo_id": photo_id
    }
