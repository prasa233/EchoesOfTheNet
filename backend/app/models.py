
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    ForeignKey, DateTime, BigInteger, UniqueConstraint, CheckConstraint
)
from sqlalchemy.sql import func

from app.database import Base


# 1. USERS TABLE
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), unique=True, nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)

    role = Column(
        String(20),
        nullable=False,
        default="user",
        server_default="user"
    )

    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
# 2. LANGUAGES TABLE
class Language(Base):
    __tablename__ = "languages"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    code = Column(String(10), unique=True, nullable=False)


# 3. CATEGORIES TABLE
class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)


# 4. MOVIES TABLE
class Movie(Base):
    __tablename__ = "movies"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    poster_url = Column(Text)
    video_url = Column(Text)
    release_year = Column(Integer)

    language_id = Column(Integer, ForeignKey("languages.id"))
    category_id = Column(Integer, ForeignKey("categories.id"))

    is_published = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


# 5. WEB SERIES TABLE
class WebSeries(Base):
    __tablename__ = "web_series"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    poster_url = Column(Text)
    website_url = Column(Text)
    video_url = Column(Text)

    language_id = Column(Integer, ForeignKey("languages.id"))
    category_id = Column(Integer, ForeignKey("categories.id"))

    is_published = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


# 6. EPISODES TABLE
class Episode(Base):
    __tablename__ = "episodes"

    id = Column(Integer, primary_key=True)
    series_id = Column(Integer, ForeignKey("web_series.id"), nullable=False)

    season_number = Column(Integer, default=1)
    episode_number = Column(Integer, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    video_url = Column(Text)
    duration_seconds = Column(Integer)


# 7. VIDEOS TABLE (REELS + SHORT VIDEOS)
class Video(Base):
    __tablename__ = "videos"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    title = Column(String(255))
    description = Column(Text)
    video_url = Column(Text, nullable=False)
    thumbnail_url = Column(Text)

    language_id = Column(Integer, ForeignKey("languages.id"))
    video_type = Column(String(20), nullable=False)

    views = Column(BigInteger, default=0)
    is_published = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


# 8. WATCH HISTORY TABLE
class WatchHistory(Base):
    __tablename__ = "watch_history"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    movie_id = Column(Integer, ForeignKey("movies.id"))
    episode_id = Column(Integer, ForeignKey("episodes.id"))

    watched_at = Column(DateTime(timezone=True), server_default=func.now())
    progress_seconds = Column(Integer, default=0)

# 9. MOVIE RATINGS
class MovieRating(Base):
    __tablename__ = "movie_ratings"

    id = Column(Integer, primary_key=True, index=True)
    movie_id = Column(Integer, ForeignKey("movies.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    rating = Column(Integer, nullable=False)

# 10. MOVIE REVIEWS
class MovieReview(Base):
    __tablename__ = "movie_reviews"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    movie_id = Column(Integer, ForeignKey("movies.id"), nullable=False)
    review_text = Column(Text, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
# 11. USER WATCHLIST (MY LIST)
class Watchlist(Base):
    __tablename__ = "watchlists"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    movie_id = Column(
        Integer,
        ForeignKey("movies.id"),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "movie_id",
            name="unique_user_movie_watchlist"
        ),
    )

# 12. USER NOTIFICATIONS
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)

    notification_type = Column(
        String(50),
        default="general"
    )

    is_read = Column(Boolean, default=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

# ========================================
# PHASE 7 - REELS LIKES
# ========================================

class ReelLike(Base):
    __tablename__ = "reel_likes"

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(
        Integer, ForeignKey("videos.id"), nullable=False
    )
    user_id = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )
    created_at = Column(
        DateTime(timezone=True), server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "video_id",
            "user_id",
            name="unique_reel_like"
        ),
    )


# ========================================
# PHASE 7 - REELS COMMENTS
# ========================================

class ReelComment(Base):
    __tablename__ = "reel_comments"

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(
        Integer, ForeignKey("videos.id"), nullable=False
    )
    user_id = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )
    comment_text = Column(Text, nullable=False)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now()
    )


# ========================================
# PHASE 7 - REELS SHARES
# ========================================

class ReelShare(Base):
    __tablename__ = "reel_shares"

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(
        Integer, ForeignKey("videos.id"), nullable=False
    )
    user_id = Column(
        Integer, ForeignKey("users.id"), nullable=False
    )
    created_at = Column(
        DateTime(timezone=True), server_default=func.now()
    )

