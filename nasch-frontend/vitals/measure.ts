import type { Browser, Page } from "@playwright/test";

/**
 * Lab Core Web Vitals for one page load, the way Lighthouse's mobile run sets
 * the scene with *applied* (DevTools) throttling: a mid-range phone screen,
 * "slow 4G" (562.5 ms request latency, 1.44 Mbps down, 675 kbps up — the
 * 150 ms / 1.6 Mbps profile with Lighthouse's DevTools adjustment) and the CPU
 * slowed 4×. Each run is a fresh browser context: nothing cached, as for a
 * first visit. The storefront server is warm (see warmUp), as it is in real
 * traffic.
 *
 * Lab numbers are not field numbers: there is no CDN, the API is on the same
 * machine and this CPU is not a phone's. They are a baseline to compare
 * changes against, and they catch what lab tools can see (large images,
 * layout shift, long main-thread tasks). Field data needs a deployed site.
 */
export const PHONE = {
  viewport: { width: 412, height: 823 },
  deviceScaleFactor: 1.75,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36",
  locale: "bn-BD",
  timezoneId: "Asia/Dhaka",
};
const KBPS = 1024 / 8; // bytes per second in one kilobit per second
export const SLOW_4G = {
  offline: false,
  latency: 150 * 3.75,
  downloadThroughput: 1.6 * 1024 * 0.9 * KBPS,
  uploadThroughput: 750 * 0.9 * KBPS,
};
export const CPU_SLOWDOWN = 4;

export interface Vitals {
  /** Time to first byte of the document, ms. */
  ttfb: number;
  fcp: number;
  lcp: number;
  /** What the largest paint was: an image URL or an element. */
  lcpWhat: string;
  cls: number;
  /** Total blocking time after first paint, ms: the lab stand-in for INP. */
  tbt: number;
  /** Slowest interaction, ms, when the page was given one; else null. */
  inp: number | null;
  /** Bytes over the wire by kind (compressed sizes). */
  bytes: Record<string, number>;
}

/** Runs in the page before any of its scripts: observers with buffered entries. */
function observe() {
  type W = typeof window & { __vitals: Record<string, unknown> };
  const v = {
    lcp: 0,
    lcpWhat: "",
    cls: 0,
    longTasks: [] as { start: number; duration: number }[],
    interactions: [] as number[],
  };
  (window as W).__vitals = v;
  const describe = (el: Element | null) => {
    if (!el) return "";
    const img = el as HTMLImageElement;
    if (img.currentSrc) return `img ${img.currentSrc.split("?")[0]}`;
    const text = (el.textContent ?? "").trim().slice(0, 40);
    return `${el.tagName.toLowerCase()} "${text}"`;
  };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as (PerformanceEntry & {
      element: Element | null;
      url: string;
    })[]) {
      v.lcp = e.startTime;
      v.lcpWhat = e.url ? `img ${e.url.split("?")[0]}` : describe(e.element);
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  // CLS as web-vitals defines it: the worst session window (gaps < 1 s, < 5 s long).
  let windowSum = 0;
  let windowStart = 0;
  let previous = 0;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as (PerformanceEntry & {
      value: number;
      hadRecentInput: boolean;
    })[]) {
      if (e.hadRecentInput) continue;
      if (
        windowSum &&
        e.startTime - previous < 1000 &&
        e.startTime - windowStart < 5000
      )
        windowSum += e.value;
      else {
        windowSum = e.value;
        windowStart = e.startTime;
      }
      previous = e.startTime;
      v.cls = Math.max(v.cls, windowSum);
    }
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      v.longTasks.push({ start: e.startTime, duration: e.duration });
  }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as (PerformanceEntry & {
      interactionId?: number;
    })[])
      if (e.interactionId) v.interactions.push(e.duration);
  }).observe({
    type: "event",
    buffered: true,
    durationThreshold: 16,
  } as PerformanceObserverInit);
}

/** One unthrottled visit, so the storefront has rendered and cached the page. */
export async function warmUp(browser: Browser, url: string) {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "load" });
  await context.close();
}

export async function measure(
  browser: Browser,
  url: string,
  interact?: (page: Page) => Promise<void>,
): Promise<Vitals> {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await page.addInitScript(observe);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });

  const kinds = new Map<string, string>();
  const bytes: Record<string, number> = {};
  cdp.on("Network.responseReceived", (e) =>
    kinds.set(e.requestId, e.type.toLowerCase()),
  );
  cdp.on("Network.loadingFinished", (e) => {
    const kind = kinds.get(e.requestId) ?? "other";
    bytes[kind] = (bytes[kind] ?? 0) + e.encodedDataLength;
  });

  await page.goto(url, { waitUntil: "load", timeout: 120_000 });
  // Late images and hydration: wait for the network to settle, then a beat.
  await page
    .waitForLoadState("networkidle", { timeout: 30_000 })
    .catch(() => undefined);
  await page.waitForTimeout(1000);

  const loaded = await page.evaluate(() => {
    const nav = performance.getEntriesByType(
      "navigation",
    )[0] as PerformanceNavigationTiming;
    const fcp =
      performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    const v = (window as typeof window & { __vitals: Record<string, never> })
      .__vitals as unknown as {
      lcp: number;
      lcpWhat: string;
      cls: number;
      longTasks: { start: number; duration: number }[];
    };
    const tbt = v.longTasks
      .filter((t) => t.start + t.duration > fcp)
      .reduce((sum, t) => sum + Math.max(0, t.duration - 50), 0);
    return {
      ttfb: nav.responseStart,
      fcp,
      lcp: v.lcp,
      lcpWhat: v.lcpWhat,
      cls: v.cls,
      tbt,
    };
  });

  let inp: number | null = null;
  if (interact) {
    await interact(page);
    await page.waitForTimeout(1500);
    const all = await page.evaluate(
      () =>
        (window as typeof window & { __vitals: { interactions: number[] } })
          .__vitals.interactions,
    );
    inp = all.length ? Math.max(...all) : null;
  }
  await context.close();
  return { ...loaded, inp, bytes };
}

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
