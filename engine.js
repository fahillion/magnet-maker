// Magnet Maker geometry engine: artwork -> label grid -> masks -> watertight meshes. All lengths in mm.
import * as THREE from 'three';

export const hex2rgb = h => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
export const rgb2hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2,'0')).join('');

// ------------------------------------------------------------------ shapes
// Outline polygons (y up). 'rect' and 'oval' follow the artwork's proportions; 'silhouette' is the artwork itself.
export const SHAPES = [
  { id: 'silhouette', label: 'Silhouette' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' },
  { id: 'oval', label: 'Oval' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
  { id: 'shield', label: 'Shield' },
  { id: 'badge', label: 'Badge' },
  { id: 'cloud', label: 'Cloud' },
];
export function rawShape(id, asp = 1.4) {
  const P = [], TAU = Math.PI * 2;
  const ngon = (n, start) => { for (let i = 0; i < n; i++) { const t = start + i / n * TAU; P.push([Math.cos(t), Math.sin(t)]); } };
  switch (id) {
    case 'circle': ngon(160, 0); break;
    case 'oval': for (let i = 0; i < 160; i++) { const t = i / 160 * TAU; P.push([asp * Math.cos(t), Math.sin(t)]); } break;
    case 'rect': P.push([-asp, -1], [asp, -1], [asp, 1], [-asp, 1]); break;
    case 'square': P.push([-1, -1], [1, -1], [1, 1], [-1, 1]); break;
    case 'hexagon': ngon(6, 0); break;
    case 'octagon': ngon(8, Math.PI / 8); break;
    case 'star': for (let i = 0; i < 10; i++) { const t = Math.PI / 2 + i / 10 * TAU, r = i % 2 ? 0.5 : 1; P.push([r * Math.cos(t), r * Math.sin(t)]); } break;
    case 'heart': for (let i = 0; i < 200; i++) { const t = i / 200 * TAU; P.push([16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)]); } break;
    case 'badge': for (let i = 0; i < 320; i++) { const t = i / 320 * TAU, r = 1 + 0.055 * Math.cos(16 * t); P.push([r * Math.cos(t), r * Math.sin(t)]); } break;
    case 'cloud': { // union of bumps sampled as a radial-ish outline
      for (let i = 0; i < 240; i++) { const t = i / 240 * TAU; const r = 1 + 0.12 * Math.abs(Math.sin(3.5 * t)) ** 0.6; P.push([1.35 * r * Math.cos(t), 0.85 * r * Math.sin(t)]); } break; }
    case 'shield': { // right half from the top middle down to the point, then mirrored
      const R = [];
      for (let i = 0; i <= 12; i++) { const x = i / 12; R.push([x, 0.9 + 0.1 * x * x]); }           // top edge dips in the middle
      for (let i = 1; i <= 8; i++) R.push([1, 1 - i * 0.0875]);                                   // straight side down to y 0.3
      for (let i = 1; i <= 30; i++) { const t = i / 30, u = 1 - t;                               // curve to the point
        R.push([u*u * 1 + 2*u*t * 1 + t*t * 0, u*u * 0.3 + 2*u*t * -0.55 + t*t * -1.25]); }
      P.push(...R, ...R.slice(1, -1).reverse().map(([x, y]) => [-x, y]));
      break; }
  }
  return P;
}
export function shapeOutline(id, size, asp) { // scaled so the longest side = size, bbox centered
  const P = rawShape(id, asp);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = size / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { pts: P.map(([x, y]) => [(x - cx) * s, (y - cy) * s]), W: (x1 - x0) * s, H: (y1 - y0) * s };
}

// ------------------------------------------------------------------ image helpers
export function floodBackground(d, w, h, tol) { // near-white or transparent pixels connected to the edge -> transparent
  const lim = 255 - tol, seen = new Uint8Array(w*h), st = [];
  const ok = i => d[i*4+3] < 128 || (d[i*4] >= lim && d[i*4+1] >= lim && d[i*4+2] >= lim);
  for (let x = 0; x < w; x++) st.push(x, (h-1)*w + x);
  for (let y = 0; y < h; y++) st.push(y*w, y*w + w-1);
  while (st.length) {
    const i = st.pop(); if (seen[i] || !ok(i)) continue;
    seen[i] = 1; d[i*4+3] = 0;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) st.push(i-1); if (x < w-1) st.push(i+1); if (y > 0) st.push(i-w); if (y < h-1) st.push(i+w);
  }
}
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function cdist(a, i, c) { const dr = a[i]-c[0], dg = a[i+1]-c[1], db = a[i+2]-c[2]; return 2*dr*dr + 4*dg*dg + 3*db*db; }
function kmeans(px, n, k) {
  const r = rng(12345), C = [[px[0], px[1], px[2]]], dmin = new Float64Array(n).fill(Infinity);
  while (C.length < k) {
    let sum = 0; const c = C[C.length-1];
    for (let i = 0; i < n; i++) { const d = cdist(px, i*3, c); if (d < dmin[i]) dmin[i] = d; sum += dmin[i]; }
    if (sum === 0) break;
    let t = r() * sum, j = 0; for (; j < n-1; j++) { t -= dmin[j]; if (t <= 0) break; }
    C.push([px[j*3], px[j*3+1], px[j*3+2]]);
  }
  const lab = new Int32Array(n);
  for (let it = 0; it < 16; it++) {
    const acc = C.map(() => [0,0,0,0]);
    for (let i = 0; i < n; i++) {
      let b = 0, bd = Infinity; for (let c = 0; c < C.length; c++) { const d = cdist(px, i*3, C[c]); if (d < bd) { bd = d; b = c; } }
      lab[i] = b; const a = acc[b]; a[0] += px[i*3]; a[1] += px[i*3+1]; a[2] += px[i*3+2]; a[3]++;
    }
    for (let c = 0; c < C.length; c++) if (acc[c][3]) C[c] = [acc[c][0]/acc[c][3], acc[c][1]/acc[c][3], acc[c][2]/acc[c][3]];
  }
  const cnt = new Array(C.length).fill(0); for (let i = 0; i < n; i++) cnt[lab[i]]++;
  return C.map((c, i) => ({ c, n: cnt[i] })).filter(o => o.n > 0).sort((a, b) => b.n - a.n).map(o => o.c);
}
// Palette for flat-color art (posters, logos, clip art). Plain k-means spends colors on the blended pixels along every
// edge and merges small but real colors (a yellow sun, a green lawn) into their neighbors. Instead: take only pixels
// that sit inside a solid area (all 8 neighbors nearly the same), pick the most common of those colors that are
// clearly different from each other, then refine on the solid pixels. Returns null for photos (too few solid pixels).
function flatColors(d, w, h, k) {
  const solid = [];
  let opaque = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y*w + x; if (d[i*4+3] < 128) continue; opaque++;
    if (x === 0 || y === 0 || x === w-1 || y === h-1) continue;
    let ok = true;
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
      const q = (i + dy*w + dx) * 4;
      if (d[q+3] < 128 || Math.abs(d[q] - d[i*4]) > 10 || Math.abs(d[q+1] - d[i*4+1]) > 10 || Math.abs(d[q+2] - d[i*4+2]) > 10) { ok = false; break; }
    }
    if (ok) solid.push(i);
  }
  if (solid.length < 0.3 * opaque) return null;
  const bins = new Map();
  for (const i of solid) {
    const r = d[i*4], g = d[i*4+1], b = d[i*4+2], key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
    let e = bins.get(key); if (!e) bins.set(key, e = [0, 0, 0, 0]);
    e[0] += r; e[1] += g; e[2] += b; e[3]++;
  }
  const minN = Math.max(6, solid.length * 0.0002), minD = 2500;  // a color needs 0.02% of the solid pixels; minD ~ 20 levels apart
  const C = [];
  for (const e of [...bins.values()].sort((a, b) => b[3] - a[3])) {
    if (C.length >= k || e[3] < minN) break;
    const m = [e[0]/e[3], e[1]/e[3], e[2]/e[3]];
    if (C.every(c => cdist(m, 0, c) > minD)) C.push(m);
  }
  if (C.length < 2) return null;
  const px = new Float32Array(solid.length * 3); solid.forEach((i, j) => { px[j*3] = d[i*4]; px[j*3+1] = d[i*4+1]; px[j*3+2] = d[i*4+2]; });
  const cnt = new Array(C.length).fill(0);
  for (let it = 0; it < 6; it++) {
    const acc = C.map(() => [0, 0, 0, 0]);
    for (let j = 0; j < solid.length; j++) {
      let b = 0, bd = Infinity; for (let c = 0; c < C.length; c++) { const dd = cdist(px, j*3, C[c]); if (dd < bd) { bd = dd; b = c; } }
      const a = acc[b]; a[0] += px[j*3]; a[1] += px[j*3+1]; a[2] += px[j*3+2]; a[3]++;
    }
    for (let c = 0; c < C.length; c++) { cnt[c] = acc[c][3]; if (acc[c][3]) C[c] = [acc[c][0]/acc[c][3], acc[c][1]/acc[c][3], acc[c][2]/acc[c][3]]; }
  }
  return C.map((c, i) => ({ c, n: cnt[i] })).filter(o => o.n > 0).sort((a, b) => b.n - a.n).map(o => o.c);
}
let picCache = { key: null }, labCache = {};
export function prepPicture(S) {
  const key = [S.imgVer, S.removeWhite, S.whiteTol, S.ncolors].join('|');
  if (picCache.key === key) return picCache;
  const img = S.img, nw = img.naturalWidth, nh = img.naturalHeight;
  const sc = Math.min(1, 640 / Math.max(nw, nh));   // fine enough that a small, thin color (a gold angel) has solid pixels
  const w = Math.max(1, Math.round(nw*sc)), h = Math.max(1, Math.round(nh*sc));
  const cx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data;
  // crop box: what is left after removing the plain background (always, so a silhouette has no empty margin)
  const dd = new Uint8ClampedArray(d); floodBackground(dd, w, h, S.whiteTol);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dd[(y*w+x)*4+3] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = w-1; y1 = h-1; }
  const src = S.removeWhite ? dd : d;
  let n = 0; for (let i = 0; i < w*h; i++) if (src[i*4+3] >= 128) n++;
  if (n === 0) { picCache = { key, empty: true }; return picCache; }
  const px = new Float32Array(n*3); let j = 0;
  for (let i = 0; i < w*h; i++) if (src[i*4+3] >= 128) { px[j++] = src[i*4]; px[j++] = src[i*4+1]; px[j++] = src[i*4+2]; }
  const centers = flatColors(src, w, h, S.ncolors) || kmeans(px, n, S.ncolors);
  const crop = { sx: Math.max(0, (x0 - 0.5) / sc), sy: Math.max(0, (y0 - 0.5) / sc) };
  crop.sw = Math.min(nw - crop.sx, (x1 - x0 + 2) / sc); crop.sh = Math.min(nh - crop.sy, (y1 - y0 + 2) / sc);
  picCache = { key, centers, crop, aspect: crop.sw / crop.sh, fresh: true };
  return picCache;
}
const FONTS = {
  block: '900 PX "Arial Black", "Segoe UI Black", sans-serif',
  narrow: 'bold PX "Arial Narrow", "Bahnschrift SemiBold Condensed", Impact, sans-serif',
  serif: 'bold PX Georgia, "Times New Roman", serif',
  round: 'bold PX "Arial Rounded MT Bold", "Comic Sans MS", sans-serif',
  script: 'bold PX "Segoe Script", "Brush Script MT", cursive',
};
function fontSpec(S, px) { const f = S.font === 'custom' ? `bold PX "${(S.customFont || 'Arial').replace(/"/g, '')}", sans-serif` : FONTS[S.font]; return f.replace('PX', px + 'px'); }
// "I ♥ ..." artwork in the sticker style: heavy condensed letters with rounded corners, a slab-serif "I" and a red heart
// on top, one or two lines below. Proportions are measured from the reference sticker (cap height = 1):
// "I" 1.28 tall, heart 1.43 x 1.62, 0.1 between rows. Drawn in two exact inks and fed through the picture pipeline
// with a fixed palette (letters, heart); the black outline is the base, cut to the silhouette with a border.
export const LOVE_INK = [[0, 0, 255], [255, 0, 0]];
// Lettering fonts for I ♥ (bundled Latin subsets from Google Fonts, SIL OFL, in vendor/fonts; Impact is a system font).
// stroke: a thin round-joined stroke per font size that softens corners; Impact stands in while a font loads.
export const LOVE_FONTS = {
  blackhan: { label: 'Black Han Sans', css: '400 PX "MM Black Han Sans"', stroke: 0.01 },
  lilita: { label: 'Lilita One', css: '400 PX "MM Lilita One"', stroke: 0.01 },
  londrina: { label: 'Londrina Solid Black', css: '900 PX "MM Londrina Solid"', stroke: 0.01 },
  anton: { label: 'Anton', css: '400 PX "MM Anton"', stroke: 0.025 },
  impact: { label: 'Impact', css: '400 PX Impact, Haettenschweiler', stroke: 0.025 },
};
const loveFont = S => LOVE_FONTS[S.loveFont] || LOVE_FONTS.blackhan;
const loveFontReady = S => typeof document === 'undefined' || document.fonts.check(loveFont(S).css.replace('PX', '100px'));
function heartPath(cx, x, y, w, h) { // heart in the box (x, y, w, h), point at the bottom
  cx.beginPath();
  cx.moveTo(x + w*0.5, y + h);
  cx.bezierCurveTo(x + w*0.3, y + h*0.84, x + w*0.01, y + h*0.6, x, y + h*0.3);
  cx.bezierCurveTo(x - w*0.01, y + h*0.1, x + w*0.14, y, x + w*0.27, y);
  cx.bezierCurveTo(x + w*0.38, y, x + w*0.46, y + h*0.07, x + w*0.5, y + h*0.17);
  cx.bezierCurveTo(x + w*0.54, y + h*0.07, x + w*0.62, y, x + w*0.73, y);
  cx.bezierCurveTo(x + w*0.86, y, x + w*1.01, y + h*0.1, x + w, y + h*0.3);
  cx.bezierCurveTo(x + w*0.99, y + h*0.6, x + w*0.7, y + h*0.84, x + w*0.5, y + h);
  cx.closePath();
}
function slabI(cx, x, y, h) { // slab-serif "I", h tall, 0.58 h wide
  const w = 0.58*h, st = 0.32*h, sh = 0.22*h, sx = x + (w - st)/2;
  cx.fillRect(x, y, w, sh); cx.fillRect(x, y + h - sh, w, sh); cx.fillRect(sx, y, st, h);
}
function roundLayer(cx, w, h, r) { // round every corner: blur the coverage, then cut it at half
  const img = cx.getImageData(0, 0, w, h), d = img.data, a = new Float32Array(w*h), t = new Float32Array(w*h);
  for (let i = 0; i < w*h; i++) a[i] = d[i*4+3] / 255;
  const pass = (src, dst, step, n, len) => { // box blur along rows (step 1) or columns (step w)
    for (let k = 0; k < n; k++) {
      const o = step === 1 ? k*w : k; let s = 0;
      for (let j = -r; j <= r; j++) s += j >= 0 && j < len ? src[o + j*step] : 0;
      for (let j = 0; j < len; j++) {
        dst[o + j*step] = s / (2*r + 1);
        const add = j + r + 1, sub = j - r; if (add < len) s += src[o + add*step]; if (sub >= 0) s -= src[o + sub*step];
      }
    }
  };
  for (let it = 0; it < 2; it++) { pass(a, t, 1, h, w); pass(t, a, w, w, h); }
  for (let i = 0; i < w*h; i++) { const on = a[i] >= 0.5; d[i*4] = LOVE_INK[0][0]; d[i*4+1] = LOVE_INK[0][1]; d[i*4+2] = LOVE_INK[0][2]; d[i*4+3] = on ? 255 : 0; }
  cx.putImageData(img, 0, 0);
}
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
function splitEmoji(s) { // runs of plain text and single emoji (a whole grapheme, so ZWJ sequences and flags stay together)
  const out = [], seg = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].map(x => x.segment) : [...s];
  for (const g of seg) {
    const emoji = EMOJI_RE.test(g);
    if (!emoji && out.length && !out[out.length-1].emoji) out[out.length-1].s += g; else out.push({ s: g, emoji });
  }
  return out;
}
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", "Twemoji Mozilla", sans-serif';
function emojiImg(g, px) { // the emoji in color, cropped to its pixels
  const cv = new OffscreenCanvas(Math.ceil(px * 3), Math.ceil(px * 2)), c = cv.getContext('2d', { willReadFrequently: true });
  c.font = `${px}px ${EMOJI_FONT}`; c.textBaseline = 'middle'; c.fillText(g, px * 0.5, px);
  const d = c.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, x1 = -1, y0 = cv.height, y1 = -1;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y*cv.width + x)*4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 1; }
  return { cv, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
export function prepLove(S) {
  const caps = s => S.loveCaps ? s.toUpperCase() : s;
  const lines = [S.love1, S.love2].map(s => caps((s || '').trim())).filter(Boolean);
  const LF = loveFont(S), ready = loveFontReady(S);
  const key = ['love9', lines.join('\n'), S.loveCaps, S.loveLayout, S.loveFont, ready].join('|');
  if (picCache.key === key) return picCache;
  const px = 220, f = (ready ? LF.css : '400 PX Impact').replace('PX', px + 'px') + ', Impact, "Arial Narrow Bold", sans-serif';
  const lw = (ready ? LF.stroke : 0.025) * px;
  // each line is drawn on its own canvas (thickened, widened, letters spaced so the stroke doesn't close the gaps),
  // then measured from its pixels
  // Emoji are drawn in color on a second canvas, sized to the letters, and turned into the magnet's three colors later.
  let capH = 0;
  const lineImg = s => {
    const B = px * 1.4, cv = new OffscreenCanvas(Math.ceil((s.length + 2) * px * 1.4), Math.ceil(px * 2)), c = cv.getContext('2d', { willReadFrequently: true });
    c.font = f; c.letterSpacing = lw + 'px'; c.fillStyle = c.strokeStyle = '#000'; c.lineJoin = 'round'; c.lineWidth = lw;
    let ce = null, x = px * 0.3;
    for (const run of splitEmoji(s)) {
      if (!run.emoji) { c.fillText(run.s, x, B); if (lw) c.strokeText(run.s, x, B); x += c.measureText(run.s).width; continue; }
      const g = emojiImg(run.s, px), eh = (capH || px * 0.7) * 1.15, ew = g.w * eh / g.h, pad = 0.06 * (capH || px * 0.7);
      if (!ce) ce = new OffscreenCanvas(cv.width, cv.height);
      ce.getContext('2d').drawImage(g.cv, g.x0, g.y0, g.w, g.h, x + pad, B - (capH || px * 0.7) / 2 - eh / 2, ew, eh);
      x += ew + 2 * pad;
    }
    let x0 = cv.width, x1 = -1, y0 = cv.height, y1 = -1;
    for (const k of ce ? [cv, ce] : [cv]) {
      const d = k.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, k.width, k.height).data;
      for (let y = 0; y < k.height; y++) for (let xx = 0; xx < k.width; xx++) if (d[(y*k.width + xx)*4 + 3] > 0) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return { cv, ce, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, asc: B - y0, desc: y1 + 1 - B };
  };
  capH = lineImg('H').asc;
  const Ih = 1.28*capH, Iw = 0.58*Ih, hh = 1.12*Ih, hw = 1.27*Ih, sp = 0.01*Ih, gap = 0.1*capH, wsp = 0.2*capH;
  const met = s => { const t = lineImg(s); return { img: t, w: t.w, a: Math.max(capH, t.asc), d: Math.max(0, t.desc) }; };
  // rows of items: { I }, { heart }, { t: text metrics }; each item has a top (above its row's mid line) and a bottom
  const iItem = { I: true, w: Iw, top: Ih/2, bot: Ih/2 }, hItem = { heart: true, w: hw, top: hh/2 + 0.02*Ih, bot: hh/2 - 0.02*Ih };
  const tItem = s => { const t = met(s); return { t, w: t.w, top: t.a/2 + (t.a - capH)/2, bot: capH/2 + t.d }; };
  const rows = [];
  if (S.loveLayout === 'row' && lines.length) { rows.push([iItem, hItem, tItem(lines[0])]); if (lines[1]) rows.push([tItem(lines[1])]); }
  else { rows.push([iItem, hItem]); lines.forEach(s => rows.push([tItem(s)])); }
  const rowW = r => r.reduce((a, it, i) => a + (i ? (it.t || r[i-1].t ? wsp : sp) : 0) + it.w, 0);
  const rowTop = r => Math.max(...r.map(it => it.top)), rowBot = r => Math.max(...r.map(it => it.bot));
  // rows touch at their letter boxes (the heart's point may dip into the gap, as on the reference)
  const rowTopL = r => Math.max(...r.map(it => it.heart ? Ih/2 : it.top)), rowBotL = r => Math.max(...r.map(it => it.heart ? Ih/2 : it.bot));
  const W = Math.max(...rows.map(rowW));
  const pad = Math.ceil(0.3*capH);
  let H = 0; rows.forEach((r, i) => H += (i ? gap : 0) + rowTopL(r) + rowBotL(r));
  H += Math.max(0, rowBot(rows[rows.length-1]) - rowBotL(rows[rows.length-1])) + Math.max(0, rowTop(rows[0]) - rowTopL(rows[0]));
  const cw = Math.ceil(W + 2*pad), ch = Math.ceil(H + 2*pad);
  const lc = new OffscreenCanvas(cw, ch), lx = lc.getContext('2d', { willReadFrequently: true });
  lx.fillStyle = '#000';
  const ec = new OffscreenCanvas(cw, ch), ex = ec.getContext('2d', { willReadFrequently: true }); let anyEmoji = false;
  const hearts = [];
  let y = pad + Math.max(0, rowTop(rows[0]) - rowTopL(rows[0]));
  for (const r of rows) {
    const mid = y + rowTopL(r); let x = pad + (W - rowW(r)) / 2;
    r.forEach((it, i) => {
      if (i) x += it.t || r[i-1].t ? wsp : sp;
      if (it.I) slabI(lx, x, mid - Ih/2, Ih);
      else if (it.heart) hearts.push([x, mid - hh/2 - 0.02*Ih]);
      else {
        const g = it.t.img; lx.drawImage(g.cv, g.x0, g.y0, g.w, g.h, x, mid + capH/2 - g.asc, g.w, g.h);
        if (g.ce) { ex.drawImage(g.ce, g.x0, g.y0, g.w, g.h, x, mid + capH/2 - g.asc, g.w, g.h); anyEmoji = true; }
      }
      x += it.w;
    });
    y = mid + rowBotL(r) + gap;
  }
  roundLayer(lx, cw, ch, Math.max(1, Math.round(0.03*capH)));
  lx.fillStyle = `rgb(${LOVE_INK[1].join(',')})`;
  for (const [x, yy] of hearts) { heartPath(lx, x, yy, hw, hh); lx.fill(); }
  if (anyEmoji) { // emoji into the three colors: red parts red, dark parts cut away (the black base shows), the rest white
    const L = lx.getImageData(0, 0, cw, ch), E = ex.getImageData(0, 0, cw, ch), l = L.data, e = E.data;
    for (let i = 0; i < l.length; i += 4) {
      if (e[i+3] < 128) continue;
      const r = e[i], g = e[i+1], b = e[i+2], lum = 0.299*r + 0.587*g + 0.114*b;
      const ink = r > 150 && g < 0.5*r && b < 0.6*r ? LOVE_INK[1] : lum < 95 ? null : LOVE_INK[0];   // red, dark, light
      if (!ink) { l[i+3] = 0; continue; }
      l[i] = ink[0]; l[i+1] = ink[1]; l[i+2] = ink[2]; l[i+3] = 255;
    }
    lx.putImageData(L, 0, 0);
  }
  lc.naturalWidth = cw; lc.naturalHeight = ch;
  picCache = { key, img: lc, centers: LOVE_INK.map(c => c.slice()), crop: { sx: 0, sy: 0, sw: cw, sh: ch }, aspect: cw / ch };
  return picCache;
}
export function prepText(S) {
  const lines = S.text.split('\n'); if (!S.text.trim()) return { empty: true };
  const px = 200, lh = px * 1.12;
  const m = new OffscreenCanvas(10, 10).getContext('2d'); m.font = fontSpec(S, px);
  const wmax = Math.max(...lines.map(l => m.measureText(l).width));
  const cw = Math.ceil(wmax + px), ch = Math.ceil(lh * lines.length + px);
  const cv = new OffscreenCanvas(cw, ch), cx = cv.getContext('2d', { willReadFrequently: true });
  cx.font = fontSpec(S, px); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#000';
  lines.forEach((l, i) => cx.fillText(l, cw/2, px/2 + lh*(i + 0.5)));
  const d = cx.getImageData(0, 0, cw, ch).data;
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y*cw+x)*4+3] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { empty: true };
  return { canvas: cv, crop: { sx: x0, sy: y0, sw: x1-x0+1, sh: y1-y0+1 }, aspect: (x1-x0+1)/(y1-y0+1) };
}