# ========================================
# PHASE 8 - MUSIC LIBRARY
# ========================================

class Music(Base):
    __tablename__ = "music"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    title = Column(String(255), nullable=False)
    artist = Column(String(255))
    description = Column(Text)

    audio_url = Column(Text, nullable=False)

    language_id = Column(
        Integer,
        ForeignKey("languages.id")
    )

    music_type = Column(
        String(30),
        default="song",
        nullable=False
    )
    category = Column(
    String(30),
    nullable=False,
    default="other",
    server_default="other"
)

    duration_seconds = Column(Integer, default=0)

    is_published = Column(Boolean, default=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
# ========================================
# PHASE 8 - PHOTO LIBRARY
# ========================================

class Photo(Base):
    __tablename__ = "photos"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    title = Column(String(255), nullable=False)
    description = Column(Text)

    image_url = Column(Text, nullable=False)

    album_id = Column(
        Integer,
        ForeignKey("photo_albums.id")
    )

    is_published = Column(Boolean, default=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
# ========================================
# PHASE 8 - PHOTO ALBUMS
# ========================================

class PhotoAlbum(Base):
    __tablename__ = "photo_albums"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    name = Column(String(255), nullable=False)
    description = Column(Text)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
# ========================================
# PHASE 9 - SUBTITLES
# ========================================

class Subtitle(Base):
    __tablename__ = "subtitles"

    id = Column(Integer, primary_key=True, index=True)

    content_type = Column(String(20), nullable=False)
    content_id = Column(Integer, nullable=False)

    language_id = Column(
        Integer,
        ForeignKey("languages.id"),
        nullable=False
    )

    subtitle_url = Column(Text, nullable=False)
    format = Column(String(10), default="vtt")

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

# ========================================
# PHASE 13 - EXTERNAL MOVIE METADATA
# ========================================

class MovieExternalMetadata(Base):
    __tablename__ = "movie_external_metadata"

    id = Column(Integer, primary_key=True, index=True)

    movie_id = Column(
        Integer,
        ForeignKey("movies.id"),
        nullable=False
    )

    provider = Column(
        String(50),
        nullable=False,
        default="omdb"
    )

    external_id = Column(
        String(100),
        nullable=False
    )

    last_synced_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "provider",
            "external_id",
            name="uq_movie_external_provider_id"
        ),
        UniqueConstraint(
            "provider",
            "movie_id",
            name="uq_movie_external_provider_movie"
        ),
    )
# ========================================
# PHASE 13 - AUTOMATIC MOVIE SYNC SETTINGS
# ========================================

class ContentSyncSettings(Base):
    __tablename__ = "content_sync_settings"

    id = Column(Integer, primary_key=True, default=1)

    content_type = Column(
        String(30),
        nullable=False,
        default="movies"
    )

    interval_hours = Column(
        Integer,
        nullable=False,
        default=1
    )

    is_enabled = Column(
        Boolean,
        nullable=False,
        default=False
    )

    last_synced_at = Column(DateTime(timezone=True))

    next_sync_at = Column(DateTime(timezone=True))

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now()
    )

    __table_args__ = (
        CheckConstraint(
            "interval_hours IN (1, 2, 3)",
            name="ck_content_sync_interval"
        ),
        CheckConstraint(
            "id = 1",
            name="ck_content_sync_singleton"
        ),
    )

# ========================================
# PHASE 8 - SPOTIFY MUSIC CATALOGUE
# ========================================

class MusicCatalog(Base):
    __tablename__ = "music_catalog"

    id = Column(Integer, primary_key=True, index=True)

    provider = Column(
        String(30),
        nullable=False,
        default="spotify"
    )

    external_id = Column(
        String(150),
        nullable=False,
        unique=True,
        index=True
    )

    title = Column(String(255), nullable=False)
    artist = Column(String(500))
    album = Column(String(255))
    artwork_url = Column(Text)
    external_url = Column(Text, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# ========================================
# SHARED CONTENT REVIEWS AND COMMENTS
# ========================================
class ContentFeedback(Base):
    __tablename__ = "content_feedback"

    id = Column(Integer, primary_key=True, index=True)
    content_type = Column(String(20), nullable=False, index=True)
    content_id = Column(Integer, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    kind = Column(String(10), nullable=False, default="comment")
    rating = Column(Integer)
    body = Column(Text, nullable=False)
    is_hidden = Column(Boolean, nullable=False, default=False, server_default="false")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
