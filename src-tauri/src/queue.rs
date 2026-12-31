use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::Utc;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{watch, Mutex};
use uuid::Uuid;

use crate::engine;
use crate::models::{
    AppSettings, EnqueuePayload, HistoryItem, QueueItem, QueueProgressEvent, QueueStatus,
};
use crate::storage;

const PROGRESS_PREFIX: &str = "ATRIS_PROGRESS:";
const FILE_PREFIX: &str = "ATRIS_FILE:";
const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(120);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CancelSignal {
    None,
    Pause,
    Cancel,
}

struct QueueState {
    settings: AppSettings,
    queue: Vec<QueueItem>,
    history: Vec<HistoryItem>,
    paused: bool,
    active_cancels: HashMap<String, watch::Sender<CancelSignal>>,
    item_dest_overrides: HashMap<String, String>,
}

pub fn normalize_interrupted_items(queue: &mut [QueueItem]) -> bool {
    let mut changed = false;
    for item in queue.iter_mut() {
        if matches!(
            item.status,
            QueueStatus::Preparing | QueueStatus::Downloading | QueueStatus::Processing
        ) {
            item.status = QueueStatus::Paused;
            item.speed_bps = 0.0;
            item.eta_seconds = None;
            item.current_phase = "Yarıda kaldı".to_string();
            changed = true;
        }
    }
    changed
}

pub fn should_emit_progress(
    last_emit: Option<(Instant, QueueStatus)>,
    next_status: QueueStatus,
    now: Instant,
) -> bool {
    match last_emit {
        None => true,
        Some((prev_time, prev_status)) => {
            prev_status != next_status || now.duration_since(prev_time) >= PROGRESS_EMIT_INTERVAL
        }
    }
}

#[derive(Clone)]
pub struct QueueManager {
    state: Arc<Mutex<QueueState>>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ParsedProgress {
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub speed_bps: f64,
    pub eta_seconds: Option<u64>,
    pub status: String,
}

fn parse_opt_u64(raw: &str) -> Option<u64> {
    let s = raw.trim();
    if s.is_empty() || s.eq_ignore_ascii_case("na") || s.eq_ignore_ascii_case("none") {
        return None;
    }
    s.parse::<u64>()
        .ok()
        .or_else(|| s.parse::<f64>().ok().filter(|f| f.is_finite() && *f >= 0.0).map(|f| f.round() as u64))
}

fn parse_opt_f64(raw: &str) -> Option<f64> {
    let s = raw.trim();
    if s.is_empty() || s.eq_ignore_ascii_case("na") || s.eq_ignore_ascii_case("none") {
        return None;
    }
    s.parse::<f64>().ok().filter(|f| f.is_finite() && *f >= 0.0)
}

pub fn parse_progress_line(line: &str) -> Option<ParsedProgress> {
    let payload = line.trim().strip_prefix(PROGRESS_PREFIX)?;
    let parts: Vec<&str> = payload.split('|').collect();
    if parts.len() < 6 {
        return None;
    }

    let downloaded_bytes = parse_opt_u64(parts[0]).unwrap_or(0);
    let total_bytes = parse_opt_u64(parts[1]).or_else(|| parse_opt_u64(parts[2]));
    let speed_bps = parse_opt_f64(parts[3]).unwrap_or(0.0);
    let eta_seconds = parse_opt_u64(parts[4]);
    let status = parts[5].trim().to_string();

    Some(ParsedProgress {
        downloaded_bytes,
        total_bytes,
        speed_bps,
        eta_seconds,
        status,
    })
}

fn find_downloaded_file(dest_dir: &str, video_id: &str) -> Option<String> {
    if video_id.trim().is_empty() {
        return None;
    }
    let marker = format!("[{}]", video_id);
    let entries = std::fs::read_dir(dest_dir).ok()?;
    let mut best: Option<(std::time::SystemTime, PathBuf)> = None;

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = path.file_name()?.to_string_lossy();
        if !name.contains(&marker) {
            continue;
        }
        let lower = name.to_lowercase();
        if lower.ends_with(".part") || lower.ends_with(".ytdl") || lower.ends_with(".temp") {
            continue;
        }
        let modified = entry
            .metadata()
            .and_then(|m| m.modified())
            .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
        match &best {
            Some((best_time, _)) if modified <= *best_time => {}
            _ => best = Some((modified, path)),
        }
    }

    best.map(|(_, p)| p.to_string_lossy().to_string())
}

