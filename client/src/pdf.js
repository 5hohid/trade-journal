// Builds a PDF report in the browser, with no extra libraries.
// Every page is drawn on a canvas (tables, pie charts, photos) and packed into a PDF as a JPEG,
// so any language or symbol typed in notes prints correctly.
import { PALETTE, SESSION_COLOR } from './constants.js';
import { fmtDT, groupCount, marketName, money, stratName, summarize, tfName } from './utils.js';

const PW = 842, PH = 595, M = 24, S = 2; // A4 landscape in points; S = canvas pixels per point
const FONT = '"Segoe UI", Arial, Helvetica, sans-serif';
const INK = '#14263A', MUTED = '#5B6B7C', LINE = '#D8DFE3', GREEN = '#16895A', RED = '#C23A3A', GOLD = '#9A6F17', ZEBRA = '#F3F5F4';

const font = (size, bold) => `${bold ? '700' : '400'} ${size}px ${FONT}`;

function txt(ctx, s, x, y, o = {}) {
  ctx.font = font(o.size || 9, o.bold);
  ctx.fillStyle = o.color || INK;
  ctx.textAlign = o.align || 'left';
  ctx.fillText(String(s), x, y);
}

// Splits text into lines that fit maxW (breaks very long words, adds "..." if it needs more than maxLines)
function wrap(ctx, s, maxW, size, bold = false, maxLines = 99) {
  ctx.font = font(size, bold);
  const words = String(s ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  for (let w of words) {
    while (ctx.measureText(w).width > maxW && w.length > 1) {
      let k = w.length;
      while (k > 1 && ctx.measureText(w.slice(0, k)).width > maxW) k--;
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(w.slice(0, k));
      w = w.slice(k);
    }
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (!lines.length) return [''];
  if (lines.length > maxLines) {
    const out = lines.slice(0, maxLines);
    let last = out[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last + '...').width > maxW) last = last.slice(0, -1);
    out[maxLines - 1] = last + '...';
    return out;
  }
  return lines;
}

/* ---------- pages ---------- */
function createDoc(footerText) {
  const canvas = document.createElement('canvas');
  canvas.width = PW * S; canvas.height = PH * S;
  const ctx = canvas.getContext('2d');
  const pages = [];
  let open = false;

  const finish = () => {
    if (!open) return;
    txt(ctx, footerText, M, PH - 12, { size: 7, color: MUTED });
    txt(ctx, `Page ${pages.length + 1}`, PW - M, PH - 12, { size: 7, color: MUTED, align: 'right' });
    const url = canvas.toDataURL('image/jpeg', 0.88);
    const bin = atob(url.slice(url.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    pages.push({ bytes, w: canvas.width, h: canvas.height });
    open = false;
  };
  return {
    pages,
    newPage() {
      finish();
      ctx.setTransform(S, 0, 0, S, 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, PW, PH);
      ctx.textBaseline = 'alphabetic';
      open = true;
      return ctx;
    },
    finish
  };
}

/* ---------- small drawing helpers ---------- */
function header(ctx, title, subtitle) {
  ctx.save();
  ctx.translate(M + 6, M + 8); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = GOLD; ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();
  txt(ctx, title, M + 20, M + 13, { size: 17, bold: true });
  if (subtitle) txt(ctx, subtitle, M, M + 30, { size: 8.5, color: MUTED });
  ctx.fillStyle = LINE; ctx.fillRect(M, M + 38, PW - 2 * M, 1);
}

function pie(ctx, cx, cy, r, data) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) { txt(ctx, 'No data', cx, cy, { color: MUTED, align: 'center' }); return; }
  let a0 = -Math.PI / 2;
  data.forEach((d) => {
    const share = d.value / total;
    const a1 = a0 + share * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a1); ctx.closePath();
    ctx.fillStyle = d.color; ctx.fill();
    if (data.length > 1) { ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    if (share >= 0.08) {
      const am = (a0 + a1) / 2;
      txt(ctx, Math.round(share * 100) + '%', cx + Math.cos(am) * r * 0.62, cy + Math.sin(am) * r * 0.62 + 3,
        { size: 8, bold: true, color: '#fff', align: 'center' });
    }
    a0 = a1;
  });
}

function legend(ctx, x, y, w, items) {
  let yy = y;
  items.forEach((it) => {
    ctx.fillStyle = it.color; ctx.fillRect(x, yy - 6, 7, 7);
    const lines = wrap(ctx, it.label, w - 12, 7.5, false, 2);
    lines.forEach((l, i) => txt(ctx, l, x + 11, yy + i * 9, { size: 7.5 }));
    yy += lines.length * 9 + 3;
  });
  return yy;
}

function pieBox(ctx, x, y, w, h, title, sub, data, fmtValue) {
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
  txt(ctx, title, x + 10, y + 16, { size: 10, bold: true });
  txt(ctx, sub, x + 10, y + 27, { size: 7.5, color: MUTED });
  pie(ctx, x + w / 2, y + 40 + 52, 52, data);
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  legend(ctx, x + 10, y + 40 + 52 + 52 + 14, w - 20,
    data.slice(0, 10).map((d) => ({ color: d.color, label: `${d.name} - ${fmtValue(d.value)} (${Math.round((d.value / total) * 100)}%)` })));
}

function perGroup(list, keyFn) {
  const m = {};
  list.forEach((t) => {
    const k = keyFn(t);
    const g = m[k] || (m[k] = { name: k, n: 0, wins: 0, net: 0 });
    g.n++; g.net += t.pnl; if (t.pnl > 0) g.wins++;
  });
  return Object.values(m).sort((a, b) => b.net - a.net).slice(0, 9);
}

function miniTable(ctx, x, y, w, title, rows) {
  txt(ctx, title, x, y, { size: 9.5, bold: true });
  y += 6;
  ctx.fillStyle = INK; ctx.fillRect(x, y, w, 14);
  const cN = x + w - 150, cW = x + w - 100, cP = x + w - 8;
  txt(ctx, 'Name', x + 6, y + 10, { size: 7.5, bold: true, color: '#fff' });
  txt(ctx, 'Trades', cN + 30, y + 10, { size: 7.5, bold: true, color: '#fff', align: 'right' });
  txt(ctx, 'Win rate', cW + 40, y + 10, { size: 7.5, bold: true, color: '#fff', align: 'right' });
  txt(ctx, 'Net P&L', cP, y + 10, { size: 7.5, bold: true, color: '#fff', align: 'right' });
  y += 14;
  rows.forEach((g, i) => {
    if (i % 2) { ctx.fillStyle = ZEBRA; ctx.fillRect(x, y, w, 13); }
    txt(ctx, wrap(ctx, g.name, w - 160, 7.5, false, 1)[0], x + 6, y + 9.5, { size: 7.5 });
    txt(ctx, g.n, cN + 30, y + 9.5, { size: 7.5, align: 'right' });
    txt(ctx, Math.round((g.wins / g.n) * 100) + '%', cW + 40, y + 9.5, { size: 7.5, align: 'right' });
    txt(ctx, money(g.net), cP, y + 9.5, { size: 7.5, bold: true, color: g.net >= 0 ? GREEN : RED, align: 'right' });
    y += 13;
  });
}

/* ---------- report sections ---------- */
function coverPage(ctx, list, title, subtitle, note) {
  header(ctx, title, subtitle);
  const st = summarize(list);
  const wins = list.filter((t) => t.pnl > 0).length;
  const boxes = [
    ['Net P&L', money(st.net), `${st.n} trades`, st.net >= 0 ? GREEN : RED],
    ['Win rate', Math.round(st.winRate * 100) + '%', `${wins} ${wins === 1 ? 'win' : 'wins'} / ${st.n - wins} ${st.n - wins === 1 ? 'loss' : 'losses'}`, INK],
    ['Profit factor', st.pf != null ? st.pf.toFixed(2) : '-', `Avg R ${st.avgR.toFixed(2)}`, INK],
    ['Avg win / avg loss', `${money(st.avgWin, false)} / ${money(st.avgLoss, false)}`, 'per trade', INK],
    ['Best / worst', `${money(st.best)} / ${money(st.worst)}`, 'single trade', INK],
    ['Followed plan', st.plan != null ? Math.round(st.plan * 100) + '%' : '-', 'of trades with it logged', INK]
  ];
  const gap = 8, bw = (PW - 2 * M - 5 * gap) / 6, by = M + 50;
  boxes.forEach(([label, value, sub, color], i) => {
    const x = M + i * (bw + gap);
    ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(x, by, bw, 52);
    txt(ctx, label, x + 8, by + 14, { size: 7.5, color: MUTED });
    txt(ctx, value, x + 8, by + 32, { size: value.length > 14 ? 10 : 14, bold: true, color });
    txt(ctx, sub, x + 8, by + 45, { size: 7, color: MUTED });
  });

  const toData = (obj, colorFn) => Object.entries(obj).map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value).map((d, i) => ({ ...d, color: colorFn(d, i) }));
  const strat = toData(groupCount(list, stratName), (d, i) => PALETTE[i % PALETTE.length]);
  const tf = toData(groupCount(list, tfName), (d, i) => PALETTE[(i + 4) % PALETTE.length]);
  const sess = toData(groupCount(list, (t) => t.session), (d) => SESSION_COLOR[d.name] || MUTED);
  const pnl = [{ name: 'Profit', value: +st.gp.toFixed(2), color: GREEN }, { name: 'Loss', value: +st.gl.toFixed(2), color: RED }]
    .filter((d) => d.value > 0);

  const cy = by + 52 + 14, cw = (PW - 2 * M - 3 * 10) / 4, ch = 262;
  const count = (v) => `${v} ${v === 1 ? 'trade' : 'trades'}`;
  pieBox(ctx, M, cy, cw, ch, 'Strategy', 'Share of trades', strat, count);
  pieBox(ctx, M + (cw + 10), cy, cw, ch, 'Time frame', 'Share of trades', tf, count);
  pieBox(ctx, M + 2 * (cw + 10), cy, cw, ch, 'Session', 'Share of trades', sess, count);
  pieBox(ctx, M + 3 * (cw + 10), cy, cw, ch, 'Profit & loss', 'Money won vs money lost (USD)', pnl, (v) => money(v, false));
  // performance tables under the charts
  const ty = cy + ch + 18, tw = (PW - 2 * M - 20) / 2;
  miniTable(ctx, M, ty, tw, 'Performance by strategy', perGroup(list, stratName));
  miniTable(ctx, M + tw + 20, ty, tw, 'Performance by market', perGroup(list, marketName));
  if (note) txt(ctx, note, M, PH - 24, { size: 7.5, color: MUTED });
}

