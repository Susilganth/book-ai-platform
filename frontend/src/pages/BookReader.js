import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import { apiUrl } from "../api";

const THEMES = {
  paper: { name: "Paper", bg: "#f5efe2", text: "#231f1a", border: "#dfd5c0", spine: "rgba(90,70,40,0.16)" },
  sepia: { name: "Sepia", bg: "#e8dcc4", text: "#2c2216", border: "#cbb998", spine: "rgba(80,55,25,0.22)" },
  night: { name: "Night", bg: "#141416", text: "#e5e0d5", border: "#26262b", spine: "rgba(0,0,0,0.65)" },
};

function BookReader() {
  const { id } = useParams();
  const [book, setBook] = useState(null);
  const [pages, setPages] = useState([]);
  const [source, setSource] = useState("description");
  const [pageIndex, setPageIndex] = useState(0);
  const [flipDir, setFlipDir] = useState(null); // "next" | "prev" | null
  const [themeKey, setThemeKey] = useState(() => localStorage.getItem("bookai_reader_theme") || "paper");
  const [fontSize, setFontSize] = useState(16);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMsg, setSearchMsg] = useState("");
  const [notes, setNotes] = useState([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [barVisible, setBarVisible] = useState(true);

  const touchStartX = useRef(null);
  const hideTimerRef = useRef(null);

  const pageStep = isMobile ? 1 : 2;

  const pokeScrubber = useCallback(() => {
    setBarVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setBarVisible(false);
    }, 2000);
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    pokeScrubber();
    return () => {
      window.removeEventListener("resize", onResize);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [pokeScrubber]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      axios.get(apiUrl(`/api/books/${id}/read/`)),
      axios.get(apiUrl(`/api/books/${id}/progress/`)).catch(() => ({ data: null })),
      axios.get(apiUrl(`/api/books/${id}/notes/`)).catch(() => ({ data: [] })),
    ])
      .then(([res, progRes, notesRes]) => {
        const loadedPages = res.data.pages || [];
        setBook(res.data.book);
        setPages(loadedPages);
        setSource(res.data.source || "description");
        setNotes(Array.isArray(notesRes?.data) ? notesRes.data : []);
        const localSaved = Number(localStorage.getItem(`bookai_progress_${id}`) || 0);
        const remoteSaved = progRes?.data?.page_index ?? 0;
        const startIdx = Math.min(
          Math.max(0, remoteSaved || localSaved),
          Math.max(0, loadedPages.length - 1)
        );
        setPageIndex(startIdx);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  // Persist reading progress locally and sync to backend
  useEffect(() => {
    if (!pages.length || loading) return;
    localStorage.setItem(`bookai_progress_${id}`, String(pageIndex));
    const timer = setTimeout(() => {
      const status = pageIndex >= pages.length - pageStep ? "finished" : "reading";
      axios.post(apiUrl(`/api/books/${id}/progress/`), { page_index: pageIndex, status }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [id, pageIndex, pages.length, pageStep, loading]);

  const handleInBookSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return setSearchMsg("");
    const foundIdx = pages.findIndex((p, idx) => idx >= pageIndex && p.toLowerCase().includes(q));
    const fallbackIdx = foundIdx !== -1 ? foundIdx : pages.findIndex((p) => p.toLowerCase().includes(q));
    if (fallbackIdx !== -1) {
      setPageIndex(fallbackIdx);
      setSearchMsg(`Found on page ${fallbackIdx + 1}`);
    } else {
      setSearchMsg("No match found");
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(apiUrl(`/api/books/${id}/notes/`), {
        page_index: pageIndex,
        note: noteInput.trim(),
      });
      setNotes((prev) => [res.data, ...prev]);
      setNoteInput("");
    } catch {
      // ignore if backend unreachable
    }
  };

  const handleDeleteNote = async (noteId) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    await axios.delete(apiUrl(`/api/books/${id}/notes/${noteId}/`)).catch(() => {});
  };

  const goNext = useCallback(() => {
    pokeScrubber();
    if (flipDir || pageIndex + pageStep >= pages.length) return;
    setFlipDir("next");
    setTimeout(() => {
      setPageIndex((prev) => Math.min(Math.max(0, pages.length - 1), prev + pageStep));
      setFlipDir(null);
    }, 460);
  }, [flipDir, pageIndex, pageStep, pages.length, pokeScrubber]);

  const goPrev = useCallback(() => {
    pokeScrubber();
    if (flipDir || pageIndex <= 0) return;
    setFlipDir("prev");
    setTimeout(() => {
      setPageIndex((prev) => Math.max(0, prev - pageStep));
      setFlipDir(null);
    }, 460);
  }, [flipDir, pageIndex, pageStep, pokeScrubber]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev]);

  if (loading) return <div style={{ color: "#888", padding: "30px" }}>Loading real book pages...</div>;
  if (!book) return <div style={{ color: "#888", padding: "30px" }}>Book not found.</div>;

  const theme = THEMES[themeKey];
  const leftPage = pages[pageIndex] || "";
  const rightPage = !isMobile ? pages[pageIndex + 1] || "" : "";
  const maxIndex = Math.max(0, pages.length - 1);

  return (
    <div
      style={{ maxWidth: "1080px", margin: "0 auto", position: "relative" }}
      onMouseMove={pokeScrubber}
      onTouchStart={pokeScrubber}
    >
      {/* TOP BAR */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "16px" }}>
        <div>
          <Link to={`/book/${id}`} style={{ color: "#888", textDecoration: "none", fontSize: "12.5px" }}>
            ← Back to Book Details
          </Link>
          <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: isMobile ? "20px" : "24px", color: "#f0ece4", margin: "4px 0 0", fontWeight: 400 }}>
            {book.title}{" "}
            <span style={{ fontSize: "11.5px", color: "#c9a96e", fontFamily: "'DM Sans', sans-serif" }}>
              ({source === "gutenberg" ? "Full Free Book" : "Preview"})
            </span>
          </h1>
        </div>

        {/* READER CONTROLS */}
        <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
          {Object.entries(THEMES).map(([k, t]) => (
            <button
              key={k}
              onClick={() => setThemeKey(k)}
              style={{
                padding: "6px 10px",
                borderRadius: "8px",
                border: themeKey === k ? "1px solid #c9a96e" : "1px solid #2a2a2e",
                background: themeKey === k ? "rgba(201,169,110,0.16)" : "#141416",
                color: themeKey === k ? "#c9a96e" : "#888",
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {t.name}
            </button>
          ))}
          <button
            onClick={() => setFontSize((s) => Math.max(13, s - 1))}
            style={{ padding: "6px 9px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#141416", color: "#ccc", cursor: "pointer" }}
          >
            A-
          </button>
          <button
            onClick={() => setFontSize((s) => Math.min(22, s + 1))}
            style={{ padding: "6px 9px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#141416", color: "#ccc", cursor: "pointer" }}
          >
            A+
          </button>
          <form onSubmit={handleInBookSearch} style={{ display: "flex", gap: "4px", alignItems: "center" }}>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find in book..."
              aria-label="Search inside book"
              style={{
                padding: "5px 9px",
                borderRadius: "8px",
                border: "1px solid #2a2a2e",
                background: "#141416",
                color: "#eee",
                fontSize: "12px",
                width: "130px",
              }}
            />
            <button
              type="submit"
              style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#141416", color: "#c9a96e", fontSize: "12px", cursor: "pointer" }}
            >
              Find
            </button>
          </form>
          <button
            type="button"
            onClick={() => setNotesOpen((o) => !o)}
            style={{
              padding: "6px 10px",
              borderRadius: "8px",
              border: notesOpen ? "1px solid #c9a96e" : "1px solid #2a2a2e",
              background: notesOpen ? "rgba(201,169,110,0.16)" : "#141416",
              color: "#c9a96e",
              fontSize: "12px",
              cursor: "pointer",
            }}
          >
            Bookmarks & Notes ({notes.length})
          </button>
          {searchMsg && <span style={{ fontSize: "11.5px", color: "#c9a96e" }}>{searchMsg}</span>}
        </div>
      </div>

      {/* BOOKMARKS & NOTES DRAWER */}
      {notesOpen && (
        <div style={{ background: "#111113", border: "1px solid #26262b", borderRadius: "12px", padding: "14px 16px", marginBottom: "16px" }}>
          <form onSubmit={handleAddNote} style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: notes.length ? "12px" : 0 }}>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={`Add note or highlight for page ${pageIndex + 1}...`}
              style={{ flex: "1 1 220px", padding: "7px 10px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#0c0c0e", color: "#eee", fontSize: "12.5px" }}
            />
            <button
              type="submit"
              style={{ padding: "7px 12px", borderRadius: "8px", border: "none", background: "#c9a96e", color: "#0a0a0a", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}
            >
              Bookmark Page {pageIndex + 1}
            </button>
          </form>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {notes.map((n) => (
              <div key={n.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", padding: "6px 10px", background: "#0c0c0e", borderRadius: "8px", fontSize: "12.5px" }}>
                <button
                  onClick={() => setPageIndex(Math.min(n.page_index, maxIndex))}
                  style={{ background: "none", border: "none", color: "#c9a96e", fontWeight: 600, cursor: "pointer", padding: 0, textAlign: "left" }}
                >
                  p.{n.page_index + 1}: <span style={{ color: "#d4d0c8", fontWeight: 400 }}>{n.note}</span>
                </button>
                <button
                  onClick={() => handleDeleteNote(n.id)}
                  aria-label="Delete note"
                  style={{ background: "none", border: "none", color: "#777", cursor: "pointer", fontSize: "12px" }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RESPONSIVE 1-PAGE (PHONE) OR 2-PAGE (LAPTOP) 3D BOOK SPREAD */}
      <div
        className="book-stage"
        onTouchStart={(e) => {
          pokeScrubber();
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          if (dx < -45) goNext();
          if (dx > 45) goPrev();
          touchStartX.current = null;
        }}
        style={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
          background: theme.bg,
          color: theme.text,
          borderRadius: "14px",
          border: `1px solid ${theme.border}`,
          boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
          overflow: "hidden",
          minHeight: isMobile ? "62vh" : "520px",
        }}
      >
        {/* LEFT / SINGLE PAGE */}
        <div
          className={
            isMobile
              ? flipDir === "next"
                ? "book-page-turn-next"
                : flipDir === "prev"
                  ? "book-page-turn-prev"
                  : ""
              : flipDir === "prev"
                ? "book-page-turn-prev"
                : ""
          }
          style={{
            padding: isMobile ? "24px 20px" : "36px 38px",
            borderRight: isMobile ? "none" : `1px solid ${theme.border}`,
            boxShadow: isMobile ? "none" : `inset -18px 0 28px -18px ${theme.spine}`,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontSize: `${isMobile ? Math.max(14, fontSize - 1) : fontSize}px`, lineHeight: 1.75, whiteSpace: "pre-wrap" }}>
            {leftPage}
          </div>
          <div style={{ marginTop: "20px", fontSize: "12px", opacity: 0.55 }}>Page {pageIndex + 1}</div>
        </div>

        {/* RIGHT PAGE (DESKTOP/LAPTOP ONLY) */}
        {!isMobile && (
          <div
            className={flipDir === "next" ? "book-page-turn-next" : ""}
            style={{
              padding: "36px 38px",
              boxShadow: `inset 18px 0 28px -18px ${theme.spine}`,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ fontFamily: "'DM Serif Display', Georgia, serif", fontSize: `${fontSize}px`, lineHeight: 1.75, whiteSpace: "pre-wrap" }}>
              {rightPage || (pageIndex + 1 >= pages.length ? "— End of Book —" : "")}
            </div>
            <div style={{ marginTop: "20px", fontSize: "12px", opacity: 0.55, textAlign: "right" }}>
              {rightPage ? `Page ${pageIndex + 2}` : ""}
            </div>
          </div>
        )}
      </div>

      {/* AUTO-HIDING PAGE SCRUBBER BAR (BECOMES TRANSPARENT AFTER 2s INACTIVITY) */}
      <div
        onMouseEnter={pokeScrubber}
        onTouchStart={pokeScrubber}
        style={{
          marginTop: "14px",
          padding: "12px 16px",
          borderRadius: "12px",
          background: "rgba(18, 18, 22, 0.9)",
          border: "1px solid #26262c",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          opacity: barVisible ? 1 : 0.08,
          transition: "opacity 0.45s ease",
        }}
      >
        <span style={{ fontSize: "12px", color: "#c9a96e", fontWeight: 600, minWidth: "74px" }}>
          Page {pageIndex + 1} / {pages.length}
        </span>
        <input
          type="range"
          min={0}
          max={maxIndex}
          step={pageStep}
          value={Math.min(pageIndex, maxIndex)}
          onChange={(e) => {
            pokeScrubber();
            setPageIndex(Number(e.target.value));
          }}
          style={{ flex: 1, accentColor: "#c9a96e", cursor: "pointer" }}
        />
      </div>

      {/* PAGE NAVIGATION BUTTONS */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px", gap: "10px" }}>
        <button
          onClick={goPrev}
          disabled={pageIndex <= 0}
          style={{
            padding: "10px 16px",
            borderRadius: "10px",
            border: "1px solid #2a2a2e",
            background: "#141416",
            color: pageIndex <= 0 ? "#444" : "#f0ece4",
            cursor: pageIndex <= 0 ? "not-allowed" : "pointer",
            fontWeight: 600,
            fontSize: "13px",
          }}
        >
          ← Prev
        </button>

        <div style={{ fontSize: "12px", color: "#777", textAlign: "center" }}>
          {isMobile ? "Swipe or use slider" : "Use ← / → keys or slider"}
        </div>

        <button
          onClick={goNext}
          disabled={pageIndex + pageStep >= pages.length}
          style={{
            padding: "10px 16px",
            borderRadius: "10px",
            border: "none",
            background: pageIndex + pageStep >= pages.length ? "#222" : "#c9a96e",
            color: pageIndex + pageStep >= pages.length ? "#555" : "#0a0a0a",
            cursor: pageIndex + pageStep >= pages.length ? "not-allowed" : "pointer",
            fontWeight: 700,
            fontSize: "13px",
          }}
        >
          Next →
        </button>
      </div>
    </div>
  );
}

export default BookReader;
