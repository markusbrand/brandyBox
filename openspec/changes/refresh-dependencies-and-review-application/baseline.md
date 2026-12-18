# Pre-upgrade baseline

- Source: unchanged `0c64e44e9222b9a5493a716c81d60828ab0073b6`; runs on 2026-12-18 UTC.
- CI: Ubuntu backend pytest (Python 3.11), web build, Linux Tauri build/tests, and container-backed autonomous sync under Xvfb. Release targets: backend Docker `linux/amd64` and `linux/arm64`; desktop Windows, Linux (Ubuntu 22.04 runner), and macOS (`aarch64-apple-darwin`, `x86_64-apple-darwin`).

| Check | Result |
| --- | --- |
| Clean `pip install -r backend/requirements.txt`, then `cd backend && python -m pytest -v --tb=short` (Python 3.11.15) | 107 passed, 1 failed. `tests/test_telemetry.py::test_telemetry_api_routes` could not find `sync-api-test-01` in the summary response. The fixture uses September 2026 timestamps, older than the default 30-day retention window on the run date. This is a pre-upgrade failure; no dependency or production retention change was made. |
| `npm ci && npm run build` in `web/` (Node 26.15.1, npm 11.21.3) | Passed. npm reported 11 advisory findings; Vite warned about chunk size. |
| `npm ci && npm run build` in `client-tauri/` (same Node/npm) | Passed. npm reported 12 advisory findings. This was the JS build, not a native package build. |
| `cargo test --locked` in `client-tauri/src-tauri/` (Ubuntu 24.04, Rust 1.100.1) | 21 passed; 3 live-Cloudflare tests ignored by their existing annotations. |
| Linux CI-style autonomous sync E2E | Passed on the first attempt. Built the unchanged backend Docker image and native Linux release client (`npm run tauri:build -- --no-bundle`); ran `xvfb-run -a python -m tests.e2e.run_autonomous_sync` using isolated Docker networking, a temporary backend database/storage, and test-only credentials. Verified server sees the synced file and folder and then their deletion. |

The backend telemetry failure is the only observed baseline failure in these runs. See the [dependency inventory](dependency-inventory.md) for registry and advisory observations.
