from __future__ import annotations

import re
from fuzzywuzzy import fuzz
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .gutenberg import fetch_gutenberg_text, paginate_text, search_free_books
from .llm import ask_llm
from .models import Book
from .rag import (
    classify_genre,
    find_similar_books,
    generate_summary,
    index_books,
    query_books_with_context,
)
from .scraper import scrape_books
from .security import scan_book_file, scan_book_url
from .vision import decode_image_payload, identify_book_from_image


def _serialize_book(book: Book) -> dict:
    return {
        "id": book.id,
        "title": book.title,
        "author": book.author,
        "description": book.description,
        "url": book.url,
        "image_url": book.image_url,
        "image": book.image_url,
        "rating": book.rating,
        "genre": classify_genre(book.description),
        "summary": generate_summary(book.description),
    }


@api_view(["GET"])
def get_books(request):
    """List books with optional search (q), genre, min_rating, and sort."""
    q = (request.query_params.get("q") or "").strip()
    genre_filter = (request.query_params.get("genre") or "").strip()
    min_rating_raw = request.query_params.get("min_rating")
    sort_by = (request.query_params.get("sort") or "newest").strip()

    books = list(Book.objects.all())

    if min_rating_raw not in (None, ""):
        try:
            min_rating = float(min_rating_raw)
            books = [b for b in books if b.rating is not None and b.rating >= min_rating]
        except ValueError:
            pass

    if genre_filter and genre_filter.lower() != "all":
        books = [
            b for b in books if classify_genre(b.description).lower() == genre_filter.lower()
        ]

    if q:
        q_lower = q.lower()
        scored = []
        for b in books:
            haystack = f"{b.title} {b.author} {b.description}".lower()
            if q_lower in haystack:
                score = 100
            else:
                score = max(
                    fuzz.partial_ratio(q_lower, b.title.lower()),
                    fuzz.partial_ratio(q_lower, b.author.lower()),
                )
            if score >= 65:
                scored.append((score, b))
        scored.sort(key=lambda item: (item[0], item[1].rating or 0.0), reverse=True)
        books = [b for _, b in scored]
    else:
        if sort_by == "rating":
            books.sort(key=lambda b: (b.rating is not None, b.rating or 0.0), reverse=True)
        elif sort_by == "rating_asc":
            books.sort(key=lambda b: (b.rating is None, b.rating or 0.0))
        elif sort_by == "title":
            books.sort(key=lambda b: b.title.lower())
        else:
            books.sort(key=lambda b: b.id, reverse=True)

    return Response([_serialize_book(b) for b in books])


@api_view(["GET"])
def get_book_detail(request, id: int):
    try:
        book = Book.objects.get(id=id)
        return Response(_serialize_book(book))
    except Book.DoesNotExist:
        return Response({"error": "Book not found"}, status=404)


@api_view(["GET"])
def get_similar_books(request, id: int):
    """Return content/vector-similar books for a given book ID."""
    try:
        target = Book.objects.get(id=id)
    except Book.DoesNotExist:
        return Response({"error": "Book not found"}, status=404)

    try:
        limit = max(1, min(12, int(request.query_params.get("limit", 4))))
    except ValueError:
        limit = 4

    similar = find_similar_books(target, Book.objects.all(), top_k=limit)
    return Response([_serialize_book(b) for b in similar])


@api_view(["GET"])
def recommend_books(request):
    """Recommend books by seed book_id, genre, or top rating."""
    book_id_raw = request.query_params.get("book_id")
    genre_filter = (request.query_params.get("genre") or "").strip()
    try:
        limit = max(1, min(20, int(request.query_params.get("limit", 5))))
    except ValueError:
        limit = 5

    all_books = list(Book.objects.all())

    if book_id_raw:
        try:
            target = Book.objects.get(id=int(book_id_raw))
            recs = find_similar_books(target, all_books, top_k=limit)
            return Response([_serialize_book(b) for b in recs])
        except (Book.DoesNotExist, ValueError):
            return Response({"error": "Seed book not found"}, status=404)

    if genre_filter and genre_filter.lower() != "all":
        all_books = [
            b for b in all_books if classify_genre(b.description).lower() == genre_filter.lower()
        ]

    all_books.sort(key=lambda b: (b.rating is not None, b.rating or 0.0), reverse=True)
    return Response([_serialize_book(b) for b in all_books[:limit]])


@api_view(["POST"])
def upload_books(request):
    scrape_books(10)
    books = Book.objects.all()
    indexed_chunks = index_books(books)
    return Response(
        {
            "message": "Books uploaded & indexed successfully",
            "indexed_chunks": indexed_chunks,
        }
    )


