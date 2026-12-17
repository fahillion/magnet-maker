// Magnet Maker UI: steps, 3D preview, pocket editor and file exports.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SHAPES, rawShape, compute, palette, autoPockets, Mesh, prism, basePrism, circleRing, hex2rgb, LOVE_FONTS } from './engine.js';

// ------------------------------------------------------------------ state (lengths in mm)
const S = {
  mode: 'picture', img: null, imgVer: 0, removeWhite: true, whiteTol: 40, speck: 0.5, minFeature: 0.4,
  text: 'Hello', font: 'block', customFont: '', bands: 1, bandWidth: 2.5,
  textColors: ['#d62828', '#ffffff', '#1d3557', '#f4c430'],
  shape: 'silhouette', border: 2, round: 2, artScale: 100,
  units: 'in', size: 101.6, thick: 6.35, raised: 0.8, top: 'flat',
  magDia: 20, magThick: 3, extra: 0.3, pocketDepth: 3.3, pockets: null,
  ncolors: 6, picEdits: [], baseIdx: -1, baseHex: '#ffffff',
  love1: 'Lamp', love2: '', loveFont: 'blackhan', loveCaps: true, loveLayout: 'stack', loveColors: ['#ffffff', '#e31b23'],
  stamp: true, stampLogo: true, stampText: 'DudeLabs', // maker's mark engraved on the back
};
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let MODEL = null;

// ------------------------------------------------------------------ slider fields
const FIELDS = {
  whiteTol: { label: 'White tolerance', min: 0, max: 120, step: 5, unit: '', dec: 0, pic: true },
  speck: { label: 'Clean up specks under', min: 0, max: 5, step: 0.1, unit: 'mm' },
  minFeature: { label: 'Smallest detail', min: 0.2, max: 1.2, step: 0.05, unit: 'mm', dec: 2 },
  bandWidth: { label: 'Band width', min: 0.5, max: 8, step: 0.1, unit: 'len' },
  border: { label: 'Border around the artwork', min: 0, max: 15, step: 0.1, unit: 'len', pocketsReset: true },
  round: { label: 'Round the corners', min: 0, max: 20, step: 0.1, unit: 'len' },
  artScale: { label: 'Artwork size inside the shape', min: 40, max: 200, step: 1, unit: '%', dec: 0 },
  size: { label: 'Longest side', min: 25, max: 200, step: 0.5, unit: 'len', pocketsReset: true },
  thick: { label: 'Base thickness', min: 2, max: 12, step: 0.1, unit: 'len' },
  raised: { label: 'Artwork height', min: 0.2, max: 3, step: 0.1, unit: 'len' },
  magDia: { label: 'Magnet diameter', min: 3, max: 40, step: 0.5, unit: 'mm' },
  magThick: { label: 'Magnet thickness', min: 0.5, max: 10, step: 0.1, unit: 'mm', after: () => { S.pocketDepth = +(S.magThick + 0.3).toFixed(2); FIELDS.pocketDepth.sync(); } },
  extra: { label: 'Extra room on the diameter', min: 0, max: 1.5, step: 0.05, unit: 'mm', dec: 2 },
  pocketDepth: { label: 'Pocket depth', min: 0.5, max: 10, step: 0.1, unit: 'mm' },
};
function mountField(key) {
  const def = FIELDS[key], host = document.querySelector(`[data-field="${key}"]`); if (!host) return;
  host.className = 'field';
  host.innerHTML = `<div class="fl"><label>${def.label}</label><span class="fv"><input type="number"><em></em></span></div><input type="range">`;
  const num = host.querySelector('input[type=number]'), rg = host.querySelector('input[type=range]'), unit = host.querySelector('em');
  const isLen = def.unit === 'len';
  const f = () => isLen && S.units === 'in' ? 1 / 25.4 : 1;
  const dec = () => isLen && S.units === 'in' ? 3 : (def.dec ?? (def.step < 0.1 ? 2 : 1));
  const paint = () => rg.style.setProperty('--p', (100 * (rg.value - rg.min) / (rg.max - rg.min || 1)) + '%');
  def.sync = () => {
    const k = f(); rg.min = def.min * k; rg.max = def.max * k; rg.step = isLen && S.units === 'in' ? 0.005 : def.step;
    rg.value = S[key] * k; num.step = rg.step; num.value = +(S[key] * k).toFixed(dec());
    unit.textContent = isLen ? (S.units === 'in' ? 'in' : 'mm') : def.unit; paint();
  };
  const set = v => { if (isNaN(v)) return; S[key] = v / f(); if (def.pocketsReset) S.pockets = null; def.after && def.after(); schedule(); };
  rg.oninput = () => { num.value = +(+rg.value).toFixed(dec()); paint(); set(+rg.value); };
  num.oninput = () => { const v = parseFloat(num.value); if (isNaN(v)) return; rg.value = v; paint(); set(v); };
  def.sync();
}
Object.keys(FIELDS).forEach(mountField);
const syncAll = () => Object.values(FIELDS).forEach(d => d.sync && d.sync());

