import type { SimInput } from './sim/simulation';
import type { CameraRig } from './render/cameraRig';

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private stance = 'stand';
  private right = false;
  private unlockedLook = false;
  sensitivity = 1;
  invert = false;
  wheel = 0;
  enabled = false;
  constructor(
    private canvas: HTMLCanvasElement,
    private rig: CameraRig,
  ) {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || e.repeat || e.target instanceof HTMLInputElement) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (e.code === 'KeyC') this.stance = this.stance === 'crouch' ? 'stand' : 'crouch';
      if (e.code === 'KeyZ') this.stance = this.stance === 'prone' ? 'stand' : 'prone';
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    // Browsers that deny pointer lock (embedded or accessibility mode) still allow relative look over the canvas.
    document.addEventListener('pointerlockerror', () => {
      this.unlockedLook = true;
    });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement) this.clear();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.enabled) this.wheel = Math.sign(e.deltaY);
      },
      { passive: true },
    );
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!document.pointerLockElement && !this.unlockedLook) {
        this.lock();
        return;
      }
      if (e.button === 0) this.pressed.add('use');
      if (e.button === 1) this.pressed.add('KeyT');
      if (e.button === 2) this.right = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.right = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas && !(this.unlockedLook && e.target === canvas && this.enabled)) return;
      if (!this.enabled) return;
      const sensitivity = this.sensitivity * (this.right ? 0.00155 : 0.003);
      rig.yaw += e.movementX * sensitivity;
      rig.pitch = Math.max(-1.15, Math.min(1.1, rig.pitch - e.movementY * sensitivity * (this.invert ? -1 : 1)));
    });
  }
  lock() {
    if (!this.canvas.requestPointerLock) {
      this.unlockedLook = true;
      return;
    }
    void this.canvas.requestPointerLock()?.catch(() => {
      this.unlockedLook = true;
    });
  }
  reset() {
    this.stance = 'stand';
    this.clear();
    this.rig.pitch = -0.13;
    this.rig.yaw = -Math.PI / 2;
  }
  clear() {
    this.wheel = 0;
    this.keys.clear();
    this.pressed.clear();
    this.right = false;
  }
  down(code: string) {
    return this.keys.has(code);
  }
  consume(code: string) {
    return this.pressed.delete(code);
  }
  read(): SimInput {
    const forward = Number(this.down('KeyW')) - Number(this.down('KeyS'));
    const right = Number(this.down('KeyD')) - Number(this.down('KeyA'));
    const c = Math.cos(this.rig.yaw),
      s = Math.sin(this.rig.yaw);
    return {
      move: { x: c * forward - s * right, z: s * forward + c * right },
      sprint: this.down('ShiftLeft') || this.down('ShiftRight'),
      crouch: this.stance === 'crouch',
      prone: this.stance === 'prone',
      aiming: this.right,
      yaw: this.rig.yaw,
      pitch: this.rig.pitch,
    };
  }
}
