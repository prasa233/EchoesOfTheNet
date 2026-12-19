
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pathlib import Path
from uuid import uuid4
import subprocess
import shutil

from app.database import get_db
from app.models import Video, Photo, Music
from app.auth.routes import get_current_user

router = APIRouter(
    prefix="/api/slideshows",
    tags=["Slideshows"]
)

BASE_DIR = Path(__file__).resolve().parents[2]

PHOTO_DIR = BASE_DIR / "uploads" / "photos"
MUSIC_DIR = BASE_DIR / "uploads" / "music"
SLIDESHOW_DIR = BASE_DIR / "uploads" / "slideshows"

SLIDESHOW_DIR.mkdir(parents=True, exist_ok=True)


def get_local_file(url: str, folder: Path) -> Path:
    filename = Path(url).name
    file_path = (folder / filename).resolve()

    if file_path.parent != folder.resolve():
        raise HTTPException(
            status_code=400,
            detail="Invalid media file path"
        )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Media file not found on server"
        )

    return file_path


@router.post("/create")
def create_slideshow(
    photo_ids: list[int],
    music_id: int,
    title: str = "My Slideshow",
    seconds_per_photo: int = 3,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    if not 2 <= len(photo_ids) <= 100:
        raise HTTPException(
            status_code=400,
            detail="Select between 2 and 100 photos"
        )

    if len(set(photo_ids)) != len(photo_ids):
        raise HTTPException(
            status_code=400,
            detail="Duplicate photo IDs are not allowed"
        )

    if not 1 <= seconds_per_photo <= 15:
        raise HTTPException(
            status_code=400,
            detail="seconds_per_photo must be between 1 and 15"
        )

    ffmpeg = shutil.which("ffmpeg")

    if not ffmpeg:
        raise HTTPException(
            status_code=500,
            detail="FFmpeg is not installed or not available in PATH"
        )

    photos = db.query(Photo).filter(
        Photo.id.in_(photo_ids),
        Photo.user_id == current_user.id,
        Photo.is_published == True
    ).all()

    photo_map = {photo.id: photo for photo in photos}

    if len(photo_map) != len(photo_ids):
        raise HTTPException(
            status_code=404,
            detail="One or more photos were not found or do not belong to you"
        )

    ordered_photos = [photo_map[photo_id] for photo_id in photo_ids]

    music = db.query(Music).filter(
        Music.id == music_id,
        Music.user_id == current_user.id,
        Music.is_published == True
    ).first()

    if not music:
        raise HTTPException(
            status_code=404,
            detail="Music not found or does not belong to you"
        )

    try:
        photo_files = [
            get_local_file(photo.image_url, PHOTO_DIR)
            for photo in ordered_photos
        ]

        audio_file = get_local_file(
            music.audio_url,
            MUSIC_DIR
        )

    except HTTPException:
        raise

    filename = f"{uuid4().hex}.mp4"
    output_file = SLIDESHOW_DIR / filename
    concat_file = SLIDESHOW_DIR / f"{uuid4().hex}.txt"

    total_duration = len(photo_files) * seconds_per_photo

    try:
        with concat_file.open(
            "w",
            encoding="utf-8"
        ) as file:

            for photo_file in photo_files:
                safe_path = photo_file.as_posix().replace("'", "'\\''")

                file.write(
                    f"file '{safe_path}'\n"
                )

                file.write(
                    f"duration {seconds_per_photo}\n"
                )

            # Repeat final image so its duration is preserved.
            safe_path = photo_files[-1].as_posix().replace(
                "'", "'\\''"
            )

            file.write(
                f"file '{safe_path}'\n"
            )

        command = [
            ffmpeg,
            "-y",
            "-f", "concat",
            "-safe", "0",
            "-i", str(concat_file),
            "-stream_loop", "-1",
            "-i", str(audio_file),
            "-t", str(total_duration),
            "-vf",
            (
                "scale=1080:1920:"
                "force_original_aspect_ratio=decrease,"
                "pad=1080:1920:(ow-iw)/2:(oh-ih)/2,"
                "setsar=1,format=yuv420p"
            ),
            "-r", "30",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "128k",
            "-movflags", "+faststart",
            str(output_file)
        ]

        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=300
        )

        if result.returncode != 0:
            raise RuntimeError("FFmpeg video generation failed")

        if not output_file.exists() or output_file.stat().st_size == 0:
            raise RuntimeError("Generated slideshow file is empty")

        video = Video(
            user_id=current_user.id,
            title=title,
            description="Photo slideshow with background music",
            video_url=f"/uploads/slideshows/{filename}",
            language_id=music.language_id,
            video_type="slideshow",
            is_published=True
        )

        db.add(video)
        db.commit()
        db.refresh(video)

        return {
            "message": "Slideshow created successfully",
            "video_id": video.id,
            "title": video.title,
            "video_url": video.video_url,
            "language_id": video.language_id,
            "duration_seconds": total_duration
        }

    except subprocess.TimeoutExpired:
        db.rollback()

        if output_file.exists():
            output_file.unlink()

        raise HTTPException(
            status_code=504,
            detail="Slideshow generation timed out"
        )

    except Exception:
        db.rollback()

        if output_file.exists():
            output_file.unlink()

        raise HTTPException(
            status_code=500,
            detail="Slideshow generation failed"
        )

    finally:
        if concat_file.exists():
            concat_file.unlink()
