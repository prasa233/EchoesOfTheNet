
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

    # Pollinations Classic is keyless, but limits anonymous generation
    # to one image every 45 seconds per source IP.
    encoded_prompt = quote(prompt, safe="")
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



# ========================================
# FREE IMAGE LIBRARY - PUBLIC DOMAIN / CC0
# ========================================

def _commons_metadata_value(metadata, key):
    value = metadata.get(key, {})
    if isinstance(value, dict):
        value = value.get("value", "")
    return unescape(re.sub(r"<[^>]+>", "", str(value or ""))).strip()


def _commons_reusable_license(metadata):
    license_name = _commons_metadata_value(metadata, "LicenseShortName").lower()
    return (
        license_name == "cc0"
        or "public domain" in license_name
        or license_name.startswith("pd-")
    )


def _download_commons_image(image_url):
    parsed = urlparse(image_url)
    if parsed.scheme != "https" or parsed.hostname != "upload.wikimedia.org":
        raise ValueError("Image host is not an approved Wikimedia Commons host.")

    request = Request(
        image_url,
        headers={"User-Agent": "EchoesOfTheNet/1.0 (free image library)", "Accept": "image/jpeg,image/png,image/webp"},
        method="GET",
    )
    with urlopen(request, timeout=25) as response:
        final_url = urlparse(response.geturl())
        if final_url.scheme != "https" or final_url.hostname != "upload.wikimedia.org":
            raise ValueError("Unexpected image redirect.")
        content_type = response.headers.get("Content-Type", "").split(";")[0].lower()
        if content_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise ValueError("Unsupported image type.")
        image_bytes = response.read(MAX_FILE_SIZE + 1)

    if not image_bytes or len(image_bytes) > MAX_FILE_SIZE:
        raise ValueError("Image is empty or larger than 10 MB.")

    signatures = {
        "image/jpeg": (b"\xff\xd8\xff", ".jpg"),
        "image/png": (b"\x89PNG\r\n\x1a\n", ".png"),
        "image/webp": (b"RIFF", ".webp"),
    }
    signature, extension = signatures[content_type]
    if not image_bytes.startswith(signature):
        raise ValueError("Image file signature does not match its content type.")
    if content_type == "image/webp" and image_bytes[8:12] != b"WEBP":
        raise ValueError("Invalid WEBP image.")
    return image_bytes, content_type, extension


@router.post("/library/import")
def import_free_library_images(
    query: str,
    limit: int = 4,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    query = (query or "").strip()
    if len(query) < 2:
        raise HTTPException(status_code=400, detail="Enter at least 2 characters to search.")
    if len(query) > 100:
        raise HTTPException(status_code=400, detail="Search text cannot exceed 100 characters.")

    limit = max(1, min(int(limit), 8))
    headers = {"User-Agent": "EchoesOfTheNet/1.0 (free image library)"}

    # Use the standard list=search API first, then fetch image metadata by title.
    search_params = urlencode({
        "action": "query",
        "list": "search",
        "srsearch": query,
        "srnamespace": 6,
        "srwhat": "text",
        "srlimit": 50,
        "format": "json",
        "formatversion": 2,
    })
    try:
        search_request = Request(
            f"https://commons.wikimedia.org/w/api.php?{search_params}",
            headers=headers,
            method="GET",
        )
        with urlopen(search_request, timeout=20) as response:
            search_payload = json.loads(response.read(2 * 1024 * 1024).decode("utf-8"))

        search_results = (search_payload.get("query") or {}).get("search") or []
        titles = [item.get("title") for item in search_results if item.get("title")]

        if not titles:
            return {
                "message": "Wikimedia Commons found no matching image files. Try a shorter or broader search term.",
                "imported_count": 0,
                "candidate_count": 0,
                "license_rejected_count": 0,
                "skipped_count": 0,
                "import_errors": [],
                "photos": [],
            }

        image_params = urlencode({
            "action": "query",
            "titles": "|".join(titles),
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 1200,
            "format": "json",
            "formatversion": 2,
        })
        image_request = Request(
            f"https://commons.wikimedia.org/w/api.php?{image_params}",
            headers=headers,
            method="GET",
        )
        with urlopen(image_request, timeout=20) as response:
            image_payload = json.loads(response.read(4 * 1024 * 1024).decode("utf-8"))
    except Exception as exc:
        print("Wikimedia Commons search error:", str(exc))
        raise HTTPException(status_code=503, detail="Free image library is temporarily unavailable.")

    pages = (image_payload.get("query") or {}).get("pages") or []
    if isinstance(pages, dict):
        pages = list(pages.values())

    imported = []
    skipped = 0
    license_rejected = 0
    import_errors = []

    for page in pages:
        if len(imported) >= limit:
            break
        info = (page.get("imageinfo") or [{}])[0]
        metadata = info.get("extmetadata") or {}
        if not _commons_reusable_license(metadata):
            license_rejected += 1
            skipped += 1
            continue

        file_title = str(page.get("title") or "Commons image")
        marker = f"Commons file: {file_title}"
        if db.query(Photo).filter(Photo.description.contains(marker)).first():
            skipped += 1
            continue

        image_url = info.get("thumburl") or info.get("url")
        if not image_url:
            skipped += 1
            continue

        uploaded = None
        try:
            image_bytes, content_type, extension = _download_commons_image(image_url)
            uploaded = upload_bytes_to_supabase(
                image_bytes=image_bytes,
                category="photos",
                extension=extension,
                content_type=content_type,
            )
            creator = _commons_metadata_value(metadata, "Artist") or "Unknown"
            license_name = _commons_metadata_value(metadata, "LicenseShortName") or "Public domain"
            source_page = info.get("descriptionurl") or ""
            description = (
                f"Automatically imported from Wikimedia Commons. {marker}. "
                f"Creator: {creator}. Reuse status: {license_name}. Source: {source_page}"
            )
            title = _commons_metadata_value(metadata, "ObjectName") or file_title.split(":", 1)[-1]
            photo = Photo(
                user_id=current_user.id,
                title=title[:255],
                description=description[:4000],
                image_url=uploaded["url"],
                album_id=None,
                is_published=True,
            )
            db.add(photo)
            db.commit()
            db.refresh(photo)
            imported.append(photo_response(photo))
        except Exception as exc:
            db.rollback()
            error_message = str(exc)
            print("Wikimedia image import skipped:", file_title, error_message)
            import_errors.append(f"{file_title}: {error_message[:180]}")
            skipped += 1

    if not imported and license_rejected == len(pages) and pages:
        message = "Matching files were found, but none were marked CC0 or public domain. Try another search term."
    elif not imported and import_errors:
        message = "Matching reusable files were found, but importing them failed. Check import_errors for details."
    else:
        message = f"Imported and published {len(imported)} free image(s)."

    return {
        "message": message,
        "imported_count": len(imported),
        "candidate_count": len(pages),
        "license_rejected_count": license_rejected,
        "skipped_count": skipped,
        "import_errors": import_errors[:5],
        "photos": imported,
    }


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
