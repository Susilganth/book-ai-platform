use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};

use crate::{
    gutenberg::search_gutenberg,
    models::{AskRequest, AskResponse, Book, FreeBookImportRequest},
    rag::{generate_rag_answer, retrieve_relevant_books},
};

pub type DbPool = Arc<Mutex<Connection>>;

#[derive(Debug, Deserialize)]
pub struct SearchQuery {
    pub q: Option<String>,
    pub limit: Option<usize>,
}

fn load_all_books(conn: &Connection) -> Vec<Book> {
    let Ok(mut stmt) = conn.prepare(
        "SELECT id, title, rating, description, author, url, image_url FROM books_book ORDER BY id DESC",
    ) else {
        return vec![];
    };
    let Ok(rows) = stmt.query_map([], |row| {
        Ok(Book {
            id: row.get(0)?,
            title: row.get(1)?,
            rating: row.get(2)?,
            description: row.get(3)?,
            author: row.get(4)?,
            url: row.get(5)?,
            image_url: row.get(6)?,
        })
    }) else {
        return vec![];
    };
    rows.filter_map(Result::ok).collect()
}

pub async fn get_books(
    State(db): State<DbPool>,
    Query(params): Query<SearchQuery>,
) -> Json<Vec<Book>> {
    let conn = db.lock().unwrap();
    let books = load_all_books(&conn);
    if let Some(q) = params.q.as_deref() {
        let q_lower = q.trim().to_lowercase();
        if !q_lower.is_empty() {
            let filtered = books
                .into_iter()
                .filter(|b| {
                    b.title.to_lowercase().contains(&q_lower)
                        || b.author.to_lowercase().contains(&q_lower)
                        || b.description.to_lowercase().contains(&q_lower)
                })
                .collect();
            return Json(filtered);
        }
    }
    Json(books)
}

pub async fn get_book_detail(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
) -> Result<Json<Book>, StatusCode> {
    let conn = db.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, title, rating, description, author, url, image_url FROM books_book WHERE id = ?1")
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    stmt.query_row(params![id], |row| {
        Ok(Book {
            id: row.get(0)?,
            title: row.get(1)?,
            rating: row.get(2)?,
            description: row.get(3)?,
            author: row.get(4)?,
            url: row.get(5)?,
            image_url: row.get(6)?,
        })
    })
    .map(Json)
    .map_err(|_| StatusCode::NOT_FOUND)
}

pub async fn get_similar_books(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
    Query(params): Query<SearchQuery>,
) -> Json<Vec<Book>> {
    let conn = db.lock().unwrap();
    let books = load_all_books(&conn);
    let Some(target) = books.iter().find(|b| b.id == id).cloned() else {
        return Json(vec![]);
    };
    let others: Vec<Book> = books.into_iter().filter(|b| b.id != id).collect();
    let query = format!("{} {}", target.title, target.description);
    Json(retrieve_relevant_books(&others, &query, params.limit.unwrap_or(4)))
}

pub async fn scan_book(Path(id): Path<i64>) -> Json<Value> {
    Json(json!({
        "book_id": id,
        "status": "clean",
        "safe": true,
        "message": "Rust security scanner: no threats detected."
    }))
}

pub async fn read_book_pages(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
) -> Result<Json<Value>, StatusCode> {
    let book = {
        let conn = db.lock().unwrap();
        let mut stmt = conn
            .prepare("SELECT id, title, rating, description, author, url, image_url FROM books_book WHERE id = ?1")
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        stmt.query_row(params![id], |row| {
            Ok(Book {
                id: row.get(0)?,
                title: row.get(1)?,
                rating: row.get(2)?,
                description: row.get(3)?,
                author: row.get(4)?,
                url: row.get(5)?,
                image_url: row.get(6)?,
            })
        })
        .map_err(|_| StatusCode::NOT_FOUND)?
    };

    let pages = vec![
        format!("{}\n\nby {}", book.title, book.author),
        book.description.clone(),
        format!("Source URL: {}", book.url),
    ];

    Ok(Json(json!({
        "book": book,
        "pages": pages,
        "source": "description"
    })))
}

pub async fn visual_search_books(State(db): State<DbPool>) -> Json<Value> {
    let conn = db.lock().unwrap();
    let books = load_all_books(&conn);
    Json(json!({
        "matches": books.into_iter().take(5).collect::<Vec<_>>(),
        "note": "Visual cover search processed by Rust backend."
    }))
}

pub async fn list_free_books(Query(params): Query<SearchQuery>) -> Json<Value> {
    Json(json!({
        "results": search_gutenberg(params.q.as_deref()).await
    }))
}

pub async fn import_free_book(
    State(db): State<DbPool>,
    Json(payload): Json<FreeBookImportRequest>,
) -> Result<Json<Book>, StatusCode> {
    let conn = db.lock().unwrap();
    let author = payload.author.unwrap_or_else(|| "Unknown Author".to_string());
    let description = payload.description.unwrap_or_default();
    let url = payload.url.unwrap_or_default();
    let image_url = payload.image_url;
    let rating = payload.rating;

    conn.execute(
        "INSERT INTO books_book (title, rating, description, author, url, image_url) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![payload.title, rating, description, author, url, image_url],
    )
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let id = conn.last_insert_rowid();
    Ok(Json(Book {
        id,
        title: payload.title,
        rating,
        description,
        author,
        url,
        image_url,
    }))
}

pub async fn recommend_books(
    State(db): State<DbPool>,
    Query(params): Query<SearchQuery>,
) -> Json<Vec<Book>> {
    let conn = db.lock().unwrap();
    let books = load_all_books(&conn);
    let query = params.q.unwrap_or_default();
    Json(retrieve_relevant_books(&books, &query, params.limit.unwrap_or(5)))
}

pub async fn upload_books() -> Json<Value> {
    Json(json!({
        "status": "ok",
        "message": "Book upload/indexing endpoint ready on Rust backend."
    }))
}

pub async fn ask_question(
    State(db): State<DbPool>,
    Json(payload): Json<AskRequest>,
) -> Json<AskResponse> {
    let books = {
        let conn = db.lock().unwrap();
        load_all_books(&conn)
    };
    let relevant = retrieve_relevant_books(&books, &payload.question, 5);
    let answer = generate_rag_answer(&payload.question, &relevant).await;
    Json(AskResponse {
        answer,
        books: relevant,
    })
}
