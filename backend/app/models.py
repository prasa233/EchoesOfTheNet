
from sqlalchemy import (
    Column, Integer, String, Text, Boolean,
    ForeignKey, DateTime, BigInteger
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
