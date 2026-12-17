# jobboard-api

A small job-board REST API built with **Node.js, Express and TypeScript**, using **MySQL** for storage and **Redis** for caching, rate limiting and token revocation.

## What it does

- **Auth**: register/login with bcrypt-hashed passwords and JWT access tokens. `POST /auth/logout` revokes the token by storing its `jti` in Redis until it expires.
- **Role-based access control**: employers post jobs and read applications for their own jobs; candidates apply, once per job (enforced by a UNIQUE key in MySQL).
- **Job listing** (`GET /jobs`): pagination, location and salary filters, MySQL `FULLTEXT` search (`?q=`), and a **Redis cache-aside layer** (`X-Cache: HIT | MISS`). Any job write bumps a version key, which invalidates every cached page at once.
- **Rate limiting**: a Redis `INCR` + `EXPIRE` fixed-window limiter per client IP, returning `429` with `Retry-After`.
- **Validation** with zod, MySQL schema with foreign keys and indexes (`db/schema.sql`).

## Run it

```bash
docker compose up --build        # mysql + redis + api on :3000
```

or locally against your own MySQL and Redis:

```bash
cp .env.example .env             # set MYSQL_URL and REDIS_URL
npm install
npm run dev
```

## Test

The tests (Jest + supertest) run against real MySQL and Redis, not mocks. They cover auth, token revocation, role checks, the apply-once rule, cache hit/miss/invalidation, full-text search and the 429 limit.

```bash
MYSQL_URL=mysql://root@127.0.0.1:3306/jobboard_test REDIS_URL=redis://127.0.0.1:6379/15 npm test
```

GitHub Actions (`.github/workflows/ci.yml`) starts MySQL 8.4 and Redis 7 as service containers, builds with `tsc` and runs the same tests on every push and pull request.

## Layout

```
src/app.ts               express app wiring
src/routes/auth.ts       register, login, logout (token revocation)
src/routes/jobs.ts       list (Redis cache-aside + FULLTEXT), create, delete, apply, applications
src/middleware/auth.ts   JWT verification, revoked-token check, requireRole
src/middleware/rateLimit.ts  Redis fixed-window limiter
db/schema.sql            users, jobs, applications
tests/                   Jest + supertest integration tests
```
