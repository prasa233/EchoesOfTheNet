"""Import freely reusable feature films from Internet Archive.

Only CC0 and Creative Commons Public Domain Mark items are eligible.
Videos are streamed from the original Archive URL; this app does not copy them.
"""
from datetime import datetime
from urllib.parse import quote

import requests

from app.models import Movie, MovieExternalMetadata, Language


SEARCH_URL = "https://archive.org/advancedsearch.php"
METADATA_URL = "https://archive.org/metadata/{}"
USER_AGENT = "EchoesOfTheNet/1.0 (free public-domain movie catalogue)"
MAX_IMPORT_PER_RUN = 8

# Restrict automatic publication to public-domain / CC0 declarations.
ALLOWED_LICENSE_MARKERS = (
    "creativecommons.org/publicdomain/mark/1.0",
    "creativecommons.org/publicdomain/zero/1.0",
)


def _first(value):
    if isinstance(value, list):
        return value[0] if value else ""
    return value or ""


def _is_allowed_license(value):
    license_url = str(_first(value)).strip().lower()
    return any(marker in license_url for marker in ALLOWED_LICENSE_MARKERS)


def _year(value):
    text = str(_first(value) or "")
    return int(text[:4]) if len(text) >= 4 and text[:4].isdigit() else None


def _language_id(db, value):
    language = str(_first(value) or "").strip().lower()
    if not language:
        return None

    # Archive language values are often ISO codes (eng, spa, fra, etc.).
    found = db.query(Language).filter(Language.code.ilike(language)).first()
    if found:
        return found.id

    found = db.query(Language).filter(Language.name.ilike(language)).first()
    return found.id if found else None


def _stream_file(files):
    candidates = []
    for item in files or []:
        name = str(item.get("name") or "")
        fmt = str(item.get("format") or "").lower()
        if not name.lower().endswith(".mp4"):
            continue
        if item.get("private") == "true" or item.get("private") is True:
            continue
        if "metadata" in name.lower() or name.lower().endswith("_thumb.mp4"):
            continue
        # Prefer Archive-generated MPEG4 derivatives suitable for browser playback.
        score = 0 if "mpeg4" in fmt or "h.264" in fmt else 1
        try:
            size = int(item.get("size") or 0)
        except (TypeError, ValueError):
            size = 0
        candidates.append((score, size, name))

    if not candidates:
        return None
    candidates.sort(key=lambda row: (row[0], row[1] if row[1] else 10**18))
    return candidates[0][2]


def import_free_movies(db, limit=MAX_IMPORT_PER_RUN):
    """Find and publish only verified CC0/Public Domain Archive films."""
    limit = max(1, min(int(limit), MAX_IMPORT_PER_RUN))
    result = {
        "source": "Internet Archive",
        "checked": 0,
        "imported": 0,
        "skipped": 0,
        "errors": [],
        "published": [],
    }
    query = (
        'mediatype:movies AND '
        '(licenseurl:*publicdomain* OR licenseurl:*zero/1.0*)'
    )
    params = [
        ("q", query),
        ("fl[]", "identifier"),
        ("fl[]", "title"),
        ("fl[]", "licenseurl"),
        ("rows", str(limit * 4)),
        ("page", "1"),
        ("output", "json"),
        ("sort[]", "downloads desc"),
    ]

    try:
        response = requests.get(
            SEARCH_URL,
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=25,
        )
        response.raise_for_status()
        docs = response.json().get("response", {}).get("docs", [])
    except (requests.RequestException, ValueError) as exc:
        result["errors"].append(f"Internet Archive search failed: {exc}")
        return result

    for doc in docs:
        if result["imported"] >= limit:
            break

        identifier = str(doc.get("identifier") or "").strip()
        title = str(_first(doc.get("title")) or "").strip()
        if not identifier or not title:
            result["skipped"] += 1
            continue

        result["checked"] += 1
        existing = (
            db.query(MovieExternalMetadata)
            .filter(
                MovieExternalMetadata.provider == "internet_archive",
                MovieExternalMetadata.external_id == identifier,
            )
            .first()
        )
        if existing:
            result["skipped"] += 1
            continue

        try:
            item_response = requests.get(
                METADATA_URL.format(quote(identifier, safe="")),
                headers={"User-Agent": USER_AGENT},
                timeout=25,
            )
            item_response.raise_for_status()
            item = item_response.json()
            metadata = item.get("metadata") or {}

            if str(_first(metadata.get("mediatype"))).lower() != "movies":
                result["skipped"] += 1
                continue

            license_url = _first(metadata.get("licenseurl"))
            if not _is_allowed_license(license_url):
                result["skipped"] += 1
                continue

            # Rights statements that contradict or qualify the licence are not auto-published.
            rights = str(_first(metadata.get("rights")) or "").strip().lower()
            if any(word in rights for word in ("all rights reserved", "permission required", "copyrighted")):
                result["skipped"] += 1
                continue

            filename = _stream_file(item.get("files"))
            if not filename:
                result["skipped"] += 1
                continue

            year = _year(metadata.get("year") or metadata.get("date"))
            description = str(_first(metadata.get("description")) or "").strip()
            if len(description) > 1800:
                description = description[:1800].rsplit(" ", 1)[0] + "…"

            archive_page = f"https://archive.org/details/{quote(identifier, safe='')}"
            video_url = (
                f"https://archive.org/download/{quote(identifier, safe='')}/"
                f"{quote(filename, safe='/')}"
            )
            poster_url = f"https://archive.org/services/img/{quote(identifier, safe='')}"
            attribution = (
                f"\n\nSource: Internet Archive ({archive_page})"
                f"\nLicence: {license_url}"
            )
            movie = Movie(
                title=title[:255],
                description=(description + attribution).strip(),
                poster_url=poster_url,
                video_url=video_url,
                release_year=year,
                language_id=_language_id(db, metadata.get("language")),
                category_id=None,
                is_published=True,
            )
            db.add(movie)
            db.flush()
            db.add(MovieExternalMetadata(
                movie_id=movie.id,
                provider="internet_archive",
                external_id=identifier,
                last_synced_at=datetime.utcnow(),
            ))
            db.flush()

            result["imported"] += 1
            result["published"].append({
                "id": movie.id,
                "title": movie.title,
                "year": movie.release_year,
                "source_url": archive_page,
                "license_url": license_url,
            })
        except (requests.RequestException, ValueError, TypeError) as exc:
            result["skipped"] += 1
            result["errors"].append(f"{identifier}: {exc}")
        except Exception as exc:
            # Keep one malformed Archive item from aborting the whole import.
            result["skipped"] += 1
            result["errors"].append(f"{identifier}: {exc}")
            db.rollback()
            # Restore already-imported entries from this run after a per-item rollback.
            for published in result["published"]:
                existing_movie = db.query(Movie).filter(Movie.id == published["id"]).first()
                if existing_movie is None:
                    result["published"].remove(published)
                    result["imported"] = max(0, result["imported"] - 1)

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    return result
