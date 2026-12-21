from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Language

router = APIRouter(
    prefix="/api/languages",
    tags=["Languages"]
)


@router.get("/")
def get_languages(db: Session = Depends(get_db)):
    languages = (
        db.query(Language)
        .order_by(Language.id)
        .all()
    )

    return [
        {
            "id": language.id,
            "name": language.name,
            "code": language.code
        }
        for language in languages
    ]