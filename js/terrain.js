'use strict';
// ===== Zničitelný terén =====
class Terrain {
  constructor(themeId) {
    this.theme = THEMES[themeId];
    this.solid = new Uint8Array(W * H);
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.g = this.canvas.getContext('2d');
    this.waterY = H - 70;
    this.generate();
    this.paint();
  }

  isSolid(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    return this.solid[(y | 0) * W + (x | 0)] === 1;
  }

  generate() {
    const s = this.solid;
    const waves = [];
    for (let i = 0; i < 5; i++) waves.push({ a: rand(25, 95) / (i * 0.8 + 1), f: rand(0.0018, 0.0036) * (i + 1), p: rand(0, TAU) });
    const base = H * rand(0.5, 0.58);
    const nv = []; for (let i = 0; i < W / 30 + 3; i++) nv.push(rand(-1, 1));
    const vnoise = x => { const i = Math.floor(x / 30), t = (x % 30) / 30, u = t * t * (3 - 2 * t); return lerp(nv[i], nv[i + 1], u); };
    const tops = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let h = base;
      for (const w of waves) h += w.a * Math.sin(x * w.f + w.p);
      h += vnoise(x) * 10;
      const e = smooth(30, 240, x) * smooth(30, 240, W - x);
      tops[x] = lerp(H + 80, h, e);
    }
    // kaňony – rozdělí krajinu na ostrovy
    const gaps = randi(0, 2);
    for (let g = 0; g < gaps; g++) {
      const cx = rand(W * 0.28, W * 0.72), gw = rand(50, 110);
      for (let x = Math.max(0, (cx - gw) | 0); x < Math.min(W, cx + gw); x++) {
        const k = smooth(gw, gw * 0.35, Math.abs(x - cx));
        tops[x] = lerp(tops[x], H + 80, k * rand(0.98, 1));
      }
    }
    // kopečky/věže
    const bumps = randi(1, 3);
    for (let b = 0; b < bumps; b++) {
      const cx = rand(350, W - 350), bw = rand(60, 120), bh = rand(80, 170);
      for (let x = Math.max(0, (cx - bw) | 0); x < Math.min(W, cx + bw); x++) {
        const k = Math.cos(((x - cx) / bw) * Math.PI / 2);
        if (tops[x] < H) tops[x] -= bh * k * k;
      }
    }
    for (let x = 0; x < W; x++) {
      const t = Math.max(0, Math.ceil(tops[x]));
      for (let y = t; y < H; y++) s[y * W + x] = 1;
    }
    // jeskyně
    this.preCave = s.slice();
    const caves = randi(3, 6);
    for (let c = 0; c < caves; c++) {
      const cx = rand(250, W - 250) | 0;
      const top = tops[cx];
      if (top > this.waterY - 120) continue;
      const cy = top + rand(70, Math.min(180, this.waterY - top - 60));
      this.fillEllipse(cx, cy, rand(40, 110), rand(22, 48), 0, true);
    }
    // létající ostrovy
    const isl = randi(1, 3);
    for (let i = 0; i < isl; i++) {
      const cx = rand(300, W - 300) | 0, rx = rand(70, 150), ry = rand(22, 40);
      const cy = Math.min(tops[cx] - rand(170, 280), base - 160);
      if (cy < 120) continue;
      const wob = rand(0, TAU);
      for (let dy = -ry * 0.45; dy <= ry; dy++) {
        const k = dy < 0 ? 1 - (dy / (ry * 0.45)) ** 2 : 1 - (dy / ry) ** 2;
        if (k <= 0) continue;
        const half = rx * Math.sqrt(k);
        for (let dx = -half; dx <= half; dx++) {
          const n = Math.sin(dx * 0.08 + wob) * 4;
          if (dy > ry - 6 + n && Math.abs(dx) > half * 0.5) continue;
          const x = (cx + dx) | 0, y = (cy + dy) | 0;
          if (x >= 0 && x < W && y >= 0 && y < H) s[y * W + x] = 1;
        }
      }
    }
  }

  fillEllipse(cx, cy, rx, ry, val, noisy) {
    const s = this.solid, ph = rand(0, TAU);
    for (let y = Math.max(0, (cy - ry - 6) | 0); y < Math.min(H, cy + ry + 6); y++) {
      for (let x = Math.max(0, (cx - rx - 6) | 0); x < Math.min(W, cx + rx + 6); x++) {
        const a = Math.atan2(y - cy, x - cx);
        const n = noisy ? 1 + Math.sin(a * 3 + ph) * 0.12 : 1;
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < n) s[y * W + x] = val;
      }
    }
  }

  maskCanvas(src) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H), d = img.data, s = src || this.solid;
    for (let i = 0; i < s.length; i++) if (s[i]) { const j = i * 4; d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = 255; }
    g.putImageData(img, 0, 0);
    return c;
  }

  paintBack() {
    // tmavá zadní stěna jeskyní
    const s = this.solid, pc = this.preCave;
    const cave = new Uint8Array(W * H);
    let any = false;
    for (let i = 0; i < s.length; i++) if (pc[i] && !s[i]) { cave[i] = 1; any = true; }
    this.preCave = null;
    if (!any) { this.back = null; return; }
    const c = this.maskCanvas(cave), g = c.getContext('2d');
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = shade(this.theme.soilDark, -0.45); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = shade(this.theme.soilDark, rand(-0.6, -0.25));
      g.beginPath(); g.ellipse(rand(0, W), rand(0, H), rand(2, 7), rand(1.5, 5), rand(0, TAU), 0, TAU); g.fill();
    }
    this.back = c;
  }

  paint() {
    const th = this.theme, g = this.g;
    this.paintBack();
    const mask = this.maskCanvas();
    g.clearRect(0, 0, W, H);
    g.drawImage(mask, 0, 0);
    g.globalCompositeOperation = 'source-in';
    const grd = g.createLinearGradient(0, 300, 0, H);
    grd.addColorStop(0, th.soil); grd.addColorStop(1, th.soilDark);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-atop';
    // drobné skvrnky
    const n = (W * H) / 140;
    for (let i = 0; i < n; i++) {
      g.fillStyle = pick(th.speck); g.globalAlpha = rand(0.25, 0.7);
      g.beginPath(); g.ellipse(rand(0, W), rand(0, H), rand(1, 3.2), rand(0.8, 2.2), rand(0, TAU), 0, TAU); g.fill();
    }
    // kamínky
    g.globalAlpha = 1;
    for (let i = 0; i < 260; i++) {
      const x = rand(0, W), y = rand(350, H), r = rand(3, 8);
      g.fillStyle = shade(th.soil, -0.3);
      g.beginPath(); g.ellipse(x, y, r, r * 0.75, rand(0, TAU), 0, TAU); g.fill();
      g.fillStyle = shade(th.soil, 0.25);
      g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.25, r * 0.45, r * 0.3, 0, 0, TAU); g.fill();
    }
    // horní vrstva (tráva / poleva / sníh)
    const top = document.createElement('canvas'); top.width = W; top.height = H;
    const tg = top.getContext('2d');
    tg.drawImage(mask, 0, 0);
    tg.globalCompositeOperation = 'destination-out';
    tg.drawImage(mask, 0, 13);
    tg.globalCompositeOperation = 'source-in';
    tg.fillStyle = th.top; tg.fillRect(0, 0, W, H);
    tg.globalCompositeOperation = 'source-atop';
    // tmavší spodní lem
    const lower = document.createElement('canvas'); lower.width = W; lower.height = H;
    const lg = lower.getContext('2d');
    lg.drawImage(mask, 0, 0); lg.globalCompositeOperation = 'destination-out'; lg.drawImage(mask, 0, 6);
    lg.globalCompositeOperation = 'source-in'; lg.fillStyle = th.topLight; lg.fillRect(0, 0, W, H);
    tg.globalAlpha = 1;
    // ozdoby horní vrstvy
    if (th.sprinkles) {
      const cols = ['#fff', '#ffe066', '#7fd8ff', '#9cff8a', '#ff5e7e'];
      for (let i = 0; i < 9000; i++) {
        tg.fillStyle = pick(cols);
        tg.save(); tg.translate(rand(0, W), rand(0, H)); tg.rotate(rand(0, TAU)); tg.fillRect(-2, -0.8, 4, 1.6); tg.restore();
      }
    } else {
      for (let i = 0; i < 12000; i++) {
        tg.fillStyle = Math.random() < 0.5 ? th.topDark : th.topLight;
        tg.globalAlpha = 0.5;
        tg.fillRect(rand(0, W), rand(0, H), 2, 2);
      }
    }
    tg.globalAlpha = 1;
    g.globalCompositeOperation = 'source-atop';
    g.drawImage(top, 0, 0);
    g.drawImage(lower, 0, 0);
    // stín pod horní vrstvou
    g.globalCompositeOperation = 'source-over';
    // stébla trávy
    if (th.blades) {
      const s = this.solid;
      g.lineCap = 'round';
      for (let x = 2; x < W - 2; x += 3) {
        for (let y = 1; y < H - 1; y++) {
          const i = y * W + x;
          if (s[i] && !s[i - W]) {
            if (Math.random() < 0.8) {
              const h = rand(3, 8);
              g.strokeStyle = Math.random() < 0.5 ? th.top : th.topDark;
              g.lineWidth = 1.6;
              g.beginPath(); g.moveTo(x, y + 2); g.quadraticCurveTo(x + rand(-2, 2), y - h * 0.5, x + rand(-3, 3), y - h); g.stroke();
            }
            if (Math.random() < 0.012) this.flower(g, x, y);
            y += 14;
          }
        }
      }
    }
    if (th.amb === 'snow') {
      // rampouchy pod převisy
      const s = this.solid;
      g.fillStyle = 'rgba(220,235,255,0.85)';
      for (let x = 2; x < W - 2; x += 5) {
        for (let y = 1; y < this.waterY - 10; y++) {
          const i = y * W + x;
          if (s[i] && !s[i + W] && Math.random() < 0.35) {
            const l = rand(4, 12);
            g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x + 2, y); g.lineTo(x, y + l); g.closePath(); g.fill();
          }
        }
      }
    }
  }

  flower(g, x, y) {
    const cols = ['#ff6b8b', '#ffd93d', '#ffffff', '#b28dff', '#ff9f43'];
    g.strokeStyle = '#3e9a25'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x, y - 9); g.stroke();
    g.fillStyle = pick(cols);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.beginPath(); g.arc(x + Math.cos(a) * 2.6, y - 10 + Math.sin(a) * 2.6, 2, 0, TAU); g.fill(); }
    g.fillStyle = '#ffcc33'; g.beginPath(); g.arc(x, y - 10, 1.6, 0, TAU); g.fill();
  }

  carve(cx, cy, r) {
    const s = this.solid, r2 = r * r;
    const y0 = Math.max(0, (cy - r) | 0), y1 = Math.min(H - 1, (cy + r) | 0);
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy, hw = Math.sqrt(Math.max(0, r2 - dy * dy));
      const x0 = Math.max(0, (cx - hw) | 0), x1 = Math.min(W - 1, (cx + hw) | 0);
      s.fill(0, y * W + x0, y * W + x1 + 1);
    }
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    g.globalCompositeOperation = 'source-atop';
    g.strokeStyle = this.theme.rim; g.globalAlpha = 0.75; g.lineWidth = 6;
    g.beginPath(); g.arc(cx, cy, r + 2.5, 0, TAU); g.stroke();
    g.globalAlpha = 0.35; g.lineWidth = 6;
    g.beginPath(); g.arc(cx, cy, r + 7, 0, TAU); g.stroke();
    g.restore();
  }

  addStalk(cx, cy, ang) {
    const s = this.solid, c = Math.cos(ang), sn = Math.sin(ang), L = 44, T = 5.5;
    for (let y = (cy - 50) | 0; y < cy + 50; y++) {
      for (let x = (cx - 50) | 0; x < cx + 50; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const dx = x - cx, dy = y - cy;
        const lx = dx * c + dy * sn, ly = -dx * sn + dy * c;
        if (Math.abs(lx) <= L && Math.abs(ly) <= T) s[y * W + x] = 1;
      }
    }
    const g = this.g;
    g.save(); g.translate(cx, cy); g.rotate(ang);
    drawStalk(g, L, T);
    g.restore();
  }
}

function drawStalk(g, L, T) {
  const grd = g.createLinearGradient(0, -T, 0, T);
  grd.addColorStop(0, '#9be36b'); grd.addColorStop(0.5, '#4caf37'); grd.addColorStop(1, '#2e7d22');
  g.fillStyle = grd;
  roundRect(g, -L, -T, L * 2, T * 2, T); g.fill();
  g.strokeStyle = '#1f5c17'; g.lineWidth = 1.2; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-L + 5, -T + 2.5); g.lineTo(L - 5, -T + 2.5); g.stroke();
  // uzlíky a lístky
  for (let i = -L + 14; i < L - 6; i += 22) {
    g.fillStyle = '#2e7d22'; g.fillRect(i, -T, 2, T * 2);
    g.fillStyle = '#6fd44a';
    g.beginPath(); g.ellipse(i + 5, -T - 4, 7, 3, -0.5, 0, TAU); g.fill();
    g.strokeStyle = '#2e7d22'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(i, -T); g.lineTo(i + 10, -T - 7); g.stroke();
  }
}
