#!/usr/bin/env node
// Load test for the NASCH API (M-47). No dependencies: Node 20+ fetch.
//
//   node load/run.mjs --variant <variantId> [--rps 100] [--checkout-rps 2]
//                     [--duration 60] [--base http://localhost:5000]
//                     [--interrupt db|redis --at 20 --for 15]
//
// Open model: requests are started on a fixed schedule whatever the latency,
// as real shoppers do, so a slow server shows up as latency and errors rather
// than as fewer requests. Reads are a weighted mix of storefront calls; each
// checkout is a whole guest flow (add to basket → quote → place COD order).
// Every request carries its own X-Forwarded-For from a pool of addresses, so
// the per-IP rate limit sees many shoppers (run the API with TRUST_PROXY=1).
//
// `--variant` must be an ACTIVE, STOCKED variant with untracked stock (or a
// lot of it): every checkout really places an order. Never point this at a
// shared or production database: the base URL must be localhost, and the
// interruption pauses the local Docker containers.

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1]?.startsWith('--') ? 'true' : all[i + 1]]);
    return acc;
  }, []),
);
const BASE = (args.base ?? 'http://localhost:5000').replace(/\/+$/, '');
const API = `${BASE}/api/v1`;
const RPS = Number(args.rps ?? 100);
const CHECKOUT_RPS = Number(args['checkout-rps'] ?? 2);
const DURATION_S = Number(args.duration ?? 60);
const VARIANT = args.variant;
const INTERRUPT = args.interrupt; // 'db' | 'redis' | undefined
const AT_S = Number(args.at ?? 20);
const FOR_S = Number(args.for ?? 15);
const TIMEOUT_MS = 10_000;
const CONTAINERS = { db: 'nasch-dev-postgres-1', redis: 'nasch-dev-redis-1' };

const host = new URL(BASE).hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
  console.error(`Refusing to load-test ${host}: localhost only.`);
  process.exit(2);
}
if (!VARIANT && CHECKOUT_RPS > 0) {
  console.error('--variant <id> is required for checkouts (an ACTIVE, STOCKED variant with untracked stock); --checkout-rps 0 for reads only.');
  process.exit(2);
}
if (INTERRUPT && !CONTAINERS[INTERRUPT]) {
  console.error('--interrupt must be db or redis');
  process.exit(2);
}

const IPS = Array.from({ length: 2000 }, (_, i) => `10.${(i >> 8) & 255}.${i & 255}.${1 + (i % 250)}`);
const ip = () => IPS[Math.floor(Math.random() * IPS.length)];
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];

async function call(method, path, { body, headers = {} } = {}) {
  const started = performance.now();
  try {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        'x-forwarded-for': ip(),
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    return { status: res.status, ms: performance.now() - started, text };
  } catch (e) {
    return { status: e?.name === 'TimeoutError' ? 'timeout' : 'network', ms: performance.now() - started, text: '' };
  }
}
const json = (r) => {
  try {
    return JSON.parse(r.text).data;
  } catch {
    return null;
  }
};

// ---- setup: real slugs and a delivery area, from the public API -----------
async function setup() {
  const list = json(await call('GET', '/products?pageSize=48'));
  if (!list?.length) throw new Error('No products: is the API up and seeded?');
  const slugs = list.map((p) => p.slug);
  const cats = json(await call('GET', '/categories/tree')) ?? [];
  const catSlugs = cats.map((c) => c.slug);
  const div = json(await call('GET', '/locations/divisions'))?.[0];
  const dist = div && json(await call('GET', `/locations/districts?parentId=${div.id}`))?.[0];
  const thana = dist && json(await call('GET', `/locations/thanas?parentId=${dist.id}`))?.[0];
  if (!thana) throw new Error('No delivery area found');
  return { slugs, catSlugs, thanaId: thana.id };
}

