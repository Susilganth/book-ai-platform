import { useParams, Link } from "react-router-dom";
import { useState, useEffect } from "react";
import axios from "axios";
import { apiUrl } from "../api";

const STATUS_BADGE = {
  safe: { label: "Safe", bg: "rgba(34,197,94,0.12)", border: "rgba(34,197,94,0.35)", color: "#86efac" },
  caution: { label: "Caution", bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.35)", color: "#fcd34d" },
  high_risk: { label: "High Risk", bg: "rgba(239,68,68,0.14)", border: "rgba(239,68,68,0.4)", color: "#fca5a5" },
};

function BookDetail() {
  const { id } = useParams();
  const [book, setBook] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [scanReport, setScanReport] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [shelfStatus, setShelfStatus] = useState("none");
  const [reviews, setReviews] = useState([]);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewError, setReviewError] = useState("");

  const runScan = (file = null) => {
    setScanning(true);
    const req = file
      ? (() => {
          const form = new FormData();
          form.append("file", file);
          return axios.post(apiUrl(`/api/books/${id}/scan/`), form);
        })()
      : axios.post(apiUrl(`/api/books/${id}/scan/`));

    req
      .then((res) => {
        setScanReport(res.data);
        setScanning(false);
      })
      .catch(() => setScanning(false));
  };

  useEffect(() => {
    setLoading(true);
    setScanReport(null);
    Promise.all([
      axios.get(apiUrl(`/api/books/${id}/`)),
      axios.get(apiUrl(`/api/books/${id}/similar/`), { params: { limit: 4 } }).catch(() => ({ data: [] })),
      axios.get(apiUrl(`/api/books/${id}/progress/`)).catch(() => ({ data: { status: "none" } })),
      axios.get(apiUrl(`/api/books/${id}/reviews/`)).catch(() => ({ data: [] })),
    ])
      .then(([bookRes, simRes, progRes, revRes]) => {
        setBook(bookRes.data);
        setSimilar(simRes.data || []);
        setShelfStatus(progRes?.data?.status || "none");
        setReviews(Array.isArray(revRes?.data) ? revRes.data : []);
        setLoading(false);
        runScan(null);
      })
      .catch(() => {
        setBook(null);
        setLoading(false);
      });
  }, [id]);

  const updateShelfStatus = (newStatus) => {
    setShelfStatus(newStatus);
    axios.post(apiUrl(`/api/books/${id}/progress/`), { status: newStatus }).catch(() => {});
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewComment.trim()) {
      setReviewError("Please write a short review comment.");
      return;
    }
    setReviewError("");
    try {
      const res = await axios.post(apiUrl(`/api/books/${id}/reviews/`), {
        reviewer: reviewerName.trim() || "Reader",
        rating: Number(reviewRating),
        comment: reviewComment.trim(),
      });
      setReviews((prev) => [res.data, ...prev]);
      setReviewComment("");
    } catch {
      setReviewError("Could not submit review. Please try again.");
    }
  };

  if (loading) return <div style={{ color: "#666", fontSize: "14px", padding: "20px" }}>Loading...</div>;
  if (!book) return <div style={{ color: "#666", fontSize: "14px", padding: "20px" }}>Book not found.</div>;

  const badge = scanReport ? STATUS_BADGE[scanReport.overall_status] || STATUS_BADGE.caution : null;

  return (
    <div style={{ maxWidth: "920px" }}>
      {/* BACK */}
      <Link
        to="/"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "12px",
          color: "#777",
          textDecoration: "none",
          marginBottom: "28px",
          letterSpacing: "0.05em",
        }}
      >
        ← Back to Library
      </Link>

      {/* MAIN LAYOUT */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "32px", alignItems: "start" }}>
        <div>
          <div style={{ borderRadius: "14px", overflow: "hidden", border: "1px solid #222", aspectRatio: "2/3", background: "#111" }}>
            <img
              src={book.image_url || book.image || "https://via.placeholder.com/210x315/1a1a1a/333?text=Book"}
              alt={book.title || "Book cover"}
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          </div>

          {book.url && (
            <a
              href={book.url}
              target="_blank"
              rel="noreferrer"
              style={{
                display: "block",
                marginTop: "14px",
                background: "#c9a96e",
                color: "#0a0a0a",
                borderRadius: "10px",
                padding: "11px 16px",
                fontSize: "13px",
                fontWeight: 700,
                textAlign: "center",
                textDecoration: "none",
              }}
            >
              Open Book Link →
            </a>
          )}

          <Link
            to={`/book/${book.id}/read`}
            style={{
              display: "block",
              marginTop: "10px",
              background: "#1c1c20",
              color: "#f0ece4",
              border: "1px solid #2e2e34",
              borderRadius: "10px",
              padding: "11px 16px",
              fontSize: "13px",
              fontWeight: 600,
              textAlign: "center",
              textDecoration: "none",
            }}
          >
            📖 Read in 3D Book Mode
          </Link>
        </div>

        <div>
          {book.genre && (
            <div style={{ display: "inline-block", fontSize: "11px", letterSpacing: "0.15em", textTransform: "uppercase", color: "#c9a96e", fontWeight: 600, marginBottom: "10px" }}>
              {book.genre}
            </div>
          )}

          <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "34px", fontWeight: 400, color: "#f0ece4", letterSpacing: "-0.02em", lineHeight: 1.15, margin: "0 0 10px" }}>
            {book.title}
          </h1>

          <p style={{ fontSize: "15px", color: "#777", margin: "0 0 20px" }}>by {book.author}</p>

          {book.rating != null && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#121214", border: "1px solid #222", borderRadius: "8px", padding: "6px 12px", marginBottom: "22px" }}>
              <span style={{ color: "#c9a96e", fontSize: "14px" }}>★</span>
              <span style={{ fontSize: "13px", color: "#ccc", fontWeight: 500 }}>{book.rating}</span>
            </div>
          )}

          <div style={{ height: "1px", background: "#1e1e22", marginBottom: "22px" }} />

          <p style={{ fontSize: "15px", lineHeight: 1.75, color: "#9c9c9c", margin: "0 0 28px" }}>{book.description}</p>

          {/* MALWARE & SAFETY SCANNER PANEL */}
          <div style={{ background: "#111113", border: "1px solid #222226", borderRadius: "14px", padding: "18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
              <div>
                <div style={{ fontSize: "11px", letterSpacing: "0.16em", color: "#c9a96e", textTransform: "uppercase", fontWeight: 600 }}>
                  Security & Malware Scan
                </div>
                <div style={{ fontSize: "13px", color: "#888", marginTop: "2px" }}>
                  Checks book link & downloaded files (.pdf, .epub, .zip, .docx, .tar, .rtf) for malware indicators
                </div>
              </div>
              {badge && (
                <span
                  style={{
                    background: badge.bg,
                    border: `1px solid ${badge.border}`,
                    color: badge.color,
                    borderRadius: "999px",
                    padding: "4px 12px",
                    fontSize: "12px",
                    fontWeight: 700,
                  }}
                >
                  {badge.label} ({scanReport.overall_risk_score}/100)
                </span>
              )}
            </div>

            {scanning && <div style={{ fontSize: "12.5px", color: "#888", marginBottom: "10px" }}>Scanning book for threats...</div>}

            {scanReport && (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "14px" }}>
                {(scanReport.url_scan?.findings || []).map((f, idx) => (
                  <div key={`u-${idx}`} style={{ fontSize: "12.5px", color: "#bbb", background: "#17171a", padding: "7px 10px", borderRadius: "8px" }}>
                    <strong>[URL]</strong> {f.detail}
                  </div>
                ))}
                {(scanReport.file_scan?.findings || []).map((f, idx) => (
                  <div key={`f-${idx}`} style={{ fontSize: "12.5px", color: "#bbb", background: "#17171a", padding: "7px 10px", borderRadius: "8px" }}>
                    <strong>[FILE: {scanReport.file_scan.filename}]</strong> {f.detail}
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button
                onClick={() => runScan(null)}
                disabled={scanning}
                style={{
                  background: "#1c1c20",
                  color: "#f0ece4",
                  border: "1px solid #2e2e34",
                  borderRadius: "8px",
                  padding: "8px 14px",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Re-scan Book Link
              </button>

              <label
                style={{
                  background: "rgba(201,169,110,0.12)",
                  color: "#c9a96e",
                  border: "1px solid rgba(201,169,110,0.35)",
                  borderRadius: "8px",
                  padding: "8px 14px",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Scan Downloaded File (.pdf / .epub / .zip / ...)
                <input
                  type="file"
                  accept=".pdf,.epub,.zip,.cbz,.tar,.tgz,.gz,.docx,.docm,.rtf,.mobi,.azw3,.fb2,.txt"
                  onChange={(e) => {
                    const f = e.target.files && e.target.files[0];
                    if (f) runScan(f);
                  }}
                  style={{ display: "none" }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* BOOKSHELF STATUS & READER REVIEWS */}
      <div style={{ marginTop: "44px" }}>
        <div style={{ height: "1px", background: "#1e1e22", marginBottom: "28px" }} />
        <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "#c9a96e", textTransform: "uppercase", fontWeight: 600, marginBottom: "10px" }}>
          My Bookshelf
        </p>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "36px" }}>
          {[
            { key: "want_to_read", label: "Want to Read" },
            { key: "reading", label: "Currently Reading" },
            { key: "finished", label: "Finished" },
          ].map((opt) => (
            <button
              key={opt.key}
              onClick={() => updateShelfStatus(opt.key)}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: shelfStatus === opt.key ? "1px solid #c9a96e" : "1px solid #2a2a2e",
                background: shelfStatus === opt.key ? "rgba(201,169,110,0.16)" : "#141416",
                color: shelfStatus === opt.key ? "#c9a96e" : "#aaa",
                fontSize: "12.5px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {shelfStatus === opt.key ? "✓ " : ""}
              {opt.label}
            </button>
          ))}
        </div>

        <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "#c9a96e", textTransform: "uppercase", fontWeight: 600, marginBottom: "6px" }}>
          Community
        </p>
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "24px", fontWeight: 400, color: "#f0ece4", margin: "0 0 18px" }}>
          Reader Reviews ({reviews.length})
        </h2>

        <form onSubmit={handleReviewSubmit} style={{ background: "#111113", border: "1px solid #202024", borderRadius: "12px", padding: "18px", marginBottom: "20px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
            <input
              type="text"
              placeholder="Your name (optional)"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              style={{ flex: "1 1 180px", padding: "8px 12px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#0c0c0e", color: "#f0ece4", fontSize: "13px" }}
            />
            <select
              value={reviewRating}
              onChange={(e) => setReviewRating(e.target.value)}
              aria-label="Star rating"
              style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#0c0c0e", color: "#c9a96e", fontSize: "13px" }}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{"★".repeat(n)} ({n}/5)</option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            placeholder="Share your thoughts about this book..."
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#0c0c0e", color: "#f0ece4", fontSize: "13px", marginBottom: "10px" }}
          />
          {reviewError && <div style={{ color: "#fca5a5", fontSize: "12px", marginBottom: "8px" }}>{reviewError}</div>}
          <button
            type="submit"
            style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#c9a96e", color: "#0a0a0a", fontWeight: 700, fontSize: "12.5px", cursor: "pointer" }}
          >
            Post Review
          </button>
        </form>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {reviews.map((rev) => (
            <div key={rev.id} style={{ background: "#111113", border: "1px solid #202024", borderRadius: "10px", padding: "14px 16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <span style={{ fontWeight: 600, fontSize: "13.5px", color: "#f0ece4" }}>{rev.reviewer}</span>
                <span style={{ color: "#c9a96e", fontSize: "12.5px" }}>{"★".repeat(rev.rating)}</span>
              </div>
              <p style={{ margin: 0, color: "#bdb9b0", fontSize: "13px", lineHeight: 1.5 }}>{rev.comment}</p>
            </div>
          ))}
        </div>
      </div>

      {/* SIMILAR BOOKS */}
      {similar.length > 0 && (
        <div style={{ marginTop: "52px" }}>
          <div style={{ height: "1px", background: "#1e1e22", marginBottom: "28px" }} />
          <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "#c9a96e", textTransform: "uppercase", fontWeight: 600, marginBottom: "6px" }}>
            Recommendations
          </p>
          <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "24px", fontWeight: 400, color: "#f0ece4", margin: "0 0 20px" }}>
            Similar Books You Might Like
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "16px" }}>
            {similar.map((sim) => (
              <Link to={`/book/${sim.id}`} key={sim.id} style={{ textDecoration: "none" }}>
                <div style={{ background: "#111113", border: "1px solid #202024", borderRadius: "12px", overflow: "hidden", padding: "14px" }}>
                  <div style={{ fontSize: "10px", letterSpacing: "0.12em", textTransform: "uppercase", color: "#c9a96e", marginBottom: "6px" }}>
                    {sim.genre}
                  </div>
                  <div style={{ fontSize: "13.5px", fontWeight: 600, color: "#f0ece4", marginBottom: "4px" }}>{sim.title}</div>
                  <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>{sim.author}</div>
                  {sim.rating != null && <div style={{ fontSize: "12px", color: "#c9a96e" }}>★ {sim.rating}</div>}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default BookDetail;
