// Phần vẽ sóng — chép từ music-wave/index.html (giữ đồng bộ khi sửa bên đó)
function extent() {
  const s = Math.min(W, H), k = opt.scale;
  switch (opt.style) {
    case 'circle': return { hw: s * 0.31 * k, hh: s * 0.31 * k };
    case 'bars': return { hw: W * 0.44 * k, hh: H * 0.21 * k };
    case 'mirror': return { hw: W * 0.44 * k, hh: H * 0.26 * k };
    case 'line': return { hw: W * 0.44 * k, hh: H * 0.22 * k };
    default: return { hw: W * 0.5 * k, hh: H * 0.2 * k };
  }
}
const PRESETS = { center: [.5, .5], top: [.5, 0], bottom: [.5, 1], left: [0, .5], right: [1, .5], tl: [0, 0], tr: [1, 0], bl: [0, 1], br: [1, 1] };
const clamp01 = v => Math.min(1, Math.max(0, v));

function drawCover(c, im, x, y, w, h) {
  const s = Math.max(w / im.width, h / im.height);
  const iw = im.width * s, ih = im.height * s;
  c.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function buildBg() {
  bgBlur.width = W; bgBlur.height = H;
  if (!img) return;
  // blur bằng cách thu nhỏ rồi phóng to (chạy được trên mọi trình duyệt)
  const sw = Math.max(8, Math.round(W / 28)), sh = Math.max(8, Math.round(H / 28));
  const s = document.createElement('canvas'); s.width = sw; s.height = sh;
  const sc = s.getContext('2d'); sc.imageSmoothingQuality = 'high';
  drawCover(sc, img, 0, 0, sw, sh);
  const m = document.createElement('canvas'); m.width = sw * 4; m.height = sh * 4;
  const mc = m.getContext('2d'); mc.imageSmoothingQuality = 'high';
  mc.drawImage(s, 0, 0, m.width, m.height);
  const b = bgBlur.getContext('2d'); b.imageSmoothingQuality = 'high';
  b.drawImage(m, 0, 0, W, H);
}


// ---------- visual ----------
const freq = new Uint8Array(1024), wave = new Uint8Array(2048);
let sm = new Float32Array(0), pulseS = 0, rot = 0, hue = 0, last = performance.now();
let parts = [];

function initParticles() {
  parts = Array.from({ length: 90 }, () => newParticle(true));
}
function newParticle(anyY) {
  const s = Math.min(W, H);
  return { x: Math.random() * W, y: anyY ? Math.random() * H : H + 10, r: (Math.random() * 2.2 + 0.6) * s / 1080,
    v: (Math.random() * 25 + 10) * s / 1080, a: Math.random() * 0.5 + 0.2, d: (Math.random() - 0.5) * 12 };
}

function getBands(n) {
  const out = new Float32Array(n);
  const minB = 2, maxB = 520; // ~43Hz → ~11kHz, chia theo thang log
  for (let i = 0; i < n; i++) {
    const a = minB * Math.pow(maxB / minB, i / n), b = minB * Math.pow(maxB / minB, (i + 1) / n);
    const lo = Math.floor(a), hi = Math.max(lo + 1, Math.floor(b));
    let s = 0; for (let k = lo; k < hi; k++) s += freq[k];
    let v = s / (hi - lo) / 255;
    v *= 1 + (i / n) * 0.7; // bù tần số cao
    out[i] = Math.min(1, Math.pow(v, 1.7) * opt.sens * 1.25);
  }
  return out;
}

function smoothBands(b, dt) {
  if (sm.length !== b.length) sm = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) sm[i] = Math.max(b[i], sm[i] - dt * 1.8);
  return sm;
}

function setGlow(color) {
  if (opt.glow) { ctx.shadowBlur = Math.min(W, H) * 0.018; ctx.shadowColor = color; }
  else ctx.shadowBlur = 0;
}

