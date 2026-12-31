/**
 * The Nasch Chocolate logo, drawn as SVG (D-88). Pure functions: fonts and
 * colours in, SVG strings out; scripts/brand/build.mjs writes the files.
 *
 * The logo is "nasch" in Fredoka Bold with glossy milk chocolate poured over
 * the top of every letter (each letter's own shape, cut by a wavy edge, with
 * drips), a gold line-art cacao crest above and "chocolate" below between gold
 * rules. Letters are outlines, so no file depends on a font being installed.
 */

const r = (n) => Math.round(n * 100) / 100;

/** Milk-chocolate and gold shades of the brand caramel and gold. */
const MILK = {
  hi: "#dcab7c",
  light: "#c48855",
  mid: "#a5673c",
  deep: "#7b4526",
  shade: "#1a0f0a",
};
const GOLD = { hi: "#dcbb78", mid: "#c09550", lo: "#946c2c" };

/* --------------------------------------------------------------- text --- */

function shape(f, str, { cap, em, tracking = 0 }) {
  const s = cap ? cap / f.capHeight : em / f.unitsPerEm;
  const run = f.layout(str);
  let pen = 0;
  const glyphs = [];
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  run.glyphs.forEach((g, i) => {
    const p = run.positions[i];
    const gx = pen + p.xOffset;
    const gy = p.yOffset;
    const cmds = g.path.commands.map((c) => ({
      c: c.command,
      a: c.args.map((v, k) => (k % 2 === 0 ? (gx + v) * s : -(gy + v) * s)),
    }));
    const bb = g.bbox;
    if (cmds.length) {
      minX = Math.min(minX, (gx + bb.minX) * s);
      maxX = Math.max(maxX, (gx + bb.maxX) * s);
      minY = Math.min(minY, -(gy + bb.maxY) * s);
      maxY = Math.max(maxY, -(gy + bb.minY) * s);
    }
    glyphs.push({
      cmds,
      gMin: (gx + bb.minX) * s,
      gMax: (gx + bb.maxX) * s,
      gTop: -(gy + bb.maxY) * s,
      gBottom: -(gy + bb.minY) * s,
    });
    pen +=
      p.xAdvance + (i < run.glyphs.length - 1 ? tracking * f.unitsPerEm : 0);
  });
  return { glyphs, minX, maxX, top: minY, bottom: maxY };
}

function pathD(glyphs, ox, oy) {
  let d = "";
  for (const g of glyphs) {
    for (const { c, a } of g.cmds) {
      const P = (k) => `${r(a[k] + ox)} ${r(a[k + 1] + oy)}`;
      if (c === "moveTo") d += `M${P(0)}`;
      else if (c === "lineTo") d += `L${P(0)}`;
      else if (c === "quadraticCurveTo") d += `Q${P(0)} ${P(2)}`;
      else if (c === "bezierCurveTo") d += `C${P(0)} ${P(2)} ${P(4)}`;
      else d += "Z";
    }
  }
  return d;
}

/** Outlined text: x is the ink's left edge (or centre, anchor "middle"); y the baseline, or `vc` centres the ink on it. */
function text(f, str, o) {
  const sh = shape(f, str, o);
  const ox =
    o.anchor === "middle"
      ? o.x - (sh.minX + sh.maxX) / 2
      : (o.x ?? 0) - sh.minX;
  const oy = o.vc !== undefined ? o.vc - (sh.top + sh.bottom) / 2 : (o.y ?? 0);
  return {
    d: pathD(sh.glyphs, ox, oy),
    glyphs: sh.glyphs.map((g) => ({
      d: pathD([g], ox, oy),
      left: g.gMin + ox,
      right: g.gMax + ox,
      top: g.gTop + oy,
    })),
    left: sh.minX + ox,
    right: sh.maxX + ox,
    top: sh.top + oy,
    bottom: sh.bottom + oy,
  };
}

/* --------------------------------------------------------------- pour --- */

/** One drip hanging from y: neck half-width w, length len, bulb radius br. */
function drip(x, y, w, len, br) {
  const yb = y + len - br;
  return `M${r(x + w)} ${r(y - 1)}Q${r(x + w * 0.2)} ${r(y + 1)} ${r(x + br)} ${r(yb)}A${r(br)} ${r(br)} 0 1 1 ${r(x - br)} ${r(yb)}Q${r(x - w * 0.2)} ${r(y + 1)} ${r(x - w)} ${r(y - 1)}Z`;
}

const wave = (x, base, seed, u) =>
  base +
  u *
    (3.4 * Math.sin(x / (11 * u) + seed) +
      1.6 * Math.sin(x / (5.1 * u) + seed * 2.3));

