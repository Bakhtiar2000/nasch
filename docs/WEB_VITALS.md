# Web vitals (M-99)

Lab Core Web Vitals for the storefront pages a shopper lands on, measured with
Playwright in the browser suite's setup. Run it with:

```bash
cd nasch-backend  && npx nest build
cd nasch-frontend && MEDIA_ORIGIN=http://localhost:9100/nasch-public npx next build
cd nasch-frontend && npm run test:vitals        # VITALS_RUNS=5 for steadier medians
```

Needs local Docker (Postgres :5433, MinIO :9100, Mailpit). Like `npm run test:ui`
it recreates `nasch_ui`; it then gives every product a photo through the real
upload and editor path (`vitals/photos.setup.ts`). Results go to
`test-results/vitals.md` and `vitals.json`. A page that misses a "good" threshold
fails the run; every page is still measured.

## How it measures

- **Device**: a mid-range phone screen (412×823, DPR 1.75, touch), Bengali locale.
- **Network**: Lighthouse's mobile "slow 4G" with DevTools (applied) throttling:
  562.5 ms request latency, 1.44 Mbps down, 675 kbps up. **CPU** slowed 4×.
- **Visits**: one unthrottled warm-up (so the storefront has rendered and cached
  the page, as under real traffic), then 3 cold first visits; the median is reported.
- **Metrics**: TTFB, FCP, LCP (and what the largest paint was), CLS (worst session
  window, as web-vitals defines it), TBT after first paint (the lab stand-in for
  INP), and INP itself where the page is given an interaction: a tap on a size on
  the product page and typing into the sign-in form. Bytes are counted per kind
  from the wire (compressed).
- **"Good" thresholds** (web.dev): LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms, TBT ≤ 200 ms.

**What a lab run is not.** There is no CDN, `next start` serves HTTP/1.1 (six
connections share the link equally, so a high-priority photo gets no more than a
low-priority script; HTTP/2 or HTTP/3 behind a CDN lets priorities work), the API
is on the same machine, and this CPU is not a phone's. The test photos are
generated noise at 1600×1600 (about 450 KB as uploaded), close to the worst case
for compression; real product photos on plain backgrounds compress much smaller.
Treat these numbers as a baseline to compare changes against, not as what
visitors will see. Field data (CrUX, or the web-vitals library reporting from
real visits) needs a deployed site.

## Results, 2026-12-23

Medians of 3 cold visits. ms unless marked; ✗ misses the "good" threshold.

**Before (photos served as uploaded, `unoptimized`):**

| Page | TTFB | FCP | LCP | CLS | TBT | INP | Images kB | Total kB |
|---|---|---|---|---|---|---|---|---|
| Home (bn) | 564 | 1712 | 1712 | 0.005 | 78 | — | 2238 | 2721 |
| Home (en) | 564 | 1628 | 1628 | 0.000 | 74 | — | 2238 | 2766 |
| All products | 564 | 1608 | 12208 ✗ | 0.000 | 82 | — | 5372 | 5936 |
| Category (bn) | 565 | 1620 | 9820 ✗ | 0.002 | 98 | — | 1343 | 1839 |
| Product (bn) | 564 | 1692 | 6264 ✗ | 0.002 | 80 | — | 449 | 999 |
| Product (en) + size tap | 564 | 1648 | 6300 ✗ | 0.000 | 98 | 48 | 449 | 1017 |
| Search | 564 | 1608 | 12208 ✗ | 0.000 | 80 | — | 2238 | 2799 |
| Basket (empty) | 564 | 1596 | 1596 | 0.012 | 90 | — | 0 | 522 |
| Sign in + typing | 564 | 1584 | 1584 | 0.000 | 80 | 32 | 0 | 530 |

