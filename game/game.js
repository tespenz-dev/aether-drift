/* ============================================================================
   AETHER DRIFT — a deep-space expedition game
   Original work by Zhain Muchtar. Plays fully offline: no network requests,
   no external assets. All art is drawn on canvas; all sound is synthesized
   with WebAudio. Keyboard + mouse.
   ============================================================================ */
'use strict';

/* ---------------- Seeded RNG (fixed seed => reproducible world) ------------ */
/* DETERMINISM RULE (make.fun grades two runs for identical results): all
   gameplay randomness MUST use rng(). Math.random() and Date.now() are banned. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(2187);

/* ---------------- Constants ------------------------------------------------ */
const TAU = Math.PI * 2;
const WORLD_R = 6000;            // soft world radius for the minimap
const STAR_R = 260;
const ORE_CAP = 60;
const CRYSTALS_NEEDED = 6;
const FUEL_MAX = 100, HULL_MAX = 100;
const THRUST = 150;              // px/s^2
const ROT_SPEED = 3.4;           // rad/s
const FUEL_BURN = 2.0;           // per second of thrust
const SCAN_TIME = 2.2;
const MINE_RATE = 1.5;           // ore per second
const HEAT_UP = 24, HEAT_DOWN = 34;

/* ---------------- World definition ---------------------------------------- */
const PLANETS = [
  { id: 'veyra',   name: 'Veyra',        type: 'Rocky world',   orbit: 900,  angle: 0.6, speed: 0.010, r: 52,  c1: '#b06a3b', c2: '#5e3016', ore: 40, crystals: 0, desc: 'Iron-rich badlands. Old survey drones still blink here.' },
  { id: 'kethis',  name: 'Kethis',       type: 'Desert world',  orbit: 1400, angle: 2.4, speed: 0.008, r: 58,  c1: '#d9b36a', c2: '#8a6a2a', ore: 35, crystals: 0, desc: 'Dune seas hide shallow ore veins under the sand.' },
  { id: 'nhal',    name: 'Nhal',         type: 'Ocean world',   orbit: 1900, angle: 4.1, speed: 0.006, r: 62,  c1: '#3f8fd2', c2: '#123f6e', ore: 20, crystals: 1, desc: 'A world-spanning sea. Something glints on its floor.' },
  { id: 'brume',   name: 'Brume',        type: 'Gas giant',     orbit: 2500, angle: 1.2, speed: 0.005, r: 110, c1: '#9a7fd2', c2: '#4a2f7d', ore: 0,  crystals: 0, gas: true, desc: 'A banded giant. Skim its clouds to refill your tanks.' },
  { id: 'sable',   name: 'Sable',        type: 'Ice world',     orbit: 3100, angle: 5.5, speed: 0.004, r: 55,  c1: '#cfe8f5', c2: '#5d89a8', ore: 25, crystals: 2, desc: 'Glaciers of frozen methane. Crystals sleep in the ice.' },
  { id: 'pyrrhos', name: 'Pyrrhos',      type: 'Lava world',    orbit: 3600, angle: 3.3, speed: 0.003, r: 60,  c1: '#ff7a3c', c2: '#5e0f0f', ore: 15, crystals: 2, hot: true, desc: 'Rivers of fire. Rich — and it burns the careless.' },
  { id: 'aether',  name: 'Aether Prime', type: 'Crystal world', orbit: 4200, angle: 0.2, speed: 0.002, r: 66,  c1: '#b07dff', c2: '#2a1060', ore: 20, crystals: 3, desc: 'The jewel of the Reach. Its crystals sing to the Gate.' },
];
const STATIONS = [
  { id: 'meridian', name: 'Port Meridian', x: 1150, y: -620, desc: 'Trade post of the Reach. Fuel, repairs, fair prices.' },
  { id: 'relay',    name: 'Relay Ix',      x: -2650, y: 2350, desc: 'A quiet relay station. Cheap fuel, no questions.' },
];
const ANOMALIES = [
  { id: 'derelict', name: 'Derelict — SS Halcyon', x: -2600, y: 1800, kind: 'derelict', desc: 'A dead survey ship, sister to your own.' },
  { id: 'signal',   name: 'Unknown Signal',        x: 2800,  y: -2400, kind: 'signal',   desc: 'A repeating signal. Someone is — was — out here.' },
  { id: 'nebula',   name: 'The Pale Nebula',       x: -3600, y: -2600, kind: 'nebula',   desc: 'Ionised gas, thick enough to drink. Almost.' },
];
const GATE = { x: 5600, y: 900, r: 130 };
const ASTEROID_BELTS = [ { orbit: 1650, n: 26 }, { orbit: 3350, n: 24 } ];

/* ---------------- State ---------------------------------------------------- */
const S = {
  screen: 'title',        // title | playing | paused | help | station | win | lose
  prevScreen: 'title',
  time: 0,                // mission seconds
  ship: null,
  planets: [], asteroids: [], drones: [], particles: [],
  log: [],                // {t, text, fresh}
  charted: 0, crystalsFound: 0,
  score: 0,
  autopilot: null,        // {x, y} or null
  keys: {},
  zoom: 1, cam: { x: 0, y: 0 },
  action: null,           // {kind:'scan'|'mine', target, progress, heat}
  dockedAt: null,
  rescued: 0,
  muted: false,
  saveLoaded: false,
  eventsDone: {},
  starfield: [],
  nebulas: [],
  toastTimer: null,
};

