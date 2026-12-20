// Emberwing: Aurora Seed Run — a complete original flight game.
// You pilot Emberwing, a little brass ornithopter with flapping canvas wings,
// sowing glowing dawn-seeds over a polar fjord, an ember canyon and an aurora
// night. Thread the seed-rings, gather drifting sun-motes, mind throttle,
// fuel, hull, wind and stall, then settle her gently onto the meadow strip.
// Chase and cockpit cameras, lit brass gauges, compass / speed / altitude
// tapes, a route chart, glide lights and synthesized WebAudio sound.
// Every mountain, pine, cabin, cloud, gauge and feather is drawn by this
// file's own canvas code; no network requests and no external assets.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// Deterministic pseudo-random from an integer seed, so the world (pines,
// cabins, stars, clouds) is identical on every run and in every screenshot.
function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- missions
const MISSIONS = [
  {
    name: 'I · Fjord Dawn', sub: 'Sow the first seeds over the sleeping fjord',
    rings: 5, wind: 0.6, fuel: 100, gap: 620, ringR: 46,
    sky: ['#7fc7d9', '#cfe9dd', '#f7dfae'], sun: '#fff3c4', sunX: 0.72, sunY: 0.24,
    far: '#5d8fa3', mid: '#3e6b63', ground: ['#477552', '#406b4b', '#386040'],
    water: '#7fd4d6', tree: '#234d3a', rock: '#6b7f7a', night: 0, aurora: 0, stars: 0,
    wall: 0, heading: 42,
  },
  {
    name: 'II · Ember Canyon', sub: 'Ride the crosswind between the red walls',
    rings: 6, wind: 2.6, fuel: 92, gap: 580, ringR: 42,
    sky: ['#f2a65a', '#f7c873', '#fde8b0'], sun: '#fff7d6', sunX: 0.26, sunY: 0.2,
    far: '#b4653f', mid: '#9c4f30', ground: ['#c07a44', '#b26f3c', '#a46434'],
    water: '#e8b06a', tree: '#5d6b35', rock: '#a85a36', night: 0, aurora: 0, stars: 0,
    wall: 150, heading: 118,
  },
  {
    name: 'III · Aurora Night', sub: 'Five rings by lantern-light, tight fuel',
    rings: 5, wind: 1.4, fuel: 78, gap: 640, ringR: 44,
    sky: ['#06121f', '#0d2438', '#173a4a'], sun: '#eaf6ff', sunX: 0.8, sunY: 0.16,
    far: '#1d3d52', mid: '#16303f', ground: ['#244644', '#203f3e', '#1b3636'],
    water: '#2b6f7e', tree: '#0f2e2a', rock: '#33505c', night: 1, aurora: 1, stars: 1,
    wall: 0, heading: 305,
  },
];

// ------------------------------------------------------------------- state
let mode = 'title';            // title | flying | paused | result | crashed
let missionIdx = 0;
let plane, rings, motes, score, ringIdx, timer, message, messageT, shake;
let cockpit = false, muted = false, totalScore = 0, grade = '', resultLines = [];
let shotMode = new URLSearchParams(location.search).get('shot');
let clock = 0;

function buildCourse(m) {
  const r = rng(1000 + missionIdx * 777);
  rings = [];
  let x = 0, y = 120;
  for (let i = 0; i < m.rings; i++) {
    x = clamp(x + (r() - 0.5) * 190, -130, 130);
    y = clamp(y + (r() - 0.5) * 90, 62, 185);
    rings.push({ x, y, z: 700 + i * m.gap, r: m.ringR, hit: false, missed: false });
  }
  motes = [];
  for (let i = 0; i < 26; i++) {
    motes.push({ x: (r() - 0.5) * 300, y: 45 + r() * 170, z: 420 + r() * (m.rings * m.gap + 500), got: false, ph: r() * TAU });
  }
  return 700 + m.rings * m.gap + 650; // runway start z
}
let runwayZ = 0;

function startMission(i, keepScore) {
  missionIdx = i;
  const m = MISSIONS[i];
  runwayZ = buildCourse(m);
  plane = { x: 0, y: 118, z: 0, speed: 92, throttle: 0.62, bank: 0, pitch: 0, vy: 0, fuel: m.fuel, hull: 100, gear: false, flap: 0 };
  ringIdx = 0; timer = 0; shake = 0;
  if (!keepScore) { score = 0; totalScore = 0; }
  message = m.name + ' — thread the glowing seed-rings'; messageT = 4;
  mode = 'flying';
}

// ------------------------------------------------------------------- input
const keys = {};
let mouseSteer = null;
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true;
  audioStart();
  const k = e.key.toLowerCase();
  if (mode === 'title' && (k === 'enter' || k === ' ')) startMission(0, false);
  else if (mode === 'title' && ['1', '2', '3'].includes(k)) startMission(Number(k) - 1, false);
  else if (k === 'p' || k === 'escape') { if (mode === 'flying') mode = 'paused'; else if (mode === 'paused') mode = 'flying'; }
  else if (k === 'c' && (mode === 'flying' || mode === 'paused')) cockpit = !cockpit;
  else if (k === 'g' && mode === 'flying') { plane.gear = !plane.gear; say(plane.gear ? 'Landing skids down' : 'Landing skids up'); }
  else if (k === 'm') muted = !muted;
  else if (k === 'r' && mode !== 'title') startMission(missionIdx, true);
  else if ((mode === 'result' || mode === 'crashed') && (k === 'enter' || k === ' ')) advance();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('pointerdown', (e) => { audioStart(); mouseSteer = pointerPos(e); if (mode === 'title') startMission(0, false); else if (mode === 'result' || mode === 'crashed') advance(); });
canvas.addEventListener('pointermove', (e) => { if (mouseSteer) mouseSteer = pointerPos(e); });
addEventListener('pointerup', () => { mouseSteer = null; });
function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
function say(t) { message = t; messageT = 2.6; }
function advance() {
  if (mode === 'crashed') { startMission(missionIdx, true); return; }
  if (missionIdx < 2) startMission(missionIdx + 1, true);
  else mode = 'title';
}

// ------------------------------------------------------------------- audio
let AC = null, engOsc = null, engGain = null, windGain = null;
function audioStart() {
  if (AC || shotMode) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engOsc = AC.createOscillator(); engOsc.type = 'sawtooth';
    const filt = AC.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    engGain = AC.createGain(); engGain.gain.value = 0;
    engOsc.connect(filt).connect(engGain).connect(AC.destination); engOsc.start();
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = AC.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const nf = AC.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 700;
    windGain = AC.createGain(); windGain.gain.value = 0;
    noise.connect(nf).connect(windGain).connect(AC.destination); noise.start();
  } catch (err) { AC = null; }
}
function chime(freq, dur, vol) {
  if (!AC || muted) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
}
function thud() { chime(64, 0.35, 0.25); }

