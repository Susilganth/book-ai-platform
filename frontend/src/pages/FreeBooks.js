import React, { useEffect, useState } from "react";
import axios from "axios";
import { apiUrl } from "../api";
import { useNavigate } from "react-router-dom";

function FreeBooks() {
  const [query, setQuery] = useState("");
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [importingId, setImportingId] = useState(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const fetchBooks = (q = "") => {
    setLoading(true);
    setError("");
    axios
      .get(apiUrl("/api/free-books/"), { params: q ? { q } : {} })
      .then((res) => {
        setBooks(res.data.results || []);
        setLoading(false);
      })
      .catch(() => {
        setError("Could not reach Project Gutenberg / Gutendex API.");
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchBooks("");
  }, []);

  const handleImportAndRead = async (book, openReader = false) => {
    setImportingId(book.gutenberg_id);
    try {
      const res = await axios.post(apiUrl("/api/free-books/import/"), book);
      const id = res.data.id;
      navigate(openReader ? `/book/${id}/read` : `/book/${id}`);
    } catch {
      setError("Failed to import book into library.");
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: "28px" }}>
        <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "#c9a96e", textTransform: "uppercase", fontWeight: 600, marginBottom: "8px" }}>
          Project Gutenberg • Public Domain
        </p>
        <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "36px", fontWeight: 400, color: "#f0ece4", margin: 0 }}>
          Free Online Books
        </h1>
        <p style={{ color: "#666", fontSize: "14px", marginTop: "8px" }}>
          Search and read thousands of real free books with 3D page-turn animations.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchBooks(query);
        }}
        style={{ display: "flex", gap: "10px", marginBottom: "28px" }}
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search free classics (e.g., Pride and Prejudice, Sherlock Holmes, Frankenstein)..."
          style={{
            flex: 1,
            background: "#111",
            color: "#f0ece4",
            border: "1px solid #242424",
            borderRadius: "10px",
            padding: "11px 14px",
            fontSize: "13.5px",
            outline: "none",
          }}
        />
        <button
          type="submit"
          style={{
            background: "#c9a96e",
            color: "#0a0a0a",
            border: "none",
            borderRadius: "10px",
            padding: "11px 20px",
            fontWeight: 700,
            fontSize: "13px",
            cursor: "pointer",
          }}
        >
          Search Free Books
        </button>
      </form>

      {error && (
        <div style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)", color: "#fca5a5", borderRadius: "10px", padding: "12px", marginBottom: "18px" }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ color: "#777", fontSize: "14px" }}>Loading free books from Project Gutenberg...</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "18px" }}>
          {books.map((b) => (
            <div key={b.gutenberg_id} style={{ background: "#111113", border: "1px solid #202024", borderRadius: "14px", overflow: "hidden", display: "flex", flexDirection: "column" }}>
              <div style={{ height: "210px", background: "#18181b" }}>
                <img
                  src={b.image_url || "https://via.placeholder.com/220x210/18181b/444?text=Free+Book"}
                  alt={b.title}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </div>
              <div style={{ padding: "14px", flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <h3 style={{ fontSize: "14px", fontWeight: 600, color: "#f0ece4", margin: "0 0 4px" }} className="line-clamp-2">
                    {b.title}
                  </h3>
                  <p style={{ fontSize: "12px", color: "#777", margin: "0 0 12px" }}>{b.author}</p>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    onClick={() => handleImportAndRead(b, true)}
                    disabled={importingId === b.gutenberg_id}
                    style={{
                      flex: 1,
                      background: "#c9a96e",
                      color: "#0a0a0a",
                      border: "none",
                      borderRadius: "8px",
                      padding: "8px 10px",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {importingId === b.gutenberg_id ? "Loading..." : "Read (3D)"}
                  </button>
                  <button
                    onClick={() => handleImportAndRead(b, false)}
                    disabled={importingId === b.gutenberg_id}
                    style={{
                      background: "#1c1c20",
                      color: "#ccc",
                      border: "1px solid #2e2e34",
                      borderRadius: "8px",
                      padding: "8px 10px",
                      fontSize: "12px",
                      cursor: "pointer",
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default FreeBooks;
