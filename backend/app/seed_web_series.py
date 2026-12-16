
from app.database import SessionLocal
from app.models import WebSeries, Episode

db = SessionLocal()

try:
    series_data = [
        {
            "title": "Mystery of Nellore",
            "description": "A thrilling Telugu mystery series.",
            "poster_url": "https://placehold.co/400x600?text=Mystery+of+Nellore",
            "language_id": 1,
            "category_id": 5,
            "episodes": [
                (1, 1, "The Missing Person", "A mysterious disappearance begins.", 1800),
                (1, 2, "Hidden Clues", "The investigation reveals new clues.", 2100),
                (2, 1, "The Secret Revealed", "The mystery takes an unexpected turn.", 2400),
            ],
        },
        {
            "title": "Code Warriors",
            "description": "A Telugu technology and action web series.",
            "poster_url": "https://placehold.co/400x600?text=Code+Warriors",
            "language_id": 1,
            "category_id": 1,
            "episodes": [
                (1, 1, "The First Mission", "A team starts its first mission.", 1900),
                (1, 2, "Cyber Attack", "The team faces a major cyber threat.", 2000),
            ],
        },
    ]

    for data in series_data:
        existing = db.query(WebSeries).filter_by(
            title=data["title"]
        ).first()

        if existing:
            print(f"Already exists: {data['title']}")
            continue

        series = WebSeries(
            title=data["title"],
            description=data["description"],
            poster_url=data["poster_url"],
            language_id=data["language_id"],
            category_id=data["category_id"],
            is_published=True,
        )

        db.add(series)
        db.flush()

        for season, episode_number, title, description, duration in data["episodes"]:
            episode = Episode(
                series_id=series.id,
                season_number=season,
                episode_number=episode_number,
                title=title,
                description=description,
                video_url=None,
                duration_seconds=duration,
            )
            db.add(episode)

        print(f"Created: {data['title']}")

    db.commit()
    print("Web Series and Episodes seeded successfully!")

except Exception as error:
    db.rollback()
    print("Seed failed:", error)
    raise

finally:
    db.close()
