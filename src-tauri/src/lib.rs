use reqwest::header::{HeaderMap, HeaderValue, USER_AGENT, CONTENT_TYPE, REFERER};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Duration;
use tauri;
use once_cell::sync::Lazy; // For lazy static initialization
use base64::{engine::general_purpose::STANDARD, Engine as _};

// --- API Configuration Structures ---

#[derive(Serialize, Deserialize, Debug, Clone)]
enum ApiType {
    Json,
    Html, // For sources where details are scraped from HTML
}

#[derive(Serialize, Deserialize, Debug, Clone)]
struct ApiSourceInfo {
    api_base_url: String,
    name: String,
    detail_base_url: Option<String>, // For HTML detail pages or different detail API base
    api_type: ApiType, // To distinguish between JSON API and HTML scraping for details
    search_path: Option<String>, // Specific search path if different from default
    detail_path: Option<String>, // Specific detail path if different from default (for JSON APIs)
    // Example: some sources might use /vodsearch instead of /api.php/provide/vod/...
}

// Using a more specific name for the map key if needed, e.g. SourceId(String)
static API_SITES_CONFIG: Lazy<HashMap<String, ApiSourceInfo>> = Lazy::new(|| {
    let mut m = HashMap::new();
    // Data from public/js/config.js API_SITES, adapted for Rust
    // Note: Detail paths for HTML sources are usually part of detail_base_url construction
    // Search paths and detail paths for JSON sources can use defaults or be overridden here
    
    // Example entry (need to populate all from config.js)
    m.insert("dyttzy".to_string(), ApiSourceInfo {
        api_base_url: "https://caiji.dyttzyapi.com".to_string(),
        name: "电影天堂资源".to_string(),
        detail_base_url: Some("https://caiji.dyttzyapi.com".to_string()), // Assuming it's JSON, or specific HTML base
        api_type: ApiType::Json, // Assuming JSON, adjust if it's HTML scraping for detail
        search_path: None, // Uses default
        detail_path: None, // Uses default
    });
    m.insert("ruyi".to_string(), ApiSourceInfo {
        api_base_url: "https://cj.rycjapi.com".to_string(),
        name: "如意资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("bfzy".to_string(), ApiSourceInfo {
        api_base_url: "https://bfzyapi.com".to_string(),
        name: "暴风资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("tyyszy".to_string(), ApiSourceInfo {
        api_base_url: "https://tyyszy.com".to_string(),
        name: "天涯资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("xiaomaomi".to_string(), ApiSourceInfo {
        api_base_url: "https://zy.xiaomaomi.cc".to_string(),
        name: "小猫咪资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("ffzy".to_string(), ApiSourceInfo { // ffzy has HTML detail
        api_base_url: "http://ffzy5.tv".to_string(),
        name: "非凡影视".to_string(),
        detail_base_url: Some("http://ffzy5.tv".to_string()), // Base for HTML detail
        api_type: ApiType::Html, // Detail is HTML
        search_path: None, // JSON search
        detail_path: Some("/index.php/vod/detail/id/{id}.html".to_string()), // Path template for HTML detail
    });
    m.insert("heimuer".to_string(), ApiSourceInfo { // heimuer has HTML detail
        api_base_url: "https://json.heimuer.xyz".to_string(),
        name: "黑木耳".to_string(),
        detail_base_url: Some("https://heimuer.tv".to_string()), // Base for HTML detail
        api_type: ApiType::Html, // Detail is HTML
        search_path: None, // JSON search
        detail_path: Some("/index.php/vod/detail/id/{id}.html".to_string()), // Path template for HTML detail
    });
    m.insert("zy360".to_string(), ApiSourceInfo {
        api_base_url: "https://360zy.com".to_string(),
        name: "360资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("wolong".to_string(), ApiSourceInfo {
        api_base_url: "https://wolongzyw.com".to_string(),
        name: "卧龙资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("hwba".to_string(), ApiSourceInfo {
        api_base_url: "https://cjhwba.com".to_string(),
        name: "华为吧资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("jisu".to_string(), ApiSourceInfo {
        api_base_url: "https://jszyapi.com".to_string(),
        name: "极速资源".to_string(),
        detail_base_url: Some("https://jszyapi.com".to_string()),
        api_type: ApiType::Json, // Assuming JSON, adjust if HTML
        search_path: None, detail_path: None,
    });
    m.insert("dbzy".to_string(), ApiSourceInfo {
        api_base_url: "https://dbzy.com".to_string(),
        name: "豆瓣资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("mozhua".to_string(), ApiSourceInfo {
        api_base_url: "https://mozhuazy.com".to_string(),
        name: "魔爪资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("mdzy".to_string(), ApiSourceInfo {
        api_base_url: "https://www.mdzyapi.com".to_string(),
        name: "魔都资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("zuid".to_string(), ApiSourceInfo {
        api_base_url: "https://api.zuidapi.com".to_string(),
        name: "最大资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("yinghua".to_string(), ApiSourceInfo {
        api_base_url: "https://m3u8.apiyhzy.com".to_string(),
        name: "樱花资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("baidu".to_string(), ApiSourceInfo {
        api_base_url: "https://api.apibdzy.com".to_string(),
        name: "百度云资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("wujin".to_string(), ApiSourceInfo {
        api_base_url: "https://api.wujinapi.me".to_string(),
        name: "无尽资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("wwzy".to_string(), ApiSourceInfo {
        api_base_url: "https://wwzy.tv".to_string(),
        name: "旺旺短剧".to_string(),
        detail_base_url: None, // Assuming JSON, adjust if HTML
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    m.insert("ikun".to_string(), ApiSourceInfo {
        api_base_url: "https://ikunzyapi.com".to_string(),
        name: "iKun资源".to_string(),
        detail_base_url: None,
        api_type: ApiType::Json,
        search_path: None, detail_path: None,
    });
    // Add other sources from config.js here...
    m
});

struct ApiPathConfig {
    search: String,
    // detail_json: String, // For JSON detail APIs // Commented out to avoid dead_code warning for now
    // HTML detail paths are part of ApiSourceInfo.detail_path_template
}

static API_PATH_DEFAULTS: Lazy<ApiPathConfig> = Lazy::new(|| ApiPathConfig {
    search: "/api.php/provide/vod/?ac=videolist&wd=".to_string(),
    // detail_json: "/api.php/provide/vod/?ac=videolist&ids=".to_string(), // Commented out
});

// --- End API Configuration Structures ---

// --- New Tauri Commands for API access ---

#[tauri::command]
async fn search_videos(
    query: String,
    source_id: String,
    custom_api_url: Option<String>,
) -> Result<String, HttpError> {
    let source_info: ApiSourceInfo;
    let base_url: String;

    if source_id == "custom" {
        match custom_api_url {
            Some(url) => {
                base_url = url;
                // For custom, we might not have a full ApiSourceInfo,
                // or we create a temporary one.
                // For now, assume custom sources use default paths.
                source_info = ApiSourceInfo {
                    api_base_url: base_url.clone(),
                    name: "Custom".to_string(),
                    detail_base_url: None,
                    api_type: ApiType::Json, // Assume custom is JSON for search
                    search_path: None,
                    detail_path: None,
                };
            }
            None => {
                return Err(HttpError {
                    error: "Custom source selected but no API URL provided".to_string(),
                    details: None,
                });
            }
        }
    } else {
        match API_SITES_CONFIG.get(&source_id) {
            Some(info) => {
                source_info = info.clone();
                base_url = source_info.api_base_url.clone();
            }
            None => {
                return Err(HttpError {
                    error: format!("Unknown source_id: {}", source_id),
                    details: None,
                });
            }
        }
    }

    let search_path_template = source_info.search_path.as_deref().unwrap_or(&API_PATH_DEFAULTS.search);
    // Ensure query is URL encoded
    let encoded_query = urlencoding::encode(&query);
    let full_url = format!("{}{}{}", base_url, search_path_template, encoded_query);

    // Prepare headers - use defaults from API_CONFIG in JS for now
    // Later, API_CONFIG.search.headers can also be moved to Rust
    let mut headers = HashMap::new();
    headers.insert("User-Agent".to_string(), "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36".to_string());
    headers.insert("Accept".to_string(), "application/json".to_string());
    
    let http_options = HttpRequestOptions {
        url: full_url,
        method: Some("GET".to_string()),
        headers: Some(headers),
        body: None,
        timeout_secs: Some(20), // Default timeout
        response_as_text: Some(true), // Get raw body to pass to JS
    };

    match make_http_request(http_options).await {
        Ok(http_response) => {
            if http_response.status >= 200 && http_response.status < 300 {
                // The JS side expects a JSON string that it will parse.
                // The body from make_http_request is already a String.
                // We need to ensure this string is a valid JSON that the frontend expects.
                // For now, we directly return the body.
                // The JS `handleSingleSourceSearch` adds source_name and source_code to each item.
                // This logic might need to be replicated here if we return a parsed struct,
                // or the JS can continue doing that after receiving the list.
                // To match the JS function's return { code: 200, list: ... },
                // we might need to parse here and re-serialize, or adjust JS.
                // For now, let's assume the body is the JSON string the JS handler would have produced
                // for the "list" part, and JS will wrap it.
                // OR, more simply, return the raw body and let JS parse it.
                // The original JS `handleSingleSourceSearch` returns JSON.stringify({ code: 200, list: responseData.list || [] });
                // So, if make_http_request's body is the direct API JSON, we might need to parse it,
                // extract the list, and then re-wrap.

                // Directly return the body string as per our design.
                // JS side (handleSingleSourceSearch) will parse this JSON string.
                Ok(http_response.body)
            } else {
                Err(HttpError {
                    error: format!("API request failed with status: {}", http_response.status),
                    details: Some(http_response.body),
                })
            }
        }
        Err(e) => Err(e), // Propagate error from make_http_request
    }
}


// --- End New Tauri Commands ---


#[derive(Serialize, Deserialize, Debug)]
pub struct HttpRequestOptions {
    url: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    body: Option<serde_json::Value>,
    timeout_secs: Option<u64>,
    response_as_text: Option<bool>, // New field
}

#[derive(Serialize, Deserialize, Debug)]
pub struct HttpResponse {
    status: u16,
    headers: HashMap<String, String>,
    body: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct HttpError {
    error: String,
    details: Option<String>,
}

const MAX_HTTP_BODY_BYTES: usize = 8 * 1024 * 1024;

static APP_HTTP_CLIENT: Lazy<reqwest::Client> = Lazy::new(|| {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .expect("failed to build app HTTP client")
});

fn is_blocked_request_url(url: &str) -> Result<reqwest::Url, HttpError> {
    let parsed = reqwest::Url::parse(url).map_err(|e| HttpError {
        error: "Invalid URL".to_string(),
        details: Some(e.to_string()),
    })?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(HttpError {
            error: "Only HTTP(S) URLs are supported".to_string(),
            details: None,
        });
    }
    if let Some(host) = parsed.host_str() {
        let host_lower = host.to_ascii_lowercase();
        if host_lower == "localhost" || host_lower.ends_with(".localhost") {
            return Err(HttpError {
                error: "Local addresses are not allowed".to_string(),
                details: None,
            });
        }
        if let Ok(ip) = host.parse::<std::net::IpAddr>() {
            if is_blocked_ip(ip) {
                return Err(HttpError {
                    error: "Private or local addresses are not allowed".to_string(),
                    details: None,
                });
            }
        } else if host_resolves_to_blocked_ip(&host_lower) {
            return Err(HttpError {
                error: "Private or local addresses are not allowed".to_string(),
                details: None,
            });
        }
    }
    Ok(parsed)
}

fn is_blocked_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            v4.is_loopback() || v4.is_private() || v4.is_unspecified() || v4.is_link_local() || v4.is_broadcast()
        }
        std::net::IpAddr::V6(v6) => {
            v6.is_loopback() || v6.is_unspecified() || v6.is_unique_local() || v6.is_unicast_link_local()
        }
    }
}

