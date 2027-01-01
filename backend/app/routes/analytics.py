from uuid import UUID
from pydantic import BaseModel, Field
from sqlalchemy import text
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


class PageViewRequest(BaseModel):
    visitor_id: str = Field(min_length=16, max_length=64)
    page_name: str = Field(min_length=1, max_length=80)
    page_path: str = Field(min_length=1, max_length=255)
    movie_id: int | None = Field(default=None, gt=0)
    is_authenticated: bool = False
    user_id: int | None = Field(default=None, gt=0)


def ensure_analytics_table(db: Session):
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS website_page_views (
            id BIGSERIAL PRIMARY KEY,
            visitor_id VARCHAR(64) NOT NULL,
            page_name VARCHAR(80) NOT NULL,
            page_path VARCHAR(255) NOT NULL,
            movie_id INTEGER NULL,
            is_authenticated BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    """))
    db.execute(text("""
        ALTER TABLE website_page_views
        ADD COLUMN IF NOT EXISTS user_id INTEGER NULL
    """))
    db.execute(text("""
        CREATE INDEX IF NOT EXISTS ix_website_page_views_created_at
        ON website_page_views (created_at)
    """))
    db.execute(text("""
        CREATE INDEX IF NOT EXISTS ix_website_page_views_page_name
        ON website_page_views (page_name)
    """))
    db.commit()


@router.post("/track")
def track_page_view(payload: PageViewRequest, db: Session = Depends(get_db)):
    # Validate the browser-generated visitor token without storing IP addresses.
    try:
        UUID(payload.visitor_id)
    except (ValueError, TypeError, AttributeError):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="Invalid visitor identifier.")

    ensure_analytics_table(db)
    db.execute(
        text("""
            INSERT INTO website_page_views
                (visitor_id, page_name, page_path, movie_id, is_authenticated, user_id)
            VALUES
                (:visitor_id, :page_name, :page_path, :movie_id, :is_authenticated, :user_id)
        """),
        {
            "visitor_id": payload.visitor_id,
            "page_name": payload.page_name.strip(),
            "page_path": payload.page_path[:255],
            "movie_id": payload.movie_id,
            "is_authenticated": payload.is_authenticated,
            "user_id": payload.user_id,
        },
    )
    db.commit()
    return {"tracked": True}