// ------------------------------------------------------------------ grid morphology
function dt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q*q) - (f[v[k]] + v[k]*v[k])) / (2*q - 2*v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q*q) - (f[v[k]] + v[k]*v[k])) / (2*q - 2*v[k]); }
    k++; v[k] = q; z[k] = s; z[k+1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k+1] < q) k++; const r = q - v[k]; d[q] = r*r + f[v[k]]; }
}
export function edt(src, w, h) { // squared distance (cells) to the nearest truthy cell
  const INF = 1e10, out = new Float64Array(w*h), n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n+1);
  for (let i = 0; i < w*h; i++) out[i] = src[i] ? 0 : INF;
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = out[y*w+x]; dt1d(f, h, d, v, z); for (let y = 0; y < h; y++) out[y*w+x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = out[y*w+x]; dt1d(f, w, d, v, z); for (let x = 0; x < w; x++) out[y*w+x] = d[x]; }
  return out;
}
function dilate(m, w, h, rc) { if (rc <= 0) return m; const d = edt(m, w, h), r2 = rc*rc, o = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) o[i] = d[i] <= r2 ? 1 : 0; return o; }
function erode(m, w, h, rc) { if (rc <= 0) return m; const inv = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) inv[i] = m[i] ? 0 : 1; const d = edt(inv, w, h), r2 = rc*rc, o = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) o[i] = d[i] > r2 ? 1 : 0; return o; }
function roundMask(m, w, h, rc) { if (rc < 0.5) return m; return dilate(erode(erode(dilate(m, w, h, rc), w, h, rc), w, h, rc), w, h, rc); } // close, then open
export function fillHoles(m, w, h) {
  const out = new Uint8Array(w*h), st = [];
  for (let x = 0; x < w; x++) st.push(x, (h-1)*w + x); for (let y = 0; y < h; y++) st.push(y*w, y*w + w-1);
  while (st.length) { const i = st.pop(); if (out[i] || m[i]) continue; out[i] = 1; const x = i % w, y = (i/w)|0;
    if (x > 0) st.push(i-1); if (x < w-1) st.push(i+1); if (y > 0) st.push(i-w); if (y < h-1) st.push(i+w); }
  for (let i = 0; i < w*h; i++) out[i] = out[i] ? 0 : 1;
  return out;
}
function modeFilter(L, w, h) { // 3x3 majority vote (labels are -1..15)
  const out = new Int16Array(L), cnt = new Int32Array(17);
  for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
    const c0 = L[y*w+x]; cnt.fill(0); let best = c0, bn = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cnt[L[(y+dy)*w + x+dx] + 1]++;
    for (let v = 0; v < 17; v++) if (cnt[v] > bn || (cnt[v] === bn && v - 1 === c0)) { bn = cnt[v]; best = v - 1; }
    if (bn >= 5 && cnt[c0 + 1] <= 3) out[y*w+x] = best;   // 4 of 9 is a square corner: keep it
  }
  return out;
}
function removeIslands(L, w, h, minCells) {
  if (minCells < 2) return;
  const comp = new Int32Array(w*h).fill(-1); let id = 0; const q = [];
  const nb = i => { const x = i % w, y = (i/w)|0; return [x > 0 ? i-1 : -1, x < w-1 ? i+1 : -1, y > 0 ? i-w : -1, y < h-1 ? i+w : -1]; };
  for (let s = 0; s < w*h; s++) {
    if (comp[s] >= 0) continue;
    const lab = L[s]; q.length = 0; q.push(s); comp[s] = id; let touches = false; const cells = [];
    while (q.length) {
      const i = q.pop(); cells.push(i); const x = i % w, y = (i/w)|0;
      if (x === 0 || y === 0 || x === w-1 || y === h-1) touches = true;
      for (const j of nb(i)) if (j >= 0 && comp[j] < 0 && L[j] === lab) { comp[j] = id; q.push(j); }
    }
    if (cells.length < minCells && !(lab < 0 && touches)) {
      const votes = new Map();
      for (const i of cells) for (const j of nb(i)) if (j >= 0 && L[j] !== lab) votes.set(L[j], (votes.get(L[j]) || 0) + 1);
      let best = lab, bn = 0; for (const [v, c] of votes) if (c > bn) { bn = c; best = v; }
      for (const i of cells) L[i] = best;
    }
    id++;
  }
}
function ero3(m, w, h) { const e = new Uint8Array(w*h); for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) { let all = 1; for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!m[(y+dy)*w + x+dx]) { all = 0; break; } e[y*w+x] = all; } return e; }
function dil3(m, w, h) { const o = new Uint8Array(w*h); for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) { let any = 0; for (let dy = -1; dy <= 1 && !any; dy++) for (let dx = -1; dx <= 1; dx++) if (m[(y+dy)*w + x+dx]) { any = 1; break; } o[y*w+x] = any; } return o; }
// Open (drop slivers too thin to print) then close (fill gaps too thin to print): every feature and gap is then
// at least 3 cells wide, so simplified outlines can never touch each other (which would leave open mesh edges).
function openMask(m, w, h) { return ero3(dil3(dil3(ero3(m, w, h), w, h), w, h), w, h); }