// ------------------------------------------------------------------ shape tiles
function shapeIcon(id) {
  if (id === 'silhouette') return '<svg viewBox="0 0 40 40"><path d="M9 31c-5-4-4-12 2-14 0-7 8-10 12-5 5-3 11 1 10 7 5 3 4 11-2 12-2 5-9 6-12 2-4 3-9 2-10-2z"/></svg>';
  let P = rawShape(id, 1.45), x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = 32 / Math.max(x1 - x0, y1 - y0), ox = 20 - (x0 + x1) / 2 * s, oy = 20 + (y0 + y1) / 2 * s;
  return `<svg viewBox="0 0 40 40"><path d="M${P.map(([x, y]) => (ox + x*s).toFixed(1) + ' ' + (oy - y*s).toFixed(1)).join('L')}Z"/></svg>`;
}
const shapesEl = $('#shapes');
for (const sh of SHAPES) {
  const b = document.createElement('button'); b.dataset.v = sh.id; b.innerHTML = shapeIcon(sh.id) + sh.label; b.classList.toggle('on', sh.id === S.shape);
  b.onclick = () => { S.shape = sh.id; $$('#shapes button').forEach(x => x.classList.toggle('on', x === b)); S.pockets = null; shapeUI(); schedule(); };
  shapesEl.append(b);
}
function shapeUI() {
  $('#artScaleBox').hidden = S.shape === 'silhouette';
  $('#shapeHint').textContent = S.shape === 'silhouette'
    ? 'Silhouette cuts the magnet to the outline of your artwork, plus the border. It works best on a picture with a plain white or see-through background. Corner rounding smooths sharp points and fills tight gaps.'
    : 'The artwork is fitted inside the shape. Raise "Artwork size" to let it fill more (anything past the edge is trimmed).';
}
shapeUI();

// ------------------------------------------------------------------ 3D view
const canvas = $('#three');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.NoToneMapping; // true colors: no film-style curve
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08;
// Lighting calibrated so a face pointing at the viewer shows exactly its filament color (Lambert: color * (ambient +
// key * cos) / PI = color when ambient + key * cos = PI); sides and slopes come out darker, never brighter.
const KEY_DIR = new THREE.Vector3(-0.25, 0.3, 1).normalize(), AMB = 0.45 * Math.PI, KEY = 0.55 * Math.PI / KEY_DIR.z;
scene.add(new THREE.AmbientLight(0xffffff, AMB));
const key = new THREE.DirectionalLight(0xffffff, KEY); key.position.copy(KEY_DIR).multiplyScalar(200); scene.add(key);
const keyBack = new THREE.DirectionalLight(0xffffff, KEY); keyBack.position.set(-KEY_DIR.x * 200, KEY_DIR.y * 200, -KEY_DIR.z * 200); scene.add(keyBack);
let group = new THREE.Group(); scene.add(group);
let frameKey = '', side = 'front';
function toGeom(M) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.v, 3)); g.setIndex(M.f); const n = g.toNonIndexed(); n.computeVertexNormals(); g.dispose(); return n; }
function showModel(m) {
  scene.remove(group); group.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
  group = new THREE.Group(); scene.add(group);
  const ok = !!(m && m.parts); $('#empty').hidden = ok;
  if (!ok) return;
  for (const p of m.parts) group.add(new THREE.Mesh(toGeom(p.mesh), new THREE.MeshLambertMaterial({ color: p.hex, flatShading: true, wireframe: $('#wire').checked })));
  const fk = Math.round(m.W) + 'x' + Math.round(m.H); if (fk !== frameKey) { frameKey = fk; setSide(side); }
}
function setSide(s) {
  side = s; const m = MODEL && MODEL.parts ? MODEL : { W: 76, H: 76, z1: 7 };
  const dist = Math.max(m.W, m.H * camera.aspect, m.H) * 2.0;
  controls.target.set(0, 0, m.z1 / 2);
  camera.position.set(0, -dist * 0.32, s === 'front' ? dist : -dist); camera.up.set(0, 1, 0); controls.update();
}
function resize() { const r = $('#view').getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe($('#view'));
(function loop() { controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop); })();
$$('#sideSeg button').forEach(b => b.onclick = () => { $$('#sideSeg button').forEach(x => x.classList.toggle('on', x === b)); setSide(b.dataset.v); });
$('#wire').onchange = () => group.children.forEach(o => o.material.wireframe = $('#wire').checked);

