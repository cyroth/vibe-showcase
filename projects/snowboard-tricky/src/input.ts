import { emptyInput, type InputState } from './types';

/** Keyboard + touch state. jumpPressed is edge-triggered and consumed by the physics step. */
export class Input {
  state: InputState = emptyInput();
  private touch = emptyInput();
  onPause?: () => void; onMute?: () => void; onRestart?: () => void;

  constructor() {
    addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      const s = this.state;
      switch (e.code) {
        case 'KeyA': case 'ArrowLeft': s.left = true; break;
        case 'KeyD': case 'ArrowRight': s.right = true; break;
        case 'KeyW': case 'ShiftLeft': case 'ShiftRight': s.tuck = true; break;
        case 'ArrowUp': s.tuck = true; s.flip = true; break; // ↑ = tuck on ground, flip in air
        case 'Space': if (!e.repeat) s.jumpPressed = true; break;
        case 'KeyJ': s.spinLeft = true; break;
        case 'KeyL': s.spinRight = true; break;
        case 'KeyK': case 'ArrowDown': s.grab = true; break;
        case 'KeyP': case 'Escape': this.onPause?.(); break;
        case 'KeyM': this.onMute?.(); break;
        case 'KeyR': this.onRestart?.(); break;
      }
    });
    addEventListener('keyup', (e) => {
      const s = this.state;
      switch (e.code) {
        case 'KeyA': case 'ArrowLeft': s.left = false; break;
        case 'KeyD': case 'ArrowRight': s.right = false; break;
        case 'KeyW': case 'ShiftLeft': case 'ShiftRight': s.tuck = false; break;
        case 'ArrowUp': s.tuck = false; s.flip = false; break;
        case 'KeyJ': s.spinLeft = false; break;
        case 'KeyL': s.spinRight = false; break;
        case 'KeyK': case 'ArrowDown': s.grab = false; break;
      }
    });
    // Touch buttons (pointer events so mouse works too).
    document.querySelectorAll<HTMLElement>('#touch button').forEach((btn) => {
      const k = btn.dataset.k!;
      const on = (e: Event) => {
        e.preventDefault();
        if (k === 'jump') this.touch.jumpPressed = true;
        else if (k === 'left') this.touch.left = true;
        else if (k === 'right') this.touch.right = true;
        else if (k === 'tuck') this.touch.tuck = true;
        else if (k === 'grab') this.touch.grab = true;
        else if (k === 'spin') this.touch.spinRight = true;
      };
      const off = (e: Event) => {
        e.preventDefault();
        if (k === 'left') this.touch.left = false;
        else if (k === 'right') this.touch.right = false;
        else if (k === 'tuck') this.touch.tuck = false;
        else if (k === 'grab') this.touch.grab = false;
        else if (k === 'spin') this.touch.spinRight = false;
      };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointerleave', off);
      btn.addEventListener('pointercancel', off);
    });
  }

  /** Merge keyboard + touch; arrow-key flip only counts while airborne (handled by rider). */
  snapshot(): InputState {
    const a = this.state, b = this.touch;
    const out: InputState = {
      left: a.left || b.left, right: a.right || b.right,
      tuck: a.tuck || b.tuck, jumpPressed: a.jumpPressed || b.jumpPressed,
      spinLeft: a.spinLeft, spinRight: a.spinRight || b.spinRight,
      grab: a.grab || b.grab, flip: a.flip,
    };
    a.jumpPressed = false; b.jumpPressed = false;
    return out;
  }
}
