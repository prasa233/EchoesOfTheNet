
from app.database import Base, engine, SessionLocal
from app.models import (
    User,
    Language,
    Category,
    Movie,
    MovieExternalMetadata,
    WebSeries,
    Episode,
    Video,
    WatchHistory,
    MovieRating,
    MovieReview,
    Watchlist,
    Notification,
    Subtitle,
    Music,
    MusicCatalog,
    ContentFeedback
)

Base.metadata.create_all(bind=engine)

print("All database tables created successfully!")
# Insert default languages and categories
db = SessionLocal()

try:
    languages = [
        ("Telugu", "te"),
        ("English", "en"),
        ("Hindi", "hi"),
        ("Tamil", "ta"),
        ("Malayalam", "ml"),
        ("Kannada", "kn"),
        ("Bengali", "bn"),
        ("Marathi", "mr"),
        ("Spanish", "es"),
        ("French", "fr"),
        ("Korean", "ko"),
        ("Japanese", "ja"),
        ("Arabic", "ar"),
        ("Chinese", "zh"),
    ]

    for name, code in languages:
        exists = db.query(Language).filter_by(code=code).first()
        if not exists:
            db.add(Language(name=name, code=code))

    categories = [
        "Action",
        "Drama",
        "Comedy",
        "Romance",
        "Thriller",
        "Horror",
        "Science Fiction",
        "Documentary",
        "Animation"
    ]

    for name in categories:
        exists = db.query(Category).filter_by(name=name).first()
        if not exists:
            db.add(Category(name=name))

    db.commit()
    print("Default languages and categories inserted!")

except Exception:
    db.rollback()
    raise

finally:
    db.close()

print("PHASE 2 DATABASE SETUP COMPLETED!")