function boxMinMax(m, w, h, r, isMax) { // square erosion (min) or dilation (max) of a 0/1 mask, radius r: running sums, any r
  const t = new Uint8Array(w*h), o = new Uint8Array(w*h), full = 2*r + 1;   // outside the grid counts as empty
  for (let y = 0; y < h; y++) { const row = y*w; let sum = 0;
    for (let x = 0; x < Math.min(r, w); x++) sum += m[row + x];
    for (let x = 0; x < w; x++) { if (x + r < w) sum += m[row + x + r]; if (x - r - 1 >= 0) sum -= m[row + x - r - 1]; t[row + x] = isMax ? (sum > 0 ? 1 : 0) : (sum === full ? 1 : 0); } }
  for (let x = 0; x < w; x++) { let sum = 0;
    for (let y = 0; y < Math.min(r, h); y++) sum += t[y*w + x];
    for (let y = 0; y < h; y++) { if (y + r < h) sum += t[(y + r)*w + x]; if (y - r - 1 >= 0) sum -= t[(y - r - 1)*w + x]; o[y*w + x] = isMax ? (sum > 0 ? 1 : 0) : (sum === full ? 1 : 0); } }
  return o;
}
// Thin drawn lines (outlines, stair rails) narrower than the smallest detail T (pixels) would be absorbed into their
// neighbors. Instead each is widened to T around its own center line, so it prints at the nozzle's width without
// getting fatter than needed. A real line is at least 2 pixels wide (a blended edge is about 1) and at least minLen
// pixels long (shorter bits are specks for the cleanup).
function thickenLines(L, w, h, minLen, T) {
  const rd = Math.max(1, Math.floor((T - 1) / 2)), gr = (T - 1) / 2;
  const labels = new Set(L); labels.delete(-1);
  const line = new Int16Array(w*h).fill(-1), depth = new Uint8Array(w*h);
  for (const q of labels) {
    const m = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) m[i] = L[i] === q ? 1 : 0;
    const o = boxMinMax(boxMinMax(m, w, h, rd, false), w, h, rd, true);   // what is at least T wide
    let e = m; for (let k = 1; k <= rd; k++) { e = boxMinMax(e, w, h, 1, false); for (let i = 0; i < w*h; i++) if (e[i]) depth[i] = k; }
    for (let y = 1; y < h-1; y++) for (let x = 1; x < w-1; x++) {
      const i = y*w + x; if (!m[i] || o[i]) continue;
      if ((m[i+1] && m[i+w] && m[i+w+1]) || (m[i-1] && m[i+w] && m[i+w-1]) || (m[i+1] && m[i-w] && m[i-w+1]) || (m[i-1] && m[i-w] && m[i-w-1])) line[i] = q;
    }
  }
  const seen = new Uint8Array(w*h), keep = [];
  for (let s = 0; s < w*h; s++) {
    if (line[s] < 0 || seen[s]) continue;
    const comp = [s]; seen[s] = 1;
    for (let k = 0; k < comp.length; k++) { const i = comp[k], x = i % w;
      for (const j of [i-1, i+1, i-w, i+w, i-w-1, i-w+1, i+w-1, i+w+1]) { if (j < 0 || j >= w*h || seen[j] || line[j] !== line[s] || Math.abs((j % w) - x) > 1) continue; seen[j] = 1; comp.push(j); } }
    if (comp.length >= minLen) keep.push(...comp);
  }
  // grow a disc of diameter T around each center-line pixel (deepest across the line)
  const R = Math.ceil(gr), disc = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx*dx + dy*dy <= (gr + 0.5) ** 2) disc.push(dx, dy);
  const grow = [];
  for (const i of keep) {
    const q = line[i], x = i % w, y = (i / w) | 0, d = depth[i];
    let ridge = true;
    for (const j of [i-1, i+1, i-w, i+w]) if (j >= 0 && j < w*h && line[j] === q && depth[j] > d) { ridge = false; break; }
    if (!ridge) continue;
    for (let k = 0; k < disc.length; k += 2) { const xx = x + disc[k], yy = y + disc[k+1]; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = yy*w + xx; if (L[j] !== -1 && L[j] !== q && line[j] < 0) grow.push(j, q); }
  }
  for (let k = 0; k < grow.length; k += 2) L[grow[k]] = grow[k+1];
}
// Slivers and gaps thinner than the smallest detail (k cells) can't be printed cleanly. Instead of dropping them
// (which let the base color show through), hand each such cell to its neighboring color. -1 inside the base counts
// as a color too.
function absorbThin(L, base, w, h, k = 3) {
  const rk = Math.max(1, Math.floor((k - 1) / 2));
  for (let pass = 0; pass < 2; pass++) {
    const thin = new Uint8Array(w*h), labels = new Set();
    for (let i = 0; i < w*h; i++) if (base[i]) labels.add(L[i]);
    let n = 0;
    for (const q of labels) {
      const m = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) m[i] = base[i] && L[i] === q ? 1 : 0;
      const o = rk === 1 ? dil3(ero3(m, w, h), w, h) : boxMinMax(boxMinMax(m, w, h, rk, false), w, h, rk, true);
      for (let i = 0; i < w*h; i++) if (m[i] && !o[i]) { thin[i] = 1; n++; }
    }
    if (!n) return;
    let todo = []; for (let i = 0; i < w*h; i++) if (thin[i]) todo.push(i);
    for (let it = 0; it < 60 && n; it++) { // grow the surviving colors into the thin cells
      const take = [];
      todo = todo.filter(i => thin[i]);
      for (const i of todo) {
        const x = i % w, y = (i / w) | 0, votes = new Map();
        for (const j of [x > 0 ? i-1 : -1, x < w-1 ? i+1 : -1, y > 0 ? i-w : -1, y < h-1 ? i+w : -1, x > 0 && y > 0 ? i-w-1 : -1, x < w-1 && y > 0 ? i-w+1 : -1, x > 0 && y < h-1 ? i+w-1 : -1, x < w-1 && y < h-1 ? i+w+1 : -1])
          if (j >= 0 && base[j] && !thin[j]) votes.set(L[j], (votes.get(L[j]) || 0) + 1);
        let best = null, bn = 0; for (const [v, c] of votes) if (c > bn) { bn = c; best = v; }
        if (best !== null) take.push(i, best);
      }
      for (let k = 0; k < take.length; k += 2) { L[take[k]] = take[k+1]; thin[take[k]] = 0; n--; }
      if (!take.length) break;
    }
  }
}