function newShip() {
  return {
    x: 700, y: 300, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: FUEL_MAX, hull: HULL_MAX, credits: 250, ore: 0, crystals: 0,
    thrusting: false, invuln: 0,
  };
}
function buildWorld() {
  S.planets = PLANETS.map(p => ({
    ...p, oreLeft: p.ore, crystalsLeft: p.crystals,
    scanned: false, minedOre: 0, angleNow: p.angle,
  }));
  S.asteroids = [];
  for (const belt of ASTEROID_BELTS) {
    for (let i = 0; i < belt.n; i++) {
      const a = rng() * TAU, r = belt.orbit + (rng() - 0.5) * 220;
      S.asteroids.push({
        x: Math.cos(a) * r, y: Math.sin(a) * r, r: 10 + rng() * 16,
        oreLeft: 3 + Math.floor(rng() * 4), rot: rng() * TAU, spin: (rng() - 0.5) * 0.4,
        verts: Array.from({ length: 7 }, () => 0.75 + rng() * 0.5),
      });
    }
  }
  S.drones = [
    { x: 1500, y: 1500, vx: 0, vy: 0, angle: 0, cool: 0, r: 16 },
    { x: -1800, y: -1200, vx: 0, vy: 0, angle: 0, cool: 0, r: 16 },
  ];
  S.particles = [];
  S.starfield = Array.from({ length: 900 }, () => ({
    x: (rng() - 0.5) * WORLD_R * 2.4, y: (rng() - 0.5) * WORLD_R * 2.4,
    s: rng() * 1.8 + 0.4, tw: rng() * TAU, c: rng() < 0.85 ? '#ffffff' : (rng() < 0.5 ? '#ffd9a0' : '#a0c8ff'),
  }));
  S.nebulas = [
    { x: -2200, y: -3200, r: 1500, c: 'rgba(90,60,160,0.10)' },
    { x: 3000, y: 2600, r: 1300, c: 'rgba(40,110,140,0.10)' },
    { x: -3600, y: -2600, r: 900, c: 'rgba(160,90,120,0.12)' },
    { x: 800, y: 3400, r: 1100, c: 'rgba(60,90,160,0.09)' },
  ];
}

/* ---------------- DOM helpers ---------------------------------------------- */
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const minimap = $('minimap'), mctx = minimap.getContext('2d');
let W = 0, H = 0;
function resize() {
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}
addEventListener('resize', resize);

/* ---------------- Audio (synthesized, no files) ---------------------------- */
let AC = null, thrustOsc = null, thrustGain = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function beep(freq, dur, type, vol, slideTo) {
  if (S.muted) return; const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination);
  o.start(); o.stop(ac.currentTime + dur);
}
function thrustSound(on) {
  if (S.muted) on = false;
  const ac = audio(); if (!ac) return;
  if (on && !thrustOsc) {
    thrustOsc = ac.createOscillator(); thrustGain = ac.createGain();
    thrustOsc.type = 'sawtooth'; thrustOsc.frequency.value = 55;
    thrustGain.gain.value = 0.02;
    thrustOsc.connect(thrustGain).connect(ac.destination); thrustOsc.start();
  } else if (!on && thrustOsc) {
    try { thrustOsc.stop(); } catch (e) {}
    thrustOsc = null; thrustGain = null;
  }
}

/* ---------------- Log / toast / HUD ---------------------------------------- */
function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
function addLog(text) {
  S.log.unshift({ t: fmtTime(S.time), text, fresh: true });
  if (S.log.length > 40) S.log.pop();
  const ul = $('log-list'); ul.innerHTML = '';
  for (const e of S.log.slice(0, 6)) {
    const li = document.createElement('li');
    if (e.fresh) li.className = 'fresh';
    const sp = document.createElement('span'); sp.className = 't'; sp.textContent = e.t;
    li.appendChild(sp); li.appendChild(document.createTextNode(e.text));
    ul.appendChild(li);
  }
  S.log.forEach(e => { e.fresh = false; });
}
function toast(text, ms) {
  const el = $('toast'); el.textContent = text; el.classList.add('show');
  clearTimeout(S.toastTimer);
  S.toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2600);
}
function setRes(id, val, cls) {
  const el = $(id); const b = el.querySelector('b');
  if (b.textContent !== String(val)) b.textContent = val;
  el.className = 'res' + (cls ? ' ' + cls : '');
}
function updateHUD() {
  const sh = S.ship;
  setRes('res-fuel', Math.ceil(sh.fuel), sh.fuel <= 20 ? 'low' : '');
  setRes('res-hull', Math.ceil(sh.hull), sh.hull <= 30 ? 'low' : '');
  setRes('res-credits', sh.credits);
  setRes('res-ore', Math.floor(sh.ore) + '/' + ORE_CAP, sh.ore >= ORE_CAP ? 'low' : '');
  setRes('res-crystals', sh.crystals + '/' + CRYSTALS_NEEDED, sh.crystals >= CRYSTALS_NEEDED ? 'good' : '');
  setRes('res-charted', S.charted + '/7', S.charted >= 7 ? 'good' : '');
  setRes('res-time', fmtTime(S.time));
  const list = $('objective-list');
  const items = list.querySelectorAll('li');
  items[0].classList.toggle('done', S.charted >= 7);
  items[0].querySelector('.obj-count').textContent = S.charted + '/7';
  items[1].classList.toggle('done', sh.crystals >= CRYSTALS_NEEDED);
  items[1].querySelector('.obj-count').textContent = sh.crystals + '/' + CRYSTALS_NEEDED;
  items[2].classList.toggle('done', S.screen === 'win');
}
function setHint(html) { $('context-hint').innerHTML = html; }

/* ---------------- Screens --------------------------------------------------- */
const SCREENS = ['screen-title', 'screen-pause', 'screen-help', 'screen-station', 'screen-win', 'screen-lose'];
function showScreen(name) {
  for (const id of SCREENS) $(id).classList.toggle('hidden', id !== name);
  if (name) S.screen = name.replace('screen-', '');
  else S.screen = 'playing';
}
function startGame(fresh) {
  if (fresh || !S.ship) {
    S.ship = newShip(); buildWorld();
    S.time = 0; S.log = []; S.charted = 0; S.crystalsFound = 0;
    S.autopilot = null; S.action = null; S.dockedAt = null; S.rescued = 0; S.eventsDone = {};
    $('log-list').innerHTML = '';
    addLog('Expedition launched. The Reach is open — chart it, mine it, come home.');
    addLog('Port Meridian lies nearby. Fuel is finite; spend it like it matters.');
    setHint('Fly with <b>W A S D</b> / arrows — or click a destination to autopilot.');
  }
  showScreen(null);
  $('btn-continue').classList.add('hidden');
  beep(440, 0.15, 'sine', 0.08, 880);
}
function gameOver(kind, text) {
  thrustSound(false);
  updateHUD();
  const sh = S.ship;
  const score = computeScore();
  const rows = [
    ['Mission time', fmtTime(S.time)],
    ['Planets charted', S.charted + ' / 7'],
    ['Xenocrystals', sh.crystals + ' / ' + CRYSTALS_NEEDED],
    ['Credits earned', sh.credits],
    ['Ore in cargo', sh.ore],
    ['Rescues called', S.rescued],
    ['FINAL SCORE', score],
  ];
  const html = rows.map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
  if (kind === 'win') {
    $('win-stats').innerHTML = html;
    showScreen('screen-win');
    beep(523, 0.3, 'sine', 0.1); setTimeout(() => beep(659, 0.3, 'sine', 0.1), 180);
    setTimeout(() => beep(784, 0.5, 'sine', 0.1), 360);
  } else {
    $('lose-title').textContent = kind === 'stranded' ? 'STRANDED IN THE REACH' : 'LOST IN THE REACH';
    $('lose-text').textContent = text;
    $('lose-stats').innerHTML = html;
    showScreen('screen-lose');
    beep(220, 0.5, 'sawtooth', 0.08, 110);
  }
  saveGame(true);
}
function computeScore() {
  const sh = S.ship;
  return Math.max(0, sh.credits + S.charted * 500 + sh.crystals * 1000 + Math.max(0, 3600 - Math.floor(S.time)) * 1);
}

