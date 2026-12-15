"""Security and malware-indicator scanner for book URLs and multi-format ebook files."""

from __future__ import annotations

import base64
import hashlib
import io
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import zipfile
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import requests

DANGEROUS_EXTENSIONS = (
    ".exe",
    ".msi",
    ".bat",
    ".cmd",
    ".ps1",
    ".vbs",
    ".vbe",
    ".js",
    ".jse",
    ".scr",
    ".pif",
    ".apk",
    ".dmg",
    ".pkg",
    ".sh",
    ".iso",
)

URL_SHORTENERS = {
    "bit.ly",
    "tinyurl.com",
    "t.co",
    "goo.gl",
    "ow.ly",
    "is.gd",
    "cutt.ly",
    "rb.gy",
}

PDF_SUSPICIOUS_TOKENS = (
    b"/JavaScript",
    b"/JS",
    b"/Launch",
    b"/OpenAction",
    b"/AA",
    b"/EmbeddedFile",
)


def _summarize_risk(score: int) -> str:
    if score >= 60:
        return "high_risk"
    if score >= 25:
        return "caution"
    return "safe"


def _scan_virustotal_url(url: str) -> Optional[Dict[str, str]]:
    vt_key = os.environ.get("VIRUSTOTAL_API_KEY")
    if not vt_key:
        return None
    try:
        url_id = base64.urlsafe_b64encode(url.encode("utf-8")).decode("ascii").rstrip("=")
        resp = requests.get(
            f"https://www.virustotal.com/api/v3/urls/{url_id}",
            headers={"x-apikey": vt_key},
            timeout=5,
        )
        if resp.status_code != 200:
            return None
        stats = resp.json().get("data", {}).get("attributes", {}).get("last_analysis_stats", {})
        malicious = int(stats.get("malicious", 0))
        suspicious = int(stats.get("suspicious", 0))
        if malicious > 0 or suspicious > 0:
            return {
                "severity": "high",
                "detail": f"VirusTotal flagged URL (malicious={malicious}, suspicious={suspicious}).",
                "score": str(min(90, malicious * 25 + suspicious * 15)),
            }
    except Exception:
        return None
    return None


def _scan_virustotal_hash(sha256: str) -> Optional[Dict[str, str]]:
    vt_key = os.environ.get("VIRUSTOTAL_API_KEY")
    if not vt_key:
        return None
    try:
        resp = requests.get(
            f"https://www.virustotal.com/api/v3/files/{sha256}",
            headers={"x-apikey": vt_key},
            timeout=5,
        )
        if resp.status_code != 200:
            return None
        stats = resp.json().get("data", {}).get("attributes", {}).get("last_analysis_stats", {})
        malicious = int(stats.get("malicious", 0))
        suspicious = int(stats.get("suspicious", 0))
        if malicious > 0 or suspicious > 0:
            return {
                "severity": "high",
                "detail": f"VirusTotal flagged file SHA-256 (malicious={malicious}, suspicious={suspicious}).",
                "score": str(min(95, malicious * 25 + suspicious * 15)),
            }
    except Exception:
        return None
    return None


def _scan_with_clamav(raw_bytes: bytes) -> Optional[Dict[str, str]]:
    """Scan bytes using clamd (if available) or clamscan CLI fallback."""
    # 1. Try clamd Python client
    try:
        import clamd

        host = os.environ.get("CLAMD_HOST", "127.0.0.1")
        port = int(os.environ.get("CLAMD_PORT", "3310"))
        sock_path = os.environ.get("CLAMD_SOCKET")
        cd = clamd.ClamdUnixSocket(sock_path) if sock_path else clamd.ClamdNetworkSocket(host, port)
        res = cd.instream(io.BytesIO(raw_bytes))
        stream_res = res.get("stream")
        if stream_res and stream_res[0] == "FOUND":
            return {
                "severity": "high",
                "detail": f"ClamAV detected malware signature: {stream_res[1]}",
            }
        return {"severity": "info", "detail": "ClamAV scan clean."}
    except Exception:
        pass

    # 2. Fallback to clamscan CLI if installed
    clamscan = shutil.which("clamscan")
    if not clamscan:
        return None
    try:
        with tempfile.NamedTemporaryFile(delete=True) as tmp:
            tmp.write(raw_bytes)
            tmp.flush()
            proc = subprocess.run(
                [clamscan, "--no-summary", tmp.name],
                capture_output=True,
                text=True,
                timeout=15,
                check=False,
            )
            if proc.returncode == 1:
                return {
                    "severity": "high",
                    "detail": f"ClamAV detected malware: {proc.stdout.strip()}",
                }
            if proc.returncode == 0:
                return {"severity": "info", "detail": "ClamAV CLI scan clean."}
    except Exception:
        pass
    return None