// ------------------------------------------------------------------ pocket editor (back view)
const bc = $('#backCanvas'), bx = bc.getContext('2d');
let baseImg = null, drag = -1;
function xf() { const s = (bc.width * 0.86) / Math.max(MODEL.W, MODEL.H); return { s, toPx: (x, y) => [bc.width/2 - x*s, bc.height/2 - y*s], toMm: (px, py) => [(bc.width/2 - px) / s, (bc.height/2 - py) / s] }; }
function drawBack() {
  bx.clearRect(0, 0, bc.width, bc.height);
  if (!MODEL || !MODEL.parts) return;
  const { G, base } = MODEL, { s, toPx } = xf();
  if (!baseImg || baseImg.src !== base) {
    const c = new OffscreenCanvas(G.w, G.h), x = c.getContext('2d'), im = x.createImageData(G.w, G.h);
    const st = MODEL.stamp;
    for (let i = 0; i < G.w*G.h; i++) if (base[i]) { const m = st && st[i]; im.data[i*4] = m ? 150 : 58; im.data[i*4+1] = m ? 164 : 72; im.data[i*4+2] = m ? 186 : 94; im.data[i*4+3] = 255; }
    x.putImageData(im, 0, 0); baseImg = { src: base, c };
  }
  bx.save(); bx.translate(bc.width/2, bc.height/2); bx.scale(-1, 1);
  const pw = G.w * G.cell * s, ph = G.h * G.cell * s; bx.imageSmoothingEnabled = true; bx.drawImage(baseImg.c, -pw/2, -ph/2, pw, ph); bx.restore();
  MODEL.pockets.forEach((p, i) => {
    const [x, y] = toPx(p.x, p.y);
    bx.beginPath(); bx.arc(x, y, p.r * s, 0, Math.PI*2); bx.fillStyle = p.ok ? 'rgba(91,157,255,.28)' : 'rgba(255,107,107,.32)'; bx.fill();
    bx.lineWidth = 3; bx.strokeStyle = p.ok ? '#5b9dff' : '#ff6b6b'; bx.stroke();
    bx.fillStyle = '#e8eef6'; bx.font = '600 24px Segoe UI'; bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.fillText(i + 1, x, y);
  });
  bx.fillStyle = '#7d8ba0'; bx.font = '22px Segoe UI'; bx.textAlign = 'left'; bx.fillText('BACK', 18, 32);
}
const evPos = e => { const r = bc.getBoundingClientRect(); return [(e.clientX - r.left) * bc.width / r.width, (e.clientY - r.top) * bc.height / r.height]; };
bc.addEventListener('pointerdown', e => {
  if (!MODEL || !MODEL.parts) return; const [px, py] = evPos(e), { toPx, s } = xf();
  drag = MODEL.pockets.findIndex(p => { const [x, y] = toPx(p.x, p.y); return Math.hypot(px - x, py - y) <= p.r * s + 8; });
  if (drag >= 0) bc.setPointerCapture(e.pointerId);
});
bc.addEventListener('pointermove', e => {
  if (drag < 0) return; const [x, y] = xf().toMm(...evPos(e));
  S.pockets[drag] = { x: +x.toFixed(2), y: +y.toFixed(2) }; Object.assign(MODEL.pockets[drag], S.pockets[drag]); drawBack();
});
bc.addEventListener('pointerup', () => { if (drag >= 0) { drag = -1; schedule(); } });
$('#addPocket').onclick = () => { if (!MODEL || !MODEL.parts) return; S.pockets = autoPockets(1, MODEL.base, MODEL.G, (S.magDia + S.extra)/2, S.pockets || []); schedule(); };
$('#removePocket').onclick = () => { if (S.pockets && S.pockets.length) { S.pockets.pop(); schedule(); } };
$('#autoPocket').onclick = () => { if (!MODEL || !MODEL.parts) return; S.pockets = autoPockets(Math.max(1, (S.pockets || []).length), MODEL.base, MODEL.G, (S.magDia + S.extra)/2); schedule(); };
function renderPosTable() {
  const t = $('#posTable'); t.innerHTML = '';
  (S.pockets || []).forEach((p, i) => { const tr = document.createElement('tr');
    tr.innerHTML = `<td>#${i+1}</td><td>X <input type="number" step="0.5" value="${p.x}"></td><td>Y <input type="number" step="0.5" value="${p.y}"></td>`;
    const [ix, iy] = tr.querySelectorAll('input'); ix.onchange = () => { p.x = +ix.value; schedule(); }; iy.onchange = () => { p.y = +iy.value; schedule(); }; t.append(tr); });
}

