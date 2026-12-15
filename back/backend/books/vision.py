"""Visual book cover identification via Vision LLM, OCR, and catalog/OpenLibrary matching."""

from __future__ import annotations

import base64
import io
import json
import os
import re
from typing import Any, Dict, Iterable, List, Optional, Tuple

import requests
from fuzzywuzzy import fuzz


def decode_image_payload(image_bytes: Optional[bytes] = None, image_base64: Optional[str] = None) -> bytes:
    """Normalize uploaded image bytes or base64 data-URI string into raw bytes."""
    if image_bytes:
        return image_bytes
    if image_base64:
        payload = image_base64.strip()
        if "," in payload and payload.startswith("data:"):
            payload = payload.split(",", 1)[1]
        return base64.b64decode(payload)
    raise ValueError("No image data provided")


def _extract_via_vision_llm(raw_bytes: bytes) -> Optional[Tuple[str, str]]:
    """Use an OpenAI-compatible Vision endpoint (e.g., LM Studio / OpenAI) if configured."""
    vision_url = os.environ.get("VISION_LLM_URL")
    if not vision_url:
        return None
    b64 = base64.b64encode(raw_bytes).decode("ascii")
    headers = {"Content-Type": "application/json"}
    api_key = os.environ.get("VISION_LLM_API_KEY") or os.environ.get("OPENAI_API_KEY")
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    payload = {
        "model": os.environ.get("VISION_LLM_MODEL", "gpt-4o-mini"),
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": 'Identify the book title and author from this cover image. Reply strictly as JSON: {"title": "...", "author": "..."}',
                    },
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{b64}"},
                    },
                ],
            }
        ],
        "max_tokens": 120,
    }
    try:
        resp = requests.post(vision_url, headers=headers, json=payload, timeout=12)
        if resp.status_code != 200:
            return None
        content = resp.json()["choices"][0]["message"]["content"]
        m = re.search(r"\{.*\}", content, re.DOTALL)
        if not m:
            return None
        data = json.loads(m.group(0))
        title = str(data.get("title") or "").strip()
        author = str(data.get("author") or "").strip()
        if title:
            return title, author
    except Exception:
        return None
    return None


def _extract_via_ocr(raw_bytes: bytes) -> str:
    """Extract text from cover image using Pillow + pytesseract if installed."""
    try:
        from PIL import Image
        import pytesseract

        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        return pytesseract.image_to_string(img).strip()
    except Exception:
        return ""


def _lookup_openlibrary(query: str) -> Optional[Tuple[str, str]]:
    """Fallback lookup on OpenLibrary public search API."""
    if not query or len(query.strip()) < 3:
        return None
    try:
        resp = requests.get(
            "https://openlibrary.org/search.json",
            params={"q": query.strip(), "limit": 1},
            timeout=5,
        )
        if resp.status_code != 200:
            return None
        docs = resp.json().get("docs") or []
        if not docs:
            return None
        top = docs[0]
        title = str(top.get("title") or "").strip()
        authors = top.get("author_name") or []
        author = str(authors[0]).strip() if authors else ""
        if title:
            return title, author
    except Exception:
        return None
    return None


def identify_book_from_image(
    raw_bytes: bytes,
    books: Iterable,
    hint_text: str = "",
) -> Dict[str, Any]:
    """Identify book title & author from a cover image and match local library books."""
    book_list = list(books)
    detected_title = ""
    detected_author = ""
    method = "hint"
    extracted_text = hint_text.strip()

    vision_res = _extract_via_vision_llm(raw_bytes)
    if vision_res:
        detected_title, detected_author = vision_res
        method = "vision_llm"
    else:
        ocr_text = _extract_via_ocr(raw_bytes)
        if ocr_text:
            extracted_text = f"{ocr_text} {extracted_text}".strip()
            method = "ocr"

    search_phrase = detected_title or extracted_text
    if search_phrase and not detected_title:
        ol_res = _lookup_openlibrary(search_phrase[:120])
        if ol_res:
            detected_title, detected_author = ol_res
            method = f"{method}+openlibrary"

    # Match against local Book catalog
    matches = []
    query_for_match = f"{detected_title} {detected_author} {extracted_text}".strip().lower()
    if query_for_match:
        scored = []
        for b in book_list:
            score = max(
                fuzz.partial_ratio(query_for_match, b.title.lower()),
                fuzz.token_set_ratio(query_for_match, f"{b.title} {b.author}".lower()),
            )
            if score >= 55:
                scored.append((score, b))
        scored.sort(key=lambda item: item[0], reverse=True)
        matches = [b for _, b in scored[:6]]

        if not detected_title and matches:
            detected_title = matches[0].title
            detected_author = matches[0].author
            method = "catalog_fuzzy"

    return {
        "detected_title": detected_title or None,
        "detected_author": detected_author or None,
        "method": method,
        "extracted_text": extracted_text[:300] if extracted_text else None,
        "matched_books": matches,
    }
