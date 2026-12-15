# 📚 Book AI Platform — Download & Setup Guide

Cross-platform instructions to download, install, and run **Book AI Platform** on **Windows**, **macOS**, **Linux**, and **Mobile (PWA)**.

---

## ✅ Prerequisites & Compatibility

Ensure the following are installed on your device before starting:

| Requirement | Recommended Version | Notes |
| --- | --- | --- |
| **Git** | Latest | To clone the repository |
| **Python** | 3.10 – 3.12 | Required for Django backend & AI/RAG packages |
| **Node.js & npm** | Node 18+ (LTS) | Required for React frontend |
| **LM Studio** | Latest | Required for local LLM inference (`http://127.0.0.1:1234`) |

---

## 📥 1. Download the Project

Open a terminal (Command Prompt / PowerShell on Windows, Terminal on macOS/Linux) and run:

```bash
git clone https://github.com/Susilganth/book-ai-platform.git
cd book-ai-platform
```

---

## 🖥️ 2. Setup by Device / OS

### Windows (PowerShell / Command Prompt)

#### Backend
```powershell
cd back\backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py runserver
```

#### Frontend (open a new terminal)
```powershell
cd frontend
npm install
npm start
```

---

### macOS (Terminal)

#### Backend
```bash
cd back/backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

#### Frontend (open a new terminal)
```bash
cd frontend
npm install
npm start
```

---

### Linux (Ubuntu / Debian / Arch / Fedora)

#### Backend
```bash
cd back/backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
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
