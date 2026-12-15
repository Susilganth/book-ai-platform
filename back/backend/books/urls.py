from django.urls import path
from .views import (
    ask_question,
    get_book_detail,
    get_books,
    get_similar_books,
    import_free_book,
    list_free_books,
    read_book_pages,
    recommend_books,
    scan_book,
    upload_books,
    visual_search_books,
)

urlpatterns = [
    path("books/", get_books, name="book-list"),
    path("books/visual-search/", visual_search_books, name="book-visual-search"),
    path("books/<int:id>/", get_book_detail, name="book-detail"),
    path("books/<int:id>/similar/", get_similar_books, name="book-similar"),
    path("books/<int:id>/scan/", scan_book, name="book-scan"),
    path("books/<int:id>/read/", read_book_pages, name="book-read"),
    path("free-books/", list_free_books, name="free-books-list"),
    path("free-books/import/", import_free_book, name="free-books-import"),
    path("recommend/", recommend_books, name="book-recommend"),
    path("upload/", upload_books, name="book-upload"),
    path("ask/", ask_question, name="book-ask"),
]
