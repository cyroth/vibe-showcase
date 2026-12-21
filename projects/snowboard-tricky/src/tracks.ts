import type { TrackConfig, TrackFeature, Ramp, BoostPad } from './types';

// Small deterministic PRNG so both tracks are identical on every load/restart.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

interface TrackSpec {
  length: number; halfWidth: number; slopeAccel: number; maxSpeed: number;
  treeEvery: [number, number]; rockEvery: number; rampEvery: [number, number];
  pads: number; hazardDensity: number; seed: number;
}

function buildFeatures(spec: TrackSpec): { features: TrackFeature[]; ramps: Ramp[]; boostPads: BoostPad[] } {
  const r = rng(spec.seed);
  const features: TrackFeature[] = [];
  const ramps: Ramp[] = [];
  const boostPads: BoostPad[] = [];
  const hw = spec.halfWidth;

  // Decorative + hazard trees / rocks scattered along the whole run.
  for (let z = 60; z < spec.length - 80; z += spec.treeEvery[0] + r() * (spec.treeEvery[1] - spec.treeEvery[0])) {
    const side = r() < 0.5 ? -1 : 1;
    const onTrack = r() < 0.55;
    const x = onTrack ? side * (hw * (0.35 + r() * 0.55)) : side * (hw + 4 + r() * 26);
    features.push({ kind: 'tree', z, x, size: 0.8 + r() * 0.7, hazard: onTrack, hue: r() });
  }
  for (let z = 140 + r() * 120; z < spec.length - 120; z += spec.rockEvery * (0.7 + r() * 0.7)) {
    const x = (r() * 2 - 1) * hw * 0.8;
    features.push({ kind: 'rock', z, x, size: 0.7 + r() * 0.8, hazard: true });
  }
  // Boundary slalom gates (decorative, both edges).
  for (let z = 100; z < spec.length; z += 90) {
    features.push({ kind: 'gate', z, x: -hw - 1.5, size: 1, hazard: false });
    features.push({ kind: 'gate', z, x: hw + 1.5, size: 1, hazard: false });
  }
  // Rails (Neon): low metal bars across part of the track — solid hazards.
  if (spec.hazardDensity > 0.5) {
    for (let z = 500; z < spec.length - 300; z += 420 + r() * 200) {
      features.push({ kind: 'rail', z, x: (r() * 2 - 1) * hw * 0.35, size: 1, hazard: true });
    }
  }
  // Kickers.
  for (let z = 180 + r() * 100; z < spec.length - 200; z += spec.rampEvery[0] + r() * (spec.rampEvery[1] - spec.rampEvery[0])) {
    ramps.push({ z, x: (r() * 2 - 1) * hw * 0.45, width: 4.5 + r() * 2, power: 9 + r() * 5 });
  }
  // Boost pads (never right before a ramp).
  let placed = 0, guard = 0;
  while (placed < spec.pads && guard++ < 200) {
    const z = 200 + r() * (spec.length - 500);
    if (ramps.some(p => Math.abs(p.z - z) < 60)) continue;
    boostPads.push({ z, x: (r() * 2 - 1) * hw * 0.5, width: 5, length: 16 });
    placed++;
  }
  features.sort((a, b) => a.z - b.z);
  ramps.sort((a, b) => a.z - b.z);
  boostPads.sort((a, b) => a.z - b.z);
  return { features, ramps, boostPads };
}

function make(id: string, spec: TrackSpec, meta: Omit<TrackConfig, 'id' | 'length' | 'halfWidth' | 'slopeAccel' | 'maxSpeed' | 'ramps' | 'boostPads' | 'features'>): TrackConfig {
  const built = buildFeatures(spec);
  return {
    id, length: spec.length, halfWidth: spec.halfWidth, slopeAccel: spec.slopeAccel,
    maxSpeed: spec.maxSpeed, ...built, ...meta,
  };
}

/** Data-driven track list — add a 3rd track by adding one entry here. */
export const TRACKS: TrackConfig[] = [
  make('alpine', {
    length: 1800, halfWidth: 14, slopeAccel: 7.5, maxSpeed: 34,
    treeEvery: [13, 32], rockEvery: 320, rampEvery: [260, 420], pads: 4, hazardDensity: 0.2, seed: 1337,
  }, {
    name: 'Alpine Peak', subtitle: '☀️ Day · Wide & forgiving',
    description: 'Broad blue-sky cruiser. Gentle kickers, sparse hazards — perfect for learning to carve, spin and bank your first Tricky combos.',
    night: false,
    palette: {
      skyTop: '#3a7bd5', skyBottom: '#bfe6ff', far: '#8fb6d9', mid: '#5d8fc4', near: '#3c6ea8',
      snow: '#f4faff', snowShadow: '#cfe4f7', trackEdge: '#e23b3b', accent: '#ffb020', accent2: '#2ea3ff',
    },
    rivals: [
      { name: 'Maya', color: '#ff5d8f', skill: 0.9 },
      { name: 'Leo', color: '#2ea3ff', skill: 0.97 },
    ],
  }),
  make('neon', {
    length: 2100, halfWidth: 9.5, slopeAccel: 10.5, maxSpeed: 42,
    treeEvery: [10, 24], rockEvery: 200, rampEvery: [200, 340], pads: 7, hazardDensity: 0.9, seed: 4242,
  }, {
    name: 'Neon Glacier', subtitle: '🌙 Night · Narrow & technical',
    description: 'A steep twilight headwall. Icy boost pads, rails, cliffs of pine and big-gap kickers. Tuck hard, commit early, land clean.',
    night: true,
    palette: {
      skyTop: '#0b0620', skyBottom: '#3b1d6e', far: '#2a1a5e', mid: '#1d1145', near: '#120a33',
      snow: '#b9c8ff', snowShadow: '#7386c9', trackEdge: '#00e5ff', accent: '#00e5ff', accent2: '#ff2e9a',
    },
    rivals: [
      { name: 'Vex', color: '#00e5ff', skill: 1.0 },
      { name: 'Nova', color: '#ff2e9a', skill: 1.07 },
    ],
  }),
];
