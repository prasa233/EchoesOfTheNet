
import os
import requests
from dotenv import load_dotenv

load_dotenv()

OMDB_API_URL = "https://www.omdbapi.com/"


def search_movie(title: str, year: int | None = None):
    """Fetch movie metadata from OMDb."""

    api_key = os.getenv("OMDB_API_KEY")

    if not api_key:
        raise RuntimeError("OMDB_API_KEY is not configured.")

    params = {
        "apikey": api_key,
        "t": title,
        "type": "movie",
        "plot": "full",
    }

    if year:
        params["y"] = year

    try:
        response = requests.get(
            OMDB_API_URL,
            params=params,
            timeout=15,
        )
        response.raise_for_status()
        data = response.json()

    except requests.RequestException:
        raise RuntimeError("Unable to connect to OMDb API.")

    if data.get("Response") != "True":
        raise ValueError(data.get("Error", "Movie not found."))

    return {
        "imdb_id": data.get("imdbID"),
        "title": data.get("Title"),
        "year": data.get("Year"),
        "description": data.get("Plot"),
        "poster_url": data.get("Poster"),
        "genre": data.get("Genre"),
        "language": data.get("Language"),
        "imdb_rating": data.get("imdbRating"),
        "runtime": data.get("Runtime"),
    }
def get_movie_by_imdb_id(imdb_id: str):
    """Fetch updated movie metadata using IMDb ID."""

    api_key = os.getenv("OMDB_API_KEY")

    if not api_key:
        raise RuntimeError("OMDB_API_KEY is not configured.")

    params = {
        "apikey": api_key,
        "i": imdb_id,
        "plot": "full",
    }

    try:
        response = requests.get(
            OMDB_API_URL,
            params=params,
            timeout=15,
        )
        response.raise_for_status()
        data = response.json()

    except requests.RequestException:
        raise RuntimeError("Unable to connect to OMDb API.")

    if data.get("Response") != "True":
        raise ValueError(data.get("Error", "Movie not found."))

    return {
        "imdb_id": data.get("imdbID"),
        "title": data.get("Title"),
        "year": data.get("Year"),
        "description": data.get("Plot"),
        "poster_url": data.get("Poster"),
        "genre": data.get("Genre"),
        "language": data.get("Language"),
        "imdb_rating": data.get("imdbRating"),
        "runtime": data.get("Runtime"),
    }