fn host_resolves_to_blocked_ip(host: &str) -> bool {
    use std::net::ToSocketAddrs;
    match (host, 0).to_socket_addrs() {
        Ok(addrs) => addrs.into_iter().any(|addr| is_blocked_ip(addr.ip())),
        Err(_) => false,
    }
}

#[tauri::command]
async fn make_http_request(options: HttpRequestOptions) -> Result<HttpResponse, HttpError> { // Removed pub
    log::debug!("[Rust] make_http_request called with URL: {}, Method: {:?}, Timeout: {:?}", 
        options.url, 
        options.method, 
        options.timeout_secs
    );

    let parsed_url = is_blocked_request_url(&options.url)?;
    let timeout_duration = std::time::Duration::from_secs(options.timeout_secs.unwrap_or(20));
    let client = APP_HTTP_CLIENT.clone();

    let method_str = options.method.unwrap_or_else(|| "GET".to_string());
    let method_for_reqwest = match method_str.to_uppercase().as_str() {
        "POST" => reqwest::Method::POST,
        "PUT" => reqwest::Method::PUT,
        "DELETE" => reqwest::Method::DELETE,
        "PATCH" => reqwest::Method::PATCH,
        _ => reqwest::Method::GET,
    };

    let mut request_builder = client.request(method_for_reqwest.clone(), parsed_url).timeout(timeout_duration);

    let mut req_headers = HeaderMap::new();
    req_headers.insert(USER_AGENT, HeaderValue::from_static("SpaceTV-TauriApp/1.3.3"));

    if let Some(h) = options.headers {
        for (key, value) in h {
            if let Ok(header_name) = reqwest::header::HeaderName::from_bytes(key.as_bytes()) {
                if let Ok(header_value) = HeaderValue::from_str(&value) {
                    req_headers.insert(header_name, header_value);
                } else {
                    eprintln!("Invalid header value for {}: {}", key, value);
                }
            } else {
                 eprintln!("Invalid header name: {}", key);
            }
        }
    }
    request_builder = request_builder.headers(req_headers.clone());

    if let Some(body_value) = options.body {
        let content_type_is_json = req_headers
            .get(CONTENT_TYPE)
            .map_or(false, |ct| ct.to_str().unwrap_or("").contains("application/json"));

        if method_str.eq_ignore_ascii_case("POST") || method_str.eq_ignore_ascii_case("PUT") || method_str.eq_ignore_ascii_case("PATCH") { // Removed unnecessary parentheses
            if content_type_is_json {
                 request_builder = request_builder.json(&body_value);
            } else if let Some(body_str) = body_value.as_str() {
                 request_builder = request_builder.body(body_str.to_string());
            } else {
                 request_builder = request_builder.body(body_value.to_string());
            }
        }
    }
    
    match request_builder.send().await {
        Ok(response) => {
            if is_blocked_request_url(response.url().as_str()).is_err() {
                return Err(HttpError {
                    error: "Redirected to a blocked address".to_string(),
                    details: None,
                });
            }
            let status = response.status().as_u16();
            let mut resp_headers = HashMap::new();
            for (key, value) in response.headers().iter() {
                if let Ok(val_str) = value.to_str() {
                    resp_headers.insert(key.as_str().to_string(), val_str.to_string());
                }
            }
            
            match response.bytes().await {
                Ok(bytes) => {
                    if bytes.len() > MAX_HTTP_BODY_BYTES {
                        return Err(HttpError {
                            error: "Response body is too large".to_string(),
                            details: None,
                        });
                    }
                    let text_body = String::from_utf8_lossy(&bytes).into_owned();
                    log::debug!("[Rust] make_http_request successful for URL: {}. Status: {}. Body bytes: {}", options.url, status, bytes.len());
                    Ok(HttpResponse {
                        status,
                        headers: resp_headers,
                        body: text_body,
                    })
                },
                Err(e) => {
                    log::error!("[Rust] make_http_request failed to read response body for URL: {}. Error: {}", options.url, e);
                    Err(HttpError { error: "Failed to read response body".to_string(), details: Some(e.to_string()) })
                }
            }
        }
        Err(e) => {
            log::error!("[Rust] make_http_request failed for URL: {}. Error: {}", options.url, e);
            let error_details = e.to_string();
            let error_type = if e.is_timeout() { "Request timed out".to_string() }
                else if e.is_connect() { "Connection error".to_string() }
                else if e.is_builder() { "Request builder error".to_string() }
                else if e.is_redirect() { "Redirect policy error".to_string() }
                else if e.is_status() { format!("HTTP status error: {}", e.status().map_or_else(|| "Unknown".to_string(), |s| s.as_u16().to_string())) }
                else if e.is_body() { "Response body error".to_string() }
                else if e.is_decode() { "Response decoding error".to_string() }
                else { "HTTP request failed".to_string() };
            Err(HttpError { error: error_type, details: Some(error_details) })
        }
    }
}