function tablePages(doc, list, title, subtitle) {
  const cols = [
    { h: 'Date & time', w: 62, f: (t) => fmtDT(t.dt) },
    { h: 'Market', w: 46, f: marketName },
    { h: 'Side', w: 24, f: (t) => t.direction, color: (t) => (t.direction === 'Buy' ? GREEN : RED) },
    { h: 'Strategy', w: 68, f: stratName },
    { h: 'TF', w: 22, f: tfName },
    { h: 'Session', w: 40, f: (t) => t.session },
    { h: 'Entry', w: 38, r: true, f: (t) => t.entry },
    { h: 'SL', w: 38, r: true, f: (t) => t.sl },
    { h: 'TP', w: 38, r: true, f: (t) => (t.tp == null ? '-' : t.tp) },
    { h: 'Close', w: 38, r: true, f: (t) => t.close },
    { h: 'Exit', w: 38, f: (t) => t.exit },
    { h: 'Size', w: 26, r: true, f: (t) => t.size },
    { h: 'RR', w: 28, r: true, f: (t) => (t.rr != null ? Number(t.rr).toFixed(2) : '-') },
    { h: 'P&L (USD)', w: 50, r: true, bold: true, f: (t) => money(t.pnl), color: (t) => (t.pnl >= 0 ? GREEN : RED) },
    { h: 'Mood', w: 36, f: (t) => t.mood || '-' },
    { h: 'Plan', w: 22, f: (t) => (t.plan === true ? 'Yes' : t.plan === false ? 'No' : '-') },
    { h: 'Notes', w: 0, f: (t) => t.notes || '' }
  ];
  const used = cols.reduce((a, c) => a + c.w, 0);
  cols[cols.length - 1].w = PW - 2 * M - used;
  const xs = [];
  cols.reduce((x, c) => { xs.push(x); return x + c.w; }, M);

  let ctx = doc.newPage();
  const drawHead = (y) => {
    ctx.fillStyle = INK; ctx.fillRect(M, y, PW - 2 * M, 16);
    cols.forEach((c, i) => txt(ctx, c.h, c.r ? xs[i] + c.w - 3 : xs[i] + 3, y + 11, { size: 7.5, bold: true, color: '#fff', align: c.r ? 'right' : 'left' }));
    return y + 16;
  };
  header(ctx, 'All trades', subtitle);
  let y = drawHead(M + 46);
  list.forEach((t, idx) => {
    const cells = cols.map((c) => wrap(ctx, c.f(t), c.w - 6, 7.5, !!c.bold, 3));
    const h = Math.max(...cells.map((l) => l.length)) * 9 + 6;
    if (y + h > PH - 34) { ctx = doc.newPage(); header(ctx, 'All trades (continued)', subtitle); y = drawHead(M + 46); }
    if (idx % 2) { ctx.fillStyle = ZEBRA; ctx.fillRect(M, y, PW - 2 * M, h); }
    cols.forEach((c, i) => {
      cells[i].forEach((line, k) => txt(ctx, line, c.r ? xs[i] + c.w - 3 : xs[i] + 3, y + 10 + k * 9,
        { size: 7.5, bold: !!c.bold, color: c.color ? c.color(t) : INK, align: c.r ? 'right' : 'left' }));
    });
    y += h;
  });
  const net = list.reduce((a, t) => a + t.pnl, 0);
  if (y + 22 > PH - 34) { ctx = doc.newPage(); y = M + 10; }
  ctx.fillStyle = LINE; ctx.fillRect(M, y, PW - 2 * M, 1);
  txt(ctx, `Total: ${list.length} trades   Net P&L ${money(net)}`, PW - M, y + 14, { size: 9, bold: true, color: net >= 0 ? GREEN : RED, align: 'right' });
}

