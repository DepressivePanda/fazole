'use strict';
// ===== Kreslení fazolí, klobouků a předmětů =====

// Tělo fazole: střed v (0,0), čelo směřuje doprava (+x). Výška ~28, šířka ~22.
function beanPath(ctx, w = 11, h = 14) {
  ctx.beginPath();
  ctx.moveTo(1, -h);
  ctx.bezierCurveTo(w + 3, -h, w + 4, h, 0, h);
  ctx.bezierCurveTo(-w, h, -w - 1.5, h * 0.35, -w * 0.42, 0);
  ctx.bezierCurveTo(-w - 1.5, -h * 0.35, -w, -h, 1, -h);
  ctx.closePath();
}

// o: {type, hat, facing, look:[x,y], blink, mouth:'smile'|'o'|'grit'|'happy'|'sad', walk, squashX, squashY, seed, scale, alpha}
function drawBean(ctx, x, y, o) {
  const t = o.type, col = t.color;
  ctx.save();
  ctx.translate(x, y);
  if (o.scale) ctx.scale(o.scale, o.scale);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.scale((o.facing || 1) * (o.squashX || 1), o.squashY || 1);
  if (o.tilt) ctx.rotate(o.tilt);

  // nožičky
  const wk = o.walk || 0;
  ctx.fillStyle = shade(col, -0.5);
  ctx.beginPath(); ctx.ellipse(-4 + Math.sin(wk) * 2.5, 13.5 - Math.max(0, Math.cos(wk)) * 1.5, 3.6, 2.2, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(5 - Math.sin(wk) * 2.5, 13.5 - Math.max(0, -Math.cos(wk)) * 1.5, 3.6, 2.2, 0, 0, TAU); ctx.fill();

  // tělo
  beanPath(ctx);
  const grd = ctx.createRadialGradient(-2, -7, 1, 1, 0, 17);
  grd.addColorStop(0, shade(col, 0.45));
  grd.addColorStop(0.55, col);
  grd.addColorStop(1, shade(col, -0.35));
  ctx.fillStyle = grd; ctx.fill();
  ctx.lineWidth = 1.3; ctx.strokeStyle = shade(col, -0.6); ctx.stroke();

  if (t.spots) {
    ctx.save(); beanPath(ctx); ctx.clip();
    ctx.fillStyle = t.spots; ctx.globalAlpha *= 0.75;
    let sd = (o.seed || 1) * 9301;
    const rr = () => { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; };
    for (let i = 0; i < 9; i++) {
      ctx.beginPath(); ctx.ellipse(-10 + rr() * 22, -13 + rr() * 26, 1.5 + rr() * 2.5, 1 + rr() * 1.8, rr() * 3, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // lesk
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(-3.5, -8, 2.2, 4.2, 0.35, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.ellipse(-5.5, 3, 1.2, 2.2, 0.2, 0, TAU); ctx.fill();

  // tvářičky
  ctx.fillStyle = 'rgba(255,90,120,0.35)';
  ctx.beginPath(); ctx.ellipse(1.5, 1.5, 2.6, 1.6, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(11, 1, 2, 1.5, 0, 0, TAU); ctx.fill();

  // oči
  const lx = o.look ? o.look[0] : 1, ly = o.look ? o.look[1] : 0;
  const eyes = [[4, -4], [9.3, -4.3]];
  for (const [ex, ey] of eyes) {
    if (o.blink) {
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(ex - 2, ey); ctx.quadraticCurveTo(ex, ey + 1.5, ex + 2, ey); ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(ex, ey, 2.5, 3.3, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.fillStyle = '#1b120c';
      ctx.beginPath(); ctx.arc(ex + lx * 1.1, ey + ly * 1.3, 1.45, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex + lx * 1.1 - 0.5, ey + ly * 1.3 - 0.6, 0.5, 0, TAU); ctx.fill();
    }
  }
  if (o.mouth === 'grit' || o.mouth === 'angry') {
    ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(1.5, -8.5); ctx.lineTo(5.5, -7); ctx.moveTo(11.5, -8.8); ctx.lineTo(7.5, -7.3); ctx.stroke();
  }
  // pusa
  ctx.strokeStyle = '#2a1a10'; ctx.fillStyle = '#5a1a1a'; ctx.lineWidth = 1.2;
  const m = o.mouth || 'smile';
  if (m === 'o') { ctx.beginPath(); ctx.ellipse(7, 3.5, 1.8, 2.3, 0, 0, TAU); ctx.fill(); }
  else if (m === 'grit') { ctx.fillStyle = '#fff'; ctx.fillRect(4.5, 2.2, 5, 2.4); ctx.strokeRect(4.5, 2.2, 5, 2.4); ctx.beginPath(); ctx.moveTo(7, 2.2); ctx.lineTo(7, 4.6); ctx.stroke(); }
  else if (m === 'happy') { ctx.beginPath(); ctx.moveTo(3.5, 1.8); ctx.quadraticCurveTo(7, 8, 10.5, 1.6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (m === 'sad') { ctx.beginPath(); ctx.moveTo(4.5, 4.5); ctx.quadraticCurveTo(7, 2, 9.5, 4.5); ctx.stroke(); }
  else { ctx.beginPath(); ctx.moveTo(4.5, 2.2); ctx.quadraticCurveTo(7, 5, 9.6, 2); ctx.stroke(); }

  drawHat(ctx, o.hat, col);
  ctx.restore();
}

function drawHat(ctx, hat, col) {
  ctx.save();
  ctx.translate(1, -13.5);
  switch (hat) {
    case 'masle': {
      ctx.translate(-4, 1); ctx.rotate(-0.35);
      ctx.fillStyle = '#ff4f8b'; ctx.strokeStyle = '#b3165a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-9, -8, -9, 1); ctx.quadraticCurveTo(-8, 6, 0, 0); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(9, -8, 9, 1); ctx.quadraticCurveTo(8, 6, 0, 0); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-5, -2.5, 2, 1, -0.5, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(5, -2.5, 2, 1, 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e0306f'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    }
    case 'koruna': {
      ctx.translate(0, 1);
      const g = ctx.createLinearGradient(0, -10, 0, 0); g.addColorStop(0, '#fff1a0'); g.addColorStop(1, '#e0a800');
      ctx.fillStyle = g; ctx.strokeStyle = '#9a6b00'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-8, -9); ctx.lineTo(-3.5, -4.5); ctx.lineTo(0, -11); ctx.lineTo(3.5, -4.5); ctx.lineTo(8, -9); ctx.lineTo(7, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff3366'; ctx.beginPath(); ctx.arc(0, -3, 1.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#33c3ff'; ctx.beginPath(); ctx.arc(-4.5, -2.2, 1.1, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(4.5, -2.2, 1.1, 0, TAU); ctx.fill();
      break;
    }
    case 'kulich': {
      ctx.translate(0, 3);
      ctx.fillStyle = '#e53935'; ctx.strokeStyle = '#8e1b1b'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(-8.5, -5, 17, 2.2); ctx.fillRect(-9.5, -1.2, 19, 3);
      ctx.beginPath(); ctx.arc(0, -10, 3.2, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ccc'; ctx.stroke();
      break;
    }
    case 'kuchar': {
      ctx.translate(0, 2);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#b8b8b8'; ctx.lineWidth = 1;
      ctx.fillRect(-6, -5, 12, 5); ctx.strokeRect(-6, -5, 12, 5);
      ctx.beginPath(); ctx.arc(-4.5, -8, 4.5, 0, TAU); ctx.arc(0, -11, 5, 0, TAU); ctx.arc(4.5, -8, 4.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(-4.5, -8, 4.5, Math.PI * 0.8, Math.PI * 1.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -11, 5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(4.5, -8, 4.5, Math.PI * 1.3, Math.PI * 0.2); ctx.stroke();
      break;
    }
    case 'cylindr': {
      ctx.translate(0, 2); ctx.rotate(0.12);
      ctx.fillStyle = '#222'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 2.5, 0, 0, TAU); ctx.fill();
      ctx.fillRect(-6, -14, 12, 14);
      ctx.fillStyle = '#c62828'; ctx.fillRect(-6, -4.5, 12, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-4.5, -13, 2, 8);
      break;
    }
    case 'kovboj': {
      ctx.translate(0, 2); ctx.rotate(-0.08);
      ctx.fillStyle = '#9c6a3c'; ctx.strokeStyle = '#5b3a1c'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 3, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6.5, 0); ctx.quadraticCurveTo(-7, -10, -2, -9); ctx.quadraticCurveTo(0, -7, 2, -9); ctx.quadraticCurveTo(7, -10, 6.5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3b2412'; ctx.fillRect(-6.3, -3, 12.6, 2);
      break;
    }
    case 'kvetina': {
      ctx.translate(-2, 1);
      ctx.strokeStyle = '#3a9a28'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-2, -6, 1, -11); ctx.stroke();
      ctx.fillStyle = '#58c13d'; ctx.beginPath(); ctx.ellipse(3, -5, 3.5, 1.6, -0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ctx.beginPath(); ctx.ellipse(1 + Math.cos(a) * 3.4, -12 + Math.sin(a) * 3.4, 2.4, 1.5, a, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffc107'; ctx.beginPath(); ctx.arc(1, -12, 2.2, 0, TAU); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// Předměty a projektily, střed v (0,0)
function drawItem(ctx, kind, t = 0) {
  switch (kind) {
    case 'rocket': {
      ctx.fillStyle = '#ffb300';
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-14 - Math.random() * 6, -2.5); ctx.lineTo(-14 - Math.random() * 6, 2.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4caf50';
      ctx.beginPath(); ctx.moveTo(-7, -2); ctx.lineTo(-11, -6); ctx.lineTo(-4, -2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-7, 2); ctx.lineTo(-11, 6); ctx.lineTo(-4, 2); ctx.closePath(); ctx.fill();
      const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, '#ff7b6b'); g.addColorStop(1, '#a61b1b');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 4, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5c0f0f'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(4, -1, 1.2, 0, TAU); ctx.fill();
      break;
    }
    case 'pod': {
      const g = ctx.createLinearGradient(0, -5, 0, 5); g.addColorStop(0, '#a5e06a'); g.addColorStop(1, '#3d8b26');
      ctx.fillStyle = g; ctx.strokeStyle = '#25601a'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-6, -6, 0, -5); ctx.quadraticCurveTo(7, -5, 8, 0); ctx.quadraticCurveTo(6, 5, 0, 5); ctx.quadraticCurveTo(-6, 5, -8, 0); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      for (let i = -4; i <= 4; i += 4) { ctx.beginPath(); ctx.arc(i, -0.5, 2, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#25601a'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(11, -2); ctx.stroke();
      break;
    }
    case 'chilli': case 'chilliBit': {
      const s = kind === 'chilli' ? 1 : 0.6;
      ctx.scale(s, s);
      ctx.fillStyle = '#e53935'; ctx.strokeStyle = '#8e0000'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-6, -3); ctx.quadraticCurveTo(4, -6, 10, 4); ctx.quadraticCurveTo(2, 1, -6, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-1, -2.5, 3, 0.9, -0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#43a047'; ctx.beginPath(); ctx.ellipse(-7, 0, 2.5, 3.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-11, -3); ctx.stroke();
      break;
    }
    case 'fart': {
      ctx.save(); ctx.scale(0.5, 0.5);
      beanPath(ctx); ctx.fillStyle = '#8d6e63'; ctx.fill(); ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,200,60,0.8)'; ctx.lineWidth = 1.2;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 4, -9); ctx.quadraticCurveTo(i * 4 + 2, -12, i * 4, -15); ctx.stroke(); }
      break;
    }
    case 'can': {
      const g = ctx.createLinearGradient(-7, 0, 7, 0); g.addColorStop(0, '#9e9e9e'); g.addColorStop(0.4, '#f5f5f5'); g.addColorStop(1, '#757575');
      ctx.fillStyle = g; ctx.fillRect(-7, -9, 14, 18);
      ctx.fillStyle = '#ff7043'; ctx.fillRect(-7, -5, 14, 10);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 4px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('FAZOLE', 0, 0.3);
      ctx.fillStyle = '#bdbdbd'; ctx.beginPath(); ctx.ellipse(0, -9, 7, 2, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#616161'; ctx.lineWidth = 0.7; ctx.stroke();
      break;
    }
    case 'beanBit': case 'beanBomb': {
      ctx.save(); ctx.scale(0.42, 0.42); beanPath(ctx); ctx.fillStyle = kind === 'beanBit' ? '#d84315' : '#c8383a'; ctx.fill(); ctx.strokeStyle = '#4e1408'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
      break;
    }
    case 'tnt': {
      ctx.fillStyle = '#d32f2f'; ctx.strokeStyle = '#7f0000'; ctx.lineWidth = 1;
      roundRect(ctx, -4, -9, 8, 18, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-2.5, -7, 1.6, 13);
      ctx.fillStyle = '#43a047'; ctx.beginPath(); ctx.ellipse(0, -10, 3.5, 2, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -11); ctx.quadraticCurveTo(3, -15, 1, -18); ctx.stroke();
      if (Math.floor(t / 3) % 2 === 0) { ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.arc(1, -18.5, 2, 0, TAU); ctx.fill(); }
      break;
    }
    case 'mine': {
      ctx.fillStyle = '#37474f'; ctx.strokeStyle = '#102027'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 1, 7, 4, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#546e7a'; ctx.beginPath(); ctx.ellipse(0, -1, 5, 2.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = t ? '#ff1744' : '#7a1a1a'; ctx.beginPath(); ctx.arc(0, -2.5, 1.6, 0, TAU); ctx.fill();
      if (t) { ctx.fillStyle = 'rgba(255,23,68,0.35)'; ctx.beginPath(); ctx.arc(0, -2.5, 4, 0, TAU); ctx.fill(); }
      break;
    }
    case 'sprout': {
      ctx.fillStyle = '#5d4037';
      const k = Math.sin(t * 0.5) * 2;
      ctx.fillRect(-3 + k * 0.5, 3, 1.5, 4); ctx.fillRect(1.5 - k * 0.5, 3, 1.5, 4);
      ctx.save(); ctx.scale(0.42, 0.42); beanPath(ctx); ctx.fillStyle = '#e8c48a'; ctx.fill(); ctx.strokeStyle = '#6d4c2a'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(2.5, -1.5, 1.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(3, -1.5, 0.7, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4caf50'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -5.5); ctx.quadraticCurveTo(-1, -10, 2, -12); ctx.stroke();
      ctx.fillStyle = '#66bb6a'; ctx.beginPath(); ctx.ellipse(5, -12, 4, 2, -0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(-1, -11, 3, 1.6, 0.5, 0, TAU); ctx.fill();
      break;
    }
    case 'spoon': {
      ctx.fillStyle = '#c68a4e'; ctx.strokeStyle = '#7a4f24'; ctx.lineWidth = 0.8;
      ctx.fillRect(0, -1.3, 16, 2.6); ctx.strokeRect(0, -1.3, 16, 2.6);
      ctx.beginPath(); ctx.ellipse(19, 0, 5, 3.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    }
    case 'peashooter': {
      ctx.fillStyle = '#43a047'; ctx.strokeStyle = '#1b5e20'; ctx.lineWidth = 0.9;
      ctx.fillRect(0, -2.5, 16, 5); ctx.strokeRect(0, -2.5, 16, 5);
      ctx.fillStyle = '#2e7d32'; ctx.fillRect(14, -3.5, 4, 7);
      ctx.fillStyle = '#a5d66f'; ctx.fillRect(2, -2, 10, 1.2);
      break;
    }
    case 'bazooka': {
      ctx.fillStyle = '#558b2f'; ctx.strokeStyle = '#1b3a0a'; ctx.lineWidth = 0.9;
      ctx.fillRect(-4, -3.2, 22, 6.4); ctx.strokeRect(-4, -3.2, 22, 6.4);
      ctx.fillStyle = '#33691e'; ctx.fillRect(16, -4, 4, 8); ctx.fillRect(-5, -4, 3, 8);
      ctx.fillStyle = '#795548'; ctx.fillRect(4, 3, 3, 4);
      break;
    }
  }
}

function drawCrate(ctx, kind) {
  if (kind === 'hp') {
    ctx.fillStyle = '#fafafa'; ctx.strokeStyle = '#9e9e9e'; ctx.lineWidth = 1;
    roundRect(ctx, -9, -9, 18, 18, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e53935'; ctx.fillRect(-2.5, -6.5, 5, 13); ctx.fillRect(-6.5, -2.5, 13, 5);
  } else {
    const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, '#d7a15f'); g.addColorStop(1, '#a0682e');
    ctx.fillStyle = g; ctx.strokeStyle = '#6b4116'; ctx.lineWidth = 1;
    roundRect(ctx, -9, -9, 18, 18, 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, 9); ctx.moveTo(9, -9); ctx.lineTo(-9, 9); ctx.stroke();
    ctx.fillStyle = '#c8383a'; ctx.beginPath(); ctx.ellipse(0, 0, 3.2, 4.2, 0.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6b1010'; ctx.stroke();
  }
}

function drawParachute(ctx, sway) {
  ctx.save(); ctx.rotate(sway);
  ctx.strokeStyle = 'rgba(60,60,60,0.7)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(-17, -30); ctx.moveTo(8, -8); ctx.lineTo(17, -30); ctx.moveTo(0, -9); ctx.lineTo(0, -34); ctx.stroke();
  const cols = ['#ff5252', '#fff', '#ff5252', '#fff', '#ff5252'];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = cols[i];
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.arc(0, -30, 20, Math.PI + i * Math.PI / 5, Math.PI + (i + 1) * Math.PI / 5); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(0, -30, 20, Math.PI, 0); ctx.stroke();
  ctx.restore();
}

function drawGrave(ctx, col) {
  ctx.fillStyle = '#c1663b'; ctx.strokeStyle = '#7a3518'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-7, -4); ctx.lineTo(7, -4); ctx.lineTo(5, 8); ctx.lineTo(-5, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d97a4b'; ctx.fillRect(-8, -6, 16, 3.5); ctx.strokeRect(-8, -6, 16, 3.5);
  ctx.fillStyle = col; ctx.fillRect(-6, 1, 12, 2.5);
  ctx.strokeStyle = '#3a9a28'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(-1, -12, 1, -16); ctx.stroke();
  ctx.fillStyle = '#58c13d';
  ctx.beginPath(); ctx.ellipse(4.5, -14, 4, 2, -0.4, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-3, -12, 3.5, 1.8, 0.5, 0, TAU); ctx.fill();
}

function drawStar(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}
