import './style.css';
import { TRACKS } from './tracks';
import { Rider, type RiderEvents } from './rider';
import { Renderer, type RivalView } from './renderer';
import { Input } from './input';
import { GameAudio } from './audio';
import type { TrackConfig } from './types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d')!;
const hud = $('hud'), menu = $('menu'), finishEl = $('finish'), pausedEl = $('paused'), touchEl = $('touch');
const input = new Input();
const audio = new GameAudio();
const renderer = new Renderer();
const rider = new Rider();

type Phase = 'menu' | 'countdown' | 'race' | 'paused' | 'finished';
let phase: Phase = 'menu';
let track: TrackConfig = TRACKS[0];
let selectedIdx = 0;
let raceTime = 0, countdownT = 0, lastCountBeat = -1, trickStep = 0;
let score = 0, centreTimer: ReturnType<typeof setTimeout> | null = null;

interface Rival extends RivalView { speed: number; skill: number; t: number; done: boolean; }
let rivals: Rival[] = [];

const fmtTime = (t: number) => {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};
const ordinal = (n: number) => ['1st', '2nd', '3rd', '4th'][n - 1] ?? `${n}th`;
const bestKey = (id: string, kind: string) => `snowboard-tricky:${id}:${kind}`;

function centreMsg(text: string, cls = '', ms = 1400) {
  const el = $('center-msg');
  el.textContent = text; el.className = `show ${cls}`;
  if (centreTimer) clearTimeout(centreTimer);
  centreTimer = setTimeout(() => { el.className = ''; }, ms);
}

const events: RiderEvents = {
  onJump: () => audio.jump(),
  onTrick: (pts, label) => {
    audio.trickChime(trickStep++);
    const pop = $('combo-popup');
    pop.innerHTML = `+${pts} ${label}<span class="pts">Unbanked combo: ${rider.combo}</span>`;
    pop.classList.remove('hidden');
  },
  onLand: (banked, clean) => {
    $('combo-popup').classList.add('hidden');
    trickStep = 0;
    if (banked > 0 && clean) {
      score += banked;
      centreMsg(`+${banked} BANKED!`, rider.tricky > 60 ? 'gold' : 'good', 1300);
      audio.trickChime(6);
    } else if (banked > 0) {
      score += banked;
      centreMsg(`SKETCHY +${banked}`, '', 1100);
    } else if (rider.combo === 0 && rider.wipeout > 0) {
      centreMsg('WIPEOUT! 💥', 'bad', 1300);
    }
  },
  onCrash: () => { audio.crash(); centreMsg('WIPEOUT! 💥', 'bad', 1300); $('combo-popup').classList.add('hidden'); },
  onPad: () => { audio.pad(); centreMsg('BOOST PAD! ⚡', 'gold', 900); },
  onBoostStart: () => audio.boost(),
  onScrape: () => audio.scrape(),
  onGrabStart: () => audio.grabClick(),
};

function buildTrackCards() {
  const wrap = $('track-cards');
  wrap.innerHTML = '';
  TRACKS.forEach((t, i) => {
    const btn = document.createElement('button');
    btn.className = 'track-card' + (i === selectedIdx ? ' selected' : '');
    const best = localStorage.getItem(bestKey(t.id, 'time'));
    const bestScore = localStorage.getItem(bestKey(t.id, 'score'));
    btn.innerHTML = `<h3>${t.night ? '🌙' : '☀️'} ${t.name}</h3><div class="sub">${t.subtitle} · ${(t.length / 1000).toFixed(1)} km</div><p>${t.description}</p>` +
      (best ? `<div class="best">🏆 Best: ${fmtTime(parseFloat(best))}${bestScore ? ` · ${Number(bestScore).toLocaleString()} pts` : ''}</div>` : '');
    btn.addEventListener('click', () => { selectedIdx = i; track = TRACKS[i]; buildTrackCards(); resetRiders(); });
    wrap.appendChild(btn);
  });
}

function resetRiders() {
  rider.reset();
  rivals = track.rivals.map((r, i) => ({
    name: r.name, color: r.color, skill: r.skill,
    z: 0, x: (i - 0.5) * 4, speed: 0, t: 0, done: false,
  }));
  raceTime = 0; countdownT = 0; lastCountBeat = -1; score = 0; trickStep = 0;
}

