
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from jose import jwt, JWTError

from app.database import get_db
from app.models import User
from app.schemas import UserRegister, UserLogin, UserResponse
from app.auth.security import (
    hash_password,
    verify_password,
    create_access_token,
    SECRET_KEY,
    ALGORITHM
)

router = APIRouter(
    prefix="/api/auth",
    tags=["Authentication"]
)

security = HTTPBearer()


# 1. REGISTER
@router.post("/register", response_model=UserResponse)
def register(
    data: UserRegister,
    db: Session = Depends(get_db)
):
    email = str(data.email).lower().strip()
    username = data.username.strip()

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "Email already exists")

    if db.query(User).filter(User.username == username).first():
        raise HTTPException(409, "Username already exists")

    user = User(
        username=username,
        email=email,
        password_hash=hash_password(data.password)
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return user


# 2. LOGIN - JSON
@router.post("/login")
def login(
    data: UserLogin,
    db: Session = Depends(get_db)
):
    email = str(data.email).lower().strip()

    user = db.query(User).filter(
        User.email == email
    ).first()

    if not user or not verify_password(
        data.password,
        user.password_hash
    ):
        raise HTTPException(401, "Invalid email or password")

    if not user.is_active:
        raise HTTPException(403, "Account inactive")

    token = create_access_token(user.id)

    return {
        "access_token": token,
        "token_type": "bearer",
        "message": "Login successful"
    }


# 3. CURRENT USER
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    token = credentials.credentials

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = int(payload["sub"])

    except (JWTError, KeyError, TypeError, ValueError):
        raise HTTPException(401, "Invalid or expired token")

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user or not user.is_active:
        raise HTTPException(401, "User not found or inactive")

    return user

# ADMIN ONLY ACCESS
def get_current_admin(
    user: User = Depends(get_current_user)
):
    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    return user
# 4. PROFILE
@router.get("/me", response_model=UserResponse)
def profile(
    user: User = Depends(get_current_user)
):
    return user


# 5. LOGOUT
@router.post("/logout")
def logout(
    user: User = Depends(get_current_user)
):
    return {
        "message": "Logout successful. Remove token on client."
    }
