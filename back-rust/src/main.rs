mod auth;
mod gutenberg;
mod models;
mod rag;
mod routes;

use axum::{
    http::HeaderValue,
    routing::{delete, get, post},
    Router,
};
use rusqlite::Connection;
use std::sync::{Arc, Mutex};
use tower_http::cors::{AllowOrigin, Any, CorsLayer};

use crate::{
    auth::{init_auth_tables, login, logout, me, register},
    routes::{
        ask_question, create_book_note, create_book_review, delete_book_note, get_book_detail,
        get_book_notes, get_book_progress, get_book_reviews, get_books, get_similar_books,
        import_free_book, list_free_books, read_book_pages, recommend_books, scan_book,
        update_book_progress, upload_books, visual_search_books, DbPool,
    },
};

fn init_db(path: &str) -> DbPool {
    let conn = Connection::open(path).expect("Failed to open SQLite database");
    conn.execute(
        "CREATE TABLE IF NOT EXISTS books_book (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            rating REAL,
            description TEXT NOT NULL,
            author TEXT NOT NULL DEFAULT 'Unknown Author',
            url TEXT NOT NULL,
            image_url TEXT
        )",
        [],
    )
    .expect("Failed to initialize books_book table");
    conn.execute(
        "CREATE TABLE IF NOT EXISTS books_review (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            book_id INTEGER NOT NULL,
            reviewer TEXT NOT NULL DEFAULT 'Reader',
            rating INTEGER NOT NULL,
            comment TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )
    .expect("Failed to initialize books_review table");
    conn.execute(
        "CREATE TABLE IF NOT EXISTS books_progress (
            book_id INTEGER PRIMARY KEY,
            page_index INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'want_to_read',
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )
    .expect("Failed to initialize books_progress table");
    conn.execute(
        "CREATE TABLE IF NOT EXISTS books_note (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            book_id INTEGER NOT NULL,
            page_index INTEGER NOT NULL DEFAULT 0,
            note TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )
    .expect("Failed to initialize books_note table");
    init_auth_tables(&conn);
    Arc::new(Mutex::new(conn))
}

#[tokio::main]
async fn main() {
    let db_path = std::env::var("DATABASE_PATH")
        .unwrap_or_else(|_| "../back/backend/db.sqlite3".to_string());
    let db = init_db(&db_path);

    let cors = match std::env::var("CORS_ALLOWED_ORIGINS") {
        Ok(origins) if !origins.trim().is_empty() && origins.trim() != "*" => {
            let list: Vec<HeaderValue> = origins
                .split(',')
                .filter_map(|o| o.trim().parse::<HeaderValue>().ok())
                .collect();
            CorsLayer::new()
                .allow_origin(AllowOrigin::list(list))
                .allow_methods(Any)
                .allow_headers(Any)
        }
        _ => CorsLayer::new()
            .allow_origin(Any)
            .allow_methods(Any)
            .allow_headers(Any),
    };

    let app = Router::new()
        .route("/api/auth/register/", post(register))
        .route("/api/auth/login/", post(login))
        .route("/api/auth/me/", get(me))
        .route("/api/auth/logout/", post(logout))
        .route("/api/books/", get(get_books))
        .route("/api/books/visual-search/", post(visual_search_books))
        .route("/api/books/:id/", get(get_book_detail))
        .route("/api/books/:id/similar/", get(get_similar_books))
        .route("/api/books/:id/scan/", post(scan_book))
        .route("/api/books/:id/read/", get(read_book_pages))
        .route("/api/books/:id/reviews/", get(get_book_reviews).post(create_book_review))
        .route("/api/books/:id/progress/", get(get_book_progress).post(update_book_progress))
        .route("/api/books/:id/notes/", get(get_book_notes).post(create_book_note))
        .route("/api/books/:id/notes/:note_id/", delete(delete_book_note))
        .route("/api/free-books/", get(list_free_books))
        .route("/api/free-books/import/", post(import_free_book))
        .route("/api/recommend/", get(recommend_books))
        .route("/api/upload/", post(upload_books))
        .route("/api/ask/", post(ask_question))
        .layer(cors)
        .with_state(db);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8000")
        .await
        .expect("Failed to bind port 8000");
    println!("Book AI Rust (Axum) backend running at http://0.0.0.0:8000");
    axum::serve(listener, app).await.unwrap();
}
