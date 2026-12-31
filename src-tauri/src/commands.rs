use std::path::Path;
use std::process::Command as StdCommand;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;

use crate::engine;
use crate::models::{
    AppSettings, AppUpdateInfo, AppUpdateProgressEvent, BootstrapPayload, EnqueuePayload,
    HistoryItem, MediaInspectionResult, PlaylistInfo, QueueItem, SearchResponse, YtdlpUpdateCheck,
};
use crate::queue::QueueManager;
use crate::storage;

#[tauri::command]
pub async fn bootstrap(state: State<'_, QueueManager>) -> Result<BootstrapPayload, String> {
    let settings = state.get_settings().await;
    let queue = state.get_queue().await;
    let history = state.get_history().await;
    let engine_status = engine::get_engine_status().await;

    Ok(BootstrapPayload {
        settings,
        queue,
        history,
        engine_status,
    })
}

#[tauri::command]
pub async fn get_settings(state: State<'_, QueueManager>) -> Result<AppSettings, String> {
    Ok(state.get_settings().await)
}

#[tauri::command]
pub async fn save_settings(
    state: State<'_, QueueManager>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    state.save_settings(settings).await
}

#[tauri::command]
pub async fn search_youtube(
    query: String,
    continuation_token: Option<String>,
) -> Result<SearchResponse, String> {
    engine::search_youtube(&query, continuation_token.as_deref()).await
}

#[tauri::command]
pub async fn get_suggestions(query: String) -> Result<Vec<String>, String> {
    engine::get_suggestions(&query).await
}

#[tauri::command]
pub async fn inspect_url(url: String) -> Result<MediaInspectionResult, String> {
    engine::inspect_url(&url).await
}

#[tauri::command]
pub async fn inspect_playlist(url: String) -> Result<PlaylistInfo, String> {
    engine::inspect_playlist(&url).await
}

#[tauri::command]
pub async fn enqueue_downloads(
    app: AppHandle,
    state: State<'_, QueueManager>,
    items: Vec<EnqueuePayload>,
) -> Result<Vec<QueueItem>, String> {
    state.enqueue_downloads(&app, items).await
}

#[tauri::command]
pub async fn get_queue(state: State<'_, QueueManager>) -> Result<Vec<QueueItem>, String> {
    Ok(state.get_queue().await)
}