// ------------------------------------------------------------------ steps and inputs
let step = 0;
function setStep(n) {
  step = Math.max(0, Math.min(4, n));
  $$('#steps button').forEach((b, i) => { b.classList.toggle('on', i === step); b.classList.toggle('done', i < step); });
  $$('.pane').forEach((p, i) => p.classList.toggle('on', i === step));
  $('#back').disabled = step === 0;
  $('#next').textContent = step === 4 ? 'Ready: download on the right' : 'Next: ' + ['Shape', 'Size', 'Magnets', 'Colors'][step] + ' →';
  $('#next').disabled = step === 4; if (step === 3) drawBack();
}
$$('#steps button').forEach((b, i) => b.onclick = () => setStep(i));
$('#back').onclick = () => setStep(step - 1); $('#next').onclick = () => setStep(step + 1);
function segBind(sel, key, after) { $$(sel + ' button').forEach(b => b.onclick = () => { $$(sel + ' button').forEach(x => x.classList.toggle('on', x === b)); S[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; after && after(); schedule(); }); }
segBind('#modeSeg', 'mode', () => {
  $('#picBox').hidden = S.mode !== 'picture'; $('#textBox').hidden = S.mode !== 'text'; $('#loveBox').hidden = S.mode !== 'love'; $('#ncolorsBox').hidden = S.mode !== 'picture'; S.pockets = null;
  if (S.mode === 'love') { // sticker look: white letters and red heart on a black base cut to their outline
    S.baseHex = '#000000'; loveName();
    if (S.shape !== 'silhouette') $('#shapes button[data-v=silhouette]').click();
    S.border = 4; S.round = 3; FIELDS.border.sync(); FIELDS.round.sync();
  }
  $('#emptyText').textContent = S.mode === 'picture' ? 'Add a picture to see your magnet here' : 'Type some text to see your magnet here';
});
function loveName() { if (S.fileName && S.fileName !== 'magnet' && !/^I_love/.test(S.fileName)) return; $('#fileName').value = S.fileName = ('I_love_' + [S.love1, S.love2].join(' ').trim()).replace(/[^\w-]+/g, '_').replace(/_+$/, ''); }
$('#love1').oninput = e => { S.love1 = e.target.value; S.pockets = null; loveName(); schedule(); };
$('#love2').oninput = e => { S.love2 = e.target.value; S.pockets = null; loveName(); schedule(); };
// emoji picker: adds the emoji to the line typed in last (line 1 if none)
const EMOJIS = '😀 😎 😍 😂 🙂 😜 👍 ⭐ ☀️ 🌙 ❄️ 🔥 ⚡ 🌈 ☁️ 🌲 🌵 🌻 🍎 🍕 🍔 🍩 ☕ 🍺 🐶 🐱 🐴 🐮 🐷 🐔 🦌 🐻 🐟 🦋 🏠 ⛪ 🏔️ ⛺ 🚜 🚗 ✈️ ⚽ 🏈 🏀 ⚾ 🎣 🎸 🎮 📚 🎄 🎃 🎁 🐾 💯 ✝️ 🦅 🍀 ⚓'.split(' ');
let lastLove = $('#love1');
$('#love1').onfocus = $('#love2').onfocus = e => lastLove = e.target;
for (const em of EMOJIS) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: em, title: 'Add ' + em });
  b.onclick = () => { const el = lastLove, at = el.selectionStart ?? el.value.length; el.value = (el.value.slice(0, at) + em + el.value.slice(el.selectionEnd ?? at)).slice(0, 24); el.dispatchEvent(new Event('input')); el.focus(); el.setSelectionRange(at + em.length, at + em.length); };
  $('#emojiGrid').append(b); }
