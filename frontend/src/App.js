import { useEffect, useState } from "react";
import { BrowserRouter as Router, Routes, Route, NavLink } from "react-router-dom";
import { ThemeProvider } from "./ThemeContext";
import Dashboard from "./pages/Dashboard";
import Ask from "./pages/Ask";
import BookDetail from "./pages/BookDetail";
import BookReader from "./pages/BookReader";
import FreeBooks from "./pages/FreeBooks";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import Auth from "./pages/Auth";
import { PrivacyPolicy, TermsOfService } from "./pages/Legal";
import ErrorBoundary from "./components/ErrorBoundary";
import { AuthProvider } from "./AuthContext";

function AppShell() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", () => {
      setInstalled(true);
      setInstallPrompt(null);
    });
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") {
      setInstalled(true);
      setInstallPrompt(null);
    }
  };

  const navItems = [
    { to: "/", label: "Library & Search", icon: "▤" },
    { to: "/free-books", label: "Free Online Books", icon: "📖" },
    { to: "/ask", label: "Ask AI Assistant", icon: "◈" },
    { to: "/auth", label: "Account", icon: "◉" },
    { to: "/settings", label: "Settings", icon: "⚙" },
  ];

  return (
    <Router>
      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          height: "100vh",
          background: "var(--bg-app)",
          color: "var(--text-primary)",
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        {/* MOBILE TOP BAR */}
        {isMobile && (
          <header
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 16px",
              background: "var(--bg-sidebar)",
              borderBottom: "1px solid var(--border-subtle)",
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: "20px", fontWeight: 700, color: "var(--text-primary)" }}>
              Book<span style={{ color: "var(--accent)" }}>AI</span>
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              {installPrompt && !installed && (
                <button
                  onClick={handleInstallApp}
                  style={{
                    padding: "6px 10px",
                    borderRadius: "8px",
                    border: "none",
                    background: "var(--accent)",
                    color: "#0a0a0a",
                    fontWeight: 700,
                    fontSize: "11.5px",
                    cursor: "pointer",
                  }}
                >
                  ⬇ Install
                </button>
              )}
              <button
                onClick={() => setMenuOpen((o) => !o)}
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={menuOpen}
                style={{
                  background: "var(--bg-elevated)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "8px",
                  padding: "6px 10px",
                  fontSize: "14px",
                  cursor: "pointer",
                }}
              >
                {menuOpen ? "✕" : "☰"}
              </button>
            </div>
          </header>
        )}

        {/* MOBILE DROPDOWN NAV */}
        {isMobile && menuOpen && (
          <nav
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              padding: "10px 16px",
              background: "var(--bg-card)",
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            {navItems.map(({ to, label, icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={() => setMenuOpen(false)}
                style={({ isActive }) => ({
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  fontSize: "13.5px",
                  fontWeight: isActive ? 600 : 400,
                  color: isActive ? "var(--accent)" : "var(--text-secondary)",
                  background: isActive ? "var(--accent-bg)" : "transparent",
                  textDecoration: "none",
                })}
              >
                <span>{icon}</span>
                {label}
              </NavLink>
            ))}
          </nav>
        )}

        {/* DESKTOP SIDEBAR */}
        {!isMobile && (
          <aside
            style={{
              width: "248px",
              background: "var(--bg-sidebar)",
              backdropFilter: "blur(10px)",
              borderRight: "1px solid var(--border-subtle)",
              display: "flex",
              flexDirection: "column",
              padding: "32px 20px",
              flexShrink: 0,
            }}
          >
            <div style={{ marginBottom: "40px", paddingLeft: "8px" }}>
              <div style={{ fontSize: "10.5px", letterSpacing: "0.22em", color: "var(--accent)", fontWeight: 600, textTransform: "uppercase", marginBottom: "6px" }}>
                AI Book Platform
              </div>
              <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.03em" }}>
                Book<span style={{ color: "var(--accent)" }}>AI</span>
              </div>
            </div>

            <nav style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {navItems.map(({ to, label, icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  style={({ isActive }) => ({
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "11px 14px",
                    borderRadius: "10px",
                    fontSize: "13.5px",
                    fontWeight: isActive ? 600 : 400,
                    color: isActive ? "var(--accent)" : "var(--text-secondary)",
                    background: isActive ? "var(--accent-bg)" : "transparent",
                    textDecoration: "none",
                    transition: "all 0.15s ease",
                    border: isActive ? "1px solid var(--accent-border)" : "1px solid transparent",
                  })}
                >
                  <span style={{ fontSize: "15px" }}>{icon}</span>
                  {label}
                </NavLink>
              ))}
            </nav>

            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "10px" }}>
              {installPrompt && !installed && (
                <button
                  onClick={handleInstallApp}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "none",
                    background: "var(--accent)",
                    color: "#0a0a0a",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    cursor: "pointer",
                  }}
                >
                  ⬇ Install BookAI App
                </button>
              )}
              <div style={{ padding: "12px", borderRadius: "10px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}>
                <div style={{ fontSize: "11px", color: "var(--accent)", fontWeight: 600, marginBottom: "4px" }}>
                  Laptop • Mobile • Linux
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-secondary)", lineHeight: 1.4 }}>
                  {installed
                    ? "Installed as standalone app."
                    : "Installable PWA via browser menu (Install App / Add to Home Screen)."}
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* MAIN */}
        <main style={{ flex: 1, overflowY: "auto", padding: isMobile ? "18px 16px 72px" : "38px 48px" }}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/free-books" element={<FreeBooks />} />
            <Route path="/ask" element={<Ask />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/book/:id" element={<BookDetail />} />
            <Route path="/book/:id/read" element={<BookReader />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