// ---- workloads -------------------------------------------------------------
const SORTS = ['name', 'price_asc', 'price_desc'];
const TERMS = ['chocolate', 'cake', 'truffle', 'cookie', 'gift', 'চকলেট'];
function readMix(ctx) {
  const r = Math.random();
  if (r < 0.15) return ['products.list', 'GET', `/products?pageSize=24&pageNumber=${1 + Math.floor(Math.random() * 3)}`];
  // Filter counts, uncached here (the storefront caches them for minutes): the
  // whole catalogue or one category, the worst and the usual case (R-20).
  if (r < 0.2) return ['products.facets', 'GET', `/products/facets${Math.random() < 0.5 || !ctx.catSlugs.length ? '' : `?category=${pick(ctx.catSlugs)}`}`];
  // Name and price orders (R-20, D-60): pages in SQL on stored keys.
  if (r < 0.3) return ['products.sorted', 'GET', `/products?pageSize=24&sort=${pick(SORTS)}&pageNumber=${1 + Math.floor(Math.random() * 3)}`];
  if (r < 0.55) return ['products.detail', 'GET', `/products/${pick(ctx.slugs)}`];
  if (r < 0.65) return ['categories.tree', 'GET', '/categories/tree'];
  if (r < 0.75) return ['content.home', 'GET', '/content/home'];
  if (r < 0.85) return ['search', 'GET', `/products?q=${encodeURIComponent(pick(TERMS))}&pageSize=24`];
  if (r < 0.9) return ['search.suggest', 'GET', `/search/suggest?q=${encodeURIComponent(pick(TERMS).slice(0, 3))}`];
  if (r < 0.95 && ctx.catSlugs.length) return ['category.products', 'GET', `/products?category=${pick(ctx.catSlugs)}&pageSize=24`];
  return ['collections', 'GET', '/collections'];
}

async function checkout(ctx, record) {
  const tok = randomBytes(32).toString('hex');
  const h = { 'x-cart-token': tok };
  const started = performance.now();
  const steps = [
    ['checkout.add', 'POST', '/cart/items', { variantId: VARIANT, quantity: 1 }, h],
    ['checkout.quote', 'POST', '/checkout/quote', { thanaId: ctx.thanaId }, h],
    ['checkout.place', 'POST', '/orders', null, { ...h, 'idempotency-key': randomBytes(12).toString('hex') }],
  ];
  const order = {
    customerName: 'Load Test',
    customerPhone: '01712345678',
    address: { recipientName: 'Load', phone: '01712345678', thanaId: ctx.thanaId, line1: 'House 1, Road 1', postalCode: '1212' },
    paymentMethod: 'COD',
  };
  for (const [name, method, path, body, headers] of steps) {
    const r = await call(method, path, { body: body ?? order, headers });
    record(name, r);
    // Made-to-order baskets need a delivery date: take one the quote offers.
    if (name === 'checkout.quote' && json(r)?.needsDeliveryDate)
      order.deliveryDate = pick(json(r).deliveryDates ?? []);
    if (typeof r.status !== 'number' || r.status >= 400) {
      // A flow that did not end in an order failed, whatever the code.
      record('checkout.flow', { status: `failed-${r.status}`, ms: performance.now() - started });
      return { failedAt: name, status: r.status, text: r.text.slice(0, 200) };
    }
  }
  record('checkout.flow', { status: 201, ms: performance.now() - started });
  return null;
}

// ---- measurement -------------------------------------------------------------
const stats = new Map();
const timeline = []; // per second: [sent, errors]
const t0 = performance.now();
function record(name, r) {
  const s = stats.get(name) ?? { ms: [], codes: {} };
  s.ms.push(r.ms);
  s.codes[r.status] = (s.codes[r.status] ?? 0) + 1;
  stats.set(name, s);
  const sec = Math.floor((performance.now() - t0) / 1000);
  timeline[sec] ??= [0, 0];
  timeline[sec][0]++;
  if (!(typeof r.status === 'number' && r.status < 500 && r.status !== 429)) timeline[sec][1]++;
}
const pct = (xs, p) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};
const isError = (code) => !(Number(code) >= 200 && Number(code) < 500) || Number(code) === 429;

function docker(cmd) {
  execFileSync('docker', [cmd, CONTAINERS[INTERRUPT]], { stdio: 'ignore' });
}