function startRace() {
  audio.unlock();
  track = TRACKS[selectedIdx];
  resetRiders();
  menu.classList.add('hidden'); finishEl.classList.add('hidden');
  pausedEl.classList.add('hidden');
  hud.classList.remove('hidden');
  touchEl.classList.remove('hidden');
  phase = 'countdown'; countdownT = 3.6; lastCountBeat = -1;
}

function toMenu() {
  phase = 'menu';
  $('paused').classList.add('hidden'); finishEl.classList.add('hidden');
  hud.classList.add('hidden'); touchEl.classList.add('hidden');
  menu.classList.remove('hidden');
  audio.stopSnow();
  buildTrackCards(); resetRiders();
}

function togglePause() {
  if (phase === 'race' || phase === 'countdown') {
    phase = 'paused'; pausedEl.classList.remove('hidden'); audio.stopSnow();
  } else if (phase === 'paused') {
    phase = pausedEl.dataset.wasCountdown ? 'countdown' : 'race';
    pausedEl.classList.add('hidden');
  }
}

function finishRace() {
  rider.finished = true; rider.finishTime = raceTime;
  phase = 'finished';
  audio.finish(); audio.stopSnow();
  centreMsg('FINISH! 🏁', 'gold', 2200);
  // Persist bests.
  const prevT = parseFloat(localStorage.getItem(bestKey(track.id, 'time')) ?? '9999');
  if (raceTime < prevT) localStorage.setItem(bestKey(track.id, 'time'), String(raceTime));
  const prevS = parseInt(localStorage.getItem(bestKey(track.id, 'score')) ?? '0', 10);
  if (score > prevS) localStorage.setItem(bestKey(track.id, 'score'), String(score));

  const rows = [
    { name: 'You', you: true, z: rider.z, t: raceTime },
    ...rivals.map(r => ({ name: r.name, you: false, z: r.z, t: r.done ? r.t : Infinity })),
  ].sort((a, b) => a.t - b.t);
  const rank = rows.findIndex(r => r.you) + 1;
  $('finish-stats').innerHTML =
    `<div style="font-size:22px">${ordinal(rank)} place · <b>${fmtTime(raceTime)}</b> · <b>${score.toLocaleString()}</b> pts</div>` +
    rows.map((r, i) => `<div class="rank-row"><span>${ordinal(i + 1)} ${r.you ? '🟠' : '●'} ${r.name}</span><span>${r.t === Infinity ? 'DNF' : fmtTime(r.t)}</span></div>`).join('');
  setTimeout(() => { if (phase === 'finished') finishEl.classList.remove('hidden'); }, 900);
}

// ---- simulation step (fixed 120 Hz) ----
function step(dt: number) {
  if (phase === 'countdown') {
    countdownT -= dt;
    const beat = Math.ceil(countdownT);
    if (beat >= 1 && beat <= 3 && beat !== lastCountBeat) { lastCountBeat = beat; audio.count(false); centreMsg(String(beat), '', 900); }
    if (countdownT <= 0) { phase = 'race'; audio.count(true); centreMsg('GO! 🏂', 'good', 900); }
    return;
  }
  if (phase !== 'race' && phase !== 'finished') return;
  const inp = phase === 'finished' ? riderInputEmpty() : input.snapshot();
  if (phase === 'race') raceTime += dt;

  rider.update(dt, inp, track, events);

  // obstacle collisions (solid track features)
  if (!rider.airborne && rider.wipeout <= 0) {
    for (const f of track.features) {
      if (!f.hazard) continue;
      const dz = rider.z - f.z;
      if (dz < -2 || dz > 2) continue;
      const halfW = f.kind === 'tree' ? 0.9 * f.size : f.kind === 'rock' ? 1.5 * f.size : 2.7; // rail
      const halfD = f.kind === 'rail' ? 0.7 : 1.4 * f.size;
      if (Math.abs(dz) < halfD && Math.abs(rider.x - f.x) < halfW) {
        if (rider.hitObstacle()) { events.onCrash(); break; }
      }
    }
  }

  // rivals: rubber-banded downhill pace + lazy carving line
  for (const r of rivals) {
    if (r.done) continue;
    r.t = raceTime;
    const target = track.maxSpeed * r.skill * (0.92 + 0.1 * Math.sin(raceTime * 0.4 + r.z * 0.01));
    const gap = r.z - rider.z;
    const rubber = Math.max(0.82, Math.min(1.18, 1 - gap * 0.0015));
    r.speed += (target * rubber - r.speed) * Math.min(1, dt * 0.8);
    r.z += r.speed * dt;
    r.x = Math.sin(r.z * 0.013 + r.name.length * 2.1) * track.halfWidth * 0.55;
    if (r.z >= track.length) { r.done = true; r.t = raceTime + (r.z - track.length) / Math.max(1, r.speed); }
  }

  if (phase === 'race' && rider.z >= track.length) finishRace();

  audio.setSnow(
    Math.min(1, rider.speed / 40),
    rider.carve,
    rider.airborne || rider.wipeout > 0 || phase === 'finished',
  );
}
function riderInputEmpty() {
  return { left: false, right: false, tuck: false, jumpPressed: false, spinLeft: false, spinRight: false, grab: false, flip: false };
}

