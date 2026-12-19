/**
 * Isometric orthographic camera that follows the player (brief §5.6).
 * Camera sits toward +x/+z and looks toward -x/-z, so:
 *   screen up    = world (-1, -1) / √2
 *   screen right = world ( 1, -1) / √2
 */
import * as THREE from 'three';
import type { Vec2 } from '../../shared/events';

const OFFSET = new THREE.Vector3(1, 1.2, 1).normalize().multiplyScalar(60);

export const SCREEN_UP: Vec2 = { x: -Math.SQRT1_2, z: -Math.SQRT1_2 };
export const SCREEN_RIGHT: Vec2 = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };

export class CameraRig {
  readonly camera: THREE.OrthographicCamera;
  private target = new THREE.Vector3();
  private halfHeight = 7.5;
  private targetHalfHeight = 7.5;

  constructor(start: Vec2) {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
    this.target.set(start.x, 0, start.z);
    this.place();
  }

  zoom(deltaY: number) {
    this.targetHalfHeight = THREE.MathUtils.clamp(this.targetHalfHeight * (1 + deltaY * 0.001), 5, 11);
  }

  resize(w: number, h: number) {
    const aspect = w / h;
    this.camera.left = -this.halfHeight * aspect;
    this.camera.right = this.halfHeight * aspect;
    this.camera.top = this.halfHeight;
    this.camera.bottom = -this.halfHeight;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, focus: Vec2, velocity: Vec2, viewport: { w: number; h: number }) {
    const lead = 0.35;
    const k = 1 - Math.exp(-4 * dt);
    this.target.x += (focus.x + velocity.x * lead - this.target.x) * k;
    this.target.z += (focus.z + velocity.z * lead - this.target.z) * k;
    this.target.y = 0.8;
    if (Math.abs(this.halfHeight - this.targetHalfHeight) > 0.001) {
      this.halfHeight += (this.targetHalfHeight - this.halfHeight) * (1 - Math.exp(-8 * dt));
      this.resize(viewport.w, viewport.h);
    }
    this.place();
  }

  private place() {
    this.camera.position.copy(this.target).add(OFFSET);
    this.camera.lookAt(this.target);
  }
}
