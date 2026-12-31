use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{Duration, Instant};

use serde_json::Value;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

use crate::models::{
    EngineInstallProgressEvent, EngineStatus, MediaInspectionResult, PlaylistInfo, SearchResponse,
    StreamFormat, ThumbnailItem, VideoSearchResult, YtdlpUpdateCheck,
};
use crate::storage;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub fn configure_command(cmd: &mut Command) {
    cmd.env("PYTHONUTF8", "1").env("PYTHONIOENCODING", "utf-8");
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
}

fn binary_name(base: &str) -> String {
    #[cfg(windows)]
    {
        format!("{}.exe", base)
    }
    #[cfg(not(windows))]
    {
        base.to_string()
    }
}

pub fn resolve_binary(base: &str) -> Option<PathBuf> {
    let exe_name = binary_name(base);
    let local = storage::bin_dir().join(&exe_name);
    if local.is_file() {
        return Some(local);
    }

    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join(&exe_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    None
}

pub fn resolve_ytdlp() -> Option<PathBuf> {
    resolve_binary("yt-dlp")
}

pub fn resolve_ffmpeg() -> Option<PathBuf> {
    resolve_binary("ffmpeg")
}

async fn run_version_command(path: &Path, arg: &str) -> Option<String> {
    let mut cmd = Command::new(path);
    configure_command(&mut cmd);
    cmd.arg(arg).stdout(Stdio::piped()).stderr(Stdio::null());

    let output = tokio::time::timeout(Duration::from_secs(10), cmd.output())
        .await
        .ok()?
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let first_line = text.lines().next()?.trim();
    if first_line.is_empty() {
        None
    } else {
        Some(first_line.to_string())
    }
}

pub async fn get_engine_status() -> EngineStatus {
    let bin_path = storage::bin_dir().to_string_lossy().to_string();

    let (ytdlp_ready, ytdlp_version) = match resolve_ytdlp() {
        Some(path) => match run_version_command(&path, "--version").await {
            Some(ver) => (true, ver),
            None => (false, String::new()),
        },
        None => (false, String::new()),
    };

    let (ffmpeg_ready, ffmpeg_version) = match resolve_ffmpeg() {
        Some(path) => match run_version_command(&path, "-version").await {
            Some(ver) => {
                // "ffmpeg version 7.1-essentials_build..." -> "7.1"
                let short = ver
                    .split_whitespace()
                    .nth(2)
                    .unwrap_or(&ver)
                    .to_string();
                (true, short)
            }
            None => (false, String::new()),
        },
        None => (false, String::new()),
    };

    EngineStatus {
        ytdlp_ready,
        ytdlp_version,
        ffmpeg_ready,
        ffmpeg_version,
        bin_path,
    }
}

fn build_http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("AtrisTube/1.0")
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("HTTP istemcisi oluşturulamadı: {}", e))
}

fn build_download_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("AtrisTube/1.0")
        .connect_timeout(Duration::from_secs(30))
        .timeout(Duration::from_secs(600))
        .build()
        .map_err(|e| format!("İndirme istemcisi oluşturulamadı: {}", e))
}

fn emit_engine_progress(
    app: Option<&AppHandle>,
    component: &str,
    phase: &str,
    downloaded_bytes: u64,
    total_bytes: Option<u64>,
) {
    if let Some(handle) = app {
        let _ = handle.emit(
            "engine-install-progress",
            &EngineInstallProgressEvent {
                component: component.to_string(),
                phase: phase.to_string(),
                downloaded_bytes,
                total_bytes,
            },
        );
    }
}