// ----------------------------------------------------------------- physics
function step(dt) {
  if (mode !== 'flying') return;
  const m = MISSIONS[missionIdx], p = plane;
  timer += dt; clock += dt;
  let bankIn = 0, pitchIn = 0;
  if (keys['arrowleft'] || keys['a']) bankIn -= 1;
  if (keys['arrowright'] || keys['d']) bankIn += 1;
  if (keys['arrowup']) pitchIn += 1;
  if (keys['arrowdown']) pitchIn -= 1;
  if (mouseSteer) {
    bankIn = clamp((mouseSteer.x - W / 2) / 260, -1, 1);
    pitchIn = clamp((H * 0.52 - mouseSteer.y) / 220, -1, 1);
  }
  if (keys['w']) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys['s']) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  const brake = keys[' '] ? 1 : 0;

  p.bank = lerp(p.bank, bankIn * 0.85, 1 - Math.exp(-dt * 3.2));
  p.pitch = lerp(p.pitch, pitchIn * 0.55, 1 - Math.exp(-dt * 2.6));

  // Energy model: throttle and diving buy speed, climbing and braking spend it.
  const target = 38 + p.throttle * 105 - p.pitch * 34 - brake * 26 - (p.gear ? 7 : 0);
  p.speed = lerp(p.speed, target, 1 - Math.exp(-dt * 0.55));
  const stall = p.speed < 56;
  p.vy = p.pitch * p.speed * 0.34 - (stall ? (56 - p.speed) * 0.55 : 0) + (p.throttle - 0.45) * 3;
  const gust = Math.sin(clock * 0.7 + missionIdx * 2) * m.wind + Math.sin(clock * 2.3) * m.wind * 0.35;
  p.x += (p.bank * p.speed * 0.42 + gust * 3.2) * dt;
  p.y += p.vy * dt;
  p.z += p.speed * 0.62 * dt;
  p.fuel = Math.max(0, p.fuel - dt * (0.55 + p.throttle * 1.15));
  if (p.fuel <= 0) { p.throttle = Math.max(0, p.throttle - dt * 0.4); if (messageT <= 0) say('Fuel dry — glide her home!'); }
  p.flap += dt * (4 + p.throttle * 9);
  shake = Math.max(0, shake - dt * 2.2);
  if (stall && messageT <= 0) say('STALL — nose down, add throttle!');
  if (m.wall && Math.abs(p.x) > m.wall) {
    p.x = clamp(p.x, -m.wall, m.wall); p.hull -= dt * 9; shake = Math.max(shake, 0.5);
    if (messageT <= 0) say('Canyon wall! Steer back to the middle');
  }
  p.x = clamp(p.x, -260, 260);
  p.y = Math.min(p.y, 300);

  // Seed-rings
  const ring = rings[ringIdx];
  if (ring && p.z >= ring.z) {
    const d = Math.hypot(p.x - ring.x, p.y - ring.y);
    if (d <= ring.r) {
      ring.hit = true; const pts = Math.round(300 + (1 - d / ring.r) * 300);
      score += pts; say('Seed-ring sown! +' + pts); chime(880, 0.5, 0.16); chime(1318, 0.7, 0.1);
      burst(ring.x, ring.y, ring.z);
    } else { ring.missed = true; say('Ring missed — the next one still counts'); chime(220, 0.4, 0.1); }
    ringIdx++;
    if (ringIdx >= rings.length) say('All rings done — line up on the meadow strip, skids down (G)');
  }
  for (const mo of motes) {
    if (!mo.got && Math.abs(p.z - mo.z) < 14 && Math.hypot(p.x - mo.x, p.y - mo.y) < 26) {
      mo.got = true; score += 60; chime(1568, 0.35, 0.08); burst(mo.x, mo.y, mo.z);
    }
  }

  // Ground / landing
  const onStrip = p.z > runwayZ - 190 && p.z < runwayZ + 520 && Math.abs(p.x) < 40;
  if (p.y <= 4) {
    if (onStrip && ringIdx >= rings.length) return land();
    if (p.vy > -25 && p.speed < 128) { // a bounce, not a crash
      p.y = 4; p.vy = Math.abs(p.vy) * 0.3; p.hull -= 14; shake = 1; thud();
      say('Hard bounce! Hull ' + Math.max(0, Math.round(p.hull)) + '%');
      if (p.hull <= 0) return crash('Emberwing broke up on the rough ground.');
    } else return crash('She came down too hard and too fast.');
  }
  if (p.z > runwayZ + 900) return crash('You overshot the meadow and ran out of sky.');
  if (AC && !muted) {
    engOsc.frequency.value = 52 + p.throttle * 74 + Math.sin(p.flap) * 5;
    engGain.gain.value = 0.028 + p.throttle * 0.035;
    windGain.gain.value = clamp((p.speed - 50) / 140, 0, 0.5) * 0.06;
  } else if (AC) { engGain.gain.value = 0; windGain.gain.value = 0; }
  if (messageT > 0) messageT -= dt;
}