**After (D-63: photos resized and re-encoded by the image optimizer; the largest
paint and a listing's first row load first):**

| Page | TTFB | FCP | LCP | CLS | TBT | INP | Images kB | Total kB |
|---|---|---|---|---|---|---|---|---|
| Home (bn) | 564 | 1728 | 1728 | 0.005 | 113 | — | 94 | 578 |
| Home (en) | 564 | 1648 | 1648 | 0.000 | 97 | — | 94 | 622 |
| All products | 565 | 1632 | 1768 | 0.000 | 92 | — | 224 | 786 |
| Category (bn) | 565 | 1680 | 1768 | 0.002 | 89 | — | 55 | 551 |
| Product (bn) | 564 | 1716 | 3640 ✗ | 0.002 | 106 | — | 114 | 665 |
| Product (en) + size tap | 564 | 1652 | 3616 ✗ | 0.000 | 108 | 56 | 114 | 682 |
| Search | 565 | 1640 | 1764 | 0.000 | 103 | — | 93 | 654 |
| Basket (empty) | 565 | 1616 | 1616 | 0.012 | 93 | — | 0 | 522 |
| Sign in + typing | 564 | 1596 | 1596 | 0.000 | 109 | 32 | 0 | 530 |

**Then fonts not preloaded (D-64):**

| Page | TTFB | FCP | LCP | CLS | TBT | INP | Images kB | Total kB |
|---|---|---|---|---|---|---|---|---|
| Home (bn) | 564 | 1440 | 1988 | 0.005 | 118 | — | 93 | 528 |
| Home (en) | 565 | 1460 | 1908 | 0.001 | 82 | — | 93 | 621 |
| All products | 564 | 1456 | 1896 | 0.000 | 95 | — | 223 | 783 |
| Category (bn) | 564 | 1456 | 1940 | 0.002 | 92 | — | 56 | 503 |
| Product (bn) | 564 | 1480 | 2996 ✗ | 0.002 | 106 | — | 117 | 618 |
| Product (en) + size tap | 564 | 1460 | 2912 ✗ | 0.000 | 106 | 64 | 117 | 684 |
| Search | 564 | 1444 | 1876 | 0.000 | 84 | — | 93 | 653 |
| Basket (empty) | 565 | 1480 | 1480 | 0.000 | 76 | — | 0 | 521 |
| Sign in + typing | 564 | 1516 | 1516 | 0.000 | 91 | 32 | 0 | 528 |

Between the first two: resizing alone (photos still lazy, `priority` only preloading)
brought listings to 2.8–3.2 s and the product page to 3.1–3.9 s; loading the
first row eagerly at high priority took listings to 1.8 s.

## What the numbers say

- **Photos were the whole problem.** As uploaded, a listing sent 5.4 MB of
  images to a phone; the largest paint took 12 s. Resized to their slot
  (`sizes` per use, WebP, served from the storefront's own origin) the same page
  sends 224 kB and paints in 1.8 s.
- **The product page still misses in the lab (2.9–3.0 s).** Its photo is
  requested at 0.64 s at high priority (preloaded) and is about 115 kB, but it
  shared the slow link with 192 kB of fonts (also high priority) and about
  270 kB of scripts until 3.6 s: bandwidth, not discovery, and HTTP/1.1 makes it
  worse than a CDN would (see above). Not preloading the fonts (D-64) took it to
  2.9–3.0 s and first paint to 1.45 s everywhere; pages whose largest paint is a
  heading rose to 1.9–2.0 s, because the font swap repaints it, still well
  inside "good". Open as R-25: measure on staging; the levers left are AVIF for
  the product photo and script weight.
- **TTFB ≈ 564 ms everywhere** is the simulated request latency (562.5 ms): the
  cached storefront answers in a few ms.
- **Layout shift, blocking and responsiveness are good on every page**: CLS
  ≤ 0.012, TBT ≤ 113 ms, INP 32–56 ms.
- **JavaScript is 204–293 kB** compressed per page; fonts up to 191 kB (three
  self-hosted variable subsets, `display: swap`, not preloaded; a page fetches
  only the faces it uses).