function drawBg(pulse) {
  ctx.save();
  if (img) {
    const z = 1.02 + pulse * 0.035;
    ctx.translate(W / 2, H / 2); ctx.scale(z, z);
    if (opt.bgMode === 'blur') ctx.drawImage(bgBlur, -W / 2, -H / 2, W, H);
    else drawCover(ctx, img, -W / 2, -H / 2, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1b1036'); g.addColorStop(1, '#0a2a3a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  ctx.fillStyle = `rgba(0,0,0,${opt.dark})`; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

function drawParticles(dt, pulse) {
  if (!opt.particles) return;
  ctx.fillStyle = '#fff';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    p.y -= p.v * dt * (1 + pulse * 7);
    p.x += p.d * dt;
    if (p.y < -10) parts[i] = newParticle(false);
    ctx.globalAlpha = p.a * (0.6 + pulse * 0.6);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + pulse * 0.8), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function circleLayout() {
  const s = Math.min(W, H);
  return { cx: opt.px * W, cy: opt.py * H, base: s * 0.16 * opt.scale, maxLen: s * 0.14 * opt.scale };
}

function drawCircle(b, pulse) {
  const { cx, cy, base, maxLen } = circleLayout();
  const R = base * (1 + pulse * 0.1);
  const n = b.length, total = n * 2;
  ctx.save(); ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, (2 * Math.PI * R / total) * 0.55);
  const r0 = R + ctx.lineWidth + R * 0.06;
  ctx.beginPath();
  for (let i = 0; i < total; i++) {
    const v = b[i < n ? i : total - 1 - i];
    const ang = -Math.PI / 2 + (i / total) * Math.PI * 2;
    const c = Math.cos(ang), s = Math.sin(ang), r1 = r0 + v * maxLen;
    ctx.moveTo(c * r0, s * r0); ctx.lineTo(c * r1, s * r1);
  }
  let stroke = opt.color;
  if (opt.rainbow && ctx.createConicGradient) {
    const g = ctx.createConicGradient(-Math.PI / 2, 0, 0);
    for (let k = 0; k <= 6; k++) { const t = k / 6; g.addColorStop(t, `hsl(${(hue + 300 * (t < .5 ? t : 1 - t) * 2) % 360},95%,62%)`); }
    stroke = g;
  }
  ctx.strokeStyle = stroke; setGlow(opt.rainbow ? `hsl(${hue},95%,62%)` : opt.color);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // ảnh bìa tròn
  ctx.save();
  ctx.rotate(rot);
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.clip();
  if (img) drawCover(ctx, img, -R, -R, R * 2, R * 2);
  else { const g = ctx.createLinearGradient(-R, -R, R, R); g.addColorStop(0, '#7c5cff'); g.addColorStop(1, '#00c2ff'); ctx.fillStyle = g; ctx.fillRect(-R, -R, R * 2, R * 2); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(3, R * 0.035); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
  ctx.restore();
}

function drawBars(b, mirror) {
  const k = opt.scale, totalW = W * 0.88 * k;
  const n = b.length, mx = opt.px * W - totalW / 2, bw = totalW / n;
  const lw = Math.max(1.5, bw * 0.62);
  const maxH = mirror ? H * 0.26 * k : H * 0.42 * k;
  const baseY = mirror ? opt.py * H : opt.py * H + maxH / 2;
  ctx.lineCap = 'round'; ctx.lineWidth = lw;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = mx + bw * (i + 0.5), h = b[i] * maxH;
    if (mirror) { ctx.moveTo(x, baseY - h); ctx.lineTo(x, baseY + h); }
    else { ctx.moveTo(x, baseY); ctx.lineTo(x, baseY - h); }
  }
  let stroke = opt.color;
  if (opt.rainbow) {
    const g = ctx.createLinearGradient(mx, 0, mx + totalW, 0);
    for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, `hsl(${(hue + k * 50) % 360},95%,62%)`);
    stroke = g;
  }
  ctx.strokeStyle = stroke; setGlow(opt.rainbow ? `hsl(${hue},95%,62%)` : opt.color);
  ctx.stroke(); ctx.shadowBlur = 0;
}

// Đường thẳng: nằm ngang khi im lặng, uốn cong mượt theo phổ (bass ở giữa, đối xứng trên/dưới)
function drawLine(b) {
  const k = opt.scale, n = b.length, total = n * 2;
  const tw = W * 0.88 * k, x0 = opt.px * W - tw / 2, cy = opt.py * H, maxH = H * 0.22 * k;
  const pts = [];
  pts.push([x0, 0]);
  for (let j = 0; j < total; j++) {
    const v = b[j < n ? n - 1 - j : j - n];
    const taper = Math.pow(Math.sin(Math.PI * (j + 1) / (total + 1)), 0.6);
    pts.push([x0 + tw * (j + 1) / (total + 1), v * taper * maxH]);
  }
  pts.push([x0 + tw, 0]);
  const curve = (sign, move) => {
    if (move) ctx.moveTo(pts[0][0], cy); else ctx.lineTo(pts[0][0], cy);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = cy + sign * (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], cy + sign * pts[i][1], mx, my);
    }
    ctx.lineTo(pts[pts.length - 1][0], cy);
  };
  let stroke = opt.color;
  if (opt.rainbow) {
    const g = ctx.createLinearGradient(x0, 0, x0 + tw, 0);
    for (let j = 0; j <= 6; j++) g.addColorStop(j / 6, `hsl(${(hue + 300 * (j <= 3 ? j : 6 - j) / 3) % 360},95%,62%)`);
    stroke = g;
  }
  // phần tô mờ giữa hai đường
  ctx.beginPath(); curve(-1, true);
  for (let i = pts.length - 2; i >= 1; i--) ctx.lineTo(pts[i][0], cy + pts[i][1]);
  ctx.closePath();
  ctx.globalAlpha = 0.15; ctx.fillStyle = stroke; ctx.fill(); ctx.globalAlpha = 1;
  // hai đường viền
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.004);
  ctx.strokeStyle = stroke; setGlow(opt.rainbow ? `hsl(${hue},95%,62%)` : opt.color);
  ctx.beginPath(); curve(-1, true); curve(1, true); ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawWave() {
  const k = opt.scale, N = 1024, cy = opt.py * H, amp = H * 0.32 * opt.sens * k;
  const ww = W * k, x0 = opt.px * W - ww / 2;
  const path = () => {
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const v = (wave[i] - 128) / 128, x = x0 + (i / (N - 1)) * ww, y = cy + v * amp;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
  };
  let stroke = opt.color;
  if (opt.rainbow) {
    const g = ctx.createLinearGradient(x0, 0, x0 + ww, 0);
    for (let j = 0; j <= 6; j++) g.addColorStop(j / 6, `hsl(${(hue + j * 50) % 360},95%,62%)`);
    stroke = g;
  }
  ctx.lineJoin = 'round'; ctx.strokeStyle = stroke;
  path(); ctx.globalAlpha = 0.25; ctx.lineWidth = Math.min(W, H) * 0.02; ctx.stroke();
  ctx.globalAlpha = 1; setGlow(opt.rainbow ? `hsl(${hue},95%,62%)` : opt.color);
  path(); ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.004); ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawText() {
  if (!opt.title && !opt.artist) return;
  const s = Math.min(W, H);
  ctx.save();
  ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = s * 0.012;
  ctx.textBaseline = 'alphabetic';
  const lyr = lyricsActive();
  if (opt.style === 'circle' && !lyr) {
    // chữ đi theo vòng tròn: nằm dưới, nếu không đủ chỗ thì lên trên
    const { cx, cy, base, maxLen } = circleLayout();
    const reach = base + maxLen * 0.75;
    const block = (opt.title ? s * 0.048 : 0) + (opt.artist ? s * 0.04 : 0);
    const limit = opt.progress ? H * 0.9 : H * 0.97;
    let y = cy + reach + s * 0.07;
    if (y + block - s * 0.046 > limit) y = cy - reach - s * 0.03 - block + s * 0.046;
    const mw = Math.max(s * 0.3, 2 * Math.min(cx, W - cx) - s * 0.06);
    ctx.textAlign = 'center';
    if (opt.title) { ctx.font = `700 ${s * 0.046}px ${FONT}`; ctx.fillText(opt.title, cx, y, mw); y += s * 0.048; }
    if (opt.artist) { ctx.globalAlpha = 0.8; ctx.font = `500 ${s * 0.03}px ${FONT}`; ctx.fillText(opt.artist, cx, y, mw); }
  } else {
    // nếu sóng nằm phía trên thì đưa chữ xuống góc dưới trái
    ctx.textAlign = 'left';
    // khi có lời karaoke: tên bài ở góc trên trái (hoặc dưới trái nếu lời đặt phía trên)
    const atBottom = lyr ? opt.lyricPos === 'top' : opt.py * H - extent().hh < H * 0.25;
    let y = atBottom ? (opt.progress ? H * 0.86 : H * 0.93) - (opt.artist ? s * 0.05 : 0) : H * 0.1 + s * 0.03;
    if (opt.title) { ctx.font = `700 ${s * 0.05}px ${FONT}`; ctx.fillText(opt.title, W * 0.06, y, W * 0.88); y += s * 0.05; }
    if (opt.artist) { ctx.globalAlpha = 0.8; ctx.font = `500 ${s * 0.032}px ${FONT}`; ctx.fillText(opt.artist, W * 0.06, y, W * 0.88); }
  }
  ctx.restore();
}

