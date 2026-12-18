## Context

- The backend uses lower bounds in `backend/requirements.txt` without a checked-in resolution. `passlib[bcrypt]` uses an explicit `bcrypt<5` bound; password handling truncates to 72 UTF-8 bytes before hashing and verification. SQLAlchemy’s asyncio extra and explicit `greenlet` dependency address a prior clean-install failure.
- Both React apps use npm in CI. The web app also tracks `pnpm-lock.yaml`, while `backend/Dockerfile` runs `npm install` after copying only the manifest. The Docker web build uses Node 22, while CI and desktop releases use floating Node LTS; desktop JavaScript/Tauri tooling and Rust plugins must be validated together.
- The backend image ships on Linux amd64 and arm64; desktop bundles ship on Windows, Linux, and macOS (Intel and Apple Silicon). The regular test workflow covers Linux; the native release builds and smoke checks are a separate validation surface.
- ADR 006 says chunked uploads are out of scope, but current routes, tests, and `file-storage` requirements already cover them. Treat that statement as documentation drift, not grounds for deleting the chunked path.

## Goals / Non-Goals

**Goals:** Resolve the same dependency inputs in CI and release builds; make each upgrade group independently testable and reversible; produce a prioritized review with an explicit disposition for each material finding.

**Non-Goals:** Converging the two React apps into one workspace, replacing the stack, redesigning sync or storage, changing authentication formats, or broadening native permissions to make an upgrade work.

## Decisions

1. **Upgrade by compatible groups, not a bulk version bump.** Record each outdated direct dependency and material transitive constraint, its observed version or range, selected version, and outcome (upgraded, removed, or deferred). Confirm current stable versions and platform requirements from upstream at implementation time. Start with low-risk compatible releases, then test coupled groups (React/types/MUI, Vite/plugin/TypeScript/Node, Tauri CLI/API/core/plugins, Python web/data/auth stack). A deferral must name the blocker, interim version, and what would unblock it. Do not blanket-override conflicting transitive constraints to make the inventory green.
2. **Use the existing lockfile conventions where they work.** Use `npm ci` and `package-lock.json` for Docker, CI, and documented web build paths; remove the secondary web lockfile after confirming no supported flow uses it. Keep the desktop npm and Cargo locks authoritative and validate with locked installs/tests. Keep Python’s direct requirements readable and check in a generated, version-pinned resolution consumed by CI and Docker, with a documented regeneration command. Prefer a single cross-platform resolution if it works on both image architectures, otherwise use explicit target-specific resolutions. This avoids a package-manager migration and avoids calling lower-bound-only installs reproducible.
3. **Review against concrete alternatives before removing code.** Check whether a maintained password verification path could remove the Passlib/bcrypt constraint without changing existing hashes or handling of long and multibyte passwords; if not, retain and explain the bound. Verify clean async DB startup before considering removal of any apparently redundant dependency. Compare the web and desktop UI setup and build scripts for duplication; check upstream Tauri or Rust APIs against existing opener, notification, keyring, and tray integrations without merging independent apps. Review transfer retries, temporary files, diagnostics, and stale docs with their current tests. For each proposal, record the current problem, upstream option, benefit, compatibility risk, and disposition. Adopt only bounded, verified simplifications in separate changesets from dependency updates; record larger or user-visible ideas as ranked follow-ups.
4. **Validate mixed-version use and existing state.** Use disposable copies of SQLite data and sync trees plus test credentials. Prove a previous released client still syncs against the refreshed backend; smoke-test the refreshed client against the previous backend for staggered desktop/server rollout. Compare fresh and in-place starts, login and token refresh, direct and chunked transfers, delete/hash behavior, and diagnostic workflows. Run the existing native release build matrix without publishing and exercise OS integrations on the platforms they affect.

## Risks / Trade-offs

- New major versions may raise minimum runtime, OS, or toolchain versions → align development, CI, and container toolchains where compatible; defer upgrades that would drop support.
- Locking Python may reveal architecture-specific wheels or dependency conflicts → validate clean startup and SQLite async access in both published image targets; document markers or per-target resolutions rather than assuming an amd64 result applies to the Pi.
- Passing builds do not prove keyring, tray, OAuth, or existing data compatibility → use native smoke checks and upgrade fixtures, and distinguish pre-existing failures from regressions in the verification report.

## Migration Plan

Land independently verifiable upgrade batches and keep the prior backend image and installers available. Before rollout, rehearse upgrade and rollback on copied SQLite and storage data; confirm existing desktop configuration, credentials, and sync state are readable. Use the existing release process only after checks pass. Roll back by redeploying the previous image or installer without resetting user data; restore from backup only if data recovery is required.