async fn stream_download_to_file(
    client: &reqwest::Client,
    url: &str,
    dest_path: &Path,
    app: Option<&AppHandle>,
    component: &str,
) -> Result<(), String> {
    let mut resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("{} indirilemedi: {}", component, e))?;

    if !resp.status().is_success() {
        return Err(format!(
            "{} indirme başarısız: HTTP {}",
            component,
            resp.status()
        ));
    }

    let total_bytes = resp.content_length();
    let mut file = tokio::fs::File::create(dest_path)
        .await
        .map_err(|e| format!("Geçici dosya oluşturulamadı: {}", e))?;

    let mut downloaded: u64 = 0;
    let mut last_emit = Instant::now();
    emit_engine_progress(app, component, "downloading", 0, total_bytes);

    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("{} indirme verisi okunamadı: {}", component, e))?
    {
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("{} dosyası yazılamadı: {}", component, e))?;
        downloaded = downloaded.saturating_add(chunk.len() as u64);

        if last_emit.elapsed() >= Duration::from_millis(120) {
            last_emit = Instant::now();
            emit_engine_progress(app, component, "downloading", downloaded, total_bytes);
        }
    }

    file.flush()
        .await
        .map_err(|e| format!("{} dosyası tamamlanamadı: {}", component, e))?;

    emit_engine_progress(app, component, "downloading", downloaded, total_bytes);
    Ok(())
}

pub async fn check_ytdlp_update() -> Result<YtdlpUpdateCheck, String> {
    let status = get_engine_status().await;
    let current_version = status.ytdlp_version;

    let client = build_http_client()?;
    let resp = client
        .get("https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest")
        .send()
        .await
        .map_err(|e| format!("GitHub güncelleme kontrolü başarısız: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!(
            "GitHub API beklenmeyen yanıt döndü: HTTP {}",
            resp.status()
        ));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("GitHub yanıtı çözümlenemedi: {}", e))?;

    let latest_version = json
        .get("tag_name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();

    if latest_version.is_empty() {
        return Err("En son yt-dlp sürüm bilgisi alınamadı.".to_string());
    }

    let update_available = current_version.is_empty() || current_version != latest_version;

    Ok(YtdlpUpdateCheck {
        update_available,
        current_version,
        latest_version,
    })
}

pub async fn update_ytdlp(app: Option<&AppHandle>) -> Result<String, String> {
    let client = build_http_client()?;
    let resp = client
        .get("https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest")
        .send()
        .await
        .map_err(|e| format!("GitHub sürüm bilgisi alınamadı: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub API hatası: HTTP {}", resp.status()));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("GitHub yanıtı çözümlenemedi: {}", e))?;

    let latest_tag = json
        .get("tag_name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();

    let asset_name = if cfg!(windows) {
        "yt-dlp.exe"
    } else if cfg!(target_os = "macos") {
        "yt-dlp_macos"
    } else {
        "yt-dlp"
    };

    let download_url = json
        .get("assets")
        .and_then(Value::as_array)
        .and_then(|assets| {
            assets.iter().find_map(|a| {
                if a.get("name").and_then(Value::as_str) == Some(asset_name) {
                    a.get("browser_download_url")
                        .and_then(Value::as_str)
                        .map(ToString::to_string)
                } else {
                    None
                }
            })
        })
        .unwrap_or_else(|| {
            format!(
                "https://github.com/yt-dlp/yt-dlp/releases/latest/download/{}",
                asset_name
            )
        });

    let bin_dir = storage::bin_dir();
    storage::ensure_dir(&bin_dir)?;

    let target_path = bin_dir.join(binary_name("yt-dlp"));
    let tmp_path = bin_dir.join(format!("{}.download", binary_name("yt-dlp")));

    let dl_client = build_download_client()?;
    if let Err(err) = stream_download_to_file(&dl_client, &download_url, &tmp_path, app, "ytdlp").await {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(err);
    }

    emit_engine_progress(app, "ytdlp", "verifying", 0, None);

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if let Ok(meta) = std::fs::metadata(&tmp_path) {
            let mut perms = meta.permissions();
            perms.set_mode(0o755);
            let _ = std::fs::set_permissions(&tmp_path, perms);
        }
    }

    #[cfg(windows)]
    {
        if target_path.exists() {
            let _ = std::fs::remove_file(&target_path);
        }
    }

    std::fs::rename(&tmp_path, &target_path)
        .map_err(|e| format!("yt-dlp güncellenemedi: {}", e))?;

    let ver = run_version_command(&target_path, "--version")
        .await
        .unwrap_or(latest_tag);

    emit_engine_progress(app, "ytdlp", "done", 0, None);
    Ok(ver)
}

