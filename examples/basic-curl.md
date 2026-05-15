# Basic curl recipes

Assumes the server is running on `http://localhost:4010` (the default).

## 1. Upload one clip

```bash
curl -X POST http://localhost:4010/upload \
  -F "files=@/path/to/clip.mp4"
```

Response:

```json
{
  "ok": true,
  "uploads": [
    {
      "file": "lh3xqc-a9z2-clip.mp4",
      "originalName": "clip.mp4",
      "size": 18293021,
      "mimetype": "video/mp4"
    }
  ]
}
```

Take the `file` value from the response and use it as `segments[*].file` in `/process`.

## 2. Upload two clips + a music track

```bash
curl -X POST http://localhost:4010/upload \
  -F "files=@/path/to/a.mp4" \
  -F "files=@/path/to/b.mp4" \
  -F "files=@/path/to/music.mp3"
```

## 3. Render: trim, vertical crop, mix music

```bash
curl -X POST http://localhost:4010/process \
  -H "Content-Type: application/json" \
  -d '{
    "segments": [
      { "file": "lh3xqc-a9z2-a.mp4", "mode": "keep",   "start": 2, "end": 8 },
      { "file": "lh3xqc-b9z3-b.mp4", "mode": "remove", "start": 5, "end": 9 }
    ],
    "aspect": "9:16",
    "music":  { "file": "lh3xqc-m9z4-music.mp3", "volume": 0.5, "duck": 0.6 },
    "encoder": { "preset": "veryfast", "crf": 22, "fps": 30 },
    "title": "vertical reel v1"
  }'
```

## 4. Custom-rectangle crop (pixel exact)

```bash
curl -X POST http://localhost:4010/process \
  -H "Content-Type: application/json" \
  -d '{
    "segments": [
      { "file": "lh3xqc-a9z2-a.mp4", "mode": "keep", "start": 0, "end": 5 }
    ],
    "crop": { "w": 800, "h": 800, "x": 240, "y": 80 }
  }'
```

## 5. List the library + fetch a poster

```bash
curl http://localhost:4010/library
curl http://localhost:4010/library/info/out-lh3xqc-xyz.mp4
curl http://localhost:4010/library/poster/out-lh3xqc-xyz.mp4 -o poster.jpg
```

## 6. Range request (HTML5 `<video>` style seek)

```bash
curl -H "Range: bytes=0-1024" -i \
  http://localhost:4010/library/file/out-lh3xqc-xyz.mp4
```

Returns `206 Partial Content` with the first 1025 bytes.

## 7. Delete (with optional bearer for vault items)

```bash
curl -X DELETE \
  -H "Authorization: Bearer my-secret-token" \
  http://localhost:4010/library/out-lh3xqc-xyz.mp4

curl -X POST -H "Content-Type: application/json" \
  -d '{"files":["a.mp4","b.mp4"]}' \
  http://localhost:4010/library/bulk-delete
```
