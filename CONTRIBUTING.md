# Contributing

Thanks for your interest in ffmpeg-edit-server. The project is small, the
surface area is intentionally narrow, and most patches are welcome. A few
ground rules keep things tidy.

## Setup

```bash
git clone https://github.com/SiddharthFulia/ffmpeg-edit-server.git
cd ffmpeg-edit-server
npm install
cp .env.example .env
```

You need a local `ffmpeg` + `ffprobe` on your `PATH`. The integration tests
skip themselves automatically if the binary is missing, but you should have
it for any non-trivial change.

```bash
ffmpeg -version
npm test
npm run dev
```

## Branches & PRs

- Branch from `main`.
- Use a topic prefix: `feat/`, `fix/`, `docs/`, `refactor/`, `test/`, `chore/`.
- One logical change per PR. Bigger refactors get pushed back without prejudice.
- Run `npm run lint && npm test` before opening the PR.

## Code style

- TypeScript strict mode. Don't add `any` without a comment explaining why.
- No new runtime dependencies without discussion. The whole point of this
  repo is "Express + ffmpeg + nothing else."
- Filter graph builders return plain strings — keep them pure functions so
  unit tests can assert exact output.
- Use `floor(.../2)*2` everywhere you compute output dimensions. yuv420p is
  unforgiving.

## Tests

- New code paths need new tests, ideally before the implementation.
- Filter builders → unit tests asserting the exact argv / filter string.
- Routes → supertest integration tests against `buildApp()`.
- Anything touching real ffmpeg → wrap in `it.skipIf(!HAS_FFMPEG)`.

## Commit messages

Conventional Commits:

```
feat: support N:M aspect ratios
fix: avoid double slash when uploadDir ends with /
docs: clarify duck range
test: cover suffix Range parser edge case
```

## Security

Please report security issues privately to **siddharthfulia@gmail.com**
rather than as a public issue. We will acknowledge within 72 hours.
