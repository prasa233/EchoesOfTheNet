
from app.database import SessionLocal
from app.models import Movie, Language, Category

db = SessionLocal()

try:
    # Get Telugu language
    telugu = db.query(Language).filter_by(code="te").first()

    # Get categories
    action = db.query(Category).filter_by(name="Action").first()
    drama = db.query(Category).filter_by(name="Drama").first()
    thriller = db.query(Category).filter_by(name="Thriller").first()

    sample_movies = [
        {
            "title": "The Last Kingdom",
            "description": "An action-packed journey of courage, survival and destiny.",
            "poster_url": "https://images.unsplash.com/photo-1518709268805-4e9042af9f23",
            "release_year": 2025,
            "category": action
        },
        {
            "title": "Love Beyond Time",
            "description": "A beautiful romantic story about love and memories.",
            "poster_url": "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2",
            "release_year": 2024,
            "category": drama
        },
        {
            "title": "Dark Secrets",
            "description": "A mysterious thriller filled with unexpected twists.",
            "poster_url": "https://images.unsplash.com/photo-1509248961158-e54f6934749c",
            "release_year": 2026,
            "category": thriller
        },
        {
            "title": "The Final Mission",
            "description": "An elite team faces its most dangerous mission.",
            "poster_url": "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee",
            "release_year": 2025,
            "category": action
        },
        {
            "title": "Dreams of Tomorrow",
            "description": "A family drama about hope, ambition and new beginnings.",
            "poster_url": "https://images.unsplash.com/photo-1470770841072-f978cf4d019e",
            "release_year": 2026,
            "category": drama
        }
    ]

    added = 0

    for item in sample_movies:
        existing = db.query(Movie).filter_by(
            title=item["title"]
        ).first()

        if existing:
            print(f"Already exists: {item['title']}")
            continue

        movie = Movie(
            title=item["title"],
            description=item["description"],
            poster_url=item["poster_url"],
            video_url=None,
            release_year=item["release_year"],
            language_id=telugu.id if telugu else None,
            category_id=(
                item["category"].id
                if item["category"] else None
            ),
            is_published=True
        )

        db.add(movie)
        added += 1

    db.commit()

    print(f"\nSuccessfully added {added} movies!")
    print("Sample movie setup completed.")

except Exception as error:
    db.rollback()
    print("Error:", error)
    raise

finally:
    db.close()