static IMAGE_HTTP_CLIENT: Lazy<reqwest::Client> = Lazy::new(|| {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .expect("failed to build image HTTP client")
});

#[derive(Serialize, Deserialize, Debug)]
pub struct ImageResponse {
    content_type: String,
    base64: String,
}

fn image_referer_for_url(url: &str) -> &'static str {
    if url.contains("doubanio.com") || url.contains("douban.com") {
        "https://movie.douban.com/"
    } else {
        ""
    }
}

#[tauri::command]
fn set_playback_orientation(window: tauri::WebviewWindow, landscape: bool) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        window
            .with_webview(move |webview| {
                webview.jni_handle().exec(move |env, activity, _webview| {
                    let called = env.call_method(
                        activity,
                        "setPlaybackLandscape",
                        "(Z)V",
                        &[jni::objects::JValue::Bool(landscape as u8)],
                    );
                    if called.is_err() {
                        let _ = env.exception_clear();
                        let orientation = if landscape { 6 } else { -1 };
                        if env
                            .call_method(
                                activity,
                                "setRequestedOrientation",
                                "(I)V",
                                &[jni::objects::JValue::Int(orientation)],
                            )
                            .is_err()
                        {
                            let _ = env.exception_clear();
                        }
                    }
                });
            })
            .map_err(|e| e.to_string())?;
    }

    #[cfg(not(target_os = "android"))]
    {
        let _ = (window, landscape);
    }

    Ok(())
}

