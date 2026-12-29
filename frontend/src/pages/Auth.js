import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";

function Auth() {
  const { user, login, register, logout } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(username, email, password);
      }
      navigate("/");
    } catch (err) {
      setError(
        err?.response?.data ||
          "Authentication failed. Check your details and make sure the backend is running."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (user) {
    return (
      <div style={{ maxWidth: "460px", margin: "40px auto", background: "var(--bg-elevated, #111113)", border: "1px solid var(--border-subtle, #202024)", borderRadius: "14px", padding: "28px" }}>
        <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "var(--accent, #c9a96e)", textTransform: "uppercase", fontWeight: 600, marginBottom: "8px" }}>
          Signed In
        </p>
        <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "26px", margin: "0 0 8px", fontWeight: 400 }}>
          {user.username}
        </h1>
        <p style={{ color: "var(--text-secondary, #888)", fontSize: "13.5px", marginBottom: "22px" }}>
          {user.email}
        </p>
        <button
          onClick={logout}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #3a3a40",
            background: "transparent",
            color: "var(--text-primary, #f0ece4)",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Sign Out
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "440px", margin: "40px auto", background: "var(--bg-elevated, #111113)", border: "1px solid var(--border-subtle, #202024)", borderRadius: "14px", padding: "28px" }}>
      <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "var(--accent, #c9a96e)", textTransform: "uppercase", fontWeight: 600, marginBottom: "8px" }}>
        Account
      </p>
      <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "28px", margin: "0 0 20px", fontWeight: 400 }}>
        {mode === "login" ? "Welcome Back" : "Create Account"}
      </h1>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {mode === "register" && (
          <input
            type="text"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#0c0c0e", color: "#f0ece4", fontSize: "13.5px" }}
          />
        )}
        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#0c0c0e", color: "#f0ece4", fontSize: "13.5px" }}
        />
        <input
          type="password"
          placeholder="Password (6+ characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid #2a2a2e", background: "#0c0c0e", color: "#f0ece4", fontSize: "13.5px" }}
        />
        {error && <div style={{ color: "#fca5a5", fontSize: "12.5px" }}>{String(error)}</div>}
        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: "10px 16px",
            borderRadius: "8px",
            border: "none",
            background: "var(--accent, #c9a96e)",
            color: "#0a0a0a",
            fontWeight: 700,
            fontSize: "13.5px",
            cursor: "pointer",
            marginTop: "4px",
          }}
        >
          {submitting ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
        </button>
      </form>

      <button
        onClick={() => {
          setMode(mode === "login" ? "register" : "login");
          setError("");
        }}
        style={{
          marginTop: "16px",
          background: "none",
          border: "none",
          color: "var(--accent, #c9a96e)",
          fontSize: "13px",
          cursor: "pointer",
          padding: 0,
        }}
      >
        {mode === "login" ? "Need an account? Sign up" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}

export default Auth;
