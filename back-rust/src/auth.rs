use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use rand::RngCore;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::routes::DbPool;

#[derive(Debug, Clone, Serialize)]
pub struct UserPublic {
    pub id: i64,
    pub username: String,
    pub email: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: UserPublic,
}

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub username: String,
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

pub fn init_auth_tables(conn: &Connection) {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            password_salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )
    .expect("Failed to initialize users table");
    conn.execute(
        "CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        [],
    )
    .expect("Failed to initialize sessions table");
}

pub fn hash_password(password: &str, salt_hex: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(salt_hex.as_bytes());
    hasher.update(password.as_bytes());
    hex::encode(hasher.finalize())
}

fn random_hex(len_bytes: usize) -> String {
    let mut bytes = vec![0u8; len_bytes];
    rand::thread_rng().fill_bytes(&mut bytes);
    hex::encode(bytes)
}

fn extract_bearer(headers: &HeaderMap) -> Option<String> {
    let val = headers.get("authorization")?.to_str().ok()?;
    val.strip_prefix("Bearer ").map(|t| t.trim().to_string())
}

pub async fn register(
    State(db): State<DbPool>,
    Json(payload): Json<RegisterRequest>,
) -> Result<Json<AuthResponse>, (StatusCode, String)> {
    let username = payload.username.trim().to_string();
    let email = payload.email.trim().to_lowercase();
    if username.len() < 2 || !email.contains('@') || payload.password.len() < 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            "Username (2+ chars), valid email, and password (6+ chars) are required.".to_string(),
        ));
    }

    let salt = random_hex(16);
    let pw_hash = hash_password(&payload.password, &salt);
    let token = random_hex(32);

    let conn = db.lock().unwrap();
    conn.execute(
        "INSERT INTO users (username, email, password_salt, password_hash) VALUES (?1, ?2, ?3, ?4)",
        params![username, email, salt, pw_hash],
    )
    .map_err(|_| (StatusCode::CONFLICT, "Username or email already exists.".to_string()))?;

    let user_id = conn.last_insert_rowid();
    conn.execute(
        "INSERT INTO sessions (token, user_id) VALUES (?1, ?2)",
        params![token, user_id],
    )
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, "Could not create session.".to_string()))?;

    Ok(Json(AuthResponse {
        token,
        user: UserPublic {
            id: user_id,
            username,
            email,
        },
    }))
}

pub async fn login(
    State(db): State<DbPool>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<AuthResponse>, (StatusCode, String)> {
    let email = payload.email.trim().to_lowercase();
    let conn = db.lock().unwrap();
    let row = conn
        .query_row(
            "SELECT id, username, email, password_salt, password_hash FROM users WHERE email = ?1",
            params![email],
            |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                ))
            },
        )
        .map_err(|_| (StatusCode::UNAUTHORIZED, "Invalid email or password.".to_string()))?;

    let computed = hash_password(&payload.password, &row.3);
    if computed != row.4 {
        return Err((StatusCode::UNAUTHORIZED, "Invalid email or password.".to_string()));
    }

    let token = random_hex(32);
    conn.execute(
        "INSERT INTO sessions (token, user_id) VALUES (?1, ?2)",
        params![token, row.0],
    )
    .map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, "Could not create session.".to_string()))?;

    Ok(Json(AuthResponse {
        token,
        user: UserPublic {
            id: row.0,
            username: row.1,
            email: row.2,
        },
    }))
}

pub async fn me(
    State(db): State<DbPool>,
    headers: HeaderMap,
) -> Result<Json<UserPublic>, StatusCode> {
    let token = extract_bearer(&headers).ok_or(StatusCode::UNAUTHORIZED)?;
    let conn = db.lock().unwrap();
    conn.query_row(
        "SELECT u.id, u.username, u.email
         FROM sessions s JOIN users u ON s.user_id = u.id
         WHERE s.token = ?1",
        params![token],
        |r| {
            Ok(UserPublic {
                id: r.get(0)?,
                username: r.get(1)?,
                email: r.get(2)?,
            })
        },
    )
    .map(Json)
    .map_err(|_| StatusCode::UNAUTHORIZED)
}

pub async fn logout(State(db): State<DbPool>, headers: HeaderMap) -> StatusCode {
    if let Some(token) = extract_bearer(&headers) {
        let conn = db.lock().unwrap();
        let _ = conn.execute("DELETE FROM sessions WHERE token = ?1", params![token]);
    }
    StatusCode::NO_CONTENT
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_hash_is_deterministic_with_same_salt() {
        let h1 = hash_password("secret123", "abcd");
        let h2 = hash_password("secret123", "abcd");
        let h3 = hash_password("secret123", "efgh");
        assert_eq!(h1, h2);
        assert_ne!(h1, h3);
    }
}