pub async fn install_ffmpeg(app: Option<&AppHandle>) -> Result<String, String> {
    #[cfg(not(windows))]
    {
        let _ = app;
        return Err(
            "Otomatik FFmpeg kurulumu şu an Windows için destekleniyor. Lütfen sistem paket yöneticinizle (brew install ffmpeg / apt install ffmpeg) kurun."
                .to_string(),
        );
    }

    #[cfg(windows)]
    {
        let bin_dir = storage::bin_dir();
        storage::ensure_dir(&bin_dir)?;

        let zip_path = bin_dir.join("ffmpeg.download.zip");
        let download_url =
            "https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip";

        let dl_client = build_download_client()?;
        if let Err(err) =
            stream_download_to_file(&dl_client, download_url, &zip_path, app, "ffmpeg").await
        {
            let _ = std::fs::remove_file(&zip_path);
            return Err(err);
        }

        emit_engine_progress(app, "ffmpeg", "extracting", 0, None);

        let zip_for_extract = zip_path.clone();
        let bin_dir_clone = bin_dir.clone();
        let extract_res = tokio::task::spawn_blocking(move || -> Result<(), String> {
            let file = std::fs::File::open(&zip_for_extract)
                .map_err(|e| format!("FFmpeg arşivi açılamadı: {}", e))?;
            let mut archive = zip::ZipArchive::new(file)
                .map_err(|e| format!("FFmpeg ZIP arşivi okunamadı: {}", e))?;

            let mut extracted_ffmpeg = false;
            for i in 0..archive.len() {
                let mut entry = archive
                    .by_index(i)
                    .map_err(|e| format!("Arşiv girdisi okunamadı: {}", e))?;
                if entry.is_dir() {
                    continue;
                }
                let entry_name = entry
                    .name()
                    .map_err(|e| format!("Arşiv dosya adı okunamadı: {}", e))?
                    .replace('\\', "/");
                let file_name = entry_name.rsplit('/').next().unwrap_or("");
                if file_name.eq_ignore_ascii_case("ffmpeg.exe")
                    || file_name.eq_ignore_ascii_case("ffprobe.exe")
                {
                    let target = bin_dir_clone.join(file_name);
                    let tmp = bin_dir_clone.join(format!("{}.tmp", file_name));
                    let mut out = std::fs::File::create(&tmp)
                        .map_err(|e| format!("{} oluşturulamadı: {}", file_name, e))?;
                    std::io::copy(&mut entry, &mut out)
                        .map_err(|e| format!("{} çıkarılamadı: {}", file_name, e))?;
                    drop(out);

                    if target.exists() {
                        let _ = std::fs::remove_file(&target);
                    }
                    std::fs::rename(&tmp, &target)
                        .map_err(|e| format!("{} yerleştirilemedi: {}", file_name, e))?;

                    if file_name.eq_ignore_ascii_case("ffmpeg.exe") {
                        extracted_ffmpeg = true;
                    }
                }
            }

            if !extracted_ffmpeg {
                return Err("İndirilen arşiv içinde ffmpeg.exe bulunamadı.".to_string());
            }
            Ok(())
        })
        .await
        .map_err(|e| format!("FFmpeg çıkarma görevi başarısız: {}", e))?;

        let _ = std::fs::remove_file(&zip_path);
        extract_res?;

        emit_engine_progress(app, "ffmpeg", "verifying", 0, None);
        let ffmpeg_path = bin_dir.join(binary_name("ffmpeg"));
        let ver = run_version_command(&ffmpeg_path, "-version")
            .await
            .map(|raw| {
                raw.split_whitespace()
                    .nth(2)
                    .unwrap_or(raw.as_str())
                    .to_string()
            })
            .unwrap_or_else(|| "installed".to_string());

        emit_engine_progress(app, "ffmpeg", "done", 0, None);
        Ok(ver)
    }
}

pub fn format_duration(seconds: Option<u64>) -> String {
    let Some(total) = seconds else {
        return String::new();
    };
    let hours = total / 3600;
    let mins = (total % 3600) / 60;
    let secs = total % 60;
    if hours > 0 {
        format!("{}:{:02}:{:02}", hours, mins, secs)
    } else {
        format!("{}:{:02}", mins, secs)
    }
}