let particles = [];
function burst(x, y, z) {
  for (let i = 0; i < 26; i++) {
    const a = hash(i * 7 + z) * TAU, sp = 8 + hash(i * 13 + z) * 30;
    particles.push({ x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
  }
}
function land() {
  const p = plane;
  const sink = Math.abs(Math.min(0, p.vy)), centre = Math.abs(p.x);
  let pts = 500, notes = [];
  if (sink < 7) { pts += 350; notes.push('feather-soft touchdown'); }
  else if (sink < 14) { pts += 180; notes.push('gentle touchdown'); }
  else notes.push('firm arrival');
  if (centre < 10) { pts += 200; notes.push('dead centre of the strip'); }
  if (p.gear) { pts += 150; notes.push('skids down, as it should be'); }
  else { p.hull -= 18; notes.push('belly landing — skids next time (G)'); }
  if (p.speed > 96) { pts -= 150; notes.push('came in hot'); }
  const ringPts = rings.filter(r => r.hit).length;
  pts += Math.round(p.fuel * 4) + Math.round(p.hull * 2);
  score += pts; totalScore += score;
  grade = pts > 1450 && ringPts === rings.length ? 'S' : pts > 1150 ? 'A' : pts > 850 ? 'B' : 'C';
  resultLines = [
    'Rings sown  ' + ringPts + ' / ' + rings.length,
    'Landing  ' + notes.join(', '),
    'Fuel left  ' + Math.round(p.fuel) + '%    Hull  ' + Math.max(0, Math.round(p.hull)) + '%',
    'Time  ' + fmtTime(timer) + '    Mission score  ' + score,
  ];
  mode = 'result'; chime(659, 0.6, 0.14); chime(988, 0.9, 0.12);
}
function crash(why) {
  grade = '—'; resultLines = [why, 'Rings sown  ' + rings.filter(r => r.hit).length + ' / ' + rings.length, 'Press ENTER to fly the mission again'];
  mode = 'crashed'; shake = 1.4; thud();
}
const fmtTime = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

// ----------------------------------------------------------------- drawing
// Pseudo-3D projection: the plane flies down +z, x is lateral, y altitude.
const FOCAL = 760;
function horizonY() { return H * 0.44 + (plane ? plane.pitch * 90 : 0); }
function project(x, y, z) {
  const dz = z - plane.z;
  if (dz < 6) return null;
  const s = FOCAL / dz;
  return { x: W / 2 + (x - plane.x) * s, y: horizonY() + (plane.y - y) * s * 0.92, s, dz };
}
function poly(pts, fill) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function drawSky(m) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, m.sky[0]); g.addColorStop(0.55, m.sky[1]); g.addColorStop(1, m.sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (m.stars) {
    for (let i = 0; i < 190; i++) {
      const sx = hash(i * 3.1) * W, sy = hash(i * 7.7) * H * 0.5;
      ctx.globalAlpha = 0.35 + hash(i * 5.3) * 0.65;
      ctx.fillStyle = '#dff2ff'; ctx.fillRect(sx, sy, hash(i) > 0.9 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  if (m.aurora) drawAurora();
  // sun / moon with a soft halo
  const sx = m.sunX * W - plane.x * 0.35, sy = m.sunY * H + plane.pitch * 40;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
  halo.addColorStop(0, m.sun); halo.addColorStop(0.18, m.night ? 'rgba(210,235,255,.35)' : 'rgba(255,240,190,.55)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo; ctx.fillRect(sx - 200, sy - 200, 400, 400);
  ctx.beginPath(); ctx.arc(sx, sy, m.night ? 26 : 34, 0, TAU); ctx.fillStyle = m.sun; ctx.fill();
  if (m.night) { ctx.beginPath(); ctx.arc(sx + 12, sy - 7, 22, 0, TAU); ctx.fillStyle = m.sky[0]; ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1; }
}
function drawAurora() {
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = -40; x <= W + 40; x += 24) {
      const y = 34 + band * 40 + Math.sin(x * 0.004 + clock * 0.24 + band * 1.7) * 34 + Math.sin(x * 0.011 - clock * 0.13) * 13;
      x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = W + 40; x >= -40; x -= 24) {
      const y = 34 + band * 40 + Math.sin(x * 0.004 + clock * 0.24 + band * 1.7) * 34 + 84 + band * 26;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 30, 0, 300);
    g.addColorStop(0, band === 1 ? 'rgba(130,255,210,.48)' : 'rgba(90,240,200,.34)');
    g.addColorStop(1, 'rgba(60,160,255,0)');
    ctx.fillStyle = g; ctx.fill();
  }
}
function ridge(baseY, amp, colour, seed, par) {
  ctx.beginPath(); ctx.moveTo(-20, H);
  for (let x = -20; x <= W + 20; x += 26) {
    const n = hash(seed + Math.floor((x + plane.x * par) / 26)) ;
    const n2 = hash(seed + Math.floor((x + plane.x * par) / 104) * 3);
    ctx.lineTo(x, baseY - (n * 0.45 + n2 * 0.75) * amp);
  }
  ctx.lineTo(W + 20, H); ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
}
function drawMountains(m) {
  const hy = horizonY();
  ridge(hy + 26, 190, m.far, 41, 0.55);
  // snow caps on the far ridge
  ctx.fillStyle = m.night ? 'rgba(220,240,255,.75)' : 'rgba(255,255,255,.85)';
  for (let i = 0; i < 9; i++) {
    const x = ((i * 173 + 60 - plane.x * 0.55) % (W + 240) + W + 240) % (W + 240) - 120;
    const y = hy - 96 - hash(i * 9) * 70;
    poly([[x - 34, y + 30], [x, y], [x + 34, y + 30], [x + 12, y + 20], [x, y + 30], [x - 14, y + 19]], ctx.fillStyle);
  }
  ridge(hy + 52, 118, m.mid, 97, 1.1);
}

function drawGround(m) {
  const hy = horizonY();
  // alternating ground bands rushing toward the viewer
  const bandLen = 130, start = Math.floor(plane.z / bandLen) * bandLen;
  for (let i = 26; i >= 0; i--) {
    const z0 = start + i * bandLen, z1 = z0 + bandLen;
    const a = project(-900, 0, z0), b = project(900, 0, z0), c = project(900, 0, z1), d = project(-900, 0, z1);
    if (!a || !b || !c || !d) continue;
    poly([[a.x, Math.max(a.y, hy)], [b.x, Math.max(b.y, hy)], [c.x, c.y], [d.x, d.y]], m.ground[Math.abs(Math.floor(z0 / bandLen)) % 3]);
  }
  // winding river / dry wash down the middle-left
  ctx.beginPath();
  let started = false;
  for (let dz = 40; dz < 3200; dz += 90) {
    const z = plane.z + dz, rx = Math.sin(z * 0.0016) * 150 - 90;
    const p = project(rx, 0, z); if (!p) continue;
    const wdt = Math.max(1.5, 26 * p.s);
    if (!started) { ctx.moveTo(p.x - wdt, p.y); started = true; } else ctx.lineTo(p.x - wdt, p.y);
  }
  for (let dz = 3100; dz >= 40; dz -= 90) {
    const z = plane.z + dz, rx = Math.sin(z * 0.0016) * 150 - 90;
    const p = project(rx, 0, z); if (!p) continue;
    ctx.lineTo(p.x + Math.max(1.5, 26 * p.s), p.y);
  }
  ctx.closePath(); ctx.fillStyle = m.water; ctx.globalAlpha = 0.82; ctx.fill(); ctx.globalAlpha = 1;
  if (m.wall) drawCanyonWalls(m);
  drawRunway(m);
  drawScatter(m);
}
function drawCanyonWalls(m) {
  for (const side of [-1, 1]) {
    for (let i = 14; i >= 0; i--) {
      const z0 = Math.floor(plane.z / 170) * 170 + i * 170, z1 = z0 + 170;
      const h0 = 150 + hash(z0 * side) * 90, h1 = 150 + hash(z1 * side) * 90;
      const a = project(side * 185, 0, z0), b = project(side * 185, h0, z0);
      const c = project(side * 185, h1, z1), d = project(side * 185, 0, z1);
      if (!a || !b || !c || !d) continue;
      poly([[a.x, a.y], [b.x, b.y], [c.x, c.y], [d.x, d.y]], i % 2 ? m.rock : m.mid);
      for (let t = 0.22; t < 1; t += 0.24) {
        ctx.beginPath();
        ctx.moveTo(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
        ctx.lineTo(lerp(d.x, c.x, t), lerp(d.y, c.y, t));
        ctx.strokeStyle = 'rgba(70,32,16,.38)'; ctx.lineWidth = clamp(2.4 * a.s, 1, 5); ctx.stroke();
      }
      const e = project(side * 420, h1 + 30, z1), f = project(side * 420, h0 + 30, z0);
      if (e && f) poly([[b.x, b.y], [f.x, f.y], [e.x, e.y], [c.x, c.y]], m.far);
    }
  }
}
function drawRunway(m) {
  const z0 = runwayZ - 40, z1 = runwayZ + 520;
  const a = project(-34, 0, z0), b = project(34, 0, z0), c = project(34, 0, z1), d = project(-34, 0, z1);
  if (!a || !b || !c || !d) return;
  poly([[a.x, a.y], [b.x, b.y], [c.x, c.y], [d.x, d.y]], m.night ? '#3d4a42' : '#8a7a5c');
  // centre dashes + threshold bars
  ctx.fillStyle = '#fff8e6';
  for (let z = z0 + 30; z < z1 - 20; z += 62) {
    const p = project(0, 0, z), q = project(0, 0, z + 30);
    if (p && q) poly([[p.x - 1.6 * p.s, p.y], [p.x + 1.6 * p.s, p.y], [q.x + 1.6 * q.s, q.y], [q.x - 1.6 * q.s, q.y]], '#fff8e6');
  }
  for (let i = -2; i <= 2; i++) {
    const p = project(i * 12, 0, z0 + 16), q = project(i * 12, 0, z0 + 52);
    if (p && q) poly([[p.x - 3 * p.s, p.y], [p.x + 3 * p.s, p.y], [q.x + 3 * q.s, q.y], [q.x - 3 * q.s, q.y]], '#fff8e6');
  }
  // lanterns / glide lights either side, green when on the glide path
  const glide = plane.y - (runwayZ - plane.z) * 0.16;
  for (let i = 0; i < 7; i++) {
    for (const side of [-1, 1]) {
      const p = project(side * 42, 3, z0 + i * 82); if (!p) continue;
      const r = clamp(3.4 * p.s, 1.6, 9);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      const col = Math.abs(glide) < 26 ? '140,255,170' : glide > 0 ? '255,210,110' : '255,120,110';
      glow.addColorStop(0, 'rgba(' + col + ',.95)'); glow.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, TAU); ctx.fill();
    }
  }
}
// Pines, cabins, rocks and lanterns scattered deterministically along z.
function drawScatter(m) {
  const items = [];
  const cell = 150, start = Math.floor(plane.z / cell);
  for (let i = 0; i < 24; i++) {
    const ci = start + i, r = rng(ci * 31 + missionIdx * 101);
    for (let j = 0; j < 4; j++) {
      const x = (r() - 0.5) * 760, z = ci * cell + r() * cell;
      if (Math.abs(x) < 58 && z > runwayZ - 220) continue;
      if (m.wall && Math.abs(x) < 190) continue;
      items.push({ x, z, kind: r(), s: 0.7 + r() * 0.9 });
    }
  }
  items.sort((a, b) => b.z - a.z);
  for (const it of items) {
    const p = project(it.x, 0, it.z); if (!p || p.x < -160 || p.x > W + 160) continue;
    const u = p.s * it.s;
    if (it.kind < 0.62) {           // pine
      ctx.fillStyle = '#4a3626'; ctx.fillRect(p.x - 1.6 * u, p.y - 9 * u, 3.2 * u, 9 * u);
      for (let t = 0; t < 3; t++) {
        const wdt = (15 - t * 3.6) * u, yb = p.y - (6 + t * 10) * u;
        poly([[p.x - wdt, yb], [p.x, yb - 17 * u], [p.x + wdt, yb]], m.tree);
      }
      if (m.night) { ctx.fillStyle = 'rgba(220,240,255,.8)'; poly([[p.x - 4 * u, p.y - 38 * u], [p.x, p.y - 45 * u], [p.x + 4 * u, p.y - 38 * u]], ctx.fillStyle); }
    } else if (it.kind < 0.8) {     // cabin with a lit window
      const wdt = 17 * u, hgt = 11 * u;
      ctx.fillStyle = m.night ? '#3a2c22' : '#7a5638'; ctx.fillRect(p.x - wdt, p.y - hgt, wdt * 2, hgt);
      poly([[p.x - wdt * 1.25, p.y - hgt], [p.x, p.y - hgt * 1.9], [p.x + wdt * 1.25, p.y - hgt]], m.night ? '#241a14' : '#54382a');
      ctx.fillStyle = '#ffd98a'; ctx.fillRect(p.x - 3 * u, p.y - 8 * u, 5.5 * u, 5.5 * u);
      if (m.night) { const g = ctx.createRadialGradient(p.x, p.y - 6 * u, 0, p.x, p.y - 6 * u, 26 * u); g.addColorStop(0, 'rgba(255,205,120,.5)'); g.addColorStop(1, 'rgba(255,205,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y - 6 * u, 26 * u, 0, TAU); ctx.fill(); }
    } else if (it.kind < 0.93) {    // rock
      poly([[p.x - 12 * u, p.y], [p.x - 4 * u, p.y - 11 * u], [p.x + 7 * u, p.y - 8 * u], [p.x + 13 * u, p.y]], m.rock);
    } else {                        // seed lantern post
      ctx.fillStyle = '#3c2e20'; ctx.fillRect(p.x - 1.2 * u, p.y - 17 * u, 2.4 * u, 17 * u);
      const g = ctx.createRadialGradient(p.x, p.y - 19 * u, 0, p.x, p.y - 19 * u, 15 * u);
      g.addColorStop(0, 'rgba(255,214,130,.95)'); g.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y - 19 * u, 15 * u, 0, TAU); ctx.fill();
    }
  }
}
function drawClouds(m) {
  for (let i = 0; i < 14; i++) {
    const z = ((i * 431 + 900 - plane.z * 0.92) % 4200 + 4200) % 4200 + 160;
    const x = (hash(i * 17) - 0.5) * 900, y = 215 + hash(i * 23) * 90;
    const p = project(x, y, plane.z + z); if (!p) continue;
    const u = p.s * (1.05 + hash(i * 5) * 0.7);
    ctx.fillStyle = m.night ? 'rgba(34,58,80,.62)' : 'rgba(255,255,255,.78)';
    for (let j = 0; j < 5; j++) {
      ctx.beginPath();
      ctx.ellipse(p.x + (j - 2) * 26 * u, p.y + Math.sin(j * 2.1 + i) * 5 * u, (30 - Math.abs(j - 2) * 5) * u, 13 * u, 0, 0, TAU);
      ctx.fill();
    }
  }
}
function drawRings(m) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i], p = project(r.x, r.y, r.z); if (!p) continue;
    const rad = r.r * p.s;
    if (rad < 2) continue;
    const active = i === ringIdx, done = r.hit, missed = r.missed;
    ctx.save();
    ctx.lineWidth = clamp(rad * 0.09, 2, 13);
    const col = done ? '#8fe3a0' : missed ? 'rgba(160,160,160,.5)' : active ? '#ffd166' : 'rgba(255,209,102,.55)';
    if (active) { ctx.shadowColor = '#ffb703'; ctx.shadowBlur = 26; }
    ctx.strokeStyle = col;
    ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;
    // seed beads around the ring, slowly turning
    for (let j = 0; j < 12; j++) {
      const a = j / 12 * TAU + clock * (active ? 0.9 : 0.25);
      ctx.fillStyle = done ? '#c9f5d2' : '#fff3c4';
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, clamp(rad * 0.045, 1.2, 5), 0, TAU); ctx.fill();
    }
    if (active && rad > 16 && mode !== 'title') {
      ctx.fillStyle = 'rgba(20,26,20,.55)';
      const label = 'RING ' + (i + 1) + ' · ' + Math.max(0, Math.round(r.z - plane.z)) + ' m';
      ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      const wdt = ctx.measureText(label).width + 18;
      ctx.beginPath(); ctx.roundRect(p.x - wdt / 2, p.y - rad - 34, wdt, 24, 12); ctx.fill();
      ctx.fillStyle = '#ffe9a8'; ctx.fillText(label, p.x, p.y - rad - 17);
    }
    ctx.restore();
  }
  for (const mo of motes) {
    if (mo.got) continue;
    const p = project(mo.x, mo.y + Math.sin(clock * 2 + mo.ph) * 4, mo.z); if (!p) continue;
    const r = clamp(4.2 * p.s, 1, 7);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
    g.addColorStop(0, 'rgba(255,240,180,.95)'); g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.4, 0, TAU); ctx.fill();
  }
  // seed-burst particles
  particles = particles.filter(pt => pt.life > 0);
  for (const pt of particles) {
    pt.life -= 0.016; pt.x += pt.vx * 0.016; pt.y += pt.vy * 0.016; pt.vy -= 9 * 0.016;
    const p = project(pt.x, pt.y, pt.z); if (!p) continue;
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(p.x, p.y, clamp(3 * p.s, 1, 5), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The ornithopter herself, seen from behind and slightly above: brass hull,
// flapping canvas wings with feather slats, tail fan, pilot and scarf.
function drawAircraft(cx, cy, scale) {
  const p = plane, flap = Math.sin(p.flap) * 0.62;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.bank * 0.72); ctx.scale(scale, scale);
  // wing shadow-glow of seed light under the hull
  const g = ctx.createRadialGradient(0, 26, 2, 0, 26, 120);
  g.addColorStop(0, 'rgba(255,205,110,.34)'); g.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 30, 125, 34, 0, 0, TAU); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1); ctx.rotate(-flap * 0.55 - 0.06);
    // canvas wing membrane
    const wg = ctx.createLinearGradient(0, 0, 185, 30);
    wg.addColorStop(0, '#e8b04b'); wg.addColorStop(0.6, '#d98a3d'); wg.addColorStop(1, '#b45f2e');
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.quadraticCurveTo(90, -34, 188, -16);
    ctx.quadraticCurveTo(150, 8, 108, 14);
    ctx.quadraticCurveTo(70, 26, 34, 20);
    ctx.quadraticCurveTo(14, 14, 8, -4);
    ctx.closePath(); ctx.fillStyle = wg; ctx.fill();
    ctx.strokeStyle = 'rgba(90,45,18,.65)'; ctx.lineWidth = 2; ctx.stroke();
    // feather slats + brass ribs
    for (let i = 1; i <= 6; i++) {
      const t = i / 7, x = 14 + t * 162, y = -6 - Math.sin(t * Math.PI) * 17;
      ctx.beginPath(); ctx.moveTo(12, 2); ctx.quadraticCurveTo(x * 0.6, y - 6, x, y + 8 + t * 8);
      ctx.strokeStyle = 'rgba(110,58,22,.55)'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y + 4, 3, 0, TAU); ctx.fillStyle = '#ffe1a0'; ctx.fill();
    }
    // wingtip lantern
    const lg = ctx.createRadialGradient(188, -16, 0, 188, -16, 26);
    lg.addColorStop(0, side < 0 ? 'rgba(255,110,110,.95)' : 'rgba(120,255,170,.95)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(188, -16, 26, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // tail fan
  for (let i = -2; i <= 2; i++) {
    ctx.save(); ctx.rotate(i * 0.24 + p.bank * 0.1);
    poly([[-6, 34], [0, 78], [7, 34]], i % 2 ? '#c97a35' : '#e0a04a');
    ctx.restore();
  }
  // brass hull
  const hg = ctx.createLinearGradient(-26, 0, 26, 0);
  hg.addColorStop(0, '#8a5426'); hg.addColorStop(0.35, '#e5aa52'); hg.addColorStop(0.55, '#ffd98f'); hg.addColorStop(1, '#96602c');
  ctx.beginPath(); ctx.ellipse(0, 8, 27, 52, 0, 0, TAU); ctx.fillStyle = hg; ctx.fill();
  ctx.strokeStyle = 'rgba(80,42,14,.8)'; ctx.lineWidth = 2; ctx.stroke();
  // hull bands + rivets
  for (const y of [-22, 2, 26]) {
    ctx.beginPath(); ctx.ellipse(0, y, 26 - Math.abs(y) * 0.16, 7, 0, 0, Math.PI);
    ctx.strokeStyle = 'rgba(96,52,18,.75)'; ctx.lineWidth = 3; ctx.stroke();
  }
  // glass canopy + pilot
  ctx.beginPath(); ctx.ellipse(0, -18, 17, 23, 0, 0, TAU);
  const cg = ctx.createLinearGradient(-14, -40, 14, 4);
  cg.addColorStop(0, 'rgba(190,235,255,.92)'); cg.addColorStop(1, 'rgba(70,140,170,.85)');
  ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = '#6e451c'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -24, 8.5, 0, TAU); ctx.fillStyle = '#f2c79b'; ctx.fill();      // head
  ctx.beginPath(); ctx.arc(0, -28, 9, Math.PI, TAU); ctx.fillStyle = '#7a4a26'; ctx.fill();  // cap
  ctx.fillRect(-10, -29, 20, 3.4);
  // streaming scarf
  ctx.beginPath();
  const sw = Math.sin(clock * 7) * 5;
  ctx.moveTo(6, -16); ctx.quadraticCurveTo(30, -8 + sw, 52, 4 + sw * 1.6);
  ctx.quadraticCurveTo(30, 2 + sw, 8, -6); ctx.closePath();
  ctx.fillStyle = '#c63d4e'; ctx.fill();
  // seed satchel, glowing
  ctx.beginPath(); ctx.ellipse(0, 34, 15, 12, 0, 0, TAU); ctx.fillStyle = '#6d4a2a'; ctx.fill();
  const sg = ctx.createRadialGradient(0, 30, 1, 0, 30, 26);
  sg.addColorStop(0, 'rgba(255,236,170,.95)'); sg.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 30, 26, 0, TAU); ctx.fill();
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-8 + i * 4, 28 + (i % 2) * 3, 2.6, 0, TAU); ctx.fillStyle = '#fff3c4'; ctx.fill(); }
  // landing skids
  if (p.gear) {
    ctx.strokeStyle = '#5d3c1c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 14, 34); ctx.lineTo(side * 24, 58); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side * 24, 58); ctx.quadraticCurveTo(side * 30, 66, side * 20, 67); ctx.lineTo(side * 6, 67); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCockpit(m) {
  const p = plane;
  // wing tips sweeping at the edges of vision
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(side < 0 ? -30 : W + 30, H * 0.66); ctx.scale(side, 1);
    ctx.rotate(Math.sin(p.flap) * 0.16 + p.bank * side * 0.2);
    const wg = ctx.createLinearGradient(0, 0, 330, 60);
    wg.addColorStop(0, '#b45f2e'); wg.addColorStop(1, '#e8b04b');
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(190, -52, 340, -22);
    ctx.quadraticCurveTo(210, 34, 60, 44); ctx.quadraticCurveTo(10, 30, 0, 0);
    ctx.closePath(); ctx.fillStyle = wg; ctx.fill();
    ctx.strokeStyle = 'rgba(90,45,18,.6)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }
  // windshield frame
  ctx.strokeStyle = '#4c3418'; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(-10, H + 10); ctx.quadraticCurveTo(W * 0.13, H * 0.26, W * 0.5, H * 0.045);
  ctx.quadraticCurveTo(W * 0.87, H * 0.26, W + 10, H + 10); ctx.stroke();
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(W / 2, H * 0.045); ctx.lineTo(W / 2, H * 0.24); ctx.stroke();
  // brass dashboard
  const dg = ctx.createLinearGradient(0, H * 0.74, 0, H);
  dg.addColorStop(0, '#7c5226'); dg.addColorStop(0.25, '#a8743a'); dg.addColorStop(1, '#5d3c1c');
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.86);
  ctx.quadraticCurveTo(W * 0.5, H * 0.68, W, H * 0.86); ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = dg; ctx.fill();
  ctx.strokeStyle = '#3e2810'; ctx.lineWidth = 3; ctx.stroke();
  gauge(W * 0.3, H * 0.9, 56, 'SPEED', p.speed / 160, Math.round(p.speed) + ' kt');
  gauge(W * 0.5, H * 0.875, 66, 'ALTITUDE', p.y / 300, Math.round(p.y * 3.28) + ' ft');
  gauge(W * 0.7, H * 0.9, 56, 'FUEL', p.fuel / 100, Math.round(p.fuel) + '%');
  gauge(W * 0.155, H * 0.93, 40, 'HULL', p.hull / 100, Math.round(Math.max(0, p.hull)) + '%');
  gauge(W * 0.845, H * 0.93, 40, 'THROTTLE', p.throttle, Math.round(p.throttle * 100) + '%');
  // artificial horizon ball
  ctx.save(); ctx.beginPath(); ctx.arc(W * 0.5, H * 0.775, 30, 0, TAU); ctx.clip();
  ctx.translate(W * 0.5, H * 0.775); ctx.rotate(-p.bank * 0.8);
  ctx.fillStyle = '#7fc7d9'; ctx.fillRect(-40, -40 + p.pitch * 26, 80, 40);
  ctx.fillStyle = '#6d4a2a'; ctx.fillRect(-40, p.pitch * 26, 80, 40);
  ctx.restore();
  ctx.beginPath(); ctx.arc(W * 0.5, H * 0.775, 30, 0, TAU); ctx.strokeStyle = '#ffd98f'; ctx.lineWidth = 3; ctx.stroke();
}
function gauge(x, y, r, label, frac, value) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#2c3e46'); g.addColorStop(1, '#101c22');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffd98f'; ctx.lineWidth = 3.4; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.strokeStyle = i >= 9 ? '#ff8a7a' : '#ffe9a8'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4.6, 0, TAU); ctx.fillStyle = '#ffd98f'; ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.font = '700 ' + Math.round(r * 0.24) + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.52);
  ctx.font = '800 ' + Math.round(r * 0.3) + 'px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText(value, x, y - r * 0.34);
}