/* ---------------- Save / load ---------------------------------------------- */
const SAVE_KEY = 'aetherdrift-save-v1';
function saveGame(final) {
  try {
    if (!S.ship) return;
    const data = {
      ship: S.ship, time: S.time, charted: S.charted,
      planets: S.planets.map(p => ({ id: p.id, scanned: p.scanned, oreLeft: p.oreLeft, crystalsLeft: p.crystalsLeft, minedOre: p.minedOre, angleNow: p.angleNow })),
      asteroids: S.asteroids.map(a => ({ x: a.x, y: a.y, r: a.r, oreLeft: a.oreLeft })),
      eventsDone: S.eventsDone, log: S.log.slice(0, 12), rescued: S.rescued,
      final: !!final, savedAt: Math.floor(S.time),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) { /* storage unavailable — game still plays */ }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (d.final) return false;
    S.ship = d.ship; S.time = d.time; S.charted = d.charted; S.rescued = d.rescued || 0;
    S.eventsDone = d.eventsDone || {}; S.log = d.log || [];
    buildWorld();
    for (const sp of d.planets) {
      const p = S.planets.find(q => q.id === sp.id);
      if (p) Object.assign(p, sp);
    }
    for (let i = 0; i < d.asteroids.length && i < S.asteroids.length; i++) {
      S.asteroids[i].oreLeft = d.asteroids[i].oreLeft;
    }
    S.saveLoaded = true;
    const ul = $('log-list'); ul.innerHTML = '';
    for (const e of S.log.slice(0, 6)) {
      const li = document.createElement('li');
      const sp = document.createElement('span'); sp.className = 't'; sp.textContent = e.t;
      li.appendChild(sp); li.appendChild(document.createTextNode(e.text)); ul.appendChild(li);
    }
    return true;
  } catch (e) { return false; }
}

/* ---------------- Helpers ---------------------------------------------------- */
function planetPos(p) { return { x: Math.cos(p.angleNow) * p.orbit, y: Math.sin(p.angleNow) * p.orbit }; }
function dist(a, b) { const dx = a.x - b.x, dy = a.y - b.y; return Math.hypot(dx, dy); }
function nearestInteractable() {
  const sh = S.ship;
  for (const p of S.planets) {
    const pos = planetPos(p);
    if (dist(sh, pos) < p.r + 150) return { kind: 'planet', obj: p, pos };
  }
  for (const a of S.asteroids) {
    if (a.oreLeft > 0 && dist(sh, a) < a.r + 90) return { kind: 'asteroid', obj: a, pos: a };
  }
  for (const st of STATIONS) {
    if (dist(sh, st) < 150) return { kind: 'station', obj: st, pos: st };
  }
  for (const an of ANOMALIES) {
    if (!S.eventsDone[an.id] && dist(sh, an) < 170) return { kind: 'anomaly', obj: an, pos: an };
  }
  const gd = dist(sh, GATE);
  if (gd < GATE.r + 60) return { kind: 'gate', obj: GATE, pos: GATE };
  return null;
}
function spawnParticles(x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, s = (speed || 60) * (0.3 + rng() * 0.7);
    S.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + rng() * 0.6, max: 1, color: color || '#ffd9a0', r: 1 + rng() * 2 });
  }
}

