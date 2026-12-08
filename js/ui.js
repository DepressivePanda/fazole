'use strict';
// ===== Menu, ovládání a hlavní smyčka =====
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;
let game = null, dpr = 1, paused = false, mode = 'menu';

const DEFAULT_SETUP = {
  teams: [
    { name: 'Fazolky', type: 'red', hat: 'masle', ai: false },
    { name: 'Bobíci', type: 'pinto', hat: 'cylindr', ai: true },
  ],
  beans: 3, turnTime: 45, theme: 'random', aiLevel: 0.6,
};
let setup = loadSetup();

function loadSetup() {
  try {
    const s = JSON.parse(localStorage.getItem('fazole-setup'));
    if (s && Array.isArray(s.teams) && s.teams.length >= 2) return Object.assign({}, DEFAULT_SETUP, s);
  } catch (e) { /* nic */ }
  return JSON.parse(JSON.stringify(DEFAULT_SETUP));
}
function saveSetup() { try { localStorage.setItem('fazole-setup', JSON.stringify(setup)); } catch (e) { /* nic */ } }

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(innerWidth * dpr);
  cv.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

// ---------- režimy ----------
function startDemo() {
  const types = shuffle(BEAN_TYPES);
  game = new Game({
    demo: true, beans: 3, turnTime: 15, theme: 'random', zoom: 0.9, mines: true,
    teams: [{ name: 'A', type: types[0].id, hat: pick(HATS), ai: true }, { name: 'B', type: types[1].id, hat: pick(HATS), ai: true }],
  });
  game.onOver = () => setTimeout(() => { if (mode === 'menu') startDemo(); }, 1200);
}

function startGame() {
  SFX.init();
  const cfg = {
    teams: setup.teams.map(t => Object.assign({}, t)), beans: +setup.beans, turnTime: +setup.turnTime,
    theme: setup.theme, aiLevel: +setup.aiLevel, touch: isTouch,
  };
  game = new Game(cfg);
  game.onOver = showVictory;
  mode = 'play'; paused = false;
  ['menu', 'pause', 'victory', 'weapons'].forEach(id => $(id).classList.add('hidden'));
  $('topbar').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !isTouch);
}

function toMenu() {
  mode = 'menu'; paused = false;
  ['pause', 'victory', 'weapons', 'topbar', 'touch'].forEach(id => $(id).classList.add('hidden'));
  $('menu').classList.remove('hidden');
  showPanel('titlePanel');
  startDemo();
}

function showPanel(id) {
  ['titlePanel', 'setupPanel', 'helpPanel'].forEach(p => $(p).classList.toggle('hidden', p !== id));
}

// ---------- nastavení týmů ----------
function drawPreview(canvas, t, mood) {
  const g = canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  const s = canvas.width / 40;
  g.save();
  drawBean(g, canvas.width / 2 - s, canvas.height * 0.6, { type: beanType(t.type), hat: t.hat, facing: 1, scale: s, mouth: mood || 'smile', look: [1, 0], seed: 7 });
  g.restore();
}

function renderTeams() {
  const box = $('teams');
  box.innerHTML = '';
  setup.teams.forEach((t, i) => {
    const row = document.createElement('div');
    row.className = 'team';
    const cvs = document.createElement('canvas'); cvs.width = 148; cvs.height = 148;
    cvs.title = 'Klikni pro jiný klobouk';
    cvs.onclick = () => { t.hat = HATS[(HATS.indexOf(t.hat) + 1) % HATS.length]; SFX.init(); SFX.click(); renderTeams(); saveSetup(); };
    drawPreview(cvs, t);
    row.appendChild(cvs);

    const f = document.createElement('div'); f.className = 'fields';
    const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 18; inp.value = t.name; inp.placeholder = 'Jméno týmu';
    inp.oninput = () => { t.name = inp.value; saveSetup(); };
    f.appendChild(inp);
    const sw = document.createElement('div'); sw.className = 'swatches';
    BEAN_TYPES.forEach(bt => {
      const b = document.createElement('button'); b.className = 'swatch' + (bt.id === t.type ? ' sel' : '');
      b.style.background = bt.spots ? `radial-gradient(circle at 30% 30%, ${bt.spots} 18%, transparent 20%), radial-gradient(circle at 70% 65%, ${bt.spots} 14%, ${bt.color} 16%)` : bt.color;
      b.title = bt.name + ' fazole';
      b.onclick = () => { t.type = bt.id; SFX.init(); SFX.click(); renderTeams(); saveSetup(); };
      sw.appendChild(b);
    });
    f.appendChild(sw);
    const hr = document.createElement('div'); hr.className = 'hatrow';
    const prev = document.createElement('button'); prev.textContent = '◀';
    const lab = document.createElement('span'); lab.textContent = '🎩 ' + HAT_NAMES[t.hat];
    const next = document.createElement('button'); next.textContent = '▶';
    prev.onclick = () => { t.hat = HATS[(HATS.indexOf(t.hat) + HATS.length - 1) % HATS.length]; renderTeams(); saveSetup(); };
    next.onclick = () => { t.hat = HATS[(HATS.indexOf(t.hat) + 1) % HATS.length]; renderTeams(); saveSetup(); };
    hr.append(prev, lab, next);
    f.appendChild(hr);
    row.appendChild(f);

    const side = document.createElement('div'); side.className = 'side';
    const ai = document.createElement('button'); ai.className = 'ai' + (t.ai ? ' on' : '');
    ai.textContent = t.ai ? '🤖 Počítač' : '👤 Hráč';
    ai.onclick = () => { t.ai = !t.ai; renderTeams(); saveSetup(); };
    side.appendChild(ai);
    if (setup.teams.length > 2) {
      const rm = document.createElement('button'); rm.className = 'rm'; rm.textContent = '✕ Odebrat';
      rm.onclick = () => { setup.teams.splice(i, 1); renderTeams(); saveSetup(); };
      side.appendChild(rm);
    }
    row.appendChild(side);
    box.appendChild(row);
  });
  $('btnAddTeam').classList.toggle('hidden', setup.teams.length >= 4);
}

