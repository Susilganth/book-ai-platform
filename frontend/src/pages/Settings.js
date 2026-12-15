import React, { useState } from "react";
import { useTheme } from "../ThemeContext";

function Settings() {
  const { themeMode, setThemeMode } = useTheme();
  const [readerTheme, setReaderTheme] = useState(
    () => localStorage.getItem("bookai_reader_theme") || "paper"
  );

  const handleReaderTheme = (value) => {
    setReaderTheme(value);
    localStorage.setItem("bookai_reader_theme", value);
  };

  return (
    <div style={{ maxWidth: "720px" }}>
      <div style={{ marginBottom: "28px" }}>
        <p style={{ fontSize: "11px", letterSpacing: "0.2em", color: "var(--accent)", textTransform: "uppercase", fontWeight: 600, marginBottom: "8px" }}>
          Preferences
        </p>
        <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "36px", fontWeight: 400, color: "var(--text-primary)", margin: 0 }}>
          Settings
        </h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "14px", marginTop: "8px" }}>
          Customize your appearance and 3D book reader preferences.
        </p>
      </div>

      {/* APPEARANCE: DARK VS BRIGHT MODE */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: "14px", padding: "22px", marginBottom: "20px" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text-primary)", margin: "0 0 6px" }}>
          App Appearance
        </h2>
        <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: "0 0 16px" }}>
          Switch between Dark Mode and Bright Mode across the entire platform.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
          {[
            {
              id: "dark",
              title: "Dark Mode",
              desc: "Deep obsidian background with warm gold accents",
              previewBg: "#09090b",
              previewText: "#f0ece4",
            },
            {
              id: "light",
              title: "Bright Mode",
              desc: "Clean warm ivory background for bright environments",
              previewBg: "#f4f1ea",
              previewText: "#1c1917",
            },
          ].map((opt) => {
            const active = themeMode === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => setThemeMode(opt.id)}
                style={{
                  textAlign: "left",
                  padding: "14px",
                  borderRadius: "12px",
                  border: active ? "2px solid var(--accent)" : "1px solid var(--border-subtle)",
                  background: active ? "var(--accent-bg)" : "var(--bg-elevated)",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                  <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-primary)" }}>{opt.title}</span>
                  <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: opt.previewBg, border: "1px solid var(--border-subtle)" }} />
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1.4 }}>{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* DEFAULT 3D READER THEME */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: "14px", padding: "22px" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text-primary)", margin: "0 0 6px" }}>
          Default 3D Reader Page Theme
        </h2>
        <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: "0 0 14px" }}>
          Choose the default paper tone when opening a book in 3D Book Mode.
        </p>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {[
            { id: "paper", label: "Paper (Bright)" },
            { id: "sepia", label: "Sepia (Warm)" },
            { id: "night", label: "Night (Dark)" },
          ].map((t) => {
            const active = readerTheme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleReaderTheme(t.id)}
                style={{
                  padding: "9px 14px",
                  borderRadius: "10px",
                  border: active ? "1px solid var(--accent)" : "1px solid var(--border-subtle)",
                  background: active ? "var(--accent-bg)" : "var(--bg-elevated)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                  fontWeight: active ? 700 : 500,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default Settings;
