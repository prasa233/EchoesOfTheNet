
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from datetime import datetime


# ========================================
# USER SCHEMAS
# ========================================

class UserRegister(BaseModel):
    username: str = Field(min_length=3, max_length=100)
    email: EmailStr
    password: str = Field(min_length=6)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    email: EmailStr
    is_active: bool
    role: str = "user"

    model_config = ConfigDict(from_attributes=True)


# ========================================
# PHASE 14 - MOVIE SCHEMAS
# ========================================

class MovieCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    poster_url: str | None = None
    video_url: str | None = None
    release_year: int | None = Field(default=None, ge=1888, le=2100)
    language_id: int = Field(gt=0)
    category_id: int = Field(gt=0)
    is_published: bool = False


class MovieRatingCreate(BaseModel):
    rating: int = Field(ge=1, le=5)


class MovieReviewCreate(BaseModel):
    review_text: str = Field(min_length=1, max_length=2000)


class WatchProgressCreate(BaseModel):
    movie_id: int = Field(gt=0)
    progress_seconds: int = Field(ge=0)


class EpisodeProgressCreate(BaseModel):
    episode_id: int = Field(gt=0)
    progress_seconds: int = Field(ge=0)
# ========================================
# PHASE 11.2 - WEB SERIES ADMIN SCHEMAS
# ========================================

class WebSeriesCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    poster_url: str | None = None
    website_url: str | None = None
    video_url: str | None = None
    language_id: int = Field(gt=0)
    category_id: int = Field(gt=0)
    is_published: bool = False
class WebSeriesUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    poster_url: str | None = None
    website_url: str | None = None
    video_url: str | None = None
    language_id: int | None = Field(default=None, gt=0)
    category_id: int | None = Field(default=None, gt=0)
    is_published: bool | None = None

# ========================================
# PHASE 11.2 - ADMIN EPISODE SCHEMAS
# ========================================

class EpisodeCreate(BaseModel):
    series_id: int = Field(gt=0)
    season_number: int = Field(default=1, gt=0)
    episode_number: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    video_url: str | None = None
    duration_seconds: int | None = Field(default=None, ge=0)


class EpisodeUpdate(BaseModel):
    series_id: int | None = Field(default=None, gt=0)
    season_number: int | None = Field(default=None, gt=0)
    episode_number: int | None = Field(default=None, gt=0)
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    video_url: str | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
# ========================================
# NOTIFICATION SCHEMAS
# ========================================

class NotificationCreate(BaseModel):
    title: str
    message: str
    notification_type: str = "general"


class NotificationResponse(BaseModel):
    id: int
    user_id: int
    title: str
    message: str
    notification_type: str
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ========================================
# PHASE 7 - REELS SCHEMAS
# ========================================

class ReelCommentCreate(BaseModel):
    comment_text: str = Field(min_length=1, max_length=1000)


class ReelCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    video_url: str = Field(min_length=1)
    thumbnail_url: str | None = None
    language_id: int | None = Field(default=None, gt=0)
class ReelUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    description: str | None = None
    video_url: str | None = Field(default=None, min_length=1)
    thumbnail_url: str | None = None
    language_id: int | None = Field(default=None, gt=0)


# ========================================
# PHASE 8 - SHORT VIDEOS SCHEMAS
# ========================================

class ShortVideoCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    video_url: str = Field(min_length=1)
    thumbnail_url: str | None = None
    language_id: int | None = Field(default=None, gt=0)
class YouTubeShortVideoImport(BaseModel):
    video_url: str = Field(min_length=1)
    language_id: int | None = Field(default=None, gt=0)
# ========================================
# FORGOT PASSWORD SCHEMAS
# ========================================

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)