export type FeatureKind = 'tree' | 'rock' | 'rail' | 'gate';
export interface TrackFeature {
  kind: FeatureKind; z: number; x: number; // x in metres from centreline
  size: number; hazard: boolean; hue?: number;
}
export interface Ramp { z: number; x: number; width: number; power: number; } // power = launch vy m/s
export interface BoostPad { z: number; x: number; width: number; length: number; }
export interface RivalSpec { name: string; color: string; skill: number; } // skill ~0.8..1.15

export interface TrackConfig {
  id: string; name: string; subtitle: string; description: string;
  length: number;          // metres to finish
  halfWidth: number;       // metres, drivable half-width
  slopeAccel: number;      // m/s^2 gravity along slope
  maxSpeed: number;        // m/s soft cap
  night: boolean;
  palette: {
    skyTop: string; skyBottom: string; far: string; mid: string; near: string;
    snow: string; snowShadow: string; trackEdge: string; accent: string; accent2: string;
  };
  rivals: RivalSpec[];
  ramps: Ramp[]; boostPads: BoostPad[]; features: TrackFeature[];
}

export interface InputState {
  left: boolean; right: boolean; tuck: boolean; jumpPressed: boolean;
  spinLeft: boolean; spinRight: boolean; grab: boolean; flip: boolean;
}
export const emptyInput = (): InputState => ({
  left: false, right: false, tuck: false, jumpPressed: false,
  spinLeft: false, spinRight: false, grab: false, flip: false,
});