// ------------------------------------------------------------------ marching squares -> polygons (mm)
const EDGE_PT = [[.5,0],[1,.5],[.5,1],[0,.5]], CORNER = [[0,0],[1,0],[1,1],[0,1]], CBIT = [8,4,2,1], EDGE_CORNERS = [[0,1],[1,2],[2,3],[3,0]];
const SEGS = {1:[[2,3]],2:[[1,2]],3:[[1,3]],4:[[0,1]],5:[[0,1],[2,3]],6:[[0,2]],7:[[0,3]],8:[[0,3]],9:[[0,2]],10:[[0,3],[1,2]],11:[[0,1]],12:[[1,3]],13:[[1,2]],14:[[2,3]]};
const CASES = {};
for (const c in SEGS) CASES[c] = SEGS[c].map(([a, b]) => {
  const ins = [...EDGE_CORNERS[a], ...EDGE_CORNERS[b]].find(k => c & CBIT[k]);
  const A = EDGE_PT[a], B = EDGE_PT[b], P = CORNER[ins];
  return (B[0]-A[0])*(P[1]-A[1]) - (B[1]-A[1])*(P[0]-A[0]) > 0 ? [a, b] : [b, a];
});
// Contours of a field (values 0..1 at cell centers) at level 0.5. Crossing points are interpolated along each grid
// edge, so outlines are smooth instead of stair-stepped; a crossing belongs to the edge, so two colors that share a
// boundary (their fields add up to 1 there) get exactly the same points.
function traceRings(F, w, h) {
  const W2 = w + 2, next = new Int32Array(W2*(h+2)*2).fill(-1);
  const val = (x, y) => (x >= 0 && y >= 0 && x < w && y < h) ? F[y*w+x] : 0;
  const at = (x, y) => val(x, y) >= 0.5 ? 1 : 0;
  const lerp = (a, b) => Math.min(0.98, Math.max(0.02, (0.5 - a) / (b - a)));
  const key = (cx, cy, t) => ((cy+1)*W2 + (cx+1))*2 + t;
  const ek = (x, y, e) => e === 0 ? key(x, y, 0) : e === 2 ? key(x, y+1, 0) : e === 3 ? key(x, y, 1) : key(x+1, y, 1);
  const starts = [];
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const c = at(x,y)*8 + at(x+1,y)*4 + at(x+1,y+1)*2 + at(x,y+1);
    if (c === 0 || c === 15) continue;
    for (const [a, b] of CASES[c]) { const s = ek(x, y, a); next[s] = ek(x, y, b); starts.push(s); }
  }
  const pt = k => { const t = k & 1, r = k >> 1, cx = r % W2 - 1, cy = ((r / W2) | 0) - 1;
    return t ? [cx, cy + lerp(val(cx, cy), val(cx, cy+1))] : [cx + lerp(val(cx, cy), val(cx+1, cy)), cy]; };
  const rings = [];
  for (const s of starts) {
    if (next[s] < 0) continue;
    const ring = []; let k = s;
    while (k >= 0 && next[k] >= 0) { ring.push(pt(k)); const n = next[k]; next[k] = -1; k = n; }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}