/**
 * Chocolate poured over the tops of `tx`'s letters. depth: how far it runs
 * down each letter; spec: [letter, fraction across it, length, neck, bulb]
 * in units of `u`. `gloss: false` drops the shine and shadows (tiny sizes).
 */
function pour(
  tx,
  { id, ink, shadeOpacity, depth, u = 1, spec = [], gloss = true },
) {
  const coat = 5.5 * u;
  let defs = `<linearGradient id="${id}dh" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${MILK.deep}"/><stop offset=".28" stop-color="${MILK.light}"/><stop offset=".55" stop-color="${MILK.mid}"/><stop offset="1" stop-color="${MILK.deep}"/></linearGradient>`;
  const letters = tx.glyphs.map((g) => g.d).join("");
  defs += `<clipPath id="${id}L"><path d="${letters}"/></clipPath>`;
  let body = `<path d="${letters}" fill="${ink}"/>`;
  let bottom = tx.bottom;
  const edge = [];
  tx.glyphs.forEach((g, i) => {
    if (!g.d) return;
    const top = g.top;
    const bot = top + depth * u;
    const x0 = g.left - coat * 2;
    const x1 = g.right + coat * 2;
    const band = (dy) => {
      let p = `M${r(x0)} ${r(top - coat * 3)}H${r(x1)}`;
      for (let x = x1; x >= x0 - 0.01; x -= 1.5 * u)
        p += `L${r(x)} ${r(wave(x, bot, i * 1.7, u) + dy)}`;
      return `${p}Z`;
    };
    edge[i] = (x) => wave(x, bot, i * 1.7, u);
    const gid = `${id}g${i}`;
    defs += `<clipPath id="${gid}G"><path d="${g.d}"/></clipPath><clipPath id="${gid}B"><path d="${band(0)}"/></clipPath>`;
    defs += `<linearGradient id="${gid}v" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${r(top - coat)}" y2="${r(bot + 2 * u)}"><stop offset="0" stop-color="${MILK.hi}"/><stop offset=".3" stop-color="${MILK.light}"/><stop offset=".75" stop-color="${MILK.mid}"/><stop offset="1" stop-color="${MILK.deep}"/></linearGradient>`;
    if (gloss)
      body += `<path d="${band(3.6 * u)}" fill="${MILK.shade}" fill-opacity="${shadeOpacity}" clip-path="url(#${gid}G)"/>`;
    // The coating: the letter's own shape, a little fatter, cut by the wavy band.
    body += `<g clip-path="url(#${gid}B)"><path d="${g.d}" fill="url(#${gid}v)" stroke="url(#${gid}v)" stroke-width="${r(coat)}" stroke-linejoin="round"/></g>`;
    if (gloss) {
      const sx0 = g.left + (g.right - g.left) * 0.08;
      const sx1 = g.left + (g.right - g.left) * 0.62;
      body += `<g clip-path="url(#${gid}G)"><path d="M${r(sx0)} ${r(top + depth * u * 0.2)}Q${r((sx0 + sx1) / 2)} ${r(top + depth * u * 0.08)} ${r(sx1)} ${r(top + depth * u * 0.22)}" fill="none" stroke="#fff" stroke-opacity=".32" stroke-width="${r(2.6 * u)}" stroke-linecap="round"/></g>`;
    }
  });
  for (const [gi, frac, len, w, br] of spec) {
    const g = tx.glyphs[gi];
    const x = g.left + frac * (g.right - g.left);
    const y = edge[gi](x) - 2.5 * u;
    const d = drip(x, y, w * u, len * u, br * u);
    bottom = Math.max(bottom, y + len * u + 2.6 * u);
    if (gloss)
      body += `<g clip-path="url(#${id}L)"><path d="${d}" transform="translate(${r(1.6 * u)} ${r(2.6 * u)})" fill="${MILK.shade}" fill-opacity=".35"/></g>`;
    body += `<path d="${d}" fill="url(#${id}dh)"/>`;
    if (gloss) {
      const by = y + len * u - br * u;
      body += `<ellipse cx="${r(x - br * u * 0.38)}" cy="${r(by - br * u * 0.15)}" rx="${r(br * u * 0.26)}" ry="${r(br * u * 0.5)}" fill="#fff" fill-opacity=".5"/>`;
      if (len > br * 3)
        body += `<path d="M${r(x - w * u * 0.3)} ${r(y + 5 * u)}L${r(x - br * u * 0.36)} ${r(by - br * u * 1.2)}" stroke="#fff" stroke-opacity=".22" stroke-width="${r(br * u * 0.22)}" stroke-linecap="round"/>`;
    }
  }
  return {
    defs,
    body,
    top: tx.top - coat,
    bottom,
    left: tx.left - coat,
    right: tx.right + coat,
  };
}

