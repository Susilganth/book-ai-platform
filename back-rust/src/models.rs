use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Book {
    pub id: i64,
    pub title: String,
    pub rating: Option<f64>,
    pub description: String,
    pub author: String,
    pub url: String,
    pub image_url: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AskRequest {
    pub question: String,
}

#[derive(Debug, Serialize)]
pub struct AskResponse {
    pub answer: String,
    pub books: Vec<Book>,
}

#[derive(Debug, Deserialize)]
pub struct FreeBookImportRequest {
    pub title: String,
    pub author: Option<String>,
    pub description: Option<String>,
    pub url: Option<String>,
    pub image_url: Option<String>,
    pub rating: Option<f64>,
}
