# Dependency inventory — 2026-12-18 UTC

Baseline: `0c64e44e9222b9a5493a716c81d60828ab0073b6`. The [TSV snapshot](dependency-inventory.tsv) lists 1,236 rows from the clean Python install and E2E runner, both npm lockfiles, the secondary web pnpm lockfile, the Cargo lockfile, and workflow action refs. It includes target-specific lock entries even when they are not installed on Linux. Duplicate names can represent different installed versions or separate surfaces.

## Sources and interpretation

- Python: versions from the unchanged `backend/requirements.txt` clean install and the E2E runner resolution (`httpx`, `keyring`, `keyrings.alt`). Latest version and Python requirement from [PyPI JSON](https://docs.pypi.org/api/json/).
- JavaScript: baseline package-lock entries and pnpm package records; latest dist-tags, peer ranges, and engines from the [npm registry](https://registry.npmjs.org/). Check both engine and peer requirements when selecting the actual upgrade group. Both baseline npm installs build on Node 26.15.1; the published web build remains on Node 22.
- Rust: baseline Cargo.lock, with direct requirements from `Cargo.toml` including build and OS-specific dependencies. The highest non-yanked stable version and declared Rust minimum come from the [crates.io sparse index](https://index.crates.io/); this does not imply the resolver can select it alongside current Tauri packages. The Linux baseline used Rust 1.100.1. The `dtolnay/rust-toolchain@stable` workflow ref selects that stable channel independently of the action's GitHub Release tag.
- Workflow action versions: workflow `uses:` refs and GitHub Releases API latest tags, linked per action in the TSV. The OSV dependency queries did not include GitHub Action refs.
- Advisory screening: [OSV querybatch](https://google.github.io/osv.dev/api/#tag/api/paths/~1v1~1querybatch/post) completed for every exact PyPI, npm, and crate version in the TSV. `none reported` only means no match in that lookup. Positive matches are inventory findings, not assertions that those versions are reachable in every binary. Separately, `npm audit` reported 11 findings for web and 12 for desktop; npm and OSV use different matching/aggregation rules.

## Build and runtime inputs

| Input | Baseline | Compatibility / upstream |
| --- | --- | --- |
| Docker web stage | `node:22-bookworm`, Node `22.24.0`, manifest digest `sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31` | [Node releases](https://nodejs.org/en/about/previous-releases); CI resolves `lts/*` to Node 26.15.1 at this snapshot. Compare the selected Vite/TypeScript group's engines with both builds before aligning. |
| Docker and CI backend | `python:3.11-slim`, Python `3.11.18`, manifest digest `sha256:7032841967d07aa3353905945dc186901c89b6b319c61425f4439f677a4a8a34`; CI selects Python `3.11` | [Python release support](https://devguide.python.org/versions/); 3.11 is still in security support; 3.15 is the newer feature line. The selected minimum must work with FastAPI/Pydantic, SQLite async, available wheels, and both published image targets. |
| Desktop host tools | CI Node `lts/*`, Rust `stable`, Tauri CLI from the desktop npm lock | Align Tauri JS, CLI, core and plugin versions before changing the Rust or native minimum. Linux runner inputs are declared in `test.yml` and `build-client-release.yml`; the GitHub-hosted desktop matrix also covers Windows and both macOS targets. |
| Container and runner advisory status | Not scanned by the PyPI/npm/crate queries | Treat image/OS scanning and GitHub Action advisory review as separate inputs to the release review; do not infer a clean image from package-only results. |

## Compatibility priorities for upgrade selection

- `bcrypt` is the standout direct Python version blocked by the current `<5` bound: validate existing hashes and 72-byte handling before relaxing it. The OSV matches for `python-jose` and its `ecdsa` dependency have no newer stable releases in this snapshot; treat disposition as an explicit review item, not an automatic drop-in upgrade.
- Vite, `@vitejs/plugin-react`, TypeScript, React, React DOM, React type packages, and MUI cross version/peer boundaries. Evaluate as coupled groups rather than applying a blanket transitive override.
- Web npm and pnpm resolve different graphs. The snapshot captures each; only npm is used by the current CI web build. The Docker web stage resolves from the npm manifest without using that lock.
