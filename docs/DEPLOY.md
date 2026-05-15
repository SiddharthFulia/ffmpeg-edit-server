# Deploy

## Local dev

```bash
npm install
cp .env.example .env
npm run dev
```

The dev script uses `ts-node` and serves on `PORT` (default 4010). On boot,
the server creates `data/uploads`, `data/outputs`, and `data/posters` if
they don't exist, and runs an initial TTL sweep on old uploads.

## Production build

```bash
npm install
npm run build
npm start   # node dist/server.js
```

## PM2

```bash
npm install -g pm2
npm run build
pm2 start dist/server.js --name ffmpeg-edit-server \
  --env production \
  --update-env

pm2 save
pm2 startup
```

A minimal `ecosystem.config.cjs`:

```js
module.exports = {
  apps: [
    {
      name: 'ffmpeg-edit-server',
      script: 'dist/server.js',
      cwd: '/srv/ffmpeg-edit-server',
      env: {
        NODE_ENV: 'production',
        PORT: 4010,
        UPLOAD_DIR: '/srv/data/uploads',
        OUTPUT_DIR: '/srv/data/outputs',
        POSTER_DIR: '/srv/data/posters',
        AUTH_TOKEN: 'change-me',
      },
      max_memory_restart: '1G',
      autorestart: true,
    },
  ],
};
```

## Docker

`Dockerfile` (single-stage, Node 20 + ffmpeg via apt):

```dockerfile
FROM node:20-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev

COPY dist ./dist

ENV PORT=4010 \
    UPLOAD_DIR=/app/data/uploads \
    OUTPUT_DIR=/app/data/outputs \
    POSTER_DIR=/app/data/posters

EXPOSE 4010
VOLUME ["/app/data"]
CMD ["node", "dist/server.js"]
```

Build + run:

```bash
npm run build
docker build -t ffmpeg-edit-server .
docker run -d --name ffes -p 4010:4010 -v ffes-data:/app/data ffmpeg-edit-server
```

## Reverse proxy (nginx)

Add this server block to expose Range streaming cleanly:

```nginx
server {
  listen 443 ssl http2;
  server_name editor.example.com;

  client_max_body_size 600m;     # match MAX_UPLOAD_BYTES
  proxy_request_buffering off;   # stream uploads through

  location / {
    proxy_pass         http://127.0.0.1:4010;
    proxy_http_version 1.1;
    proxy_set_header   Host $host;
    proxy_set_header   X-Forwarded-Proto $scheme;
    proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;

    # Range support: pass through unmodified
    proxy_set_header   Range $http_range;
    proxy_set_header   If-Range $http_if_range;
    proxy_buffering    off;
  }
}
```

## Tuning

- `X264_PRESET=ultrafast` for previews, `slow`/`slower` for finals.
- `DEFAULT_FPS=0` if you want to keep variable source frame rates verbatim.
- `MAX_UPLOAD_BYTES` is per-file; nginx's `client_max_body_size` must match.
- `UPLOAD_TTL_SECONDS` controls auto-cleanup. Rendered outputs are never
  swept — manage them via `DELETE /library/:file` or `POST /library/bulk-delete`.
