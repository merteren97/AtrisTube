use std::fs;
use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::models::{AppSettings, HistoryItem, QueueItem, QueueStatus};

pub fn app_data_dir() -> PathBuf {
    let base = dirs::data_local_dir()
        .or_else(dirs::config_dir)
        .or_else(dirs::home_dir)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("AtrisTube")
}

pub fn bin_dir() -> PathBuf {
    app_data_dir().join("bin")
}

pub fn ensure_dir(path: &Path) -> Result<(), String> {
    if !path.exists() {
        fs::create_dir_all(path)
            .map_err(|e| format!("Klasör oluşturulamadı ({}): {}", path.display(), e))?;
    }
    Ok(())
}

pub fn settings_path() -> PathBuf {
    app_data_dir().join("settings.json")
}

pub fn queue_path() -> PathBuf {
    app_data_dir().join("queue.json")
}

pub fn history_path() -> PathBuf {
    app_data_dir().join("history.json")
}

pub fn default_video_dir() -> String {
    let path = dirs::video_dir()
        .map(|d| d.join("AtrisTube"))
        .or_else(|| dirs::download_dir().map(|d| d.join("Videos")))
        .unwrap_or_else(|| app_data_dir().join("Videos"));
    path.to_string_lossy().to_string()
}

pub fn default_audio_dir() -> String {
    let path = dirs::audio_dir()
        .map(|d| d.join("AtrisTube"))
        .or_else(|| dirs::download_dir().map(|d| d.join("Music")))
        .unwrap_or_else(|| app_data_dir().join("Music"));
    path.to_string_lossy().to_string()
}

pub fn default_settings() -> AppSettings {
    AppSettings {
        video_download_dir: default_video_dir(),
        audio_download_dir: default_audio_dir(),
        concurrency: 2,
        default_video_quality: "1080".to_string(),
        default_audio_format: "mp3".to_string(),
        default_audio_quality: "320".to_string(),
        embed_metadata: true,
        embed_thumbnail: true,
        theme: "dark".to_string(),
        language: "tr".to_string(),
        notifications_enabled: true,
        minimize_to_tray: false,
        auto_start_queue: true,
    }
}

fn load_json<T: DeserializeOwned>(path: &Path) -> Option<T> {
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str::<T>(&raw).ok()
}

fn save_json_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        ensure_dir(parent)?;
    }
    let data = serde_json::to_string_pretty(value)
        .map_err(|e| format!("JSON serileştirme hatası: {}", e))?;

    let tmp_name = format!(
        ".{}.tmp",
        path.file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("data.json")
    );
    let tmp_path = path.with_file_name(tmp_name);

    fs::write(&tmp_path, data.as_bytes())
        .map_err(|e| format!("Geçici dosya yazılamadı ({}): {}", tmp_path.display(), e))?;

    if path.exists() {
        // On Windows, fs::rename fails if target exists in some cases; remove first safely.
        #[cfg(windows)]
        {
            let _ = fs::remove_file(path);
        }
    }

    fs::rename(&tmp_path, path)
        .map_err(|e| format!("Dosya kaydedilemedi ({}): {}", path.display(), e))?;

    Ok(())
}

pub fn load_settings() -> AppSettings {
    let mut settings = load_json::<AppSettings>(&settings_path()).unwrap_or_else(default_settings);
    if settings.concurrency == 0 {
        settings.concurrency = 1;
    } else if settings.concurrency > 8 {
        settings.concurrency = 8;
    }
    if settings.video_download_dir.trim().is_empty() {
        settings.video_download_dir = default_video_dir();
    }
    if settings.audio_download_dir.trim().is_empty() {
        settings.audio_download_dir = default_audio_dir();
    }
    settings
}

pub fn save_settings(settings: &AppSettings) -> Result<(), String> {
    save_json_atomic(&settings_path(), settings)
}

pub fn load_queue() -> Vec<QueueItem> {
    let mut items = load_json::<Vec<QueueItem>>(&queue_path()).unwrap_or_default();
    // Reset in-flight items from previous session back to paused so user can resume cleanly.
    for item in &mut items {
        if matches!(
            item.status,
            QueueStatus::Preparing | QueueStatus::Downloading | QueueStatus::Processing
        ) {
            item.status = QueueStatus::Paused;
            item.speed_bps = 0.0;
            item.eta_seconds = None;
            item.current_phase = "Duraklatıldı".to_string();
        }
    }
    items
}

pub fn save_queue(queue: &[QueueItem]) -> Result<(), String> {
    save_json_atomic(&queue_path(), &queue)
}

pub fn load_history() -> Vec<HistoryItem> {
    load_json::<Vec<HistoryItem>>(&history_path()).unwrap_or_default()
}

pub fn save_history(history: &[HistoryItem]) -> Result<(), String> {
    save_json_atomic(&history_path(), &history)
}

/// Canonicalize `target` and verify it either matches a known file path
/// or resides inside one of the allowed base directories.
pub fn is_path_allowed(target: &Path, allowed_dirs: &[PathBuf], known_paths: &[PathBuf]) -> bool {
    let Ok(canon_target) = fs::canonicalize(target) else {
        return false;
    };

    for known in known_paths {
        if let Ok(canon_known) = fs::canonicalize(known) {
            if canon_target == canon_known {
                return true;
            }
        }
    }

    for dir in allowed_dirs {
        if let Ok(canon_dir) = fs::canonicalize(dir) {
            if canon_target.starts_with(&canon_dir) {
                return true;
            }
        }
    }

    false
}
