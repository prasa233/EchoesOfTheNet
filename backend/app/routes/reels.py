from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from app.database import get_db
from app.models import Video, ReelLike, ReelComment, ReelShare
from app.models import User
from app.schemas import ReelCreate, ReelCommentCreate
from app.auth.routes import get_current_user
from app.storage.video_storage import save_video_upload, BACKEND_DIR

MAX_REEL_VIDEO_SIZE = 500 * 1024 * 1024

router = APIRouter(prefix="/api/reels", tags=["Reels"])


def get_reel_or_404(video_id: int, db: Session):
    reel = db.query(Video).filter(
        Video.id == video_id,
        Video.video_type == "reel",
        Video.is_published == True
    ).first()

    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")

    return reel


# GET ALL REELS
@router.get("/")
def get_reels(db: Session = Depends(get_db)):
    reels = db.query(Video).filter(
        Video.video_type == "reel",
        Video.is_published == True
    ).order_by(desc(Video.created_at)).all()

    result = []

    for reel in reels:
        creator = db.query(User).filter(User.id == reel.user_id).first()

        likes = db.query(ReelLike).filter(
            ReelLike.video_id == reel.id
        ).count()

        comments = db.query(ReelComment).filter(
            ReelComment.video_id == reel.id
        ).count()

        result.append({
            "id": reel.id,
            "user_id": reel.user_id,
            "username": creator.username if creator else "Unknown",
            "title": reel.title,
            "description": reel.description,
            "video_url": reel.video_url,
            "language_id": reel.language_id,
            "thumbnail_url": reel.thumbnail_url,
            "views": reel.views,
            "likes_count": likes,
            "comments_count": comments,
            "created_at": reel.created_at
        })

    return result


# CREATE REEL
@router.post("/")
def create_reel(
    data: ReelCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    reel = Video(
        user_id=current_user.id,
        title=data.title,
        description=data.description,
        video_url=data.video_url,
        thumbnail_url=data.thumbnail_url,
        language_id=data.language_id,
        video_type="reel",
        is_published=True
    )

    db.add(reel)
    db.commit()
    db.refresh(reel)

    return {
        "message": "Reel created successfully",
        "reel_id": reel.id
    }

# UPLOAD REEL VIDEO
@router.post("/upload")
async def upload_reel_video(
    file: UploadFile = File(...),
    title: str = Form(...),
    description: str = Form(""),
    language_id: Optional[int] = Form(None),
    thumbnail_url: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    saved_upload = None

    try:
        saved_upload = await save_video_upload(
            upload=file,
            category="reels",
            max_size_bytes=MAX_REEL_VIDEO_SIZE
        )

        reel = Video(
            user_id=current_user.id,
            title=title,
            description=description,
            video_url=saved_upload["video_url"],
            thumbnail_url=thumbnail_url,
            language_id=language_id,
            video_type="reel",
            is_published=True
        )

        db.add(reel)
        db.commit()
        db.refresh(reel)

        return {
            "message": "Reel video uploaded successfully",
            "reel_id": reel.id,
            "title": reel.title,
            "video_url": reel.video_url,
            "file_size": saved_upload["file_size"]
        }

    except Exception:
        db.rollback()

        if saved_upload:
            file_path = (
                BACKEND_DIR
                / "uploads"
                / "reels"
                / saved_upload["filename"]
            )

            if file_path.exists():
                file_path.unlink()

        raise
# LIKE / UNLIKE REEL
@router.post("/{video_id}/like")
def toggle_reel_like(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    get_reel_or_404(video_id, db)

    existing_like = db.query(ReelLike).filter(
        ReelLike.video_id == video_id,
        ReelLike.user_id == current_user.id
    ).first()

    if existing_like:
        db.delete(existing_like)
        db.commit()
        return {"message": "Reel unliked", "liked": False}

    like = ReelLike(
        video_id=video_id,
        user_id=current_user.id
    )

    db.add(like)
    db.commit()

    return {"message": "Reel liked", "liked": True}


# GET REEL COMMENTS
@router.get("/{video_id}/comments")
def get_reel_comments(
    video_id: int,
    db: Session = Depends(get_db)
):
    get_reel_or_404(video_id, db)

    comments = db.query(ReelComment).filter(
        ReelComment.video_id == video_id
    ).order_by(ReelComment.created_at.asc()).all()

    result = []

    for comment in comments:
        user = db.query(User).filter(
            User.id == comment.user_id
        ).first()

        result.append({
            "id": comment.id,
            "user_id": comment.user_id,
            "username": user.username if user else "Unknown",
            "comment_text": comment.comment_text,
            "created_at": comment.created_at
        })

    return result


# ADD REEL COMMENT
@router.post("/{video_id}/comments")
def add_reel_comment(
    video_id: int,
    data: ReelCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    get_reel_or_404(video_id, db)

    comment_text = data.comment_text.strip()

    if not comment_text:
        raise HTTPException(
            status_code=400,
            detail="Comment cannot be empty"
        )

    comment = ReelComment(
        video_id=video_id,
        user_id=current_user.id,
        comment_text=comment_text
    )

    db.add(comment)
    db.commit()
    db.refresh(comment)

    return {
        "message": "Comment added successfully",
        "comment_id": comment.id
    }


# SHARE REEL
@router.post("/{video_id}/share")
def share_reel(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    get_reel_or_404(video_id, db)

    share = ReelShare(
        video_id=video_id,
        user_id=current_user.id
    )

    db.add(share)
    db.commit()

    share_count = db.query(ReelShare).filter(
        ReelShare.video_id == video_id
    ).count()

    return {
        "message": "Reel shared successfully",
        "shares_count": share_count
    }


# INCREMENT REEL VIEW
@router.post("/{video_id}/view")
def view_reel(
    video_id: int,
    db: Session = Depends(get_db)
):
    reel = get_reel_or_404(video_id, db)

    reel.views = (reel.views or 0) + 1
    db.commit()

    return {
        "message": "View counted",
        "views": reel.views
    }
