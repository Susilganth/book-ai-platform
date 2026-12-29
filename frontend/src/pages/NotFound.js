import React from "react";
import { Link } from "react-router-dom";

function NotFound() {
  return (
    <div style={{ textAlign: "center", padding: "80px 24px" }}>
      <p
        style={{
          fontSize: "12px",
          letterSpacing: "0.2em",
          color: "var(--accent, #c9a96e)",
          textTransform: "uppercase",
          fontWeight: 600,
          marginBottom: "8px",
        }}
      >
        404 • Not Found
      </p>
      <h1 style={{ fontSize: "32px", fontWeight: 700, marginBottom: "12px" }}>
        Page not found
      </h1>
      <p style={{ color: "var(--text-secondary, #a1a1aa)", marginBottom: "24px" }}>
        The page you are looking for does not exist or may have been moved.
      </p>
      <Link
        to="/"
        style={{
          display: "inline-block",
          padding: "10px 20px",
          borderRadius: "8px",
          background: "var(--accent, #c9a96e)",
          color: "#0a0a0a",
          fontWeight: 700,
          textDecoration: "none",
        }}
      >
        Back to Library
      </Link>
    </div>
  );
}

export default NotFound;
