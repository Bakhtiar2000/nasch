# Load and reliability tests (M-47)

What one API process does under steady load, past its capacity, and while the
database or Redis is down. The script and data can be rerun; the figures below are
from one machine and are a baseline, not a promise for production.

## How to run it

```bash
cd nasch-backend
# 1. A local load database (the seed refuses any name that does not end in _load,
#    any non-local host, and NODE_ENV=production).
docker exec nasch-dev-postgres-1 psql -U nasch -c "CREATE DATABASE nasch_load"
export DATABASE_URL=postgresql://nasch:nasch@localhost:5433/nasch_load DIRECT_URL=$DATABASE_URL
npx prisma migrate deploy && npm run db:seed && npm run seed:dev
LOAD_PRODUCTS=300 npm run seed:load      # prints the checkout variant id

# 2. The API as production runs it, one process, sweeps off.
npx nest build
NODE_ENV=production BCRYPT_SALT_ROUNDS=12 TRUST_PROXY=1 RUN_SCHEDULERS=false NOTIFICATIONS_SWEEP=off \
  REDIS_URL=redis://localhost:6380 node dist/src/main.js

# 3. The load (another shell). --base must be localhost.
npm run load -- --variant <id> --rps 100 --checkout-rps 2 --duration 60
npm run load -- --variant <id> --rps 100 --checkout-rps 2 --duration 50 --interrupt db --at 15 --for 15
npm run load -- --variant <id> --rps 100 --checkout-rps 2 --duration 50 --interrupt redis --at 15 --for 15
```

`load/run.mjs` has no dependencies. It sends requests on a fixed schedule (open model: a
slow answer does not slow the next request down, as real shoppers would not), from
2,000 client addresses through `X-Forwarded-For` so the per-IP rate limit behaves as
it would for real visitors. The read mix is products list 30 %, product detail 25 %,
category tree 10 %, home content 10 %, search 10 %, suggest 5 %, category products 5 %,
collections 5 %; since the R-20 follow-up the list is 15 % and filter counts
(`/products/facets`, half whole-catalogue, half one category) take 5 %. A checkout is a guest flow: add to cart, quote, place a COD order with
an idempotency key. It prints JSON: p50/p95/p99 per endpoint, status codes, and the
seconds that had errors. Every load checkout uses one phone, address and basket, so since
D-61 each one after the first within 30 minutes is also put on hold as a possible duplicate
(one more small write per order). Results in the table below predate it.

## Targets

| | Target | Why |
|---|---|---|
| Steady load | 100 reads/s + 2 checkouts/s | Roughly a busy Eid evening for a single-brand shop, with headroom |
| Reads p95 | < 300 ms | Storefront pages stay quick after the server render |
| Order placement p95 | < 1.5 s | Matches the slow-request alert |
| Errors | < 0.5 % | |
| Outage | Fast, honest failure; recover by itself; process survives | |

## Results

Single API process (Node 22, production logging), local Docker Postgres 16 and Redis,
load generator on the same Windows machine. Catalogue: 313 active products.

| Run | Reads p95 | Checkout (place) p95 | Whole checkout flow p95 | Errors |
|---|---|---|---|---|
| 100 reads/s + 2 checkouts/s, 60 s | 19 ms | 38 ms | 78 ms | 0 |
| 200 reads/s + 4 checkouts/s, 40 s | 53 ms (all requests) | — | 223 ms | 0 |
| 300 reads/s, cap 100 (shedding) | 614 ms admitted | — | 2.7 s | excess answered 503 at once; 149/149 orders placed |
| 600 reads/s, cap 100 (shedding) | — | — | — | 503s answered in ~6 ms (p50); no timeouts |

**Capacity.** About 200–250 reads/s per process here. At 200 reads/s Postgres ran at
90–100 % CPU and Node used about 1.7 cores; the connection pool (10) was not the
limit; raising it to 30 changed nothing. Add API instances and a bigger database
before relying on more.

**Without load shedding** (before this milestone), 300 reads/s collapsed after about
15 seconds: requests queued, timed out, 46 % errors, and the backlog was still
draining 20 seconds after the load stopped. 600 reads/s gave 91 % errors.

**With load shedding** (`MAX_IN_FLIGHT`, default 100): once that many requests are in
flight, a new read is answered `503` with `Retry-After: 5` and *"The shop is very busy.
Please try again in a few seconds."* without touching the database. Writes get 25 %
more room than reads, so a shopper already at checkout is turned away last.
Visit statistics (`/events`, `/events/identify`, `/vitals`) get 25 % less (D-114):
they are turned away before any page read, and browsers never wait for them.
`/health` and `/metrics` are never shed. Recovery is immediate when the load drops.
Counted in `nasch_http_shed_total{kind}` (`analytics`, `read`, `write`); alert `NaschAtCapacity`.

## Interruptions

**Database stopped for 15 s under 100 reads/s + 2 checkouts/s.** Every request in the
window failed fast with `503` + `Retry-After: 5` (1,552 failed requests, p99 under 130
ms, none a 500), and one line was logged per failure (`Database unavailable at …`,
no stack). The first second after restart served normally. Liveness stayed 200;
readiness answered 503 during the window. No order was half written: placement is
one transaction.

Getting there needed the error mapper to recognise every way a lost connection shows
up: Prisma's P1001/P1017/P2024 codes, the pg driver's plain `Connection terminated
unexpectedly`, a raw query's `Server has closed the connection`, Postgres's
`57P01`/`57P03` (shutting down / starting up), and socket errors (`ECONNREFUSED`,
`ECONNRESET`, …). Before that, about 90 of the failures in such a window were 500s.

**Redis stopped for 15 s under the same load.** No failed request. Redis only holds
the shared rate-limit counters; while it is down each instance counts on its own and
logs one warning (`Redis is unreachable; rate limits are counted per instance…`).
p99 rose to 300–600 ms around the stop while the client noticed, then recovered.

## Caveats

- Same machine for load, API and databases; local Docker, not Neon. Neon adds network
  latency per query (the pooled endpoint is in another region from a Dhaka VPS) and
  has its own connection limit: measure again against a Neon branch before launch.
- Catalogue size: the first runs on the `nasch_e2e` database (2,128 leftover fixture
  products) collapsed at 200 reads/s, because the product list loaded every match and
  sorted it in Node. The default and "newest" orders now page in SQL: on the same
  database (2,045 active products) 200 reads/s ran at reads p95 29 ms with no errors,
  and 400 reads/s was shed (24 % fast 503s, admitted p95 0.6 s), the same ceiling as
  the 313-product run. Name and price orders then paged in SQL too (D-60): on the same
  database grown to 2,405 products, 200 reads/s with 10 % of reads sorted by name or
  price ran at p95 28 ms overall, sorted pages p95 27 ms (p99 75 ms), 0 errors.
  Filter counts (`/products/facets`) then joined the mix at 5 %, uncached, half of them
  over the whole catalogue (2,539 matches): reads p95 32 ms overall against 30 ms in the
  same run without them, facets p95 71 ms (p99 82 ms), 0 errors. Facets still read every
  matching id, so they grow with the catalogue; the storefront caches each one for minutes.
- No payment gateway in the checkout (COD only); gateway latency is not measured.
- Static assets and server-rendered pages are Next.js work and were not loaded here.
