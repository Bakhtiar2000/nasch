# NASCH

Premium confectionery e-commerce (Bangladesh first; bn default, en secondary).
Read [`CLAUDE.md`](CLAUDE.md) and [`docs/`](docs/README.md) first.

```bash
docker compose up -d                       # Postgres :5433, Redis :6380, MinIO :9100, Mailpit :8026
cd nasch-backend  && cp .env.example .env && npm i && npm run migrate:deploy && npm run db:seed && npm run storage:init && npm run start:dev   # API :5000
cd nasch-frontend && npm i && npm run dev  # web :3000 (browser → /backend/* → API)
```

Verify: see "Verify before claiming done" in `CLAUDE.md`.
