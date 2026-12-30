from typing import Optional
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db

from app.schemas import (
    MovieCreate,
    MovieReviewCreate,
    MovieRatingCreate,
    WatchProgressCreate,
    EpisodeProgressCreate,
    WebSeriesCreate,
    WebSeriesUpdate,
    EpisodeCreate,
    EpisodeUpdate
)

from app.models import (
    Movie,
    WebSeries,
    Episode,
    Language,
    Category,
    MovieRating,
    MovieReview,
    User,
    WatchHistory,
    Watchlist,
    MovieExternalMetadata,
    Subtitle
)

from app.auth.routes import get_current_user, get_current_admin
from app.storage.video_storage import (
    save_video_upload,
    delete_local_video,
)
from app.services.omdb import search_movie
from app.storage.upload_paths import get_upload_dir
from app.storage.supabase_storage import (
    upload_bytes_to_supabase,
    delete_from_supabase,
)
from app.storage.video_storage import (
    ALLOWED_VIDEO_TYPES,
    validate_video_signature,
)


MAX_MOVIE_VIDEO_SIZE = 20 * 1024 * 1024 * 1024  # 20 GB
MAX_EPISODE_VIDEO_SIZE = 50 * 1024 * 1024  # Supabase Free: 50 MB
router = APIRouter(
    prefix="/api",
    tags=["OTT Content"]
)


# ==========================================
# HELPER: MOVIE RESPONSE
# ==========================================

def movie_response(movie):
    return {
        "id": movie.id,
        "title": movie.title,
        "description": movie.description,
        "poster_url": movie.poster_url,
        "video_url": movie.video_url,
        "release_year": movie.release_year,
        "language_id": movie.language_id,
        "category_id": movie.category_id
    }

# ==========================================
# PHASE 14 - ADMIN CREATE FULL-LENGTH MOVIE
# ==========================================

@router.post("/movies/")
def create_movie(
    data: MovieCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    language = db.query(Language).filter(
        Language.id == data.language_id
    ).first()

    if not language:
        raise HTTPException(
            status_code=400,
            detail="Invalid language ID"
        )

    category = db.query(Category).filter(
        Category.id == data.category_id
    ).first()

    if not category:
        raise HTTPException(
            status_code=400,
            detail="Invalid category ID"
        )

    movie = Movie(
        title=data.title.strip(),
        description=data.description,
        poster_url=data.poster_url,
        video_url=data.video_url,
        release_year=data.release_year,
        language_id=data.language_id,
        category_id=data.category_id,
        is_published=data.is_published
    )

    try:
        db.add(movie)
        db.commit()
        db.refresh(movie)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to create movie"
        )

    response = movie_response(movie)
    response["is_published"] = movie.is_published

    return {
        "message": "Movie created successfully",
        "movie": response
    }


