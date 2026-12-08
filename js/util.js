'use strict';
// ===== Základní konstanty a pomocné funkce =====
const W = 2600, H = 1300, TAU = Math.PI * 2;
const GRAV = 0.22, MAXV = 14, WIND_K = 0.055;

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const pick = a => a[Math.floor(Math.random() * a.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

function shade(hex, amt) {
  let c = hex.replace('#', '');
  if (c.length === 3) c = c.split('').map(ch => ch + ch).join('');
  let r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
  if (amt > 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ===== Témata krajiny =====
const THEMES = {
  garden: {
    name: 'Zahrádka', sky: ['#6fc3f0', '#bfe8fb', '#fff4d6'], hills: ['#a9d98f', '#86c46f'], hillsFar: '#c9e7c0',
    soil: '#8f5d34', soilDark: '#5e3a1e', speck: ['#a8744a', '#5c381d', '#b98a5e', '#7a4c29'],
    top: '#62c43c', topDark: '#3e9a25', topLight: '#9be36b', rim: '#3b2310',
    water: ['#45aee0', '#1a5f96'], amb: 'leaf', sun: true, blades: true,
  },
  sweet: {
    name: 'Cukrárna', sky: ['#ff9fcf', '#ffd6ea', '#fff1e0'], hills: ['#f6b0d0', '#ea92bb'], hillsFar: '#fcd3e6',
    soil: '#70401f', soilDark: '#47240f', speck: ['#8a5533', '#5a2f14', '#a3683f'],
    top: '#ff8cc6', topDark: '#e0619f', topLight: '#ffc2e1', rim: '#2e170a', sprinkles: true,
    water: ['#c48cff', '#7d43c9'], amb: 'sprinkle', sun: true,
  },
  winter: {
    name: 'Zima', sky: ['#24345f', '#56699e', '#b6c4e8'], hills: ['#8fa3c9', '#6c80aa'], hillsFar: '#a9b8da',
    soil: '#6d7b93', soilDark: '#454f66', speck: ['#8a97ad', '#3f4a5e', '#a9b5c8'],
    top: '#f5f9ff', topDark: '#c7d4ea', topLight: '#ffffff', rim: '#262d3d',
    water: ['#2f73a6', '#123659'], amb: 'snow', moon: true,
  },
  mexico: {
    name: 'Mexiko', sky: ['#ff8a4c', '#ffc07a', '#ffe8bf'], hills: ['#e2a565', '#c88648'], hillsFar: '#efc493',
    soil: '#c98a4b', soilDark: '#8a5528', speck: ['#e0a86a', '#a06a35', '#f2c48d', '#b5763c'],
    top: '#9acb5b', topDark: '#6d9a35', topLight: '#c6e889', rim: '#4e2c0f',
    water: ['#3fb9c9', '#1a7c95'], amb: 'dust', sun: true, blades: true,
  },
};

// ===== Druhy fazolí a klobouky =====
const BEAN_TYPES = [
  { id: 'red', name: 'Červená', color: '#c8383a' },
  { id: 'white', name: 'Bílá', color: '#f3e7cf' },
  { id: 'black', name: 'Černá', color: '#3c3043' },
  { id: 'pinto', name: 'Strakatá', color: '#dcae80', spots: '#8a4b2a' },
  { id: 'green', name: 'Mungo', color: '#7cb342' },
  { id: 'purple', name: 'Fialová', color: '#9062c6' },
  { id: 'yellow', name: 'Žlutá', color: '#f2c230' },
  { id: 'pink', name: 'Růžová', color: '#ff8fb8' },
];
const beanType = id => BEAN_TYPES.find(t => t.id === id) || BEAN_TYPES[0];

const HATS = ['masle', 'koruna', 'kulich', 'kuchar', 'cylindr', 'kovboj', 'kvetina', 'zadny'];
const HAT_NAMES = {
  zadny: 'Bez klobouku', masle: 'Mašle', koruna: 'Koruna', kulich: 'Kulich', kuchar: 'Kuchař',
  cylindr: 'Cylindr', kovboj: 'Kovboj', kvetina: 'Kytička',
};

const BEAN_NAMES = ['Bobík', 'Fazolka', 'Lusk', 'Hrášek', 'Čočka', 'Pinto', 'Mungo', 'Adzuki', 'Borlotti',
  'Edamame', 'Limka', 'Fazulín', 'Klíček', 'Šlupka', 'Bobina', 'Luštěnka', 'Fazolínek', 'Ledvinka', 'Sója',
  'Cizrna', 'Lupínek', 'Kulička', 'Bobeš', 'Fazolína'];

const LINES = {
  start: ['Jdu na to!', 'Teď uvidíte!', 'Hlavně neprdět…', 'Fazole do boje!', 'Mám plán. Asi.', 'Tohle bude bomba!',
    'Držte mi lusk!', 'Jsem připravená!', 'Kdo mi sněd svačinu?!', 'Pozor, jdu já!'],
  hurt: ['Au!', 'Moje slupka!', 'Jaúúú!', 'To si odneseš!', 'Hej!', 'To štíplo!', 'Au, au, au!', 'Fazolová pomsta!', 'Bolí to!'],
  death: ['Rozvařila jsem se…', 'Sbohem, lusku!', 'Řekněte mamce…', 'Vrátím se… jako polívka!', 'Uvařená…', 'Klíčím do nebe…'],
  drown: ['Blbl blb!', 'Neumím plavat!', 'Glo glo glo…', 'Studenáááá!'],
  miss: ['Vedle jak ta jedle!', 'No… to byl jen test.', 'Vítr! Za to může vítr!', 'Ups.', 'Příště určitě!', 'Schválně jsem netrefila.'],
  gas: ['Fuj!', 'Kdo to byl?!', 'To smrdí!', 'Necítím nohy!', 'Okno! Otevřete okno!'],
  crate: ['Jupí!', 'Dárek!', 'Moje!', 'Ježíšek!'],
  kill: ['Ha!', 'Jedna fazole dole!', 'Bomba!', 'Jsem nejlepší!'],
  fart: ['Pardon…', 'To jsem nebyla já!', 'Prrrd!', 'Ups, fazole…'],
};

// ===== Zbraně =====
// ammo: -1 = nekonečno
const WEAPONS = [
  { id: 'fazooka', name: 'Fazooka', icon: '🚀', ammo: -1, power: true, desc: 'Vystřelí raketovou fazoli. Pozor na vítr!' },
  { id: 'granat', name: 'Luskový granát', icon: '💣', ammo: -1, power: true, fuse: true, desc: 'Skáče a bouchne po nastaveném čase (klávesy 1–5).' },
  { id: 'chilli', name: 'Chilli bomba', icon: '🌶️', ammo: 3, power: true, fuse: true, desc: 'Bouchne a rozprskne pálivé papričky.' },
  { id: 'prd', name: 'Prdící fazole', icon: '💨', ammo: 2, power: true, fuse: true, desc: 'Vypustí smradlavý mrak. Kdo v něm stojí, trpí.' },
  { id: 'konzerva', name: 'Obří konzerva', icon: '🥫', ammo: 1, power: true, desc: 'Obrovský výbuch fazolí v tomatové omáčce.' },
  { id: 'hrach', name: 'Hrachovka', icon: '🟢', ammo: -1, shots: 2, desc: 'Dvě rychlé střely hrachem. Bez větru.' },
  { id: 'varecka', name: 'Vařečka', icon: '🥄', ammo: -1, desc: 'Pořádná rána zblízka. Fazole letí do dáli!' },
  { id: 'dynamit', name: 'Feferonka TNT', icon: '🧨', ammo: 1, desc: 'Polož a uteč! Za 5 sekund velké BUM.' },
  { id: 'mina', name: 'Mina', icon: '⚫', ammo: 2, desc: 'Polož ji na zem. Kdo se přiblíží, bouchne.' },
  { id: 'klicek', name: 'Klíček kamikaze', icon: '🌱', ammo: 1, desc: 'Malý klíček běží vpřed. Mezerníkem odpálíš.' },
  { id: 'dest', name: 'Fazolový déšť', icon: '🌧️', ammo: 1, target: true, desc: 'Klikni na cíl – z nebe naprší fazole.' },
  { id: 'stonek', name: 'Fazolový stonek', icon: '🎋', ammo: 3, target: true, desc: 'Vyroste plošinka. Šipky ↑↓ natáčí, klik postaví.' },
  { id: 'teleport', name: 'Teleport', icon: '✨', ammo: 2, target: true, util: true, desc: 'Klikni kamkoliv a přenes se tam.' },
  { id: 'prdopack', name: 'Prdopack', icon: '🎒', ammo: 1, util: true, desc: 'Létej na prdy! ↑ tah, ←→ směr, mezerník vypne.' },
  { id: 'skip', name: 'Vynechat tah', icon: '⏭️', ammo: -1, desc: 'Nic nedělat a předat tah.' },
  { id: 'vzdat', name: 'Vzdát se', icon: '🏳️', ammo: -1, desc: 'Celý tým to zabalí.' },
];
const weaponById = id => WEAPONS.find(w => w.id === id);

// ===== Zvuky (syntetizované, bez souborů) =====
const SFX = {
  ctx: null, out: null, muted: false, nb: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    this.out.connect(comp); comp.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.nb = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  },
  ok() { return this.ctx && !this.muted && this.ctx.state === 'running'; },
  env(g, t0, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  },
  noise(dur, { f = 800, f2 = null, q = 0.8, type = 'lowpass', vol = 0.4, a = 0.005, delay = 0 } = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.nb;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    fl.Q.value = q;
    const g = c.createGain(); this.env(g, t, a, vol, dur);
    s.connect(fl); fl.connect(g); g.connect(this.out);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  tone(f1, f2, dur, { type = 'square', vol = 0.15, a = 0.005, delay = 0 } = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); this.env(g, t, a, vol, dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  },
  boom(size = 1) {
    const s = Math.min(1.6, size);
    this.noise(0.5 + s * 0.6, { f: 2000, f2: 50, vol: Math.min(1, 0.45 + s * 0.4) });
    this.tone(120, 28, 0.4 + s * 0.4, { type: 'sine', vol: 0.55 });
    this.noise(0.12, { f: 3500, type: 'highpass', vol: 0.22 });
  },
  fart(len = 0.6) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    const base = rand(70, 125);
    o.frequency.setValueAtTime(base * 1.35, t);
    o.frequency.exponentialRampToValueAtTime(base * 0.65, t + len);
    const lfo = c.createOscillator(); lfo.frequency.value = rand(16, 32);
    const lg = c.createGain(); lg.gain.value = base * 0.4;
    lfo.connect(lg); lg.connect(o.frequency);
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = rand(450, 900); fl.Q.value = 5;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.03);
    g.gain.setValueAtTime(0.45, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(fl); fl.connect(g); g.connect(this.out);
    o.start(t); lfo.start(t); o.stop(t + len + 0.05); lfo.stop(t + len + 0.05);
    this.noise(len, { f: 280, vol: 0.12, q: 2 });
  },
  shoot() { this.noise(0.35, { f: 900, f2: 200, vol: 0.35 }); this.tone(300, 80, 0.2, { type: 'triangle', vol: 0.2 }); },
  throw() { this.noise(0.22, { f: 1600, f2: 500, type: 'bandpass', vol: 0.3, q: 1.5 }); },
  jump() { this.tone(300, 620, 0.12, { type: 'square', vol: 0.06 }); },
  bounce() { this.tone(380, 260, 0.06, { type: 'triangle', vol: 0.1 }); },
  bonk() { this.tone(540, 190, 0.2, { type: 'triangle', vol: 0.4 }); this.noise(0.06, { f: 2500, vol: 0.3, type: 'bandpass' }); },
  whoosh() { this.noise(0.25, { f: 600, f2: 2200, type: 'bandpass', vol: 0.25, q: 2 }); },
  splash() { this.noise(0.8, { f: 3000, f2: 300, vol: 0.4, type: 'bandpass', q: 0.6 }); },
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, f, 0.12, { type: 'triangle', vol: 0.15, delay: i * 0.07 })); },
  tick() { this.tone(1400, 1400, 0.04, { type: 'square', vol: 0.05 }); },
  beep() { this.tone(1800, 1800, 0.08, { type: 'square', vol: 0.09 }); },
  ouch() { const f = rand(520, 820); this.tone(f, f * 0.55, 0.22, { type: 'triangle', vol: 0.22 }); this.tone(f * 1.5, f * 0.8, 0.2, { type: 'sine', vol: 0.07 }); },
  turn() { this.tone(523, 523, 0.12, { type: 'triangle', vol: 0.14 }); this.tone(784, 784, 0.22, { type: 'triangle', vol: 0.14, delay: 0.1 }); },
  pew() { this.tone(1300, 300, 0.12, { type: 'square', vol: 0.1 }); this.noise(0.08, { f: 3000, vol: 0.15, type: 'highpass' }); },
  teleport() { this.tone(300, 2000, 0.4, { type: 'sine', vol: 0.15 }); this.tone(450, 3000, 0.4, { type: 'sine', vol: 0.08, delay: 0.05 }); },
  chord() { [392, 494, 587, 784].forEach((f, i) => this.tone(f, f, 1.4, { type: 'triangle', vol: 0.08, a: 0.15, delay: i * 0.04 })); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, f, 0.22, { type: 'square', vol: 0.07, delay: i * 0.14 })); },
  click() { this.tone(800, 600, 0.04, { type: 'square', vol: 0.05 }); },
  grow() { this.tone(200, 900, 0.5, { type: 'triangle', vol: 0.12 }); this.noise(0.4, { f: 1200, vol: 0.08, type: 'bandpass' }); },
  whistle() { this.tone(2200, 700, 1.1, { type: 'sine', vol: 0.05 }); },
};