$('btnAddTeam').onclick = () => {
  const used = setup.teams.map(t => t.type);
  const type = (BEAN_TYPES.find(b => !used.includes(b.id)) || BEAN_TYPES[0]).id;
  const names = ['Luštěniny', 'Hrášci', 'Čočkaři', 'Sójovky'];
  setup.teams.push({ name: names[setup.teams.length - 2] || 'Tým', type, hat: pick(HATS), ai: true });
  renderTeams(); saveSetup();
};

function bindOpt(id, key) {
  const el = $(id);
  el.value = String(setup[key]);
  el.onchange = () => { setup[key] = el.value; saveSetup(); };
}
bindOpt('optBeans', 'beans'); bindOpt('optTime', 'turnTime'); bindOpt('optTheme', 'theme'); bindOpt('optAi', 'aiLevel');

$('btnPlay').onclick = () => { SFX.init(); SFX.click(); renderTeams(); showPanel('setupPanel'); };
$('btnHelp').onclick = () => { SFX.init(); showPanel('helpPanel'); };
$('btnHelpBack').onclick = () => { if (mode === 'play') { $('menu').classList.add('hidden'); $('pause').classList.remove('hidden'); } else showPanel('titlePanel'); };
$('btnBack').onclick = () => showPanel('titlePanel');
$('btnStart').onclick = () => {
  setup.teams.forEach((t, i) => { if (!t.name.trim()) t.name = 'Tým ' + (i + 1); });
  saveSetup(); startGame();
};

// ---------- zbraně ----------
function weaponsOpen() { return !$('weapons').classList.contains('hidden'); }
function openWeapons() {
  if (mode !== 'play' || paused || !game || game.over) return;
  if (!game.canControl() && !(game.phase === 'intro' && !game.ai)) return;
  if (game.hasFired) { game.flash('Teď už zbraň změnit nejde'); return; }
  const t = game.active.team, grid = $('weaponGrid');
  grid.innerHTML = '';
  WEAPONS.forEach(w => {
    const b = document.createElement('button');
    b.className = 'wbtn' + (w.id === game.weaponId ? ' sel' : '');
    const ammo = t.ammo[w.id];
    b.innerHTML = `<span class="ic">${w.icon}</span><span>${w.name}</span>` + (ammo >= 0 ? `<span class="am">${ammo}</span>` : '');
    b.disabled = ammo === 0;
    b.onmouseenter = () => { $('weaponDesc').textContent = w.desc; };
    b.onclick = () => { if (game.selectWeapon(w.id)) { SFX.click(); closeWeapons(); } };
    grid.appendChild(b);
  });
  $('weaponDesc').textContent = weaponById(game.weaponId).desc;
  $('weapons').classList.remove('hidden');
  game.menuOpen = true;
  game.charging = false;
  game.keys = {};
}
function closeWeapons() {
  $('weapons').classList.add('hidden');
  if (game) game.menuOpen = false;
}
function toggleWeapons() { weaponsOpen() ? closeWeapons() : openWeapons(); }
$('weapons').addEventListener('pointerdown', e => { if (e.target.id === 'weapons') closeWeapons(); });
$('weapons').addEventListener('contextmenu', e => { e.preventDefault(); closeWeapons(); });

// ---------- pauza, zvuk, vítězství ----------
function togglePause() {
  if (mode !== 'play' || (game && game.over && !$('victory').classList.contains('hidden'))) return;
  paused = !paused;
  $('pause').classList.toggle('hidden', !paused);
  if (game) game.keys = {};
}
function toggleSound() {
  SFX.init();
  SFX.muted = !SFX.muted;
  $('btnSound').textContent = SFX.muted ? '🔇' : '🔊';
}
$('btnPause').onclick = togglePause;
$('btnSound').onclick = toggleSound;
$('btnWeapons').onclick = toggleWeapons;
$('btnResume').onclick = togglePause;
$('btnRestart').onclick = startGame;
$('btnMenu').onclick = toMenu;
$('btnMenu2').onclick = toMenu;
$('btnRematch').onclick = startGame;
$('btnHelp2').onclick = () => { $('pause').classList.add('hidden'); $('menu').classList.remove('hidden'); showPanel('helpPanel'); };