/* ---------------- Actions: scan / mine / dock / events --------------------- */
function beginAction(kind, target) {
  S.action = { kind, target, progress: 0, heat: S.action && S.action.kind === 'mine' ? S.action.heat : 0, oreAcc: 0 };
  $('action-bar').classList.remove('hidden');
  $('action-bar').classList.toggle('heat', kind === 'mine');
  $('action-label').textContent = kind === 'scan' ? 'SCANNING…' : 'MINING — RELEASE TO COOL';
}
function endAction() {
  S.action = null;
  $('action-bar').classList.add('hidden');
}
function finishScan(p) {
  p.scanned = true; S.charted++;
  S.ship.credits += 25;
  addLog('Charted ' + p.name + ' (' + p.type + '). ' + p.desc + ' Survey data sold: +25 cr.');
  toast('🗺️ ' + p.name + ' charted! +25 cr survey data', 3000);
  beep(880, 0.2, 'sine', 0.09, 1320);
  if (p.gas) addLog('Brume’s clouds are breathable fuel. Skim close to refill tanks.');
  if (p.hot) addLog('Warning: Pyrrhos radiates killing heat. Mine fast, leave faster.');
  if (S.charted === 7) {
    addLog('All seven worlds charted. The Gate will open once six crystals are aboard.');
    toast('★ All 7 planets charted! Now gather 6 Xenocrystals.', 3800);
  }
  saveGame(false);
}
function mineTick(dt) {
  const a = S.action, sh = S.ship;
  if (a.kind !== 'mine') return;
  a.heat = Math.min(100, a.heat + HEAT_UP * dt);
  if (a.heat >= 100) {
    sh.hull -= 10; addLog('Drill overheated! Hull damage −10.');
    toast('🔥 Drill overheated — hull −10!', 2600);
    beep(180, 0.4, 'sawtooth', 0.1, 90);
    a.heat = 40; endAction(); return;
  }
  const t = a.target;
  if (t.kind === 'planet') {
    const p = t.obj;
    if (p.oreLeft <= 0 && p.crystalsLeft <= 0) { toast('This world is mined out.'); endAction(); return; }
    const gain = Math.min(MINE_RATE * dt, p.oreLeft);
    if (sh.ore >= ORE_CAP) { toast('Cargo hold full — sell ore at a station.'); endAction(); return; }
    p.oreLeft -= gain; p.minedOre += gain; sh.ore = Math.min(ORE_CAP, sh.ore + gain);
    // Every 6 ore mined from a crystal-bearing world yields 1 Xenocrystal.
    const awarded = p.crystals - p.crystalsLeft;
    if (p.crystalsLeft > 0 && Math.floor(p.minedOre / 6) > awarded) {
      p.crystalsLeft--; sh.crystals++;
      addLog('💠 Xenocrystal recovered on ' + p.name + '! (' + sh.crystals + '/' + CRYSTALS_NEEDED + ')');
      toast('💠 Xenocrystal found on ' + p.name + '!', 3000);
      beep(1046, 0.25, 'sine', 0.1, 1568);
    }
  } else if (t.kind === 'asteroid') {
    const r = t.obj;
    if (r.oreLeft <= 0) { toast('This rock is spent.'); endAction(); return; }
    if (sh.ore >= ORE_CAP) { toast('Cargo hold full — sell ore at a station.'); endAction(); return; }
    const gain = Math.min(MINE_RATE * dt, r.oreLeft);
    r.oreLeft -= gain; sh.ore = Math.min(ORE_CAP, sh.ore + gain);
  }
  a.progress = 1; // mining is continuous; bar shows heat instead
  $('action-fill').style.width = a.heat + '%';
  $('action-sub').textContent = 'HEAT ' + Math.round(a.heat) + '% — ore ' + Math.floor(sh.ore) + '/' + ORE_CAP;
  if (rng() < dt * 8) spawnParticles(sh.x + Math.cos(sh.angle) * 24, sh.y + Math.sin(sh.angle) * 24, 1, '#ffd9a0', 40);
}
function scanTick(dt) {
  const a = S.action, p = a.target.obj;
  a.progress += dt / SCAN_TIME;
  $('action-fill').style.width = Math.min(100, a.progress * 100) + '%';
  $('action-sub').textContent = 'Surveying ' + p.name + ' — ' + Math.round(Math.min(100, a.progress * 100)) + '%';
  if (a.progress >= 1) { endAction(); finishScan(p); }
}
function dock(st) {
  S.dockedAt = st; S.autopilot = null; S._lastDock = st;
  $('station-name').textContent = st.name.toUpperCase();
  $('station-desc').textContent = st.desc;
  refreshStation(); showScreen('screen-station');
  addLog('Docked at ' + st.name + '.');
  beep(660, 0.15, 'sine', 0.08, 990);
}
function refreshStation() {
  const sh = S.ship;
  $('st-ore').textContent = Math.floor(sh.ore);
  $('st-fuel').textContent = Math.ceil(sh.fuel);
  $('st-hull').textContent = Math.ceil(sh.hull);
  $('st-credits').textContent = sh.credits;
  $('btn-sell').disabled = sh.ore < 1;
  $('btn-fuel').disabled = sh.fuel >= FUEL_MAX || sh.credits < 1;
  $('btn-repair').disabled = sh.hull >= HULL_MAX || sh.credits < 1;
}
function triggerAnomaly(an) {
  S.eventsDone[an.id] = true;
  const sh = S.ship;
  if (an.kind === 'derelict') {
    sh.crystals += 2;
    addLog('Boarded the derelict SS Halcyon. Her vault held 2 Xenocrystals — and a captain’s last note: “Tell them the Gate is real.”');
    toast('💠💠 Salvaged 2 Xenocrystals from the derelict!', 3600);
  } else if (an.kind === 'signal') {
    sh.credits += 150;
    addLog('The signal was a dead prospector’s cache beacon. Salvage sold: +150 cr.');
    toast('📡 Cache beacon found: +150 cr', 3000);
  } else if (an.kind === 'nebula') {
    sh.fuel = Math.min(FUEL_MAX, sh.fuel + 40);
    addLog('The Pale Nebula’s ionised gas refines into fuel. Tanks +40.');
    toast('🌌 Nebula skimmed: fuel +40', 3000);
  }
  beep(1046, 0.2, 'sine', 0.09, 1568);
  saveGame(false);
}
function rescueBeacon() {
  const sh = S.ship;
  if (sh.fuel > 20) { toast('Rescue beacon only works when fuel is critical (< 20).'); return; }
  if (sh.credits < 100) { toast('Rescue costs 100 cr — you cannot afford it.'); return; }
  sh.credits -= 100; S.rescued++;
  const st = STATIONS[0];
  sh.x = st.x + 180; sh.y = st.y + 120; sh.vx = 0; sh.vy = 0; sh.fuel = 40;
  S.autopilot = null;
  addLog('Rescue drone towed the Kestrel to Port Meridian. −100 cr. Fuel restored to 40.');
  toast('🛰️ Rescue tow complete — docked near Port Meridian (−100 cr).', 3600);
  beep(523, 0.25, 'sine', 0.09, 784);
}