export function area(r) { let a = 0; for (let i = 0, j = r.length-1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; }
function dpOpen(pts, tol) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length-1] = 1; const st = [[0, pts.length-1]];
  while (st.length) {
    const [a, b] = st.pop(); const A = pts[a], B = pts[b]; const dx = B[0]-A[0], dy = B[1]-A[1], L = Math.hypot(dx, dy) || 1e-9;
    let md = -1, mi = -1;
    for (let i = a+1; i < b; i++) { const d = Math.abs(dy*(pts[i][0]-A[0]) - dx*(pts[i][1]-A[1])) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function simplifyRing(r, tol) {
  if (r.length < 8) return r;
  let far = 0, fd = -1; for (let i = 1; i < r.length; i++) { const d = (r[i][0]-r[0][0])**2 + (r[i][1]-r[0][1])**2; if (d > fd) { fd = d; far = i; } }
  const a = dpOpen(r.slice(0, far+1), tol), b = dpOpen(r.slice(far).concat([r[0]]), tol);
  return a.concat(b.slice(1, -1));
}
function cleanRing(r) { // drop near-duplicate and collinear points (they make zero-area triangles)
  let changed = true;
  while (changed && r.length > 3) {
    changed = false; const o = [];
    for (let i = 0; i < r.length; i++) {
      const a = o.length ? o[o.length-1] : r[r.length-1], b = r[i], c = r[(i+1) % r.length];
      const dx = c[0]-a[0], dy = c[1]-a[1], L = Math.hypot(dx, dy);
      const dev = L > 1e-9 ? Math.abs(dx*(b[1]-a[1]) - dy*(b[0]-a[0])) / L : 0;
      if (Math.hypot(b[0]-a[0], b[1]-a[1]) < 2e-3 || dev < 2e-4) { changed = true; continue; }
      o.push(b);
    }
    r = o;
  }
  return r;
}
export function inPoly(p, r) { let c = false; for (let i = 0, j = r.length-1; i < r.length; j = i++) { if (((r[i][1] > p[1]) !== (r[j][1] > p[1])) && (p[0] < (r[j][0]-r[i][0]) * (p[1]-r[i][1]) / (r[j][1]-r[i][1]) + r[i][0])) c = !c; } return c; }
function blur121(m, w, h) { // 3x3 binomial blur of a 0/1 mask
  const t = new Float32Array(w*h), o = new Float32Array(w*h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y*w+x; t[i] = (2*m[i] + (x > 0 ? m[i-1] : 0) + (x < w-1 ? m[i+1] : 0)) / 4; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y*w+x; o[i] = (2*t[i] + (y > 0 ? t[i-w] : 0) + (y < h-1 ? t[i+w] : 0)) / 4; }
  return o;
}
function maskToPolys(mask, G, smooth, tol = 0.2) {
  const { w, h, cell } = G;
  if (!smooth) mask = openMask(mask, w, h);
  let rings = traceRings(blur121(mask, w, h), w, h).map(r => {
    const s = (tol > 0 ? simplifyRing(r, tol) : r).map(([x, y]) => [(x + 0.5 - w/2) * cell, -(y + 0.5 - h/2) * cell]);
    return cleanRing(s);
  }).filter(r => r.length >= 3 && Math.abs(area(r)) > cell*cell*1.5);
  if (!rings.length) return [];
  const big = rings.reduce((a, b) => Math.abs(area(b)) > Math.abs(area(a)) ? b : a);
  const outerSign = Math.sign(area(big)), outers = [], holes = [];
  for (const r of rings) { const a = area(r); if (Math.sign(a) === outerSign) outers.push({ r: a > 0 ? r : r.reverse(), a: Math.abs(a), holes: [] }); else holes.push(a < 0 ? r : r.reverse()); }
  for (const o of outers) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of o.r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } o.bb = [x0, y0, x1, y1]; }
  for (const hr of holes) {
    const p = hr[0]; let best = null;
    for (const o of outers) { if (p[0] < o.bb[0] || p[0] > o.bb[2] || p[1] < o.bb[1] || p[1] > o.bb[3]) continue; if ((!best || o.a < best.a) && inPoly(p, o.r)) best = o; }
    if (best) best.holes.push(hr);
  }
  return outers.map(o => ({ outer: o.r, holes: o.holes }));
}