pub fn build_ytdlp_args(
    item: &QueueItem,
    settings: &AppSettings,
    dest_dir: &str,
    ffmpeg_path: Option<&Path>,
) -> Vec<String> {
    let mut args = vec![
        "--newline".to_string(),
        "--progress".to_string(),
        "--no-playlist".to_string(),
        "--no-warnings".to_string(),
        "--progress-template".to_string(),
        format!(
            "download:{PROGRESS_PREFIX}%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(progress.status)s"
        ),
        "--print".to_string(),
        format!("after_move:{FILE_PREFIX}%(filepath)s"),
        "-P".to_string(),
        dest_dir.to_string(),
        "-o".to_string(),
        "%(title).180s [%(id)s].%(ext)s".to_string(),
    ];

    #[cfg(windows)]
    {
        args.push("--windows-filenames".to_string());
    }

    if let Some(ffmpeg) = ffmpeg_path {
        args.push("--ffmpeg-location".to_string());
        args.push(ffmpeg.to_string_lossy().to_string());
    }

    if item.format_type == "audio" {
        let fmt = if item.target_format.trim().is_empty() {
            settings.default_audio_format.as_str()
        } else {
            item.target_format.as_str()
        };
        let quality = if item.target_quality.trim().is_empty() {
            settings.default_audio_quality.as_str()
        } else {
            item.target_quality.as_str()
        };

        args.push("-x".to_string());
        args.push("--audio-format".to_string());
        args.push(fmt.to_lowercase());
        if fmt.eq_ignore_ascii_case("flac") || fmt.eq_ignore_ascii_case("wav") {
            args.push("--audio-quality".to_string());
            args.push("0".to_string());
        } else {
            let q = if quality.ends_with('K') || quality.ends_with('k') {
                quality.to_string()
            } else {
                format!("{}K", quality)
            };
            args.push("--audio-quality".to_string());
            args.push(q);
        }
    } else {
        let quality = if item.target_quality.trim().is_empty() {
            settings.default_video_quality.as_str()
        } else {
            item.target_quality.as_str()
        };
        let ext = if item.target_format.trim().is_empty() {
            "mp4"
        } else {
            item.target_format.as_str()
        };

        let format_selector = if quality.eq_ignore_ascii_case("best") {
            format!("bestvideo[ext={}]+bestaudio[ext=m4a]/bestvideo+bestaudio/best", ext)
        } else if let Ok(height) = quality.parse::<u32>() {
            format!(
                "bestvideo[height<={}][ext={}]+bestaudio[ext=m4a]/bestvideo[height<={}]+bestaudio/best[height<={}]",
                height, ext, height, height
            )
        } else {
            "bestvideo+bestaudio/best".to_string()
        };

        args.push("-f".to_string());
        args.push(format_selector);
        args.push("--merge-output-format".to_string());
        args.push(ext.to_lowercase());
    }

    if settings.embed_metadata {
        args.push("--embed-metadata".to_string());
    }
    if settings.embed_thumbnail {
        args.push("--embed-thumbnail".to_string());
    }

    args.push(item.url.clone());
    args
}

impl QueueManager {
    pub fn new(
        settings: AppSettings,
        mut queue: Vec<QueueItem>,
        history: Vec<HistoryItem>,
    ) -> Self {
        if normalize_interrupted_items(&mut queue) {
            let _ = storage::save_queue(&queue);
        }
        Self {
            state: Arc::new(Mutex::new(QueueState {
                settings,
                queue,
                history,
                paused: false,
                active_cancels: HashMap::new(),
                item_dest_overrides: HashMap::new(),
            })),
        }
    }

    pub async fn get_settings(&self) -> AppSettings {
        self.state.lock().await.settings.clone()
    }

    pub async fn save_settings(&self, mut settings: AppSettings) -> Result<AppSettings, String> {
        settings.concurrency = settings.concurrency.clamp(1, 8);
        storage::save_settings(&settings)?;
        let mut guard = self.state.lock().await;
        guard.settings = settings.clone();
        Ok(settings)
    }

    pub async fn get_queue(&self) -> Vec<QueueItem> {
        self.state.lock().await.queue.clone()
    }

    pub async fn get_history(&self) -> Vec<HistoryItem> {
        self.state.lock().await.history.clone()
    }

    pub async fn clear_history(&self) -> Result<(), String> {
        let mut guard = self.state.lock().await;
        guard.history.clear();
        storage::save_history(&guard.history)
    }

    pub async fn allowed_paths(&self) -> (Vec<PathBuf>, Vec<PathBuf>) {
        let guard = self.state.lock().await;
        let mut allowed_dirs = vec![
            PathBuf::from(&guard.settings.video_download_dir),
            PathBuf::from(&guard.settings.audio_download_dir),
            storage::app_data_dir(),
        ];
        for custom in guard.item_dest_overrides.values() {
            allowed_dirs.push(PathBuf::from(custom));
        }

        let mut known_paths = Vec::new();
        for item in &guard.queue {
            if let Some(p) = &item.destination_path {
                known_paths.push(PathBuf::from(p));
            }
        }
        for item in &guard.history {
            if !item.destination_path.is_empty() {
                known_paths.push(PathBuf::from(&item.destination_path));
            }
        }

        (allowed_dirs, known_paths)
    }