/* ---------------- Update ---------------------------------------------------- */
function update(dt) {
  const sh = S.ship;
  S.time += dt;
  // planet orbits
  for (const p of S.planets) p.angleNow += p.speed * dt;
  for (const a of S.asteroids) a.rot += a.spin * dt;

  // --- input: rotation & thrust ---
  const k = S.keys;
  let manual = false;
  if (k['arrowleft'] || k['a']) { sh.angle -= ROT_SPEED * dt; manual = true; }
  if (k['arrowright'] || k['d']) { sh.angle += ROT_SPEED * dt; manual = true; }
  let thrust = false;
  if ((k['arrowup'] || k['w']) && sh.fuel > 0) { thrust = true; manual = true; }
  if (k['arrowdown'] || k['s']) { // brake
    sh.vx *= Math.max(0, 1 - 2.2 * dt); sh.vy *= Math.max(0, 1 - 2.2 * dt);
    manual = true;
  }
  // autopilot
  if (S.autopilot && !manual) {
    const dx = S.autopilot.x - sh.x, dy = S.autopilot.y - sh.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) { S.autopilot = null; }
    else {
      const want = Math.atan2(dy, dx);
      let diff = want - sh.angle;
      while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
      sh.angle += Math.max(-ROT_SPEED * dt, Math.min(ROT_SPEED * dt, diff));
      if (Math.abs(diff) < 0.6 && sh.fuel > 0) thrust = true;
    }
  } else if (manual) S.autopilot = null;

  if (thrust) {
    sh.vx += Math.cos(sh.angle) * THRUST * dt;
    sh.vy += Math.sin(sh.angle) * THRUST * dt;
    sh.fuel = Math.max(0, sh.fuel - FUEL_BURN * dt);
    sh.thrusting = true;
    if (rng() < dt * 30) {
      S.particles.push({
        x: sh.x - Math.cos(sh.angle) * 18, y: sh.y - Math.sin(sh.angle) * 18,
        vx: -Math.cos(sh.angle) * 70 + (rng() - 0.5) * 30,
        vy: -Math.sin(sh.angle) * 70 + (rng() - 0.5) * 30,
        life: 0.4, max: 0.4, color: '#ffb347', r: 2,
      });
    }
  } else sh.thrusting = false;
  thrustSound(thrust);

  // drag + integrate
  sh.vx *= Math.max(0, 1 - 0.08 * dt); sh.vy *= Math.max(0, 1 - 0.08 * dt);
  sh.x += sh.vx * dt; sh.y += sh.vy * dt;
  if (sh.invuln > 0) sh.invuln -= dt;

  // camera
  S.cam.x += (sh.x - S.cam.x) * Math.min(1, 4 * dt);
  S.cam.y += (sh.y - S.cam.y) * Math.min(1, 4 * dt);

  // --- hazards ---
  const starD = Math.hypot(sh.x, sh.y);
  if (starD < STAR_R + 60) {
    sh.hull -= 14 * dt;
    if (rng() < dt * 2) { addLog('⚠️ Too close to the star — hull burning!'); }
  }
  for (const p of S.planets) {
    const pos = planetPos(p);
    const d = dist(sh, pos);
    if (p.hot && d < p.r + 150) sh.hull -= 5 * dt;
    if (p.gas && d < p.r + 190 && sh.fuel < FUEL_MAX) {
      sh.fuel = Math.min(FUEL_MAX, sh.fuel + 2.5 * dt);
      if (rng() < dt * 0.5) addLog('Skimming Brume — tanks refilling.');
    }
    if (d < p.r + 14 && sh.invuln <= 0) { // bumped the surface
      sh.hull -= 4; sh.invuln = 1;
      const nx = (sh.x - pos.x) / (d || 1), ny = (sh.y - pos.y) / (d || 1);
      sh.vx = nx * 90; sh.vy = ny * 90;
      addLog('Hull scraped on ' + p.name + ' (−4).');
      beep(140, 0.25, 'sawtooth', 0.09, 70);
    }
  }
  for (const a of S.asteroids) {
    if (a.oreLeft <= 0) continue;
    const d = dist(sh, a);
    if (d < a.r + 14 && sh.invuln <= 0) {
      sh.hull -= 3; sh.invuln = 1;
      const nx = (sh.x - a.x) / (d || 1), ny = (sh.y - a.y) / (d || 1);
      sh.vx = nx * 110; sh.vy = ny * 110;
      beep(160, 0.2, 'sawtooth', 0.08, 80);
    }
  }
  // drones
  for (const dr of S.drones) {
    const d = dist(sh, dr);
    if (d < 520) {
      const nx = (sh.x - dr.x) / (d || 1), ny = (sh.y - dr.y) / (d || 1);
      dr.vx += nx * 90 * dt; dr.vy += ny * 90 * dt;
      dr.angle = Math.atan2(ny, nx);
    } else {
      dr.vx += Math.cos(dr.angle) * 20 * dt; dr.vy += Math.sin(dr.angle) * 20 * dt;
      dr.angle += 0.3 * dt;
    }
    const sp = Math.hypot(dr.vx, dr.vy);
    if (sp > 95) { dr.vx *= 95 / sp; dr.vy *= 95 / sp; }
    dr.x += dr.vx * dt; dr.y += dr.vy * dt;
    if (dr.cool > 0) dr.cool -= dt;
    if (d < dr.r + 16 && dr.cool <= 0 && sh.invuln <= 0) {
      sh.hull -= 6; dr.cool = 1.5; sh.invuln = 1;
      addLog('🏴‍☠️ Pirate drone rammed the Kestrel (−6 hull).');
      toast('🏴‍☠️ Pirate drone hit! Hull −6', 2400);
      beep(120, 0.35, 'sawtooth', 0.1, 60);
    }
  }
  // gate
  const gateActive = sh.crystals >= CRYSTALS_NEEDED;
  if (dist(sh, GATE) < GATE.r) {
    if (!gateActive) {
      if (rng() < dt * 0.5) toast('The Aether Gate is dark. It needs ' + CRYSTALS_NEEDED + ' Xenocrystals to wake.');
    } else if (S.charted < 7) {
      if (rng() < dt * 0.5) toast('The Gate hums: chart ' + (7 - S.charted) + ' more world(s) before you leave.');
    } else {
      gameOver('win');
      return;
    }
  }
  if (sh.hull <= 0) { gameOver('destroyed', 'The Kestrel broke apart under fire, heat and stone. The Reach keeps its silence.'); return; }
  if (sh.fuel <= 0 && sh.credits < 100) {
    const nearHelp = S.planets.some(p => p.gas && dist(sh, planetPos(p)) < p.r + 190) ||
      STATIONS.some(st => dist(sh, st) < 150);
    if (!nearHelp && Math.hypot(sh.vx, sh.vy) < 5) {
      gameOver('stranded', 'Out of fuel, out of credits, out of luck. The Kestrel drifts forever in the dark.');
      return;
    }
  }

  // --- interaction prompt + E handling ---
  const near = nearestInteractable();
  const prompt = $('prompt');
  if (near && S.screen === 'playing') {
    if (near.kind === 'planet') {
      const p = near.obj;
      prompt.classList.remove('hidden');
      prompt.innerHTML = p.scanned
        ? '🪐 <b>' + p.name + '</b> — hold <b>E</b> to mine' + (p.oreLeft <= 0 && p.crystalsLeft <= 0 ? ' (depleted)' : ' · ore left ' + Math.floor(p.oreLeft))
        : '🪐 <b>' + p.name + '</b> (' + p.type + ') — hold <b>E</b> to scan';
    } else if (near.kind === 'asteroid') {
      prompt.classList.remove('hidden');
      prompt.innerHTML = '☄️ Asteroid — hold <b>E</b> to mine (' + Math.floor(near.obj.oreLeft) + ' ore)';
    } else if (near.kind === 'station') {
      prompt.classList.remove('hidden');
      prompt.innerHTML = '🛰️ <b>' + near.obj.name + '</b> — press <b>E</b> to dock';
    } else if (near.kind === 'anomaly') {
      prompt.classList.remove('hidden');
      prompt.innerHTML = '✦ <b>' + near.obj.name + '</b> — press <b>E</b> to investigate';
    } else if (near.kind === 'gate') {
      prompt.classList.remove('hidden');
      prompt.innerHTML = gateActive ? '🌀 <b>The Aether Gate</b> is awake — fly in!' : '🌀 <b>The Aether Gate</b> — dark. Needs ' + CRYSTALS_NEEDED + ' Xenocrystals.';
    }
  } else prompt.classList.add('hidden');

  if (k['e'] && near && !S.action) {
    if (near.kind === 'planet') {
      if (!near.obj.scanned) beginAction('scan', near);
      else if (near.obj.oreLeft > 0 || near.obj.crystalsLeft > 0) beginAction('mine', near);
    } else if (near.kind === 'asteroid') beginAction('mine', near);
    else if (near.kind === 'station' && (!S._undockAt || S.time - S._undockAt > 2)) dock(near.obj);
    else if (near.kind === 'anomaly') triggerAnomaly(near.obj);
  }
  if (S.action) {
    const stillNear = nearestInteractable();
    if (!stillNear || stillNear.obj !== S.action.target.obj) { endAction(); }
    else if (S.action.kind === 'scan') scanTick(dt);
    else if (S.action.kind === 'mine') {
      if (!k['e']) endAction(); // release to cool
      else mineTick(dt);
    }
  }
  if (k['b'] && !S._bPressed) { S._bPressed = true; rescueBeacon(); }
  if (!k['b']) S._bPressed = false;

  // particles
  for (let i = S.particles.length - 1; i >= 0; i--) {
    const pt = S.particles[i];
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
    if (pt.life <= 0) S.particles.splice(i, 1);
  }

  updateHUD();
  if (Math.floor(S.time * 2) % 20 === 0) saveGame(false); // periodic autosave
}

