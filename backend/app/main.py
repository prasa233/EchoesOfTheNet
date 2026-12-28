
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pathlib import Path
import os
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.routes.notifications import router as notifications_router
from app.database import get_db
from app.auth.routes import router as auth_router
from app.movies.routes import router as movies_router
from app.routes.reels import router as reels_router
from app.routes.short_videos import router as short_videos_router
from app.routes.music import router as music_router
from app.routes.photos import router as photos_router
from app.routes.photo_albums import router as photo_albums_router
from app.routes.slideshow import router as slideshow_router
from app.routes.languages import router as languages_router
from app.routes.subtitles import router as subtitles_router
from app.routes.admin import router as admin_router
from contextlib import asynccontextmanager
from app.services.movie_scheduler import (
    start_movie_scheduler,
    stop_movie_scheduler,
)
@asynccontextmanager
async def lifespan(app: FastAPI):
    start_movie_scheduler()
    try:
        yield
    finally:
        stop_movie_scheduler()


app = FastAPI(
    title="Echoes Of The Net API",
    version="4.0.0",
    lifespan=lifespan
)

@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)

    response.headers["Permissions-Policy"] = (
        "camera=(), microphone=(), geolocation=(), payment=()"
    )

    return response
# ========================================
# PHASE 8 - SHORT VIDEO FILE STORAGE
# ========================================

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
UPLOAD_DIR = BASE_DIR / "uploads" / "short-videos"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads/short-videos",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="short-videos"
)
# ========================================
# PHASE 11 - VIDEO STORAGE
# ========================================

for category in ("movies", "episodes", "reels"):
    video_dir = BASE_DIR / "uploads" / category
    video_dir.mkdir(parents=True, exist_ok=True)

    app.mount(
        f"/uploads/{category}",
        StaticFiles(directory=str(video_dir)),
        name=category
    )
# ========================================
# PHASE 8 - MUSIC FILE STORAGE
# ========================================

MUSIC_DIR = BASE_DIR / "uploads" / "music"

MUSIC_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads/music",
    StaticFiles(directory=str(MUSIC_DIR)),
    name="music"
)
# ========================================
# PHASE 8 - PHOTO FILE STORAGE
# ========================================

PHOTO_DIR = BASE_DIR / "uploads" / "photos"

PHOTO_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads/photos",
    StaticFiles(directory=str(PHOTO_DIR)),
    name="photos"
)
# ========================================
# PHASE 8 - SLIDESHOW FILE STORAGE
# ========================================

SLIDESHOW_DIR = BASE_DIR / "uploads" / "slideshows"

SLIDESHOW_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads/slideshows",
    StaticFiles(directory=str(SLIDESHOW_DIR)),
    name="slideshows"
)
# ========================================
# PHASE 9 - SUBTITLES STATIC FILES
# ========================================

SUBTITLE_DIR = BASE_DIR / "uploads" / "subtitles"

SUBTITLE_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads/subtitles",
    StaticFiles(directory=str(SUBTITLE_DIR)),
    name="subtitles"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router)
app.include_router(movies_router)
app.include_router(notifications_router)
app.include_router(reels_router)
app.include_router(short_videos_router)
app.include_router(music_router)
app.include_router(photos_router)
app.include_router(photo_albums_router)
app.include_router(slideshow_router)
app.include_router(languages_router)
app.include_router(subtitles_router)
app.include_router(admin_router)

@app.get("/")
def home():
    return {
        "project": "Echoes Of The Net",
        "status": "Running"
    }


@app.get("/api/health")
def health():
    return {"status": "healthy"}


@app.get("/api/db-check")
def database_check():

    db = next(get_db())

    try:
        db.execute(text("SELECT 1"))

        return {
            "database": "Connected Successfully"
        }

    except Exception as e:
        return {
            "database": "Connection Failed",
            "error": str(e)
        }

    finally:
        db.close()