fn format_view_count(count: Option<u64>) -> Option<String> {
    let c = count?;
    if c >= 1_000_000_000 {
        Some(format!("{:.1} Mr görüntüleme", c as f64 / 1_000_000_000.0))
    } else if c >= 1_000_000 {
        Some(format!("{:.1} Mn görüntüleme", c as f64 / 1_000_000.0))
    } else if c >= 1_000 {
        Some(format!("{:.1} B görüntüleme", c as f64 / 1_000.0))
    } else {
        Some(format!("{} görüntüleme", c))
    }
}

fn parse_thumbnails(v: &Value) -> Vec<ThumbnailItem> {
    let mut items = Vec::new();
    if let Some(arr) = v.get("thumbnails").and_then(Value::as_array) {
        for t in arr {
            if let Some(url) = t.get("url").and_then(Value::as_str) {
                items.push(ThumbnailItem {
                    url: url.to_string(),
                    width: t.get("width").and_then(Value::as_u64).map(|n| n as u32),
                    height: t.get("height").and_then(Value::as_u64).map(|n| n as u32),
                });
            }
        }
    }
    if items.is_empty() {
        if let Some(url) = v.get("thumbnail").and_then(Value::as_str) {
            items.push(ThumbnailItem {
                url: url.to_string(),
                width: None,
                height: None,
            });
        }
    }
    items
}

fn parse_video_entry(v: &Value) -> Option<VideoSearchResult> {
    let id = v.get("id").and_then(Value::as_str)?.to_string();
    let title = v
        .get("title")
        .and_then(Value::as_str)
        .unwrap_or("İsimsiz Video")
        .to_string();

    let url = v
        .get("webpage_url")
        .or_else(|| v.get("url"))
        .and_then(Value::as_str)
        .map(|s| {
            if s.starts_with("http://") || s.starts_with("https://") {
                s.to_string()
            } else {
                format!("https://www.youtube.com/watch?v={}", id)
            }
        })
        .unwrap_or_else(|| format!("https://www.youtube.com/watch?v={}", id));

    let duration_seconds = v
        .get("duration")
        .and_then(|d| d.as_f64().or_else(|| d.as_u64().map(|n| n as f64)))
        .map(|f| f.round() as u64);

    let duration = v
        .get("duration_string")
        .and_then(Value::as_str)
        .map(ToString::to_string)
        .unwrap_or_else(|| format_duration(duration_seconds));

    let channel_title = v
        .get("channel")
        .or_else(|| v.get("uploader"))
        .and_then(Value::as_str)
        .unwrap_or("Bilinmeyen Kanal")
        .to_string();

    let channel_url = v
        .get("channel_url")
        .or_else(|| v.get("uploader_url"))
        .and_then(Value::as_str)
        .map(ToString::to_string);

    let is_verified = v.get("channel_is_verified").and_then(Value::as_bool);
    let view_count = v.get("view_count").and_then(Value::as_u64);
    let view_count_text = format_view_count(view_count);

    let published_time_text = v
        .get("upload_date")
        .and_then(Value::as_str)
        .map(|d| {
            if d.len() == 8 {
                format!("{}.{}.{}", &d[6..8], &d[4..6], &d[0..4])
            } else {
                d.to_string()
            }
        });

    let thumbnails = parse_thumbnails(v);

    Some(VideoSearchResult {
        id,
        title,
        url,
        duration,
        duration_seconds,
        channel_title,
        channel_url,
        is_verified,
        view_count,
        view_count_text,
        published_time_text,
        thumbnails,
    })
}

