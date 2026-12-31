# Security Policy

## Supported Versions

Security fixes are applied to the latest published release on the `main` branch of [merteren97/AtrisTube](https://github.com/merteren97/AtrisTube).

| Version | Supported |
| --- | --- |
| Latest release (`1.x`) | Yes |
| Older releases | No |

## Reporting a Vulnerability

Please **do not** open a public issue for security vulnerabilities.

Instead, report privately via [GitHub Security Advisories](https://github.com/merteren97/AtrisTube/security/advisories/new). Include:

- Affected version and operating system
- Steps to reproduce or a minimal proof of concept
- Expected impact (e.g., command injection, path traversal, updater bypass, secret exposure)

We aim to acknowledge reports promptly and coordinate a fix before public disclosure.

## Scope Notes

- AtrisTube runs `yt-dlp` and `ffmpeg` locally as child processes; issues involving unsafe argument handling, shell injection, or unintended filesystem writes are in scope.
- Issues with third-party binaries themselves should also be reported upstream to their respective maintainers.
