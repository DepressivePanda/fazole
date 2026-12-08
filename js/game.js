'use strict';
// ===== Herní logika =====
const DIRS = [];
for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; DIRS.push([Math.cos(a), Math.sin(a)]); }
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const AIM_WEAPONS = { fazooka: 'bazooka', granat: 'pod', chilli: 'chilli', prd: 'fart', konzerva: 'can', hrach: 'peashooter', varecka: 'spoon' };
const HOLD_ITEMS = { dynamit: 'tnt', mina: 'mine', klicek: 'sprout' };
const CRATE_LOOT = ['chilli', 'prd', 'konzerva', 'dynamit', 'mina', 'klicek', 'dest', 'stonek', 'teleport', 'prdopack', 'chilli', 'prd'];

class Bean {
  constructor(team, name, x, y, seed) {
    Object.assign(this, {
      team, name, x, y, seed, vx: 0, vy: 0, r: 10, hp: 100, dispHp: 100,
      facing: Math.random() < 0.5 ? 1 : -1, aim: 0.45, grounded: false, flying: false, alive: true, drowned: false,
      say: '', sayT: 0, blinkT: randi(60, 260), blink: 0, walk: 0, walkAcc: 0, hurtT: 0, jet: null, swingT: 0, stuck: 0, flip: 0,
    });
  }
}

class Game {
  constructor(cfg) {
    this.cfg = cfg;
    this.demo = !!cfg.demo;
    const tid = THEMES[cfg.theme] ? cfg.theme : pick(Object.keys(THEMES));
    this.themeId = tid;
    this.theme = THEMES[tid];
    this.terrain = new Terrain(tid);
    this.waterY = this.terrain.waterY;
    this.waterTarget = this.waterY;
    this.beans = []; this.teams = []; this.projs = []; this.parts = []; this.mines = []; this.crates = [];
    this.graves = []; this.clouds = []; this.texts = []; this.pending = [];
    this.keys = {}; this.mouse = { x: 0, y: 0, wx: W / 2, wy: H / 2, in: false };
    this.wind = 0; this.time = 0; this.turnNo = 0; this.phase = 'intro'; this.phaseT = 0; this.turnT = 0;
    this.cam = { x: W / 2 - 600, y: 250, user: cfg.zoom || 1 };
    this.camFree = false; this.shake = 0; this.viewW = 1200; this.viewH = 760; this.zoom = 1;
    this.weaponId = 'fazooka'; this.fuse = 3; this.power = 0; this.charging = false; this.shotsLeft = 0;
    this.hasFired = false; this.hasMoved = false; this.cooldown = 0;
    this.stalkAng = 0; this.banner = null; this.msg = null; this.ctrlProj = null; this.focus = null; this.dying = null;
    this.settleT = 0; this.over = false; this.overT = 0; this.onOver = null; this.winner = null; this.menuOpen = false;
    this.humanTurns = 0; this.talked = false;
    this.suddenTurn = Math.max(14, cfg.teams.length * cfg.beans * 3);
    this.initBackground();
    this.initTeams();
    this.placeMines();
    this.teamIdx = -1;
    // nech fazole dopadnout na zem
    for (let i = 0; i < 240; i++) for (const b of this.beans) this.updateBean(b, true);
    for (const m of this.mines) for (let i = 0; i < 200 && !m.grounded; i++) this.updateMine(m);
    this.nextTurn();
    this.snapCamera();
  }

  S(name, ...a) { if (!this.demo && SFX[name]) SFX[name](...a); }

  // ---------- příprava ----------
  initBackground() {
    this.hills = [0, 1, 2].map(i => ({
      f: [0.12, 0.25, 0.42][i], amp: [70, 55, 42][i], yf: [0.40, 0.5, 0.6][i],
      ph: [rand(0, TAU), rand(0, TAU), rand(0, TAU)], fr: [rand(0.002, 0.004), rand(0.005, 0.009), rand(0.012, 0.02)],
    }));
    this.cloudsBg = [];
    for (let i = 0; i < 10; i++) this.cloudsBg.push({ x: rand(0, 3000), y: rand(0.04, 0.32), s: rand(0.6, 1.4), sp: rand(0.15, 0.4), seed: Math.random() });
    this.stars = [];
    for (let i = 0; i < 120; i++) this.stars.push({ x: Math.random(), y: Math.random() * 0.6, s: rand(0.5, 1.8), ph: rand(0, TAU) });
    this.amb = null;
  }

  initTeams() {
    const names = shuffle(BEAN_NAMES);
    let ni = 0;
    this.cfg.teams.forEach((tc, i) => {
      const t = {
        id: i, name: tc.name || ('Tým ' + (i + 1)), type: beanType(tc.type), hat: tc.hat, ai: !!tc.ai,
        beans: [], idx: -1, ammo: {}, stats: { dmg: 0, kills: 0, farts: 0, shots: 0 }, lastWeapon: 'fazooka',
      };
      t.color = t.type.color;
      WEAPONS.forEach(w => (t.ammo[w.id] = w.ammo));
      for (let k = 0; k < this.cfg.beans; k++) {
        const p = this.findSpawn();
        const b = new Bean(t, names[ni++ % names.length], p.x, p.y, randi(1, 9999));
        this.beans.push(b); t.beans.push(b);
      }
      this.teams.push(t);
    });
  }

  surfaceY(x) {
    for (let y = 0; y < this.waterY; y += 2) if (this.terrain.isSolid(x, y)) return y;
    return -1;
  }

  findSpawn(minD = 90) {
    for (let a = 0; a < 800; a++) {
      const x = rand(130, W - 130);
      const sy = this.surfaceY(x);
      if (sy < 0 || sy > this.waterY - 50) continue;
      const y = sy - 12;
      if (this.collides(x, y, 10)) continue;
      const md = a < 400 ? minD : minD / 2;
      let ok = true;
      for (const b of this.beans) if (dist(x, y, b.x, b.y) < md) { ok = false; break; }
      for (const m of this.mines) if (dist(x, y, m.x, m.y) < md * 0.6) { ok = false; break; }
      if (ok) return { x, y };
    }
    return { x: rand(300, W - 300), y: 100 };
  }

  placeMines() {
    const n = this.cfg.mines === false ? 0 : randi(3, 6);
    for (let i = 0; i < n; i++) {
      const p = this.findSpawn(70);
      this.mines.push({ x: p.x, y: p.y + 4, vx: 0, vy: 0, r: 5, armT: 0, trig: -1, grounded: false, stuck: 0 });
    }
  }

  // ---------- kolize ----------
  collides(x, y, r) {
    const t = this.terrain;
    if (t.isSolid(x, y)) return true;
    for (let i = 0; i < 16; i++) if (t.isSolid(x + DIRS[i][0] * r, y + DIRS[i][1] * r)) return true;
    return false;
  }

  normalAt(x, y, r) {
    let nx = 0, ny = 0;
    const rr = r + 3;
    for (let i = 0; i < 16; i++) {
      if (this.terrain.isSolid(x + DIRS[i][0] * rr, y + DIRS[i][1] * rr)) { nx -= DIRS[i][0]; ny -= DIRS[i][1]; }
    }
    const l = Math.hypot(nx, ny);
    return l < 0.01 ? { x: 0, y: -1 } : { x: nx / l, y: ny / l };
  }

  moveBody(o, r, bounce) {
    const sp = Math.hypot(o.vx, o.vy), steps = Math.max(1, Math.ceil(sp));
    let hit = null;
    for (let i = 0; i < steps; i++) {
      const nx = o.x + o.vx / steps, ny = o.y + o.vy / steps;
      if (this.collides(nx, ny, r)) {
        const n = this.normalAt(nx, ny, r);
        hit = { n, speed: Math.hypot(o.vx, o.vy) };
        const vn = o.vx * n.x + o.vy * n.y;
        if (vn < 0) { o.vx -= (1 + bounce) * vn * n.x; o.vy -= (1 + bounce) * vn * n.y; }
        o.vx *= 0.82; o.vy *= 0.82;
        if (this.collides(o.x, o.y, r)) { o.x += n.x; o.y += n.y; }
        break;
      }
      o.x = nx; o.y = ny;
    }
    return hit;
  }

  unstick(o, r) {
    for (let k = 0; k < 40 && this.collides(o.x, o.y, r); k++) o.y -= 1;
  }

  beanAt(x, y, r, owner, t) {
    for (const b of this.beans) {
      if (!b.alive) continue;
      if (b === owner && t < 15) continue;
      if (dist(x, y, b.x, b.y) < b.r + r) return b;
    }
    return null;
  }

