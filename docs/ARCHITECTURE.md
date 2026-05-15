# Architecture

```
                ┌───────────────────────────┐
                │       HTTP client         │
                │ (browser, curl, CI, etc.) │
                └────────────┬──────────────┘
                             │
                             ▼
        ┌──────────────────────────────────────────┐
        │                Express 5                 │
        │  helmet · cors · json · attachAuthFlag   │
        └──────────────────────────────────────────┘
            │             │                  │
            ▼             ▼                  ▼
       /upload         /process          /library/*
      (multer)        (render)         (CRUD + stream)
            │             │                  │
            │             ▼                  ▼
            │   ┌─────────────────────┐  ┌────────────────────┐
            │   │  validateSpec       │  │  store.ts          │
            │   │  expandSegments     │  │  - listLibrary     │
            │   │  buildConcatGraph   │  │  - getItem         │
            │   │  cropExprFor*       │  │  - deleteItem      │
            │   │  fpsFilter          │  │  - bulkDelete      │
            │   │  buildAmix          │  │                    │
            │   │  resolveEncoder     │  │  rangeStream.ts    │
            │   │  x264Args           │  │  - parseRange      │
            │   └─────────────────────┘  │  - streamFileWith  │
            │             │              │    Range           │
            │             ▼              │                    │
            │   ┌─────────────────────┐  │  poster.ts         │
            │   │   runFfmpeg()       │  │  - extractPoster   │
            │   │  child_process.spawn│  └────────────────────┘
            │   └─────────────────────┘             │
            │             │                         ▼
            │             ▼                  ┌──────────────┐
            ▼   ┌─────────────────────┐      │  sidecar.ts  │
      ┌──────────┐ │   data/outputs/   │     │ (json beside │
      │ data/    │ │   *.mp4 + *.json  │◀────│   each mp4)  │
      │ uploads/ │ └─────────────────────┘   └──────────────┘
      └──────────┘
        (TTL sweep:
         sweepUploads
         every 1h)
```

## ffmpeg render pipeline (single `-filter_complex` graph)

```
   ┌─────────────────────────────────────────────────────────────────────┐
   │  expandSegments(segments, clipDurations)                            │
   │     → flat list of Windows: [{file, ss, t}, ...]                    │
   └─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
   For each window i:
     -ss <ss_i> -t <t_i> -i <uploads/file_i>

   filter_complex:
     [0:v]setpts=PTS-STARTPTS[v0]
     [0:a]aresample=async=1,asetpts=PTS-STARTPTS[a0]
     [1:v]setpts=PTS-STARTPTS[v1]
     [1:a]aresample=async=1,asetpts=PTS-STARTPTS[a1]
     ...
     [v0][a0][v1][a1]...concat=n=N:v=1:a=1[vc][ac]
     [vc]<crop?>,<fps?>,format=yuv420p[vout]
     [ac]aformat=channel_layouts=stereo[aout]

   If music spec present:
     -stream_loop -1 -i music.mp3
     [aout]asplit=2[src_main][src_sc]
     [N:a]volume=<vol>[music]
     [music][src_sc]sidechaincompress=...[music_ducked]
     [src_main][music_ducked]amix=inputs=2:duration=first[aout_mixed]

   -map [vout] -map [aout (or aout_mixed)]
   -c:v libx264 -preset <p> -crf <q> -pix_fmt yuv420p
   -c:a aac -b:a 160k -ar 48000
   -movflags +faststart
   data/outputs/out-XXXX.mp4
```

## Why no fluent-ffmpeg?

Direct `child_process.spawn` + a hand-built argv array gives:
1. Full control of the `-filter_complex` string (fluent-ffmpeg fights you here)
2. Predictable shell-injection-proofness (no shell at all)
3. Zero hidden dependencies — anyone reading the code sees exactly what argv hits ffmpeg
4. Easy unit testing — every filter-builder returns plain strings that tests can compare

## Sidecar metadata

Every rendered mp4 has a sibling `.json` file with:
- The exact `EditSpec` that produced it (reproducibility)
- The full ffmpeg argv used (audit)
- File size, render wall-clock ms, title, tag

The `/library` endpoints join the sidecar back onto each mp4 at read-time —
no separate database is required.

## Vault tag

Items rendered with `"tag": "vault"` in their spec cannot be deleted by an
unauthenticated request when `AUTH_TOKEN` is configured. Use this for "do not
mass-clean" client deliverables.