/* ---------------- Render ---------------------------------------------------- */
function drawShip(x, y, angle, scale, flame) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
  if (flame) {
    ctx.beginPath(); ctx.moveTo(-12, 5); ctx.lineTo(-22 - (Math.sin(S.time * 31) * 0.5 + 0.5) * 8, 0); ctx.lineTo(-12, -5); ctx.closePath();
    ctx.fillStyle = '#ffb347'; ctx.fill();
  }
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, 10); ctx.lineTo(-7, 0); ctx.lineTo(-12, -10); ctx.closePath();
  ctx.fillStyle = '#e8ecf5'; ctx.fill();
  ctx.strokeStyle = '#7fb6ff'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(4, 0, 3.5, 0, TAU); ctx.fillStyle = '#7fd4ff'; ctx.fill();
  ctx.restore();
}
function render(now) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#04060f'; ctx.fillRect(0, 0, W, H);
  const z = S.zoom;
  const ox = W / 2 - S.cam.x * z, oy = H / 2 - S.cam.y * z;
  const toScreen = (x, y) => [x * z + ox, y * z + oy];

  // nebulas (world-locked, faint)
  for (const n of S.nebulas) {
    const [sx, sy] = toScreen(n.x, n.y);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r * z);
    g.addColorStop(0, n.c); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, n.r * z, 0, TAU); ctx.fill();
  }
  // starfield (parallax 0.5)
  for (const s of S.starfield) {
    const sx = (s.x * 0.5 - S.cam.x * 0.5) * z + W / 2 + (W / 2 - W / 2) * 0;
    const sy = (s.y * 0.5 - S.cam.y * 0.5) * z + H / 2;
    const wx = ((sx % (W + 40)) + W + 40) % (W + 40) - 20;
    const wy = ((sy % (H + 40)) + H + 40) % (H + 40) - 20;
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(now / 900 + s.tw));
    ctx.fillStyle = s.c;
    ctx.fillRect(wx, wy, s.s, s.s);
  }
  ctx.globalAlpha = 1;

  // star
  {
    const [sx, sy] = toScreen(0, 0);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, STAR_R * z * 2.4);
    g.addColorStop(0, 'rgba(255,214,130,0.55)'); g.addColorStop(0.4, 'rgba(255,150,60,0.18)'); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, STAR_R * z * 2.4, 0, TAU); ctx.fill();
    const g2 = ctx.createRadialGradient(sx - STAR_R * z * 0.3, sy - STAR_R * z * 0.3, 0, sx, sy, STAR_R * z);
    g2.addColorStop(0, '#fff3c4'); g2.addColorStop(0.6, '#ffb347'); g2.addColorStop(1, '#ff7a1a');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(sx, sy, STAR_R * z, 0, TAU); ctx.fill();
  }
  // orbit rings
  ctx.strokeStyle = 'rgba(127,182,255,0.10)'; ctx.lineWidth = 1;
  for (const p of PLANETS) {
    const [sx, sy] = toScreen(0, 0);
    ctx.beginPath(); ctx.arc(sx, sy, p.orbit * z, 0, TAU); ctx.stroke();
  }
  // gate
  {
    const active = S.ship && S.ship.crystals >= CRYSTALS_NEEDED;
    const [sx, sy] = toScreen(GATE.x, GATE.y);
    ctx.save();
    ctx.strokeStyle = active ? '#7dffb0' : 'rgba(160,140,255,0.45)';
    ctx.lineWidth = active ? 5 : 3;
    ctx.shadowColor = active ? '#7dffb0' : '#8a7dff'; ctx.shadowBlur = active ? 26 : 10;
    ctx.beginPath(); ctx.arc(sx, sy, GATE.r * z, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = active ? 'rgba(125,255,176,0.5)' : 'rgba(160,140,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sx, sy, GATE.r * z * 0.72, now / 1400, now / 1400 + Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy, GATE.r * z * 0.72, now / 900 + 2, now / 900 + 2 + Math.PI); ctx.stroke();
    ctx.fillStyle = active ? '#c9ffe2' : '#b9a8ff';
    ctx.font = 'bold ' + Math.max(11, 13 * z) + 'px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('AETHER GATE', sx, sy + GATE.r * z + 20);
    ctx.restore();
  }
  // planets
  for (const p of S.planets) {
    const pos = planetPos(p);
    const [sx, sy] = toScreen(pos.x, pos.y);
    const r = p.r * z;
    const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
    g.addColorStop(0, p.c1); g.addColorStop(1, p.c2);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
    if (p.gas) { // bands + ring
      ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = r * 0.12;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(sx - r, sy + i * r * 0.32); ctx.lineTo(sx + r, sy + i * r * 0.32); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = 'rgba(220,200,255,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.5, r * 0.36, -0.35, 0, TAU); ctx.stroke();
    }
    if (p.hot) {
      ctx.strokeStyle = 'rgba(255,90,40,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, r + 5 + Math.sin(now / 300) * 3, 0, TAU); ctx.stroke();
    }
    if (p.id === 'aether') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 5; i++) {
        const a = now / 1600 + i * 1.256;
        ctx.fillRect(sx + Math.cos(a) * r * 0.6 - 1, sy + Math.sin(a) * r * 0.6 - 1, 2.5, 2.5);
      }
    }
    ctx.fillStyle = p.scanned ? '#7dffb0' : '#fff';
    ctx.font = 'bold ' + Math.max(11, 12 * z) + 'px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.name + (p.scanned ? ' ✓' : ''), sx, sy - r - 8);
    if (p.scanned && (p.oreLeft > 0 || p.crystalsLeft > 0)) {
      ctx.fillStyle = '#e8b84b'; ctx.font = Math.max(10, 11 * z) + 'px sans-serif';
      ctx.fillText('ore ' + Math.floor(p.oreLeft) + (p.crystalsLeft ? ' · 💠' + p.crystalsLeft : ''), sx, sy + r + 16);
    }
  }
  // stations
  for (const st of STATIONS) {
    const [sx, sy] = toScreen(st.x, st.y);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(now / 4000);
    ctx.strokeStyle = '#7fb6ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 34 * z, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 16 * z, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -34 * z); ctx.lineTo(0, -16 * z); ctx.moveTo(0, 16 * z); ctx.lineTo(0, 34 * z);
    ctx.moveTo(-34 * z, 0); ctx.lineTo(-16 * z, 0); ctx.moveTo(16 * z, 0); ctx.lineTo(34 * z, 0); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#bcd8ff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(st.name, sx, sy - 44 * z);
  }
  // anomalies
  for (const an of ANOMALIES) {
    if (S.eventsDone[an.id]) continue;
    const [sx, sy] = toScreen(an.x, an.y);
    ctx.save(); ctx.translate(sx, sy);
    ctx.strokeStyle = '#e8b84b'; ctx.lineWidth = 2;
    ctx.shadowColor = '#e8b84b'; ctx.shadowBlur = 12;
    const pulse = 10 + Math.sin(now / 350) * 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + now / 2000;
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a) * (6 + pulse), Math.sin(a) * (6 + pulse));
    }
    ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#ffe9b0'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('✦ ' + an.name, sx, sy + 34);
  }
  // asteroids
  ctx.fillStyle = '#8d97a8';
  for (const a of S.asteroids) {
    if (a.oreLeft <= 0) continue;
    const [sx, sy] = toScreen(a.x, a.y);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(a.rot);
    ctx.beginPath();
    for (let i = 0; i < a.verts.length; i++) {
      const ang = i / a.verts.length * TAU;
      const rr = a.r * a.verts[i] * z;
      i === 0 ? ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr) : ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }
  // drones
  for (const dr of S.drones) {
    const [sx, sy] = toScreen(dr.x, dr.y);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(dr.angle);
    ctx.fillStyle = '#ff5d5d';
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-10, 9); ctx.lineTo(-5, 0); ctx.lineTo(-10, -9); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // particles
  for (const pt of S.particles) {
    const [sx, sy] = toScreen(pt.x, pt.y);
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(sx, sy, pt.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // autopilot line
  if (S.autopilot) {
    const [sx, sy] = toScreen(S.ship.x, S.ship.y);
    const [tx, ty] = toScreen(S.autopilot.x, S.autopilot.y);
    ctx.strokeStyle = 'rgba(127,255,176,0.6)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = '#7dffb0'; ctx.beginPath(); ctx.arc(tx, ty, 10, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx - 14, ty); ctx.lineTo(tx + 14, ty); ctx.moveTo(tx, ty - 14); ctx.lineTo(tx, ty + 14); ctx.stroke();
  }
  // ship
  if (S.ship) {
    const [sx, sy] = toScreen(S.ship.x, S.ship.y);
    const blink = S.ship.invuln > 0 && Math.floor(now / 120) % 2 === 0;
    if (!blink) drawShip(sx, sy, S.ship.angle, z, S.ship.thrusting);
  }

  renderMinimap();
}
function renderMinimap() {
  const s = 180 / (WORLD_R * 2 + 400);
  mctx.clearRect(0, 0, 180, 180);
  mctx.fillStyle = '#060a18'; mctx.fillRect(0, 0, 180, 180);
  const px = x => 90 + x * s, py = y => 90 + y * s;
  mctx.fillStyle = '#ffb347'; mctx.beginPath(); mctx.arc(px(0), py(0), 4, 0, TAU); mctx.fill();
  for (const p of S.planets) {
    const pos = planetPos(p);
    mctx.fillStyle = p.scanned ? '#7dffb0' : p.c1;
    mctx.beginPath(); mctx.arc(px(pos.x), py(pos.y), p.scanned ? 3.5 : 2.5, 0, TAU); mctx.fill();
  }
  mctx.fillStyle = '#7fb6ff';
  for (const st of STATIONS) { mctx.fillRect(px(st.x) - 2, py(st.y) - 2, 4, 4); }
  mctx.strokeStyle = S.ship && S.ship.crystals >= CRYSTALS_NEEDED ? '#7dffb0' : 'rgba(160,140,255,0.7)';
  mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(px(GATE.x), py(GATE.y), 5, 0, TAU); mctx.stroke();
  if (S.ship) {
    mctx.save(); mctx.translate(px(S.ship.x), py(S.ship.y)); mctx.rotate(S.ship.angle);
    mctx.fillStyle = '#fff';
    mctx.beginPath(); mctx.moveTo(6, 0); mctx.lineTo(-4, 4); mctx.lineTo(-4, -4); mctx.closePath(); mctx.fill();
    mctx.restore();
  }
  if (S.autopilot) {
    mctx.strokeStyle = 'rgba(125,255,176,0.8)'; mctx.beginPath();
    mctx.moveTo(px(S.ship.x), py(S.ship.y)); mctx.lineTo(px(S.autopilot.x), py(S.autopilot.y)); mctx.stroke();
  }
}

/* ---------------- Main loop --------------------------------------------------- */
let lastT = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  if (S.screen === 'playing' && S.ship) update(dt);
  if (S.ship || S.screen === 'title') render(t);
  requestAnimationFrame(loop);
}