$('#emojiBtn').onclick = () => $('#emojiGrid').hidden = !$('#emojiGrid').hidden;
$('#loveCaps').onchange = e => { S.loveCaps = e.target.checked; schedule(); };
segBind('#loveSeg', 'loveLayout', () => S.pockets = null);
// I ♥ lettering font: load it, then redraw (the first draw may use the stand-in)
const loadLoveFont = () => document.fonts.load(LOVE_FONTS[S.loveFont].css.replace('PX', '100px'), 'ILOVE').then(() => { if (S.mode === 'love') schedule(); }).catch(() => {});
for (const [k, f] of Object.entries(LOVE_FONTS)) $('#loveFont').append(new Option(f.label, k));
$('#loveFont').value = S.loveFont;
$('#loveFont').onchange = e => { S.loveFont = e.target.value; S.pockets = null; schedule(); loadLoveFont(); };
loadLoveFont();
segBind('#bandChips', 'bands', () => S.pockets = null);
segBind('#topSeg', 'top');
segBind('#unitSeg', 'units', syncAll);
$$('#magChips button').forEach(b => b.onclick = () => { S.magDia = +b.dataset.d; S.magThick = +b.dataset.t; S.pocketDepth = +(S.magThick + 0.3).toFixed(2); syncAll(); $$('#magChips button').forEach(x => x.classList.toggle('on', x === b)); schedule(); });
$$('#magChips button').forEach(b => b.classList.toggle('on', +b.dataset.d === S.magDia && +b.dataset.t === S.magThick));
$('#removeWhite').onchange = e => { S.removeWhite = e.target.checked; schedule(); };
$('#text').oninput = e => { S.text = e.target.value; schedule(); };
$('#font').onchange = e => { S.font = e.target.value; $('#customFontRow').hidden = S.font !== 'custom'; schedule(); };
$('#customFont').oninput = e => { S.customFont = e.target.value; schedule(); };
$('#fileName').oninput = e => S.fileName = e.target.value;
// Start over: clear the design by reloading. Form fields are set back to their defaults first, so browsers that restore
// field values on reload (Firefox) don't bring the old design's settings back.
$('#startOver').onclick = () => {
  if (MODEL && MODEL.parts && !confirm('Start over with a new magnet? The current design will be cleared.')) return;
  $$('input, textarea, select').forEach(el => {
    if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked;
    else if (el.type === 'file') el.value = '';
    else if (el.tagName === 'SELECT') [...el.options].forEach(o => o.selected = o.defaultSelected);
    else el.value = el.defaultValue;
  });
  location.reload();
};
$('#stampOn').onchange = e => { S.stamp = e.target.checked; schedule(false); };
$('#stampLogo').onchange = e => { S.stampLogo = e.target.checked; schedule(false); };
$('#stampText').oninput = e => { S.stampText = e.target.value; schedule(false); };
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2600); }
$('#promptBtn').onclick = async () => {
  const p = 'Simple flat vector illustration of [YOUR SUBJECT], sticker style, bold clean shapes, thick dark outline, 3 to 5 solid flat colors, no gradients, no shading, no texture, no small details, no text, centered on a plain pure white background.';
  try { await navigator.clipboard.writeText(p); toast('Prompt copied: replace [YOUR SUBJECT] and paste it into your image AI'); } catch { prompt('Copy this prompt:', p); }
};
function loadFile(f) {
  if (!f || !f.type.startsWith('image/')) return;
  const img = new Image(); img.onload = () => {
    S.img = img; S.imgVer++; S.pockets = null;
    const box = $('#dropInner'); box.innerHTML = ''; const t = img.cloneNode();
    box.append(t, Object.assign(document.createElement('small'), { textContent: (f.name || 'Pasted picture') + ' · click to change' }));
    if (f.name) { $('#fileName').value = f.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '_'); S.fileName = $('#fileName').value; }
    schedule();
  }; img.src = URL.createObjectURL(f);
}
$('#drop').onclick = () => $('#file').click();
$('#file').onchange = e => loadFile(e.target.files[0]);
$('#drop').ondragover = e => { e.preventDefault(); $('#drop').classList.add('over'); };
$('#drop').ondragleave = () => $('#drop').classList.remove('over');
$('#drop').ondrop = e => { e.preventDefault(); $('#drop').classList.remove('over'); loadFile(e.dataTransfer.files[0]); };
window.addEventListener('paste', e => { const it = [...e.clipboardData.items].find(i => i.type.startsWith('image/')); if (it) { if (S.mode !== 'picture') $('#modeSeg button[data-v=picture]').click(); loadFile(it.getAsFile()); } });

// colors step
function buildColorUI() {
  const nc = $('#ncChips');
  if (!nc.children.length) for (let k = 2; k <= 10; k++) { const b = document.createElement('button'); b.textContent = k; b.dataset.v = k; b.onclick = () => { S.ncolors = k; schedule(); }; nc.append(b); }
  $$('#ncChips button').forEach(b => b.classList.toggle('on', +b.dataset.v === S.ncolors));
  const pal = MODEL && MODEL.pal ? MODEL.pal : palette(S), pic = S.mode === 'picture';
  const sel = $('#baseSel'); sel.innerHTML = '';
  sel.append(new Option('Its own color', -1));
  if (pic) pal.forEach((p, i) => sel.append(new Option('Same as ' + p.name, i)));
  sel.value = pic ? S.baseIdx : -1;
  $('#baseHex').value = pic && S.baseIdx >= 0 ? pal[S.baseIdx].hex : S.baseHex; $('#baseHex').disabled = pic && S.baseIdx >= 0;
  const tot = MODEL && MODEL.areaOf ? MODEL.areaOf.reduce((a, b) => a + b, 0) || 1 : 1;
  const list = $('#colorList'); list.innerHTML = '';
  pal.forEach((p, i) => {
    const row = document.createElement('div'); row.className = 'colorrow';
    const ci = Object.assign(document.createElement('input'), { type: 'color', value: p.hex });
    ci.oninput = () => { if (S.mode === 'love') S.loveColors[i] = ci.value; else if (!pic) S.textColors[i] = ci.value; else S.picEdits[i] = { ...(S.picEdits[i] || {}), hex: ci.value }; schedule(false); };
    const pct = MODEL && MODEL.areaOf ? Math.round(100 * (MODEL.areaOf[i] || 0) / tot) : 0;
    const nm = document.createElement('div'); nm.className = 'nm';
    nm.innerHTML = `${p.name}${pic && i === S.baseIdx ? ' <small style="display:inline">· base</small>' : ''}<small>${p.hex.toUpperCase()} · ${pct}% of the art</small><div class="bar"><b style="width:${pct}%;background:${p.hex}"></b></div>`;
    const rl = document.createElement('label'); rl.className = 'check';
    const rc = Object.assign(document.createElement('input'), { type: 'checkbox', checked: p.raised && !(pic && i === S.baseIdx) }); rc.disabled = !pic || i === S.baseIdx;
    rc.onchange = () => { S.picEdits[i] = { ...(S.picEdits[i] || {}), raised: rc.checked }; schedule(); };
    rl.append(rc, 'Raised');
    const rs = document.createElement('button'); rs.className = 'btn sm ghost'; rs.textContent = '↺'; rs.title = 'Back to the picture’s color';
    rs.hidden = !pic || !S.picEdits[i] || !S.picEdits[i].hex; rs.onclick = () => { delete S.picEdits[i].hex; schedule(); };
    row.append(ci, nm, rl, rs); list.append(row);
  });
}
$('#baseSel').onchange = e => { S.baseIdx = +e.target.value; schedule(); };
$('#baseHex').oninput = e => { S.baseHex = e.target.value; schedule(false); };

