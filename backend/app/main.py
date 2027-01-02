
from contextlib import asynccontextmanager
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.database import Base, engine, get_db
from app.auth.routes import router as auth_router
from app.movies.routes import router as movies_router

from app.routes.notifications import router as notifications_router
from app.routes.reels import router as reels_router
from app.routes.short_videos import router as short_videos_router
from app.routes.music import router as music_router
from app.routes.photos import router as photos_router
from app.routes.photo_albums import router as photo_albums_router
from app.routes.languages import router as languages_router
from app.routes.subtitles import router as subtitles_router
from app.routes.admin import router as admin_router
from app.routes.analytics import router as analytics_router

from app.services.movie_scheduler import (
    start_movie_scheduler,
    stop_movie_scheduler,
)

from app.storage.upload_paths import get_upload_dir


# ========================================
# ENVIRONMENT CONFIGURATION
# ========================================

load_dotenv()


# ========================================
# APPLICATION LIFESPAN
# ========================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Remove legacy review and comment data without preventing the API from starting
    # if database cleanup fails during a Railway restart.
    try:
        with engine.begin() as connection:
            connection.execute(text("DROP TABLE IF EXISTS content_feedback CASCADE"))
            connection.execute(text("DROP TABLE IF EXISTS movie_reviews CASCADE"))
            connection.execute(text("DROP TABLE IF EXISTS movie_ratings CASCADE"))
            connection.execute(text("DROP TABLE IF EXISTS reel_comments CASCADE"))
    except Exception as exc:
        print(f"Legacy feedback-table cleanup failed: {exc}")

    start_movie_scheduler()

    try:
        yield
    finally:
        stop_movie_scheduler()


# ========================================
# FASTAPI APPLICATION
# ========================================

app = FastAPI(
    title="Echoes Of The Net API",
    version="4.0.0",
    lifespan=lifespan,
)


# ========================================
# SECURITY HEADERS
# ========================================

@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)

    response.headers["Permissions-Policy"] = (
        "camera=(), microphone=(), geolocation=(), payment=()"
    )

    return response


# ========================================
# CENTRALIZED MEDIA FILE STORAGE
# ========================================

MEDIA_CATEGORIES = (
    "movies",
    "episodes",
    "reels",
    "short-videos",
    "music",
    "photos",
    "subtitles",
)

for category in MEDIA_CATEGORIES:
    media_dir = get_upload_dir(category)

    app.mount(
        f"/uploads/{category}",
        StaticFiles(directory=str(media_dir)),
        name=category,
    )


# ========================================
# CORS CONFIGURATION
# ========================================

configured_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173"
    ).split(",")
    if origin.strip()
]

# Always allow the deployed Echoes frontend, even if Railway's CORS_ORIGINS
# variable has not yet been updated. Keep additional configured origins too.
allowed_origins = list(dict.fromkeys([
    "https://echoesfrontend-production.up.railway.app",
    *configured_origins,
]))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ========================================
# API ROUTERS
# ========================================

app.include_router(auth_router)
app.include_router(movies_router)
app.include_router(notifications_router)
app.include_router(reels_router)
app.include_router(short_videos_router)
app.include_router(music_router)
app.include_router(photos_router)
app.include_router(photo_albums_router)
app.include_router(languages_router)
app.include_router(subtitles_router)
app.include_router(admin_router)
app.include_router(analytics_router)


# ========================================
# ROOT ENDPOINT
# ========================================

@app.get("/")
def home():
    return {
        "project": "Echoes Of The Net",
        "status": "Running",
    }


# ========================================
# HEALTH CHECK
# ========================================

@app.get("/api/health")
def health():
    return {"status": "healthy"}


# ========================================
# DATABASE CHECK
# ========================================

@app.get("/api/db-check")
def database_check():
    db = next(get_db())

    try:
        db.execute(text("SELECT 1"))

        return {
            "database": "Connected Successfully",
        }

    except Exception as e:
        return {
            "database": "Connection Failed",
            "error": str(e),
        }

    finally:
        db.close()