/* ---------------- Input ------------------------------------------------------- */
addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  S.keys[key] = true;
  if (key === 'p' && (S.screen === 'playing' || S.screen === 'pause')) {
    if (S.screen === 'playing') { thrustSound(false); showScreen('screen-pause'); }
    else showScreen(null);
  }
  if (key === 'm') { S.muted = !S.muted; thrustSound(false); toast(S.muted ? '🔇 Sound off' : '🔊 Sound on'); }
  if (key === 'h' && S.screen === 'playing') { S.prevScreen = 'playing'; showScreen('screen-help'); }
  if (key === 'escape' && S.screen === 'help') showScreen(null);
});
addEventListener('keyup', e => { S.keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('click', e => {
  if (S.screen !== 'playing' || !S.ship) return;
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  const wx = (sx - W / 2) / S.zoom + S.cam.x;
  const wy = (sy - H / 2) / S.zoom + S.cam.y;
  S.autopilot = { x: wx, y: wy };
  beep(700, 0.08, 'sine', 0.05);
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  S.zoom = Math.max(0.45, Math.min(1.8, S.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
}, { passive: false });

/* ---------------- Buttons ----------------------------------------------------- */
$('btn-start').addEventListener('click', () => { audio(); startGame(true); });
$('btn-continue').addEventListener('click', () => { audio(); showScreen(null); });
$('btn-resume').addEventListener('click', () => showScreen(null));
$('btn-restart-pause').addEventListener('click', () => startGame(true));
$('btn-help-pause').addEventListener('click', () => { S.prevScreen = 'pause'; showScreen('screen-help'); });
$('btn-help-close').addEventListener('click', () => {
  if (S.prevScreen === 'pause') showScreen('screen-pause'); else showScreen(null);
});
$('btn-undock').addEventListener('click', () => {
  S.dockedAt = null;
  const st = STATIONS[0];
  // nudge the ship clear of the dock ring so it does not instantly re-dock
  const sh = S.ship, dx = sh.x - (S._lastDock ? S._lastDock.x : st.x), dy = sh.y - (S._lastDock ? S._lastDock.y : st.y);
  const d = Math.hypot(dx, dy) || 1;
  sh.x += dx / d * 160; sh.y += dy / d * 160;
  S._undockAt = S.time;
  showScreen(null);
});
$('btn-sell').addEventListener('click', () => {
  const sh = S.ship, n = Math.floor(sh.ore);
  if (n < 1) return;
  sh.credits += n * 12; sh.ore = 0;
  addLog('Sold ' + n + ' ore at ' + S.dockedAt.name + ' (+' + n * 12 + ' cr).');
  toast('◈ Sold ' + n + ' ore for ' + n * 12 + ' cr');
  beep(880, 0.15, 'sine', 0.08, 1320); refreshStation(); saveGame(false);
});
$('btn-fuel').addEventListener('click', () => {
  const sh = S.ship, need = Math.ceil(FUEL_MAX - sh.fuel);
  const buy = Math.min(need, sh.credits);
  if (buy < 1) return;
  sh.fuel += buy; sh.credits -= buy;
  addLog('Refuelled +' + buy + ' at ' + S.dockedAt.name + ' (−' + buy + ' cr).');
  refreshStation(); saveGame(false);
});
$('btn-repair').addEventListener('click', () => {
  const sh = S.ship, need = Math.ceil(HULL_MAX - sh.hull);
  const cost = Math.min(Math.ceil(need * 2), sh.credits);
  const pts = Math.floor(cost / 2);
  if (pts < 1) return;
  sh.hull += pts; sh.credits -= pts * 2;
  addLog('Hull repaired +' + pts + ' at ' + S.dockedAt.name + ' (−' + pts * 2 + ' cr).');
  refreshStation(); saveGame(false);
});
$('btn-again-win').addEventListener('click', () => startGame(true));
$('btn-again-lose').addEventListener('click', () => startGame(true));

/* ---------------- Debug / test hook (drives scripted playtests) -------------- */
window.__aether = {
  state: S,
  start: () => startGame(true),
  warpTo(x, y) { S.ship.x = x; S.ship.y = y; S.ship.vx = 0; S.ship.vy = 0; S.cam.x = x; S.cam.y = y; },
  setKeys(k) { S.keys = { ...S.keys, ...k }; },
  pressE(on) { S.keys['e'] = !!on; },
  give(o) { Object.assign(S.ship, o); },
  planet(id) { const p = S.planets.find(q => q.id === id); const pos = planetPos(p); return { ...p, x: pos.x, y: pos.y }; },
  gate: GATE,
  stations: STATIONS,
  status() {
    return {
      screen: S.screen, time: S.time, charted: S.charted,
      ship: { x: Math.round(S.ship.x), y: Math.round(S.ship.y), fuel: Math.round(S.ship.fuel), hull: Math.round(S.ship.hull), credits: S.ship.credits, ore: Math.round(S.ship.ore), crystals: S.ship.crystals },
      log: S.log.slice(0, 3).map(e => e.text),
    };
  },
};

/* ---------------- Boot -------------------------------------------------------- */
resize();
buildWorld();
S.ship = newShip();
S.cam.x = S.ship.x; S.cam.y = S.ship.y;
if (loadSave()) $('btn-continue').classList.remove('hidden');
addLog('Expedition launched. The Reach is open — chart it, mine it, come home.');
addLog('Port Meridian lies nearby. Fuel is finite; spend it like it matters.');
updateHUD();
requestAnimationFrame(loop);