function photoPages(doc, photos, subtitle) {
  let ctx = null, slot = 0;
  photos.forEach(({ t, img }) => {
    if (!ctx || slot === 2) { ctx = doc.newPage(); header(ctx, 'Trade photos', subtitle); slot = 0; }
    const y = M + 50 + slot * 252;
    const lw = 330;
    txt(ctx, `${fmtDT(t.dt)} - ${marketName(t)} - ${t.direction}`, M, y + 12, { size: 10.5, bold: true });
    txt(ctx, `${stratName(t)} - ${tfName(t)} - ${t.session} session`, M, y + 25, { size: 8.5, color: MUTED });
    txt(ctx, money(t.pnl), M, y + 48, { size: 18, bold: true, color: t.pnl >= 0 ? GREEN : RED });
    const prices = `Entry ${t.entry}   SL ${t.sl}   TP ${t.tp == null ? '-' : t.tp}   Close ${t.close}   Exit ${t.exit}   Size ${t.size}   RR ${t.rr != null ? Number(t.rr).toFixed(2) : '-'}`;
    let yy = y + 66;
    wrap(ctx, prices, lw, 8.5, false, 3).forEach((l) => { txt(ctx, l, M, yy, { size: 8.5 }); yy += 11; });
    txt(ctx, `Mood: ${t.mood || '-'}    Followed plan: ${t.plan === true ? 'Yes' : t.plan === false ? 'No' : '-'}`, M, yy + 4, { size: 8.5, color: MUTED });
    yy += 22;
    txt(ctx, 'Notes', M, yy, { size: 8.5, bold: true });
    yy += 12;
    wrap(ctx, t.notes || 'No notes', lw, 8.5, false, 9).forEach((l) => { txt(ctx, l, M, yy, { size: 8.5, color: t.notes ? INK : MUTED }); yy += 11; });
    // photo, fitted inside a box on the right
    const bx = M + lw + 15, bw = PW - M - bx, bh = 226;
    ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(bx, y, bw, bh);
    const k = Math.min((bw - 8) / img.naturalWidth, (bh - 8) / img.naturalHeight);
    const iw = img.naturalWidth * k, ih = img.naturalHeight * k;
    ctx.drawImage(img, bx + (bw - iw) / 2, y + (bh - ih) / 2, iw, ih);
    slot++;
  });
}

