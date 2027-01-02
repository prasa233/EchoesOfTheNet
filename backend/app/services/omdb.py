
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


# Offline cinematic fallback poster: no API key, paid service, or external image host.
def create_cinematic_poster(title: str, media_type: str = "movie", year: int | None = None):
    """Create a branded SVG poster data URL when no reusable real poster is found."""
    import base64
    from html import escape
    import re

    clean_title = re.sub(r"\\s+", " ", (title or "").strip()) or "Untitled"
    words = clean_title.split(" ")
    lines = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) > 17 and current:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    lines = lines[:3]
    title_markup = "".join(
        f'<tspan x="50%" dy="{0 if index == 0 else 62}">{escape(line)}</tspan>'
        for index, line in enumerate(lines)
    )
    kind = "ORIGINAL SERIES" if media_type == "series" else "ORIGINAL FILM"
    year_text = str(year) if year else "ECHOES ORIGINAL"
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#101b3c"/><stop offset=".52" stop-color="#321d4c"/><stop offset="1" stop-color="#090912"/></linearGradient>
        <radialGradient id="glow"><stop offset="0" stop-color="#ff3158" stop-opacity=".65"/><stop offset="1" stop-color="#ff3158" stop-opacity="0"/></radialGradient>
        <linearGradient id="line" x1="0" x2="1"><stop stop-color="#ff3158"/><stop offset="1" stop-color="#4da8ff"/></linearGradient>
      </defs>
      <rect width="600" height="900" fill="url(#bg)"/>
      <circle cx="470" cy="260" r="310" fill="url(#glow)"/>
      <path d="M0 620 L600 330 M0 740 L600 450 M0 860 L600 570" stroke="#ffffff" stroke-opacity=".08" stroke-width="2"/>
      <rect x="35" y="35" width="530" height="830" rx="18" fill="none" stroke="#ffffff" stroke-opacity=".25" stroke-width="2"/>
      <text x="55" y="95" fill="#ffffff" font-family="Arial,sans-serif" font-size="19" font-weight="700" letter-spacing="5">ECHOES OF THE NET</text>
      <rect x="55" y="120" width="130" height="5" rx="2" fill="url(#line)"/>
      <text x="300" y="425" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="52" font-weight="900" letter-spacing="1">{title_markup}</text>
      <text x="300" y="660" text-anchor="middle" fill="#ff7890" font-family="Arial,sans-serif" font-size="18" font-weight="700" letter-spacing="6">{escape(kind)}</text>
      <text x="300" y="710" text-anchor="middle" fill="#d8d8e8" font-family="Arial,sans-serif" font-size="17" letter-spacing="4">{escape(year_text)}</text>
      <rect x="55" y="790" width="490" height="2" fill="#ffffff" fill-opacity=".25"/>
      <text x="300" y="825" text-anchor="middle" fill="#aeb4cc" font-family="Arial,sans-serif" font-size="13" letter-spacing="3">ONE WORLD. INFINITE STORIES.</text>
    </svg>'''
    encoded = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{encoded}"