def scan_book_url(url: Optional[str]) -> Dict[str, Any]:
    """Analyze a book's external URL for phishing, insecure transport, or executable payloads."""
    findings: List[Dict[str, str]] = []
    risk_score = 0

    if not url or not str(url).strip():
        return {
            "target": "url",
            "status": "caution",
            "risk_score": 25,
            "findings": [{"severity": "medium", "detail": "No external URL provided for this book."}],
        }

    parsed = urlparse(str(url).strip())
    scheme = (parsed.scheme or "").lower()
    host = (parsed.hostname or "").lower()
    path = (parsed.path or "").lower()

    if scheme != "https":
        risk_score += 25
        findings.append(
            {
                "severity": "medium",
                "detail": f"Insecure URL scheme '{scheme or 'missing'}' (expected HTTPS).",
            }
        )

    if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", host):
        risk_score += 40
        findings.append(
            {
                "severity": "high",
                "detail": f"URL points directly to an IP address ({host}) instead of a domain.",
            }
        )

    if "xn--" in host:
        risk_score += 30
        findings.append(
            {
                "severity": "medium",
                "detail": "Domain uses punycode (xn--), which can be used in lookalike phishing URLs.",
            }
        )

    if host in URL_SHORTENERS:
        risk_score += 25
        findings.append(
            {
                "severity": "medium",
                "detail": f"URL uses a link shortener ({host}), hiding the final destination.",
            }
        )

    for ext in DANGEROUS_EXTENSIONS:
        if path.endswith(ext):
            risk_score += 70
            findings.append(
                {
                    "severity": "high",
                    "detail": f"URL points to a potentially dangerous executable/script ({ext}).",
                }
            )
            break

    if re.search(r"\.(pdf|epub|mobi|zip|txt)\.(exe|bat|ps1|scr|js|vbs)$", path):
        risk_score += 80
        findings.append(
            {
                "severity": "high",
                "detail": "Double file extension detected (common malware disguise).",
            }
        )

    vt_res = _scan_virustotal_url(str(url))
    if vt_res:
        risk_score += int(vt_res.pop("score", "50"))
        findings.append(vt_res)

    if not findings:
        findings.append({"severity": "info", "detail": "HTTPS URL with no known malicious indicators."})

    risk_score = min(100, risk_score)
    return {
        "target": "url",
        "url": url,
        "status": _summarize_risk(risk_score),
        "risk_score": risk_score,
        "findings": findings,
    }


def _scan_zip_entries(raw_bytes: bytes) -> tuple[int, List[Dict[str, str]]]:
    score = 0
    findings: List[Dict[str, str]] = []
    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            names = zf.namelist()
            bad_entries = [n for n in names if n.lower().endswith(DANGEROUS_EXTENSIONS)]
            if bad_entries:
                score += 65
                findings.append(
                    {
                        "severity": "high",
                        "detail": f"Archive contains executable/script entries: {', '.join(bad_entries[:5])}",
                    }
                )
            traversal = [n for n in names if ".." in n.split("/") or n.startswith("/")]
            if traversal:
                score += 60
                findings.append(
                    {
                        "severity": "high",
                        "detail": f"Archive contains path-traversal entries (Zip Slip): {', '.join(traversal[:3])}",
                    }
                )
            macros = [n for n in names if n.lower().endswith("vbaproject.bin")]
            if macros:
                score += 65
                findings.append(
                    {
                        "severity": "high",
                        "detail": "Document archive contains embedded VBA macros (vbaProject.bin).",
                    }
                )
    except zipfile.BadZipFile:
        score += 30
        findings.append({"severity": "medium", "detail": "Corrupted or invalid ZIP/EPUB/DOCX archive."})
    return score, findings