    pub async fn enqueue_downloads(
        &self,
        app: &AppHandle,
        payloads: Vec<EnqueuePayload>,
    ) -> Result<Vec<QueueItem>, String> {
        let now = Utc::now().to_rfc3339();
        let (created, should_autostart, snapshot) = {
            let mut guard = self.state.lock().await;
            let mut next_order = guard
                .queue
                .iter()
                .map(|i| i.order_index)
                .max()
                .map(|m| m + 1)
                .unwrap_or(0);

            let mut created = Vec::with_capacity(payloads.len());
            for p in payloads {
                let already_active = guard.queue.iter().any(|existing| {
                    existing.video_id == p.video_id
                        && existing.format_type == p.format_type
                        && existing.target_format == p.target_format
                        && existing.target_quality == p.target_quality
                        && matches!(
                            existing.status,
                            QueueStatus::Queued
                                | QueueStatus::Preparing
                                | QueueStatus::Downloading
                                | QueueStatus::Processing
                                | QueueStatus::Paused
                        )
                });
                if already_active {
                    continue;
                }

                let id = Uuid::new_v4().to_string();
                if let Some(custom_dir) = p.custom_destination_dir {
                    if !custom_dir.trim().is_empty() {
                        guard.item_dest_overrides.insert(id.clone(), custom_dir);
                    }
                }
                let item = QueueItem {
                    id,
                    video_id: p.video_id,
                    title: p.title,
                    url: p.url,
                    thumbnail: p.thumbnail,
                    author: p.author,
                    duration: p.duration,
                    format_type: p.format_type,
                    target_format: p.target_format,
                    target_quality: p.target_quality,
                    status: QueueStatus::Queued,
                    order_index: next_order,
                    downloaded_bytes: 0,
                    total_bytes: None,
                    speed_bps: 0.0,
                    eta_seconds: None,
                    current_phase: "Kuyrukta bekliyor".to_string(),
                    error: None,
                    destination_path: None,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                };
                next_order += 1;
                guard.queue.push(item.clone());
                created.push(item);
            }

            let _ = storage::save_queue(&guard.queue);
            (
                created,
                guard.settings.auto_start_queue,
                guard.queue.clone(),
            )
        };

        let _ = app.emit("queue-updated", &snapshot);

        if should_autostart && !created.is_empty() {
            self.start_queue(app).await;
        }

        Ok(created)
    }

    pub async fn start_queue(&self, app: &AppHandle) {
        {
            let mut guard = self.state.lock().await;
            guard.paused = false;
        }
        self.schedule_next(app).await;
    }