@router.post("/movies/{movie_id}/upload")
async def upload_movie_video(
    movie_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    saved_upload = None

    try:
        movie = db.query(Movie).filter(
            Movie.id == movie_id
        ).first()

        if not movie:
            raise HTTPException(
                status_code=404,
                detail="Movie not found"
            )

        saved_upload = await save_video_upload(
            upload=file,
            category="movies",
            max_size_bytes=MAX_MOVIE_VIDEO_SIZE
        )

        old_video_url = movie.video_url
        movie.video_url = saved_upload["video_url"]

        db.commit()
        db.refresh(movie)

        if old_video_url and old_video_url != movie.video_url:
            delete_local_video("movies", old_video_url)

        return {
            "message": "Movie video uploaded successfully",
            "movie_id": movie.id,
            "title": movie.title,
            "video_url": movie.video_url,
            "file_size": saved_upload["file_size"]
        }


    except Exception:
        db.rollback()

        if saved_upload:
            try:
                upload_dir = get_upload_dir("movies").resolve()
                file_path = (
                    upload_dir / saved_upload["filename"]
                ).resolve()

                if file_path.parent == upload_dir and file_path.is_file():
                    file_path.unlink()

            except (OSError, ValueError):
                pass

        raise

    finally:
        await file.close()



@router.post("/episodes/{episode_id}/upload")
async def upload_episode_video(
    episode_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    saved_upload = None

    try:
        episode = db.query(Episode).filter(
            Episode.id == episode_id
        ).first()

        if not episode:
            raise HTTPException(
                status_code=404,
                detail="Episode not found"
            )

        extension = Path(file.filename or "").suffix.lower()

        if extension not in ALLOWED_VIDEO_TYPES:
            raise HTTPException(
                status_code=400,
                detail="Only MP4, WebM and MOV videos are allowed"
            )

        expected_content_type = ALLOWED_VIDEO_TYPES[extension]
        actual_content_type = (file.content_type or "").lower().strip()

        if actual_content_type != expected_content_type:
            raise HTTPException(
                status_code=400,
                detail="Video file type does not match its extension"
            )

        video_bytes = await file.read(
            MAX_EPISODE_VIDEO_SIZE + 1
        )

        if not video_bytes:
            raise HTTPException(
                status_code=400,
                detail="Uploaded video file is empty"
            )

        if len(video_bytes) > MAX_EPISODE_VIDEO_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Episode video exceeds the Supabase 50 MB limit"
            )

        if not validate_video_signature(
            extension,
            video_bytes[:32]
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid video file content or signature"
            )

        saved_upload = upload_bytes_to_supabase(
            image_bytes=video_bytes,
            category="episodes",
            extension=extension,
            content_type=expected_content_type
        )

        old_episode_video_url = episode.video_url

        episode.video_url = saved_upload["url"]

        db.commit()
        db.refresh(episode)

        # Remove old storage object after successful database update.
        if (
            old_episode_video_url
            and old_episode_video_url != episode.video_url
        ):
            if old_episode_video_url.startswith("/uploads/episodes/"):
                delete_local_video(
                    "episodes",
                    old_episode_video_url
                )
            else:
                delete_from_supabase(old_episode_video_url)

        return {
            "message": "Episode video uploaded successfully",
            "episode_id": episode.id,
            "title": episode.title,
            "video_url": episode.video_url,
            "file_size": len(video_bytes)
        }

    except Exception:
        db.rollback()

        if saved_upload:
            delete_from_supabase(saved_upload["path"])

        raise

    finally:
        await file.close()













# ==========================================
# 1. GET ALL PUBLISHED MOVIES
# ==========================================

@router.get("/movies/")
def get_movies(db: Session = Depends(get_db)):
    movies = (
        db.query(Movie)
        .filter(Movie.is_published.is_(True))
        .order_by(Movie.id.desc())
        .all()
    )
    return [movie_response(movie) for movie in movies]

# ==========================================
# 2. GET ALL PUBLISHED WEB SERIES
# ==========================================

@router.get("/web-series/")
def get_web_series(db: Session = Depends(get_db)):

    series = (
        db.query(WebSeries)
        .filter(WebSeries.is_published.is_(True))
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


# ==========================================
# 3. SEARCH MOVIES
# ==========================================

@router.get("/movies/search")
def search_movies(
    title: str = "",
    year: Optional[int] = None,
    db: Session = Depends(get_db)
):

    query = db.query(Movie).filter(
        Movie.is_published.is_(True)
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

    return [movie_response(movie) for movie in movies]


# ==========================================
# 4. GET MOVIE FILTER OPTIONS
# ==========================================

@router.get("/movie-filters/")
def get_movie_filters(db: Session = Depends(get_db)):

    languages = db.query(Language).order_by(Language.name).all()
    categories = db.query(Category).order_by(Category.name).all()

    return {
        "languages": [
            {
                "id": item.id,
                "name": item.name,
                "code": item.code
            }
            for item in languages
        ],
        "categories": [
            {
                "id": item.id,
                "name": item.name
            }
            for item in categories
        ]
    }


# ==========================================
# 5. FILTER MOVIES
# ==========================================

@router.get("/movies/filter/")
def filter_movies(
    category_id: Optional[int] = None,
    language_id: Optional[int] = None,
    db: Session = Depends(get_db)
):

    query = db.query(Movie).filter(
        Movie.is_published.is_(True)
    )

    if category_id is not None:
        query = query.filter(Movie.category_id == category_id)

    if language_id is not None:
        query = query.filter(Movie.language_id == language_id)

    movies = query.order_by(Movie.id.desc()).all()

    return [movie_response(movie) for movie in movies]


# ==========================================
# PHASE 5 - TRENDING MOVIES
# ==========================================

@router.get("/movies/trending")
def get_trending_movies(
    limit: int = 20,
    db: Session = Depends(get_db)
):
    limit = max(1, min(limit, 50))

    # Count watch-history records for each movie
    views_subquery = (
        db.query(
            WatchHistory.movie_id.label("movie_id"),
            func.count(WatchHistory.id).label("total_views")
        )
        .filter(WatchHistory.movie_id.isnot(None))
        .group_by(WatchHistory.movie_id)
        .subquery()
    )

    # Calculate average rating and total ratings
    ratings_subquery = (
        db.query(
            MovieRating.movie_id.label("movie_id"),
            func.avg(MovieRating.rating).label("average_rating"),
            func.count(MovieRating.id).label("total_ratings")
        )
        .group_by(MovieRating.movie_id)
        .subquery()
    )

    rows = (
        db.query(
            Movie,
            func.coalesce(
                views_subquery.c.total_views, 0
            ).label("total_views"),
            func.coalesce(
                ratings_subquery.c.average_rating, 0
            ).label("average_rating"),
            func.coalesce(
                ratings_subquery.c.total_ratings, 0
            ).label("total_ratings")
        )
        .outerjoin(
            views_subquery,
            Movie.id == views_subquery.c.movie_id
        )
        .outerjoin(
            ratings_subquery,
            Movie.id == ratings_subquery.c.movie_id
        )
        .filter(Movie.is_published.is_(True))
        .order_by(
            func.coalesce(
                views_subquery.c.total_views, 0
            ).desc(),
            func.coalesce(
                ratings_subquery.c.average_rating, 0
            ).desc(),
            Movie.id.desc()
        )
        .limit(limit)
        .all()
    )

    result = []

    for movie, total_views, average_rating, total_ratings in rows:
        item = movie_response(movie)
        item["total_views"] = int(total_views)
        item["average_rating"] = round(float(average_rating), 1)
        item["total_ratings"] = int(total_ratings)
        result.append(item)

    return {
        "total": len(result),
        "movies": result
    }


# ==========================================
# PHASE 5 - POPULAR TELUGU MOVIES
# ==========================================

@router.get("/movies/popular-telugu")
def get_popular_telugu_movies(
    limit: int = 20,
    db: Session = Depends(get_db)
):
    limit = max(1, min(limit, 50))

    # Count movie watch-history records
    views_subquery = (
        db.query(
            WatchHistory.movie_id.label("movie_id"),
            func.count(WatchHistory.id).label("total_views")
        )
        .filter(WatchHistory.movie_id.isnot(None))
        .group_by(WatchHistory.movie_id)
        .subquery()
    )

    # Calculate movie ratings
    ratings_subquery = (
        db.query(
            MovieRating.movie_id.label("movie_id"),
            func.avg(MovieRating.rating).label("average_rating"),
            func.count(MovieRating.id).label("total_ratings")
        )
        .group_by(MovieRating.movie_id)
        .subquery()
    )

    rows = (
        db.query(
            Movie,
            func.coalesce(
                views_subquery.c.total_views, 0
            ).label("total_views"),
            func.coalesce(
                ratings_subquery.c.average_rating, 0
            ).label("average_rating"),
            func.coalesce(
                ratings_subquery.c.total_ratings, 0
            ).label("total_ratings")
        )
        .join(
            Language,
            Movie.language_id == Language.id
        )
        .outerjoin(
            views_subquery,
            Movie.id == views_subquery.c.movie_id
        )
        .outerjoin(
            ratings_subquery,
            Movie.id == ratings_subquery.c.movie_id
        )
        .filter(
            Movie.is_published.is_(True),
            (
                func.lower(Language.name).like("%telugu%")
                | func.lower(Language.code).in_(["te", "tel"])
            )
        )
        .order_by(
            func.coalesce(
                views_subquery.c.total_views, 0
            ).desc(),
            func.coalesce(
                ratings_subquery.c.average_rating, 0
            ).desc(),
            Movie.id.desc()
        )
        .limit(limit)
        .all()
    )

    result = []

    for movie, total_views, average_rating, total_ratings in rows:
        item = movie_response(movie)
        item["total_views"] = int(total_views)
        item["average_rating"] = round(float(average_rating), 1)
        item["total_ratings"] = int(total_ratings)
        item["language"] = "Telugu"
        result.append(item)

    return {
        "total": len(result),
        "movies": result
    }


# ==========================================
# 6. GET MOVIE DETAILS
# KEEP THIS AFTER PHASE 5 STATIC ROUTES
# ==========================================

@router.get("/movies/{movie_id}")
def get_movie(
    movie_id: int,
    db: Session = Depends(get_db)
):
    movie = db.query(Movie).filter(
        Movie.id == movie_id,
        Movie.is_published.is_(True)
    ).first()

    if movie is None:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

    response = movie_response(movie)
    response["is_published"] = movie.is_published

    return response


# ==========================================
# 7. SUBMIT OR UPDATE MOVIE REVIEW
# ==========================================

@router.post("/movies/{movie_id}/review")
def submit_movie_review(
    movie_id: int,
    data: MovieReviewCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    movie = db.query(Movie).filter(
        Movie.id == movie_id,
        Movie.is_published.is_(True)
    ).first()

    if movie is None:
        raise HTTPException(404, "Movie not found")

    review = db.query(MovieReview).filter(
        MovieReview.movie_id == movie_id,
        MovieReview.user_id == user.id
    ).first()

    if review:
        review.review_text = data.review_text
        message = "Review updated successfully"
    else:
        review = MovieReview(
            movie_id=movie_id,
            user_id=user.id,
            review_text=data.review_text
        )
        db.add(review)
        message = "Review submitted successfully"

    db.commit()
    db.refresh(review)

    return {
        "message": message,
        "movie_id": movie_id,
        "user_id": user.id,
        "review": review.review_text
    }


# ==========================================
# 8. GET MOVIE RATINGS
# ==========================================

@router.get("/movies/{movie_id}/ratings")
def get_movie_ratings(
    movie_id: int,
    db: Session = Depends(get_db)
):

    movie = db.query(Movie).filter(
        Movie.id == movie_id,
        Movie.is_published.is_(True)
    ).first()

    if movie is None:
        raise HTTPException(404, "Movie not found")

    ratings = db.query(MovieRating).filter(
        MovieRating.movie_id == movie_id
    ).all()

    total = len(ratings)

    average = (
        round(sum(item.rating for item in ratings) / total, 1)
        if total else 0
    )

    return {
        "movie_id": movie_id,
        "total_ratings": total,
        "average_rating": average,
        "ratings": [
            {
                "user_id": item.user_id,
                "rating": item.rating
            }
            for item in ratings
        ]
    }


# ==========================================
# 9. GET MOVIE REVIEWS
# ==========================================

@router.get("/movies/{movie_id}/reviews")
def get_movie_reviews(
    movie_id: int,
    db: Session = Depends(get_db)
):

    movie = db.query(Movie).filter(
        Movie.id == movie_id,
        Movie.is_published.is_(True)
    ).first()

    if movie is None:
        raise HTTPException(404, "Movie not found")

    reviews = (
        db.query(MovieReview)
        .filter(MovieReview.movie_id == movie_id)
        .order_by(MovieReview.id.desc())
        .all()
    )

    return {
        "movie_id": movie_id,
        "total_reviews": len(reviews),
        "reviews": [
            {
                "id": item.id,
                "user_id": item.user_id,
                "review_text": item.review_text,
                "created_at": item.created_at
            }
            for item in reviews
        ]
    }


# ==========================================
# 10. SUBMIT OR UPDATE MOVIE RATING
# ==========================================

@router.post("/movies/{movie_id}/rating")
def submit_movie_rating(
    movie_id: int,
    data: MovieRatingCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    movie = db.query(Movie).filter(
        Movie.id == movie_id,
        Movie.is_published.is_(True)
    ).first()

    if movie is None:
        raise HTTPException(404, "Movie not found")

    rating = db.query(MovieRating).filter(
        MovieRating.movie_id == movie_id,
        MovieRating.user_id == user.id
    ).first()

    if rating:
        rating.rating = data.rating
        message = "Rating updated successfully"
    else:
        rating = MovieRating(
            movie_id=movie_id,
            user_id=user.id,
            rating=data.rating
        )
        db.add(rating)
        message = "Rating submitted successfully"

    db.commit()
    db.refresh(rating)

    return {
        "message": message,
        "movie_id": movie_id,
        "user_id": user.id,
        "rating": rating.rating
    }



# ==========================================
# 11. PERSONALIZED MOVIE RECOMMENDATIONS
# ==========================================

@router.get("/recommendations/movies/")
def get_movie_recommendations(
    limit: int = 20,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    # Keep the requested result size within safe limits.
    limit = max(1, min(limit, 50))

    # Get the user's watched movie IDs.
    watched_ids = {
        row[0]
        for row in db.query(WatchHistory.movie_id)
        .filter(
            WatchHistory.user_id == user.id,
            WatchHistory.movie_id.isnot(None)
        )
        .all()
    }

    # Get movies rated 4 or 5 by this user.
    highly_rated_ids = {
        row[0]
        for row in db.query(MovieRating.movie_id)
        .filter(
            MovieRating.user_id == user.id,
            MovieRating.rating >= 4
        )
        .all()
    }

    # Build category and language preferences.
    preferred_categories = {}
    preferred_languages = {}

    preference_movie_ids = watched_ids | highly_rated_ids

    if preference_movie_ids:
        preference_movies = (
            db.query(Movie)
            .filter(Movie.id.in_(preference_movie_ids))
            .all()
        )

        for movie in preference_movies:
            # Highly rated movies receive extra preference.
            weight = 3 if movie.id in highly_rated_ids else 1

            if movie.category_id:
                preferred_categories[movie.category_id] = (
                    preferred_categories.get(movie.category_id, 0)
                    + weight
                )

            if movie.language_id:
                preferred_languages[movie.language_id] = (
                    preferred_languages.get(movie.language_id, 0)
                    + weight
                )

    # Calculate average ratings for published movies.
    rating_data = (
        db.query(
            MovieRating.movie_id,
            func.avg(MovieRating.rating).label("average_rating"),
            func.count(MovieRating.id).label("total_ratings")
        )
        .group_by(MovieRating.movie_id)
        .all()
    )

    rating_map = {
        row.movie_id: {
            "average_rating": round(float(row.average_rating), 1),
            "total_ratings": row.total_ratings
        }
        for row in rating_data
    }

    # Fetch published movies not already watched or highly rated.
    excluded_ids = watched_ids | highly_rated_ids

    query = db.query(Movie).filter(
        Movie.is_published.is_(True)
    )

    if excluded_ids:
        query = query.filter(~Movie.id.in_(excluded_ids))

    candidate_movies = query.all()

    recommendations = []

    for movie in candidate_movies:
        movie_rating = rating_map.get(
            movie.id,
            {"average_rating": 0, "total_ratings": 0}
        )

        category_score = preferred_categories.get(
            movie.category_id, 0
        )

        language_score = preferred_languages.get(
            movie.language_id, 0
        )

        average_rating = movie_rating["average_rating"]

        # Personalized score.
        score = (
            category_score * 3
            + language_score
            + average_rating
        )

        if category_score > 0:
            reason = "Based on your preferred category"
        elif language_score > 0:
            reason = "Based on your preferred language"
        elif average_rating > 0:
            reason = "Popular with other viewers"
        else:
            reason = "Recommended for you"

        item = movie_response(movie)
        item["average_rating"] = average_rating
        item["total_ratings"] = movie_rating["total_ratings"]
        item["recommendation_reason"] = reason
        item["recommendation_score"] = round(score, 2)

        recommendations.append(item)

    # Sort by recommendation score, then average rating.
    recommendations.sort(
        key=lambda item: (
            item["recommendation_score"],
            item["average_rating"],
            item["total_ratings"]
        ),
        reverse=True
    )

    return {
        "total": min(len(recommendations), limit),
        "recommendations": recommendations[:limit]
    }

# ==========================================
# SAVE OR UPDATE MOVIE WATCH PROGRESS
# ==========================================

@router.post("/watch-history/")
def save_movie_watch_progress(
    data: WatchProgressCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    movie = db.query(Movie).filter(
        Movie.id == data.movie_id,
        Movie.is_published.is_(True)
    ).first()

    if movie is None:
        raise HTTPException(404, "Movie not found")



    history = db.query(WatchHistory).filter(
        WatchHistory.user_id == user.id,
        WatchHistory.movie_id == data.movie_id
    ).first()

    if history:
        history.progress_seconds = data.progress_seconds
        history.watched_at = func.now()
        message = "Movie progress updated successfully"
    else:
        history = WatchHistory(
            user_id=user.id,
            movie_id=data.movie_id,
            progress_seconds=data.progress_seconds
        )
        db.add(history)
        message = "Movie progress saved successfully"

    db.commit()
    db.refresh(history)

    return {
        "message": message,
        "movie_id": data.movie_id,
        "user_id": user.id,
        "progress_seconds": history.progress_seconds
    }


# ==========================================
# 12. GET USER WATCH HISTORY
# ==========================================

@router.get("/watch-history/")
def get_watch_history(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    records = (
        db.query(WatchHistory, Movie)
        .join(Movie, WatchHistory.movie_id == Movie.id)
        .filter(
            WatchHistory.user_id == user.id,
            Movie.is_published.is_(True)
        )
        .order_by(WatchHistory.watched_at.desc())
        .all()
    )

    result = []

    for history, movie in records:
        item = movie_response(movie)
        item["progress_seconds"] = history.progress_seconds
        item["watched_at"] = history.watched_at
        result.append(item)

    return {
        "total": len(result),
        "history": result
    }


# ==========================================
# 13. GET CONTINUE WATCHING
# ==========================================

@router.get("/watch-history/continue-watching")
def get_continue_watching(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    records = (
        db.query(WatchHistory, Movie)
        .join(Movie, WatchHistory.movie_id == Movie.id)
        .filter(
            WatchHistory.user_id == user.id,
            Movie.is_published.is_(True),
            WatchHistory.progress_seconds > 0
        )
        .order_by(WatchHistory.watched_at.desc())
        .all()
    )

    result = []

    for history, movie in records:
        item = movie_response(movie)
        item["progress_seconds"] = history.progress_seconds
        item["watched_at"] = history.watched_at
        result.append(item)

    return {
        "total": len(result),
        "continue_watching": result
    }


# ==========================================
# 14. DELETE WATCH HISTORY
# ==========================================

@router.delete("/watch-history/{movie_id}")
def delete_watch_history(
    movie_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    history = db.query(WatchHistory).filter(
        WatchHistory.user_id == user.id,
        WatchHistory.movie_id == movie_id
    ).first()

    if history is None:
        raise HTTPException(404, "Watch history not found")

    db.delete(history)
    db.commit()

    return {
        "message": "Watch history deleted successfully",
        "movie_id": movie_id
    }


# ==========================================
# 15. ADD MOVIE TO WATCHLIST
# ==========================================

@router.post("/watchlist/{movie_id}")
def add_to_watchlist(
    movie_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    movie = db.query(Movie).filter(
        Movie.id == movie_id,
        Movie.is_published.is_(True)
    ).first()

    if movie is None:
        raise HTTPException(404, "Movie not found")

    existing = db.query(Watchlist).filter(
        Watchlist.user_id == user.id,
        Watchlist.movie_id == movie_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Movie already exists in your watchlist"
        )

    item = Watchlist(
        user_id=user.id,
        movie_id=movie_id
    )

    db.add(item)
    db.commit()
    db.refresh(item)

    return {
        "message": "Movie added to My List successfully",
        "watchlist_id": item.id,
        "movie_id": movie_id,
        "created_at": item.created_at
    }


# ==========================================
# 16. GET USER WATCHLIST
# ==========================================

@router.get("/watchlist/")
def get_my_watchlist(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    records = (
        db.query(Watchlist, Movie)
        .join(Movie, Watchlist.movie_id == Movie.id)
        .filter(
            Watchlist.user_id == user.id,
            Movie.is_published.is_(True)
        )
        .order_by(Watchlist.created_at.desc())
        .all()
    )

    result = []

    for item, movie in records:
        movie_data = movie_response(movie)

        movie_data["watchlist_id"] = item.id
        movie_data["created_at"] = item.created_at

        result.append(movie_data)

    return {
        "total": len(result),
        "watchlist": result
    }


# ==========================================
# 17. REMOVE MOVIE FROM WATCHLIST
# ==========================================

@router.delete("/watchlist/{movie_id}")
def remove_from_watchlist(
    movie_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    item = db.query(Watchlist).filter(
        Watchlist.user_id == user.id,
        Watchlist.movie_id == movie_id
    ).first()

    if item is None:
        raise HTTPException(
            status_code=404,
            detail="Movie not found in your watchlist"
        )

    db.delete(item)
    db.commit()

    return {
        "message": "Movie removed from My List successfully",
        "movie_id": movie_id
    }
# GET WEB SERIES DETAILS
@router.get("/web-series/{series_id}")
def get_web_series_details(
    series_id: int,
    db: Session = Depends(get_db)
):
    series = (
        db.query(WebSeries)
        .filter(
            WebSeries.id == series_id,
            WebSeries.is_published.is_(True)
        )
        .first()
    )

    if not series:
        raise HTTPException(
            status_code=404,
            detail="Web Series not found"
        )

    episode_count = (
        db.query(Episode)
        .filter(Episode.series_id == series_id)
        .count()
    )

    return {
        "id": series.id,
        "title": series.title,
        "description": series.description,
        "poster_url": series.poster_url,
        "website_url": series.website_url,
        "video_url": series.video_url,
        "language_id": series.language_id,
        "category_id": series.category_id,
        "total_episodes": episode_count
    }

# GET WEB SERIES SEASONS
@router.get("/web-series/{series_id}/seasons")
def get_web_series_seasons(
    series_id: int,
    db: Session = Depends(get_db)
):
    series = (
        db.query(WebSeries)
        .filter(
            WebSeries.id == series_id,
            WebSeries.is_published.is_(True)
        )
        .first()
    )

    if not series:
        raise HTTPException(
            status_code=404,
            detail="Web Series not found"
        )

    # Always create Season 1 logically for every Web Series.
    season_numbers = {1}

    # Include additional seasons containing episodes.
    existing_seasons = (
        db.query(Episode.season_number)
        .filter(Episode.series_id == series_id)
        .distinct()
        .order_by(Episode.season_number)
        .all()
    )

    season_numbers.update(
        int(season_number)
        for (season_number,) in existing_seasons
        if season_number is not None
    )

    return [
        {
            "season_number": season_number,
            "episode_count": (
                db.query(Episode)
                .filter(
                    Episode.series_id == series_id,
                    Episode.season_number == season_number
                )
                .count()
            )
        }
        for season_number in sorted(season_numbers)
    ]





# ==========================================
# GET EPISODES BY WEB SERIES
# ==========================================

@router.get("/web-series/{series_id}/episodes")
def get_web_series_episodes(
    series_id: int,
    season_number: Optional[int] = None,
    db: Session = Depends(get_db)
):
    series = db.query(WebSeries).filter(
        WebSeries.id == series_id,
        WebSeries.is_published.is_(True)
    ).first()

    if not series:
        raise HTTPException(404, "Web Series not found")

    query = db.query(Episode).filter(
        Episode.series_id == series_id
    )

    if season_number is not None:
        query = query.filter(
            Episode.season_number == season_number
        )

    episodes = query.order_by(
        Episode.season_number,
        Episode.episode_number
    ).all()

    return {
        "series_id": series_id,
        "series_title": series.title,
        "total_episodes": len(episodes),
        "episodes": [
            {
                "id": item.id,
                "season_number": item.season_number,
                "episode_number": item.episode_number,
                "title": item.title,
                "description": item.description,
                "video_url": item.video_url,
                "duration_seconds": item.duration_seconds
            }
            for item in episodes
        ]
    }

# ==========================================
# GET EPISODE DETAILS
# ==========================================

@router.get("/episodes/{episode_id}")
def get_episode_details(
    episode_id: int,
    db: Session = Depends(get_db)
):
    episode = (
        db.query(Episode)
        .join(WebSeries, Episode.series_id == WebSeries.id)
        .filter(
            Episode.id == episode_id,
            WebSeries.is_published.is_(True)
        )
        .first()
    )

    if not episode:
        raise HTTPException(
            status_code=404,
            detail="Episode not found"
        )

    return {
        "id": episode.id,
        "series_id": episode.series_id,
        "season_number": episode.season_number,
        "episode_number": episode.episode_number,
        "title": episode.title,
        "description": episode.description,
        "video_url": episode.video_url,
        "duration_seconds": episode.duration_seconds
    }
# ==========================================
# SAVE OR UPDATE EPISODE WATCH PROGRESS
# ==========================================

@router.post("/episodes/{episode_id}/progress")
def save_episode_progress(
    episode_id: int,
    data: EpisodeProgressCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    episode = (
        db.query(Episode)
        .join(WebSeries, Episode.series_id == WebSeries.id)
        .filter(
            Episode.id == episode_id,
            WebSeries.is_published.is_(True)
        )
        .first()
    )

    if episode is None:
        raise HTTPException(404, "Episode not found")

    if data.episode_id != episode_id:
        raise HTTPException(
            400,
            "Episode ID in request does not match URL"
        )

    if (
        episode.duration_seconds is not None
        and data.progress_seconds > episode.duration_seconds
    ):
        raise HTTPException(
            400,
            "Progress cannot exceed episode duration"
        )

    history = db.query(WatchHistory).filter(
        WatchHistory.user_id == user.id,
        WatchHistory.episode_id == episode_id
    ).first()

    if history:
        history.progress_seconds = data.progress_seconds
        history.watched_at = func.now()
        message = "Episode progress updated successfully"
    else:
        history = WatchHistory(
            user_id=user.id,
            episode_id=episode_id,
            progress_seconds=data.progress_seconds
        )
        db.add(history)
        message = "Episode progress saved successfully"

    db.commit()
    db.refresh(history)

    return {
        "message": message,
        "episode_id": episode_id,
        "user_id": user.id,
        "progress_seconds": history.progress_seconds,
        "duration_seconds": episode.duration_seconds
    }
# ==========================================
# GET USER EPISODE WATCH PROGRESS
# ==========================================

@router.get("/episodes/{episode_id}/progress")
def get_episode_progress(
    episode_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    episode = (
        db.query(Episode)
        .join(WebSeries, Episode.series_id == WebSeries.id)
        .filter(
            Episode.id == episode_id,
            WebSeries.is_published.is_(True)
        )
        .first()
    )

    if episode is None:
        raise HTTPException(404, "Episode not found")

    history = db.query(WatchHistory).filter(
        WatchHistory.user_id == user.id,
        WatchHistory.episode_id == episode_id
    ).first()

    return {
        "episode_id": episode_id,
        "user_id": user.id,
        "progress_seconds": (
            history.progress_seconds if history else 0
        ),
        "duration_seconds": episode.duration_seconds,
        "watched": history is not None
    }

# ==========================================
# PHASE 13 - OMDb ADMIN MOVIE IMPORT
# ==========================================

@router.post("/admin/omdb/import")
def import_movie_from_omdb(
    title: str,
    year: Optional[int] = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    try:
        metadata = search_movie(title, year)

    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    imdb_id = metadata.get("imdb_id")

    if not imdb_id:
        raise HTTPException(
            status_code=502,
            detail="IMDb ID missing from OMDb response."
        )

    existing_mapping = db.query(MovieExternalMetadata).filter_by(
        provider="omdb",
        external_id=imdb_id
    ).first()

    if existing_mapping:
        return {
            "message": "Movie already imported.",
            "created": False,
            "movie_id": existing_mapping.movie_id,
            "imdb_id": imdb_id
        }

    release_year = None
    year_text = str(metadata.get("year") or "")

    if year_text[:4].isdigit():
        release_year = int(year_text[:4])

    existing_movie = db.query(Movie).filter(
        func.lower(Movie.title) == metadata["title"].lower(),
        Movie.release_year == release_year
    ).first()

    created = False

    if existing_movie:
        movie = existing_movie
    else:
        movie = Movie(
            title=metadata["title"],
            description=metadata.get("description"),
            poster_url=metadata.get("poster_url"),
            release_year=release_year,
            is_published=False
        )
        db.add(movie)
        db.flush()
        created = True

    mapping = MovieExternalMetadata(
        movie_id=movie.id,
        provider="omdb",
        external_id=imdb_id
    )

    db.add(mapping)

    try:
        db.commit()
        db.refresh(movie)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Could not save movie metadata. Check for duplicate mapping."
        )

    return {
        "message": "Movie metadata imported successfully.",
        "created": created,
        "published": movie.is_published,
        "movie_id": movie.id,
        "imdb_id": imdb_id,
        "title": movie.title,
        "release_year": movie.release_year
    }


# ==========================================
# PHASE 14 - ADMIN DELETE MOVIE
# ==========================================

@router.delete("/movies/{movie_id}")
def delete_movie(
    movie_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin)
):
    movie = db.query(Movie).filter(
        Movie.id == movie_id
    ).first()

    if not movie:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

    # Identify an uploaded local movie file only.
    video_file_path = None

    if movie.video_url and movie.video_url.startswith(
        "/uploads/movies/"
    ):
           video_file_path = None

    if movie.video_url and movie.video_url.startswith("/uploads/movies/"):
        upload_root = get_upload_dir("movies").resolve()
        filename = Path(movie.video_url).name

        candidate = (upload_root / filename).resolve()

        try:
            candidate.relative_to(upload_root)

            if candidate.is_file():
                video_file_path = candidate

        except ValueError:
            video_file_path = None

    try:
        # Delete related movie records.
        db.query(MovieRating).filter(
            MovieRating.movie_id == movie_id
        ).delete(synchronize_session=False)

        db.query(MovieReview).filter(
            MovieReview.movie_id == movie_id
        ).delete(synchronize_session=False)

        db.query(WatchHistory).filter(
            WatchHistory.movie_id == movie_id
        ).delete(synchronize_session=False)

        db.query(Watchlist).filter(
            Watchlist.movie_id == movie_id
        ).delete(synchronize_session=False)

        db.query(MovieExternalMetadata).filter(
            MovieExternalMetadata.movie_id == movie_id
        ).delete(synchronize_session=False)

        db.query(Subtitle).filter(
            Subtitle.content_id == movie_id,
            Subtitle.content_type.in_(["movie", "movies"])
        ).delete(synchronize_session=False)

        db.delete(movie)
        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to delete movie"
        )

    # Delete uploaded file after successful database commit.
    if video_file_path and video_file_path.is_file():
        try:
            video_file_path.unlink()
        except OSError:
            # Database deletion succeeded; file cleanup can be retried.
            pass

    return {
        "message": "Movie deleted successfully",
        "movie_id": movie_id
    }
# =====================================================
# PHASE 11.2 - ADMIN WEB SERIES MANAGEMENT
# =====================================================

from uuid import uuid4

WEB_SERIES_POSTER_DIR = get_upload_dir("photos")

ALLOWED_POSTER_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_POSTER_SIZE = 10 * 1024 * 1024


def admin_web_series_response(item):
    return {
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "poster_url": item.poster_url,
        "website_url": item.website_url,
        "video_url": item.video_url,
        "language_id": item.language_id,
        "category_id": item.category_id,
        "is_published": item.is_published,
        "created_at": item.created_at,
    }


def validate_web_series_references(db, language_id, category_id):
    if language_id is not None:
        language = db.query(Language).filter(
            Language.id == language_id
        ).first()

        if not language:
            raise HTTPException(status_code=404, detail="Language not found")

    if category_id is not None:
        category = db.query(Category).filter(
            Category.id == category_id
        ).first()

        if not category:
            raise HTTPException(status_code=404, detail="Category not found")


@router.get("/admin/web-series")
def admin_get_web_series(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    records = db.query(WebSeries).order_by(WebSeries.id.desc()).all()
    return [admin_web_series_response(item) for item in records]


@router.get("/admin/web-series/{series_id}")
def admin_get_web_series_details(
    series_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    item = db.query(WebSeries).filter(WebSeries.id == series_id).first()

    if not item:
        raise HTTPException(status_code=404, detail="Web Series not found")

    return admin_web_series_response(item)


@router.post("/admin/web-series")
def admin_create_web_series(
    data: WebSeriesCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    validate_web_series_references(
        db, data.language_id, data.category_id
    )

    item = WebSeries(**data.model_dump())

    db.add(item)
    db.commit()
    db.refresh(item)

    return admin_web_series_response(item)


@router.put("/admin/web-series/{series_id}")
def admin_update_web_series(
    series_id: int,
    data: WebSeriesUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    item = db.query(WebSeries).filter(WebSeries.id == series_id).first()

    if not item:
        raise HTTPException(status_code=404, detail="Web Series not found")

    updates = data.model_dump(exclude_unset=True)

    if "language_id" in updates or "category_id" in updates:
        validate_web_series_references(
            db,
            updates.get("language_id", item.language_id),
            updates.get("category_id", item.category_id),
        )

    if "title" in updates and not updates["title"].strip():
        raise HTTPException(status_code=400, detail="Title cannot be empty")

    for key, value in updates.items():
        setattr(item, key, value)

    db.commit()
    db.refresh(item)

    return admin_web_series_response(item)


@router.delete("/admin/web-series/{series_id}")
def admin_delete_web_series(
    series_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    item = db.query(WebSeries).filter(WebSeries.id == series_id).first()

    if not item:
        raise HTTPException(status_code=404, detail="Web Series not found")

    episode_ids = [
        row[0]
        for row in db.query(Episode.id).filter(
            Episode.series_id == series_id
        ).all()
    ]

    try:
        if episode_ids:
            db.query(WatchHistory).filter(
                WatchHistory.episode_id.in_(episode_ids)
            ).delete(synchronize_session=False)

            db.query(Episode).filter(
                Episode.series_id == series_id
            ).delete(synchronize_session=False)

        db.delete(item)
        db.commit()

        return {
            "message": "Web Series and associated episodes deleted successfully",
            "series_id": series_id,
        }

    except Exception:
        db.rollback()
        raise


@router.post("/admin/web-series/{series_id}/poster")
async def admin_upload_web_series_poster(
    series_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    supabase_upload = None

    try:
        item = db.query(WebSeries).filter(
            WebSeries.id == series_id
        ).first()

        if not item:
            raise HTTPException(
                status_code=404,
                detail="Web Series not found"
            )

        extension = Path(file.filename or "").suffix.lower()

        allowed_types = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }

        if extension not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail="Only JPG, JPEG, PNG and WebP images are allowed"
            )

        content_type = allowed_types[extension]

        uploaded_content_type = (file.content_type or "").lower().strip()

        if uploaded_content_type and uploaded_content_type != content_type:
            raise HTTPException(
                status_code=400,
                detail="Image content type does not match its extension"
            )

        file_bytes = await file.read(MAX_POSTER_SIZE + 1)

        if not file_bytes:
            raise HTTPException(
                status_code=400,
                detail="Poster image is empty"
            )

        if len(file_bytes) > MAX_POSTER_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Poster image exceeds 10 MB"
            )

        # Upload poster to Supabase Storage.
        supabase_upload = upload_bytes_to_supabase(
            image_bytes=file_bytes,
            category="photos",
            extension=extension,
            content_type=content_type
        )

        old_poster_url = item.poster_url

        item.poster_url = supabase_upload["url"]

        db.commit()
        db.refresh(item)

        # Remove the old poster only after successful database commit.
        if old_poster_url and old_poster_url != item.poster_url:
            try:
                if old_poster_url.startswith(("http://", "https://")):
                    delete_from_supabase(old_poster_url)
                else:
                    old_filename = Path(old_poster_url).name
                    old_file = WEB_SERIES_POSTER_DIR / old_filename

                    if old_file.is_file():
                        old_file.unlink()
            except Exception as cleanup_error:
                print("Old poster cleanup failed:", cleanup_error)

        return {
            "message": "Web Series poster uploaded successfully",
            "series_id": item.id,
            "poster_url": item.poster_url,
        }

    except Exception:
        db.rollback()

        # Clean up the new upload if the database operation fails.
        if supabase_upload:
            delete_from_supabase(supabase_upload["path"])

        raise

    finally:
        await file.close()






# ==========================================
# PHASE 11.2 - ADMIN EPISODE MANAGEMENT
# ==========================================

def admin_episode_response(item):
    return {
        "id": item.id,
        "series_id": item.series_id,
        "season_number": item.season_number,
        "episode_number": item.episode_number,
        "title": item.title,
        "description": item.description,
        "video_url": item.video_url,
        "duration_seconds": item.duration_seconds,
    }


def validate_episode_number(
    db,
    series_id,
    season_number,
    episode_number,
    exclude_episode_id=None,
):
    query = db.query(Episode).filter(
        Episode.series_id == series_id,
        Episode.season_number == season_number,
        Episode.episode_number == episode_number,
    )

    if exclude_episode_id is not None:
        query = query.filter(Episode.id != exclude_episode_id)

    if query.first():
        raise HTTPException(
            status_code=409,
            detail="This episode number already exists in this season.",
        )


@router.get("/admin/web-series/{series_id}/episodes")
def admin_get_series_episodes(
    series_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    series = db.query(WebSeries).filter(
        WebSeries.id == series_id
    ).first()

    if not series:
        raise HTTPException(404, "Web Series not found")

    episodes = db.query(Episode).filter(
        Episode.series_id == series_id
    ).order_by(
        Episode.season_number,
        Episode.episode_number,
    ).all()

    return [admin_episode_response(item) for item in episodes]


@router.post("/admin/episodes")
def admin_create_episode(
    data: EpisodeCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    series = db.query(WebSeries).filter(
        WebSeries.id == data.series_id
    ).first()

    if not series:
        raise HTTPException(404, "Web Series not found")

    validate_episode_number(
        db,
        data.series_id,
        data.season_number,
        data.episode_number,
    )

    episode = Episode(**data.model_dump())

    db.add(episode)
    db.commit()
    db.refresh(episode)

    return admin_episode_response(episode)


@router.put("/admin/episodes/{episode_id}")
def admin_update_episode(
    episode_id: int,
    data: EpisodeUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    episode = db.query(Episode).filter(
        Episode.id == episode_id
    ).first()

    if not episode:
        raise HTTPException(404, "Episode not found")

    updates = data.model_dump(exclude_unset=True)

    if "title" in updates and not updates["title"].strip():
        raise HTTPException(400, "Episode title cannot be empty")

    new_series_id = updates.get("series_id", episode.series_id)
    new_season_number = updates.get(
        "season_number", episode.season_number or 1
    )
    new_episode_number = updates.get(
        "episode_number", episode.episode_number
    )

    series = db.query(WebSeries).filter(
        WebSeries.id == new_series_id
    ).first()

    if not series:
        raise HTTPException(404, "Web Series not found")

    validate_episode_number(
        db,
        new_series_id,
        new_season_number,
        new_episode_number,
        exclude_episode_id=episode_id,
    )

    for key, value in updates.items():
        setattr(episode, key, value)

    db.commit()
    db.refresh(episode)

    return admin_episode_response(episode)


@router.delete("/admin/episodes/{episode_id}")
def admin_delete_episode(
    episode_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    episode = db.query(Episode).filter(
        Episode.id == episode_id
    ).first()

    if not episode:
        raise HTTPException(404, "Episode not found")

    try:
        db.query(WatchHistory).filter(
            WatchHistory.episode_id == episode_id
        ).delete(synchronize_session=False)

        db.delete(episode)
        db.commit()

        return {
            "message": "Episode deleted successfully",
            "episode_id": episode_id,
        }

    except Exception:
        db.rollback()
        raise

