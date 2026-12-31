<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/atris-tube-logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="public/atris-tube-logo-light.svg" />
    <img alt="AtrisTube logo" src="public/atris-tube-logo-dark.svg" width="128" />
  </picture>
</p>

<h1 align="center">AtrisTube</h1>

<p align="center">
  Fast, lightweight YouTube &amp; media search, playlist explorer, and concurrent queue downloader built with Tauri 2, React 19, and Rust.
</p>

<p align="center">
  <strong>English</strong> · <a href="README-TR.md">Türkçe</a> · <a href="https://atrishub.com">AtrisHub</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="GPL-3.0 License" src="https://img.shields.io/badge/license-GPL--3.0-dc2626.svg" /></a>
  <a href="https://github.com/merteren97/AtrisTube/releases/latest"><img alt="Latest Release" src="https://img.shields.io/github/v/release/merteren97/AtrisTube?color=e11d48&label=release" /></a>
  <a href="https://github.com/merteren97/AtrisTube/actions/workflows/ci.yml"><img alt="CI Status" src="https://github.com/merteren97/AtrisTube/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://atrishub.com"><img alt="AtrisHub Ecosystem" src="https://img.shields.io/badge/Atris_Ecosystem-atrishub.com-ef233c.svg" /></a>
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0f172a" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-2021-000000?logo=rust&logoColor=white" />
</p>

---

## Features

- **YouTube Search & Suggestions** — Fast search with autocomplete suggestions and smart video/playlist URL detection.
- **Playlist Explorer** — Inspect entire playlists, filter/select entries, and enqueue batches with custom formats.
- **Concurrent Download Queue** — Parallel Rust-managed download scheduler with pause, resume, cancel, retry, throttled real-time progress, and crash-safe persistence.
- **Flexible Formats & Metadata** — Export as **MP4**, **MP3**, **M4A**, **FLAC**, or **Opus** with optional ID3 metadata and high-res thumbnail embedding.
- **Custom Frameless Desktop Shell** — Native-feel custom titlebar, low memory footprint, and **Obsidian Crimson** Dark & Light themes.
- **Built-in Engine & Signed Auto-Updater** — One-click `yt-dlp` setup/update from Settings plus signed **Tauri 2** automatic application updates via GitHub Releases.

## Atris Ecosystem

AtrisTube is part of the **Atris** desktop application ecosystem. Discover more tools, releases, and updates at **[atrishub.com](https://atrishub.com)**.

## Installation

### Download (Recommended)

Download the latest Windows installer (`-setup.exe` or `.msi`) from the [GitHub Releases](https://github.com/merteren97/AtrisTube/releases/latest) page.

- On first launch, open **Settings** to automatically install/update `yt-dlp` in one click.
- Install **`ffmpeg`** and ensure it is available on your system `PATH` (used for video/audio stream merging, audio extraction, and metadata/thumbnail embedding).
- Future updates are delivered automatically inside the app via signed GitHub Releases (`latest.json`).

### Build from Source

#### Prerequisites

- [Node.js](https://nodejs.org/) 20+ and npm 10+
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- **Windows:** [Microsoft Edge WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (preinstalled on Windows 10/11) and Visual Studio C++ Build Tools
- **`ffmpeg`** installed on your system `PATH`

#### Steps

```bash
git clone https://github.com/merteren97/AtrisTube.git
cd AtrisTube
npm ci

# Run in development mode
npm run tauri:dev

# Build production installer
npm run tauri:build
```

Verification commands:

```bash
npm run typecheck
npm run build
cd src-tauri && cargo test --lib && cargo check --bins
```

## Architecture

| Layer | Stack | Responsibility |
| --- | --- | --- |
| **Frontend** | React 19, Vite 7, Tailwind CSS v4, TypeScript, Radix UI | Search, playlist explorer, queue & library UI, custom titlebar, Obsidian Crimson themes |
| **Desktop Shell** | Tauri 2 (`@tauri-apps/api`, `tauri-plugin-dialog`, `tauri-plugin-updater`) | Frameless windowing, IPC commands, native folder picker, signed auto-updates |
| **Backend** | Rust 2021, `tokio`, `reqwest`, `serde` | Atomic queue scheduler, throttled progress streaming, `yt-dlp` & `ffmpeg` orchestration, local JSON persistence |

```text
AtrisTube/
├── public/                 # Adaptive light/dark AtrisTube SVG logos & icon
├── src/                    # React 19 frontend (screens, components, lib, styles)
├── src-tauri/              # Tauri 2 Rust backend, config, capabilities, app icons
└── .github/
    ├── ISSUE_TEMPLATE/     # Bug report and feature request forms
    ├── scripts/            # Release helper scripts (updater public key injection)
    └── workflows/          # CI and signed GitHub Release pipelines
```

## Release & Auto-Updater Signing

Signed releases are built automatically by [`.github/workflows/release.yml`](.github/workflows/release.yml) whenever a version tag (`v*`) is pushed.

1. **Generate a Tauri signing key pair** (locally, never commit the private key):

   ```bash
   npx tauri signer generate -w ~/.tauri/atristube.key
   ```

2. **Configure repository secrets** under **Settings → Secrets and variables → Actions**:

   | Secret | Required | Description |
   | --- | --- | --- |
   | `TAURI_SIGNING_PRIVATE_KEY` | Yes | Contents of the generated private key file |
   | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | If encrypted | Password for the private key (leave empty if unencrypted) |
   | `TAURI_SIGNING_PUBLIC_KEY` | Yes | Generated public key string (injected into `src-tauri/tauri.conf.json` during CI) |

3. **Publish a release**:

   Update the version in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`, then tag and push:

   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

   GitHub Actions builds the Windows NSIS/MSI installers, generates cryptographic `.sig` files and `latest.json`, and publishes them to GitHub Releases so installed clients auto-update seamlessly.

## Contributing

Contributions are welcome! Please review [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a pull request.

- Report bugs via [GitHub Issues](https://github.com/merteren97/AtrisTube/issues/new?template=bug_report.yml).
- Suggest features via [Feature Request](https://github.com/merteren97/AtrisTube/issues/new?template=feature_request.yml).
- Report security vulnerabilities privately via [SECURITY.md](SECURITY.md).

## Disclaimer

AtrisTube is intended for **personal, educational, and authorized use only**. Users are responsible for complying with YouTube's Terms of Service and applicable copyright laws in their jurisdiction. This project is not affiliated with, endorsed by, or sponsored by YouTube or Google.

## License

Released under the [GNU General Public License v3.0](LICENSE) © 2026 Mert Eren ([`@merteren97`](https://github.com/merteren97)) · [atrishub.com](https://atrishub.com)