    fn schedule_next<'a>(
        &'a self,
        app: &'a AppHandle,
    ) -> std::pin::Pin<Box<dyn std::future::Future<Output = ()> + Send + 'a>> {
        Box::pin(async move {
            let (to_spawn, snapshot) = {
                let mut guard = self.state.lock().await;
                if guard.paused {
                    return;
                }

                let max_conc = guard.settings.concurrency.max(1) as usize;
                let active_count = guard.active_cancels.len();
                let available_slots = max_conc.saturating_sub(active_count);
                if available_slots == 0 {
                    return;
                }

                let mut queued_indices: Vec<usize> = guard
                    .queue
                    .iter()
                    .enumerate()
                    .filter(|(_, item)| item.status == QueueStatus::Queued)
                    .map(|(idx, _)| idx)
                    .collect();

                queued_indices.sort_by_key(|&idx| guard.queue[idx].order_index);

                let mut batch = Vec::new();
                for idx in queued_indices.into_iter().take(available_slots) {
                    let id = guard.queue[idx].id.clone();
                    let format_type = guard.queue[idx].format_type.clone();
                    let dest_dir = guard
                        .item_dest_overrides
                        .get(&id)
                        .cloned()
                        .unwrap_or_else(|| {
                            if format_type == "audio" {
                                guard.settings.audio_download_dir.clone()
                            } else {
                                guard.settings.video_download_dir.clone()
                            }
                        });

                    guard.queue[idx].status = QueueStatus::Preparing;
                    guard.queue[idx].current_phase = "Hazırlanıyor...".to_string();
                    guard.queue[idx].error = None;
                    guard.queue[idx].updated_at = Utc::now().to_rfc3339();

                    let (tx, rx) = watch::channel(CancelSignal::None);
                    guard.active_cancels.insert(id, tx);

                    let item_clone = guard.queue[idx].clone();
                    let settings_clone = guard.settings.clone();
                    batch.push((item_clone, settings_clone, dest_dir, rx));
                }

                if batch.is_empty() {
                    return;
                }

                let _ = storage::save_queue(&guard.queue);
                (batch, guard.queue.clone())
            };

            let _ = app.emit("queue-updated", &snapshot);

            for (item, settings, dest_dir, rx) in to_spawn {
                let manager = self.clone();
                let app_clone = app.clone();
                tokio::spawn(async move {
                    manager
                        .spawn_download_worker(app_clone, item, settings, dest_dir, rx)
                        .await;
                });
            }
        })
    }

    async fn spawn_download_worker(
        &self,
        app: AppHandle,
        item: QueueItem,
        settings: AppSettings,
        dest_dir: String,
        mut cancel_rx: watch::Receiver<CancelSignal>,
    ) {
        let item_id = item.id.clone();

        let Some(ytdlp) = engine::resolve_ytdlp() else {
            self.finish_item(
                &app,
                &item_id,
                QueueStatus::Failed,
                "Hata".to_string(),
                Some("yt-dlp bulunamadı. Lütfen Ayarlar sayfasından motoru indirin.".to_string()),
                None,
            )
            .await;
            return;
        };

        if let Err(e) = storage::ensure_dir(Path::new(&dest_dir)) {
            self.finish_item(
                &app,
                &item_id,
                QueueStatus::Failed,
                "Hata".to_string(),
                Some(e),
                None,
            )
            .await;
            return;
        }

        let ffmpeg = engine::resolve_ffmpeg();
        let args = build_ytdlp_args(&item, &settings, &dest_dir, ffmpeg.as_deref());

        let mut cmd = Command::new(ytdlp);
        engine::configure_command(&mut cmd);
        cmd.args(&args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => {
                self.finish_item(
                    &app,
                    &item_id,
                    QueueStatus::Failed,
                    "Hata".to_string(),
                    Some(format!("İndirme başlatılamadı: {}", e)),
                    None,
                )
                .await;
                return;
            }
        };

        self.emit_progress(
            &app,
            &item_id,
            QueueStatus::Downloading,
            0,
            None,
            0.0,
            None,
            "İndiriliyor...".to_string(),
            None,
            None,
        )
        .await;

        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        let mut last_stderr = String::new();
        let stderr_handle = stderr.map(|err_pipe| {
            tokio::spawn(async move {
                let mut reader = BufReader::new(err_pipe);
                let mut buf = Vec::new();
                let mut last_line = String::new();
                while let Ok(n) = reader.read_until(b'\n', &mut buf).await {
                    if n == 0 {
                        break;
                    }
                    let line = String::from_utf8_lossy(&buf);
                    let trimmed = line.trim();
                    if !trimmed.is_empty() {
                        last_line = trimmed.to_string();
                    }
                    buf.clear();
                }
                last_line
            })
        });

        let mut final_path: Option<String> = None;
        let mut last_downloaded = 0u64;
        let mut last_total: Option<u64> = None;
        let mut last_emit: Option<(Instant, QueueStatus)> = None;
        let mut cancel_signal = CancelSignal::None;

        if let Some(out_pipe) = stdout {
            let mut reader = BufReader::new(out_pipe);
            let mut buf = Vec::new();
            loop {
                buf.clear();
                tokio::select! {
                    changed = cancel_rx.changed() => {
                        if changed.is_ok() {
                            let sig = *cancel_rx.borrow();
                            if sig != CancelSignal::None {
                                cancel_signal = sig;
                                let _ = child.kill().await;
                                break;
                            }
                        }
                    }
                    line_res = reader.read_until(b'\n', &mut buf) => {
                        match line_res {
                            Ok(0) => break,
                            Ok(_) => {
                                let line = String::from_utf8_lossy(&buf).into_owned();
                                if let Some(path_str) = line.trim().strip_prefix(FILE_PREFIX) {
                                    let p = path_str.trim();
                                    if !p.is_empty() {
                                        final_path = Some(p.to_string());
                                    }
                                } else if let Some(prog) = parse_progress_line(&line) {
                                    last_downloaded = prog.downloaded_bytes;
                                    if prog.total_bytes.is_some() {
                                        last_total = prog.total_bytes;
                                    }
                                    let (status, phase) = if prog.status == "finished" {
                                        (QueueStatus::Processing, "İşleniyor...".to_string())
                                    } else if item.format_type == "audio" {
                                        (QueueStatus::Downloading, "Ses indiriliyor".to_string())
                                    } else {
                                        (QueueStatus::Downloading, "Video indiriliyor".to_string())
                                    };
                                    let now = Instant::now();
                                    if should_emit_progress(last_emit, status, now) {
                                        last_emit = Some((now, status));
                                        self.emit_progress(
                                            &app,
                                            &item_id,
                                            status,
                                            prog.downloaded_bytes,
                                            last_total,
                                            prog.speed_bps,
                                            prog.eta_seconds,
                                            phase,
                                            None,
                                            final_path.clone(),
                                        )
                                        .await;
                                    }
                                } else if line.contains("[Merger]") || line.contains("[ExtractAudio]") || line.contains("[Metadata]") || line.contains("[EmbedThumbnail]") {
                                    let now = Instant::now();
                                    if should_emit_progress(last_emit, QueueStatus::Processing, now) {
                                        last_emit = Some((now, QueueStatus::Processing));
                                        self.emit_progress(
                                            &app,
                                            &item_id,
                                            QueueStatus::Processing,
                                            last_downloaded,
                                            last_total,
                                            0.0,
                                            None,
                                            "Medya işleniyor...".to_string(),
                                            None,
                                            final_path.clone(),
                                        )
                                        .await;
                                    }
                                }
                            }
                            Err(_) => break,
                        }
                    }
                }
            }
        }

        let exit_status = child.wait().await;
        if let Some(handle) = stderr_handle {
            if let Ok(line) = handle.await {
                last_stderr = line;
            }
        }

        match cancel_signal {
            CancelSignal::Pause => {
                self.finish_item(
                    &app,
                    &item_id,
                    QueueStatus::Paused,
                    "Duraklatıldı".to_string(),
                    None,
                    final_path,
                )
                .await;
            }
            CancelSignal::Cancel => {
                self.finish_item(
                    &app,
                    &item_id,
                    QueueStatus::Cancelled,
                    "İptal edildi".to_string(),
                    None,
                    None,
                )
                .await;
            }
            CancelSignal::None => match exit_status {
                Ok(status) if status.success() => {
                    let resolved_path = final_path
                        .filter(|p| Path::new(p).is_file())
                        .or_else(|| find_downloaded_file(&dest_dir, &item.video_id));

                    let size_bytes = resolved_path
                        .as_deref()
                        .and_then(|p| std::fs::metadata(p).ok())
                        .map(|m| m.len())
                        .unwrap_or(last_total.unwrap_or(last_downloaded));

                    self.complete_item(&app, &item_id, resolved_path, size_bytes)
                        .await;
                }
                Ok(status) => {
                    let msg = if last_stderr.is_empty() {
                        format!("yt-dlp çıkış kodu: {:?}", status.code())
                    } else {
                        last_stderr
                    };
                    self.finish_item(
                        &app,
                        &item_id,
                        QueueStatus::Failed,
                        "Hata".to_string(),
                        Some(msg),
                        None,
                    )
                    .await;
                }
                Err(e) => {
                    self.finish_item(
                        &app,
                        &item_id,
                        QueueStatus::Failed,
                        "Hata".to_string(),
                        Some(format!("İşlem sonlandırma hatası: {}", e)),
                        None,
                    )
                    .await;
                }
            },
        }
    }

    #[allow(clippy::too_many_arguments)]
    async fn emit_progress(
        &self,
        app: &AppHandle,
        item_id: &str,
        status: QueueStatus,
        downloaded_bytes: u64,
        total_bytes: Option<u64>,
        speed_bps: f64,
        eta_seconds: Option<u64>,
        current_phase: String,
        error: Option<String>,
        destination_path: Option<String>,
    ) {
        {
            let mut guard = self.state.lock().await;
            if let Some(item) = guard.queue.iter_mut().find(|i| i.id == item_id) {
                item.status = status;
                item.downloaded_bytes = downloaded_bytes;
                if total_bytes.is_some() {
                    item.total_bytes = total_bytes;
                }
                item.speed_bps = speed_bps;
                item.eta_seconds = eta_seconds;
                item.current_phase = current_phase.clone();
                if error.is_some() {
                    item.error = error.clone();
                }
                if destination_path.is_some() {
                    item.destination_path = destination_path.clone();
                }
                item.updated_at = Utc::now().to_rfc3339();
            }
        }

        let event = QueueProgressEvent {
            id: item_id.to_string(),
            status,
            downloaded_bytes,
            total_bytes,
            speed_bps,
            eta_seconds,
            current_phase,
            error,
            destination_path,
        };
        let _ = app.emit("queue-progress", &event);
    }

    async fn complete_item(
        &self,
        app: &AppHandle,
        item_id: &str,
        destination_path: Option<String>,
        size_bytes: u64,
    ) {
        let now = Utc::now().to_rfc3339();
        let (notify_title, snapshot, dest_for_event) = {
            let mut guard = self.state.lock().await;
            guard.active_cancels.remove(item_id);
            let mut title_opt = None;
            let mut dest_out = destination_path.clone();

            if let Some(item) = guard.queue.iter_mut().find(|i| i.id == item_id) {
                item.status = QueueStatus::Completed;
                item.downloaded_bytes = size_bytes;
                item.total_bytes = Some(size_bytes);
                item.speed_bps = 0.0;
                item.eta_seconds = Some(0);
                item.current_phase = "Tamamlandı".to_string();
                item.error = None;
                if destination_path.is_some() {
                    item.destination_path = destination_path.clone();
                }
                dest_out = item.destination_path.clone();
                item.updated_at = now.clone();
                title_opt = Some(item.title.clone());

                let history_item = HistoryItem {
                    id: Uuid::new_v4().to_string(),
                    video_id: item.video_id.clone(),
                    title: item.title.clone(),
                    channel_title: item.author.clone(),
                    format_type: item.format_type.clone(),
                    format_ext: item.target_format.clone(),
                    quality: item.target_quality.clone(),
                    size_bytes,
                    destination_path: dest_out.clone().unwrap_or_default(),
                    duration: item.duration.clone(),
                    thumbnail: item.thumbnail.clone(),
                    completed_at: now,
                };
                guard.history.insert(0, history_item);
                let _ = storage::save_history(&guard.history);
            }

            let _ = storage::save_queue(&guard.queue);
            let notify = if guard.settings.notifications_enabled {
                title_opt
            } else {
                None
            };
            (notify, guard.queue.clone(), dest_out)
        };

        let event = QueueProgressEvent {
            id: item_id.to_string(),
            status: QueueStatus::Completed,
            downloaded_bytes: size_bytes,
            total_bytes: Some(size_bytes),
            speed_bps: 0.0,
            eta_seconds: Some(0),
            current_phase: "Tamamlandı".to_string(),
            error: None,
            destination_path: dest_for_event,
        };
        let _ = app.emit("queue-progress", &event);
        let _ = app.emit("queue-updated", &snapshot);

        let _ = notify_title;

        self.schedule_next(app).await;
    }

    async fn finish_item(
        &self,
        app: &AppHandle,
        item_id: &str,
        status: QueueStatus,
        phase: String,
        error: Option<String>,
        destination_path: Option<String>,
    ) {
        let now = Utc::now().to_rfc3339();
        let (downloaded, total, snapshot) = {
            let mut guard = self.state.lock().await;
            guard.active_cancels.remove(item_id);
            let mut dl = 0u64;
            let mut tot = None;
            if let Some(item) = guard.queue.iter_mut().find(|i| i.id == item_id) {
                item.status = status;
                item.speed_bps = 0.0;
                item.eta_seconds = None;
                item.current_phase = phase.clone();
                item.error = error.clone();
                if destination_path.is_some() {
                    item.destination_path = destination_path.clone();
                }
                item.updated_at = now;
                dl = item.downloaded_bytes;
                tot = item.total_bytes;
            }
            let _ = storage::save_queue(&guard.queue);
            (dl, tot, guard.queue.clone())
        };

        let event = QueueProgressEvent {
            id: item_id.to_string(),
            status,
            downloaded_bytes: downloaded,
            total_bytes: total,
            speed_bps: 0.0,
            eta_seconds: None,
            current_phase: phase,
            error,
            destination_path,
        };
        let _ = app.emit("queue-progress", &event);
        let _ = app.emit("queue-updated", &snapshot);

        self.schedule_next(app).await;
    }

    pub async fn pause_download(&self, app: &AppHandle, id: &str) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            if let Some(tx) = guard.active_cancels.get(id) {
                let _ = tx.send(CancelSignal::Pause);
            }
            if let Some(item) = guard.queue.iter_mut().find(|i| i.id == id) {
                if matches!(
                    item.status,
                    QueueStatus::Queued
                        | QueueStatus::Preparing
                        | QueueStatus::Downloading
                        | QueueStatus::Processing
                ) {
                    item.status = QueueStatus::Paused;
                    item.speed_bps = 0.0;
                    item.eta_seconds = None;
                    item.current_phase = "Duraklatıldı".to_string();
                    item.updated_at = Utc::now().to_rfc3339();
                }
            }
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
    }

    pub async fn resume_download(&self, app: &AppHandle, id: &str) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            if let Some(item) = guard.queue.iter_mut().find(|i| i.id == id) {
                if matches!(
                    item.status,
                    QueueStatus::Paused | QueueStatus::Failed | QueueStatus::Cancelled
                ) {
                    item.status = QueueStatus::Queued;
                    item.current_phase = "Kuyrukta bekliyor".to_string();
                    item.error = None;
                    item.updated_at = Utc::now().to_rfc3339();
                }
            }
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
        self.start_queue(app).await;
    }

    pub async fn cancel_download(&self, app: &AppHandle, id: &str) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            if let Some(tx) = guard.active_cancels.get(id) {
                let _ = tx.send(CancelSignal::Cancel);
            }
            if let Some(item) = guard.queue.iter_mut().find(|i| i.id == id) {
                if item.status != QueueStatus::Completed {
                    item.status = QueueStatus::Cancelled;
                    item.speed_bps = 0.0;
                    item.eta_seconds = None;
                    item.current_phase = "İptal edildi".to_string();
                    item.updated_at = Utc::now().to_rfc3339();
                }
            }
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
    }

    pub async fn retry_download(&self, app: &AppHandle, id: &str) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            if let Some(item) = guard.queue.iter_mut().find(|i| i.id == id) {
                item.status = QueueStatus::Queued;
                item.downloaded_bytes = 0;
                item.total_bytes = None;
                item.speed_bps = 0.0;
                item.eta_seconds = None;
                item.error = None;
                item.current_phase = "Kuyrukta bekliyor".to_string();
                item.updated_at = Utc::now().to_rfc3339();
            }
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
        self.start_queue(app).await;
    }

    pub async fn remove_queue_item(&self, app: &AppHandle, id: &str) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            if let Some(tx) = guard.active_cancels.remove(id) {
                let _ = tx.send(CancelSignal::Cancel);
            }
            guard.item_dest_overrides.remove(id);
            guard.queue.retain(|i| i.id != id);
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
    }

    pub async fn clear_completed_queue(&self, app: &AppHandle) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            guard.queue.retain(|i| i.status != QueueStatus::Completed);
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
    }

    pub async fn pause_all_queue(&self, app: &AppHandle) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            guard.paused = true;
            for tx in guard.active_cancels.values() {
                let _ = tx.send(CancelSignal::Pause);
            }
            for item in &mut guard.queue {
                if matches!(
                    item.status,
                    QueueStatus::Queued
                        | QueueStatus::Preparing
                        | QueueStatus::Downloading
                        | QueueStatus::Processing
                ) {
                    item.status = QueueStatus::Paused;
                    item.speed_bps = 0.0;
                    item.eta_seconds = None;
                    item.current_phase = "Duraklatıldı".to_string();
                    item.updated_at = Utc::now().to_rfc3339();
                }
            }
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
    }

    pub async fn resume_all_queue(&self, app: &AppHandle) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            guard.paused = false;
            for item in &mut guard.queue {
                if item.status == QueueStatus::Paused {
                    item.status = QueueStatus::Queued;
                    item.current_phase = "Kuyrukta bekliyor".to_string();
                    item.updated_at = Utc::now().to_rfc3339();
                }
            }
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
        self.start_queue(app).await;
    }

    pub async fn cancel_all_queue(&self, app: &AppHandle) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            guard.paused = true;
            for tx in guard.active_cancels.values() {
                let _ = tx.send(CancelSignal::Cancel);
            }
            for item in &mut guard.queue {
                if item.status != QueueStatus::Completed {
                    item.status = QueueStatus::Cancelled;
                    item.speed_bps = 0.0;
                    item.eta_seconds = None;
                    item.current_phase = "İptal edildi".to_string();
                    item.updated_at = Utc::now().to_rfc3339();
                }
            }
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
    }

    pub async fn clear_all_queue(&self, app: &AppHandle) {
        let snapshot = {
            let mut guard = self.state.lock().await;
            guard.paused = true;
            for (_, tx) in guard.active_cancels.drain() {
                let _ = tx.send(CancelSignal::Cancel);
            }
            guard.item_dest_overrides.clear();
            guard.queue.clear();
            let _ = storage::save_queue(&guard.queue);
            guard.queue.clone()
        };
        let _ = app.emit("queue-updated", &snapshot);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::default_settings;
    use std::fs;

    fn sample_item(format_type: &str, target_format: &str, target_quality: &str) -> QueueItem {
        QueueItem {
            id: "test-1".to_string(),
            video_id: "dQw4w9WgXcQ".to_string(),
            title: "Test Video".to_string(),
            url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ".to_string(),
            thumbnail: String::new(),
            author: "Tester".to_string(),
            duration: "3:33".to_string(),
            format_type: format_type.to_string(),
            target_format: target_format.to_string(),
            target_quality: target_quality.to_string(),
            status: QueueStatus::Queued,
            order_index: 0,
            downloaded_bytes: 0,
            total_bytes: None,
            speed_bps: 0.0,
            eta_seconds: None,
            current_phase: "Kuyrukta bekliyor".to_string(),
            error: None,
            destination_path: None,
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        }
    }

    #[test]
    fn test_build_ytdlp_args_video() {
        let settings = default_settings();
        let item = sample_item("video", "mp4", "1080");
        let args = build_ytdlp_args(&item, &settings, "/tmp/videos", Some(Path::new("/bin/ffmpeg")));

        assert!(args.contains(&"-f".to_string()));
        assert!(args.iter().any(|a| a.contains("height<=1080")));
        assert!(args.contains(&"--merge-output-format".to_string()));
        assert!(args.contains(&"mp4".to_string()));
        assert!(args.contains(&"--embed-metadata".to_string()));
        assert!(args.contains(&"--embed-thumbnail".to_string()));
        assert!(args.contains(&"--ffmpeg-location".to_string()));
        assert_eq!(args.last().map(String::as_str), Some(item.url.as_str()));
    }

    #[test]
    fn test_build_ytdlp_args_audio_mp3_and_flac() {
        let settings = default_settings();
        let mp3_item = sample_item("audio", "mp3", "320");
        let args = build_ytdlp_args(&mp3_item, &settings, "/tmp/music", None);
        assert!(args.contains(&"-x".to_string()));
        assert!(args.contains(&"--audio-format".to_string()));
        assert!(args.contains(&"mp3".to_string()));
        assert!(args.contains(&"320K".to_string()));
        assert!(!args.contains(&"--ffmpeg-location".to_string()));

        let flac_item = sample_item("audio", "flac", "320");
        let flac_args = build_ytdlp_args(&flac_item, &settings, "/tmp/music", None);
        assert!(flac_args.contains(&"flac".to_string()));
        assert!(flac_args.contains(&"0".to_string()));
    }

    #[test]
    fn test_parse_progress_line_variants() {
        let p = parse_progress_line("ATRIS_PROGRESS:1024|4096|NA|512.5|6|downloading").unwrap();
        assert_eq!(p.downloaded_bytes, 1024);
        assert_eq!(p.total_bytes, Some(4096));
        assert!((p.speed_bps - 512.5).abs() < f64::EPSILON);
        assert_eq!(p.eta_seconds, Some(6));
        assert_eq!(p.status, "downloading");

        let est = parse_progress_line("ATRIS_PROGRESS:2048|NA|8192.0|NA|NA|finished").unwrap();
        assert_eq!(est.downloaded_bytes, 2048);
        assert_eq!(est.total_bytes, Some(8192));
        assert_eq!(est.speed_bps, 0.0);
        assert_eq!(est.eta_seconds, None);
        assert_eq!(est.status, "finished");

        assert!(parse_progress_line("random stdout line").is_none());
        assert!(parse_progress_line("ATRIS_PROGRESS:1|2").is_none());
    }

    #[test]
    fn test_path_allowed_validation() {
        let temp_root = std::env::temp_dir().join(format!("atris_tube_test_{}", Uuid::new_v4()));
        let allowed_dir = temp_root.join("allowed");
        let outside_dir = temp_root.join("outside");
        fs::create_dir_all(&allowed_dir).unwrap();
        fs::create_dir_all(&outside_dir).unwrap();

        let inside_file = allowed_dir.join("song.mp3");
        let outside_file = outside_dir.join("secret.txt");
        fs::write(&inside_file, b"ok").unwrap();
        fs::write(&outside_file, b"no").unwrap();

        assert!(storage::is_path_allowed(&inside_file, &[allowed_dir.clone()], &[]));
        assert!(!storage::is_path_allowed(&outside_file, &[allowed_dir.clone()], &[]));
        assert!(storage::is_path_allowed(
            &outside_file,
            &[allowed_dir],
            &[outside_file.clone()]
        ));

        let _ = fs::remove_dir_all(&temp_root);
    }

    #[test]
    fn test_normalize_interrupted_items() {
        let mut items = vec![
            sample_item("video", "mp4", "1080"),
            sample_item("audio", "mp3", "320"),
            sample_item("video", "mp4", "720"),
        ];
        items[0].status = QueueStatus::Downloading;
        items[0].speed_bps = 1234.0;
        items[1].status = QueueStatus::Completed;
        items[2].status = QueueStatus::Preparing;

        assert!(normalize_interrupted_items(&mut items));
        assert_eq!(items[0].status, QueueStatus::Paused);
        assert_eq!(items[0].speed_bps, 0.0);
        assert_eq!(items[1].status, QueueStatus::Completed);
        assert_eq!(items[2].status, QueueStatus::Paused);
        assert!(!normalize_interrupted_items(&mut items));
    }

    #[test]
    fn test_should_emit_progress_throttling() {
        let t0 = Instant::now();
        assert!(should_emit_progress(None, QueueStatus::Downloading, t0));
        assert!(!should_emit_progress(
            Some((t0, QueueStatus::Downloading)),
            QueueStatus::Downloading,
            t0 + Duration::from_millis(40)
        ));
        assert!(should_emit_progress(
            Some((t0, QueueStatus::Downloading)),
            QueueStatus::Processing,
            t0 + Duration::from_millis(40)
        ));
        assert!(should_emit_progress(
            Some((t0, QueueStatus::Downloading)),
            QueueStatus::Downloading,
            t0 + Duration::from_millis(150)
        ));
    }
}