// --------------------------------------------------------------------- HUD
function panel(x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 12);
  ctx.fillStyle = 'rgba(8,20,26,.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,143,.5)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function drawHUD(m) {
  const p = plane;
  const heading = ((m.heading + p.bank * 38) % 360 + 360) % 360;
  // compass tape
  panel(W / 2 - 190, 14, 380, 44, 22);
  ctx.save(); ctx.beginPath(); ctx.roundRect(W / 2 - 184, 18, 368, 36, 18); ctx.clip();
  ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const hd = ((Math.round(heading / 15) * 15 + d) % 360 + 360) % 360;
    const x = W / 2 + (hd - heading + (hd - heading > 180 ? -360 : hd - heading < -180 ? 360 : 0)) * 3;
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    ctx.fillStyle = names[hd] ? '#ffd166' : 'rgba(255,255,255,.75)';
    ctx.fillText(names[hd] || String(hd), x, 42);
    ctx.fillRect(x - 1, 46, 2, 6);
  }
  ctx.restore();
  ctx.fillStyle = '#ffb703'; poly([[W / 2 - 8, 12], [W / 2 + 8, 12], [W / 2, 24]], '#ffb703');
  ctx.fillStyle = '#ffffff'; ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(heading)).padStart(3, '0') + '°', W / 2, 76);

  // speed tape (left) and altitude tape (right)
  tape(26, H * 0.3, p.speed, 160, 'kt', 'SPEED');
  tape(W - 104, H * 0.3, p.y * 3.28, 985, 'ft', 'ALT');
  // vertical speed + stall warning
  if (p.speed < 56 && mode === 'flying') {
    ctx.fillStyle = Math.floor(clock * 3) % 2 ? '#ff5a4e' : '#ffd166';
    ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL', W / 2, 118);
  }
  // mission / score card
  panel(18, 14, 252, 96);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd166'; ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(m.name, 34, 40);
  ctx.fillStyle = '#ffffff'; ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText('Rings  ' + rings.filter(r => r.hit).length + ' / ' + rings.length + '    Time  ' + fmtTime(timer), 34, 64);
  ctx.fillText('Score  ' + score, 34, 86);
  // fuel / hull / throttle bars
  bar(W - 272, 18, 254, 'FUEL', p.fuel / 100, p.fuel < 22 ? '#ff7a6a' : '#ffd166');
  bar(W - 272, 48, 254, 'HULL', p.hull / 100, p.hull < 35 ? '#ff7a6a' : '#8fe3a0');
  bar(W - 272, 78, 254, 'THROTTLE', p.throttle, '#7fd4d6');
  // objective arrow
  const target = ringIdx < rings.length ? rings[ringIdx] : { x: 0, y: 20, z: runwayZ };
  const dx = target.x - p.x, dy = target.y - p.y, dz = Math.max(1, target.z - p.z);
  const ang = Math.atan2(-dy, dx + Math.sign(dx || 1) * dz * 0.001);
  ctx.save(); ctx.translate(W / 2, 128); ctx.rotate(clamp(Math.atan2(dx, dz) * 1.6, -1.2, 1.2));
  ctx.fillStyle = '#ffd166';
  poly([[0, -15], [10, 8], [0, 2], [-10, 8]], '#ffd166');
  ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText((ringIdx < rings.length ? 'next ring ' : 'meadow strip ') + Math.round(dz) + ' m', W / 2, 162);
  // route chart (progress strip) — hidden in cockpit, where the gauges sit
  if (!cockpit) { panel(W / 2 - 250, H - 44, 500, 30, 15);
  ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2 - 228, H - 29); ctx.lineTo(W / 2 + 228, H - 29); ctx.stroke();
  rings.forEach((r, i) => {
    const x = W / 2 - 228 + (r.z / (runwayZ + 520)) * 456;
    ctx.beginPath(); ctx.arc(x, H - 29, 6, 0, TAU);
    ctx.fillStyle = r.hit ? '#8fe3a0' : r.missed ? '#8a8a8a' : i === ringIdx ? '#ffd166' : 'rgba(255,255,255,.7)';
    ctx.fill();
  });
  const rx = W / 2 - 228 + (runwayZ / (runwayZ + 520)) * 456;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(rx - 2, H - 40, 4, 22);
  const px = W / 2 - 228 + clamp(p.z / (runwayZ + 520), 0, 1) * 456;
  poly([[px, H - 44], [px + 8, H - 29], [px, H - 14], [px - 8, H - 29]], '#ffb703'); }
  if (messageT > 0 && message) {
    ctx.font = '700 19px system-ui, sans-serif';
    const wdt = ctx.measureText(message).width + 40;
    panel(W / 2 - wdt / 2, H - 104, wdt, 40, 20);
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.fillText(message, W / 2, H - 78);
  }
}
function tape(x, y, value, max, unit, label) {
  panel(x, y, 78, 210);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 3, y + 24, 72, 183, 10); ctx.clip();
  ctx.font = '600 12.5px system-ui, sans-serif'; ctx.textAlign = 'center';
  const stepV = max > 400 ? 100 : 20;
  for (let v = Math.floor((value - max * 0.32) / stepV) * stepV; v < value + max * 0.36; v += stepV) {
    if (v < 0) continue;
    const yy = y + 105 - (v - value) / max * 330;
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText(String(v), x + 39, yy + 4);
    ctx.fillRect(x + 8, yy, 10, 2); ctx.fillRect(x + 60, yy, 10, 2);
  }
  ctx.restore();
  ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.roundRect(x + 5, y + 88, 68, 34, 8); ctx.fill();
  ctx.fillStyle = '#1c1408'; ctx.font = '900 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(Math.round(value), x + 39, y + 111);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '700 11.5px system-ui, sans-serif';
  ctx.fillText(label + ' ' + unit, x + 39, y + 17);
}
function bar(x, y, w, label, frac, colour) {
  panel(x, y, w, 24, 12);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '700 11.5px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 12, y + 16);
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.beginPath(); ctx.roundRect(x + 86, y + 6, w - 98, 12, 6); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x + 86, y + 6, Math.max(6, (w - 98) * clamp(frac, 0, 1)), 12, 6); ctx.fill();
}

