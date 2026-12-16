
from pydantic import BaseModel, EmailStr, Field, ConfigDict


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

    model_config = ConfigDict(from_attributes=True)


class MovieRatingCreate(BaseModel):
    rating: int = Field(ge=1, le=5)


class MovieReviewCreate(BaseModel):
    review_text: str = Field(
        min_length=1,
        max_length=2000
    )

class WatchProgressCreate(BaseModel):
    movie_id: int = Field(gt=0)
    progress_seconds: int = Field(ge=0)
    
class EpisodeProgressCreate(BaseModel):
    episode_id: int = Field(gt=0)
    progress_seconds: int = Field(ge=0)