// ------------------------------------------------------------------ rebuild
let timer = 0;
function schedule(rebuildUI = true) { clearTimeout(timer); $('#busy').classList.add('on'); timer = setTimeout(() => run(rebuildUI), 120); }
const fmtLen = mm => S.units === 'in' ? (mm / 25.4).toFixed(2) + '″' : mm.toFixed(1) + ' mm';
function run(rebuildUI = true) {
  let m;
  try { m = compute(S); } catch (err) { console.error(err); m = { msgs: [['bad', 'Something went wrong: ' + err.message]] }; }
  MODEL = m; baseImg = null; $('#busy').classList.remove('on');
  showModel(m);
  const ok = !!(m && m.parts);
  ['#dl3mf', '#dlStl', '#dlStls'].forEach(s => $(s).disabled = !ok);
  $('#dims').textContent = ok ? `${fmtLen(m.W)} × ${fmtLen(m.H)} × ${fmtLen(m.totalZ)}` : '–';
  // Each filament with its RGB numbers (Bambu Studio's color picker takes Red/Green/Blue); click one to copy its hex.
  $('#filmap').innerHTML = ok ? m.slots.map((h, i) => { const [r, g, b] = hex2rgb(h);
    return `<span title="Click to copy ${h.toUpperCase()}" data-hex="${h.toUpperCase()}"><i style="background:${h}"></i><b>${i+1}</b> ${m.parts.filter(p => p.slot === i+1 && !p.sameAsBase).map(p => p.name).join(', ')}<em>R ${r} · G ${g} · B ${b}</em></span>`; }).join('') : '';
  const orient = m && m.parts ? [faceDown() ? ['info', 'Exports face down: the picture prints flat on the plate and the magnet pockets open on top (no supports). Press or glue the magnets in after printing.']
    : ['warn', 'Raised colors export face up, so the pockets are bridged over from the plate. For a flat face and open pockets, choose Flat (inlaid) in step 3.']] : [];
  $('#msgs').innerHTML = orient.concat((m && m.msgs) || []).map(([k, t]) => `<div class="msg ${k}">${t}</div>`).join('');
  if (rebuildUI || !$('#colorList').children.length) buildColorUI();
  drawBack(); renderPosTable();
}

$('#filmap').onclick = e => { const sp = e.target.closest('[data-hex]'); if (!sp) return;
  const h = sp.dataset.hex, done = () => toast(`Copied ${h}`);
  (navigator.clipboard && isSecureContext ? navigator.clipboard.writeText(h) : Promise.reject()).then(done, () => {
    const t = Object.assign(document.createElement('textarea'), { value: h }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); done(); }); };
