from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Dict, Iterable, List, Optional

import chromadb
from sentence_transformers import SentenceTransformer

# Lazy-loaded embedding model and persistent ChromaDB client
_model: Optional[SentenceTransformer] = None
_collection = None

CHROMA_DIR = Path(os.environ.get("CHROMA_PERSIST_DIR", Path(__file__).resolve().parent.parent / "chroma_db"))


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model


def _get_collection():
    global _collection
    if _collection is None:
        CHROMA_DIR.mkdir(parents=True, exist_ok=True)
        client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        _collection = client.get_or_create_collection(name="books")
    return _collection


def _chunk_text(text: str, max_chars: int = 350, overlap: int = 60) -> List[str]:
    """Split text into word-boundary-aware overlapping chunks."""
    words = text.split()
    if not words:
        return []
    chunks: List[str] = []
    current: List[str] = []
    length = 0
    for word in words:
        if length + len(word) + 1 > max_chars and current:
            chunks.append(" ".join(current))
            # Keep trailing words for overlap
            tail: List[str] = []
            tail_len = 0
            for w in reversed(current):
                if tail_len + len(w) + 1 > overlap:
                    break
                tail.insert(0, w)
                tail_len += len(w) + 1
            current = tail
            length = tail_len
        current.append(word)
        length += len(word) + 1
    if current:
        chunks.append(" ".join(current))
    return chunks


def index_books(books: Iterable) -> int:
    """Index book metadata and overlapping description chunks into ChromaDB."""
    docs: List[str] = []
    ids: List[str] = []
    metadatas: List[Dict[str, object]] = []

    for book in books:
        desc = (book.description or "").strip()
        if not desc:
            continue
        chunks = _chunk_text(desc)
        for idx, chunk in enumerate(chunks):
            enriched = f"{book.title} by {book.author}: {chunk}"
            docs.append(enriched)
            ids.append(f"{book.id}_{idx}")
            metadatas.append(
                {
                    "book_id": int(book.id),
                    "title": book.title,
                    "author": book.author,
                    "genre": classify_genre(desc),
                }
            )

    if not docs:
        return 0

    model = _get_model()
    collection = _get_collection()
    embeddings = model.encode(docs).tolist()

    try:
        existing = collection.get()
        if existing and existing.get("ids"):
            collection.delete(ids=existing["ids"])
    except Exception:
        pass

    collection.add(
        documents=docs,
        embeddings=embeddings,
        ids=ids,
        metadatas=metadatas,
    )
    return len(docs)


def query_books_with_context(question: str, n_results: int = 6) -> List[Dict[str, object]]:
    """Query ChromaDB and return deduplicated book matches with retrieved snippets."""
    if not question or not question.strip():
        return []

    collection = _get_collection()
    if collection.count() == 0:
        return []

    model = _get_model()
    q_embed = model.encode(question).tolist()
    results = collection.query(
        query_embeddings=[q_embed],
        n_results=min(n_results, collection.count()),
    )

    metadatas = (results.get("metadatas") or [[]])[0]
    documents = (results.get("documents") or [[]])[0]
    distances = (results.get("distances") or [[]])[0]

    seen_titles: set[str] = set()
    matches: List[Dict[str, object]] = []
    for meta, doc, dist in zip(metadatas, documents, distances):
        if not meta or "title" not in meta:
            continue
        title = str(meta["title"])
        if title in seen_titles:
            continue
        seen_titles.add(title)
        matches.append(
            {
                "book_id": meta.get("book_id"),
                "title": title,
                "snippet": doc,
                "score": round(max(0.0, 1.0 - float(dist)), 3),
            }
        )
    return matches


def query_books(question: str) -> List[str]:
    """Backward-compatible wrapper returning matched book titles."""
    return [str(m["title"]) for m in query_books_with_context(question)]


def _token_similarity(a: str, b: str) -> float:
    tokens_a = set(re.findall(r"[a-z0-9]{3,}", a.lower()))
    tokens_b = set(re.findall(r"[a-z0-9]{3,}", b.lower()))
    if not tokens_a or not tokens_b:
        return 0.0
    return len(tokens_a & tokens_b) / len(tokens_a | tokens_b)


def find_similar_books(target_book, candidates: Iterable, top_k: int = 4) -> List:
    """Find books similar to target_book using vector search with lexical/genre fallback."""
    candidate_list = [b for b in candidates if b.id != target_book.id]
    if not candidate_list:
        return []

    target_genre = classify_genre(target_book.description)
    query_text = f"{target_book.title} {target_book.author} {target_book.description or ''}"

    # Try vector search first if collection has entries
    try:
        matches = query_books_with_context(query_text, n_results=top_k + 4)
        by_id = {b.id: b for b in candidate_list}
        by_title = {b.title: b for b in candidate_list}
        ranked = []
        for m in matches:
            bid = m.get("book_id")
            book = by_id.get(bid) or by_title.get(m.get("title"))
            if book and book not in ranked:
                ranked.append(book)
            if len(ranked) >= top_k:
                return ranked
    except Exception:
        pass

    # Fallback: genre match + Jaccard token overlap + rating tie-breaker
    scored = []
    for b in candidate_list:
        sim = _token_similarity(query_text, f"{b.title} {b.author} {b.description or ''}")
        genre_bonus = 0.25 if classify_genre(b.description) == target_genre else 0.0
        rating_bonus = (b.rating or 0.0) * 0.02
        scored.append((sim + genre_bonus + rating_bonus, b))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [b for _, b in scored[:top_k]]


def generate_summary(text: Optional[str]) -> str:
    if not text:
        return "No summary available"
    clean = " ".join(text.split())
    if len(clean) <= 140:
        return clean
    return clean[:137].rsplit(" ", 1)[0] + "..."


GENRE_KEYWORDS: Dict[str, tuple[str, ...]] = {
    "Science Fiction": ("sci-fi", "science fiction", "space", "galaxy", "cyberpunk", "dystopia", "ai "),
    "Fantasy": ("fantasy", "magic", "wizard", "dragon", "kingdom", "myth", "enchanted"),
    "Mystery & Thriller": ("mystery", "crime", "detective", "murder", "thriller", "suspense", "investigation"),
    "Romance": ("love", "romance", "heart", "emotion", "marriage", "passion"),
    "Adventure": ("adventure", "journey", "quest", "expedition", "voyage", "survival"),
    "History & Biography": ("history", "biography", "memoir", "war", "century", "historical"),
    "Self-Help & Business": ("habit", "productivity", "mindset", "leadership", "psychology", "success"),
}


def classify_genre(text: Optional[str]) -> str:
    if not text:
        return "General"
    lower = text.lower()
    best_genre = "General"
    best_hits = 0
    for genre, keywords in GENRE_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in lower)
        if hits > best_hits:
            best_hits = hits
            best_genre = genre
    return best_genre