@api_view(["POST"])
def ask_question(request):
    question = request.data.get("question")
    if not question or not str(question).strip():
        return Response({"error": "Question is required"}, status=400)

    question_clean = str(question).strip()

    def add_sources(answer: str, books: list[dict]) -> str:
        if not books:
            return answer
        sources = "\n".join([f"- {b['title']}" for b in books[:3]])
        return f"{answer}\n\nSources:\n{sources}"

    exact_book = Book.objects.filter(title__icontains=question_clean).first()
    if exact_book:
        serialized = _serialize_book(exact_book)
        prompt = (
            f"User asked: {question_clean}\n\n"
            f"Book: {serialized['title']}\n"
            f"Author: {serialized['author']}\n"
            f"Genre: {serialized['genre']}\n"
            f"Description: {exact_book.description}\n\n"
            "Explain why this book fits or is worth reading."
        )
        ai_answer = ask_llm(prompt)
        return Response(
            {
                "answer": add_sources(ai_answer, [serialized]),
                "books": [serialized],
            }
        )

    matches = query_books_with_context(question_clean, n_results=6)
    final_books = []
    context_blocks = []

    for match in matches:
        book = None
        if match.get("book_id") is not None:
            book = Book.objects.filter(id=match["book_id"]).first()
        if book is None:
            book = Book.objects.filter(title=match["title"]).first()
        if book:
            serialized = _serialize_book(book)
            serialized["relevance_score"] = match.get("score")
            final_books.append(serialized)
            context_blocks.append(f"{serialized['title']} ({serialized['genre']}): {match['snippet']}")

    if final_books:
        prompt = (
            f"User Question: {question_clean}\n\n"
            "Retrieved Book Context:\n"
            + "\n\n".join(context_blocks[:5])
            + "\n\nRecommend the best matching books clearly and concisely."
        )
        ai_answer = ask_llm(prompt)
        return Response(
            {
                "answer": add_sources(ai_answer, final_books),
                "books": final_books,
            }
        )

    ai_answer = ask_llm(question_clean)
    return Response({"answer": ai_answer, "books": []})


@api_view(["POST"])
def scan_book(request, id: int):
    """Scan an open book's URL and/or an uploaded ebook file for malware indicators."""
    try:
        book = Book.objects.get(id=id)
    except Book.DoesNotExist:
        return Response({"error": "Book not found"}, status=404)

    url_report = scan_book_url(book.url)
    file_report = None

    uploaded = request.FILES.get("file")
    if uploaded is not None:
        raw_bytes = uploaded.read()
        file_report = scan_book_file(uploaded.name, raw_bytes)

    reports = [url_report] + ([file_report] if file_report else [])
    worst_score = max(r["risk_score"] for r in reports)
    overall_status = "high_risk" if worst_score >= 60 else ("caution" if worst_score >= 25 else "safe")

    return Response(
        {
            "book_id": book.id,
            "title": book.title,
            "overall_status": overall_status,
            "overall_risk_score": worst_score,
            "url_scan": url_report,
            "file_scan": file_report,
        }
    )


@api_view(["POST"])
def visual_search_books(request):
    """Identify book title & author from a camera capture or uploaded cover image."""
    uploaded = request.FILES.get("image")
    image_b64 = request.data.get("image_base64")
    hint_text = str(request.data.get("hint") or "").strip()

    try:
        raw_bytes = decode_image_payload(
            image_bytes=uploaded.read() if uploaded is not None else None,
            image_base64=image_b64,
        )
    except Exception as exc:
        return Response({"error": f"Invalid image input: {exc}"}, status=400)

    result = identify_book_from_image(raw_bytes, Book.objects.all(), hint_text=hint_text)
    return Response(
        {
            "detected_title": result["detected_title"],
            "detected_author": result["detected_author"],
            "method": result["method"],
            "extracted_text": result["extracted_text"],
            "books": [_serialize_book(b) for b in result["matched_books"]],
        }
    )


@api_view(["GET"])
def list_free_books(request):
    """Search real free public-domain books via Gutendex / Project Gutenberg."""
    q = (request.query_params.get("q") or "").strip()
    try:
        page = max(1, int(request.query_params.get("page", 1)))
    except ValueError:
        page = 1
    try:
        items = search_free_books(query=q, page=page)
        return Response({"results": items})
    except Exception as exc:
        return Response({"error": f"Failed to fetch free books: {exc}", "results": []}, status=502)


@api_view(["POST"])
def import_free_book(request):
    """Import a Project Gutenberg book into the local library and index it."""
    title = str(request.data.get("title") or "").strip()
    author = str(request.data.get("author") or "Unknown Author").strip()
    description = str(request.data.get("description") or "").strip()
    url = str(request.data.get("url") or "").strip()
    image_url = request.data.get("image_url")

    if not title or not url:
        return Response({"error": "title and url are required"}, status=400)

    existing = Book.objects.filter(url=url).first()
    if existing:
        return Response(_serialize_book(existing))

    book = Book.objects.create(
        title=title[:255],
        author=author[:255],
        description=description or "Free public-domain book from Project Gutenberg.",
        url=url,
        image_url=image_url,
        rating=4.5,
    )
    try:
        index_books([book])
    except Exception:
        pass
    return Response(_serialize_book(book), status=201)


@api_view(["GET"])
def read_book_pages(request, id: int):
    """Return paginated readable pages for the 3D book page-flip reader."""
    try:
        book = Book.objects.get(id=id)
    except Book.DoesNotExist:
        return Response({"error": "Book not found"}, status=404)

    text = ""
    gid_match = re.search(r"gutenberg\.org/ebooks/(\d+)", book.url or "")
    if gid_match:
        text = fetch_gutenberg_text(int(gid_match.group(1)))

    source = "gutenberg" if text else "description"
    if not text:
        text = (
            f"{book.title}\nby {book.author}\n\n"
            f"{book.description or 'No full text available for this title.'}"
        )

    pages = paginate_text(text)
    return Response(
        {
            "book": _serialize_book(book),
            "source": source,
            "total_pages": len(pages),
            "pages": pages,
        }
    )
