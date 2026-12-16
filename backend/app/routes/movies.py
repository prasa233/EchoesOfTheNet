from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Movie,
    WebSeries,
    Language,
    Category,
    MovieRating,
    MovieReview,
    User
)

from app.schemas import MovieReviewCreate
from app.auth.routes import get_current_user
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

    if not movie:
        raise HTTPException(
            status_code=404,
            detail="Movie not found"
        )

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
class MovieReviewCreate(BaseModel):
    review_text: str = Field(
        min_length=1,
        max_length=2000
    )