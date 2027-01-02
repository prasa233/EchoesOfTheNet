from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import ContentFeedback, Movie, WebSeries, Video, Music, Photo, User
from app.auth.routes import get_current_user, get_current_admin

router = APIRouter(prefix="/api/feedback", tags=["Reviews and Comments"])
CONTENT_TYPES = {"movie", "web_series", "reel", "short_video", "music", "photo"}

class FeedbackCreate(BaseModel):
    content_type: str
    content_id: int = Field(gt=0)
    kind: str = "comment"
    rating: int | None = Field(default=None, ge=1, le=5)
    body: str = Field(min_length=1, max_length=5000)

class FeedbackUpdate(BaseModel):
    body: str = Field(min_length=1, max_length=5000)
    rating: int | None = Field(default=None, ge=1, le=5)
    is_hidden: bool | None = None

def validate_target(db, content_type, content_id):
    models = {"movie": Movie, "web_series": WebSeries, "reel": Video,
              "short_video": Video, "music": Music, "photo": Photo}
    if content_type not in CONTENT_TYPES:
        raise HTTPException(400, "Unsupported content type")
    q = db.query(models[content_type]).filter(models[content_type].id == content_id)
    if content_type in {"reel", "short_video"}:
        q = q.filter(models[content_type].video_type == ("reel" if content_type == "reel" else "short"))
    if not q.first():
        raise HTTPException(404, "Content not found")

def serialize(item, db):
    user = db.query(User).filter(User.id == item.user_id).first()
    return {"id": item.id, "content_type": item.content_type, "content_id": item.content_id,
            "user_id": item.user_id, "username": user.username if user else "Unknown",
            "kind": item.kind, "rating": item.rating, "body": item.body,
            "is_hidden": item.is_hidden, "created_at": item.created_at, "updated_at": item.updated_at}

@router.get("/")
def list_feedback(content_type: str, content_id: int, db: Session = Depends(get_db)):
    validate_target(db, content_type, content_id)
    rows = db.query(ContentFeedback).filter_by(content_type=content_type, content_id=content_id, is_hidden=False).order_by(ContentFeedback.created_at.desc()).all()
    return [serialize(row, db) for row in rows]

@router.post("/")
def create_feedback(data: FeedbackCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    content_type = data.content_type.strip().lower()
    kind = data.kind.strip().lower()
    if kind not in {"review", "comment"}:
        raise HTTPException(400, "kind must be review or comment")
    if kind == "review" and data.rating is None:
        raise HTTPException(400, "A 1–5 star rating is required for reviews")
    if kind == "comment" and data.rating is not None:
        raise HTTPException(400, "Ratings are only allowed on reviews")
    validate_target(db, content_type, data.content_id)
    row = ContentFeedback(content_type=content_type, content_id=data.content_id, user_id=user.id, kind=kind, rating=data.rating, body=data.body.strip())
    db.add(row); db.commit(); db.refresh(row)
    return serialize(row, db)

@router.put("/{feedback_id}")
def update_feedback(feedback_id: int, data: FeedbackUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    row = db.query(ContentFeedback).filter_by(id=feedback_id).first()
    if not row: raise HTTPException(404, "Feedback not found")
    admin = (user.role or "").lower() == "admin"
    if row.user_id != user.id and not admin: raise HTTPException(403, "You can edit only your own feedback")
    if data.is_hidden is not None and not admin: raise HTTPException(403, "Only admins can hide feedback")
    row.body = data.body.strip()
    if row.kind == "review":
        if data.rating is None: raise HTTPException(400, "A 1–5 star rating is required for reviews")
        row.rating = data.rating
    if admin and data.is_hidden is not None: row.is_hidden = data.is_hidden
    row.updated_at = datetime.utcnow()
    db.commit(); db.refresh(row)
    return serialize(row, db)

@router.delete("/{feedback_id}")
def delete_feedback(feedback_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    row = db.query(ContentFeedback).filter_by(id=feedback_id).first()
    if not row: raise HTTPException(404, "Feedback not found")
    if row.user_id != user.id and (user.role or "").lower() != "admin":
        raise HTTPException(403, "You can delete only your own feedback")
    db.delete(row); db.commit()
    return {"message": "Feedback deleted"}

@router.get("/admin/all")
def admin_all_feedback(content_type: str | None = Query(default=None), db: Session = Depends(get_db), admin=Depends(get_current_admin)):
    query = db.query(ContentFeedback)
    if content_type:
        if content_type not in CONTENT_TYPES: raise HTTPException(400, "Unsupported content type")
        query = query.filter(ContentFeedback.content_type == content_type)
    rows = query.order_by(ContentFeedback.created_at.desc()).limit(1000).all()
    return [serialize(row, db) for row in rows]
