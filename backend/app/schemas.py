

from pydantic import BaseModel, EmailStr, Field, ConfigDict


# USER REGISTRATION
class UserRegister(BaseModel):
    username: str = Field(min_length=3, max_length=100)
    email: EmailStr
    password: str = Field(min_length=6)


# USER LOGIN
class UserLogin(BaseModel):
    email: EmailStr
    password: str


# USER RESPONSE
class UserResponse(BaseModel):
    id: int
    username: str
    email: EmailStr
    is_active: bool

    model_config = ConfigDict(from_attributes=True)
