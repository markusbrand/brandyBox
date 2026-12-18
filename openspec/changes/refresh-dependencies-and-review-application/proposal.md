## Why

Brandy Box has separate Python, Rust, and JavaScript dependency sets, and the same web app is resolved differently in CI and in the released Docker image. Refreshing the dependencies and reviewing the code against current upstream capabilities can reduce maintenance without risking users’ files, credentials, or existing installations.

## What Changes

- Inventory direct and resolved transitive dependencies across the FastAPI backend, web SPA, and Tauri desktop client (JavaScript and Rust). Upgrade every outdated dependency to the newest stable release compatible with the supported deployment and application contracts; remove redundant dependencies where justified and document any blocked upgrades.
- Review related Node, Python, Rust, container, and CI/release inputs for compatibility and reproducibility. Use the same authoritative web lockfile for CI and Docker, and establish a reproducible Python resolution across CI and the Pi image.
- Review all three application surfaces for stale workarounds, duplicate code, and newer upstream APIs that could simplify maintenance. Include only evidence-backed, behavior-preserving improvements; prioritize the remaining opportunities as follow-up proposals, including any new user-facing features.
- Verify fresh builds and upgrades of existing installations. No platform drops, forced sign-ins, data migrations, wire-format changes, or new features are planned in this change.

## Capabilities

### New Capabilities

None. This change refreshes dependencies and simplifies internals without introducing new product behavior.

### Modified Capabilities

None. Existing behavior remains the acceptance baseline (`skip_specs: true`). Record discrepancies between code, specs, and documentation without treating them as permission to change product behavior.

## Impact

- `backend/requirements.txt`, backend authentication/database/HTTP dependencies, Docker build, and Raspberry Pi deployment.
- `web/` and `client-tauri/` package manifests and lockfiles, plus the desktop Cargo manifest and lockfile.
- `.github/workflows/`, build and release documentation, and regression coverage for authentication, file transfer, diagnostics, and desktop OS integration.