pub async fn search_youtube(
    query: &str,
    continuation_token: Option<&str>,
) -> Result<SearchResponse, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(SearchResponse {
            items: Vec::new(),
            continuation_token: None,
        });
    }

    let ytdlp = resolve_ytdlp()
        .ok_or_else(|| "yt-dlp bulunamadı. Lütfen Ayarlar sayfasından motoru indirin.".to_string())?;

    let offset: usize = continuation_token
        .and_then(|t| t.strip_prefix("page:"))
        .and_then(|n| n.parse::<usize>().ok())
        .unwrap_or(0);

    let page_size = 15usize;
    let fetch_total = offset + page_size;
    let target = format!("ytsearch{}:{}", fetch_total, trimmed);

    let mut cmd = Command::new(ytdlp);
    configure_command(&mut cmd);
    cmd.args([
        "--dump-json",
        "--flat-playlist",
        "--no-warnings",
        "--ignore-errors",
    ]);
    if offset > 0 {
        cmd.args(["--playlist-start", &(offset + 1).to_string()]);
    }
    cmd.arg(&target)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let output = tokio::time::timeout(Duration::from_secs(45), cmd.output())
        .await
        .map_err(|_| "Arama zaman aşımına uğradı.".to_string())?
        .map_err(|e| format!("Arama çalıştırılamadı: {}", e))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut items = Vec::new();
    for line in stdout.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        if let Ok(json) = serde_json::from_str::<Value>(line) {
            if let Some(entry) = parse_video_entry(&json) {
                items.push(entry);
            }
        }
    }

    if !output.status.success() && items.is_empty() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Arama başarısız: {}", stderr.trim()));
    }

    let next_token = if items.len() >= page_size {
        Some(format!("page:{}", offset + items.len()))
    } else {
        None
    };

    Ok(SearchResponse {
        items,
        continuation_token: next_token,
    })
}

pub async fn get_suggestions(query: &str) -> Result<Vec<String>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let client = reqwest::Client::builder()
        .user_agent("AtrisTube/1.0")
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|e| format!("HTTP istemcisi hatası: {}", e))?;

    let resp = client
        .get("https://suggestqueries.google.com/complete/search")
        .query(&[("client", "firefox"), ("ds", "yt"), ("q", trimmed)])
        .send()
        .await
        .map_err(|e| format!("Öneri isteği başarısız: {}", e))?;

    if !resp.status().is_success() {
        return Ok(Vec::new());
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("Öneri yanıtı okunamadı: {}", e))?;

    let suggestions = json
        .get(1)
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(ToString::to_string)
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    Ok(suggestions)
}

pub async fn inspect_url(url: &str) -> Result<MediaInspectionResult, String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("Geçerli bir URL girin.".to_string());
    }

    let ytdlp = resolve_ytdlp()
        .ok_or_else(|| "yt-dlp bulunamadı. Lütfen Ayarlar sayfasından motoru indirin.".to_string())?;

    let mut cmd = Command::new(ytdlp);
    configure_command(&mut cmd);
    cmd.args(["-J", "--no-playlist", "--no-warnings", trimmed])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let output = tokio::time::timeout(Duration::from_secs(45), cmd.output())
        .await
        .map_err(|_| "URL inceleme zaman aşımına uğradı.".to_string())?
        .map_err(|e| format!("URL inceleme çalıştırılamadı: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("URL incelenemedi: {}", stderr.trim()));
    }

    let json: Value = serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Video bilgisi çözümlenemedi: {}", e))?;

    let id = json
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let title = json
        .get("title")
        .and_then(Value::as_str)
        .unwrap_or("İsimsiz Medya")
        .to_string();
    let duration_seconds = json
        .get("duration")
        .and_then(|d| d.as_f64().or_else(|| d.as_u64().map(|n| n as f64)))
        .map(|f| f.round() as u64);
    let duration = json
        .get("duration_string")
        .and_then(Value::as_str)
        .map(ToString::to_string)
        .unwrap_or_else(|| format_duration(duration_seconds));
    let author = json
        .get("channel")
        .or_else(|| json.get("uploader"))
        .and_then(Value::as_str)
        .unwrap_or("Bilinmeyen Kanal")
        .to_string();
    let thumbnail = json
        .get("thumbnail")
        .and_then(Value::as_str)
        .map(ToString::to_string)
        .unwrap_or_else(|| {
            parse_thumbnails(&json)
                .last()
                .map(|t| t.url.clone())
                .unwrap_or_default()
        });
    let description = json
        .get("description")
        .and_then(Value::as_str)
        .map(ToString::to_string);

    let mut formats = Vec::new();
    if let Some(arr) = json.get("formats").and_then(Value::as_array) {
        for f in arr {
            let Some(format_id) = f.get("format_id").and_then(Value::as_str) else {
                continue;
            };
            let ext = f
                .get("ext")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            let vcodec = f.get("vcodec").and_then(Value::as_str).map(ToString::to_string);
            let acodec = f.get("acodec").and_then(Value::as_str).map(ToString::to_string);
            let is_video = vcodec.as_deref().map(|v| v != "none").unwrap_or(false);
            let is_audio = acodec.as_deref().map(|a| a != "none").unwrap_or(false);

            if !is_video && !is_audio {
                continue;
            }

            let width = f.get("width").and_then(Value::as_u64).map(|n| n as u32);
            let height = f.get("height").and_then(Value::as_u64).map(|n| n as u32);
            let fps = f.get("fps").and_then(Value::as_f64);
            let tbr = f.get("tbr").and_then(Value::as_f64);
            let filesize = f
                .get("filesize")
                .or_else(|| f.get("filesize_approx"))
                .and_then(Value::as_u64);
            let resolution = f
                .get("resolution")
                .and_then(Value::as_str)
                .map(ToString::to_string)
                .or_else(|| height.map(|h| format!("{}p", h)));

            formats.push(StreamFormat {
                format_id: format_id.to_string(),
                ext,
                resolution,
                height,
                width,
                fps,
                vcodec,
                acodec,
                filesize,
                tbr,
                is_video,
                is_audio,
            });
        }
    }

    Ok(MediaInspectionResult {
        id,
        title,
        duration,
        duration_seconds,
        author,
        thumbnail,
        description,
        formats,
    })
}

