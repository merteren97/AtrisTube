# Contributing to AtrisTube

Thanks for your interest in contributing to [AtrisTube](https://github.com/merteren97/AtrisTube).

## Getting Started

1. Fork the repository and create a branch from `main`.
2. Install prerequisites: Node.js 20+, Rust (stable), WebView2 (Windows), and `ffmpeg`.
3. Run `npm ci` and start the app with `npm run tauri:dev`.

## Making Changes

- Keep changes focused and minimal—avoid unrelated refactors or formatting churn.
- Follow existing conventions: React 19 + TypeScript + Tailwind v4 in `src/`, Rust + `tokio` in `src-tauri/`.
- Never commit secrets, signing keys (`*.key`, `*.sig`), or local build outputs.

## Checks Before Opening a PR

```bash
npm run typecheck
npm run build
cd src-tauri && cargo test --lib && cargo check --bins
```

If you change UI or interaction flows, describe how you tested them (OS, theme, and whether verified in Tauri or browser).

## Pull Requests & Issues

- Use the provided [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) and [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml) forms for issues.
- Fill out the checklist in the PR template and link any related issue.
- By contributing, you agree that your contributions will be licensed under the [GNU General Public License v3.0](LICENSE).