const loadImg = (src) => new Promise((resolve, reject) => {
  const im = new Image();
  im.onload = () => resolve(im);
  im.onerror = () => reject(new Error('photo could not be read'));
  im.src = src;
});

/* ---------- PDF file writer (one JPEG per page) ---------- */
function makePdf(pages) {
  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let pos = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); pos += b.length; };
  const obj = (n, fn) => { offsets[n] = pos; push(`${n} 0 obj\n`); fn(); push('\nendobj\n'); };

  push(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 226, 227, 207, 211, 10])); // %PDF-1.4 + binary marker
  const count = pages.length;
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${count} >>`));
  pages.forEach((p, i) => {
    const pg = 3 + i * 3, ct = pg + 1, im = pg + 2;
    obj(pg, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
    const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
    obj(ct, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(im, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
      push(p.bytes);
      push('\nendstream');
    });
  });
  const total = 2 + count * 3;
  const xref = pos;
  push(`xref\n0 ${total + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= total; n++) push(String(offsets[n]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

/**
 * trades: the trades to include (already filtered)
 * getPhoto(trade): async, returns the photo data URL (only called for trades that have one)
 */
export async function buildReportPdf({ trades, title = 'Trade Journal Report', subtitle = '', getPhoto, maxPhotos = 40 }) {
  const list = trades.slice().sort((a, b) => new Date(b.dt) - new Date(a.dt));
  const full = `${subtitle}   |   Created ${fmtDT(new Date())} IST`;

  // fetch the photos first (one request each)
  const withPhoto = list.filter((t) => t.hasPhoto);
  const photos = [];
  for (const t of withPhoto.slice(0, maxPhotos)) {
    try {
      const src = await getPhoto(t);
      if (src) photos.push({ t, img: await loadImg(src) });
    } catch { /* skip a photo that cannot be loaded */ }
  }
  const note = withPhoto.length > maxPhotos ? `Photos are shown for the latest ${maxPhotos} of ${withPhoto.length} trades that have one.` : '';

  const doc = createDoc(`Trade Journal - ${subtitle}`);
  coverPage(doc.newPage(), list, title, full, note);
  tablePages(doc, list, title, full);
  if (photos.length) photoPages(doc, photos, full);
  doc.finish();
  return makePdf(doc.pages);
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