/* ------------------------------------------------------------ ornament --- */

/** Gold cacao pod with leaves and curls: 124 wide, 66 tall, origin at its bottom centre. */
function crest(id) {
  const line = `fill="none" stroke="url(#${id}og)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"`;
  const filled = `fill="${GOLD.mid}" fill-opacity=".2" stroke="url(#${id}og)" stroke-width="2.6" stroke-linejoin="round"`;
  const leaf = "M9 -14C14 -34 30 -44 47 -45C43 -28 29 -16 9 -14Z";
  const vein =
    "M9 -14C21 -25 33 -35 47 -45M17 -20L19 -30M25 -26L28 -36M33 -32L37 -40M17 -20L25 -18M25 -26L34 -24";
  const curl =
    "M4 -5C18 -1 35 0 51 -7C61 -11 63 -21 56 -23C50 -25 47 -18 52 -15";
  const sprig = "M25 -3C28 -10 34 -13 39 -10";
  const side = (k) =>
    `<g transform="scale(${k} 1)"><path d="${leaf}" ${filled}/><path d="${vein}${curl}${sprig}" ${line}/></g>`;
  return {
    defs: `<linearGradient id="${id}og" gradientUnits="userSpaceOnUse" x1="-62" x2="62" y1="-66" y2="0"><stop offset="0" stop-color="${GOLD.lo}"/><stop offset=".5" stop-color="${GOLD.hi}"/><stop offset="1" stop-color="${GOLD.mid}"/></linearGradient>`,
    body: `${side(1)}${side(-1)}<path d="M0 -57C15 -51 16 -20 0 -7C-16 -20 -15 -51 0 -57Z" ${filled}/><path d="M0 -53C4 -41 4 -22 0 -11M-6 -49C-9 -39 -9 -24 -5 -14M6 -49C9 -39 9 -24 5 -14M0 -57C0 -61 2 -64 6 -65" ${line}/>`,
  };
}

/** Thin gold rule tapering away from `near`, with a dot beyond it. */
function rule(far, near, y, w = 2.2) {
  const dir = Math.sign(near - far);
  return `<path d="M${r(far)} ${r(y - w * 0.15)}L${r(near)} ${r(y - w / 2)}L${r(near)} ${r(y + w / 2)}L${r(far)} ${r(y + w * 0.15)}Z" fill="${GOLD.mid}"/><ellipse cx="${r(near + dir * 12)}" cy="${r(y)}" rx="4" ry="3.2" fill="${GOLD.mid}"/>`;
}

/* ------------------------------------------------------------- layouts --- */

const WORD_DRIPS = [
  [0, 0.15, 34, 13, 9.5],
  [0, 0.84, 22, 11, 8],
  [1, 0.5, 40, 13, 10],
  [2, 0.42, 26, 11, 8.5],
  [3, 0.3, 32, 12, 9],
  [4, 0.17, 50, 13, 10],
];

/** An art box: { w, h, body } with its content inside 0..w × 0..h. */
const box = (left, top, right, bottom, inner) => ({
  w: r(right - left),
  h: r(bottom - top),
  body: `<g transform="translate(${r(-left)} ${r(-top)})">${inner}</g>`,
});

