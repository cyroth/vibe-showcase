import type { InputState, TrackConfig } from './types';

export interface RiderEvents {
  onJump(): void; onLand(banked: number, clean: boolean, combo: number): void;
  onCrash(): void; onPad(): void; onBoostStart(): void; onTrick(points: number, label: string): void;
  onScrape(): void; onGrabStart(): void;
}
const TAU = Math.PI * 2;
const angErr = (a: number) => { const m = ((a % TAU) + TAU) % TAU; return Math.min(m, TAU - m); };
const GRABS = ['Melon Grab', 'Method', 'Indy', 'Mute Grab', 'Tail Grab', 'Stalefish'];

export class Rider {
  z = 0; x = 0; vx = 0; speed = 0;
  y = 0; vy = 0; yaw = 0; flip = 0;
  carve = 0; airborne = false; grabbing = false; tucking = false;
  tricky = 0;       // 0..100 meter filled by tricks in the current air
  boostCharge = 0;  // 0..100 banked boost fuel
  boosting = false;
  combo = 0; comboLabel = '';
  wipeout = 0; finished = false; finishTime = 0;
  private spinAcc = 0; private flipAcc = 0; private grabAcc = 0; private grabIdx = 0;
  private boostTimer = 0; private padCooldown = 0; private scrapeCd = 0;
  private lastSpinMark = 0; private lastFlipMark = 0;

  reset() { Object.assign(this, new Rider()); }

  get lateral() { return this.vx; }

  private addTrick(points: number, label: string, ev: RiderEvents) {
    this.combo += points;
    this.comboLabel = label;
    this.tricky = Math.min(100, this.tricky + points / 22);
    ev.onTrick(points, label);
  }

  update(dt: number, inp: InputState, track: TrackConfig, ev: RiderEvents) {
    if (this.finished) { this.speed = Math.max(0, this.speed - 6 * dt); this.z += this.speed * dt; return; }
    const hw = track.halfWidth;
    this.padCooldown -= dt; this.scrapeCd -= dt;

    if (this.wipeout > 0) {
      this.wipeout -= dt;
      this.speed = Math.max(3, this.speed - 14 * dt);
      this.vx *= 0.9; this.x += this.vx * dt;
      this.z += this.speed * dt;
      if (this.wipeout <= 0) { this.yaw = 0; this.flip = 0; this.vy = 0; this.y = 0; }
      return;
    }

    this.tucking = inp.tuck && !this.airborne;
    const steer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    this.carve += (steer - this.carve) * Math.min(1, dt * 10);

    // --- speed along slope ---
    const dragK = track.slopeAccel / (track.maxSpeed * track.maxSpeed) * (inp.tuck && !this.airborne ? 0.45 : 1);
    let accel = track.slopeAccel - dragK * this.speed * this.speed;
    if (!this.airborne) accel -= Math.abs(this.carve) * 2.2; // carving scrubs speed
    this.boostTimer -= dt;
    const wantBoost = inp.tuck && this.boostCharge > 0 && !this.airborne;
    const wasBoosting = this.boosting;
    this.boosting = this.boostTimer > 0 || wantBoost;
    if (wantBoost) this.boostCharge = Math.max(0, this.boostCharge - 38 * dt);
    if (this.boosting) accel += 8;
    if (this.boosting && !wasBoosting) ev.onBoostStart();
    if (this.boostTimer > 0 && wantBoost) this.boostTimer = Math.max(0, this.boostTimer - dt * 0); // held boost uses charge instead
    this.speed = Math.max(0, this.speed + accel * dt);
    const cap = track.maxSpeed * (inp.tuck ? 1.35 : 1.12) + (this.boosting ? 10 : 0);
    this.speed = Math.min(this.speed, cap);

    // --- lateral carving ---
    const latAccel = this.airborne ? 9 : 26;
    this.vx += steer * latAccel * dt;
    this.vx -= this.vx * dt * (this.airborne ? 1.2 : 5.5); // grip / air drag
    this.vx = Math.max(-16, Math.min(16, this.vx));
    const prevZ = this.z;
    this.x += this.vx * dt;
    this.z += this.speed * dt;
    if (Math.abs(this.x) > hw) {
      this.x = Math.sign(this.x) * hw;
      if (Math.abs(this.vx) > 3 && this.scrapeCd <= 0) { ev.onScrape(); this.scrapeCd = 0.4; this.speed *= 0.97; }
      this.vx = 0;
    }

    // --- features (crossing check so high speed can't tunnel) ---
    if (!this.airborne) {
      for (const pad of track.boostPads) {
        if (this.padCooldown <= 0 && prevZ < pad.z + pad.length && this.z >= pad.z &&
            Math.abs(this.x - pad.x) < pad.width / 2 + 1) {
          this.boostTimer = 1.1; this.boostCharge = Math.min(100, this.boostCharge + 25);
          this.padCooldown = 2; ev.onPad(); break;
        }
      }
      for (const ramp of track.ramps) {
        if (prevZ < ramp.z && this.z >= ramp.z && Math.abs(this.x - ramp.x) < ramp.width / 2 + 1.2) {
          this.vy = ramp.power + this.speed * 0.12; this.airborne = true;
          this.resetAirTricks(); ev.onJump(); break;
        }
      }
    }

    // --- jumping ---
    if (inp.jumpPressed && !this.airborne) {
      this.vy = 6.5 + this.speed * 0.1; this.airborne = true;
      this.resetAirTricks(); ev.onJump();
    }

    // --- airborne ---
    if (this.airborne) {
      this.vy -= 17 * dt;
      this.y += this.vy * dt;
      const spinDir = (inp.spinRight || inp.right ? 1 : 0) - (inp.spinLeft || inp.left ? 1 : 0);
      this.yaw += spinDir * 4.6 * dt;
      this.spinAcc += Math.abs(spinDir * 4.6 * dt);
      const spinMark = Math.floor(this.spinAcc / Math.PI);
      if (spinMark > this.lastSpinMark) {
        this.lastSpinMark = spinMark;
        this.addTrick(140, spinMark % 2 === 0 ? '360° Spin' : '180° Spin', ev);
      }
      if (inp.flip) { // ArrowUp in air = backflip rotation
        this.flip -= 5.2 * dt; this.flipAcc += 5.2 * dt;
        const flipMark = Math.floor(this.flipAcc / TAU);
        if (flipMark > this.lastFlipMark) { this.lastFlipMark = flipMark; this.addTrick(350, 'Backflip!', ev); }
      }
      const wasGrabbing = this.grabbing;
      this.grabbing = inp.grab;
      if (this.grabbing && !wasGrabbing) ev.onGrabStart();
      if (this.grabbing) {
        this.grabAcc += dt;
        if (this.grabAcc >= 0.3) {
          this.grabAcc = 0;
          this.addTrick(90, GRABS[this.grabIdx++ % GRABS.length], ev);
        }
      }
      if (this.y <= 0 && this.vy < 0) this.land(ev);
    }
  }

