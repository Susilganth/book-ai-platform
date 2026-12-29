import React, { useEffect, useState } from "react";
import axios from "axios";
import { apiUrl } from "../api";
import { Link } from "react-router-dom";
import CoverSearchModal from "../components/CoverSearchModal";

const GENRES = [
  "All",
  "Fantasy",
  "Science Fiction",
  "Mystery & Thriller",
  "Romance",
  "Adventure",
  "History & Biography",
  "Self-Help & Business",
  "General",
];

function Dashboard() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("All");
  const [minRating, setMinRating] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [coverModalOpen, setCoverModalOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      const params = {};
      if (query.trim()) params.q = query.trim();
      if (genre !== "All") params.genre = genre;
      if (minRating) params.min_rating = minRating;
      if (sortBy) params.sort = sortBy;

      axios
        .get(apiUrl("/api/books/"), { params })
        .then((res) => {
          setBooks(res.data);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }, 250);

    return () => clearTimeout(timer);
  }, [query, genre, minRating, sortBy]);

  const clearFilters = () => {
    setQuery("");
    setGenre("All");
    setMinRating("");
    setSortBy("newest");
  };

  const controlStyle = {
    background: "var(--bg-card)",
    color: "var(--text-primary)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "10px",
    padding: "10px 14px",
    fontSize: "13px",
    outline: "none",
  };

  return (
    <div>
      {/* HEADER */}
      <div style={{ marginBottom: "28px" }}>
        <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "var(--accent)", textTransform: "uppercase", fontWeight: 600, marginBottom: "8px" }}>
          Your Collection
        </p>
        <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "38px", fontWeight: 400, color: "var(--text-primary)", letterSpacing: "-0.02em", lineHeight: 1.1, margin: 0 }}>
          Book Library
        </h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "14px", marginTop: "8px" }}>
          {books.length} {books.length === 1 ? "title" : "titles"} available
        </p>
      </div>

      {/* SEARCH & FILTERS */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "28px", alignItems: "center" }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title, author, or topic..."
          style={{ ...controlStyle, flex: "1 1 260px", minWidth: "220px" }}
        />

        <select value={genre} onChange={(e) => setGenre(e.target.value)} style={controlStyle}>
          {GENRES.map((g) => (
            <option key={g} value={g}>
              {g === "All" ? "All Genres" : g}
            </option>
          ))}
        </select>

        <select value={minRating} onChange={(e) => setMinRating(e.target.value)} style={controlStyle}>
          <option value="">Any Rating</option>
          <option value="3.5">3.5+ ★</option>
          <option value="4.0">4.0+ ★</option>
          <option value="4.5">4.5+ ★</option>
        </select>

        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={controlStyle}>
          <option value="newest">Newest</option>
          <option value="rating">Highest Rated</option>
          <option value="title">Title A–Z</option>
        </select>

        <button
          onClick={() => setCoverModalOpen(true)}
          style={{
            background: "rgba(201,169,110,0.14)",
            color: "#c9a96e",
            border: "1px solid rgba(201,169,110,0.4)",
            borderRadius: "10px",
            padding: "10px 16px",
            fontSize: "13px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          📷 Scan Cover
        </button>
      </div>

      <CoverSearchModal
        isOpen={coverModalOpen}
        onClose={() => setCoverModalOpen(false)}
        onApplyQuery={(title) => setQuery(title)}
      />

      {/* LOADING */}
      {loading && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "20px" }}>
          {[...Array(8)].map((_, i) => (
            <div key={i} style={{ background: "#161616", borderRadius: "12px", height: "300px", animation: "pulse 1.5s ease-in-out infinite", opacity: 0.6 }} />
          ))}
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && books.length === 0 && (
        <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: "14px", padding: "40px", textAlign: "center" }}>
          <p style={{ color: "#888", fontSize: "15px", margin: "0 0 16px" }}>
            No books matched your search or filters.
          </p>
          <button
            onClick={clearFilters}
            style={{
              background: "#c9a96e",
              color: "#0a0a0a",
              border: "none",
              borderRadius: "8px",
              padding: "9px 16px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* GRID */}
      {!loading && books.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "20px" }}>
          {books.map((book, i) => (
            <Link to={`/book/${book.id}`} key={book.id} style={{ textDecoration: "none" }}>
              <div
                style={{
                  background: "var(--bg-card)",
                  borderRadius: "14px",
                  overflow: "hidden",
                  border: "1px solid var(--border-subtle)",
                  transition: "transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease",
                  cursor: "pointer",
                  animationDelay: `${i * 30}ms`,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-4px)";
                  e.currentTarget.style.borderColor = "#2a2a2a";
                  e.currentTarget.style.boxShadow = "0 16px 40px rgba(0,0,0,0.5)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.borderColor = "#1e1e1e";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                {/* IMAGE */}
                <div style={{ position: "relative", height: "220px", background: "#1a1a1a", overflow: "hidden" }}>
                  <img
                    src={book.image_url || "https://via.placeholder.com/300x220/1a1a1a/333?text=Book"}
                    alt={book.title || "Book cover"}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(10,10,10,0.85) 0%, transparent 50%)" }} />
                  {book.rating != null && (
                    <span
                      style={{
                        position: "absolute",
                        top: "10px",
                        right: "10px",
                        background: "rgba(10,10,10,0.85)",
                        border: "1px solid #2b2b2b",
                        color: "#c9a96e",
                        fontSize: "11px",
                        fontWeight: 600,
                        padding: "3px 8px",
                        borderRadius: "999px",
                      }}
                    >
                      ★ {book.rating}
                    </span>
                  )}
                </div>

                {/* CONTENT */}
                <div style={{ padding: "14px 16px 16px" }}>
                  {book.genre && (
                    <div style={{ fontSize: "10px", letterSpacing: "0.12em", textTransform: "uppercase", color: "#c9a96e", fontWeight: 600, marginBottom: "6px" }}>
                      {book.genre}
                    </div>
                  )}
                  <h3
                    style={{
                      fontSize: "13.5px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      margin: "0 0 4px",
                      lineHeight: 1.3,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {book.title}
                  </h3>
                  <p style={{ fontSize: "12px", color: "var(--text-secondary)", margin: "0 0 10px" }}>
                    {book.author || "Unknown Author"}
                  </p>
                  <p
                    style={{
                      fontSize: "12px",
                      color: "var(--text-muted)",
                      lineHeight: 1.5,
                      margin: 0,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {book.description}
                  </p>
                  <div style={{ marginTop: "12px", fontSize: "12px", color: "#c9a96e", fontWeight: 500 }}>
                    View details →
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default Dashboard;