// ----------------------------------------------------------------- screens
function drawWorld(m) {
  ctx.save();
  if (shake > 0) ctx.translate((hash(clock * 91) - 0.5) * shake * 14, (hash(clock * 57) - 0.5) * shake * 10);
  drawSky(m); drawMountains(m); drawGround(m); drawClouds(m); drawRings(m);
  if (cockpit && mode !== 'title') drawCockpit(m);
  else drawAircraft(W / 2, H * 0.63 - plane.pitch * 46, 1.12);
  ctx.restore();
  if (mode !== 'title') drawHUD(m);
}
function drawTitle() {
  const m = MISSIONS[2]; // aurora backdrop for the cover
  drawWorld(m);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(4,12,20,.42)'); g.addColorStop(0.5, 'rgba(4,12,20,.08)'); g.addColorStop(1, 'rgba(4,12,20,.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '700 21px Georgia, serif';
  ctx.fillText('·  A  S E E D - S O W I N G  F L I G H T  ·', W / 2, 92);
  ctx.shadowColor = 'rgba(255,183,3,.55)'; ctx.shadowBlur = 34;
  ctx.fillStyle = '#fff6dd'; ctx.font = '900 96px Georgia, serif';
  ctx.fillText('EMBERWING', W / 2, 188);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#a8e6cf'; ctx.font = 'italic 700 34px Georgia, serif';
  ctx.fillText('Aurora Seed Run', W / 2, 238);
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = '500 18.5px system-ui, sans-serif';
  ctx.fillText('Pilot the little brass ornithopter. Thread the seed-rings, gather sun-motes,', W / 2, 282);
  ctx.fillText('mind fuel, wind and stall — then settle her gently on the meadow strip.', W / 2, 308);
  // mission cards
  MISSIONS.forEach((mm, i) => {
    const x = W / 2 - 390 + i * 270, y = 478;
    panel(x, y, 240, 104, 16);
    ctx.fillStyle = '#ffd166'; ctx.font = '800 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(mm.name, x + 120, y + 34);
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.font = '500 13.5px system-ui, sans-serif';
    ctx.fillText(mm.rings + ' rings · wind ' + (mm.wind < 1 ? 'light' : mm.wind < 2 ? 'fresh' : 'strong'), x + 120, y + 58);
    ctx.fillText('press ' + (i + 1), x + 120, y + 84);
  });
  ctx.fillStyle = '#ffffff'; ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'center';
  if (Math.floor(clock * 1.6) % 2 === 0 || shotMode) ctx.fillText('Press ENTER or click to fly', W / 2, 448);
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '500 15.5px system-ui, sans-serif';
  ctx.fillText('← → / A D bank · ↑ ↓ climb & dive · W/S throttle · SPACE air-brake · G skids · C cockpit · P pause · R restart · M sound', W / 2, 634);
  ctx.fillText('or hold the mouse and steer', W / 2, 660);
}
function drawEndCard() {
  ctx.fillStyle = 'rgba(4,12,20,.55)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 300, 168, 600, 372, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 44px Georgia, serif';
  ctx.fillText(mode === 'crashed' ? 'Down in the rough' : MISSIONS[missionIdx].name + ' complete', W / 2, 240);
  if (mode === 'result') {
    ctx.shadowColor = 'rgba(255,183,3,.6)'; ctx.shadowBlur = 26;
    ctx.fillStyle = '#fff6dd'; ctx.font = '900 92px Georgia, serif';
    ctx.fillText(grade, W / 2, 348); ctx.shadowBlur = 0;
  }
  ctx.fillStyle = '#ffffff'; ctx.font = '500 19px system-ui, sans-serif';
  resultLines.forEach((line, i) => ctx.fillText(line, W / 2, (mode === 'result' ? 396 : 320) + i * 32));
  ctx.fillStyle = '#a8e6cf'; ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText(mode === 'crashed' ? 'ENTER — fly it again' :
    missionIdx < 2 ? 'ENTER — next mission: ' + MISSIONS[missionIdx + 1].name :
    'All seeds sown. Total score ' + totalScore + ' — ENTER for title', W / 2, 512);
}
function drawPaused() {
  ctx.fillStyle = 'rgba(4,12,20,.5)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff6dd'; ctx.font = '900 54px Georgia, serif';
  ctx.fillText('Paused', W / 2, H / 2 - 10);
  ctx.fillStyle = '#ffffff'; ctx.font = '500 18px system-ui, sans-serif';
  ctx.fillText('P resume · C cockpit · R restart · ←→ bank · ↑↓ pitch · W/S throttle · G skids', W / 2, H / 2 + 34);
}

// ------------------------------------------------------- screenshot staging
// ?shot=cover|canyon|cockpit|landing stages a real, deterministic moment of
// play for the entry screenshots. Nothing is composited; the game's own
// renderer draws every pixel.
function stageShot(name) {
  clock = 7.3;
  if (name === 'cover') {
    startMission(0, false);
    plane.z = rings[1].z - 330; plane.x = rings[1].x - 26; plane.y = rings[1].y + 12;
    plane.speed = 104; plane.throttle = 0.72; plane.bank = 0.22; ringIdx = 1; rings[0].hit = true;
    score = 540; timer = 38; message = 'Seed-ring sown! +540'; messageT = 3;
    burst(rings[0].x, rings[0].y, plane.z + 60);
  } else if (name === 'canyon') {
    startMission(1, false);
    plane.z = rings[2].z - 360; plane.x = rings[2].x + 34; plane.y = rings[2].y - 8;
    plane.speed = 118; plane.throttle = 0.8; plane.bank = -0.34; ringIdx = 2;
    rings[0].hit = true; rings[1].hit = true; score = 1120; timer = 74;
    message = 'Crosswind! Lean into it'; messageT = 3;
  } else if (name === 'cockpit') {
    startMission(2, false); cockpit = true;
    plane.z = rings[1].z - 380; plane.x = rings[1].x - 18; plane.y = rings[1].y + 16;
    plane.speed = 98; plane.throttle = 0.66; plane.bank = 0.14; ringIdx = 1; rings[0].hit = true;
    score = 560; timer = 44; message = ''; messageT = 0;
  } else if (name === 'landing') {
    startMission(2, false);
    rings.forEach(r => { r.hit = true; }); ringIdx = rings.length;
    plane.z = runwayZ - 430; plane.x = 9; plane.y = 62; plane.speed = 84;
    plane.throttle = 0.34; plane.gear = true; plane.bank = -0.08; plane.pitch = -0.12;
    score = 2380; timer = 132; message = 'Meadow strip ahead — skids down, ease her in'; messageT = 3;
  } else if (name === 'title') {
    startMission(2, false);
    plane.z = rings[0].z - 520; plane.x = -30; plane.y = 128; plane.speed = 100; plane.bank = 0.18;
    mode = 'title';
  }
  plane.flap = 2.2;
}

// -------------------------------------------------------------------- loop
startMission(2, false);           // aurora world behind the title
plane.z = rings[0].z - 520; plane.x = -30; plane.y = 128; plane.speed = 100; plane.bank = 0.18;
mode = 'title';
if (shotMode) stageShot(shotMode);
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (!shotMode) {
    clock += dt;
    if (mode === 'title') { plane.z += dt * 34; plane.flap += dt * 7; if (plane.z > runwayZ - 300) plane.z = 0; }
    step(dt);
  }
  const m = mode === 'title' ? MISSIONS[2] : MISSIONS[missionIdx];
  if (mode === 'title') drawTitle();
  else {
    drawWorld(m);
    if (mode === 'paused') drawPaused();
    if (mode === 'result' || mode === 'crashed') drawEndCard();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
