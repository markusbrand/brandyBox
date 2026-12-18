# ADR 006: Sync semantics, conflicts, and trust boundaries

## Status

Accepted — reflects **as-built** behaviour of Brandy Box (Tauri + FastAPI) as of 2026.

## Context

Brandy Box synchronizes a **local folder** with **per-user storage** on a self-hosted server. Comparable products use metadata servers, chunking, and explicit conflict branches; this stack synchronizes whole files, using **chunked uploads** for large files and **content hashes** to skip unchanged downloads.

## Decision

1. **Server as source of truth after folder bind**  
   When the user confirms the sync folder, local contents can be reset; the next sync **downloads** the server tree, then **uploads** local-only files and propagates **deletes** both ways per the client sync engine.

2. **Conflict policy: last sync wins (no merge UI)**  
   Multiple devices may use the same account. If two devices change the **same file** while offline (or before sync), the version that **uploads last** replaces the server copy; other devices then **download** that version on the next cycle. There is **no** conflicted-copy filename (e.g. no `file (conflicted copy).txt`). Operators should treat this like a **single-writer** or **coordination** model for hot files.

3. **Trust boundaries**  
   - **Desktop shell (Tauri):** Rust commands and OS integrations (folder, tray, keyring) are **not** exposed to arbitrary web content; only the **bundled** frontend calls `invoke`. Capabilities follow Tauri v2 **deny-by-default** with explicit allowlists (`src-tauri/capabilities/`).  
   - **API:** JWT identifies the user; all file paths are resolved **under** `storage_base_path/<email>/` with **traversal rejected** (`resolve_user_path`).  
   - **Optional direct upload cap:** `BRANDYBOX_MAX_SINGLE_UPLOAD_BYTES` may be set to fail fast for direct upload requests below reverse-proxy limits (e.g. Cloudflare body size).

4. **Chunked uploads, not persistent resume**

   Web and desktop clients can initialize a large upload, send it in separate requests, and finalize it on the server. Finalization checks that all numbered chunks are present before assembling the file. Each request remains subject to proxy limits and timeouts. Resuming an interrupted transfer across client restarts is not part of the current contract.

## Consequences

- Documentation and UX must **not** promise automatic merge or conflict branches.
- **Vader** / QA: regression tests should cover **path traversal**, **cross-user isolation**, and **413** when the upload cap is configured.
- Direct and chunked upload paths must preserve the same authorization and storage quota boundaries.

## References

- OWASP File Upload Cheat Sheet (validation, size limits).
- Tauri v2 security: permissions and capabilities (`https://v2.tauri.app/security/`).