pub async fn inspect_playlist(url: &str) -> Result<PlaylistInfo, String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("Geçerli bir oynatma listesi URL'si girin.".to_string());
    }

    let ytdlp = resolve_ytdlp()
        .ok_or_else(|| "yt-dlp bulunamadı. Lütfen Ayarlar sayfasından motoru indirin.".to_string())?;

    let mut cmd = Command::new(ytdlp);
    configure_command(&mut cmd);
    cmd.args([
        "-J",
        "--flat-playlist",
        "--no-warnings",
        "--ignore-errors",
        trimmed,
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());

    let output = tokio::time::timeout(Duration::from_secs(60), cmd.output())
        .await
        .map_err(|_| "Oynatma listesi inceleme zaman aşımına uğradı.".to_string())?
        .map_err(|e| format!("Oynatma listesi inceleme çalıştırılamadı: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Oynatma listesi incelenemedi: {}", stderr.trim()));
    }

    let json: Value = serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Oynatma listesi bilgisi çözümlenemedi: {}", e))?;

    let id = json
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let title = json
        .get("title")
        .and_then(Value::as_str)
        .unwrap_or("Oynatma Listesi")
        .to_string();
    let author = json
        .get("channel")
        .or_else(|| json.get("uploader"))
        .and_then(Value::as_str)
        .unwrap_or("Bilinmeyen Kanal")
        .to_string();

    let mut items = Vec::new();
    if let Some(entries) = json.get("entries").and_then(Value::as_array) {
        for entry in entries {
            if entry.is_null() {
                continue;
            }
            if let Some(parsed) = parse_video_entry(entry) {
                items.push(parsed);
            }
        }
    }

    let video_count = json
        .get("playlist_count")
        .and_then(Value::as_u64)
        .map(|n| n as usize)
        .unwrap_or(items.len());

    let thumbnail = json
        .get("thumbnail")
        .and_then(Value::as_str)
        .map(ToString::to_string)
        .or_else(|| {
            parse_thumbnails(&json)
                .last()
                .map(|t| t.url.clone())
        })
        .or_else(|| {
            items
                .first()
                .and_then(|i| i.thumbnails.last())
                .map(|t| t.url.clone())
        });

    Ok(PlaylistInfo {
        id,
        title,
        url: trimmed.to_string(),
        author,
        video_count,
        thumbnail,
        items,
    })
}
