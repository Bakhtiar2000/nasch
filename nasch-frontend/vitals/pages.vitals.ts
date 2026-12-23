import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PRODUCT } from "../e2e/helpers";
import { measure, median, warmUp, type Vitals } from "./measure";

/**
 * Lab Core Web Vitals for the storefront pages a shopper lands on (M-99).
 * Each page: one warm-up visit, then RUNS cold first visits on a throttled
 * phone (measure.ts); the median of each metric is compared with the
 * "good" thresholds web.dev publishes. A miss fails the run but every page is
 * still measured and reported (test-results/vitals.json and vitals.md). Rows
 * are kept on disk: a failed budget restarts the worker, which would lose them.
 *
 *   npm run test:vitals            (VITALS_RUNS=5 for steadier medians)
 */
const RUNS = Number(process.env.VITALS_RUNS ?? 3);
const GOOD = { lcp: 2500, cls: 0.1, tbt: 200, inp: 200, fcp: 1800, ttfb: 800 };

const tapSize = async (page: Page) => {
  await page.getByRole("main").getByRole("radio", { name: "100 g" }).tap();
};
const typeId = async (page: Page) => {
  await page.getByLabel("Mobile number or email").pressSequentially("0171");
};

const PAGES: {
  name: string;
  path: string;
  interact?: (p: Page) => Promise<void>;
}[] = [
  { name: "Home (bn)", path: "/" },
  { name: "Home (en)", path: "/en" },
  { name: "All products", path: "/en/shop" },
  { name: "Category (bn)", path: "/category/chocolates" },
  { name: "Product (bn)", path: `/product/${PRODUCT.slug}` },
  {
    name: "Product (en) + size tap",
    path: `/en/product/${PRODUCT.slug}`,
    interact: tapSize,
  },
  { name: "Search", path: "/en/search?q=chocolate" },
  { name: "Basket (empty)", path: "/en/cart" },
  { name: "Sign in + typing", path: "/en/login", interact: typeId },
];

interface Row {
  page: string;
  path: string;
  ttfb: number;
  fcp: number;
  lcp: number;
  cls: number;
  tbt: number;
  inp: number | null;
  kb: Record<string, number>;
  lcpWhat: string;
}
const ROWS = "test-results/vitals-rows";

for (const p of PAGES) {
  test(p.name, async ({ browser, baseURL }) => {
    test.setTimeout(RUNS * 150_000 + 60_000);
    const url = `${baseURL}${p.path}`;
    await warmUp(browser, url);
    const runs: Vitals[] = [];
    for (let i = 0; i < RUNS; i++)
      runs.push(await measure(browser, url, p.interact));

    const m = (k: "ttfb" | "fcp" | "lcp" | "cls" | "tbt") =>
      median(runs.map((r) => r[k]));
    const inps = runs.flatMap((r) => (r.inp == null ? [] : [r.inp]));
    const kinds = [...new Set(runs.flatMap((r) => Object.keys(r.bytes)))];
    const row: Row = {
      page: p.name,
      path: p.path,
      ttfb: m("ttfb"),
      fcp: m("fcp"),
      lcp: m("lcp"),
      cls: m("cls"),
      tbt: m("tbt"),
      inp: inps.length ? median(inps) : null,
      kb: Object.fromEntries(
        kinds.map((k) => [
          k,
          Math.round(median(runs.map((r) => r.bytes[k] ?? 0)) / 1024),
        ]),
      ),
      lcpWhat: runs[runs.length - 1].lcpWhat,
    };
    mkdirSync(ROWS, { recursive: true });
    writeFileSync(`${ROWS}/${PAGES.indexOf(p)}.json`, JSON.stringify(row));
    console.log(JSON.stringify(row));

    expect.soft(row.lcp, `LCP of ${p.name}`).toBeLessThanOrEqual(GOOD.lcp);
    expect.soft(row.cls, `CLS of ${p.name}`).toBeLessThanOrEqual(GOOD.cls);
    expect.soft(row.tbt, `TBT of ${p.name}`).toBeLessThanOrEqual(GOOD.tbt);
    if (row.inp != null)
      expect.soft(row.inp, `INP of ${p.name}`).toBeLessThanOrEqual(GOOD.inp);
  });
}

test.afterAll(() => {
  mkdirSync(ROWS, { recursive: true });
  const rows: Row[] = readdirSync(ROWS)
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map((f) => JSON.parse(readFileSync(`${ROWS}/${f}`, "utf8")));
  writeFileSync(
    "test-results/vitals.json",
    JSON.stringify({ runs: RUNS, good: GOOD, rows }, null, 2),
  );
  const ms = (n: number) => `${Math.round(n)}`;
  const flag = (ok: boolean) => (ok ? "" : " ✗");
  const lines = [
    `| Page | TTFB | FCP | LCP | CLS | TBT | INP | JS kB | Images kB | Total kB | Largest paint |`,
    `|---|---|---|---|---|---|---|---|---|---|---|`,
    ...rows.map((r) => {
      const total = Object.values(r.kb).reduce((a, b) => a + b, 0);
      return `| ${r.page} | ${ms(r.ttfb)} | ${ms(r.fcp)} | ${ms(r.lcp)}${flag(r.lcp <= GOOD.lcp)} | ${r.cls.toFixed(3)}${flag(r.cls <= GOOD.cls)} | ${ms(r.tbt)}${flag(r.tbt <= GOOD.tbt)} | ${r.inp == null ? "—" : ms(r.inp) + flag(r.inp <= GOOD.inp)} | ${r.kb.script ?? 0} | ${r.kb.image ?? 0} | ${total} | ${r.lcpWhat.replace(/\|/g, "/")} |`;
    }),
  ];
  writeFileSync("test-results/vitals.md", `${lines.join("\n")}\n`);
  console.log(`\n${lines.join("\n")}`);
});
