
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

# Free poster lookup using Wikimedia Commons (no API key or paid subscription).
def find_free_poster(title: str, media_type: str = "movie", year: int | None = None):
    """Return a reusable Wikimedia Commons thumbnail URL, or None."""
    title = (title or "").strip()
    if not title:
        return None

    import re

    label = "film poster" if media_type == "movie" else "television series poster"
    search_terms = f'"{title}" {label}'
    if year:
        search_terms += f" {year}"

    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": search_terms,
        "gsrnamespace": 6,
        "gsrlimit": 8,
        "prop": "imageinfo",
        "iiprop": "url|extmetadata",
        "iiurlwidth": 500,
        "format": "json",
    }
    headers = {"User-Agent": "EchoesOfTheNet/1.0 (poster lookup)"}
    try:
        response = requests.get(
            "https://commons.wikimedia.org/w/api.php",
            params=params,
            headers=headers,
            timeout=5,
        )
        response.raise_for_status()
        pages = response.json().get("query", {}).get("pages", {})
    except (requests.RequestException, ValueError, TypeError):
        return None

    title_words = {
        word.lower() for word in re.findall(r"[a-zA-Z0-9]+", title)
        if len(word) > 2
    }
    for page in pages.values():
        info = (page.get("imageinfo") or [{}])[0]
        metadata = info.get("extmetadata") or {}
        license_name = metadata.get("LicenseShortName", {}).get("value", "")
        normalized_license = license_name.strip().lower()
        # Use only public-domain / CC0 media so no attribution workflow is needed.
        if "public domain" not in normalized_license and "cc0" not in normalized_license:
            continue
        file_name = page.get("title", "").lower()
        if not any(word in file_name for word in title_words):
            continue
        image_url = info.get("thumburl") or info.get("url")
        if image_url and image_url.startswith("https://upload.wikimedia.org/"):
            return image_url
    return None