function liveRank() {
  const zs = [rider.z, ...rivals.map(r => r.z)].sort((a, b) => b - a);
  return zs.indexOf(rider.z) + 1;
}

function updateHUD() {
  if (phase === 'menu') return;
  $('hud-time').textContent = fmtTime(raceTime);
  $('hud-score').textContent = score.toLocaleString();
  $('hud-speed').textContent = String(Math.round(rider.speed * 3.6));
  $('hud-pos').textContent = ordinal(liveRank());
  const pct = Math.min(100, (rider.z / track.length) * 100);
  $('progress-fill').style.width = `${pct}%`;
  const mark = (id: string, z: number) => { $(id).style.left = `${Math.min(100, Math.max(0, (z / track.length) * 100))}%`; };
  mark('marker-you', rider.z);
  if (rivals[0]) mark('marker-r1', rivals[0].z);
  if (rivals[1]) mark('marker-r2', rivals[1].z);
  const tf = $('tricky-fill');
  tf.style.width = `${rider.tricky}%`;
  tf.classList.toggle('full', rider.tricky >= 99);
  $('tricky-label').textContent = `${Math.round(rider.tricky)}%`;
  $('boost-fill').style.width = `${((rider.boosting ? rider.boostCharge + 30 : rider.boostCharge) )}%`;
  $('boost-fill').style.opacity = rider.boosting ? '1' : '0.45';
  void mark;
}

// ---- wiring ----
input.onPause = () => {
  if (phase === 'race' || phase === 'countdown') {
    (pausedEl as HTMLElement).dataset.wasCountdown = phase === 'countdown' ? '1' : '';
    togglePause();
  } else if (phase === 'paused') togglePause();
};
input.onMute = () => toggleMute();
input.onRestart = () => { if (phase !== 'menu') startRace(); };

function toggleMute() {
  audio.setMuted(!audio.muted);
  $('mute-btn').textContent = audio.muted ? '🔇' : '🔊';
}
$('mute-btn').addEventListener('click', () => { audio.unlock(); toggleMute(); });
$('pause-btn').addEventListener('click', () => input.onPause?.());
$('start-btn').addEventListener('click', startRace);
$('again-btn').addEventListener('click', startRace);
$('menu-btn').addEventListener('click', toMenu);
$('resume-btn').addEventListener('click', () => input.onPause?.());
$('quit-btn').addEventListener('click', toMenu);

// ---- main loop: fixed-step physics, render every rAF ----
let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = Math.floor(innerWidth * dpr); H = Math.floor(innerHeight * dpr);
  canvas.width = W; canvas.height = H;
}
addEventListener('resize', resize); resize();

buildTrackCards(); resetRiders();
let last = performance.now(), acc = 0, clockT = 0;
const STEP = 1 / 120;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now; clockT += dt;
  if (phase !== 'paused') {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard++ < 20) { step(STEP); acc -= STEP; }
    if (guard >= 20) acc = 0;
  }
  renderer.draw(ctx, W, H, track, rider, rivals, clockT, Math.min(dt, 0.05));
  updateHUD();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