#[tauri::command]
pub async fn start_queue(app: AppHandle, state: State<'_, QueueManager>) -> Result<(), String> {
    state.start_queue(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn pause_download(
    app: AppHandle,
    state: State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    state.pause_download(&app, &id).await;
    Ok(())
}

#[tauri::command]
pub async fn resume_download(
    app: AppHandle,
    state: State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    state.resume_download(&app, &id).await;
    Ok(())
}

#[tauri::command]
pub async fn cancel_download(
    app: AppHandle,
    state: State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    state.cancel_download(&app, &id).await;
    Ok(())
}

#[tauri::command]
pub async fn retry_download(
    app: AppHandle,
    state: State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    state.retry_download(&app, &id).await;
    Ok(())
}

#[tauri::command]
pub async fn remove_queue_item(
    app: AppHandle,
    state: State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    state.remove_queue_item(&app, &id).await;
    Ok(())
}

#[tauri::command]
pub async fn clear_completed_queue(
    app: AppHandle,
    state: State<'_, QueueManager>,
) -> Result<(), String> {
    state.clear_completed_queue(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn pause_all_queue(
    app: AppHandle,
    state: State<'_, QueueManager>,
) -> Result<(), String> {
    state.pause_all_queue(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn resume_all_queue(
    app: AppHandle,
    state: State<'_, QueueManager>,
) -> Result<(), String> {
    state.resume_all_queue(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn cancel_all_queue(
    app: AppHandle,
    state: State<'_, QueueManager>,
) -> Result<(), String> {
    state.cancel_all_queue(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn clear_all_queue(
    app: AppHandle,
    state: State<'_, QueueManager>,
) -> Result<(), String> {
    state.clear_all_queue(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn get_history(state: State<'_, QueueManager>) -> Result<Vec<HistoryItem>, String> {
    Ok(state.get_history().await)
}

#[tauri::command]
pub async fn clear_history(state: State<'_, QueueManager>) -> Result<(), String> {
    state.clear_history().await
}

#[tauri::command]
pub async fn select_folder(app: AppHandle) -> Result<Option<String>, String> {
    let picked = tokio::task::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
        .await
        .map_err(|e| format!("Klasör seçici hatası: {}", e))?;

    Ok(picked.map(|p| p.to_string()))
}

fn validate_allowed_path(
    target: &Path,
    allowed_dirs: &[std::path::PathBuf],
    known_paths: &[std::path::PathBuf],
) -> Result<std::path::PathBuf, String> {
    if !target.exists() {
        return Err("Dosya veya klasör bulunamadı.".to_string());
    }
    if !storage::is_path_allowed(target, allowed_dirs, known_paths) {
        return Err("Güvenlik nedeniyle bu yola erişim reddedildi.".to_string());
    }
    std::fs::canonicalize(target).map_err(|e| format!("Yol çözümlenemedi: {}", e))
}

#[cfg(windows)]
fn display_path_for_shell(path: &Path) -> String {
    let s = path.to_string_lossy();
    s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
}

#[tauri::command]
pub async fn open_file(state: State<'_, QueueManager>, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Dosya yolu kayıtlı değil.".to_string());
    }
    let (allowed_dirs, known_paths) = state.allowed_paths().await;
    let canon = validate_allowed_path(Path::new(trimmed), &allowed_dirs, &known_paths)?;

    #[cfg(windows)]
    {
        // Launch via explorer.exe so Windows Shell handles Unicode, spaces,
        // parentheses, and '&' safely without cmd.exe metacharacter bugs.
        StdCommand::new("explorer.exe")
            .arg(display_path_for_shell(&canon))
            .spawn()
            .map_err(|e| format!("Dosya açılamadı: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        StdCommand::new("open")
            .arg(&canon)
            .spawn()
            .map_err(|e| format!("Dosya açılamadı: {}", e))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        StdCommand::new("xdg-open")
            .arg(&canon)
            .spawn()
            .map_err(|e| format!("Dosya açılamadı: {}", e))?;
    }

    Ok(())
}

#[tauri::command]
pub async fn open_folder(state: State<'_, QueueManager>, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Klasör yolu kayıtlı değil.".to_string());
    }

    let raw_path = Path::new(trimmed);
    let (allowed_dirs, known_paths) = state.allowed_paths().await;

    // If the file itself exists, select it in Explorer; if the file was moved/deleted,
    // gracefully fall back to opening its parent directory if that directory exists and is allowed.
    let target_dir = if raw_path.is_dir() {
        raw_path
    } else {
        raw_path.parent().unwrap_or(raw_path)
    };

    let canon_dir = validate_allowed_path(target_dir, &allowed_dirs, &known_paths)?;

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;

        if raw_path.is_file() {
            if let Ok(canon_file) = std::fs::canonicalize(raw_path) {
                if storage::is_path_allowed(&canon_file, &allowed_dirs, &known_paths) {
                    let clean_file = display_path_for_shell(&canon_file);
                    // explorer.exe requires `/select,"C:\path\file.mp4"` (quote AFTER the comma),
                    // NOT `"/select,C:\path\file.mp4"`, otherwise Explorer falls back to Documents.
                    StdCommand::new("explorer.exe")
                        .raw_arg(format!("/select,\"{}\"", clean_file))
                        .spawn()
                        .map_err(|e| format!("Klasör açılamadı: {}", e))?;
                    return Ok(());
                }
            }
        }
        StdCommand::new("explorer.exe")
            .arg(display_path_for_shell(&canon_dir))
            .spawn()
            .map_err(|e| format!("Klasör açılamadı: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        StdCommand::new("open")
            .arg(&canon_dir)
            .spawn()
            .map_err(|e| format!("Klasör açılamadı: {}", e))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        StdCommand::new("xdg-open")
            .arg(&canon_dir)
            .spawn()
            .map_err(|e| format!("Klasör açılamadı: {}", e))?;
    }

    Ok(())
}

#[tauri::command]
pub async fn check_ytdlp_update() -> Result<YtdlpUpdateCheck, String> {
    engine::check_ytdlp_update().await
}

#[tauri::command]
pub async fn update_ytdlp(app: AppHandle) -> Result<String, String> {
    engine::update_ytdlp(Some(&app)).await
}

#[tauri::command]
pub async fn install_ffmpeg(app: AppHandle) -> Result<String, String> {
    engine::install_ffmpeg(Some(&app)).await
}

fn updater_pubkey_configured(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|cfg| cfg.get("pubkey"))
        .and_then(|val| val.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false)
}

#[tauri::command]
pub async fn check_app_update(app: AppHandle) -> Result<AppUpdateInfo, String> {
    let current_version = app.package_info().version.to_string();

    if !updater_pubkey_configured(&app) {
        return Ok(AppUpdateInfo {
            configured: false,
            update_available: false,
            current_version,
            latest_version: None,
            notes: None,
            pub_date: None,
        });
    }

    let updater = match app.updater() {
        Ok(u) => u,
        Err(err) => {
            let msg = err.to_string().to_lowercase();
            if msg.contains("pubkey") || msg.contains("public key") || msg.contains("endpoint") {
                return Ok(AppUpdateInfo {
                    configured: false,
                    update_available: false,
                    current_version,
                    latest_version: None,
                    notes: None,
                    pub_date: None,
                });
            }
            return Err(format!("Güncelleyici başlatılamadı: {}", err));
        }
    };

    let update = updater
        .check()
        .await
        .map_err(|e| format!("Güncelleme kontrol edilemedi: {}", e))?;

    match update {
        Some(update) => Ok(AppUpdateInfo {
            configured: true,
            update_available: true,
            current_version,
            latest_version: Some(update.version),
            notes: update.body,
            pub_date: update.date.map(|d| d.to_string()),
        }),
        None => Ok(AppUpdateInfo {
            configured: true,
            update_available: false,
            current_version,
            latest_version: None,
            notes: None,
            pub_date: None,
        }),
    }
}

#[tauri::command]
pub async fn install_app_update(app: AppHandle) -> Result<(), String> {
    if !updater_pubkey_configured(&app) {
        return Err("Otomatik güncelleme bu derlemede yapılandırılmamış.".to_string());
    }

    let updater = app
        .updater()
        .map_err(|e| format!("Güncelleyici başlatılamadı: {}", e))?;

    let Some(update) = updater
        .check()
        .await
        .map_err(|e| format!("Güncelleme kontrol edilemedi: {}", e))?
    else {
        return Err("Yeni bir uygulama güncellemesi bulunamadı.".to_string());
    };

    let _ = app.emit(
        "app-update-progress",
        AppUpdateProgressEvent {
            downloaded_bytes: 0,
            total_bytes: None,
            phase: "downloading".to_string(),
        },
    );

    let downloaded_bytes = Arc::new(AtomicU64::new(0));
    let downloaded_for_chunk = Arc::clone(&downloaded_bytes);
    let downloaded_for_finish = Arc::clone(&downloaded_bytes);
    let progress_app = app.clone();
    let finish_app = app.clone();

    update
        .download_and_install(
            move |chunk_length, content_length| {
                let current = downloaded_for_chunk
                    .fetch_add(chunk_length as u64, Ordering::Relaxed)
                    + chunk_length as u64;
                let _ = progress_app.emit(
                    "app-update-progress",
                    AppUpdateProgressEvent {
                        downloaded_bytes: current,
                        total_bytes: content_length,
                        phase: "downloading".to_string(),
                    },
                );
            },
            move || {
                let current = downloaded_for_finish.load(Ordering::Relaxed);
                let _ = finish_app.emit(
                    "app-update-progress",
                    AppUpdateProgressEvent {
                        downloaded_bytes: current,
                        total_bytes: Some(current),
                        phase: "installing".to_string(),
                    },
                );
            },
        )
        .await
        .map_err(|e| format!("Güncelleme indirilemedi veya kurulamadı: {}", e))?;

    app.restart();
}
