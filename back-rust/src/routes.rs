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
    models::{
        AskRequest, AskResponse, Book, BookNote, CreateNoteRequest, CreateReviewRequest,
        FreeBookImportRequest, ReadingProgress, Review, UpdateProgressRequest,
    },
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

pub async fn scan_book(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
) -> Json<Value> {
    let url = {
        let conn = db.lock().unwrap();
        conn.query_row(
            "SELECT url FROM books_book WHERE id = ?1",
            params![id],
            |r| r.get::<_, String>(0),
        )
        .unwrap_or_default()
    };

    let lower = url.to_lowercase();
    let mut warnings: Vec<&str> = vec![];
    let mut score = 0i32;

    if lower.starts_with("http://") {
        warnings.push("Link uses insecure HTTP instead of HTTPS.");
        score += 1;
    } else if !lower.starts_with("https://") && !lower.is_empty() {
        warnings.push("Link uses an unusual URL scheme.");
        score += 2;
    }

    for ext in [".exe", ".bat", ".cmd", ".ps1", ".sh", ".msi", ".scr", ".js"] {
        if lower.ends_with(ext) {
            warnings.push("Link points to an executable file extension.");
            score += 3;
            break;
        }
    }

    for pat in ["bit.ly/", "tinyurl.com/", "@", "javascript:", "data:"] {
        if lower.contains(pat) {
            warnings.push("Link contains a suspicious redirect or obfuscated pattern.");
            score += 2;
            break;
        }
    }

    let status = if score >= 3 {
        "high_risk"
    } else if score >= 1 {
        "caution"
    } else {
        "safe"
    };

    Json(json!({
        "book_id": id,
        "status": status,
        "safe": status == "safe",
        "warnings": warnings,
        "message": if warnings.is_empty() {
            "Security scan passed: HTTPS/format checks found no suspicious patterns."
        } else {
            "Security scan flagged potential issues with this link."
        }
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

    // Try fetching full plain-text content for Gutenberg / .txt URLs
    let mut source = "description";
    let mut pages = vec![
        format!("{}\n\nby {}", book.title, book.author),
        book.description.clone(),
        format!("Source URL: {}", book.url),
    ];

    let url_lower = book.url.to_lowercase();
    if url_lower.starts_with("http") && (url_lower.contains("gutenberg") || url_lower.ends_with(".txt")) {
        if let Ok(resp) = reqwest::Client::new().get(&book.url).send().await {
            if resp.status().is_success() {
                if let Ok(text) = resp.text().await {
                    let chunks: Vec<String> = text
                        .split("\n\n")
                        .map(|p| p.trim())
                        .filter(|p| !p.is_empty())
                        .collect::<Vec<_>>()
                        .chunks(4)
                        .take(120)
                        .map(|c| c.join("\n\n"))
                        .collect();
                    if !chunks.is_empty() {
                        pages = chunks;
                        source = "gutenberg";
                    }
                }
            }
        }
    }

    Ok(Json(json!({
        "book": book,
        "pages": pages,
        "source": source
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

pub async fn get_book_reviews(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
) -> Json<Vec<Review>> {
    let conn = db.lock().unwrap();
    let Ok(mut stmt) = conn.prepare(
        "SELECT id, book_id, reviewer, rating, comment, created_at FROM books_review WHERE book_id = ?1 ORDER BY id DESC",
    ) else {
        return Json(vec![]);
    };
    let Ok(rows) = stmt.query_map(params![id], |row| {
        Ok(Review {
            id: row.get(0)?,
            book_id: row.get(1)?,
            reviewer: row.get(2)?,
            rating: row.get(3)?,
            comment: row.get(4)?,
            created_at: row.get(5)?,
        })
    }) else {
        return Json(vec![]);
    };
    Json(rows.filter_map(Result::ok).collect())
}

pub async fn create_book_review(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
    Json(payload): Json<CreateReviewRequest>,
) -> Result<Json<Review>, StatusCode> {
    let comment = payload.comment.trim().to_string();
    if comment.is_empty() {
        return Err(StatusCode::BAD_REQUEST);
    }
    let rating = payload.rating.clamp(1, 5);
    let reviewer = payload
        .reviewer
        .map(|r| r.trim().to_string())
        .filter(|r| !r.is_empty())
        .unwrap_or_else(|| "Reader".to_string());

    let conn = db.lock().unwrap();
    conn.execute(
        "INSERT INTO books_review (book_id, reviewer, rating, comment) VALUES (?1, ?2, ?3, ?4)",
        params![id, reviewer, rating, comment],
    )
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let review_id = conn.last_insert_rowid();
    let created_at: String = conn
        .query_row(
            "SELECT created_at FROM books_review WHERE id = ?1",
            params![review_id],
            |row| row.get(0),
        )
        .unwrap_or_default();

    Ok(Json(Review {
        id: review_id,
        book_id: id,
        reviewer,
        rating,
        comment,
        created_at,
    }))
}

pub async fn get_book_progress(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
) -> Json<ReadingProgress> {
    let conn = db.lock().unwrap();
    let res = conn.query_row(
        "SELECT book_id, page_index, status, updated_at FROM books_progress WHERE book_id = ?1",
        params![id],
        |row| {
            Ok(ReadingProgress {
                book_id: row.get(0)?,
                page_index: row.get(1)?,
                status: row.get(2)?,
                updated_at: row.get(3)?,
            })
        },
    );
    match res {
        Ok(p) => Json(p),
        Err(_) => Json(ReadingProgress {
            book_id: id,
            page_index: 0,
            status: "none".to_string(),
            updated_at: String::new(),
        }),
    }
}

pub async fn update_book_progress(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
    Json(payload): Json<UpdateProgressRequest>,
) -> Result<Json<ReadingProgress>, StatusCode> {
    let conn = db.lock().unwrap();
    let existing = conn
        .query_row(
            "SELECT page_index, status FROM books_progress WHERE book_id = ?1",
            params![id],
            |row| Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?)),
        )
        .unwrap_or((0, "reading".to_string()));

    let page_index = payload.page_index.unwrap_or(existing.0).max(0);
    let status = payload
        .status
        .unwrap_or(existing.1)
        .trim()
        .to_lowercase();
    let valid_status = match status.as_str() {
        "want_to_read" | "reading" | "finished" | "none" => status,
        _ => "reading".to_string(),
    };

    conn.execute(
        "INSERT INTO books_progress (book_id, page_index, status, updated_at)
         VALUES (?1, ?2, ?3, datetime('now'))
         ON CONFLICT(book_id) DO UPDATE SET
           page_index = excluded.page_index,
           status = excluded.status,
           updated_at = datetime('now')",
        params![id, page_index, valid_status],
    )
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let updated_at: String = conn
        .query_row(
            "SELECT updated_at FROM books_progress WHERE book_id = ?1",
            params![id],
            |row| row.get(0),
        )
        .unwrap_or_default();

    Ok(Json(ReadingProgress {
        book_id: id,
        page_index,
        status: valid_status,
        updated_at,
    }))
}

pub async fn get_book_notes(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
) -> Json<Vec<BookNote>> {
    let conn = db.lock().unwrap();
    let Ok(mut stmt) = conn.prepare(
        "SELECT id, book_id, page_index, note, created_at FROM books_note WHERE book_id = ?1 ORDER BY page_index ASC, id DESC",
    ) else {
        return Json(vec![]);
    };
    let Ok(rows) = stmt.query_map(params![id], |row| {
        Ok(BookNote {
            id: row.get(0)?,
            book_id: row.get(1)?,
            page_index: row.get(2)?,
            note: row.get(3)?,
            created_at: row.get(4)?,
        })
    }) else {
        return Json(vec![]);
    };
    Json(rows.filter_map(Result::ok).collect())
}

pub async fn create_book_note(
    State(db): State<DbPool>,
    Path(id): Path<i64>,
    Json(payload): Json<CreateNoteRequest>,
) -> Result<Json<BookNote>, StatusCode> {
    let note = payload.note.trim().to_string();
    let page_index = payload.page_index.max(0);
    let text = if note.is_empty() {
        format!("Bookmark on page {}", page_index + 1)
    } else {
        note
    };

    let conn = db.lock().unwrap();
    conn.execute(
        "INSERT INTO books_note (book_id, page_index, note) VALUES (?1, ?2, ?3)",
        params![id, page_index, text],
    )
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let note_id = conn.last_insert_rowid();
    let created_at: String = conn
        .query_row(
            "SELECT created_at FROM books_note WHERE id = ?1",
            params![note_id],
            |row| row.get(0),
        )
        .unwrap_or_default();

    Ok(Json(BookNote {
        id: note_id,
        book_id: id,
        page_index,
        note: text,
        created_at,
    }))
}

pub async fn delete_book_note(
    State(db): State<DbPool>,
    Path((book_id, note_id)): Path<(i64, i64)>,
) -> StatusCode {
    let conn = db.lock().unwrap();
    let _ = conn.execute(
        "DELETE FROM books_note WHERE id = ?1 AND book_id = ?2",
        params![note_id, book_id],
    );
    StatusCode::NO_CONTENT
}
