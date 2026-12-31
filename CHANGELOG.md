# Changelog

All notable changes to AtrisTube will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Public open-source repository scaffolding (GPL-3.0 license, contributor/security docs, issue & PR templates).
- GitHub Actions CI workflow (frontend typecheck/build on Ubuntu, Rust tests/check on Windows).
- Signed GitHub Releases pipeline with Tauri 2 updater artifact generation and `latest.json`.
- Tauri 2 auto-updater integration with graceful fallback on unsigned local development builds.

## [1.0.0] - 2026-12-31

### Added

- YouTube search with autocomplete suggestions and direct video/playlist URL support.
- Playlist explorer for browsing entries and batch-queuing downloads.
- Concurrent download queue with pause, resume, cancel, retry, and live progress updates.
- Format support for MP4, MP3, M4A, FLAC, and Opus with metadata and thumbnail embedding.
- Obsidian Crimson Dark and Light themes.
- In-app `yt-dlp` engine management and `ffmpeg` integration.
