
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.routes.notifications import router as notifications_router
from app.database import get_db
from app.auth.routes import router as auth_router
from app.movies.routes import router as movies_router
from app.routes.reels import router as reels_router

app = FastAPI(
    title="Echoes Of The Net API",
    version="4.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router)
app.include_router(movies_router)
app.include_router(notifications_router)
app.include_router(reels_router)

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
