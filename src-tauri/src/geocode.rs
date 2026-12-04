//! Place search for geotags, through OpenStreetMap's Nominatim
//! (https://nominatim.org). The renderer asks; these commands carry the
//! request, so it can say what's asking (the usage policy wants an
//! application's own User-Agent, which a webview can't set), keep to one
//! request a second, and answer a repeated question from memory.
//!
//! Only what the user typed (or the point they clicked) is sent, and only
//! when they ask: never document text, names or anything about a project.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

const BASE: &str = "https://nominatim.openstreetmap.org";
/// Said when Nominatim can't be reached: no connection, most likely.
const OFFLINE: &str = "geocode-offline";

static LAST: LazyLock<tokio::sync::Mutex<Option<Instant>>> = LazyLock::new(|| tokio::sync::Mutex::new(None));
static CACHE: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

fn client() -> Result<reqwest::Client, String> {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    reqwest::Client::builder()
        .user_agent(concat!("Magnolia/", env!("CARGO_PKG_VERSION"), " (+https://github.com/caledavis/Magnolia)"))
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())
}

/// One GET to Nominatim, at most one a second, cached for the session.
async fn get(path_and_query: String) -> Result<String, String> {
    if let Some(hit) = CACHE.lock().unwrap().get(&path_and_query) {
        return Ok(hit.clone());
    }
    let mut last = LAST.lock().await;
    if let Some(t) = *last {
        let since = t.elapsed();
        if since < Duration::from_secs(1) {
            tokio::time::sleep(Duration::from_secs(1) - since).await;
        }
    }
    let result = async {
        let reply = client()?
            .get(format!("{BASE}{path_and_query}"))
            .header("Accept", "application/json")
            .send()
            .await
            .map_err(|e| if e.is_connect() || e.is_timeout() { OFFLINE.to_string() } else { e.to_string() })?;
        let status = reply.status();
        let body = reply.text().await.map_err(|e| e.to_string())?;
        if !status.is_success() {
            return Err(format!("Nominatim answered {status}"));
        }
        Ok(body)
    }
    .await;
    *last = Some(Instant::now());
    let body = result?;
    CACHE.lock().unwrap().insert(path_and_query, body.clone());
    Ok(body)
}

fn lang_param(lang: &str) -> String {
    let lang: String = lang.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(16).collect();
    if lang.is_empty() { String::new() } else { format!("&accept-language={lang}") }
}

/// Places matching what was typed, with their outlines (GeoJSON, simplified),
/// as Nominatim's JSON (jsonv2).
#[tauri::command]
pub async fn geocode_search(query: String, lang: String) -> Result<String, String> {
    let q = query.trim();
    if q.is_empty() || q.len() > 300 {
        return Ok("[]".into());
    }
    get(format!(
        "/search?format=jsonv2&limit=8&polygon_geojson=1&polygon_threshold=0.001&q={}{}",
        urlencoding::encode(q),
        lang_param(&lang)
    ))
    .await
}

/// The place at a point: its name, as Nominatim's JSON (jsonv2).
#[tauri::command]
pub async fn geocode_reverse(lat: f64, lon: f64, zoom: u8, lang: String) -> Result<String, String> {
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
        return Err("not a point on Earth".into());
    }
    get(format!(
        "/reverse?format=jsonv2&lat={lat:.6}&lon={lon:.6}&zoom={}{}",
        zoom.min(18),
        lang_param(&lang)
    ))
    .await
}