def _scan_tar_entries(raw_bytes: bytes) -> tuple[int, List[Dict[str, str]]]:
    score = 0
    findings: List[Dict[str, str]] = []
    try:
        with tarfile.open(fileobj=io.BytesIO(raw_bytes), mode="r:*") as tf:
            names = [m.name for m in tf.getmembers()]
            bad_entries = [n for n in names if n.lower().endswith(DANGEROUS_EXTENSIONS)]
            if bad_entries:
                score += 65
                findings.append(
                    {
                        "severity": "high",
                        "detail": f"TAR archive contains executable/script entries: {', '.join(bad_entries[:5])}",
                    }
                )
            traversal = [n for n in names if ".." in n.split("/") or n.startswith("/")]
            if traversal:
                score += 60
                findings.append(
                    {
                        "severity": "high",
                        "detail": f"TAR archive contains path-traversal entries: {', '.join(traversal[:3])}",
                    }
                )
    except tarfile.TarError:
        score += 30
        findings.append({"severity": "medium", "detail": "Corrupted or invalid TAR/TGZ archive."})
    return score, findings


def scan_book_file(filename: str, raw_bytes: bytes) -> Dict[str, Any]:
    """Inspect an uploaded ebook or archive (.pdf, .epub, .zip, .cbz, .tar, .docx, .rtf, etc.)."""
    findings: List[Dict[str, str]] = []
    risk_score = 0
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    lower_name = (filename or "").lower()

    # 1. Executable magic bytes check (PE 'MZ', ELF '\x7fELF', Mach-O)
    if raw_bytes.startswith(b"MZ") or raw_bytes.startswith(b"\x7fELF") or raw_bytes[:4] in (
        b"\xfe\xed\xfa\xce",
        b"\xfe\xed\xfa\xcf",
        b"\xcf\xfa\xed\xfe",
    ):
        risk_score += 95
        findings.append(
            {
                "severity": "high",
                "detail": "File header is a compiled executable binary disguised as a book file!",
            }
        )

    # 2. PDF active content inspection
    if lower_name.endswith(".pdf") or raw_bytes.startswith(b"%PDF"):
        if not raw_bytes.startswith(b"%PDF") and risk_score == 0:
            risk_score += 35
            findings.append(
                {
                    "severity": "medium",
                    "detail": "File has .pdf extension but lacks a valid %PDF header.",
                }
            )
        hits = [tok.decode("ascii") for tok in PDF_SUSPICIOUS_TOKENS if tok in raw_bytes]
        if hits:
            risk_score += 30 + min(40, len(hits) * 10)
            findings.append(
                {
                    "severity": "high" if any(h in hits for h in ("/Launch", "/JavaScript", "/JS")) else "medium",
                    "detail": f"PDF contains active/embedded objects: {', '.join(hits)}",
                }
            )

    # 3. ZIP-based formats (.zip, .cbz, .epub, .docx, .docm)
    elif lower_name.endswith((".zip", ".cbz", ".epub", ".docx", ".docm")) or raw_bytes.startswith(b"PK\x03\x04"):
        z_score, z_findings = _scan_zip_entries(raw_bytes)
        risk_score += z_score
        findings.extend(z_findings)

    # 4. TAR / GZ formats (.tar, .tar.gz, .tgz)
    elif lower_name.endswith((".tar", ".tar.gz", ".tgz")):
        t_score, t_findings = _scan_tar_entries(raw_bytes)
        risk_score += t_score
        findings.extend(t_findings)

    # 5. RTF embedded OLE object check
    elif lower_name.endswith(".rtf") or raw_bytes.startswith(b"{\\rtf"):
        if b"\\objdata" in raw_bytes or b"\\objautlink" in raw_bytes:
            risk_score += 65
            findings.append(
                {
                    "severity": "high",
                    "detail": "RTF file contains embedded OLE objects (\\objdata / \\objautlink).",
                }
            )

    # 6. Optional VirusTotal SHA-256 lookup
    vt_file = _scan_virustotal_hash(sha256)
    if vt_file:
        risk_score += int(vt_file.pop("score", "50"))
        findings.append(vt_file)

    # 7. Optional ClamAV antivirus scan
    clam_res = _scan_with_clamav(raw_bytes)
    if clam_res:
        if clam_res["severity"] == "high":
            risk_score += 90
        findings.append(clam_res)

    if not findings:
        findings.append({"severity": "info", "detail": "No executable headers, scripts, or active payloads detected."})

    risk_score = min(100, risk_score)
    return {
        "target": "file",
        "filename": filename,
        "sha256": sha256,
        "size_bytes": len(raw_bytes),
        "status": _summarize_risk(risk_score),
        "risk_score": risk_score,
        "findings": findings,
    }
