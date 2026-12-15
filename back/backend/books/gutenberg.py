"""Integration with Gutendex / Project Gutenberg for free public-domain books."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

GUTENDEX_API = "https://gutendex.com/books/"
CACHE_DIR = Path(__file__).resolve().parent.parent / "book_text_cache"


def _pick_text_url(formats: Dict[str, str]) -> Optional[str]:
    for key in (
        "text/plain; charset=utf-8",
        "text/plain; charset=us-ascii",
        "text/plain",
    ):
        if key in formats:
            return formats[key]
    for k, v in formats.items():
        if k.startswith("text/plain") and not v.endswith(".zip"):
            return v
    return None


def search_free_books(query: str = "", page: int = 1) -> List[Dict[str, Any]]:
    """Search Project Gutenberg via Gutendex API."""
    params: Dict[str, Any] = {"page": page}
    if query.strip():
        params["search"] = query.strip()

    resp = requests.get(GUTENDEX_API, params=params, timeout=10)
    resp.raise_for_status()
    data = resp.json()

    items: List[Dict[str, Any]] = []
    for raw in data.get("results", []):
        formats = raw.get("formats") or {}
        text_url = _pick_text_url(formats)
        authors = raw.get("authors") or []
        author_name = authors[0].get("name", "Unknown Author") if authors else "Unknown Author"
        subjects = raw.get("subjects") or []
        gid = raw.get("id")
        items.append(
            {
                "gutenberg_id": gid,
                "title": raw.get("title") or "Untitled",
                "author": author_name,
                "subjects": subjects[:4],
                "description": "; ".join(subjects[:5]) or "Public domain classic from Project Gutenberg.",
                "image_url": formats.get("image/jpeg"),
                "url": f"https://www.gutenberg.org/ebooks/{gid}",
                "text_url": text_url,
                "download_count": raw.get("download_count", 0),
            }
        )
    return items


def _strip_gutenberg_boilerplate(text: str) -> str:
    start_m = re.search(r"\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.IGNORECASE)
    if start_m:
        text = text[start_m.end():]
    end_m = re.search(r"\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*", text, re.IGNORECASE)
    if end_m:
        text = text[:end_m.start()]
    return text.strip()


def paginate_text(text: str, chars_per_page: int = 1100, max_pages: int = 250) -> List[str]:
    """Split book text into clean paragraph/word-boundary pages for the 3D reader."""
    clean = re.sub(r"\r\n", "\n", text).strip()
    if not clean:
        return ["No readable text available for this title."]

    pages: List[str] = []
    idx = 0
    total = len(clean)
    while idx < total and len(pages) < max_pages:
        end = min(total, idx + chars_per_page)
        if end < total:
            # Prefer breaking on paragraph or space
            para_break = clean.rfind("\n\n", idx + int(chars_per_page * 0.55), end)
            if para_break != -1:
                end = para_break + 2
            else:
                space_break = clean.rfind(" ", idx + int(chars_per_page * 0.65), end)
                if space_break != -1:
                    end = space_break + 1
        chunk = clean[idx:end].strip()
        if chunk:
            pages.append(chunk)
        idx = end
    return pages or ["No readable text available."]


def fetch_gutenberg_text(gutenberg_id: int, text_url: Optional[str] = None) -> str:
    """Fetch and cache plain text for a Project Gutenberg book."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / f"{gutenberg_id}.txt"
    if cache_file.exists():
        return cache_file.read_text(encoding="utf-8", errors="ignore")

    candidate_urls = [u for u in (text_url,) if u] + [
        f"https://www.gutenberg.org/cache/epub/{gutenberg_id}/pg{gutenberg_id}.txt",
        f"https://www.gutenberg.org/files/{gutenberg_id}/{gutenberg_id}-0.txt",
        f"https://www.gutenberg.org/files/{gutenberg_id}/{gutenberg_id}.txt",
    ]
    for url in candidate_urls:
        try:
            resp = requests.get(url, timeout=12)
            if resp.status_code == 200 and len(resp.text) > 200:
                cleaned = _strip_gutenberg_boilerplate(resp.text)
                cache_file.write_text(cleaned, encoding="utf-8")
                return cleaned
        except Exception:
            continue
    return ""
