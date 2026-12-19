/**
 * Keyboard input -> world-space SimInput (camera-relative WASD).
 *   WASD / arrows  move      Shift  sprint      C  crouch (toggle)
 *   E  interact (reserved)   `  debug overlay   P  desktop phone fallback
 */
import type { SimInput } from './sim/simulation';
import { SCREEN_RIGHT, SCREEN_UP } from './render/cameraRig';

export class Input {
  private down = new Set<string>();
  private crouch = false;
  private pressed = new Set<string>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
      if (e.code === 'KeyC') this.crouch = !this.crouch;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backquote'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }

  /** True once per key press. */
  consume(code: string): boolean {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  clearPressed() {
    this.pressed.clear();
  }

  read(): SimInput {
    const k = (c: string) => (this.down.has(c) ? 1 : 0);
    const up = k('KeyW') || k('ArrowUp');
    const down = k('KeyS') || k('ArrowDown');
    const right = k('KeyD') || k('ArrowRight');
    const left = k('KeyA') || k('ArrowLeft');
    const fwd = up - down;
    const side = right - left;
    let x = SCREEN_UP.x * fwd + SCREEN_RIGHT.x * side;
    let z = SCREEN_UP.z * fwd + SCREEN_RIGHT.z * side;
    const len = Math.hypot(x, z);
    if (len > 0) {
      x /= len;
      z /= len;
    }
    const sprint = this.down.has('ShiftLeft') || this.down.has('ShiftRight');
    if (sprint && len > 0) this.crouch = false;
    return { move: { x, z }, sprint, crouch: this.crouch };
  }
}