function showVictory(team) {
  if (mode !== 'play') return;
  const v = $('victory');
  const wc = $('winBean');
  const st = $('winStats');
  if (team) {
    $('winTitle').textContent = '🏆 Vyhrál tým ' + team.name + '!';
    drawPreview(wc, { type: team.type.id, hat: team.hat }, 'happy');
  } else {
    $('winTitle').textContent = 'Remíza! Všichni jsou rozvaření 🍲';
    wc.getContext('2d').clearRect(0, 0, wc.width, wc.height);
  }
  const teams = game.teams.slice().sort((a, b) => b.stats.dmg - a.stats.dmg);
  const farter = game.teams.slice().sort((a, b) => b.stats.farts - a.stats.farts)[0];
  let html = teams.map(t => `<div><b>${esc(t.name)}</b>: ${t.stats.dmg} poškození · ${t.stats.kills} 💀</div>`).join('');
  if (farter && farter.stats.farts > 0) html += `<div>💨 Největší prďoch: <b>${esc(farter.name)}</b> (${farter.stats.farts}×)</div>`;
  st.innerHTML = html;
  v.classList.remove('hidden');
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---------- klávesnice ----------
const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace', 'Enter'];
addEventListener('keydown', e => {
  SFX.init();
  if (mode !== 'play' || !game) return;
  const c = e.code;
  if (GAME_KEYS.includes(c)) e.preventDefault();
  if (c === 'Escape') { if (weaponsOpen()) closeWeapons(); else togglePause(); return; }
  if (paused) return;
  if (c === 'KeyQ') { toggleWeapons(); return; }
  if (c === 'KeyM') { toggleSound(); return; }
  if (weaponsOpen()) return;
  const wasDown = game.keys[c];
  game.keys[c] = true;
  if (!wasDown && !e.repeat) game.onKey(c);
});
addEventListener('keyup', e => {
  if (!game) return;
  game.keys[e.code] = false;
  game.onKeyUp(e.code);
});
addEventListener('blur', () => { if (game) { if (game.charging) game.onKeyUp('Space'); game.keys = {}; } });

// ---------- myš a dotyk na plátně ----------
let drag = null;
function toWorld(x, y) {
  if (!game) return [0, 0];
  return [game.cam.x + x / game.zoom, game.cam.y + y / game.zoom];
}
cv.addEventListener('contextmenu', e => { e.preventDefault(); if (mode === 'play') toggleWeapons(); });
cv.addEventListener('pointerdown', e => {
  SFX.init();
  if (mode !== 'play' || !game || paused) return;
  if (e.button === 2) return;
  drag = { x: e.clientX, y: e.clientY, cx: game.cam.x, cy: game.cam.y, moved: false, id: e.pointerId };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (!game) return;
  game.mouse.x = e.clientX; game.mouse.y = e.clientY; game.mouse.in = true;
  [game.mouse.wx, game.mouse.wy] = toWorld(e.clientX, e.clientY);
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
    if (drag.moved) {
      game.camFree = true;
      game.cam.x = drag.cx - dx / game.zoom;
      game.cam.y = drag.cy - dy / game.zoom;
    }
  }
});
cv.addEventListener('pointerup', e => {
  if (!game || !drag || drag.id !== e.pointerId) return;
  if (!drag.moved) {
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    game.mouse.wx = wx; game.mouse.wy = wy;
    game.onClick(wx, wy);
  }
  drag = null;
});
cv.addEventListener('pointerleave', () => { if (game) game.mouse.in = isTouch; });
cv.addEventListener('wheel', e => {
  if (mode !== 'play' || !game) return;
  e.preventDefault();
  game.cam.user = clamp(game.cam.user * (e.deltaY > 0 ? 0.9 : 1.1), 0.5, 2.2);
}, { passive: false });

// dotyková tlačítka
document.querySelectorAll('#touch button').forEach(btn => {
  const key = btn.dataset.key, tap = btn.dataset.tap, act = btn.dataset.act;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); SFX.init();
    if (!game || mode !== 'play' || paused) return;
    btn.classList.add('on');
    if (key) { game.keys[key] = true; if (key === 'Space') game.onKey('Space'); }
    if (tap) game.onKey(tap);
    if (act === 'fuse') { game.onKey('Digit' + (game.fuse % 5 + 1)); btn.textContent = '⏱' + game.fuse; }
  });
  const up = e => {
    btn.classList.remove('on');
    if (!game || !key) return;
    game.keys[key] = false;
    game.onKeyUp(key);
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
});

// ---------- hlavní smyčka ----------
let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(100, now - last);
  last = now;
  const step = 1000 / 60;
  while (acc >= step) {
    if (game && !paused) game.update();
    acc -= step;
  }
  if (game) game.render(ctx, cv.width, cv.height, dpr);
  requestAnimationFrame(frame);
}

startDemo();
requestAnimationFrame(frame);