// ------------------------------------------------------------------ meshes
export class Mesh {
  constructor() { this.v = []; this.f = []; this.map = new Map(); }
  vi(x, y, z) { const k = x.toFixed(4) + ',' + y.toFixed(4) + ',' + z.toFixed(4); let i = this.map.get(k); if (i === undefined) { i = this.v.length / 3; this.v.push(x, y, z); this.map.set(k, i); } return i; }
  tri(a, b, c) { if (a !== b && b !== c && a !== c) this.f.push(a, b, c); }
}
function cap(M, outer, holes, z, up) {
  const pts = outer.concat(...holes);
  const tris = THREE.ShapeUtils.triangulateShape(outer.map(p => new THREE.Vector2(p[0], p[1])), holes.map(hh => hh.map(p => new THREE.Vector2(p[0], p[1]))));
  let tot = 0; // earcut winds every triangle the same way; orient them all at once
  for (const [a, b, c] of tris) { const A = pts[a], B = pts[b], C = pts[c]; tot += (B[0]-A[0])*(C[1]-A[1]) - (B[1]-A[1])*(C[0]-A[0]); }
  const keep = (tot > 0) === up;
  for (const [a, b, c] of fixTJunctions(tris, pts, outer, holes)) {
    const ia = M.vi(pts[a][0], pts[a][1], z), ib = M.vi(pts[b][0], pts[b][1], z), ic = M.vi(pts[c][0], pts[c][1], z);
    if (keep) M.tri(ia, ib, ic); else M.tri(ia, ic, ib);
  }
}
// earcut can draw a diagonal straight through a vertex that lies exactly on it (collinear outline points), leaving a
// T-junction: an open edge in the mesh. Find triangle edges that are neither an outline edge nor shared, and split
// the triangle at any outline vertex lying on such an edge.
function fixTJunctions(tris, pts, outer, holes) {
  const key = (a, b) => a * 1048576 + b, E = new Set();
  for (const [a, b, c] of tris) { E.add(key(a, b)); E.add(key(b, c)); E.add(key(c, a)); }
  const ring = new Set(); let off = 0;
  for (const r of [outer, ...holes]) { for (let i = 0; i < r.length; i++) { const a = off + i, b = off + (i + 1) % r.length; ring.add(key(a, b)); ring.add(key(b, a)); } off += r.length; }
  const open = (a, b) => !ring.has(key(a, b)) && !E.has(key(b, a));
  if (!tris.some(([a, b, c]) => open(a, b) || open(b, c) || open(c, a))) return tris;
  const on = (a, b) => { // vertices strictly inside segment a-b
    const A = pts[a], B = pts[b], dx = B[0]-A[0], dy = B[1]-A[1], L2 = dx*dx + dy*dy; if (!L2) return -1;
    let best = -1, bt = 2;
    for (let i = 0; i < pts.length; i++) {
      if (i === a || i === b) continue; const P = pts[i], t = ((P[0]-A[0])*dx + (P[1]-A[1])*dy) / L2;
      if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      if (Math.abs(dx*(P[1]-A[1]) - dy*(P[0]-A[0])) / Math.sqrt(L2) < 1e-5 && t < bt) { bt = t; best = i; }
    }
    return best;
  };
  const out = [], split = (a, b, c, d = 0) => {
    if (d < 64) for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) {
      if (!open(p, q)) continue; const m = on(p, q); if (m >= 0) { split(p, m, r, d+1); split(m, q, r, d+1); return; }
    }
    out.push([a, b, c]);
  };
  for (const [a, b, c] of tris) split(a, b, c);
  return out;
}
function walls(M, ring, z0, z1) { // ring CCW for outer, CW for hole: normals point away from material
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i+1) % ring.length];
    const a0 = M.vi(a[0], a[1], z0), b0 = M.vi(b[0], b[1], z0), b1 = M.vi(b[0], b[1], z1), a1 = M.vi(a[0], a[1], z1);
    M.tri(a0, b0, b1); M.tri(a0, b1, a1);
  }
}
export function prism(M, polys, z0, z1) { for (const p of polys) { cap(M, p.outer, p.holes, z1, true); cap(M, p.outer, p.holes, z0, false); walls(M, p.outer, z0, z1); p.holes.forEach(hh => walls(M, hh, z0, z1)); } }
export function circleRing(cx, cy, r, n = 64, cw = false) { const o = []; for (let i = 0; i < n; i++) { const t = (cw ? -1 : 1) * i / n * Math.PI * 2; o.push([cx + r*Math.cos(t), cy + r*Math.sin(t)]); } return o; }
export function basePrism(M, polys, T, pockets, pd, eng = null) {
  for (const p of polys) {
    const mine = pockets.filter(k => inPoly([k.x, k.y], p.outer)).map(k => circleRing(k.x, k.y, k.r, 64, true));
    // engraved back stamp: regions cut eng.depth into the back; their own holes (letter counters) stay at z 0
    const E = eng ? eng.polys.filter(q => inPoly(q.outer[0], p.outer)) : [];
    const islands = E.flatMap(q => q.holes), inIsland = q => islands.some(hh => inPoly(q.outer[0], hh));
    cap(M, p.outer, p.holes, T, true);
    cap(M, p.outer, p.holes.concat(mine, E.filter(q => !inIsland(q)).map(q => q.outer)), 0, false);
    walls(M, p.outer, 0, T); p.holes.forEach(hh => walls(M, hh, 0, T));
    for (const ring of mine) { walls(M, ring, 0, pd); cap(M, ring.slice().reverse(), [], pd, false); }
    for (const hh of islands) cap(M, hh.slice().reverse(), E.filter(q => inPoly(q.outer[0], hh)).map(q => q.outer), 0, false);
    for (const q of E) { for (const r of [q.outer, ...q.holes]) walls(M, r.slice().reverse(), 0, eng.depth); cap(M, q.outer, q.holes, eng.depth, false); }
  }
}

export function isClosed(M) { // every edge used exactly once in each direction
  const e = new Set(); const f = M.f;
  for (let t = 0; t < f.length; t += 3) for (let k = 0; k < 3; k++) { const key = f[t+k] * 4194304 + f[t + (k+1) % 3]; if (e.has(key)) return false; e.add(key); }
  for (const key of e) { const a = Math.floor(key / 4194304), b = key % 4194304; if (!e.has(b * 4194304 + a)) return false; }
  return true;
}
// Build a mesh from a mask; if simplifying the outline made it invalid (rare: a thin bent shape whose simplified
// halves cross), rebuild from the exact traced outline, which is always valid.
function solid(mask, G, smooth, build) {
  let polys = maskToPolys(mask, G, smooth), M = new Mesh(); if (!polys.length) return null; build(M, polys);
  if (!isClosed(M)) { polys = maskToPolys(mask, G, false, 0); M = new Mesh(); build(M, polys); }
  return { M, polys };
}

// ------------------------------------------------------------------ the model
export function palette(S) {
  if (S.mode === 'text') return S.textColors.slice(0, S.bands + 1).map((hex, i) => ({ hex, raised: true, name: i ? 'Band ' + i : 'Letters' }));
  if (S.mode === 'love') return S.loveColors.map((hex, i) => ({ hex, raised: true, name: i ? 'Heart' : 'Letters' }));
  const P = picCache.centers || [];
  return P.map((c, i) => { const e = S.picEdits[i] || {}; return { hex: e.hex || rgb2hex(c), raised: e.raised !== false, name: 'Color ' + (i+1), auto: rgb2hex(c) }; });
}
function fitInShape(poly, H, a, e, b, size) { // biggest art (height k) whose box + border fits inside the outline
  const fits = (k, cy) => {
    const hx = (a*k + 2*e) / 2 + b, hy = (k + 2*e) / 2 + b, n = 24;
    for (let i = 0; i <= n; i++) { const t = -1 + 2*i/n;
      for (const p of [[t*hx, cy + hy], [t*hx, cy - hy], [hx, cy + t*hy], [-hx, cy + t*hy]]) if (!inPoly(p, poly)) return false; }
    return true;
  };
  let best = { k: 0, cy: 0 };
  for (let j = -4; j <= 4; j++) {
    const cy = j * 0.04 * H; let lo = 0, hi = size;
    if (!fits(1e-3, cy)) continue;
    for (let it = 0; it < 28; it++) { const m = (lo + hi) / 2; if (fits(m, cy)) lo = m; else hi = m; }
    if (lo > best.k * 1.01) best = { k: lo, cy };
  }
  return best;
}
// Nearest palette color, but a pixel that lies on the line between two palette colors (an anti-aliased edge between
// them) goes to the nearer of those two instead of to some third color that happens to be closest.
function blendAwareNearest(C) {
  const K = C.length, sw = [Math.SQRT2, 2, Math.sqrt(3)], P = C.map(c => c.map((v, i) => v * sw[i]));
  return (a, i) => {
    const p = [a[i] * sw[0], a[i+1] * sw[1], a[i+2] * sw[2]];
    let bi = 0, bd = Infinity; const dist = new Array(K);
    for (let q = 0; q < K; q++) { const d = (p[0]-P[q][0])**2 + (p[1]-P[q][1])**2 + (p[2]-P[q][2])**2; dist[q] = d; if (d < bd) { bd = d; bi = q; } }
    if (bd < 1500) return bi;                                    // within ~13 levels of a palette color: a real pixel of it
    let best = -1, bb = bd * 0.25;                               // blend must explain it 2x better (in distance)
    for (let A = 0; A < K; A++) for (let B = A + 1; B < K; B++) {
      if (A === bi || B === bi) continue;
      const u = [P[B][0]-P[A][0], P[B][1]-P[A][1], P[B][2]-P[A][2]], v = [p[0]-P[A][0], p[1]-P[A][1], p[2]-P[A][2]];
      const uu = u[0]*u[0] + u[1]*u[1] + u[2]*u[2]; if (!uu) continue;
      const t = (u[0]*v[0] + u[1]*v[1] + u[2]*v[2]) / uu; if (t < 0.1 || t > 0.9) continue;
      const d = (v[0]-t*u[0])**2 + (v[1]-t*u[1])**2 + (v[2]-t*u[2])**2;
      if (d < bb) { bb = d; best = dist[A] < dist[B] ? A : B; }
    }
    return best >= 0 ? best : bi;
  };
}
// ------------------------------------------------------------------ back stamp (maker's mark engraved on the back)
// The mark is a logo plus a line of text, cut STAMP.depth deep into the back, placed in the biggest clear spot near the
// middle (away from the edge and the magnet pockets). It reads correctly when the magnet is turned over sideways.
// To use your own logo, change drawLogo(): it draws into a 100 x 100 box, y pointing down.
export const STAMP = { depth: 0.4, margin: 1.2, minH: 3.5, maxH: 5.5, font: 'bold 96px Arial, Helvetica, sans-serif' };
function drawLogo(cx) { // the WWIU arrow mark: seven triangles in a 200-unit square, drawn at half scale
  const T = [[50,50,100,0,150,50],[0,100,50,50,50,100],[150,50,200,100,150,100],[0,100,50,150,0,150],[200,100,200,150,150,150],[50,150,100,200,50,200],[150,150,150,200,100,200]];
  cx.beginPath(); for (const t of T) { cx.moveTo(t[0]/2, t[1]/2); cx.lineTo(t[2]/2, t[3]/2); cx.lineTo(t[4]/2, t[5]/2); cx.closePath(); } cx.fill();
}
function makeStamp(S, base, G, pockets, W, H) {
  const { w, h, cell } = G, txt = String(S.stampText || '').trim().slice(0, 24), logo = !!S.stampLogo;
  if (!txt && !logo) return null;
  const mc = new OffscreenCanvas(8, 8).getContext('2d'); mc.font = STAMP.font;
  const tm = txt ? mc.measureText(txt) : null, tl = tm ? tm.actualBoundingBoxLeft : 0, tw = tm ? tm.actualBoundingBoxLeft + tm.actualBoundingBoxRight : 0;
  const lw = logo ? 100 : 0, gap = logo && txt ? 22 : 0, U = lw + gap + tw, A = U / 100; // design units: 100 tall
  // cells the stamp may cover: inside the base by the margin, and clear of every pocket by the margin
  const inv = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) inv[i] = base[i] ? 0 : 1;
  const d = edt(inv, w, h), mc2 = (STAMP.margin / cell) ** 2, blocked = new Uint8Array(w*h);
  for (let i = 0; i < w*h; i++) {
    if (d[i] < mc2) { blocked[i] = 1; continue; }
    const x = ((i % w) + 0.5 - w/2) * cell, y = -(((i / w) | 0) + 0.5 - h/2) * cell;
    for (const p of pockets) if (Math.hypot(x - p.x, y - p.y) < p.r + STAMP.margin) { blocked[i] = 1; break; }
  }
  const W1 = w + 1, I = new Int32Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) I[(y+1)*W1 + x+1] = blocked[y*w+x] + I[y*W1 + x+1] + I[(y+1)*W1 + x] - I[y*W1 + x];
  const hMax = Math.min(STAMP.maxH, Math.max(STAMP.minH, 0.08 * Math.max(W, H))), step = Math.max(1, Math.round(0.5 / cell));
  let at = null;
  for (let hs = hMax; hs >= STAMP.minH - 1e-9 && !at; hs -= 0.25) {
    if (A * hs > 0.75 * W) continue;
    const rw = Math.ceil(A * hs / cell), rh = Math.ceil(hs / cell); let bs = Infinity;
    for (let y0 = 0; y0 + rh <= h; y0 += step) for (let x0 = 0; x0 + rw <= w; x0 += step) {
      if (I[(y0+rh)*W1 + x0+rw] - I[y0*W1 + x0+rw] - I[(y0+rh)*W1 + x0] + I[y0*W1 + x0]) continue;
      const cx = (x0 + rw/2 - w/2) * cell, cy = -(y0 + rh/2 - h/2) * cell, sc = 2 * Math.abs(cx) + Math.abs(cy);
      if (sc < bs) { bs = sc; at = { cx, cy, hs }; }
    }
  }
  if (!at) return null;
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }), k = at.hs / 100 / cell;
  c.setTransform(-k, 0, 0, k, at.cx / cell + w/2, -at.cy / cell + h/2); // mirrored in x: the back is seen from behind
  c.translate(-U/2, -50); c.fillStyle = '#000';
  if (logo) drawLogo(c);
  if (txt) { c.font = STAMP.font; c.fillText(txt, lw + gap + tl, 50 + (tm.actualBoundingBoxAscent - tm.actualBoundingBoxDescent) / 2); }
  const px = c.getImageData(0, 0, w, h).data, E = new Uint8Array(w*h);
  for (let i = 0; i < w*h; i++) E[i] = px[i*4+3] >= 128 && !blocked[i] ? 1 : 0;
  return { mask: E, ...at };
}

