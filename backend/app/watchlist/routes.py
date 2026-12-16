
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Watchlist, Movie
from app.auth.routes import get_current_user
from app.models import User

router = APIRouter(
    prefix="/api/watchlist",
    tags=["My Watchlist"]
)


# 1. ADD MOVIE TO MY LIST
@router.post("/{movie_id}")
def add_to_watchlist(
    movie_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    movie = db.query(Movie).filter(
        Movie.id == movie_id,
        Movie.is_published == True
    ).first()

    if not movie:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

    existing = db.query(Watchlist).filter(
        Watchlist.user_id == user.id,
        Watchlist.movie_id == movie_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Movie already exists in My List"
        )

    item = Watchlist(
        user_id=user.id,
        movie_id=movie_id
    )

    db.add(item)

    try:
        db.commit()
        db.refresh(item)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Movie already exists in My List"
        )

    return {
        "message": "Movie added to My List successfully",
        "movie_id": movie_id
    }


# 2. VIEW MY WATCHLIST
@router.get("/")
def get_my_watchlist(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    items = (
        db.query(Watchlist, Movie)
        .join(Movie, Watchlist.movie_id == Movie.id)
        .filter(Watchlist.user_id == user.id)
        .order_by(Watchlist.created_at.desc())
        .all()
    )

    return [
        {
            "watchlist_id": item.id,
            "movie_id": movie.id,
            "title": movie.title,
            "description": movie.description,
            "poster_url": movie.poster_url,
            "release_year": movie.release_year,
            "created_at": item.created_at
        }
        for item, movie in items
    ]


# 3. REMOVE MOVIE FROM MY WATCHLIST
@router.delete("/{movie_id}")
def remove_from_watchlist(
    movie_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    item = db.query(Watchlist).filter(
        Watchlist.user_id == user.id,
        Watchlist.movie_id == movie_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Movie not found in My List"
        )

    db.delete(item)
    db.commit()

    return {
        "message": "Movie removed from My List successfully",
        "movie_id": movie_id
    }
