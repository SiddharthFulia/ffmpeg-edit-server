# Changelog

All notable changes to ffmpeg-edit-server are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial repository scaffold.

## [0.1.0] - 2026-06-01

### Added
- Express 5 HTTP server (`src/server.ts`) with `helmet` + `cors` baseline.
- Multipart upload route (`POST /upload`) backed by multer disk storage,
  500 MB per-file cap, automatic TTL sweep of old uploads.
- Render route (`POST /process`) that accepts an `EditSpec` JSON and produces
  an mp4 via a single ffmpeg `child_process.spawn`.
- Multi-clip concat with per-window trim that supports both **keep** and
  **remove** modes (`src/utils/expandSegments.ts`).
- Preset aspect-ratio crops (`16:9`, `9:16`, `1:1`, `4:5`, `4:3`, `21:9`)
  plus custom pixel-rectangle crops, all forced to even dimensions for
  yuv420p safety.
- Music mixing with sidechain ducking against the source audio
  (`src/services/ffmpeg/amix.ts`).
- libx264 + AAC encoding via `x264Args()` with `+faststart` for Range-friendly
  outputs.
- Library CRUD (`GET /library`, `GET /library/info/:file`, `DELETE /library/:file`,
  `POST /library/bulk-delete`, `GET /library/stats`).
- Lazy poster JPEG extraction (`GET /library/poster/:file`).
- HTTP Range support (`GET /library/file/:file`) with full / partial / suffix
  ranges.
- Sidecar JSON metadata next to every rendered mp4 (full EditSpec + the exact
  ffmpeg argv used).
- Optional `AUTH_TOKEN` bearer gate. `tag: "vault"` items require auth to delete
  when a token is configured.
- Local CLI driver (`src/cli.ts`, `ffes plan|render`).
- Vitest unit tests for `expandSegments`, `cropFilter`, `concat`, `parseRange`,
  `validateSpec`, plus a supertest integration suite that synthesises a real
  tiny mp4 with ffmpeg lavfi and exercises the full render path.
- GitHub Actions CI matrix on Node 18 + 20 with ffmpeg installed from apt.
- Architecture, EditSpec, and Deploy docs.
