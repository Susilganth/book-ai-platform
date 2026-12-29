// Centralized API configuration.
// Uses REACT_APP_API_URL when set (e.g. production or LAN),
// otherwise defaults to the current host on port 8000 for local development.
const defaultHost =
  typeof window !== "undefined" && window.location.hostname
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : "http://127.0.0.1:8000";

export const API_BASE_URL = (
  process.env.REACT_APP_API_URL || defaultHost
).replace(/\/+$/, "");

export function apiUrl(path) {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}
