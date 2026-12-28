# 📚 Book AI Platform — Rust Backend Release (`rust-version`)

This branch swaps the Django backend for a **Rust (Axum + Tokio + SQLite)** backend in `back-rust/` while keeping the React frontend (`frontend/`).

---

## ✅ Prerequisites

| Requirement | Recommended Version | Notes |
| --- | --- | --- |
| **Git** | Latest | To clone the repository |
| **Rust & Cargo** | Latest stable (`rustup`) | Required for the Rust backend |
| **Node.js & npm** | Node 18+ (LTS) | Required for React frontend |
| **LM Studio** | Latest | Required for local LLM inference (`http://127.0.0.1:1234`) |

---

## 📥 1. Download the Project

Open a terminal (Command Prompt / PowerShell on Windows, Terminal on macOS/Linux) and run:

```bash
git clone -b rust-version https://github.com/Susilganth/book-ai-platform.git
cd book-ai-platform
```

---

## 🖥️ 2. Setup by Device / OS

### Windows (PowerShell / Command Prompt)

#### Backend (Rust / Axum)
```powershell
cd back-rust
cargo run --release
```

#### Frontend (open a new terminal)
```powershell
cd frontend
npm install
npm start
```

---

### macOS (Terminal)

#### Backend (Rust / Axum)
```bash
cd back-rust
cargo run --release
```

#### Frontend (open a new terminal)
```bash
cd frontend
npm install
npm start
```

---

### Linux (Ubuntu / Debian / Arch / Fedora)

#### Backend (Rust / Axum)
```bash
cd back-rust
cargo run --release
```

#### Frontend (open a new terminal)
```bash
cd frontend
npm install
npm start
```

*(Optional)* A Linux desktop installer script is also included at `packaging/linux/install-bookai-app.sh`.

---

### 📱 Mobile / Tablet (PWA)

1. Run the backend and frontend on your host computer on the same Wi-Fi network:
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```
2. Open `http://<YOUR_PC_LOCAL_IP>:3000` in your mobile browser (Chrome on Android, Safari on iOS).
3. Tap **Add to Home Screen** / **Install App** to use it as a Progressive Web App (PWA).

---

## 🤖 3. Local LLM Setup (Required for AI Features)

1. Download and install **LM Studio** for your OS (Windows / macOS / Linux).
2. Download a compatible model (e.g., **Mistral 7B Instruct**).
3. Open the **Local Server** tab in LM Studio and start the server on port `1234` (`http://127.0.0.1:1234`).

---

## 🌐 Access URLs

- **Frontend App:** `http://localhost:3000`
- **Backend API:** `http://127.0.0.1:8000`
- **LM Studio Server:** `http://127.0.0.1:1234`

---

## 🛠️ Compatibility & Troubleshooting

- **Python version issues:** If `pip install -r requirements.txt` fails on Python 3.13+, use Python 3.10–3.12.
- **Port already in use:** Change the backend port with `python manage.py runserver 8001` or frontend port with `PORT=3001 npm start` (macOS/Linux) / `$env:PORT=3001; npm start` (Windows PowerShell).
- **Environment variables:** Always ensure `.env` exists in `back/backend/` (copied from `.env.example`) before running migrations or starting the server.
- **Mobile / LAN access:** Make sure your firewall allows incoming connections on ports `3000` and `8000`.