async function main() {
  const ctx = await setup();
  // One checkout before the clock starts: fail fast if the flow is broken.
  if (CHECKOUT_RPS > 0) {
    const broken = await checkout(ctx, () => {});
    if (broken) throw new Error(`Checkout does not work: ${JSON.stringify(broken)}`);
  }
  stats.clear();

  console.error(`Load: ${RPS} reads/s + ${CHECKOUT_RPS} checkouts/s for ${DURATION_S}s against ${BASE}` + (INTERRUPT ? `; ${INTERRUPT} stopped at ${AT_S}s for ${FOR_S}s` : ''));
  const inflight = new Set();
  const track = (p) => {
    inflight.add(p);
    p.finally(() => inflight.delete(p));
  };
  // Due counts come from elapsed time, not from tick counts: timers are
  // coarse (about 16 ms on Windows) and a slow tick must not lose arrivals.
  let readsSent = 0;
  let checkoutsSent = 0;
  let interrupted = false;
  let restored = false;
  const TICK = 10;
  const started = Date.now();
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      const elapsed = (Date.now() - started) / 1000;
      if (elapsed >= DURATION_S) {
        clearInterval(timer);
        resolve();
        return;
      }
      if (INTERRUPT && !interrupted && elapsed >= AT_S) {
        interrupted = true;
        docker('stop');
        console.error(`  ${elapsed.toFixed(1)}s: ${INTERRUPT} stopped`);
      }
      if (INTERRUPT && interrupted && !restored && elapsed >= AT_S + FOR_S) {
        restored = true;
        docker('start');
        console.error(`  ${elapsed.toFixed(1)}s: ${INTERRUPT} started`);
      }
      for (; readsSent < Math.floor(elapsed * RPS); readsSent++) {
        const [name, method, path] = readMix(ctx);
        track(call(method, path).then((r) => record(name, r)));
      }
      for (; checkoutsSent < Math.floor(elapsed * CHECKOUT_RPS); checkoutsSent++)
        track(checkout(ctx, record));
    }, TICK);
  });
  await Promise.allSettled([...inflight]);

  const rows = [...stats.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, s]) => {
      const total = s.ms.length;
      const errors = Object.entries(s.codes).filter(([c]) => isError(c)).reduce((a, [, n]) => a + n, 0);
      return {
        name,
        requests: total,
        p50: Math.round(pct(s.ms, 50)),
        p95: Math.round(pct(s.ms, 95)),
        p99: Math.round(pct(s.ms, 99)),
        max: Math.round(Math.max(...s.ms)),
        errorRate: Number(((errors / total) * 100).toFixed(2)),
        codes: s.codes,
      };
    });
  const reads = rows.filter((r) => !r.name.startsWith('checkout'));
  const all = [...stats.entries()].filter(([n]) => !n.startsWith('checkout.flow'));
  const allMs = all.flatMap(([, s]) => s.ms);
  const allErrors = all.flatMap(([, s]) => Object.entries(s.codes)).filter(([c]) => isError(c)).reduce((a, [, n]) => a + n, 0);
  const summary = {
    when: new Date().toISOString(),
    target: { readsPerSecond: RPS, checkoutsPerSecond: CHECKOUT_RPS, durationSeconds: DURATION_S, interrupt: INTERRUPT ?? null },
    achievedRequestsPerSecond: Number((allMs.length / DURATION_S).toFixed(1)),
    overall: {
      requests: allMs.length,
      p95: Math.round(pct(allMs, 95)),
      p99: Math.round(pct(allMs, 99)),
      errorRate: Number(((allErrors / allMs.length) * 100).toFixed(2)),
    },
    readsP95: Math.round(pct(reads.flatMap((r) => stats.get(r.name).ms), 95)),
    endpoints: rows,
    // Seconds with any 5xx, 429, timeout or refused connection.
    errorSeconds: timeline.map((t, i) => (t && t[1] ? `${i}s:${t[1]}/${t[0]}` : null)).filter(Boolean),
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
