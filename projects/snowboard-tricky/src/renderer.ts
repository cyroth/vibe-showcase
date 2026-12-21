import type { TrackConfig } from './types';
import type { Rider } from './rider';

export interface RivalView { z: number; x: number; color: string; name: string; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; }

const VIEW = 280;          // metres visible ahead of the camera
const CAM_BACK = 26;       // camera sits this far behind the rider
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class Renderer {
  private particles: Particle[] = [];
  private stars = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random() * 0.35, r: Math.random() * 1.6 + 0.4 }));
  private sprayAcc = 0;

  private project(W: number, H: number, camDz: number, x: number, halfWidth: number) {
    const horizon = H * 0.34;
    const u = clamp01(camDz / VIEW);
    const s = Math.pow(1 - u, 1.8);
    const y = horizon + (H - horizon) * s;
    const topHalf = Math.min(W * 0.055, 70);
    const botHalf = Math.min(W * 0.47, 470);
    const halfPx = topHalf + (botHalf - topHalf) * s;
    const unit = halfPx / halfWidth; // px per metre at this depth
    return { x: W / 2 + (x / halfWidth) * halfPx, y, s, halfPx, unit, horizon };
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, track: TrackConfig, rider: Rider, rivals: RivalView[], time: number, dt: number) {
    const pal = track.palette;
    const horizon = H * 0.34;

    // ---- sky ----
    const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.4);
    sky.addColorStop(0, pal.skyTop); sky.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizon + 2);
    if (track.night) {
      ctx.fillStyle = '#fff';
      for (const st of this.stars) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + st.x * 40); ctx.fillRect(st.x * W, st.y * H, st.r, st.r); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#f5f3ce'; ctx.beginPath(); ctx.arc(W * 0.66, H * 0.1, 22, 0, 7); ctx.fill();
      ctx.fillStyle = pal.skyTop; ctx.beginPath(); ctx.arc(W * 0.66 + 10, H * 0.085, 18, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(W * 0.66, H * 0.09, 26, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 0.31 + time * 0.004) % 1.2 - 0.1) * W, cy = H * (0.07 + i * 0.05);
        ctx.beginPath(); ctx.ellipse(cx, cy, 44, 13, 0, 0, 7); ctx.ellipse(cx + 32, cy + 3, 34, 11, 0, 0, 7); ctx.fill();
      }
    }
    this.mountains(ctx, W, horizon, pal, rider.z, track.night);

    // ---- snowfield ----
    const snow = ctx.createLinearGradient(0, horizon, 0, H);
    snow.addColorStop(0, pal.snowShadow); snow.addColorStop(0.25, pal.snow); snow.addColorStop(1, pal.snow);
    ctx.fillStyle = snow;
    ctx.beginPath(); ctx.moveTo(0, horizon); ctx.lineTo(W, horizon); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();

    // distant treeline silhouettes just below horizon
    ctx.fillStyle = track.night ? '#0d0830' : '#7fa8cc';
    for (let i = 0; i < 26; i++) {
      const x = i * (W / 25) + ((i * 37) % 13);
      const hgt = 10 + (i % 4) * 5;
      ctx.beginPath(); ctx.moveTo(x - 9, horizon + 4); ctx.lineTo(x, horizon + 4 - hgt); ctx.lineTo(x + 9, horizon + 4); ctx.fill();
    }

    // ---- track ribbon ----
    const bl = this.project(W, H, 0, -track.halfWidth, track.halfWidth);
    const br = this.project(W, H, 0, track.halfWidth, track.halfWidth);
    const tl = this.project(W, H, VIEW, -track.halfWidth, track.halfWidth);
    const tr = this.project(W, H, VIEW, track.halfWidth, track.halfWidth);
    ctx.beginPath(); ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y); ctx.closePath();
    ctx.fillStyle = track.night ? '#8fa3e8' : '#eaf5ff'; ctx.fill();
    // corduroy stripes
    ctx.strokeStyle = track.night ? 'rgba(90,110,200,.35)' : 'rgba(160,195,230,.5)';
    ctx.lineWidth = 1.5;
    for (const f of [-0.6, -0.3, 0, 0.3, 0.6]) {
      const a = this.project(W, H, 0, f * track.halfWidth, track.halfWidth);
      const b = this.project(W, H, VIEW, f * track.halfWidth, track.halfWidth);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // edges
    ctx.strokeStyle = pal.trackEdge; ctx.lineWidth = Math.max(2, W * 0.004);
    if (track.night) { ctx.shadowColor = pal.accent; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.moveTo(tl.x, tl.y); ctx.lineTo(bl.x, bl.y); ctx.moveTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.stroke();
    ctx.shadowBlur = 0;

    const camZ = rider.z - CAM_BACK;
    this.drawSurfaceFeatures(ctx, W, H, track, rider, camZ, time);
    this.drawObjects(ctx, W, H, track, rider, rivals, camZ);
    this.drawPlayer(ctx, W, H, track, rider, dt);

    // speed streaks when boosting / tucked fast
    if (rider.boosting || rider.speed > track.maxSpeed * 1.05) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const y = ((time * (900 + i * 70) + i * 137) % H);
        const side = i % 2 ? 30 + (i * 53) % (W * 0.12) : W - 30 - (i * 53) % (W * 0.12);
        ctx.beginPath(); ctx.moveTo(side, y); ctx.lineTo(side, y + 34 + (i % 3) * 16); ctx.stroke();
      }
    }
    if (track.night) { // headlamp glow around the rider
      const p = this.project(W, H, CAM_BACK, rider.x, track.halfWidth);
      const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, W * 0.32);
      g.addColorStop(0, 'rgba(190,230,255,.28)'); g.addColorStop(1, 'rgba(190,230,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, horizon, W, H - horizon);
    }
  }

  private mountains(ctx: CanvasRenderingContext2D, W: number, horizon: number, pal: TrackConfig['palette'], z: number, night: boolean) {
    const layers = [
      { color: pal.far, base: horizon, amp: 52, par: 0.012, step: 150 },
      { color: pal.mid, base: horizon, amp: 34, par: 0.03, step: 110 },
      { color: pal.near, base: horizon + 4, amp: 18, par: 0.06, step: 80 },
    ];
    for (const L of layers) {
      ctx.fillStyle = L.color;
      ctx.beginPath(); ctx.moveTo(-4, horizon + 6);
      const off = (z * L.par) % L.step;
      for (let x = -L.step + off * -1; x < W + L.step; x += L.step) {
        const peakX = x + L.step * 0.5;
        ctx.lineTo(peakX, L.base - L.amp * (0.7 + ((Math.round(x / L.step) % 3 + 3) % 3) * 0.22));
        ctx.lineTo(x + L.step, L.base);
      }
      ctx.lineTo(W + 4, horizon + 6); ctx.closePath(); ctx.fill();
      if (!night) { ctx.fillStyle = 'rgba(255,255,255,.75)'; }
    }
  }

  private quad(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], fill: string) {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fill();
  }

  private drawSurfaceFeatures(ctx: CanvasRenderingContext2D, W: number, H: number, track: TrackConfig, rider: Rider, camZ: number, time: number) {
    const P = (z: number, x: number) => this.project(W, H, z - camZ, x, track.halfWidth);
    // boost pads
    for (const pad of track.boostPads) {
      if (pad.z + pad.length < camZ || pad.z > camZ + VIEW) continue;
      const a = P(pad.z, pad.x - pad.width / 2), b = P(pad.z, pad.x + pad.width / 2);
      const c = P(pad.z + pad.length, pad.x + pad.width / 2), d = P(pad.z + pad.length, pad.x - pad.width / 2);
      ctx.save();
      if (track.night) { ctx.shadowColor = track.palette.accent; ctx.shadowBlur = 16; }
      this.quad(ctx, [d, c, b, a], track.night ? 'rgba(0,229,255,.5)' : 'rgba(46,163,255,.45)');
      ctx.restore();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, a.unit * 0.16);
      for (let i = 0; i < 3; i++) {
        const f = (i / 3 + (time * 0.7) % 0.33);
        const z1 = pad.z + pad.length * f, z2 = z1 + pad.length * 0.16;
        if (z2 > pad.z + pad.length) continue;
        const p1 = P(z2, pad.x - pad.width * 0.32), p2 = P(z2, pad.x), p3 = P(z2, pad.x + pad.width * 0.32);
        const q1 = P(z1, pad.x - pad.width * 0.32), q3 = P(z1, pad.x + pad.width * 0.32);
        ctx.beginPath(); ctx.moveTo(q1.x, q1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(q3.x, q3.y); ctx.stroke();
        void p1; void p3;
      }
    }
    // ramps / kickers
    for (const ramp of track.ramps) {
      if (ramp.z < camZ - 5 || ramp.z > camZ + VIEW) continue;
      const f = P(ramp.z + 7, ramp.x - ramp.width / 2), g = P(ramp.z + 7, ramp.x + ramp.width / 2);
      const a = P(ramp.z, ramp.x - ramp.width / 2), b = P(ramp.z, ramp.x + ramp.width / 2);
      const lift = Math.max(2, a.unit * 1.1);
      const wood = track.night ? '#3d2c63' : '#a06a35';
      const woodTop = track.night ? '#6a4bd8' : '#c98a4b';
      const fl = { x: f.x, y: f.y - lift }, gl = { x: g.x, y: g.y - lift };
      // sloping top surface: ground level at the near edge, raised lip at the far edge
      this.quad(ctx, [a, b, gl, fl], woodTop);
      // side cheeks + back face of the lip
      this.quad(ctx, [a, fl, f], wood);
      this.quad(ctx, [b, g, gl], wood);
      this.quad(ctx, [fl, gl, g, f], wood);
      ctx.fillStyle = track.night ? track.palette.accent : '#8a5427';
      ctx.fillRect(fl.x, fl.y - Math.max(2, a.unit * 0.18), gl.x - fl.x, Math.max(2, a.unit * 0.18));
      if (track.night) { ctx.fillStyle = track.palette.accent2; ctx.fillRect(fl.x, fl.y - 2, gl.x - fl.x, 2); }
    }
    // finish line
    const fz = track.length;
    if (fz > camZ - 10 && fz < camZ + VIEW) {
      const a = P(fz, -track.halfWidth), b = P(fz, track.halfWidth);
      const c = P(fz + 5, track.halfWidth), d = P(fz + 5, -track.halfWidth);
      const cells = 14;
      for (let i = 0; i < cells; i++) {
        const x0 = -track.halfWidth + (2 * track.halfWidth * i) / cells;
        const x1 = -track.halfWidth + (2 * track.halfWidth * (i + 1)) / cells;
        this.quad(ctx, [P(fz, x0), P(fz, x1), P(fz + 5, x1), P(fz + 5, x0)], i % 2 ? '#111' : '#fff');
      }
      void a; void b; void c; void d;
      // finish arch poles
      for (const sx of [-1, 1]) {
        const base = P(fz, sx * (track.halfWidth + 1));
        ctx.fillStyle = '#222'; ctx.fillRect(base.x - 3, base.y - base.unit * 7, 6, base.unit * 7);
      }
      const topL = P(fz, -track.halfWidth - 1), topR = P(fz, track.halfWidth + 1);
      ctx.fillStyle = track.night ? track.palette.accent2 : '#e23b3b';
      ctx.fillRect(topL.x, topL.y - topL.unit * 7, topR.x - topL.x, Math.max(3, topL.unit * 0.9));
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(8, topL.unit * 0.65)}px system-ui`; ctx.textAlign = 'center';
      ctx.fillText('FINISH', (topL.x + topR.x) / 2, topL.y - topL.unit * 7 + Math.max(3, topL.unit * 0.65));
    }
    // start line
    if (rider.z < 30) {
      const a = P(0, -track.halfWidth), b = P(0, track.halfWidth);
      ctx.strokeStyle = 'rgba(30,90,200,.8)'; ctx.lineWidth = Math.max(2, a.unit * 0.3);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }

  private drawObjects(ctx: CanvasRenderingContext2D, W: number, H: number, track: TrackConfig, rider: Rider, rivals: RivalView[], camZ: number) {
    interface Item { z: number; draw(): void; }
    const items: Item[] = [];
    const P = (z: number, x: number) => this.project(W, H, z - camZ, x, track.halfWidth);

    for (const f of track.features) {
      if (f.z < camZ - 6 || f.z > camZ + VIEW) continue;
      items.push({ z: f.z, draw: () => this.drawFeature(ctx, W, H, track, P(f.z, f.x), f.kind, f.size, f.hazard) });
    }
    for (const rv of rivals) {
      if (rv.z < camZ - 4 || rv.z > camZ + VIEW) continue;
      items.push({ z: rv.z, draw: () => {
        const p = P(rv.z, rv.x);
        this.shadow(ctx, p.x, p.y, p.unit * 1.1);
        this.boarder(ctx, p.x, p.y, p.unit, rv.color, 0, false, false, 0, 0, false);
        ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(9, p.unit * 0.5)}px system-ui`; ctx.textAlign = 'center';
        ctx.fillText(rv.name, p.x, p.y - p.unit * 4.4);
      }});
    }
    items.sort((a, b) => b.z - a.z);
    for (const it of items) it.draw();
    void rider;
  }

  private shadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    ctx.fillStyle = 'rgba(40,70,120,.35)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.38, 0, 0, 7); ctx.fill();
  }

  private drawFeature(ctx: CanvasRenderingContext2D, W: number, H: number, track: TrackConfig, p: { x: number; y: number; unit: number }, kind: string, size: number, hazard: boolean) {
    const u = p.unit * size;
    void W; void H;
    this.shadow(ctx, p.x, p.y, u * (kind === 'tree' ? 0.9 : 1.2));
    if (kind === 'tree') {
      const trunkH = u * 0.9, crownH = u * 3.4;
      ctx.fillStyle = '#6b4630'; ctx.fillRect(p.x - u * 0.14, p.y - trunkH, u * 0.28, trunkH);
      const greens = track.night ? ['#123f38', '#176054', '#1d7a68'] : ['#1e6b46', '#278557', '#33a06a'];
      for (let i = 0; i < 3; i++) {
        const w2 = u * (1.7 - i * 0.42), yBase = p.y - trunkH - crownH * i * 0.26, yTop = yBase - crownH * 0.52;
        ctx.fillStyle = greens[i];
        ctx.beginPath(); ctx.moveTo(p.x - w2, yBase); ctx.lineTo(p.x, yTop); ctx.lineTo(p.x + w2, yBase); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.beginPath(); ctx.moveTo(p.x - w2 * 0.34, yTop + crownH * 0.22); ctx.lineTo(p.x, yTop); ctx.lineTo(p.x + w2 * 0.34, yTop + crownH * 0.22); ctx.closePath(); ctx.fill();
      }
    } else if (kind === 'rock') {
      ctx.fillStyle = track.night ? '#4b5a8a' : '#8b98a8';
      ctx.beginPath();
      ctx.moveTo(p.x - u * 1.3, p.y); ctx.lineTo(p.x - u * 0.7, p.y - u * 1.1);
      ctx.lineTo(p.x + u * 0.2, p.y - u * 1.5); ctx.lineTo(p.x + u * 1.2, p.y - u * 0.7);
      ctx.lineTo(p.x + u * 1.3, p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath(); ctx.moveTo(p.x - u * 0.7, p.y - u * 1.1); ctx.lineTo(p.x + u * 0.2, p.y - u * 1.5); ctx.lineTo(p.x + u * 0.5, p.y - u * 0.8); ctx.closePath(); ctx.fill();
    } else if (kind === 'rail') {
      ctx.strokeStyle = '#c7d2e0'; ctx.lineWidth = Math.max(1.5, u * 0.16);
      ctx.beginPath(); ctx.moveTo(p.x - u * 2.6, p.y - u * 1.15); ctx.lineTo(p.x + u * 2.6, p.y - u * 1.15); ctx.stroke();
      ctx.lineWidth = Math.max(1, u * 0.2);
      for (const fx of [-2.2, 0, 2.2]) { ctx.beginPath(); ctx.moveTo(p.x + fx * u, p.y); ctx.lineTo(p.x + fx * u, p.y - u * 1.15); ctx.stroke(); }
      ctx.fillStyle = track.palette.accent2;
      ctx.fillRect(p.x - u * 2.6, p.y - u * 1.32, u * 5.2, Math.max(1.5, u * 0.15));
    } else { // gate pole + flag
      ctx.fillStyle = '#dfe7f2'; ctx.fillRect(p.x - u * 0.09, p.y - u * 2.4, u * 0.18, u * 2.4);
      ctx.fillStyle = track.palette.trackEdge;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - u * 2.4); ctx.lineTo(p.x + u * 1.1, p.y - u * 2.05); ctx.lineTo(p.x, p.y - u * 1.7); ctx.closePath(); ctx.fill();
    }
    if (hazard && kind === 'rock') { /* hazards already visible as solid objects */ }
  }

  /** Stylised boarder seen from behind. unit ≈ px per metre. */
  private boarder(ctx: CanvasRenderingContext2D, x: number, y: number, unit: number, color: string, carve: number, tuck: boolean, grabbing: boolean, yaw: number, flip: number, wipeout: boolean) {
    const u = unit;
    ctx.save();
    ctx.translate(x, y);
    if (wipeout) ctx.rotate(1.25);
    else if (Math.abs(flip) > 0.01) ctx.rotate(flip);
    const squash = Math.max(0.18, Math.abs(Math.cos(yaw)));
    ctx.scale(squash, 1);
    // board
    ctx.save();
    ctx.rotate(carve * 0.28 + (flip !== 0 ? 0 : 0));
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, u * 1.05, u * 0.22, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.ellipse(0, -u * 0.05, u * 0.8, u * 0.1, 0, 0, 7); ctx.fill();
    ctx.restore();
    const crouch = tuck || grabbing ? 0.55 : 0.95;
    const hipY = -u * 1.15 * crouch, shoulderY = hipY - u * 1.25 * crouch;
    const lean = carve * u * 0.5;
    // legs
    ctx.strokeStyle = '#22283a'; ctx.lineWidth = u * 0.34; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-u * 0.45, -u * 0.1); ctx.lineTo(-u * 0.55 + lean * 0.4, hipY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(u * 0.45, -u * 0.1); ctx.lineTo(u * 0.55 + lean * 0.4, hipY); ctx.stroke();
    // torso (jacket)
    ctx.strokeStyle = color; ctx.lineWidth = u * 0.62;
    ctx.beginPath(); ctx.moveTo(lean * 0.4, hipY); ctx.lineTo(lean, shoulderY); ctx.stroke();
    // arms
    ctx.lineWidth = u * 0.26;
    const armSwing = carve * u * 0.7;
    if (grabbing) {
      ctx.strokeStyle = color;
      ctx.beginPath(); ctx.moveTo(lean, shoulderY); ctx.lineTo(u * 0.5, -u * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lean, shoulderY); ctx.lineTo(-u * 1.3 - armSwing * 0.4, shoulderY + u * 0.7); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(lean, shoulderY); ctx.lineTo(-u * 1.25 - armSwing, shoulderY + u * 0.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lean, shoulderY); ctx.lineTo(u * 1.25 - armSwing, shoulderY + u * 0.75); ctx.stroke();
    }
    // head + helmet
    ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(lean, shoulderY - u * 0.42, u * 0.34, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(lean, shoulderY - u * 0.52, u * 0.37, Math.PI, 0); ctx.fill();
    ctx.fillStyle = color; ctx.fillRect(lean - u * 0.37, shoulderY - u * 0.58, u * 0.74, u * 0.12);
    if (tuck) { // aerodynamic tuck: head down
      ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(lean + u * 0.15, shoulderY - u * 0.18, u * 0.32, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, W: number, H: number, track: TrackConfig, rider: Rider, dt: number) {
    const p = this.project(W, H, CAM_BACK, rider.x, track.halfWidth);
    const groundY = p.y;
    const airPx = rider.y * p.unit * 1.35;
    // shadow stays on the snow and shrinks/fades with height
    ctx.save();
    ctx.globalAlpha = Math.max(0.1, 0.4 - rider.y * 0.03);
    ctx.fillStyle = '#2c4a72';
    ctx.beginPath(); ctx.ellipse(p.x, groundY, p.unit * 1.3 * Math.max(0.4, 1 - rider.y * 0.05), p.unit * 0.42, 0, 0, 7); ctx.fill();
    ctx.restore();

    // snow spray while carving on the ground
    this.sprayAcc += dt;
    if (!rider.airborne && rider.wipeout <= 0 && rider.speed > 6 && this.sprayAcc > 0.016) {
      this.sprayAcc = 0;
      const n = Math.abs(rider.carve) > 0.25 || rider.boosting ? 3 : 1;
      for (let i = 0; i < n; i++) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * p.unit * 1.6, y: groundY,
          vx: -rider.carve * 160 + (Math.random() - 0.5) * 130,
          vy: -Math.random() * 150 - 30,
          life: 0, max: 0.35 + Math.random() * 0.3, size: 1.5 + Math.random() * 2.5,
        });
      }
      if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
    }
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    for (const pt of this.particles) {
      pt.life += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 520 * dt;
      ctx.globalAlpha = Math.max(0, 1 - pt.life / pt.max);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter(pt => pt.life < pt.max);

    const unit = Math.min(W, H) * 0.02 + p.unit * 1.05; // keep the rider readable at any aspect
    this.boarder(ctx, p.x, groundY - airPx, unit, '#ff7a1a', rider.carve,
      rider.tucking,
      rider.grabbing, rider.yaw, rider.flip,
      rider.wipeout > 0);
    // boost flame-ish trail
    if (rider.boosting && !rider.airborne) {
      ctx.fillStyle = track.night ? 'rgba(0,229,255,.8)' : 'rgba(255,150,30,.8)';
      ctx.beginPath();
      ctx.ellipse(p.x, groundY - airPx + unit * 0.12, unit * 0.7, unit * 0.3, 0, 0, 7); ctx.fill();
    }
    void dt;
  }
}
