

from fastapi import FastAPI, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.database import get_db

app = FastAPI(title="Echoes Of The Net API")


@app.get("/")
def home():
    return {
        "message": "Welcome to Echoes Of The Net"
    }


@app.get("/api/db-check")
def database_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))

        return {
            "status": "success",
            "database": "PostgreSQL",
            "connection": "Connected Successfully"
        }

    except Exception as error:
        return {
            "status": "error",
            "message": str(error)
        }
