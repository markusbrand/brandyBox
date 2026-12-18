## 1. Baseline and inventory

- [x] 1.1 Record the baseline commit, current CI and release targets, and baseline results for backend pytest, both frontend builds, locked Cargo tests, and CI sync E2E; capture pre-existing failures separately from upgrade regressions.
- [x] 1.2 Capture the direct and resolved transitive dependency inventory for Python, both npm apps, and Cargo, plus CI actions and build/runtime images. Record the date, upstream stable versions, advisory status, and compatibility constraints; verify every manifest, lockfile, and workflow-install input is represented.

## 2. Backend and image inputs

- [x] 2.1 Generate the pinned Python resolution, wire it into CI and Docker, and document regeneration. Verify regeneration is repeatable and clean installs agree on shared pins; run `pip check` and an async SQLite startup check on amd64 and arm64 images.
- [x] 2.2 Refresh the Python web/data/auth dependency groups. Run backend pytest, including stored bcrypt hash verification (long and multibyte inputs), token refresh, SQLite startup, direct/chunked upload, and telemetry tests; add coverage for any touched compatibility behavior that is not already exercised. Record and justify any retained caps or redundant-looking dependencies.

## 3. Frontends, desktop core, and release inputs

- [x] 3.1 Standardize web CI and Docker on `npm ci`; remove `web/pnpm-lock.yaml` only after confirming no supported flow uses it. Align or explicitly document supported Node versions, update installation guidance, and verify both CI and the Docker web stage build from the same lockfile.
- [x] 3.2 Upgrade React, React DOM, types, MUI, Vite/plugin, and TypeScript in both npm apps as compatible groups, plus web-specific packages. Verify with clean installs, both `npm run build` invocations, and smoke checks of browser login, file browsing, and desktop login/settings rendering.
- [x] 3.3 Refresh Tauri CLI/API/core/plugins together, then other Rust crates in compatible groups. Verify `cargo test --locked`, the Linux desktop build, and the unchanged IPC/capability allowlist; document any OS or toolchain prerequisites.
- [ ] 3.4 Review and update remaining supported container bases, toolchains, and CI/release actions. Verify the affected non-publishing jobs still build and hand off artifacts correctly; document any retained version and why.

## 4. Application review and targeted simplifications

- [x] 4.1 Deliver a ranked review covering backend auth and async DB, web API/UI and build setup, desktop tray/keyring and transfer logic, and diagnostics/tooling. Each finding must link to code and any relevant upstream feature, and state the benefit, risk, and disposition. Include useful new capabilities as follow-ups, not implicit scope.
- [x] 4.2 Implement only the review findings that demonstrably reduce duplication or remove stale workarounds without changing behavior. For each accepted change, run the nearest regression tests or add focused coverage; if none qualify, record that decision. Reconcile confirmed docs drift (including ADR 006’s chunking statement) against current requirements and tests; log unresolved spec/code mismatches as follow-ups.

## 5. Integrated release verification

- [ ] 5.1 Build the backend image for Linux amd64 and arm64 and run the Windows/Linux/macOS Intel and Apple Silicon desktop packaging matrix without publishing. On the affected native platforms, smoke-test keyring, tray hide/quit, autostart, notifications, and folder handling where supported; record platform-specific results.
- [ ] 5.2 Run end-to-end checks on disposable data: browser password/OAuth login and refresh, desktop sync with direct/chunked transfers and deletes, and diagnostics. Test previous desktop with refreshed backend and refreshed desktop with previous backend; rehearse upgrade and rollback on copied SQLite/storage and verify existing client settings, stored credentials, and sync state survive.
- [x] 5.3 Publish the dependency dispositions, review findings, test evidence, and rollback notes to the change record or linked PR. Reconcile the final inventory so every outdated item is upgraded, removed, or explicitly deferred with evidence; flag any unrun release checks as unverified, not passed.
