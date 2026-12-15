import io
import tarfile
import zipfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from .gutenberg import paginate_text
from .models import Book
from .security import scan_book_file, scan_book_url


class BookSearchAndRecommendationTests(TestCase):
    def setUp(self) -> None:
        self.client = APIClient()
        self.b1 = Book.objects.create(
            title="Dune Messiah",
            author="Frank Herbert",
            description="A classic science fiction saga set in a desert galaxy.",
            rating=4.7,
            url="https://example.com/dune",
        )
        self.b2 = Book.objects.create(
            title="The Dragon Kingdom",
            author="Aria Vance",
            description="Epic fantasy with magic, wizards, and an ancient dragon kingdom.",
            rating=4.3,
            url="https://example.com/dragon",
        )
        self.b3 = Book.objects.create(
            title="Shadows of London",
            author="Arthur Doyle",
            description="A gripping detective mystery and murder investigation in London.",
            rating=3.8,
            url="https://example.com/shadows",
        )
        self.b4 = Book.objects.create(
            title="Wizard's Quest",
            author="Elena Storm",
            description="A young wizard embarks on a magic quest across the kingdom.",
            rating=4.5,
            url="https://example.com/wizard",
        )

    def test_search_filter_and_sort(self) -> None:
        # Fuzzy + substring search
        res = self.client.get("/api/books/", {"q": "Dune"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual([b["title"] for b in res.data], ["Dune Messiah"])

        # Genre filter
        res = self.client.get("/api/books/", {"genre": "Fantasy"})
        self.assertEqual(res.status_code, 200)
        titles = {b["title"] for b in res.data}
        self.assertEqual(titles, {"The Dragon Kingdom", "Wizard's Quest"})

        # Min rating + sort by rating desc
        res = self.client.get("/api/books/", {"min_rating": "4.3", "sort": "rating"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            [b["title"] for b in res.data],
            ["Dune Messiah", "Wizard's Quest", "The Dragon Kingdom"],
        )

    def test_book_detail_and_similar_books(self) -> None:
        res = self.client.get(f"/api/books/{self.b2.id}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["genre"], "Fantasy")

        # Mock vector query so test runs cleanly without downloading sentence-transformers
        with patch("books.rag.query_books_with_context", return_value=[]):
            sim = self.client.get(f"/api/books/{self.b2.id}/similar/", {"limit": 2})
        self.assertEqual(sim.status_code, 200)
        self.assertEqual(len(sim.data), 2)
        # Fantasy book b4 should rank #1 for Fantasy book b2
        self.assertEqual(sim.data[0]["title"], "Wizard's Quest")

    def test_recommend_endpoint(self) -> None:
        res = self.client.get("/api/recommend/", {"genre": "Fantasy", "limit": 2})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data[0]["title"], "Wizard's Quest")

        with patch("books.rag.query_books_with_context", return_value=[]):
            res_seed = self.client.get("/api/recommend/", {"book_id": self.b2.id, "limit": 1})
        self.assertEqual(res_seed.status_code, 200)
        self.assertEqual(res_seed.data[0]["title"], "Wizard's Quest")

    def test_security_scanner_url_and_file(self) -> None:
        safe_url = scan_book_url("https://books.toscrape.com/catalogue/dune_1/index.html")
        self.assertEqual(safe_url["status"], "safe")

        bad_url = scan_book_url("http://192.168.1.50/book.pdf.exe")
        self.assertEqual(bad_url["status"], "high_risk")

        disguised_exe = scan_book_file("malware.pdf", b"MZ\x90\x00\x03\x00\x00\x00")
        self.assertEqual(disguised_exe["status"], "high_risk")

        js_pdf = scan_book_file("doc.pdf", b"%PDF-1.7\n1 0 obj\n<< /OpenAction << /JS (app.alert(1)) >> >>")
        self.assertEqual(js_pdf["status"], "high_risk")

        # Clean ZIP vs malicious ZIP
        clean_zip_buf = io.BytesIO()
        with zipfile.ZipFile(clean_zip_buf, "w") as zf:
            zf.writestr("book.txt", "Hello world")
        self.assertEqual(scan_book_file("clean.zip", clean_zip_buf.getvalue())["status"], "safe")

        evil_zip_buf = io.BytesIO()
        with zipfile.ZipFile(evil_zip_buf, "w") as zf:
            zf.writestr("readme.txt", "hi")
            zf.writestr("payload.exe", "MZ")
        self.assertEqual(scan_book_file("bundle.zip", evil_zip_buf.getvalue())["status"], "high_risk")

        # TAR with path traversal / script
        tar_buf = io.BytesIO()
        with tarfile.open(fileobj=tar_buf, mode="w:gz") as tf:
            info = tarfile.TarInfo("../install.sh")
            data = b"#!/bin/sh\necho hi\n"
            info.size = len(data)
            tf.addfile(info, io.BytesIO(data))
        self.assertEqual(scan_book_file("archive.tar.gz", tar_buf.getvalue())["status"], "high_risk")

        # DOCX with VBA macro
        docx_buf = io.BytesIO()
        with zipfile.ZipFile(docx_buf, "w") as zf:
            zf.writestr("word/vbaProject.bin", b"macro")
        self.assertEqual(scan_book_file("report.docx", docx_buf.getvalue())["status"], "high_risk")

        # RTF with embedded OLE object
        self.assertEqual(scan_book_file("note.rtf", b"{\\rtf1\\objdata 0102}").get("status"), "high_risk")

        res = self.client.post(f"/api/books/{self.b1.id}/scan/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["overall_status"], "safe")

    def test_visual_search_endpoint(self) -> None:
        fake_img = SimpleUploadedFile("cover.jpg", b"\xff\xd8\xff\xe0fakejpeg", content_type="image/jpeg")
        res = self.client.post(
            "/api/books/visual-search/",
            {"image": fake_img, "hint": "Dune Messiah"},
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["detected_title"], "Dune Messiah")
        self.assertEqual(res.data["books"][0]["title"], "Dune Messiah")

    def test_free_books_import_and_read_pages(self) -> None:
        pages = paginate_text("Paragraph one. " * 120, chars_per_page=300)
        self.assertGreater(len(pages), 1)

        res = self.client.post(
            "/api/free-books/import/",
            {
                "title": "Pride and Prejudice",
                "author": "Jane Austen",
                "description": "Classic romance novel.",
                "url": "https://www.gutenberg.org/ebooks/1342",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        book_id = res.data["id"]

        with patch("books.views.fetch_gutenberg_text", return_value="Chapter 1\n\nIt is a truth universally acknowledged..."):
            read_res = self.client.get(f"/api/books/{book_id}/read/")
        self.assertEqual(read_res.status_code, 200)
        self.assertEqual(read_res.data["source"], "gutenberg")
        self.assertGreaterEqual(read_res.data["total_pages"], 1)