export function compute(S) {
  const msgs = [];
  let src;
  if (S.mode === 'picture') { if (!S.img) return null; src = prepPicture(S); if (src.empty) return { msgs: [['bad', 'Nothing is left of the picture after removing the background. Lower the white tolerance or turn removal off.']] }; }
  else if (S.mode === 'love') src = prepLove(S);
  else { src = prepText(S); if (src.empty) return null; }
  const isPic = S.mode !== 'text', IMG = src.img || S.img;   // "I ♥" art goes through the picture path
  if (S.mode === 'picture' && src.fresh) { // new picture or color count: forget edits; a near-white color becomes the base
    src.fresh = false; S.picEdits = [];
    const p0 = palette(S), wi = p0.findIndex(p => { const [r,g,bb] = hex2rgb(p.hex); return r > 225 && g > 225 && bb > 225; });
    S.baseIdx = wi >= 0 && p0.length > 1 ? wi : -1;
  }
  const pal = palette(S);
  const b = Math.max(0, S.border), size = Math.max(10, S.size), a = src.aspect;
  const e = S.mode === 'text' ? S.bands * S.bandWidth : 0;   // text bands add e on every side of the letters
  const box = k => [a*k + 2*e, k + 2*e];
  let k, W, H, outline = null, artCy = 0;
  if (S.shape === 'silhouette' || S.shape === 'rect') {
    const L = size - 2*b; k = Math.min((L - 2*e) / a, L - 2*e);
    if (S.shape === 'rect') k *= S.artScale / 100;
    const [bw, bh] = box(Math.min((L - 2*e) / a, L - 2*e)); W = bw + 2*b; H = bh + 2*b;
    if (S.shape === 'rect') {
      const minH = S.magDia + S.extra + 2*1.2 + 1;   // a wide, short card still gets room for the magnet pocket
      if (H < minH) H = minH; if (W < minH) W = minH;
      outline = [[-W/2, -H/2], [W/2, -H/2], [W/2, H/2], [-W/2, H/2]];
    }
  } else if (S.shape === 'oval') {
    const L = size / Math.SQRT2 - 2*b; const k0 = Math.min((L - 2*e) / a, L - 2*e); const [bw, bh] = box(k0);
    W = Math.SQRT2 * (bw + 2*b); H = Math.SQRT2 * (bh + 2*b); k = k0 * S.artScale / 100;
    outline = circleRing(0, 0, 1, 160).map(([x, y]) => [x * W/2, y * H/2]);
  } else {
    const o = shapeOutline(S.shape, size); outline = o.pts; W = o.W; H = o.H;
    const fit = fitInShape(outline, H, a, e, b, size); k = fit.k * S.artScale / 100; artCy = fit.cy;
  }
  if (!(k * Math.min(a, 1) >= 3)) return { msgs: [['bad', 'There is no room for the artwork: make the magnet bigger, or the border' + (e ? ' or outline bands' : '') + ' smaller.']] };
  const [aw, ah] = box(k);
  const roundR = Math.max(0, S.round);
  // Grid fineness follows the smallest detail: 5 cells across minF, so edges sit within a fifth of a line width and
  // corners and line ends stay sharp. Features and gaps thinner than minF are widened or absorbed.
  const minF = Math.min(2, Math.max(0.2, S.minFeature || 0.4));
  const cell = Math.max(Math.max(W, H) / 1400, minF / 5);
  const pad = Math.ceil(roundR / cell) + 4;
  const w = Math.ceil(W / cell) + 2*pad, h = Math.ceil(H / cell) + 2*pad, G = { w, h, cell };
  const toPx = (x, y) => [x / cell + w/2, -y / cell + h/2];
  // raster the artwork onto the grid
  const lw = (aw - 2*e) / cell, lh = (ah - 2*e) / cell, c = src.crop;
  const [acx, acy] = toPx(0, artCy);
  let L, sil = null;
  // Reading the picture into colors is the slow part and doesn't depend on the shape's corners, the magnets or the
  // filament colors, so it is kept while only those change.
  const labKey = [w, h, cell, c.sx, c.sy, c.sw, c.sh, acx, acy, lw, lh, S.removeWhite, S.whiteTol, S.speck, minF, S.keepLines !== false].join();
  if (isPic && labCache.img === IMG && labCache.C === picCache.centers && labCache.key === labKey) {
    L = new Int16Array(labCache.L); sil = labCache.sil;
  } else {
  const cx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
  cx.drawImage(S.mode === 'text' ? src.canvas : IMG, c.sx, c.sy, c.sw, c.sh, acx - lw/2, acy - lh/2, lw, lh);
  const d = cx.getImageData(0, 0, w, h).data;
  if (isPic) { const dd = new Uint8ClampedArray(d); floodBackground(dd, w, h, S.whiteTol); sil = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) sil[i] = dd[i*4+3] >= 128 ? 1 : 0;
    if (S.removeWhite) d.set(dd); }
  L = new Int16Array(w*h).fill(-1);
  if (isPic) {
    // Label at up to 3x the grid resolution, then each cell takes the majority: blended edge pixels (anti-aliasing,
    // e.g. orange text on dark green reading as red) are outvoted instead of becoming speckles of a third color.
    // Sampled at (at least) the picture's own detail, so a 3-pixel line is still a line before it is judged.
    const C = picCache.centers, f = Math.max(1, Math.min(3, Math.ceil(c.sw / lw - 0.15)));
    let sd = d;
    if (f > 1) {
      const fx = new OffscreenCanvas(w*f, h*f).getContext('2d', { willReadFrequently: true });
      fx.imageSmoothingEnabled = true; fx.imageSmoothingQuality = 'high';
      fx.drawImage(IMG, c.sx, c.sy, c.sw, c.sh, (acx - lw/2) * f, (acy - lh/2) * f, lw * f, lh * f);
      sd = fx.getImageData(0, 0, w*f, h*f).data;
      if (S.removeWhite) floodBackground(sd, w*f, h*f, S.whiteTol);
    }
    const W2 = w*f, H2 = h*f, cnt = new Int32Array(C.length + 1), nearest = blendAwareNearest(C);
    const Lf = new Int16Array(W2*H2);
    for (let j = 0; j < W2*H2; j++) Lf[j] = sd[j*4+3] < 128 ? -1 : nearest(sd, j*4);
    // thin lines are widened to the smallest detail here, at full detail, so the vote below keeps them
    if (S.keepLines !== false) thickenLines(Lf, W2, H2, Math.max(6, Math.round(f / cell)), Math.max(3, Math.round(f * minF / cell)));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      cnt.fill(0);
      for (let sy = 0; sy < f; sy++) for (let sx = 0; sx < f; sx++) cnt[Lf[(y*f + sy) * W2 + x*f + sx] + 1]++;
      let best = 0; for (let q = 1; q <= C.length; q++) if (cnt[q] > cnt[best]) best = q;
      L[y*w+x] = best - 1;
    }
    L = modeFilter(L, w, h);
    removeIslands(L, w, h, Math.PI * (S.speck/2)**2 / (cell*cell));
    labCache = { img: IMG, C: picCache.centers, key: labKey, L: new Int16Array(L), sil };
  } else {
    for (let i = 0; i < w*h; i++) if (d[i*4+3] >= 128) L[i] = 0;
    if (S.bands > 0) {
      const dist = edt(L.map(v => v >= 0 ? 1 : 0), w, h);
      for (let i = 0; i < w*h; i++) if (L[i] < 0) { const mm = Math.sqrt(dist[i]) * cell; if (mm <= e + 1e-6) L[i] = Math.min(S.bands, Math.max(1, Math.ceil((mm - 1e-6) / S.bandWidth))); }
    }
    sil = L.map(v => v >= 0 ? 1 : 0);
  }
  }
  // outside shape
  let base;
  if (S.shape === 'silhouette') {
    const filled = fillHoles(sil, w, h);
    for (let i = 0; i < w*h; i++) if (!filled[i]) L[i] = -1;          // the picture's own background never prints
    base = dilate(filled, w, h, b / cell);
  } else {
    const sc = new OffscreenCanvas(w, h), sx = sc.getContext('2d', { willReadFrequently: true });
    sx.beginPath(); outline.forEach(([x, y], i) => { const [px, py] = toPx(x, y); i ? sx.lineTo(px, py) : sx.moveTo(px, py); }); sx.closePath(); sx.fillStyle = '#000'; sx.fill();
    const sd = sx.getImageData(0, 0, w, h).data; base = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) base[i] = sd[i*4+3] >= 128 ? 1 : 0;
  }
  base = fillHoles(roundMask(base, w, h, roundR / cell), w, h);
  for (let i = 0; i < w*h; i++) if (!base[i]) L[i] = -1;
  absorbThin(L, base, w, h, Math.max(3, Math.round(minF / cell)));
  // layers
  const baseIdx = S.mode === 'picture' ? S.baseIdx : -1;
  const raisedIdx = pal.map((p, i) => p.raised && i !== baseIdx);
  const areaOf = pal.map(() => 0); for (let i = 0; i < w*h; i++) if (L[i] >= 0) areaOf[L[i]]++;
  let basePolys = maskToPolys(base, G, true);
  if (!basePolys.length) return { msgs: [['bad', 'The magnet came out empty.']] };
  if (basePolys.length > 1) msgs.push(['warn', `The magnet is in ${basePolys.length} separate pieces. Add a border or more corner rounding, or pick a closed shape.`]);
  const flat = S.top === 'flat', hgt = Math.max(0.1, S.raised);
  const T = flat ? S.thick - hgt : S.thick;
  if (T < 1) msgs.push(['bad', 'The base is thinner than 1 mm; make it thicker.']);
  const baseHex = baseIdx >= 0 ? pal[baseIdx].hex : S.baseHex;
  const R = (S.magDia + S.extra) / 2, pd = S.pocketDepth;
  if (!S.pockets) S.pockets = autoPockets(1, base, G, R);
  const pockets = S.pockets.map(p => ({ ...p, r: R, ok: pocketOk(p, R, basePolys) }));
  pockets.forEach((p, i) => { for (let j = 0; j < i; j++) if (Math.hypot(p.x - pockets[j].x, p.y - pockets[j].y) < 2*R + 1) p.ok = pockets[j].ok = false; });
  if (pd > T - 0.6) { msgs.push(['bad', `A ${pd.toFixed(1)} mm pocket leaves less than 0.6 mm over the magnet (base is ${T.toFixed(1)} mm). Make the base thicker or the pocket shallower.`]); pockets.forEach(p => p.ok = false); }
  const bad = pockets.filter(p => !p.ok).length;
  if (bad) msgs.push(['bad', `${bad} magnet pocket${bad > 1 ? 's don’t' : ' doesn’t'} fit (red in step 4) and ${bad > 1 ? 'are' : 'is'} left out of the files.`]);
  if (!pockets.length) msgs.push(['warn', 'No magnet pockets. Add one in step 4, or glue the magnet on the back.']);
  const parts = [];
  const okp = pockets.filter(p => p.ok);
  let stamp = null, eng = null;
  if (S.stamp) {
    stamp = makeStamp(S, base, G, okp, W, H);
    if (stamp && STAMP.depth > T - 0.6) stamp = null;
    if (stamp) eng = { polys: maskToPolys(stamp.mask, G, false), depth: STAMP.depth };
    else msgs.push(['info', 'There is no clear spot on the back for the maker’s mark, so it is left off. A bigger magnet or fewer pockets makes room.']);
  }
  let MB = new Mesh(); basePrism(MB, basePolys, T, okp, pd, eng);
  if (!isClosed(MB)) {
    basePolys = maskToPolys(base, G, false, 0); if (eng) eng.polys = maskToPolys(stamp.mask, G, false, 0);
    MB = new Mesh(); basePrism(MB, basePolys, T, okp, pd, eng);
    if (!isClosed(MB) && eng) { eng = stamp = null; MB = new Mesh(); basePrism(MB, basePolys, T, okp, pd); msgs.push(['warn', 'The maker’s mark could not be cut cleanly here and is left off.']); }
  }
  parts.push({ name: 'Base', hex: baseHex, mesh: MB });
  if (flat) {
    const fill = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) fill[i] = base[i] && !(L[i] >= 0 && raisedIdx[L[i]]) ? 1 : 0;
    const r = solid(fill, G, false, (M, polys) => prism(M, polys, T, T + hgt));
    if (r) parts.push({ name: 'Base top', hex: baseHex, mesh: r.M, sameAsBase: true });
  }
  pal.forEach((p, q) => {
    if (!raisedIdx[q] || !areaOf[q]) return;
    const m = new Uint8Array(w*h); for (let i = 0; i < w*h; i++) m[i] = L[i] === q ? 1 : 0;
    const r = solid(m, G, false, (M, polys) => prism(M, polys, T, T + hgt)); if (!r) return;
    parts.push({ name: p.name, hex: p.hex, mesh: r.M });
  });
  const slots = [];
  for (const p of parts) { let s = slots.findIndex(x => x.toLowerCase() === p.hex.toLowerCase()); if (s < 0) { slots.push(p.hex); s = slots.length - 1; } p.slot = s + 1; }
  if (minF < 0.4) msgs.push(['info', `Details down to ${minF.toFixed(2)} mm are kept. A 0.4 mm nozzle draws lines about 0.4 mm wide, so anything thinner may print blobby or drop out.`]);
  if (slots.length > 4) msgs.push(['info', `${slots.length} filaments: more than one 4-slot AMS holds.`]);
  return { G, L, W, H, T, z1: T + hgt, parts, pockets, stamp: stamp && stamp.mask, base, pal, areaOf, baseIdx, slots, msgs, totalZ: flat ? S.thick : T + hgt };
}
function pocketOk(p, r, polys) {
  const wall = 1.2, outer = polys.find(q => inPoly([p.x, p.y], q.outer)); if (!outer) return false;
  for (let i = 0; i < 48; i++) { const t = i / 48 * Math.PI * 2, q = [p.x + (r + wall) * Math.cos(t), p.y + (r + wall) * Math.sin(t)]; if (!inPoly(q, outer.outer)) return false; for (const hh of outer.holes) if (inPoly(q, hh)) return false; }
  return true;
}
export function autoPockets(n, base, G, R, existing = []) {
  const { w, h, cell } = G, out = [...existing];
  for (let k = 0; k < n; k++) {
    const blocked = new Uint8Array(w*h);
    for (let i = 0; i < w*h; i++) { const x = ((i % w) + 0.5 - w/2) * cell, y = -(((i / w) | 0) + 0.5 - h/2) * cell; blocked[i] = !base[i] || out.some(p => Math.hypot(x - p.x, y - p.y) < R + 0.5) ? 1 : 0; }
    const dist = edt(blocked, w, h); let bi = -1, bd = -1; for (let i = 0; i < w*h; i++) if (dist[i] > bd) { bd = dist[i]; bi = i; }
    const ci = ((h/2)|0)*w + ((w/2)|0); if (dist[ci] >= bd * 0.8 && dist[ci] * cell * cell >= (R + 1.2)**2) bi = ci; // prefer the center when nearly as good
    out.push({ x: +((((bi % w) + 0.5 - w/2) * cell).toFixed(2)), y: +((-(((bi / w) | 0) + 0.5 - h/2) * cell).toFixed(2)) });
  }
  return out;
}
