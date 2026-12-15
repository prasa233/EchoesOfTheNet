
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.models import Movie, WebSeries, Language, Category
from app.database import get_db
from app.models import Movie, WebSeries

router = APIRouter(
    prefix="/api",
    tags=["OTT Content"]
)


# GET ALL PUBLISHED MOVIES
@router.get("/movies/")
def get_movies(db: Session = Depends(get_db)):
    movies = (
        db.query(Movie)
        .filter(Movie.is_published == True)
        .order_by(Movie.id.desc())
        .all()
    )

    return [
        {
            "id": movie.id,
            "title": movie.title,
            "description": movie.description,
            "poster_url": movie.poster_url,
            "video_url": movie.video_url,
            "release_year": movie.release_year,
            "language_id": movie.language_id,
            "category_id": movie.category_id
        }
        for movie in movies
    ]





# GET ALL PUBLISHED WEB SERIES
@router.get("/web-series/")
def get_web_series(db: Session = Depends(get_db)):
    series = (
        db.query(WebSeries)
        .filter(WebSeries.is_published == True)
        .order_by(WebSeries.id.desc())
        .all()
    )

    return [
        {
            "id": item.id,
            "title": item.title,
            "description": item.description,
            "poster_url": item.poster_url,
            "language_id": item.language_id,
            "category_id": item.category_id
        }
        for item in series
    ]


# SEARCH ROUTE FIRST
@router.get("/movies/search")
def search_movies(
    title: str = "",
    year: int = None,
    db: Session = Depends(get_db)
):
    query = db.query(Movie).filter(
        Movie.is_published == True
    )

    if title.strip():
        query = query.filter(
            Movie.title.ilike(f"%{title.strip()}%")
        )

    if year is not None:
        query = query.filter(
            Movie.release_year == year
        )

    movies = query.order_by(Movie.id.desc()).all()

    return [
        {
            "id": movie.id,
            "title": movie.title,
            "description": movie.description,
            "poster_url": movie.poster_url,
            "release_year": movie.release_year,
            "language_id": movie.language_id,
            "category_id": movie.category_id
        }
        for movie in movies
    ]


# MOVIE DETAILS ROUTE AFTER SEARCH
@router.get("/movies/{movie_id}")
def get_movie(movie_id: int, db: Session = Depends(get_db)):
    # Keep your existing movie details code here
    ...

# GET FILTER OPTIONS
@router.get("/movie-filters/")
def get_movie_filters(db: Session = Depends(get_db)):
    languages = db.query(Language).order_by(Language.name).all()
    categories = db.query(Category).order_by(Category.name).all()

    return {
        "languages": [
            {"id": item.id, "name": item.name, "code": item.code}
            for item in languages
        ],
        "categories": [
            {"id": item.id, "name": item.name}
            for item in categories
        ]
    }


# FILTER MOVIES BY GENRE AND LANGUAGE
@router.get("/movies/filter/")
def filter_movies(
    category_id: int = None,
    language_id: int = None,
    db: Session = Depends(get_db)
):
    query = db.query(Movie).filter(
        Movie.is_published == True
    )

    if category_id is not None:
        query = query.filter(
            Movie.category_id == category_id
        )

    if language_id is not None:
        query = query.filter(
            Movie.language_id == language_id
        )

    movies = query.order_by(Movie.id.desc()).all()

    return [
        {
            "id": movie.id,
            "title": movie.title,
            "description": movie.description,
            "poster_url": movie.poster_url,
            "release_year": movie.release_year,
            "language_id": movie.language_id,
            "category_id": movie.category_id
        }
        for movie in movies
    ]