// ------------------------------------------------------------------ files
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files) { // stored (no compression)
  const enc = new TextEncoder(), chunks = [], central = []; let off = 0;
  for (const f of files) {
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, name = enc.encode(f.name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...chunks, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
function stlBytes(meshes) {
  const n = meshes.reduce((a, m) => a + m.f.length / 3, 0), buf = new ArrayBuffer(84 + 50*n), dv = new DataView(buf); dv.setUint32(80, n, true); let o = 84;
  for (const M of meshes) for (let t = 0; t < M.f.length; t += 3) {
    const a = M.f[t]*3, b = M.f[t+1]*3, c = M.f[t+2]*3, v = M.v;
    const ux = v[b]-v[a], uy = v[b+1]-v[a+1], uz = v[b+2]-v[a+2], wx = v[c]-v[a], wy = v[c+1]-v[a+1], wz = v[c+2]-v[a+2];
    let nx = uy*wz - uz*wy, ny = uz*wx - ux*wz, nz = ux*wy - uy*wx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx/l, true); dv.setFloat32(o+4, ny/l, true); dv.setFloat32(o+8, nz/l, true); o += 12;
    for (const i of [a, b, c]) { dv.setFloat32(o, v[i], true); dv.setFloat32(o+4, v[i+1], true); dv.setFloat32(o+8, v[i+2], true); o += 12; }
    o += 2;
  }
  return new Uint8Array(buf);
}
// crypto.randomUUID exists only on https/localhost; the portal is plain http, so build a v4 UUID by hand
const uuid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`; };
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
// Bambu project settings: with them, Bambu Studio loads the filament colors (and the P3C printer, 0.20mm Standard,
// PLA Basic). Bambu only reads them from a file that names Bambu Studio as its Application, and then they must be a
// complete config, so bambu/p3c.js holds a full one for a single filament and this repeats it for each color.
let P3C = null; import('./bambu/p3c.js').then(m => P3C = m.default).catch(() => {});
function flushVol(a, b) { // rough purge volume (mm³) from color a to b: going lighter needs much more
  const A = hex2rgb(a), B = hex2rgb(b), L = c => 0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2];
  const d = Math.hypot(A[0]-B[0], A[1]-B[1], A[2]-B[2]) / 441.7, up = Math.max(0, L(B) - L(A)) / 255;
  return Math.round(Math.min(800, 107 + 250*d + 450*up));
}
function bambuProject(slots) {
  const N = slots.length, hex = slots.map(h => h.toUpperCase()), s = JSON.parse(JSON.stringify(P3C.settings));
  for (const [k, b] of Object.entries(P3C.per)) {
    if (!Array.isArray(s[k])) continue; const blk = s[k].slice(0, b);
    s[k] = hex.flatMap((_, i) => k === 'filament_self_index' ? blk.map(() => String(i + 1)) : blk);
  }
  s.filament_colour = hex; s.filament_multi_colour = hex;
  s.filament_dev_value_count = s.filament_dev_value_count.map(e => { const [k, n] = e.split(':'); return k + ':' + Array(N).fill(n).join(','); });
  s.different_settings_to_system = Array(N + 2).fill('');
  s.wipe_tower_x = s.wipe_tower_x.map(() => '15'); s.wipe_tower_y = s.wipe_tower_y.map(() => '15'); // purge tower in the front-left corner, clear of the magnet
  s.flush_volumes_matrix = hex.flatMap((a, i) => hex.map((b, j) => String(i === j ? 0 : flushVol(a, b))));
  return s;
}
function make3MF(parts, title, thumb, project = null) {
  // Bambu Studio layout: one object made of parts (one per color), each part on its own filament slot.
  // Without project settings there is no Application tag: Bambu then keeps your own printer and filament presets
  // (a partial project config with the tag crashes it). With them (P3C switch on) the tag is added.
  const pid = parts.length + 1;
  const ns = 'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';
  const ob = [`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${ns}>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n`];
  parts.forEach((p, i) => {
    ob.push(`  <object id="${i+1}" p:UUID="${uuid()}" type="model">\n   <mesh>\n    <vertices>\n`);
    const v = p.mesh.v, vs = []; for (let k = 0; k < v.length; k += 3) vs.push(`     <vertex x="${+v[k].toFixed(4)}" y="${+v[k+1].toFixed(4)}" z="${+v[k+2].toFixed(4)}"/>`);
    ob.push(vs.join('\n'), '\n    </vertices>\n    <triangles>\n');
    const f = p.mesh.f, ts = []; for (let k = 0; k < f.length; k += 3) ts.push(`     <triangle v1="${f[k]}" v2="${f[k+1]}" v3="${f[k+2]}"/>`);
    ob.push(ts.join('\n'), '\n    </triangles>\n   </mesh>\n  </object>\n');
  });
  ob.push(' </resources>\n <build/>\n</model>\n');
  const date = new Date().toISOString().slice(0, 10);
  const main = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" ${ns}>
 ${project ? `<metadata name="Application">BambuStudio-${project.version || '02.04.00.70'}</metadata>\n ` : ''}<metadata name="BambuStudio:3mfVersion">1</metadata>
 <metadata name="CreationDate">${date}</metadata>
 <metadata name="ModificationDate">${date}</metadata>
 <metadata name="Title">${esc(title)}</metadata>
 <resources>
  <object id="${pid}" p:UUID="${uuid()}" type="model">
   <components>
${parts.map((p, i) => `    <component p:path="/3D/Objects/object_1.model" objectid="${i+1}" p:UUID="${uuid()}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join('\n')}
   </components>
  </object>
 </resources>
 <build p:UUID="${uuid()}">
  <item objectid="${pid}" p:UUID="${uuid()}" transform="1 0 0 0 1 0 0 0 1 128 128 0" printable="1"/>
 </build>
</model>
`;
  const cfg = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="${pid}">
    <metadata key="name" value="${esc(title)}"/>
    <metadata key="extruder" value="${parts[0].slot}"/>
${parts.map((p, i) => `    <part id="${i+1}" subtype="normal_part">
      <metadata key="name" value="${esc(p.name)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <metadata key="extruder" value="${p.slot}"/>
    </part>`).join('\n')}
  </object>
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value=""/>
    <metadata key="locked" value="false"/>${thumb ? '\n    <metadata key="thumbnail_file" value="Metadata/plate_1.png"/>' : ''}
    <model_instance>
      <metadata key="object_id" value="${pid}"/>
      <metadata key="instance_id" value="0"/>
    </model_instance>
  </plate>
  <assemble>
   <assemble_item object_id="${pid}" instance_id="0" transform="1 0 0 0 1 0 0 0 1 128 128 0" offset="0 0 0" />
  </assemble>
</config>
`;
  const rel = (t, id, type) => ` <Relationship Target="${t}" Id="${id}" Type="${type}"/>`;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="png" ContentType="image/png"/>\n <Default Extension="config" ContentType="text/xml"/>\n</Types>\n` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n${rel('/3D/3dmodel.model', 'rel-1', 'http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel')}${thumb ? '\n' + rel('/Metadata/plate_1.png', 'rel-2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail') : ''}\n</Relationships>\n` },
    { name: '3D/3dmodel.model', data: main },
    { name: '3D/_rels/3dmodel.model.rels', data: `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n${rel('/3D/Objects/object_1.model', 'rel-1', 'http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel')}\n</Relationships>\n` },
    { name: '3D/Objects/object_1.model', data: ob.join('') },
    { name: 'Metadata/model_settings.config', data: cfg },
  ];
  if (thumb) files.push({ name: 'Metadata/plate_1.png', data: thumb });
  if (project) files.push({ name: 'Metadata/project_settings.config', data: JSON.stringify(project, null, 4) });
  return zip(files);
}
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('Saved ' + name); }
const fname = () => (S.fileName || $('#fileName').value || 'magnet').replace(/[^\w-]+/g, '_');
function thumbnail() {
  const prev = side; setSide('front'); renderer.setSize(512, 512, false); camera.aspect = 1; camera.updateProjectionMatrix(); renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png'); resize(); setSide(prev);
  const bin = atob(url.split(',')[1]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u;
}
// Print orientation. Flat (inlaid) magnets export face down: the picture is the first layers on the plate (flat,
// smooth face, color changes only in those few layers) and the magnet pockets open upward, so nothing needs
// supports; press or glue the magnets in afterwards. Raised colors can't sit on the plate, so they export face up.
const faceDown = () => S.top === 'flat';
function flipMesh(M, Z) { // turn over about the X axis: (x, y, z) -> (x, -y, Z - z); a rotation, so windings stay valid
  const o = new Mesh(); o.f = M.f.slice(); o.v = M.v.slice(); for (let k = 0; k < o.v.length; k += 3) { o.v[k+1] = -o.v[k+1]; o.v[k+2] = Z - o.v[k+2]; } return o;
}
function printParts(parts) {
  if (!faceDown()) return parts;
  let Z = 0; for (const p of parts) for (let k = 2; k < p.mesh.v.length; k += 3) Z = Math.max(Z, p.mesh.v[k]);
  return parts.map(p => ({ ...p, mesh: flipMesh(p.mesh, Z) }));
}
$('#dl3mf').onclick = () => { if (!MODEL || !MODEL.parts) return;
  const project = $('#bambuCfg').checked && P3C ? bambuProject(MODEL.slots) : null;
  save(make3MF(printParts(MODEL.parts), fname(), thumbnail(), project), fname() + '.3mf'); };
$('#dlStl').onclick = () => { if (MODEL && MODEL.parts) save(new Blob([stlBytes(printParts(MODEL.parts).map(p => p.mesh))]), fname() + '.stl'); };
$('#dlStls').onclick = () => { if (!MODEL || !MODEL.parts) return; const g = {}; printParts(MODEL.parts).forEach(p => (g[p.slot] = g[p.slot] || []).push(p));
  save(zip(Object.entries(g).map(([s, ps]) => ({ name: `${fname()}_${s}_${ps.filter(p => !p.sameAsBase).map(p => p.name).join('+').replace(/\s+/g, '')}_${ps[0].hex.slice(1)}.stl`, data: stlBytes(ps.map(p => p.mesh)) }))), fname() + '_stls.zip'); };
$('#fitTest').onclick = () => {
  const R = (S.magDia + S.extra) / 2, T = S.top === 'flat' ? S.thick - S.raised : S.thick, M = new Mesh();
  basePrism(M, [{ outer: circleRing(0, 0, R + 4, 96), holes: [] }], T, [{ x: 0, y: 0, r: R }], S.pocketDepth);
  save(new Blob([stlBytes([flipMesh(M, T)])]), `fit_test_${S.magDia}x${S.magThick}.stl`); // pocket up, like the magnet
};

window.__mm = { S, bambuProject, getP3C: () => P3C, camera, controls, compute: () => MODEL, printParts, make3MF, stlBytes, Mesh, prism, basePrism, circleRing, run, hex2rgb };
setStep(0); buildColorUI(); run();
