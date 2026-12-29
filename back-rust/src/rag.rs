use crate::models::Book;
use serde_json::{json, Value};

/// Scores books against a query using weighted TF-style scoring:
/// title matches (4x), author matches (3x), description matches (1x), plus exact phrase bonus (5x).
pub fn retrieve_relevant_books(books: &[Book], query: &str, limit: usize) -> Vec<Book> {
    let q_lower = query.trim().to_lowercase();
    let terms: Vec<String> = q_lower
        .split_whitespace()
        .map(|s| s.trim_matches(|c: char| !c.is_alphanumeric()).to_string())
        .filter(|s| s.len() > 2)
        .collect();

    if terms.is_empty() {
        return books.iter().take(limit).cloned().collect();
    }

    let mut scored: Vec<(usize, &Book)> = books
        .iter()
        .map(|book| {
            let title = book.title.to_lowercase();
            let author = book.author.to_lowercase();
            let desc = book.description.to_lowercase();

            let mut score = 0usize;
            for t in &terms {
                let ts = t.as_str();
                if title.contains(ts) {
                    score += 4;
                }
                if author.contains(ts) {
                    score += 3;
                }
                score += desc.matches(ts).count().min(3);
            }
            if !q_lower.is_empty() && (title.contains(&q_lower) || desc.contains(&q_lower)) {
                score += 5;
            }
            (score, book)
        })
        .collect();

    scored.sort_by(|a, b| b.0.cmp(&a.0));
    scored
        .into_iter()
        .filter(|(score, _)| *score > 0)
        .take(limit)
        .map(|(_, b)| b.clone())
        .collect()
}

/// Calls local LM Studio server (http://127.0.0.1:1234/v1/chat/completions) with RAG context.
/// Falls back to a structured summary if LM Studio is not running.
pub async fn generate_rag_answer(query: &str, context_books: &[Book]) -> String {
    let context_text = if context_books.is_empty() {
        "No matching books found in the local catalog.".to_string()
    } else {
        context_books
            .iter()
            .map(|b| format!("- {} by {}: {}", b.title, b.author, b.description))
            .collect::<Vec<_>>()
            .join("\n")
    };

    let prompt = format!(
        "You are a helpful book assistant. Use the following book context to answer the user's question.\n\nContext:\n{}\n\nQuestion: {}",
        context_text, query
    );

    let client = reqwest::Client::new();
    let payload = json!({
        "model": "local-model",
        "messages": [
            {"role": "system", "content": "You are a helpful book recommendation and Q&A assistant."},
            {"role": "user", "content": prompt}
        ],
        "temperature": 0.7,
        "max_tokens": 512
    });

    match client
        .post("http://127.0.0.1:1234/v1/chat/completions")
        .json(&payload)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => {
            if let Ok(json) = resp.json::<Value>().await {
                if let Some(content) = json["choices"][0]["message"]["content"].as_str() {
                    return content.to_string();
                }
            }
        }
        _ => {}
    }

    if context_books.is_empty() {
        format!(
            "No matching books were found for \"{}\", and local LM Studio (http://127.0.0.1:1234) is not reachable.",
            query
        )
    } else {
        let titles: Vec<String> = context_books
            .iter()
            .map(|b| format!("{} ({})", b.title, b.author))
            .collect();
        format!(
            "Here are the top matching books for \"{}\":\n- {}\n\n(Start LM Studio on port 1234 for full AI-generated explanations.)",
            query,
            titles.join("\n- ")
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn title_match_ranks_above_description_match() {
        let books = vec![
            Book {
                id: 1,
                title: "Cooking Basics".into(),
                rating: Some(4.0),
                description: "Includes a brief chapter on astronomy.".into(),
                author: "Chef A".into(),
                url: "".into(),
                image_url: None,
            },
            Book {
                id: 2,
                title: "Astronomy Atlas".into(),
                rating: Some(4.8),
                description: "Stars and galaxies.".into(),
                author: "Dr. B".into(),
                url: "".into(),
                image_url: None,
            },
        ];
        let results = retrieve_relevant_books(&books, "astronomy", 5);
        assert_eq!(results.first().map(|b| b.id), Some(2));
    }
}
