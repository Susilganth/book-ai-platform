use serde_json::{json, Value};

/// Searches Project Gutenberg via Gutendex API.
pub async fn search_gutenberg(query: Option<&str>) -> Vec<Value> {
    let url = match query {
        Some(q) if !q.trim().is_empty() => {
            format!("https://gutendex.com/books/?search={}", q.trim().replace(' ', "%20"))
        }
        _ => "https://gutendex.com/books/".to_string(),
    };

    let client = reqwest::Client::new();
    let Ok(resp) = client.get(&url).send().await else {
        return vec![];
    };
    let Ok(data) = resp.json::<Value>().await else {
        return vec![];
    };

    let Some(results) = data["results"].as_array() else {
        return vec![];
    };

    results
        .iter()
        .take(20)
        .map(|item| {
            let title = item["title"].as_str().unwrap_or("Untitled");
            let author = item["authors"]
                .as_array()
                .and_then(|a| a.first())
                .and_then(|a| a["name"].as_str())
                .unwrap_or("Unknown Author");
            let image_url = item["formats"]["image/jpeg"].as_str().unwrap_or("");
            let text_url = item["formats"]["text/plain; charset=utf-8"]
                .as_str()
                .or_else(|| item["formats"]["text/plain"].as_str())
                .or_else(|| item["formats"]["text/html"].as_str())
                .unwrap_or("");

            json!({
                "id": item["id"],
                "title": title,
                "author": author,
                "description": format!("Public domain book by {} from Project Gutenberg.", author),
                "image_url": image_url,
                "url": text_url,
                "rating": 4.5
            })
        })
        .collect()
}