export function createArt({ bold, medium, colors }) {
  const tones = {
    light: { ink: colors.cocoa, shade: 0.42 },
    dark: { ink: colors.ivory, shade: 0.22 },
  };

  /** "nasch", poured. */
  function wordmark(tone, id = `w${tone[0]}`) {
    const t = tones[tone];
    const probe = text(bold, "nasch", { em: 230 });
    const tx = text(bold, "nasch", { em: 230, x: 0, y: -probe.top });
    const p = pour(tx, {
      id,
      ink: t.ink,
      shadeOpacity: t.shade,
      depth: 26,
      spec: WORD_DRIPS,
    });
    return box(
      p.left,
      p.top,
      p.right,
      p.bottom,
      `<defs>${p.defs}</defs>${p.body}`,
    );
  }

  /** The full logo: crest, poured "nasch", "chocolate" between rules. */
  function logo(tone, id = `l${tone[0]}`) {
    const t = tones[tone];
    const probe = text(bold, "nasch", { em: 230 });
    const k = 1.2;
    const crestH = 66 * k;
    const wordTop = crestH + 30;
    const tx = text(bold, "nasch", { em: 230, x: 0, y: wordTop - probe.top });
    const W = tx.right;
    const cx = W / 2;
    const p = pour(tx, {
      id: `${id}p`,
      ink: t.ink,
      shadeOpacity: t.shade,
      depth: 26,
      spec: WORD_DRIPS,
    });
    const c = crest(`${id}c`);
    const ly = crestH - 13 * k;
    const crestRules = `<path d="M0 ${r(ly)}H${r(cx - 70 * k)}M${r(cx + 70 * k)} ${r(ly)}H${r(W)}" stroke="${GOLD.mid}" stroke-width="2"/>`;
    const subProbe = text(medium, "chocolate", { em: 62, tracking: 0.12 });
    const sy = wordTop + (probe.bottom - probe.top) + 34 - subProbe.top;
    const s = text(medium, "chocolate", {
      em: 62,
      tracking: 0.12,
      x: cx,
      y: sy,
      anchor: "middle",
    });
    const my = (s.top + s.bottom) / 2;
    const inner = `<defs>${c.defs}${p.defs}</defs>${crestRules}<g transform="translate(${r(cx)} ${r(crestH)}) scale(${k})">${c.body}</g>${p.body}<path d="${s.d}" fill="${t.ink}"/>${rule(0, s.left - 34, my)}${rule(W, s.right + 34, my)}`;
    return box(
      Math.min(0, p.left),
      -2,
      Math.max(W, p.right),
      Math.max(s.bottom, p.bottom) + 2,
      inner,
    );
  }

  /** A poured "n" in a 100×100 square, transparent. */
  function mark(tone, id = `m${tone[0]}`) {
    const t = tones[tone];
    const n = text(bold, "n", { em: 112, x: 50, vc: 54, anchor: "middle" });
    const p = pour(n, {
      id,
      ink: t.ink,
      shadeOpacity: t.shade,
      depth: 28,
      u: 0.6,
      spec: [
        [0, 0.15, 38, 14, 10.5],
        [0, 0.85, 26, 12, 9],
      ],
    });
    return { w: 100, h: 100, body: `<defs>${p.defs}</defs>${p.body}` };
  }

  /**
   * The app/browser icon: an ivory poured "n" on a cocoa square. `small`
   * (≤ 48px) drops the shine and keeps one fat drip; `rounded` gives the
   * square soft corners (otherwise full bleed, for platforms that round it).
   */
  function icon({ small = false, rounded = true, inset = 1, id = "i" } = {}) {
    // Tiny sizes need the letter as big as the square allows.
    const em = (small ? 120 : 96) * inset;
    const n = text(bold, "n", { em, x: 50, vc: 54, anchor: "middle" });
    const p = pour(n, {
      id,
      ink: colors.ivory,
      shadeOpacity: 0.22,
      depth: small ? 34 : 28,
      u: 0.6 * inset,
      gloss: !small,
      spec: small
        ? [[0, 0.5, 40, 18, 13]]
        : [
            [0, 0.15, 38, 14, 10.5],
            [0, 0.85, 26, 12, 9],
          ],
    });
    const bg = rounded
      ? `<rect width="100" height="100" rx="22" fill="${colors.cocoa}"/>`
      : `<rect width="100" height="100" fill="${colors.cocoa}"/>`;
    return { w: 100, h: 100, body: `<defs>${p.defs}</defs>${bg}${p.body}` };
  }

  return { wordmark, logo, mark, icon };
}

/** A standalone SVG document of an art box, `pad` added on every side. */
export function svgDoc(art, { pad = 0, width, height, background } = {}) {
  const w = art.w + 2 * pad;
  const h = art.h + 2 * pad;
  const size = width
    ? ` width="${width}" height="${height ?? r((width * h) / w)}"`
    : ` width="${r(w)}" height="${r(h)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r(w)} ${r(h)}"${size}>${background ? `<rect width="${r(w)}" height="${r(h)}" fill="${background}"/>` : ""}<g transform="translate(${r(pad)} ${r(pad)})">${art.body}</g></svg>`;
}

/** A W×H canvas with `art` scaled to `fit` (a width, or {height}) and centred (shifted by dy). */
export function canvas(W, H, background, art, { width, height, dy = 0 }) {
  const k = width ? width / art.w : height / art.h;
  const x = (W - art.w * k) / 2;
  const y = (H - art.h * k) / 2 + dy;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${background}"/><g transform="translate(${r(x)} ${r(y)}) scale(${r(k * 10000) / 10000})">${art.body}</g></svg>`;
}
