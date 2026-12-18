from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import PhotoAlbum, Photo
from app.auth.routes import get_current_user

router = APIRouter(
    prefix="/api/photo-albums",
    tags=["Photo Albums"]
)


@router.post("/")
def create_album(
    name= str,
    description=str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    album = PhotoAlbum(
        user_id=current_user.id,
        name=name.strip(),
description=description.strip()
    )

    db.add(album)
    db.commit()
    db.refresh(album)

    return {
        "message": "Photo album created successfully",
        "album_id": album.id,
        "name": album.name,
        "description": album.description
    }


@router.get("/")
def get_albums(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    albums = db.query(PhotoAlbum).filter(
        PhotoAlbum.user_id == current_user.id
    ).order_by(PhotoAlbum.created_at.desc()).all()

    return [
        {
            "id": album.id,
            "name": album.name,
            "description": album.description
        }
        for album in albums
    ]


@router.get("/{album_id}/photos")
def get_album_photos(
    album_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    album = db.query(PhotoAlbum).filter(
        PhotoAlbum.id == album_id,
        PhotoAlbum.user_id == current_user.id
    ).first()

    if not album:
        raise HTTPException(
            status_code=404,
            detail="Photo album not found"
        )

    photos = db.query(Photo).filter(
        Photo.album_id == album_id,
        Photo.user_id == current_user.id
    ).order_by(Photo.created_at.desc()).all()

    return [
        {
            "id": photo.id,
            "title": photo.title,
            "image_url": photo.image_url
        }
        for photo in photos
    ]