#[tauri::command]
async fn fetch_image(url: String) -> Result<ImageResponse, HttpError> {
    let parsed = is_blocked_request_url(&url)?;

    let mut request = IMAGE_HTTP_CLIENT
        .get(parsed)
        .header(USER_AGENT, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36")
        .header(reqwest::header::ACCEPT, "image/avif,image/webp,image/apng,image/*,*/*;q=0.8");

    let referer = image_referer_for_url(&url);
    if !referer.is_empty() {
        request = request.header(REFERER, referer);
    }

    let response = request.send().await.map_err(|e| HttpError {
        error: "Failed to fetch image".to_string(),
        details: Some(e.to_string()),
    })?;

    if is_blocked_request_url(response.url().as_str()).is_err() {
        return Err(HttpError {
            error: "Redirected to a blocked address".to_string(),
            details: None,
        });
    }

    let status = response.status();
    if !status.is_success() {
        return Err(HttpError {
            error: format!("Image request failed with status: {}", status.as_u16()),
            details: None,
        });
    }

    let content_type = response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("image/jpeg")
        .split(';')
        .next()
        .unwrap_or("image/jpeg")
        .trim()
        .to_string();

    if !content_type.starts_with("image/") {
        return Err(HttpError {
            error: format!("URL did not return an image: {}", content_type),
            details: None,
        });
    }

    let bytes = response.bytes().await.map_err(|e| HttpError {
        error: "Failed to read image body".to_string(),
        details: Some(e.to_string()),
    })?;

    if bytes.len() > 5 * 1024 * 1024 {
        return Err(HttpError {
            error: "Image is too large".to_string(),
            details: None,
        });
    }

    let safe_content_type = content_type;

    Ok(ImageResponse {
        content_type: safe_content_type,
        base64: STANDARD.encode(bytes),
    })
}

// use tauri_plugin_log::{Builder, Target}; // Temporarily commented out

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  // let mut log_builder = Builder::default(); // Temporarily commented out
  // log_builder = log_builder.target(Target::Stdout); // Temporarily commented out
  // log_builder = log_builder.target(Target::Webview); // Temporarily commented out
  // #[cfg(target_os = "android")]
  // {
    // log_builder = log_builder.target(Target::Os); // Temporarily commented out
  // }
  
  tauri::Builder::default()
    // .plugin( // Temporarily commented out
        // log_builder
            // .level(log::LevelFilter::Debug) 
            // .build()
    // )
    .invoke_handler(tauri::generate_handler![
        make_http_request,
        search_videos,
        fetch_image,
        set_playback_orientation
    ])
    .setup(|_app| {
      // 可以在这里执行应用启动时的设置代码
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
