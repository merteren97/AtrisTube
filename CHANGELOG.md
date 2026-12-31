# Changelog

All notable changes to AtrisTube will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-31

### Added

- One-click in-app **FFmpeg** installer (`ffmpeg.exe` & `ffprobe.exe` from `yt-dlp/FFmpeg-Builds`) into local app bin directory on Windows — no manual `PATH` setup required.
- Live streaming download & extraction progress bar (`engine-install-progress`) for both `yt-dlp` and `FFmpeg` setup/updates.
- Dedicated per-engine Install/Update buttons and an **"Install Missing" (`Eksikleri Kur`)** action in Settings.
- Top missing-dependency banner with direct shortcut to Settings when `yt-dlp` or `FFmpeg` is absent.

### Changed

- Upgraded `update_ytdlp` to stream directly to disk for lower memory usage.
- Switched project license to **GNU General Public License v3.0 (GPL-3.0)**.

## [1.0.0] - 2026-12-31

### Added

- YouTube search with autocomplete suggestions and direct video/playlist URL support.
- Playlist explorer for browsing entries and batch-queuing downloads.
- Concurrent download queue with pause, resume, cancel, retry, and live progress updates.
- Format support for MP4, MP3, M4A, FLAC, and Opus with metadata and thumbnail embedding.
- Obsidian Crimson Dark and Light themes.
- In-app `yt-dlp` engine management and `ffmpeg` integration.