  private resetAirTricks() {
    this.yaw = 0; this.flip = 0; this.spinAcc = 0; this.flipAcc = 0;
    this.grabAcc = 0; this.grabbing = false;
    this.lastSpinMark = 0; this.lastFlipMark = 0;
    this.combo = 0; this.comboLabel = ''; this.tricky = 0;
  }

  private land(ev: RiderEvents) {
    this.y = 0; this.vy = 0; this.airborne = false; this.grabbing = false;
    const eYaw = angErr(this.yaw), eFlip = angErr(this.flip);
    const err = eYaw + eFlip * 0.8;
    if (err > 1.85) { // landed twisted / inverted → wipeout, combo lost
      this.wipeout = 1.25; this.combo = 0; this.tricky *= 0.3;
      this.speed *= 0.25; this.vx *= 0.3;
      ev.onCrash(); ev.onLand(0, false, 0);
      return;
    }
    const clean = err < 0.95;
    const multiplier = 1 + this.tricky / 100; // up to 2× at full Tricky
    const banked = Math.round(this.combo * multiplier);
    if (this.combo > 0) {
      if (clean) {
        this.boostCharge = Math.min(100, this.boostCharge + this.tricky * 0.55);
        if (this.tricky > 45) this.boostTimer = 1.2; // automatic surge on a big clean landing
      } else { this.speed *= 0.82; } // sketchy landing bleeds speed
    }
    const hadCombo = this.combo;
    this.yaw = 0; this.flip = 0; this.combo = 0; this.comboLabel = ''; this.tricky = 0;
    ev.onLand(banked, clean, hadCombo);
  }

  hitObstacle(speedLoss = 0.45) {
    if (this.wipeout > 0 || this.airborne) return false;
    this.wipeout = 1.1; this.combo = 0; this.tricky *= 0.3;
    this.speed *= speedLoss; this.vx = -this.vx * 0.4;
    return true;
  }
}
