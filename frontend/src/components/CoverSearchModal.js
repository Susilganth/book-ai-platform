import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { apiUrl } from "../api";

function CoverSearchModal({ isOpen, onClose, onApplyQuery }) {
  const [mode, setMode] = useState("upload"); // "upload" | "camera"
  const [previewUrl, setPreviewUrl] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [capturedBase64, setCapturedBase64] = useState(null);
  const [hint, setHint] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen || mode !== "camera") {
      stopCamera();
      return;
    }
    setError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Camera access is not supported in this browser.");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => setError("Unable to access camera. Please allow camera permission or use Upload."));

    return () => stopCamera();
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setSelectedFile(file);
    setCapturedBase64(null);
    setPreviewUrl(URL.createObjectURL(file));
    setResult(null);
    setError("");
  };

  const handleCapture = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    setCapturedBase64(dataUrl);
    setSelectedFile(null);
    setPreviewUrl(dataUrl);
    setResult(null);
  };

  const handleSearch = async () => {
    if (!selectedFile && !capturedBase64) {
      setError("Please upload or capture a book cover image first.");
      return;
    }
    setScanning(true);
    setError("");
    try {
      let res;
      if (selectedFile) {
        const form = new FormData();
        form.append("image", selectedFile);
        if (hint.trim()) form.append("hint", hint.trim());
        res = await axios.post(apiUrl("/api/books/visual-search/"), form);
      } else {
        res = await axios.post(apiUrl("/api/books/visual-search/"), {
          image_base64: capturedBase64,
          hint: hint.trim(),
        });
      }
      setResult(res.data);
    } catch (err) {
      setError(err?.response?.data?.error || "Visual search failed. Make sure the backend is running.");
    } finally {
      setScanning(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.78)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "20px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "620px",
          background: "#121212",
          border: "1px solid #262626",
          borderRadius: "18px",
          padding: "26px",
          maxHeight: "90vh",
          overflowY: "auto",
          boxShadow: "0 24px 60px rgba(0,0,0,0.65)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
          <div>
            <div style={{ fontSize: "11px", letterSpacing: "0.18em", color: "#c9a96e", textTransform: "uppercase", fontWeight: 600 }}>
              Visual Book Finder
            </div>
            <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "24px", fontWeight: 400, color: "#f0ece4", margin: "4px 0 0" }}>
              Scan Book Cover
            </h2>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            style={{ background: "#1b1b1b", color: "#999", border: "1px solid #2a2a2a", borderRadius: "8px", padding: "6px 12px", cursor: "pointer" }}
          >
            ✕
          </button>
        </div>

        {/* MODE TABS */}
        <div style={{ display: "flex", gap: "8px", marginBottom: "18px" }}>
          {[
            { id: "upload", label: "Upload Cover Image" },
            { id: "camera", label: "Use Camera" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id)}
              style={{
                flex: 1,
                padding: "10px",
                borderRadius: "10px",
                border: mode === tab.id ? "1px solid #c9a96e" : "1px solid #242424",
                background: mode === tab.id ? "rgba(201,169,110,0.12)" : "#171717",
                color: mode === tab.id ? "#c9a96e" : "#888",
                fontWeight: 600,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* UPLOAD PANEL */}
        {mode === "upload" && (
          <label
            style={{
              display: "block",
              border: "1px dashed #333",
              borderRadius: "12px",
              padding: "22px",
              textAlign: "center",
              cursor: "pointer",
              background: "#0d0d0d",
              marginBottom: "14px",
            }}
          >
            <input type="file" accept="image/*" onChange={handleFileChange} style={{ display: "none" }} />
            <div style={{ color: "#c9a96e", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
              Click to select a book cover image
            </div>
            <div style={{ color: "#666", fontSize: "12px" }}>JPG, PNG, or WebP</div>
          </label>
        )}

        {/* CAMERA PANEL */}
        {mode === "camera" && (
          <div style={{ marginBottom: "14px" }}>
            <div style={{ borderRadius: "12px", overflow: "hidden", background: "#000", border: "1px solid #222", marginBottom: "10px" }}>
              <video ref={videoRef} autoPlay playsInline style={{ width: "100%", maxHeight: "240px", objectFit: "cover", display: "block" }} />
            </div>
            <button
              onClick={handleCapture}
              style={{
                width: "100%",
                padding: "10px",
                borderRadius: "10px",
                background: "#1e1e1e",
                color: "#f0ece4",
                border: "1px solid #333",
                fontWeight: 600,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Capture Cover Snapshot
            </button>
          </div>
        )}

        {/* PREVIEW */}
        {previewUrl && (
          <div style={{ display: "flex", gap: "14px", alignItems: "center", background: "#0e0e0e", border: "1px solid #222", borderRadius: "12px", padding: "10px", marginBottom: "14px" }}>
            <img src={previewUrl} alt="Cover preview" style={{ width: "64px", height: "88px", objectFit: "cover", borderRadius: "8px" }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: "12px", color: "#aaa", marginBottom: "6px" }}>Cover image ready</div>
              <input
                type="text"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="Optional: type visible words on cover..."
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  background: "#161616",
                  color: "#f0ece4",
                  border: "1px solid #2a2a2a",
                  borderRadius: "8px",
                  padding: "8px 10px",
                  fontSize: "12.5px",
                  outline: "none",
                }}
              />
            </div>
          </div>
        )}

        {error && (
          <div style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)", color: "#fca5a5", borderRadius: "10px", padding: "10px 12px", fontSize: "12.5px", marginBottom: "14px" }}>
            {error}
          </div>
        )}

        <button
          onClick={handleSearch}
          disabled={scanning}
          style={{
            width: "100%",
            padding: "12px",
            borderRadius: "10px",
            border: "none",
            background: "#c9a96e",
            color: "#0a0a0a",
            fontWeight: 700,
            fontSize: "13.5px",
            cursor: scanning ? "wait" : "pointer",
            opacity: scanning ? 0.7 : 1,
          }}
        >
          {scanning ? "Identifying Book & Author..." : "Identify Book & Search"}
        </button>

        {/* RESULT */}
        {result && (
          <div style={{ marginTop: "18px", background: "#0d0d0d", border: "1px solid #242424", borderRadius: "12px", padding: "14px" }}>
            <div style={{ fontSize: "11px", color: "#c9a96e", textTransform: "uppercase", letterSpacing: "0.14em", marginBottom: "6px" }}>
              Detection Result ({result.method})
            </div>
            <div style={{ fontSize: "15px", fontWeight: 600, color: "#f0ece4" }}>
              {result.detected_title || "No exact title detected"}
            </div>
            {result.detected_author && (
              <div style={{ fontSize: "13px", color: "#888", marginTop: "2px" }}>by {result.detected_author}</div>
            )}

            {result.detected_title && (
              <button
                onClick={() => {
                  onApplyQuery(result.detected_title);
                  stopCamera();
                  onClose();
                }}
                style={{
                  marginTop: "10px",
                  background: "#1f1f1f",
                  color: "#c9a96e",
                  border: "1px solid #333",
                  borderRadius: "8px",
                  padding: "7px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Filter Library by "{result.detected_title}"
              </button>
            )}

            {result.books && result.books.length > 0 && (
              <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
                {result.books.map((b) => (
                  <Link
                    key={b.id}
                    to={`/book/${b.id}`}
                    onClick={() => {
                      stopCamera();
                      onClose();
                    }}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      background: "#151515",
                      border: "1px solid #222",
                      borderRadius: "8px",
                      padding: "8px 12px",
                      textDecoration: "none",
                      color: "#f0ece4",
                      fontSize: "13px",
                    }}
                  >
                    <span>
                      {b.title} <span style={{ color: "#666" }}>— {b.author}</span>
                    </span>
                    <span style={{ color: "#c9a96e", fontSize: "12px" }}>Open →</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default CoverSearchModal;