  // ---------- tahy ----------
  nextTurn() {
    if (this.checkWin()) return;
    const n = this.teams.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.teamIdx + k) % n;
      if (this.teams[i].beans.some(b => b.alive)) { this.teamIdx = i; break; }
    }
    const team = this.teams[this.teamIdx];
    for (let k = 1; k <= team.beans.length; k++) {
      const i = (team.idx + k) % team.beans.length;
      if (team.beans[i].alive) { team.idx = i; break; }
    }
    this.active = team.beans[team.idx];
    this.turnNo++;
    this.wind = Math.random() < 0.12 ? 0 : rand(-1, 1);
    this.turnT = (this.demo ? 15 : this.cfg.turnTime) * 60;
    this.phase = 'intro'; this.phaseT = this.demo ? 40 : 80;
    this.hasFired = false; this.hasMoved = false; this.charging = false; this.power = 0; this.shotsLeft = 0;
    this.ctrlProj = null; this.camFree = false; this.turnEnemyDmg = 0; this.turnSelfDmg = 0; this.talked = false;
    this.weaponId = team.ammo[team.lastWeapon] !== 0 ? team.lastWeapon : 'fazooka';
    if (weaponById(this.weaponId).util) this.weaponId = 'fazooka';
    this.banner = { text: this.active.name, sub: team.name, t: 160, color: team.color };
    if (Math.random() < 0.45) this.say(this.active, pick(LINES.start));
    this.ai = team.ai ? new AI(this, this.active) : null;
    if (!team.ai) this.humanTurns++;
    this.S('turn');
    if (this.turnNo > 1 && Math.random() < 0.4) this.dropCrate();
    if (this.turnNo === this.suddenTurn) { this.flash('Náhlá smrt! Voda stoupá! 🌊', 240); }
    if (this.turnNo >= this.suddenTurn) this.waterTarget = Math.max(260, this.waterTarget - 16);
  }

  checkWin() {
    const alive = this.teams.filter(t => t.beans.some(b => b.alive));
    if (alive.length <= 1) {
      if (!this.over) {
        this.over = true; this.phase = 'over'; this.overT = 150; this.winner = alive[0] || null;
        this.active = this.winner ? this.winner.beans.find(b => b.alive) : null;
        this.ai = null;
        if (this.winner) {
          this.winner.beans.forEach(b => { if (b.alive) this.say(b, pick(['Hurá!', 'Vyhrály jsme!', 'Jsme nejlepší fazole!', 'Jupííí!'])); });
          this.S('win');
        }
        this.confetti(160);
      }
      return true;
    }
    return false;
  }

  endTurn(msg) {
    if (msg) this.flash(msg);
    this.charging = false;
    if (this.active) this.active.jet = null;
    if (this.phase === 'aim' || this.phase === 'retreat' || this.phase === 'intro') { this.phase = 'settle'; this.settleT = 0; }
  }

  isCalm() {
    if (this.projs.length || this.pending.length || this.clouds.length) return false;
    for (const b of this.beans) if (b.alive && !b.grounded) return false;
    for (const m of this.mines) if (!m.grounded || m.trig > 0) return false;
    for (const c of this.crates) if (!c.para && !c.grounded) return false;
    return true;
  }

  updateSettle() {
    this.settleT++;
    if (!this.isCalm() && this.settleT < 60 * 20) return;
    if (this.settleT < 25) return;
    const a = this.active;
    if (!this.talked) {
      this.talked = true;
      if (a && a.alive && this.hasFired && this.turnEnemyDmg === 0 && Math.random() < 0.6) {
        this.say(a, pick(LINES.miss)); this.settleT = -40; return;
      }
      if (a && a.alive && this.turnEnemyDmg >= 60 && Math.random() < 0.7) {
        this.say(a, pick(LINES.kill)); this.settleT = -30; return;
      }
    }
    const d = this.beans.find(b => b.alive && b.hp <= 0);
    if (d) {
      this.phase = 'dying'; this.phaseT = 75; this.dying = d; this.say(d, pick(LINES.death));
      return;
    }
    this.nextTurn();
  }

  // ---------- hlavní smyčka ----------
  update() {
    this.time++;
    if (this.waterY > this.waterTarget) this.waterY -= 0.35;
    if (this.cooldown > 0) this.cooldown--;
    switch (this.phase) {
      case 'intro':
        if (--this.phaseT <= 0) this.phase = 'aim';
        break;
      case 'aim':
        this.turnT--;
        if (this.turnT > 0 && this.turnT <= 300 && this.turnT % 60 === 0) this.S('tick');
        if (this.turnT <= 0) this.endTurn('Čas vypršel! ⏰');
        break;
      case 'retreat':
        if (--this.phaseT <= 0) { this.phase = 'settle'; this.settleT = 0; }
        break;
      case 'settle':
        this.updateSettle();
        break;
      case 'dying':
        if (--this.phaseT <= 0) {
          const d = this.dying;
          this.killBean(d);
          this.explode(d.x, d.y, 22, 12);
          this.graves.push({ x: d.x, y: d.y, vx: 0, vy: -2, r: 7, col: d.team.color, grounded: false, stuck: 0 });
          this.dying = null; this.phase = 'settle'; this.settleT = 0;
        }
        break;
      case 'over':
        if (this.overT > 0 && --this.overT === 0 && this.onOver) this.onOver(this.winner);
        if (this.time % 40 === 0) this.confetti(20);
        break;
    }
    if (this.banner && --this.banner.t <= 0) this.banner = null;
    if (this.msg && --this.msg.t <= 0) this.msg = null;

    if (this.canControl()) this.control();
    if (this.charging) {
      this.power += 1 / 70;
      if (this.power >= 1) { this.power = 1; this.releaseFire(); }
    }
    if (this.ai && this.phase === 'aim') this.ai.update();

    for (const b of this.beans) this.updateBean(b);
    for (const p of this.projs) if (!p.dead) this.updateProj(p);
    this.projs = this.projs.filter(p => !p.dead);
    for (const m of this.mines) if (!m.dead) this.updateMine(m);
    this.mines = this.mines.filter(m => !m.dead);
    for (const c of this.crates) if (!c.dead) this.updateCrate(c);
    this.crates = this.crates.filter(c => !c.dead);
    for (const g of this.graves) this.updateGrave(g);
    this.graves = this.graves.filter(g => !g.dead);
    this.updateClouds();
    for (const p of this.pending) if (--p.t <= 0) { p.done = true; p.fn(); }
    this.pending = this.pending.filter(p => !p.done);
    this.updateParticles();
    this.updateCamera();
    if (this.shake > 0) this.shake *= 0.88;
  }

  canControl() {
    return !this.demo && !this.ai && !this.menuOpen && this.active && this.active.alive &&
      (this.phase === 'aim' || this.phase === 'retreat');
  }

  control() {
    const b = this.active, k = this.keys;
    if (b.jet) {
      if (k.ArrowUp) {
        b.vy -= 0.42; b.grounded = false; b.jet.fuel--;
        if (this.time % 2 === 0) this.part({ type: 'fart', x: b.x - b.facing * 9, y: b.y + 8, vx: rand(-0.5, 0.5) - b.facing * 0.5, vy: rand(1, 2.5), life: 40, size: rand(4, 8) });
        if (this.time % 14 === 0) this.S('fart', 0.22);
      }
      if (k.ArrowLeft) { b.vx -= 0.13; b.facing = -1; b.grounded = false; b.jet.fuel -= 0.3; }
      if (k.ArrowRight) { b.vx += 0.13; b.facing = 1; b.grounded = false; b.jet.fuel -= 0.3; }
      b.vx = clamp(b.vx, -4, 4); if (b.vy < -5) b.vy = -5;
      if (b.jet.fuel <= 0) { b.jet = null; this.flash('Došly prdy! 💨'); }
      return;
    }
    if (b.grounded && !this.charging) {
      if (k.ArrowLeft) this.walk(b, -1);
      else if (k.ArrowRight) this.walk(b, 1);
    }
    if (this.phase === 'aim') {
      if (this.weaponId === 'stonek') {
        if (k.ArrowUp) this.stalkAng -= 0.03;
        if (k.ArrowDown) this.stalkAng += 0.03;
      } else {
        if (k.ArrowUp) b.aim = Math.min(1.5, b.aim + 0.022);
        if (k.ArrowDown) b.aim = Math.max(-1.5, b.aim - 0.022);
      }
    }
  }

  walk(b, dir) {
    if (b.facing !== dir) { b.facing = dir; return; }
    b.walkAcc += 0.9;
    if (b.walkAcc < 1) return;
    b.walkAcc -= 1;
    const nx = b.x + dir;
    let moved = false;
    for (let up = 0; up <= 5; up++) {
      if (!this.collides(nx, b.y - up, b.r)) { b.x = nx; b.y -= up; moved = true; break; }
    }
    if (moved) {
      b.walk += 0.35; this.hasMoved = true; this.camFree = false;
      for (let d = 0; d < 5; d++) { if (this.collides(b.x, b.y + 1, b.r)) break; b.y += 1; }
      if (!this.collides(b.x, b.y + 1.5, b.r)) b.grounded = false;
    }
  }

  onKey(code) {
    if (this.demo) return;
    const b = this.active;
    if (code === 'Space') {
      if (this.ctrlProj && !this.ctrlProj.dead && !this.ai) { this.projBoom(this.ctrlProj); return; }
      if (this.canControl() && this.phase === 'aim') this.startFire();
      return;
    }
    if (!this.canControl()) return;
    this.camFree = false;
    if (code === 'Enter' && b.grounded && !b.jet && !this.charging) {
      b.vx = b.facing * 2.4; b.vy = -4.3; b.grounded = false; this.hasMoved = true; this.S('jump');
    } else if (code === 'Backspace' && b.grounded && !b.jet && !this.charging) {
      b.vx = -b.facing * 1.1; b.vy = -6.3; b.grounded = false; b.flip = 0.01; this.hasMoved = true; this.S('jump');
    }
    if (this.phase !== 'aim') return;
    if (/^Digit[1-5]$/.test(code)) {
      this.fuse = +code.slice(5);
      this.flash('Rozbuška: ' + this.fuse + ' s', 50);
    }
    if (code === 'Tab' && !this.hasFired && !b.jet) this.switchBean();
  }

  onKeyUp(code) {
    if (code === 'Space' && this.charging && !this.ai) this.releaseFire();
  }

  switchBean() {
    const t = this.active.team;
    for (let k = 1; k <= t.beans.length; k++) {
      const i = (t.idx + k) % t.beans.length;
      if (t.beans[i].alive && t.beans[i] !== this.active) {
        if (!t.beans[i].grounded) continue;
        t.idx = i; this.active = t.beans[i]; this.charging = false; this.S('click'); return;
      }
    }
  }

  selectWeapon(id) {
    const t = this.active.team;
    if (this.hasFired && id !== this.weaponId) return false;
    if (t.ammo[id] === 0) return false;
    if (this.active.jet && id !== 'prdopack') this.active.jet = null;
    this.weaponId = id; this.charging = false; this.power = 0;
    if (!weaponById(id).util) t.lastWeapon = id;
    return true;
  }

  consume(t, w) { if (t.ammo[w.id] > 0) t.ammo[w.id]--; }

  startFire() {
    const w = weaponById(this.weaponId), b = this.active, t = b.team;
    if (this.phase !== 'aim' || this.cooldown > 0) return;
    if (b.jet) { b.jet = null; return; }
    if (t.ammo[w.id] === 0) { this.flash('Došla munice!'); return; }
    if (!b.grounded) return;
    if (w.target) { this.flash('Klikni myší na cíl 🎯', 70); return; }
    if (w.power) { this.charging = true; this.power = 0; return; }
    this.fire(w, 0);
  }

  releaseFire() {
    if (!this.charging) return;
    this.charging = false;
    this.fire(weaponById(this.weaponId), Math.max(0.06, this.power));
  }

  fire(w, power) {
    const b = this.active, t = b.team;
    const dx = Math.cos(b.aim) * b.facing, dy = -Math.sin(b.aim);
    const sx = b.x + dx * 14, sy = b.y - 2 + dy * 14, v = MAXV * power;
    const P = o => {
      const p = Object.assign({ x: sx, y: sy, vx: dx * v, vy: dy * v, r: 3, t: 0, owner: b, bounce: 0.5, fuse: -1, R: 40, D: 40, rot: 0 }, o);
      this.projs.push(p); return p;
    };
    let ends = true;
    switch (w.id) {
      case 'fazooka': P({ kind: 'rocket', impact: true, wind: true, R: 42, D: 48 }); this.S('shoot'); break;
      case 'granat': P({ kind: 'pod', fuse: this.fuse * 60, R: 44, D: 46 }); this.S('throw'); break;
      case 'chilli': P({ kind: 'chilli', fuse: this.fuse * 60, R: 32, D: 28, bounce: 0.45, cluster: 5 }); this.S('throw'); break;
      case 'prd': P({ kind: 'fart', fuse: this.fuse * 60, R: 14, D: 8, bounce: 0.45, gas: true }); this.S('throw'); break;
      case 'konzerva': P({ kind: 'can', fuse: 180, R: 95, D: 72, bounce: 0.25, r: 5, mini: 7 }); this.S('throw'); this.S('chord'); this.flash('Konzerva letí! 🥫', 90); break;
      case 'hrach': {
        if (this.shotsLeft <= 0) this.shotsLeft = w.shots;
        this.shotsLeft--;
        this.peaShot(b, dx, dy);
        ends = this.shotsLeft <= 0; this.cooldown = 30;
        break;
      }
      case 'varecka': this.spoon(b); break;
      case 'dynamit': P({ kind: 'tnt', x: b.x + b.facing * 8, y: b.y, vx: b.facing * 0.6, vy: -1.5, fuse: 300, R: 72, D: 75, bounce: 0.15, r: 4 }); this.S('throw'); break;
      case 'mina': this.mines.push({ x: b.x + b.facing * 10, y: b.y, vx: b.facing * 0.8, vy: -1.5, r: 5, armT: 110, trig: -1, grounded: false, stuck: 0 }); this.S('throw'); break;
      case 'klicek': {
        const p = P({ kind: 'sprout', x: b.x + b.facing * 12, y: b.y - 4, vx: b.facing * 1.5, vy: -2, fuse: 480, R: 58, D: 60, bounce: 0.1, r: 5, dir: b.facing, jumps: 0 });
        this.ctrlProj = p; this.S('grow');
        break;
      }
      case 'prdopack':
        b.jet = { fuel: 320 }; ends = false; this.say(b, pick(LINES.fart)); t.stats.farts++; this.S('fart', 0.5);
        this.consume(t, w);
        return;
      case 'skip': this.endTurn(); return;
      case 'vzdat':
        t.beans.forEach(x => { if (x.alive) x.hp = 0; });
        this.flash('Tým ' + t.name + ' se vzdává! 🏳️', 150);
        this.endTurn();
        return;
    }
    this.consume(t, w);
    t.stats.shots++;
    this.hasFired = true;
    if (ends) { this.phase = 'retreat'; this.phaseT = this.demo ? 45 : 180; this.charging = false; }
  }

  onClick(wx, wy) {
    if (!this.canControl() || this.phase !== 'aim') return false;
    const w = weaponById(this.weaponId);
    if (!w.target) return false;
    this.targetAt(wx, wy);
    return true;
  }

  targetAt(wx, wy) {
    const b = this.active, t = b.team, w = weaponById(this.weaponId);
    if (t.ammo[w.id] === 0) { this.flash('Došla munice!'); return; }
    if (w.id === 'dest') {
      const dir = b.facing, vx = dir * 2.2;
      for (let i = 0; i < 5; i++) {
        const y0 = this.cam.y - 60 - i * 24;
        const tt = Math.sqrt(2 * Math.max(10, wy - y0) / GRAV);
        this.projs.push({ kind: 'beanBomb', x: wx + (i - 2) * 26 - vx * tt, y: y0, vx, vy: 0, r: 3, t: 0, owner: null, impact: true, R: 30, D: 26, fuse: -1, rot: 0 });
      }
      this.S('whistle');
      this.flash('Fazolový déšť! 🌧️', 80);
    } else if (w.id === 'teleport') {
      if (wy > this.waterY - 15 || wx < 10 || wx > W - 10 || wy < -300 || this.collides(wx, wy, b.r + 1)) { this.flash('Tam se nevejdu! 🙅'); return; }
      this.sparkles(b.x, b.y);
      b.x = wx; b.y = wy; b.vx = b.vy = 0; b.grounded = false; b.flying = false;
      this.sparkles(wx, wy);
      this.S('teleport');
      this.consume(t, w);
      this.weaponId = 'fazooka';
      return;
    } else if (w.id === 'stonek') {
      if (wy > this.waterY) return;
      this.terrain.addStalk(wx, wy, this.stalkAng);
      for (const o of this.beans) if (o.alive) this.unstick(o, o.r);
      for (const m of this.mines) this.unstick(m, m.r);
      for (const c of this.crates) this.unstick(c, c.r);
      for (let i = 0; i < 14; i++) this.part({ type: 'leaf', x: wx + rand(-40, 40), y: wy + rand(-6, 6), vx: rand(-1, 1), vy: rand(-2, 0), life: 60, size: rand(2, 4), grav: 0.05, col: '#66bb6a' });
      this.S('grow');
    }
    this.consume(t, w);
    t.stats.shots++;
    this.hasFired = true;
    this.phase = 'retreat'; this.phaseT = this.demo ? 45 : 180;
  }

  peaShot(b, dx, dy) {
    const sx = b.x + dx * 16, sy = b.y - 2 + dy * 16;
    let x = sx, y = sy, hitB = null;
    for (let d = 0; d < 1100; d += 2) {
      x = sx + dx * d; y = sy + dy * d;
      if (x < -50 || x > W + 50 || y > this.waterY || y < -500) break;
      if (this.terrain.isSolid(x, y)) break;
      hitB = this.beanAt(x, y, 1, b, 0);
      if (hitB) break;
    }
    this.part({ type: 'line', x: sx, y: sy, x2: x, y2: y, life: 10, col: '#b5f27a' });
    for (let i = 0; i < 6; i++) this.part({ type: 'spark', x: sx, y: sy, vx: dx * rand(1, 3) + rand(-1, 1), vy: dy * rand(1, 3) + rand(-1, 1), life: 12, size: 2, col: '#d4ff8a' });
    this.S('pew');
    if (hitB) {
      this.hurt(hitB, 22);
      hitB.vx += dx * 3.5; hitB.vy += dy * 3.5 - 1.5; hitB.grounded = false; hitB.flying = true;
      this.explode(x, y, 9, 0, { quiet: true });
    } else if (y < this.waterY && x > 0 && x < W) {
      this.explode(x, y, 14, 20, { quiet: true });
    }
  }

  spoon(b) {
    b.swingT = 20;
    const hx = b.x + b.facing * 16, hy = b.y - 3;
    let hit = false;
    for (const o of this.beans) {
      if (!o.alive || o === b) continue;
      if (dist(hx, hy, o.x, o.y) < 24) {
        hit = true;
        const dx = Math.cos(b.aim) * b.facing, dy = -Math.sin(b.aim);
        o.vx = dx * 10.5; o.vy = dy * 10.5 - 2; o.grounded = false; o.flying = true;
        this.hurt(o, 30);
        for (let i = 0; i < 8; i++) this.part({ type: 'star', x: o.x, y: o.y - 5, vx: rand(-3, 3), vy: rand(-3, 1), life: 35, size: rand(3, 5), col: '#ffd54f', grav: 0.1 });
      }
    }
    this.S(hit ? 'bonk' : 'whoosh');
  }

  // ---------- fazole ----------
  updateBean(b, silent) {
    if (!b.alive) {
      if (b.drowned && b.y < this.waterY + 160) { b.y += 0.5; if (this.time % 14 === 0) this.part({ type: 'bubble', x: b.x + rand(-5, 5), y: b.y, vx: 0, vy: -0.8, life: 60, size: rand(2, 4) }); }
      return;
    }
    if (b.sayT > 0) b.sayT--;
    if (b.hurtT > 0) b.hurtT--;
    if (b.swingT > 0) b.swingT--;
    if (--b.blinkT <= 0) { b.blink = 8; b.blinkT = randi(90, 320); }
    if (b.blink > 0) b.blink--;
    b.dispHp += (b.hp - b.dispHp) * 0.08;
    if (Math.abs(b.hp - b.dispHp) < 0.5) b.dispHp = b.hp;
    if (b.grounded) {
      if (this.collides(b.x, b.y + 1.5, b.r)) return;
      b.grounded = false;
    }
    b.vy += GRAV; if (b.vy > 15) b.vy = 15;
    if (b.jet) b.vx *= 0.985;
    if (b.flip) { b.flip += 0.21; if (b.flip > TAU) b.flip = 0; }
    const hit = this.moveBody(b, b.r, b.flying ? 0.35 : 0.05);
    if (hit) {
      const n = hit.n;
      if (!silent && hit.speed > 7.8 && !b.jet) {
        const dmg = Math.round((hit.speed - 7.8) * 5);
        if (dmg > 0) this.hurt(b, dmg);
      }
      if (!silent && hit.speed > 3) for (let i = 0; i < 5; i++) this.part({ type: 'smoke', x: b.x, y: b.y + 10, vx: rand(-1.2, 1.2), vy: rand(-0.6, 0), life: 30, size: rand(3, 6), col: 'rgba(200,180,150,0.6)' });
      if ((hit.speed < 2.6 && n.y < -0.4) || (!b.flying && n.y < -0.55)) this.land(b);
      else if (++b.stuck > 45 && hit.speed < 3) this.land(b);
    }
    if (b.y > this.waterY + 4) this.drown(b, silent);
  }

  land(b) { b.vx = 0; b.vy = 0; b.grounded = true; b.flying = false; b.flip = 0; b.stuck = 0; }

  drown(b, silent) {
    b.alive = false; b.drowned = true; b.hp = 0; b.jet = null;
    if (silent) return;
    this.S('splash');
    this.splash(b.x);
    this.say(b, pick(LINES.drown));
    this.credit(b);
    if (b === this.active) this.endTurn();
  }

  killBean(b) {
    b.alive = false;
    this.credit(b);
  }

  credit(b) {
    const at = this.active && this.active.team;
    if (at && at !== b.team) at.stats.kills++;
  }

  hurt(b, dmg, o = {}) {
    if (!b.alive || dmg <= 0) return;
    b.hp = Math.max(0, b.hp - dmg);
    b.hurtT = 45;
    const old = this.texts.find(t => t.bean === b && t.t < 45 && t.dmg);
    if (old) { old.dmg += dmg; old.text = '-' + old.dmg; old.t = Math.min(old.t, 10); old.x = b.x; }
    else this.texts.push({ x: b.x, y: b.y - 30, text: '-' + dmg, col: b.team.color, t: 0, bean: b, dmg });
    const at = this.active && this.active.team;
    if (at) { if (b.team !== at) { at.stats.dmg += dmg; this.turnEnemyDmg += dmg; } else this.turnSelfDmg += dmg; }
    if (o.gas) { if (Math.random() < 0.25) this.say(b, pick(LINES.gas)); }
    else { if (Math.random() < 0.55) this.say(b, pick(LINES.hurt)); this.S('ouch'); }
    if (b === this.active && (this.phase === 'aim' || this.phase === 'retreat')) this.endTurn();
  }

  say(b, text) { b.say = text; b.sayT = 150; }

  // ---------- projektily ----------
  updateProj(p) {
    p.t++;
    if (p.kind === 'sprout') this.updateSprout(p);
    else {
      p.vy += GRAV;
      if (p.wind) p.vx += this.wind * WIND_K;
      if (p.impact) {
        const sp = Math.hypot(p.vx, p.vy), steps = Math.max(1, Math.ceil(sp));
        for (let i = 0; i < steps; i++) {
          p.x += p.vx / steps; p.y += p.vy / steps;
          if (this.terrain.isSolid(p.x, p.y) || this.beanAt(p.x, p.y, p.r, p.owner, p.t)) { this.projBoom(p); return; }
        }
        p.rot = Math.atan2(p.vy, p.vx);
        if (p.kind === 'rocket') {
          this.part({ type: 'smoke', x: p.x - p.vx * 0.6, y: p.y - p.vy * 0.6, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), life: 40, size: rand(3, 5), col: 'rgba(220,220,220,0.7)', grow: 0.15 });
          this.part({ type: 'fire', x: p.x - p.vx * 0.8, y: p.y - p.vy * 0.8, vx: -p.vx * 0.1, vy: -p.vy * 0.1, life: 10, size: rand(2, 4) });
        } else if (this.time % 2 === 0) {
          this.part({ type: 'smoke', x: p.x, y: p.y, vx: 0, vy: 0, life: 20, size: 2, col: 'rgba(255,200,120,0.5)' });
        }
      } else {
        const hit = this.moveBody(p, p.r, p.bounce);
        if (hit && hit.speed > 2.2) this.S('bounce');
        p.rot += p.vx * 0.12;
      }
    }
    if (p.fuse > 0 && --p.fuse === 0) { this.projBoom(p); return; }
    if (p.kind === 'tnt' && this.time % 2 === 0) this.part({ type: 'spark', x: p.x + 1, y: p.y - 18, vx: rand(-1, 1), vy: rand(-2, 0), life: 12, size: 1.5, col: '#ffeb3b' });
    if (p.kind === 'fart' && this.time % 5 === 0) this.part({ type: 'gas', x: p.x, y: p.y, vx: 0, vy: -0.3, life: 30, size: 5 });
    if (p.y > this.waterY) { p.dead = true; this.splash(p.x, 0.5); this.S('splash'); if (p.big || p.kind === 'tnt') this.flash('Žbluňk! 💦'); }
    if (p.x < -600 || p.x > W + 600) p.dead = true;
  }

  updateSprout(p) {
    p.vy += GRAV;
    this.moveBody(p, p.r, 0.1);
    const onGround = this.collides(p.x, p.y + 2, p.r);
    if (onGround && p.vy >= -0.1) {
      const nx = p.x + p.dir * 1.3;
      let moved = false;
      for (let up = 0; up <= 4; up++) if (!this.collides(nx, p.y - up, p.r)) { p.x = nx; p.y -= up; moved = true; break; }
      if (!moved) {
        p.vy = -4.6; p.vx = p.dir * 1.6; p.jumps++;
        if (p.jumps % 4 === 3) p.dir *= -1;
      } else { p.vx = 0; }
      if (p.t % 45 === 0) p.vy = -2.4;
    }
  }

  projBoom(p) {
    if (p.dead) return;
    p.dead = true;
    if (this.ctrlProj === p) this.ctrlProj = null;
    this.explode(p.x, p.y, p.R, p.D);
    if (p.cluster) for (let i = 0; i < p.cluster; i++)
      this.projs.push({ kind: 'chilliBit', x: p.x, y: p.y - 6, vx: rand(-3.5, 3.5), vy: rand(-7.5, -4), r: 2.5, t: 0, impact: true, R: 22, D: 18, owner: null, fuse: -1, rot: 0 });
    if (p.mini) for (let i = 0; i < p.mini; i++)
      this.projs.push({ kind: 'beanBit', x: p.x, y: p.y - 10, vx: rand(-5, 5), vy: rand(-9, -4), r: 3, t: 0, impact: true, R: 28, D: 24, owner: null, fuse: -1, rot: 0 });
    if (p.gas) {
      this.clouds.push({ x: p.x, y: p.y - 10, r: 75, life: 300, t: 0 });
      this.S('fart', 1.5);
      if (this.active) this.active.team.stats.farts++;
    }
  }

  explode(x, y, R, D, o = {}) {
    this.terrain.carve(x, y, R);
    if (!o.quiet || R > 12) this.S('boom', R / 45);
    this.shake = Math.min(22, this.shake + R / 5);
    const th = this.theme;
    this.part({ type: 'flash', x, y, life: 10, size: R * 1.9 });
    this.part({ type: 'ring', x, y, life: 18, size: R * 0.4, size2: R * 1.6 });
    const nf = Math.min(60, 8 + R * 0.6);
    for (let i = 0; i < nf; i++) {
      const a = rand(0, TAU), sp = rand(0.5, 3.5) * (R / 35);
      this.part({ type: 'fire', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: randi(16, 36), size: rand(4, 9) * Math.min(1.6, R / 35), drag: 0.9, grav: -0.04 });
    }
    const ns = Math.min(24, 4 + R / 4);
    for (let i = 0; i < ns; i++) {
      const a = rand(0, TAU), sp = rand(0.3, 1.5);
      this.part({ type: 'smoke', x: x + rand(-R, R) * 0.4, y: y + rand(-R, R) * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4, life: randi(60, 110), size: rand(6, 12) * Math.min(1.8, R / 35), col: 'rgba(70,64,60,0.55)', grow: 0.12, drag: 0.96 });
    }
    const nd = Math.min(40, 6 + R / 2);
    const dcols = th.speck.concat([th.soil, th.top]);
    for (let i = 0; i < nd; i++) {
      const a = rand(Math.PI, TAU), sp = rand(1.5, 5.5);
      this.part({ type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: randi(50, 100), size: rand(1.5, 3.5), col: pick(dcols), grav: GRAV, rot: rand(0, TAU) });
    }
    if (D <= 0) return;
    for (const b of this.beans) {
      if (!b.alive) continue;
      const d = dist(x, y, b.x, b.y), rr = R + b.r;
      if (d < rr) {
        const k = 1 - d / rr;
        const dmg = Math.round(D * Math.min(1, k * 1.35));
        let nx = (b.x - x) / (d || 1), ny = (b.y - y) / (d || 1);
        if (d < 1) { nx = 0; ny = -1; }
        const imp = 1.5 + (D / 9) * k;
        b.vx += nx * imp; b.vy += ny * imp - 1.4 * k;
        b.grounded = false; b.flying = true; b.jet = null;
        this.hurt(b, dmg);
      }
    }
    for (const m of this.mines) {
      const d = dist(x, y, m.x, m.y);
      if (d < R + 14) {
        m.vx += (m.x - x) / (d || 1) * 3; m.vy -= 3; m.grounded = false; m.armT = 0;
        m.trig = m.trig > 0 ? Math.min(m.trig, randi(8, 20)) : randi(8, 20);
      }
    }
    for (const c of this.crates) {
      if (dist(x, y, c.x, c.y) < R + 8 && !c.dead) {
        c.dead = true;
        if (c.kind === 'weapon') this.pending.push({ t: 6, fn: () => this.explode(c.x, c.y, 30, 25) });
        else for (let i = 0; i < 10; i++) this.part({ type: 'star', x: c.x, y: c.y, vx: rand(-2, 2), vy: rand(-3, 0), life: 40, size: 3, col: '#ff5252', grav: 0.08 });
      }
    }
    for (const g of this.graves) {
      const d = dist(x, y, g.x, g.y);
      if (d < R + 12) { g.vx += (g.x - x) / (d || 1) * 3; g.vy -= 3; g.grounded = false; }
    }
    for (const p of this.projs) {
      if (p.dead || p.impact) continue;
      const d = dist(x, y, p.x, p.y);
      if (d < R + 10 && d > 0) { p.vx += (p.x - x) / d * 3; p.vy += (p.y - y) / d * 3 - 1; }
    }
  }

  // ---------- miny, bedny, hrobečky, mraky ----------
  updateMine(m) {
    if (!m.grounded) {
      m.vy += GRAV;
      const hit = this.moveBody(m, m.r, 0.3);
      if (hit && ((hit.speed < 1.3 && hit.n.y < -0.3) || ++m.stuck > 50)) { m.vx = m.vy = 0; m.grounded = true; m.stuck = 0; }
    } else if (!this.collides(m.x, m.y + 1.5, m.r)) m.grounded = false;
    if (m.armT > 0) m.armT--;
    else if (m.trig < 0) {
      for (const b of this.beans) if (b.alive && dist(b.x, b.y, m.x, m.y) < 32) { m.trig = 55; this.S('beep'); break; }
    }
    if (m.trig > 0) {
      m.trig--;
      if (m.trig % 10 === 0) this.S('beep');
      if (m.trig === 0) { m.dead = true; this.explode(m.x, m.y, 40, 45); }
    }
    if (m.y > this.waterY) { m.dead = true; this.splash(m.x, 0.4); }
  }

  dropCrate() {
    const x = rand(150, W - 150);
    this.crates.push({ x, y: this.cam.y - 60, vx: 0, vy: 0, r: 9, kind: Math.random() < 0.45 ? 'hp' : 'weapon', para: true, grounded: false, stuck: 0 });
  }

  updateCrate(c) {
    if (c.para) {
      c.vy = Math.min(c.vy + 0.05, 1.8); c.vx = this.wind * 0.8;
      c.x += c.vx; c.y += c.vy;
      if (this.collides(c.x, c.y, c.r)) { c.para = false; this.unstick(c, c.r); c.vx = c.vy = 0; c.grounded = true; }
    } else if (!c.grounded) {
      c.vy += GRAV;
      const hit = this.moveBody(c, c.r, 0.2);
      if (hit && ((hit.speed < 1.5 && hit.n.y < -0.3) || ++c.stuck > 50)) { c.vx = c.vy = 0; c.grounded = true; c.stuck = 0; }
    } else if (!this.collides(c.x, c.y + 1.5, c.r)) c.grounded = false;
    for (const b of this.beans) {
      if (b.alive && dist(b.x, b.y, c.x, c.y) < 21) { this.collect(b, c); break; }
    }
    if (c.y > this.waterY) { c.dead = true; this.splash(c.x, 0.4); }
  }

  collect(b, c) {
    c.dead = true;
    this.S('pickup');
    this.say(b, pick(LINES.crate));
    if (c.kind === 'hp') {
      b.hp += 30;
      this.texts.push({ x: b.x, y: b.y - 30, text: '+30', col: '#4caf50', t: 0 });
      this.flash(b.name + ' se uzdravila ❤️', 90);
    } else {
      const id = pick(CRATE_LOOT), w = weaponById(id);
      if (b.team.ammo[id] >= 0) b.team.ammo[id]++;
      this.flash(b.name + ' našla: ' + w.icon + ' ' + w.name, 110);
    }
    for (let i = 0; i < 14; i++) this.part({ type: 'star', x: c.x, y: c.y, vx: rand(-2.5, 2.5), vy: rand(-4, -1), life: 45, size: rand(2, 4), col: pick(['#ffd54f', '#fff', '#ff80ab']), grav: 0.1 });
  }

  updateGrave(g) {
    if (!g.grounded) {
      g.vy += GRAV;
      const hit = this.moveBody(g, g.r, 0.2);
      if (hit && ((hit.speed < 1.5 && hit.n.y < -0.3) || ++g.stuck > 50)) { g.vx = g.vy = 0; g.grounded = true; g.stuck = 0; }
    } else if (!this.collides(g.x, g.y + 1.5, g.r)) g.grounded = false;
    if (g.y > this.waterY + 30) g.dead = true;
  }

  updateClouds() {
    for (const c of this.clouds) {
      c.t++; c.life--;
      c.x += this.wind * 0.35; c.y -= 0.04;
      if (this.time % 2 === 0) {
        const a = rand(0, TAU), rr = rand(0, c.r * 0.8);
        this.part({ type: 'gas', x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr * 0.6, vx: this.wind * 0.3 + rand(-0.2, 0.2), vy: rand(-0.3, 0.1), life: 70, size: rand(10, 20) * (c.life / 300 + 0.4) });
      }
      if (c.t % 20 === 0) for (const b of this.beans) if (b.alive && dist(b.x, b.y, c.x, c.y) < c.r) this.hurt(b, 3, { gas: true });
    }
    this.clouds = this.clouds.filter(c => c.life > 0);
  }

  // ---------- efekty ----------
  part(o) {
    o.max = o.life;
    if (this.parts.length > 1800) this.parts.shift();
    this.parts.push(o);
  }

  flash(text, t = 110) { this.msg = { text, t, max: t }; }

  splash(x, s = 1) {
    for (let i = 0; i < 24 * s; i++) this.part({ type: 'drop', x: x + rand(-8, 8), y: this.waterY, vx: rand(-2.5, 2.5), vy: rand(-7, -2) * s, life: 50, size: rand(1.5, 3.5), grav: GRAV, col: this.theme.water[0] });
  }

  sparkles(x, y) {
    for (let i = 0; i < 30; i++) {
      const a = rand(0, TAU), sp = rand(0.5, 3);
      this.part({ type: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 40, size: rand(2, 4), col: pick(['#fff59d', '#b388ff', '#80d8ff', '#fff']), drag: 0.93 });
    }
  }

  confetti(n) {
    const cols = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb', '#ff80ab'];
    for (let i = 0; i < n; i++) this.part({ type: 'confetti', x: this.cam.x + rand(0, this.viewW), y: this.cam.y - 10 - rand(0, 100), vx: rand(-1, 1), vy: rand(0.5, 2), life: 300, size: rand(3, 6), col: pick(cols), rot: rand(0, TAU), grav: 0.02, drag: 0.99 });
  }

  updateParticles() {
    for (const p of this.parts) {
      p.life--;
      if (p.grav) p.vy += p.grav;
      if (p.drag) { p.vx *= p.drag; p.vy *= p.drag; }
      p.x += p.vx || 0; p.y += p.vy || 0;
      if (p.grow) p.size += p.grow;
      if (p.rot != null) p.rot += 0.2;
      if (p.type === 'debris' && this.terrain.isSolid(p.x, p.y)) { p.vx *= -0.3; p.vy *= -0.3; p.y -= 1; }
      if (p.type === 'confetti') p.vx += Math.sin((this.time + p.size * 50) * 0.05) * 0.03;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const t of this.texts) { t.t++; t.y -= 0.5; }
    this.texts = this.texts.filter(t => t.t < 90);
  }

  // ---------- kamera ----------
  focusObj() {
    if (this.dying) return this.dying;
    if (this.ctrlProj && !this.ctrlProj.dead) return this.ctrlProj;
    const p = this.projs.find(p => p.kind !== 'chilliBit' && p.kind !== 'beanBit') || this.projs[0];
    if (p) return p;
    const fb = this.beans.find(b => b.alive && b.flying && dist(b.x, b.y, this.cam.x + this.viewW / 2, this.cam.y + this.viewH / 2) < 1200);
    if (fb) return fb;
    const c = this.crates.find(c => c.para && this.phase === 'intro');
    if (c && this.phase === 'intro' && this.phaseT > 40) return null;
    return this.active;
  }

  camTarget(f) {
    const vw = this.viewW, vh = this.viewH;
    let tx = f.x - vw / 2, ty = f.y - vh * 0.55;
    tx = vw > W + 200 ? (W - vw) / 2 : clamp(tx, -100, W - vw + 100);
    ty = vh > H + 400 ? (H - vh) / 2 : clamp(ty, -400, H - vh);
    return [tx, ty];
  }

  updateCamera() {
    if (this.camFree && !this.projs.length) return;
    const f = this.focusObj();
    if (!f) return;
    const [tx, ty] = this.camTarget(f);
    const k = this.phase === 'intro' ? 0.07 : 0.1;
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
  }

  snapCamera() {
    const f = this.focusObj() || this.active;
    if (!f) return;
    [this.cam.x, this.cam.y] = this.camTarget(f);
  }

  // ---------- simulace pro počítač ----------
  simulate(kind, b, facing, angle, power, fuse, r = 3, bounce = 0.5) {
    const dx = Math.cos(angle) * facing, dy = -Math.sin(angle);
    let x = b.x + dx * 14, y = b.y - 2 + dy * 14;
    const v = MAXV * power;
    let vx = dx * v, vy = dy * v;
    if (kind === 'rocket') {
      for (let f = 1; f < 500; f++) {
        vy += GRAV; vx += this.wind * WIND_K;
        const st = Math.max(1, Math.ceil(Math.hypot(vx, vy)));
        for (let i = 0; i < st; i++) {
          x += vx / st; y += vy / st;
          if (this.terrain.isSolid(x, y) || this.beanAt(x, y, 3, b, f)) return { x, y };
        }
        if (y > this.waterY || x < -300 || x > W + 300) return null;
      }
      return null;
    }
    const o = { x, y, vx, vy };
    for (let f = 0; f < fuse; f++) {
      o.vy += GRAV;
      this.moveBody(o, r, bounce);
      if (o.y > this.waterY || o.x < -300 || o.x > W + 300) return null;
    }
    return { x: o.x, y: o.y };
  }

  // ---------- vykreslení ----------
  render(ctx, cw, ch, dpr) {
    const cssH = ch / dpr;
    const z = clamp(cssH / 760, 0.42, 1.6) * this.cam.user;
    this.zoom = z;
    const s = z * dpr;
    const vw = cw / s, vh = ch / s;
    this.viewW = vw; this.viewH = vh;
    const th = this.theme, cam = this.cam, T = this.time;

    // nebe
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sg = ctx.createLinearGradient(0, 0, 0, ch);
    sg.addColorStop(0, th.sky[0]); sg.addColorStop(0.6, th.sky[1]); sg.addColorStop(1, th.sky[2]);
    ctx.fillStyle = sg; ctx.fillRect(0, 0, cw, ch);
    if (th.moon) {
      for (const st of this.stars) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(T * 0.03 + st.ph);
        ctx.fillStyle = '#fff'; ctx.fillRect(st.x * cw, st.y * ch, st.s * dpr, st.s * dpr);
      }
      ctx.globalAlpha = 1;
    }
    const sunX = cw * 0.8 - (cam.x / W) * cw * 0.08, sunY = ch * 0.17 - (cam.y - 300) * 0.03 * s;
    const sr = 46 * s;
    const glow = ctx.createRadialGradient(sunX, sunY, sr * 0.3, sunX, sunY, sr * 3);
    glow.addColorStop(0, th.moon ? 'rgba(255,255,255,0.35)' : 'rgba(255,250,200,0.7)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - sr * 3, sunY - sr * 3, sr * 6, sr * 6);
    ctx.fillStyle = th.moon ? '#f4f1e3' : '#fff6b0';
    ctx.beginPath(); ctx.arc(sunX, sunY, sr * (th.moon ? 0.75 : 1), 0, TAU); ctx.fill();
    if (th.moon) {
      ctx.fillStyle = 'rgba(180,175,160,0.5)';
      ctx.beginPath(); ctx.arc(sunX - sr * 0.2, sunY - sr * 0.15, sr * 0.15, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(sunX + sr * 0.25, sunY + sr * 0.2, sr * 0.1, 0, TAU); ctx.fill();
    } else {
      // usměvavé sluníčko
      ctx.strokeStyle = 'rgba(200,140,0,0.6)'; ctx.lineWidth = 2.5 * s;
      ctx.beginPath(); ctx.arc(sunX, sunY + sr * 0.1, sr * 0.45, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
      ctx.fillStyle = 'rgba(200,140,0,0.6)';
      ctx.beginPath(); ctx.arc(sunX - sr * 0.3, sunY - sr * 0.2, sr * 0.08, 0, TAU); ctx.arc(sunX + sr * 0.3, sunY - sr * 0.2, sr * 0.08, 0, TAU); ctx.fill();
    }
    this.drawHills(ctx, cw, ch, s);
    this.drawSkyClouds(ctx, cw, ch, s);

    // svět
    const shx = this.shake > 0.4 ? rand(-this.shake, this.shake) : 0, shy = this.shake > 0.4 ? rand(-this.shake, this.shake) : 0;
    ctx.setTransform(s, 0, 0, s, (-cam.x + shx) * s, (-cam.y + shy) * s);
    this.drawWater(ctx, vw, vh, true);
    const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y));
    const x1 = Math.min(W, Math.ceil(cam.x + vw) + 1), y1 = Math.min(H, Math.ceil(cam.y + vh) + 1);
    if (x1 > x0 && y1 > y0) {
      if (this.terrain.back) ctx.drawImage(this.terrain.back, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      ctx.drawImage(this.terrain.canvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }

    for (const g of this.graves) { ctx.save(); ctx.translate(g.x, g.y); drawGrave(ctx, g.col); ctx.restore(); }
    for (const c of this.crates) {
      ctx.save(); ctx.translate(c.x, c.y);
      if (c.para) drawParachute(ctx, Math.sin(T * 0.05) * 0.15);
      drawCrate(ctx, c.kind); ctx.restore();
    }
    for (const m of this.mines) {
      ctx.save(); ctx.translate(m.x, m.y);
      drawItem(ctx, 'mine', m.trig > 0 ? (Math.floor(m.trig / 5) % 2) : (m.armT > 0 ? 0 : (T % 60 < 8 ? 1 : 0)));
      ctx.restore();
    }
    for (const b of this.beans) if (b !== this.active) this.drawBeanFull(ctx, b);
    if (this.active) this.drawBeanFull(ctx, this.active);
    for (const p of this.projs) {
      ctx.save(); ctx.translate(p.x, p.y);
      if (p.kind === 'sprout') ctx.scale(p.dir, 1);
      else ctx.rotate(p.rot || 0);
      drawItem(ctx, p.kind, p.fuse > 0 ? p.fuse : T);
      ctx.restore();
      if (p.fuse > 0 && p.kind !== 'sprout' && p.kind !== 'tnt' || (p.kind === 'tnt' || p.kind === 'sprout')) {
        if (p.fuse > 0) {
          ctx.font = 'bold 9px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
          ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.fillStyle = '#fff';
          const tx = Math.ceil(p.fuse / 60);
          ctx.strokeText(tx, p.x, p.y - 14); ctx.fillText(tx, p.x, p.y - 14);
        }
      }
    }
    this.drawParticles(ctx, false);
    this.drawWater(ctx, vw, vh, false);
    this.drawParticles(ctx, true);
    this.drawAmbient(ctx, vw, vh);
    for (const b of this.beans) if (b.alive || b.sayT > 0) this.drawLabels(ctx, b);
    this.drawAimUI(ctx);
    for (const t of this.texts) {
      const a = 1 - Math.max(0, (t.t - 50) / 40);
      ctx.globalAlpha = a;
      ctx.font = 'bold 15px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.col; ctx.fillText(t.text, t.x, t.y);
      ctx.globalAlpha = 1;
    }

    // HUD
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.demo) this.drawHUD(ctx, cw / dpr, ch / dpr);
  }

  drawHills(ctx, cw, ch, s) {
    const th = this.theme, cols = [th.hillsFar, th.hills[0], th.hills[1]];
    this.hills.forEach((L, i) => {
      const ox = this.cam.x * L.f;
      const base = ch * L.yf - (this.cam.y - 300) * L.f * s * 0.6;
      const hAt = lx => base - (Math.sin(lx * L.fr[0] + L.ph[0]) * 0.5 + Math.sin(lx * L.fr[1] + L.ph[1]) * 0.3 + Math.sin(lx * L.fr[2] + L.ph[2]) * 0.2 + 0.6) * L.amp * s;
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.moveTo(0, ch);
      for (let sx = 0; sx <= cw + 8; sx += 8) ctx.lineTo(sx, hAt(sx / s + ox));
      ctx.lineTo(cw, ch); ctx.closePath(); ctx.fill();
      if (i === 2) {
        // stromečky
        const step = 130;
        const start = Math.floor(ox / step) * step;
        for (let lx = start; lx < ox + cw / s + step; lx += step) {
          const k = Math.sin(lx * 12.9898) * 43758.5453; const r = k - Math.floor(k);
          if (r < 0.45) continue;
          const sx = (lx - ox) * s, sy = hAt(lx);
          ctx.fillStyle = shade(cols[2], -0.25);
          ctx.fillRect(sx - 2 * s, sy - 14 * s, 4 * s, 16 * s);
          ctx.beginPath(); ctx.arc(sx, sy - 22 * s, (10 + r * 6) * s, 0, TAU); ctx.fill();
          ctx.fillStyle = shade(cols[2], -0.1);
          ctx.beginPath(); ctx.arc(sx - 3 * s, sy - 25 * s, (5 + r * 3) * s, 0, TAU); ctx.fill();
        }
      }
    });
  }

  drawSkyClouds(ctx, cw, ch, s) {
    const span = cw + 600 * s;
    for (const c of this.cloudsBg) {
      c.x += c.sp * 0.3 + this.wind * c.sp * 1.5;
      let sx = ((c.x - this.cam.x * 0.2) * s) % span; if (sx < 0) sx += span; sx -= 300 * s;
      const sy = c.y * ch - (this.cam.y - 300) * 0.1 * s;
      const r = 26 * c.s * s;
      ctx.fillStyle = this.theme.moon ? 'rgba(200,210,240,0.25)' : 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU); ctx.arc(sx + r * 1.1, sy - r * 0.4, r * 1.2, 0, TAU);
      ctx.arc(sx + r * 2.3, sy, r * 0.95, 0, TAU); ctx.arc(sx + r * 1.2, sy + r * 0.25, r, 0, TAU);
      ctx.fill();
    }
  }

  drawWater(ctx, vw, vh, back) {
    const th = this.theme, T = this.time;
    const x0 = this.cam.x - 20, x1 = this.cam.x + vw + 20;
    const bottom = Math.max(H, this.cam.y + vh) + 50;
    const wy = this.waterY + (back ? -7 : 0);
    ctx.beginPath(); ctx.moveTo(x0, bottom);
    for (let x = x0 - (x0 % 10); x <= x1 + 10; x += 10) {
      const y = wy + Math.sin(x * 0.025 + T * (back ? 0.03 : 0.05)) * 3.5 + Math.sin(x * 0.011 - T * 0.03 + (back ? 2 : 0)) * 2.5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(x1 + 10, bottom); ctx.closePath();
    if (back) { ctx.fillStyle = th.water[0]; ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1; return; }
    const g = ctx.createLinearGradient(0, wy - 5, 0, wy + 150);
    g.addColorStop(0, th.water[0]); g.addColorStop(1, th.water[1]);
    ctx.fillStyle = g; ctx.globalAlpha = 0.88; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = x0 - (x0 % 10); x <= x1 + 10; x += 10) {
      const y = wy + Math.sin(x * 0.025 + T * 0.05) * 3.5 + Math.sin(x * 0.011 - T * 0.03) * 2.5;
      if (x === x0 - (x0 % 10)) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // odlesky
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let x = x0 - (x0 % 90); x < x1; x += 90) {
      const k = Math.sin(x * 7.13) * 1000; const r = k - Math.floor(k);
      ctx.fillRect(x + Math.sin(T * 0.02 + r * 6) * 10, wy + 14 + r * 50, 18 + r * 20, 2);
    }
  }

  drawAmbient(ctx, vw, vh) {
    const type = this.theme.amb, cam = this.cam;
    if (!this.amb) {
      this.amb = [];
      for (let i = 0; i < 60; i++) this.amb.push({ x: cam.x + rand(0, vw), y: cam.y + rand(0, vh), s: rand(0.6, 1.4), ph: rand(0, TAU), c: Math.random() });
    }
    const cols = { leaf: ['#7cb342', '#aed581', '#ffb74d', '#e57373'], sprinkle: ['#fff', '#ffe066', '#7fd8ff', '#9cff8a', '#ff5e7e'], snow: ['#fff'], dust: ['#f3d9a8', '#e8c48a'] }[type];
    for (const a of this.amb) {
      const fall = type === 'snow' ? 0.6 : type === 'dust' ? 0.05 : 0.45;
      a.x += this.wind * 1.6 * a.s + Math.sin(this.time * 0.02 + a.ph) * 0.3;
      a.y += fall * a.s + (type === 'dust' ? Math.sin(this.time * 0.03 + a.ph) * 0.2 : 0);
      if (a.x < cam.x - 30) a.x += vw + 60; if (a.x > cam.x + vw + 30) a.x -= vw + 60;
      if (a.y < cam.y - 30) a.y += vh + 60; if (a.y > cam.y + vh + 30) a.y -= vh + 60;
      ctx.fillStyle = cols[Math.floor(a.c * cols.length)];
      ctx.globalAlpha = type === 'dust' ? 0.5 : 0.85;
      if (type === 'snow' || type === 'dust') { ctx.beginPath(); ctx.arc(a.x, a.y, 1.6 * a.s, 0, TAU); ctx.fill(); }
      else {
        ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(this.time * 0.03 * a.s + a.ph);
        if (type === 'leaf') { ctx.beginPath(); ctx.ellipse(0, 0, 3.5 * a.s, 1.6 * a.s, 0, 0, TAU); ctx.fill(); }
        else ctx.fillRect(-2.5, -0.9, 5, 1.8);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(ctx, front) {
    for (const p of this.parts) {
      const isFront = p.type === 'drop' || p.type === 'confetti' || p.type === 'bubble';
      if (isFront !== front) continue;
      const k = p.life / p.max;
      switch (p.type) {
        case 'flash': {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          g.addColorStop(0, `rgba(255,255,220,${0.9 * k})`); g.addColorStop(0.4, `rgba(255,200,80,${0.6 * k})`); g.addColorStop(1, 'rgba(255,120,0,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
          break;
        }
        case 'ring':
          ctx.strokeStyle = `rgba(255,255,255,${0.7 * k})`; ctx.lineWidth = 3 * k + 0.5;
          ctx.beginPath(); ctx.arc(p.x, p.y, lerp(p.size2, p.size, k), 0, TAU); ctx.stroke();
          break;
        case 'fire': {
          const c = k > 0.6 ? `rgba(255,${200 + 55 * k | 0},120,${k})` : `rgba(255,${80 + 150 * k | 0},20,${k})`;
          ctx.fillStyle = c; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.6), 0, TAU); ctx.fill();
          break;
        }
        case 'smoke':
          ctx.globalAlpha = Math.min(1, k * 1.4);
          ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
          ctx.globalAlpha = 1;
          break;
        case 'gas':
          ctx.fillStyle = `rgba(140,190,40,${0.28 * Math.min(1, k * 2)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
          break;
        case 'fart':
          ctx.fillStyle = `rgba(150,170,60,${0.5 * k})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - k), 0, TAU); ctx.fill();
          break;
        case 'debris': case 'confetti':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, k * 3);
          ctx.fillStyle = p.col; ctx.fillRect(-p.size / 2, -p.size / 2 * (p.type === 'confetti' ? 0.5 : 1), p.size, p.size * (p.type === 'confetti' ? 0.5 : 1));
          ctx.restore();
          break;
        case 'spark': case 'drop':
          ctx.globalAlpha = Math.min(1, k * 2);
          ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
          ctx.globalAlpha = 1;
          break;
        case 'bubble':
          ctx.strokeStyle = `rgba(255,255,255,${0.7 * k})`; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(p.x + Math.sin(p.life * 0.2) * 1.5, p.y, p.size, 0, TAU); ctx.stroke();
          break;
        case 'star':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 0.1); ctx.globalAlpha = Math.min(1, k * 2);
          ctx.fillStyle = p.col; drawStar(ctx, p.size); ctx.restore();
          break;
        case 'leaf':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 0.1); ctx.globalAlpha = k;
          ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.6, p.size * 0.7, 0, 0, TAU); ctx.fill(); ctx.restore();
          break;
        case 'line':
          ctx.strokeStyle = p.col; ctx.globalAlpha = k; ctx.lineWidth = 2.5 * k;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke(); ctx.globalAlpha = 1;
          break;
      }
    }
  }

  drawBeanFull(ctx, b) {
    if (!b.alive && !b.drowned) return;
    if (b.drowned && b.y > this.waterY + 150) return;
    const isActive = b === this.active && b.alive;
    const lookX = isActive ? Math.cos(b.aim) : 1, lookY = isActive ? -Math.sin(b.aim) : (b.hurtT > 0 ? -0.5 : 0.3);
    let mouth = 'smile';
    if (b.hurtT > 0 || b.flying) mouth = 'o';
    else if (isActive && this.charging) mouth = 'grit';
    else if (b.hp < 30) mouth = 'sad';
    if (this.over && this.winner === b.team) mouth = 'happy';
    if (this.dying === b) mouth = 'sad';
    let sqx = 1, sqy = 1;
    if (!b.grounded && b.alive) { const sp = Math.min(1, Math.hypot(b.vx, b.vy) / 12); sqx = 1 - sp * 0.15; sqy = 1 + sp * 0.15; }
    else if (b.grounded) { const br = Math.sin(this.time * 0.08 + b.seed) * 0.025; sqx = 1 + br; sqy = 1 - br; }
    if (this.over && this.winner === b.team && b.alive) { sqy = 1 + Math.abs(Math.sin(this.time * 0.15 + b.seed)) * 0.15; }
    let tilt = 0;
    if (b.flip) tilt = -b.flip;
    else if (b.flying) tilt = Math.sin(this.time * 0.3) * 0.4;
    if (this.dying === b) tilt = Math.sin(this.time * 0.6) * 0.15;
    // jetpack
    if (b.jet) {
      ctx.save(); ctx.translate(b.x - b.facing * 9, b.y); ctx.scale(b.facing, 1);
      ctx.fillStyle = '#8d6e63'; roundRect(ctx, -5, -8, 8, 14, 3); ctx.fill();
      ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#9ccc65'; ctx.fillRect(-4, 5, 6, 3);
      ctx.restore();
    }
    drawBean(ctx, b.x, b.y, {
      type: b.team.type, hat: b.team.hat, facing: b.facing, look: [lookX, lookY], blink: b.blink > 0 || !b.alive,
      mouth, walk: b.walk, squashX: sqx, squashY: sqy, seed: b.seed, tilt, alpha: b.alive ? 1 : 0.8,
    });
    // zbraň v ruce
    if (isActive && this.phase === 'aim' && b.grounded && !b.jet && !this.ai || (isActive && this.ai && this.phase === 'aim' && b.grounded)) {
      const kind = AIM_WEAPONS[this.weaponId] || HOLD_ITEMS[this.weaponId];
      if (kind) {
        ctx.save(); ctx.translate(b.x + b.facing * 3, b.y + 3); ctx.scale(b.facing, 1);
        if (AIM_WEAPONS[this.weaponId]) ctx.rotate(-b.aim + (this.weaponId === 'varecka' && b.swingT > 0 ? (b.swingT / 20) * 1.8 - 0.6 : 0));
        else ctx.translate(10, 0);
        if (this.weaponId === 'granat' || this.weaponId === 'chilli' || this.weaponId === 'prd' || this.weaponId === 'konzerva') ctx.translate(8, 0);
        drawItem(ctx, kind, this.time);
        ctx.restore();
      }
    } else if (b.swingT > 0) {
      ctx.save(); ctx.translate(b.x + b.facing * 3, b.y + 3); ctx.scale(b.facing, 1);
      ctx.rotate(-b.aim + (b.swingT / 20) * 1.8 - 0.6); drawItem(ctx, 'spoon'); ctx.restore();
    }
  }

  drawLabels(ctx, b) {
    ctx.textAlign = 'center';
    const isActive = b === this.active;
    let y = b.y - 24;
    if (b.alive) {
      const hp = Math.max(0, Math.round(b.dispHp));
      ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
      const hw = ctx.measureText(hp).width + 8;
      ctx.fillStyle = 'rgba(20,14,10,0.75)'; roundRect(ctx, b.x - hw / 2, y - 9, hw, 12, 4); ctx.fill();
      ctx.strokeStyle = b.team.color; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = b.team.color === '#3c3043' ? '#d8c8e8' : b.team.color; ctx.fillText(hp, b.x, y + 0.5);
      y -= 13;
      ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(b.name, b.x, y);
      ctx.fillStyle = '#fff'; ctx.fillText(b.name, b.x, y);
      y -= 6;
      if (isActive && (this.phase === 'intro' || (this.phase === 'aim' && !this.hasMoved && !this.hasFired)) && !this.over) {
        const by = y - 12 + Math.sin(this.time * 0.15) * 4;
        ctx.fillStyle = b.team.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(b.x - 7, by - 8); ctx.lineTo(b.x + 7, by - 8); ctx.lineTo(b.x, by); ctx.closePath(); ctx.fill(); ctx.stroke();
        y -= 18;
      }
    }
    if (b.sayT > 0 && b.say) {
      const a = Math.min(1, b.sayT / 20, (150 - b.sayT) / 8);
      ctx.globalAlpha = a;
      ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
      const w = ctx.measureText(b.say).width + 14;
      const bx = clamp(b.x, this.cam.x + w / 2 + 4, this.cam.x + this.viewW - w / 2 - 4);
      const by = y - 14;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
      roundRect(ctx, bx - w / 2, by - 11, w, 19, 9); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x - 4, by + 8); ctx.lineTo(b.x + 4, by + 8); ctx.lineTo(b.x, by + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a2a20'; ctx.fillText(b.say, bx, by + 2.5);
      ctx.globalAlpha = 1;
    }
  }

  drawAimUI(ctx) {
    const b = this.active;
    if (!b || !b.alive || this.phase !== 'aim' || b.jet) return;
    const w = weaponById(this.weaponId);
    const T = this.time;
    if (AIM_WEAPONS[w.id] && b.grounded) {
      const dx = Math.cos(b.aim) * b.facing, dy = -Math.sin(b.aim);
      const ax = b.x + dx * 50, ay = b.y - 2 + dy * 50;
      if (this.charging) {
        const n = Math.round(this.power * 16);
        for (let i = 0; i < n; i++) {
          const d = 14 + i * 3.2;
          ctx.fillStyle = `hsl(${60 - i * 4},100%,${55 - i}%)`;
          ctx.beginPath(); ctx.arc(b.x + dx * d, b.y - 2 + dy * d, 1.6 + i * 0.32, 0, TAU); ctx.fill();
        }
      }
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(T * 0.03);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.stroke();
      ctx.strokeStyle = b.team.color === '#3c3043' ? '#c9b3e6' : b.team.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-3, 0); ctx.moveTo(10, 0); ctx.lineTo(3, 0); ctx.moveTo(0, -10); ctx.lineTo(0, -3); ctx.moveTo(0, 10); ctx.lineTo(0, 3); ctx.stroke();
      ctx.restore();
    }
    if (w.target && !this.ai) {
      const mx = this.mouse.wx, my = this.mouse.wy;
      if (!this.mouse.in) return;
      if (w.id === 'stonek') {
        ctx.save(); ctx.translate(mx, my); ctx.rotate(this.stalkAng); ctx.globalAlpha = 0.55; drawStalk(ctx, 44, 5.5); ctx.restore();
      } else if (w.id === 'teleport') {
        const bad = this.collides(mx, my, b.r + 1) || my > this.waterY - 15;
        drawBean(ctx, mx, my, { type: b.team.type, hat: b.team.hat, facing: b.facing, alpha: bad ? 0.25 : 0.5, blink: true });
        if (bad) { ctx.strokeStyle = '#ff1744'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx - 10, my - 10); ctx.lineTo(mx + 10, my + 10); ctx.moveTo(mx + 10, my - 10); ctx.lineTo(mx - 10, my + 10); ctx.stroke(); }
      } else if (w.id === 'dest') {
        ctx.strokeStyle = '#ff1744'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(mx, my, 16, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx - 24, my); ctx.lineTo(mx + 24, my); ctx.moveTo(mx, my - 24); ctx.lineTo(mx, my + 24); ctx.stroke();
        ctx.fillStyle = '#ff1744'; ctx.beginPath();
        const ax = mx - b.facing * 40;
        ctx.moveTo(ax, my - 40); ctx.lineTo(ax + b.facing * 14, my - 34); ctx.lineTo(ax + b.facing * 2, my - 26); ctx.closePath(); ctx.fill();
      }
    }
  }

  drawHUD(ctx, W2, H2) {
    const a = this.active;
    const F = '"Trebuchet MS", "Segoe UI", sans-serif';
    // časovač
    if (a && !this.over) {
      const secs = this.phase === 'retreat' ? Math.ceil(this.phaseT / 60) : Math.ceil(Math.max(0, this.turnT) / 60);
      const cx = W2 / 2, cy = 34;
      ctx.fillStyle = 'rgba(30,20,15,0.72)';
      ctx.beginPath(); ctx.arc(cx, cy, 25, 0, TAU); ctx.fill();
      ctx.strokeStyle = a.team.color; ctx.lineWidth = 4;
      const frac = this.phase === 'retreat' ? this.phaseT / 180 : Math.max(0, this.turnT) / (this.cfg.turnTime * 60);
      ctx.beginPath(); ctx.arc(cx, cy, 25, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
      ctx.font = `bold 20px ${F}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = this.phase === 'retreat' ? '#ffb74d' : (secs <= 5 && this.phase === 'aim' ? (this.time % 30 < 15 ? '#ff5252' : '#fff') : '#fff');
      ctx.fillText(this.phase === 'aim' || this.phase === 'retreat' || this.phase === 'intro' ? secs : '…', cx, cy + 1);
      ctx.textBaseline = 'alphabetic';
    }
    // banner
    if (this.banner) {
      const bn = this.banner, k = Math.min(1, bn.t / 20, (160 - bn.t) / 12);
      ctx.globalAlpha = k;
      ctx.textAlign = 'center';
      ctx.font = `bold 30px ${F}`;
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(bn.text, W2 / 2, 102); ctx.fillStyle = '#fff'; ctx.fillText(bn.text, W2 / 2, 102);
      ctx.font = `bold 16px ${F}`;
      ctx.lineWidth = 4; ctx.strokeText(bn.sub, W2 / 2, 124); ctx.fillStyle = bn.color === '#3c3043' ? '#d8c8e8' : bn.color; ctx.fillText(bn.sub, W2 / 2, 124);
      ctx.globalAlpha = 1;
    }
    if (this.msg) {
      const m = this.msg, k = Math.min(1, m.t / 15, (m.max - m.t) / 8);
      ctx.globalAlpha = k; ctx.textAlign = 'center';
      ctx.font = `bold 20px ${F}`;
      const w = ctx.measureText(m.text).width + 30;
      ctx.fillStyle = 'rgba(30,20,15,0.75)'; roundRect(ctx, W2 / 2 - w / 2, H2 * 0.26 - 22, w, 36, 18); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(m.text, W2 / 2, H2 * 0.26 + 3);
      ctx.globalAlpha = 1;
    }
    // týmy
    const rows = this.teams.length, rowH = 20;
    const maxHp = Math.max(...this.teams.map(t => this.cfg.beans * 100), 1);
    const by0 = H2 - 12 - rows * rowH;
    const barW = Math.min(220, W2 * 0.28);
    this.teams.forEach((t, i) => {
      const hp = t.beans.reduce((s, b) => s + (b.alive ? Math.max(0, b.hp) : 0), 0);
      const y = by0 + i * rowH;
      const cur = a && a.team === t && !this.over;
      ctx.font = `bold 13px ${F}`; ctx.textAlign = 'right';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      const nm = (cur ? '▶ ' : '') + t.name + (t.ai ? ' 🤖' : '');
      ctx.strokeText(nm, W2 / 2 - 6, y + 13); ctx.fillStyle = '#fff'; ctx.fillText(nm, W2 / 2 - 6, y + 13);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(ctx, W2 / 2, y + 2, barW, 14, 7); ctx.fill();
      const ww = Math.max(0, (hp / maxHp) * barW);
      if (ww > 0) {
        const g = ctx.createLinearGradient(0, y + 2, 0, y + 16); g.addColorStop(0, shade(t.color, 0.35)); g.addColorStop(1, shade(t.color, -0.15));
        ctx.fillStyle = g; roundRect(ctx, W2 / 2, y + 2, Math.max(ww, 8), 14, 7); ctx.fill();
      }
      if (cur) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; roundRect(ctx, W2 / 2, y + 2, barW, 14, 7); ctx.stroke(); }
      ctx.textAlign = 'left'; ctx.font = `bold 11px ${F}`; ctx.fillStyle = '#fff';
      ctx.fillText(hp, W2 / 2 + barW + 6, y + 13);
    });
    // vítr
    {
      const wx = W2 - 186, wy = 20, ww = 170;
      ctx.fillStyle = 'rgba(30,20,15,0.7)'; roundRect(ctx, wx, wy, ww, 30, 15); ctx.fill();
      ctx.font = `bold 11px ${F}`; ctx.textAlign = 'center'; ctx.fillStyle = '#ddd';
      ctx.fillText('VÍTR', wx + ww / 2, wy + 11);
      const cx = wx + ww / 2, len = this.wind * (ww / 2 - 14);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(wx + 12, wy + 16, ww - 24, 8);
      if (Math.abs(len) > 1) {
        const g = ctx.createLinearGradient(cx, 0, cx + len, 0); g.addColorStop(0, '#80d8ff'); g.addColorStop(1, Math.abs(this.wind) > 0.6 ? '#ff5252' : '#40c4ff');
        ctx.fillStyle = g; ctx.fillRect(Math.min(cx, cx + len), wy + 16, Math.abs(len), 8);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        const dir = Math.sign(len);
        for (let i = 0; i < Math.abs(len) - 6; i += 10) {
          const px = cx + dir * (((i + this.time * 0.6 * Math.abs(this.wind) * 3) % Math.max(1, Math.abs(len) - 4)));
          ctx.beginPath(); ctx.moveTo(px, wy + 17); ctx.lineTo(px + dir * 4, wy + 20); ctx.lineTo(px, wy + 23); ctx.closePath(); ctx.fill();
        }
      }
      ctx.fillStyle = '#fff'; ctx.fillRect(cx - 1, wy + 14, 2, 12);
    }
    // zbraň
    if (a && !this.over) {
      const w = weaponById(this.weaponId), t = a.team;
      const ammo = t.ammo[w.id];
      let txt = w.name + (ammo >= 0 ? ` (${ammo})` : '');
      if (w.fuse) txt += ` · rozbuška ${this.fuse} s`;
      if (w.id === 'hrach' && this.shotsLeft > 0) txt += ` · ještě ${this.shotsLeft}×`;
      if (a.jet) txt = 'Prdopack · palivo ' + Math.max(0, Math.round(a.jet.fuel / 3.2)) + ' %';
      ctx.font = `bold 14px ${F}`;
      const tw = ctx.measureText(txt).width + 54;
      ctx.fillStyle = 'rgba(30,20,15,0.7)'; roundRect(ctx, 14, 16, tw, 36, 18); ctx.fill();
      ctx.font = `22px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`; ctx.textAlign = 'left';
      ctx.fillText(a.jet ? '🎒' : w.icon, 22, 42);
      ctx.font = `bold 14px ${F}`; ctx.fillStyle = '#fff';
      ctx.fillText(txt, 52, 39);
    }
    // nápověda
    if (a && !a.team.ai && this.humanTurns <= 2 && this.phase === 'aim' && !this.hasFired && !this.cfg.touch) {
      ctx.font = `bold 12px ${F}`; ctx.textAlign = 'center';
      const hint = '←→ chůze · ↑↓ míření · MEZERNÍK držet = síla · ENTER skok · BACKSPACE salto · Q / pravé tlačítko = zbraně · 1–5 rozbuška';
      const w = ctx.measureText(hint).width + 24;
      const y = by0 - 26;
      ctx.fillStyle = 'rgba(30,20,15,0.6)'; roundRect(ctx, W2 / 2 - w / 2, y - 15, w, 22, 11); ctx.fill();
      ctx.fillStyle = '#ffe9a8'; ctx.fillText(hint, W2 / 2, y);
    }
  }
}

// ===== Počítačový hráč =====
class AI {
  constructor(g, b) { this.g = g; this.b = b; this.stage = 'think'; this.t = g.demo ? 25 : randi(50, 80); this.plan = null; }

  update() {
    const g = this.g, b = this.b;
    if (!b.alive || g.active !== b) return;
    if (!b.grounded && this.stage !== 'charge') return;
    switch (this.stage) {
      case 'think':
        if (--this.t > 0) return;
        this.plan = this.makePlan();
        this.stage = 'select'; this.t = 25;
        return;
      case 'select':
        if (--this.t > 0) return;
        if (!g.selectWeapon(this.plan.w)) { this.plan = { w: 'fazooka', facing: b.facing, angle: 0.7, power: 0.6 }; g.selectWeapon('fazooka'); }
        if (this.plan.fuse) g.fuse = Math.round(this.plan.fuse);
        b.facing = this.plan.facing || b.facing;
        this.stage = 'aim';
        return;
      case 'aim': {
        const d = this.plan.angle - b.aim;
        if (Math.abs(d) > 0.03) { b.aim += Math.sign(d) * 0.03; return; }
        b.aim = this.plan.angle; this.stage = 'fire'; this.t = 15;
        return;
      }
      case 'fire':
        if (--this.t > 0) return;
        if (this.plan.target) { g.targetAt(this.plan.tx, this.plan.ty); this.stage = 'done'; return; }
        if (this.plan.w === 'skip') { g.endTurn(); this.stage = 'done'; return; }
        g.startFire();
        this.stage = weaponById(this.plan.w).power ? 'charge' : 'done';
        return;
      case 'charge':
        if (g.charging && g.power >= this.plan.power) { g.releaseFire(); this.stage = 'done'; }
        else if (!g.charging) this.stage = 'done';
        return;
    }
  }

  score(pt, R, D) {
    const g = this.g, me = this.b;
    let s = 0;
    for (const e of g.beans) {
      if (!e.alive) continue;
      const d = dist(pt.x, pt.y, e.x, e.y), rr = R + e.r;
      if (d < rr) {
        const dmg = Math.min(e.hp, D * Math.min(1, (1 - d / rr) * 1.35));
        if (e.team === me.team) s -= dmg * 1.6 + (dmg >= e.hp ? 40 : 0);
        else s += dmg + (dmg >= e.hp ? 35 : 0);
      }
    }
    if (s === 0) {
      let md = 1e9;
      for (const e of g.beans) if (e.alive && e.team !== me.team) md = Math.min(md, dist(pt.x, pt.y, e.x, e.y));
      s = -md / 100;
    }
    return s;
  }

  makePlan() {
    const g = this.g, b = this.b, t = b.team;
    const enemies = g.beans.filter(e => e.alive && e.team !== t);
    if (!enemies.length) return { w: 'skip' };
    for (const e of enemies) {
      if (Math.abs(e.x - b.x) < 22 && Math.abs(e.y - b.y) < 20) return { w: 'varecka', facing: Math.sign(e.x - b.x) || 1, angle: 0.7 };
    }
    let best = { score: -1e9 };
    const test = (w, kind, R, D, fuse, stepA, stepP, r, bounce) => {
      for (const facing of [-1, 1]) for (let a = -0.9; a <= 1.45; a += stepA) for (let p = 0.25; p <= 1.001; p += stepP) {
        const pt = g.simulate(kind, b, facing, a, p, fuse, r, bounce);
        if (!pt) continue;
        const s = this.score(pt, R, D);
        if (s > best.score) best = { score: s, w, facing, angle: a, power: p, fuse: fuse / 60 };
      }
    };
    test('fazooka', 'rocket', 42, 48, 0, 0.07, 0.06);
    test('granat', 'bounce', 44, 46, 180, 0.12, 0.09, 3, 0.5);
    if (t.ammo.konzerva > 0 && best.score < 45 && Math.random() < 0.6) test('konzerva', 'bounce', 95, 72, 180, 0.14, 0.1, 5, 0.25);
    if (best.score < 6 && t.ammo.dest > 0) {
      let e = enemies[0];
      for (const x of enemies) if (dist(x.x, x.y, b.x, b.y) < dist(e.x, e.y, b.x, b.y)) e = x;
      return { w: 'dest', target: true, tx: e.x, ty: e.y, facing: b.facing, angle: b.aim };
    }
    if (best.score === -1e9) return { w: 'fazooka', facing: enemies[0].x > b.x ? 1 : -1, angle: 0.8, power: 0.7 };
    const err = g.demo ? 0.3 : (g.cfg.aiLevel != null ? g.cfg.aiLevel : 0.6);
    best.angle += rand(-0.06, 0.06) * err;
    best.power = clamp(best.power * (1 + rand(-0.04, 0.04) * err), 0.1, 1);
    return best;
  }
}
