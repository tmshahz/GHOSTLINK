/**
 * Close-up procedural characters. Origin between the feet, facing +X.
 * Joint layout matches the placeholder so the game can keep attaching to the same names.
 */
import * as THREE from 'three';
import type { CharacterKind, CharacterRig, HeldItem, PoseName } from './index';
import {
  PALETTE,
  boxGeo,
  collectDispose,
  cylGeo,
  emissive,
  mesh,
  sphGeo,
  std,
} from './cache';
import { createHeldItem } from './items';
import { applyMap, fabricTexture } from './textures';

interface Look {
  height: number;
  bulk: number;
  cloth: THREE.MeshStandardMaterial;
  clothDark: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
}

const POSE_BLEND = 14;

/** Scratch pose: every driven channel. Reused every frame, never reallocated. */
class PoseBuf {
  hipsY = 0.95;
  hipsRX = 0;
  hipsRY = 0;
  hipsRZ = 0;
  spineRX = 0;
  spineRY = 0;
  spineRZ = 0;
  headRX = 0;
  headRY = 0;
  headRZ = 0;
  armLRX = 0.08;
  armLRY = 0;
  armLRZ = 0.08;
  armRRX = -0.08;
  armRRY = 0;
  armRRZ = 0.08;
  foreLRZ = 0.12;
  foreRRZ = 0.12;
  handLRX = 0;
  handRRX = 0;
  legLRX = 0;
  legLRZ = 0;
  legRRX = 0;
  legRRZ = 0;
  shinLRZ = 0.04;
  shinRRZ = 0.04;
  eye = 1.65;

  copyFrom(o: PoseBuf) {
    this.hipsY = o.hipsY;
    this.hipsRX = o.hipsRX;
    this.hipsRY = o.hipsRY;
    this.hipsRZ = o.hipsRZ;
    this.spineRX = o.spineRX;
    this.spineRY = o.spineRY;
    this.spineRZ = o.spineRZ;
    this.headRX = o.headRX;
    this.headRY = o.headRY;
    this.headRZ = o.headRZ;
    this.armLRX = o.armLRX;
    this.armLRY = o.armLRY;
    this.armLRZ = o.armLRZ;
    this.armRRX = o.armRRX;
    this.armRRY = o.armRRY;
    this.armRRZ = o.armRRZ;
    this.foreLRZ = o.foreLRZ;
    this.foreRRZ = o.foreRRZ;
    this.handLRX = o.handLRX;
    this.handRRX = o.handRRX;
    this.legLRX = o.legLRX;
    this.legLRZ = o.legLRZ;
    this.legRRX = o.legRRX;
    this.legRRZ = o.legRRZ;
    this.shinLRZ = o.shinLRZ;
    this.shinRRZ = o.shinRRZ;
    this.eye = o.eye;
  }

  lerp(target: PoseBuf, a: number) {
    this.hipsY += (target.hipsY - this.hipsY) * a;
    this.hipsRX += (target.hipsRX - this.hipsRX) * a;
    this.hipsRY += (target.hipsRY - this.hipsRY) * a;
    this.hipsRZ += (target.hipsRZ - this.hipsRZ) * a;
    this.spineRX += (target.spineRX - this.spineRX) * a;
    this.spineRY += (target.spineRY - this.spineRY) * a;
    this.spineRZ += (target.spineRZ - this.spineRZ) * a;
    this.headRX += (target.headRX - this.headRX) * a;
    this.headRY += (target.headRY - this.headRY) * a;
    this.headRZ += (target.headRZ - this.headRZ) * a;
    this.armLRX += (target.armLRX - this.armLRX) * a;
    this.armLRY += (target.armLRY - this.armLRY) * a;
    this.armLRZ += (target.armLRZ - this.armLRZ) * a;
    this.armRRX += (target.armRRX - this.armRRX) * a;
    this.armRRY += (target.armRRY - this.armRRY) * a;
    this.armRRZ += (target.armRRZ - this.armRRZ) * a;
    this.foreLRZ += (target.foreLRZ - this.foreLRZ) * a;
    this.foreRRZ += (target.foreRRZ - this.foreRRZ) * a;
    this.handLRX += (target.handLRX - this.handLRX) * a;
    this.handRRX += (target.handRRX - this.handRRX) * a;
    this.legLRX += (target.legLRX - this.legLRX) * a;
    this.legLRZ += (target.legLRZ - this.legLRZ) * a;
    this.legRRX += (target.legRRX - this.legRRX) * a;
    this.legRRZ += (target.legRRZ - this.legRRZ) * a;
    this.shinLRZ += (target.shinLRZ - this.shinLRZ) * a;
    this.shinRRZ += (target.shinRRZ - this.shinRRZ) * a;
    this.eye += (target.eye - this.eye) * a;
  }
}

function joint(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function lookFor(kind: CharacterKind): Look {
  const boot = std('boot', PALETTE.rubber, 0.7, 0.12);
  const skin = std(kind === 'prisoner' ? 'skin-tired' : 'skin', kind === 'prisoner' ? PALETTE.skinTired : PALETTE.skin, 0.62, 0.04);
  switch (kind) {
    case 'operative': {
      const cloth = std('op-cloth', PALETTE.operativeCloth, 0.84, 0.08);
      applyMap(cloth, fabricTexture('op', PALETTE.operativeCloth));
      return {
        height: 1.78,
        bulk: 1,
        cloth,
        clothDark: std('op-dark', 0x2a333c, 0.8, 0.1),
        pants: std('op-pants', 0x2c343c, 0.86, 0.06),
        skin,
        accent: emissive('ghost', PALETTE.ghost, 1.35),
        boot,
      };
    }
    case 'guard': {
      const cloth = std('gd-cloth', PALETTE.guard, 0.8, 0.08);
      applyMap(cloth, fabricTexture('gd', PALETTE.guard));
      return {
        height: 1.8,
        bulk: 1.02,
        cloth,
        clothDark: std('gd-dark', PALETTE.guardDark, 0.82, 0.1),
        pants: std('gd-pants', 0x4a5560, 0.84, 0.06),
        skin,
        accent: emissive('hostile', PALETTE.hostile, 1.1),
        boot,
      };
    }
    case 'guard-heavy': {
      const cloth = std('hv-cloth', PALETTE.heavy, 0.78, 0.14);
      applyMap(cloth, fabricTexture('hv', PALETTE.heavy));
      return {
        height: 1.88,
        bulk: 1.22,
        cloth,
        clothDark: std('hv-dark', 0x343e48, 0.7, 0.22),
        pants: std('hv-pants', 0x3a444e, 0.8, 0.1),
        skin,
        accent: emissive('hostile', PALETTE.hostile, 1.1),
        boot,
      };
    }
    case 'colonel': {
      const cloth = std('col-cloth', PALETTE.colonel, 0.76, 0.08);
      applyMap(cloth, fabricTexture('col', PALETTE.colonel));
      return {
        height: 1.82,
        bulk: 0.98,
        cloth,
        clothDark: std('col-dark', 0x343c2c, 0.74, 0.1),
        pants: std('col-pants', 0x3a4434, 0.8, 0.06),
        skin,
        accent: emissive('amber', PALETTE.amber, 0.9),
        boot: std('col-boot', 0x1a1612, 0.55, 0.2),
      };
    }
    case 'prisoner': {
      const cloth = std('pr-cloth', PALETTE.prisoner, 0.9, 0.04);
      applyMap(cloth, fabricTexture('pr', PALETTE.prisoner));
      return {
        height: 1.66,
        bulk: 0.9,
        cloth,
        clothDark: std('pr-dark', 0x6a5a4c, 0.88, 0.04),
        pants: std('pr-pants', 0x555c64, 0.88, 0.04),
        skin,
        accent: std('pr-accent', 0x5a4a3c, 0.9, 0.02),
        boot: std('pr-shoe', 0x2a2420, 0.8, 0.05),
      };
    }
  }
}

function addLimb(
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
) {
  parent.add(mesh(boxGeo(), mat, w, h, d, 0, -h / 2, 0));
}

function dressHead(kind: CharacterKind, head: THREE.Object3D, look: Look) {
  const neck = mesh(boxGeo(), look.skin, 0.08, 0.08, 0.08, 0.01, 0.0, 0);
  const skull = mesh(boxGeo(), look.skin, 0.18, 0.2, 0.18, 0.02, 0.14, 0);
  head.add(neck, skull);
  const jaw = mesh(boxGeo(), look.skin, 0.12, 0.07, 0.14, 0.06, 0.05, 0);
  head.add(jaw);

  if (kind !== 'prisoner' && kind !== 'operative') {
    const eyeL = mesh(boxGeo(), std('eye', 0x1a1410, 0.4, 0.1), 0.03, 0.018, 0.04, 0.1, 0.14, -0.04);
    const eyeR = mesh(boxGeo(), std('eye', 0x1a1410, 0.4, 0.1), 0.03, 0.018, 0.04, 0.1, 0.14, 0.04);
    head.add(eyeL, eyeR);
  }

  if (kind === 'operative') {
    const hood = mesh(boxGeo(), look.clothDark, 0.22, 0.16, 0.22, 0.0, 0.2, 0);
    const visor = mesh(boxGeo(), look.accent, 0.04, 0.04, 0.18, 0.12, 0.15, 0);
    const brow = mesh(boxGeo(), look.clothDark, 0.06, 0.04, 0.2, 0.1, 0.19, 0);
    const mask = mesh(boxGeo(), look.cloth, 0.08, 0.08, 0.16, 0.1, 0.07, 0);
    head.add(hood, visor, brow, mask);
  } else if (kind === 'guard') {
    const cap = mesh(cylGeo(8), look.clothDark, 0.24, 0.07, 0.24, 0.01, 0.24, 0);
    const brim = mesh(boxGeo(), look.clothDark, 0.12, 0.018, 0.2, 0.12, 0.21, 0);
    const hair = mesh(sphGeo(8, 6), std('hair-short', 0x1c1814, 0.8, 0.04), 0.2, 0.1, 0.2, 0.0, 0.18, 0);
    head.add(hair, cap, brim);
  } else if (kind === 'guard-heavy') {
    const helm = mesh(sphGeo(8, 6), look.clothDark, 0.26, 0.22, 0.26, 0.01, 0.16, 0);
    const visor = mesh(boxGeo(), std('hv-visor', 0x1a2228, 0.2, 0.55), 0.05, 0.06, 0.2, 0.13, 0.14, 0);
    const ridge = mesh(boxGeo(), look.cloth, 0.08, 0.04, 0.22, 0.02, 0.26, 0);
    head.add(helm, visor, ridge);
  } else if (kind === 'colonel') {
    const cap = mesh(cylGeo(8), look.clothDark, 0.23, 0.08, 0.23, 0.0, 0.25, 0);
    const brim = mesh(boxGeo(), look.clothDark, 0.14, 0.016, 0.18, 0.12, 0.21, 0);
    const band = mesh(cylGeo(8), look.accent, 0.235, 0.02, 0.235, 0.0, 0.22, 0);
    const peak = mesh(boxGeo(), look.accent, 0.04, 0.03, 0.04, 0.1, 0.26, 0);
    head.add(cap, brim, band, peak);
  } else {
    const hair = mesh(sphGeo(8, 6), std('hair-pr', 0x3a2e26, 0.85, 0.03), 0.22, 0.16, 0.22, -0.01, 0.16, 0);
    const fall = mesh(boxGeo(), std('hair-pr', 0x3a2e26, 0.85, 0.03), 0.08, 0.22, 0.2, -0.08, 0.04, 0);
    const tired = mesh(boxGeo(), std('eye-tired', 0x3a2a24, 0.5, 0.05), 0.025, 0.012, 0.045, 0.1, 0.13, -0.04);
    const tiredR = mesh(boxGeo(), std('eye-tired', 0x3a2a24, 0.5, 0.05), 0.025, 0.012, 0.045, 0.1, 0.13, 0.04);
    head.add(hair, fall, tired, tiredR);
  }
}

function dressTorso(kind: CharacterKind, hips: THREE.Object3D, spine: THREE.Object3D, look: Look) {
  const b = look.bulk;
  hips.add(mesh(boxGeo(), look.pants, 0.22 * b, 0.16, 0.3 * b, 0, -0.04, 0));
  hips.add(mesh(boxGeo(), look.clothDark, 0.24 * b, 0.05, 0.32 * b, 0, 0.05, 0));
  // Waist: fills the hips-to-spine span (the spine joint sits 0.25 above the hips), so no
  // background shows between belt and jacket. It overlaps the abdomen below, which also
  // reaches under its joint, so leaning (spine rotation) never opens a gap either.
  hips.add(mesh(boxGeo(), look.cloth, 0.19 * b, 0.21, 0.28 * b, 0, 0.165, 0));

  spine.add(mesh(boxGeo(), look.cloth, 0.2 * b, 0.3, 0.3 * b, 0, 0.04, 0));
  spine.add(mesh(boxGeo(), look.cloth, 0.24 * b, 0.28, 0.36 * b, 0.01, 0.32, 0));

  if (kind === 'operative') {
    spine.add(mesh(boxGeo(), look.clothDark, 0.26, 0.3, 0.38, 0.02, 0.3, 0));
    const pack = mesh(boxGeo(), look.clothDark, 0.16, 0.38, 0.3, -0.2, 0.28, 0);
    const strip = mesh(boxGeo(), look.accent, 0.02, 0.28, 0.035, -0.29, 0.28, 0);
    const padL = mesh(boxGeo(), look.clothDark, 0.12, 0.08, 0.14, 0.0, 0.44, -0.22);
    const padR = mesh(boxGeo(), look.clothDark, 0.12, 0.08, 0.14, 0.0, 0.44, 0.22);
    spine.add(pack, strip, padL, padR);
  } else if (kind === 'guard') {
    spine.add(mesh(boxGeo(), look.clothDark, 0.28, 0.32, 0.4, 0.02, 0.3, 0));
    const radio = mesh(boxGeo(), look.clothDark, 0.05, 0.08, 0.04, 0.14, 0.4, -0.16);
    const led = mesh(boxGeo(), look.accent, 0.02, 0.02, 0.02, 0.17, 0.43, -0.16);
    const badge = mesh(boxGeo(), std('gd-badge', 0x6a7380, 0.4, 0.4), 0.02, 0.05, 0.06, 0.15, 0.34, 0.12);
    spine.add(radio, led, badge);
  } else if (kind === 'guard-heavy') {
    spine.add(mesh(boxGeo(), look.clothDark, 0.34, 0.38, 0.5, 0.02, 0.3, 0));
    const plate = mesh(boxGeo(), std('hv-plate', 0x3a444e, 0.45, 0.45), 0.1, 0.28, 0.36, 0.16, 0.3, 0);
    const padL = mesh(boxGeo(), look.clothDark, 0.16, 0.12, 0.18, 0.0, 0.46, -0.28);
    const padR = mesh(boxGeo(), look.clothDark, 0.16, 0.12, 0.18, 0.0, 0.46, 0.28);
    const led = mesh(boxGeo(), look.accent, 0.025, 0.025, 0.025, 0.2, 0.42, -0.16);
    spine.add(plate, padL, padR, led);
  } else if (kind === 'colonel') {
    const coat = mesh(boxGeo(), look.cloth, 0.26, 0.7, 0.38, -0.02, 0.02, 0);
    coat.position.y = 0.05;
    spine.add(coat);
    const lapel = mesh(boxGeo(), look.clothDark, 0.04, 0.36, 0.1, 0.13, 0.28, 0);
    const boardL = mesh(boxGeo(), look.accent, 0.1, 0.03, 0.12, 0.0, 0.46, -0.2);
    const boardR = mesh(boxGeo(), look.accent, 0.1, 0.03, 0.12, 0.0, 0.46, 0.2);
    const tab = mesh(boxGeo(), emissive('col-tab', PALETTE.hostile, 0.7), 0.02, 0.04, 0.03, 0.14, 0.4, -0.08);
    spine.add(lapel, boardL, boardR, tab);
  } else {
    spine.add(mesh(boxGeo(), look.cloth, 0.22, 0.34, 0.32, 0.0, 0.28, 0));
    const collar = mesh(boxGeo(), look.clothDark, 0.16, 0.06, 0.22, 0.04, 0.46, 0);
    spine.add(collar);
  }
}

function dressLimbs(
  kind: CharacterKind,
  look: Look,
  armL: THREE.Object3D,
  armR: THREE.Object3D,
  forearmL: THREE.Object3D,
  forearmR: THREE.Object3D,
  handL: THREE.Object3D,
  handR: THREE.Object3D,
  legL: THREE.Object3D,
  legR: THREE.Object3D,
  shinL: THREE.Object3D,
  shinR: THREE.Object3D,
) {
  const b = look.bulk;
  const armW = 0.11 * b;
  addLimb(armL, look.cloth, armW, 0.3, armW);
  addLimb(armR, look.cloth, armW, 0.3, armW);
  addLimb(forearmL, look.cloth, armW * 0.92, 0.28, armW * 0.92);
  addLimb(forearmR, look.cloth, armW * 0.92, 0.28, armW * 0.92);
  handL.add(mesh(boxGeo(), look.skin, 0.06, 0.09, 0.08, 0.02, -0.04, 0));
  handR.add(mesh(boxGeo(), look.skin, 0.06, 0.09, 0.08, 0.02, -0.04, 0));

  const thigh = 0.13 * b;
  addLimb(legL, look.pants, thigh, 0.45, thigh);
  addLimb(legR, look.pants, thigh, 0.45, thigh);
  addLimb(shinL, look.pants, thigh * 0.92, 0.4, thigh * 0.92);
  addLimb(shinR, look.pants, thigh * 0.92, 0.4, thigh * 0.92);
  shinL.add(mesh(boxGeo(), look.boot, 0.22, 0.1, 0.13 * b, 0.05, -0.42, 0));
  shinR.add(mesh(boxGeo(), look.boot, 0.22, 0.1, 0.13 * b, 0.05, -0.42, 0));

  if (kind === 'operative') {
    const watch = mesh(boxGeo(), look.clothDark, 0.06, 0.05, 0.07, 0.0, -0.22, 0);
    const screen = mesh(boxGeo(), look.accent, 0.02, 0.035, 0.05, 0.035, -0.22, 0);
    forearmL.add(watch, screen);
    const gloveL = mesh(boxGeo(), look.clothDark, 0.055, 0.07, 0.075, 0.01, -0.04, 0);
    const gloveR = mesh(boxGeo(), look.clothDark, 0.055, 0.07, 0.075, 0.01, -0.04, 0);
    handL.add(gloveL);
    handR.add(gloveR);
  }
  if (kind === 'guard-heavy') {
    shinL.add(mesh(boxGeo(), look.clothDark, 0.14, 0.12, 0.14, 0.02, -0.08, 0));
    shinR.add(mesh(boxGeo(), look.clothDark, 0.14, 0.12, 0.14, 0.02, -0.08, 0));
  }
  if (kind === 'colonel') {
    // Coat tails hang from the hips via extra meshes on the legs' parent — added on spine already.
  }
}

function fillPose(out: PoseBuf, name: PoseName, t: number, speed: number, kind: CharacterKind) {
  const spd = Math.max(0, Math.min(1, speed));
  const tired = kind === 'prisoner' ? 1 : 0;
  out.hipsY = 0.95;
  out.hipsRX = 0;
  out.hipsRY = 0;
  out.hipsRZ = 0;
  out.spineRX = 0;
  out.spineRY = 0;
  out.spineRZ = tired ? -0.08 : 0;
  out.headRX = 0;
  out.headRY = 0;
  out.headRZ = tired ? 0.1 : 0;
  out.armLRX = 0.1;
  out.armLRY = 0;
  out.armLRZ = 0.06;
  out.armRRX = -0.1;
  out.armRRY = 0;
  out.armRRZ = 0.06;
  out.foreLRZ = 0.14;
  out.foreRRZ = 0.14;
  out.handLRX = 0;
  out.handRRX = 0;
  out.legLRX = 0.02;
  out.legLRZ = 0;
  out.legRRX = -0.02;
  out.legRRZ = 0;
  out.shinLRZ = 0.05;
  out.shinRRZ = 0.05;
  out.eye = kind === 'prisoner' ? 1.54 : 1.65;

  const walkish = name === 'walk' || name === 'run' || name === 'idle';
  if (walkish) {
    const runAmt = name === 'run' ? 1 : name === 'walk' ? spd : 0;
    const walkAmt = name === 'idle' ? 0 : name === 'run' ? 1 : Math.max(spd, 0.15);
    const freq = 5.4 + runAmt * 3.4;
    const phase = t * freq;
    const s = Math.sin(phase);
    const amp = 0.18 + walkAmt * 0.42 + runAmt * 0.18;
    out.legLRZ = s * amp;
    out.legRRZ = -s * amp;
    out.shinLRZ = Math.max(0.04, -s) * (0.35 + runAmt * 0.25);
    out.shinRRZ = Math.max(0.04, s) * (0.35 + runAmt * 0.25);
    out.armLRZ = -s * amp * 0.75;
    out.armRRZ = s * amp * 0.75;
    out.foreLRZ = 0.2 + Math.max(0, s) * 0.25;
    out.foreRRZ = 0.2 + Math.max(0, -s) * 0.25;
    out.hipsY = 0.95 + Math.abs(Math.cos(phase)) * 0.025 * walkAmt;
    out.spineRZ = (tired ? -0.08 : 0) - runAmt * 0.12 - walkAmt * 0.04;
    out.hipsRY = s * 0.04 * walkAmt;
    if (name === 'idle') {
      const b = Math.sin(t * 1.6);
      out.spineRZ = (tired ? -0.1 : 0) + b * 0.015;
      out.armLRZ = 0.06 + b * 0.02;
      out.armRRZ = 0.06 - b * 0.02;
      out.hipsY = 0.95 + b * 0.008;
    }
    return;
  }

  if (name === 'crouch-idle' || name === 'crouch-walk' || name === 'hide') {
    const moving = name === 'crouch-walk';
    const phase = t * 5.2;
    const s = Math.sin(phase);
    const amp = moving ? 0.28 + spd * 0.12 : 0;
    out.hipsY = name === 'hide' ? 0.52 : 0.62;
    out.spineRZ = -0.38;
    out.headRZ = 0.12;
    out.legLRZ = 0.55 + s * amp;
    out.legRRZ = 0.55 - s * amp;
    out.shinLRZ = 0.95;
    out.shinRRZ = 0.95;
    out.armLRZ = 0.25 - s * amp * 0.5;
    out.armRRZ = 0.25 + s * amp * 0.5;
    out.foreLRZ = 0.45;
    out.foreRRZ = 0.45;
    out.eye = 1.08;
    if (name === 'hide') {
      out.armLRZ = 0.7;
      out.armRRZ = 0.7;
      out.headRZ = 0.28;
      out.spineRZ = -0.5;
      out.eye = 0.98;
    }
    return;
  }

  if (name === 'prone-idle' || name === 'prone-crawl') {
    const crawl = name === 'prone-crawl';
    const phase = t * 4.4;
    const s = Math.sin(phase);
    out.hipsY = 0.22;
    out.hipsRZ = -1.42;
    out.spineRZ = -0.08;
    out.headRZ = 0.35;
    out.armLRZ = 1.15 + (crawl ? s * 0.35 : 0);
    out.armRRZ = 1.15 + (crawl ? -s * 0.35 : 0);
    out.foreLRZ = 0.4;
    out.foreRRZ = 0.4;
    out.legLRZ = 0.12 + (crawl ? -s * 0.28 : 0);
    out.legRRZ = 0.12 + (crawl ? s * 0.28 : 0);
    out.shinLRZ = 0.2;
    out.shinRRZ = 0.2;
    out.eye = 0.34;
    return;
  }

  if (name === 'climb') {
    const phase = t * 5.5;
    const s = Math.sin(phase);
    out.hipsY = 0.9;
    out.spineRZ = -0.18;
    out.armLRZ = 2.3 + s * 0.45;
    out.armRRZ = 2.3 - s * 0.45;
    out.foreLRZ = 0.5;
    out.foreRRZ = 0.5;
    out.legLRZ = 0.7 - s * 0.4;
    out.legRRZ = 0.7 + s * 0.4;
    out.shinLRZ = 0.8;
    out.shinRRZ = 0.8;
    out.eye = 1.58;
    return;
  }

  if (name === 'aim-pistol') {
    out.armRRZ = 1.42;
    out.armRRX = -0.08;
    out.foreRRZ = 0.08;
    out.armLRZ = 1.28;
    out.armLRX = -0.42;
    out.foreLRZ = 0.55;
    out.spineRZ = -0.06;
    out.headRZ = -0.04;
    out.eye = 1.64;
    return;
  }

  if (name === 'aim-binoculars') {
    out.armLRZ = 1.55;
    out.armRRZ = 1.55;
    out.armLRX = 0.28;
    out.armRRX = -0.28;
    out.foreLRZ = 0.85;
    out.foreRRZ = 0.85;
    out.headRZ = -0.08;
    out.eye = 1.66;
    return;
  }

  if (name === 'use-phone') {
    out.armLRZ = 1.05;
    out.armRRZ = 1.15;
    out.armLRX = 0.4;
    out.armRRX = -0.25;
    out.foreLRZ = 0.9;
    out.foreRRZ = 0.75;
    out.headRZ = 0.28;
    out.spineRZ = -0.1;
    out.eye = 1.6;
    return;
  }

  if (name === 'takedown') {
    const u = Math.min(1, t / 0.55);
    const e = u * u * (3 - 2 * u);
    out.hipsY = 0.95 - e * 0.08;
    out.spineRZ = -0.15 - e * 0.25;
    out.armRRZ = 0.2 + e * 1.3;
    out.armLRZ = 0.2 + e * 1.1;
    out.foreRRZ = 0.2;
    out.legLRZ = e * 0.35;
    out.legRRZ = -e * 0.15;
    out.eye = 1.58;
    return;
  }

  if (name === 'throw') {
    const u = Math.min(1, t / 0.7);
    const wind = u < 0.45 ? u / 0.45 : 1 - (u - 0.45) / 0.55;
    const release = u < 0.45 ? 0 : (u - 0.45) / 0.55;
    out.armRRZ = -0.4 * wind + 1.6 * release;
    out.armRRX = -0.5 * wind;
    out.foreRRZ = 0.8 * wind;
    out.spineRY = -0.25 * wind + 0.15 * release;
    out.spineRZ = -0.08;
    out.eye = 1.64;
    return;
  }

  if (name === 'place') {
    const u = Math.min(1, t / 0.6);
    const e = u * u * (3 - 2 * u);
    out.hipsY = 0.95 - e * 0.38;
    out.spineRZ = -0.2 - e * 0.45;
    out.armRRZ = 0.3 + e * 0.9;
    out.foreRRZ = 0.3;
    out.legLRZ = e * 0.5;
    out.legRRZ = e * 0.5;
    out.shinLRZ = e * 0.9;
    out.shinRRZ = e * 0.9;
    out.headRZ = e * 0.25;
    out.eye = 1.65 - e * 0.55;
    return;
  }

  if (name === 'hold-hand') {
    out.armRRZ = 0.55;
    out.armRRX = -0.35;
    out.foreRRZ = 0.25;
    out.armLRZ = 0.08;
    out.eye = kind === 'prisoner' ? 1.52 : 1.64;
    return;
  }

  if (name === 'stagger') {
    const s = Math.sin(t * 10);
    out.hipsY = 0.9;
    out.spineRZ = 0.22 + s * 0.06;
    out.spineRX = s * 0.08;
    out.armLRZ = -0.4;
    out.armRRZ = -0.35;
    out.armLRX = 0.5;
    out.armRRX = -0.5;
    out.legLRZ = 0.15;
    out.legRRZ = -0.2;
    out.headRZ = 0.15;
    out.eye = 1.52;
    return;
  }

  if (name === 'down-unconscious' || name === 'down-dead') {
    const dead = name === 'down-dead';
    out.hipsY = 0.2;
    out.hipsRZ = dead ? -1.52 : -1.35;
    out.hipsRX = dead ? 0.35 : 0.15;
    out.spineRZ = dead ? 0.1 : -0.05;
    out.headRZ = dead ? 0.2 : 0.4;
    out.headRY = dead ? 0.4 : 0.1;
    out.armLRZ = dead ? 0.8 : 0.4;
    out.armRRZ = dead ? -0.3 : 0.5;
    out.armLRX = 0.6;
    out.armRRX = -0.4;
    out.legLRZ = dead ? 0.35 : 0.15;
    out.legRRZ = dead ? -0.2 : 0.25;
    out.shinLRZ = 0.15;
    out.shinRRZ = dead ? 0.4 : 0.2;
    out.eye = 0.22;
  }
}

function applyPose(j: CharacterRig['joints'], p: PoseBuf) {
  j.hips.position.y = p.hipsY;
  j.hips.rotation.set(p.hipsRX, p.hipsRY, p.hipsRZ);
  j.spine.rotation.set(p.spineRX, p.spineRY, p.spineRZ);
  j.head.rotation.set(p.headRX, p.headRY, p.headRZ);
  j.armL.rotation.set(p.armLRX, p.armLRY, p.armLRZ);
  j.armR.rotation.set(p.armRRX, p.armRRY, p.armRRZ);
  j.forearmL.rotation.set(0, 0, p.foreLRZ);
  j.forearmR.rotation.set(0, 0, p.foreRRZ);
  j.handL.rotation.set(p.handLRX, 0, 0);
  j.handR.rotation.set(p.handRRX, 0, 0);
  j.legL.rotation.set(p.legLRX, 0, p.legLRZ);
  j.legR.rotation.set(p.legRRX, 0, p.legRRZ);
  j.shinL.rotation.set(0, 0, p.shinLRZ);
  j.shinR.rotation.set(0, 0, p.shinRRZ);
}

export function createCharacter(kind: CharacterKind): CharacterRig {
  const look = lookFor(kind);
  const root = new THREE.Group();
  root.name = `character:${kind}`;

  const hips = joint(root, 0, 0.95, 0);
  const spine = joint(hips, 0, 0.25, 0);
  const head = joint(spine, 0, 0.5, 0);
  const armL = joint(spine, 0, 0.42, -0.22 * look.bulk);
  const armR = joint(spine, 0, 0.42, 0.22 * look.bulk);
  const forearmL = joint(armL, 0, -0.3, 0);
  const forearmR = joint(armR, 0, -0.3, 0);
  const handL = joint(forearmL, 0, -0.28, 0);
  const handR = joint(forearmR, 0, -0.28, 0);
  const legL = joint(hips, 0, 0, -0.1 * look.bulk);
  const legR = joint(hips, 0, 0, 0.1 * look.bulk);
  const shinL = joint(legL, 0, -0.45, 0);
  const shinR = joint(legR, 0, -0.45, 0);

  dressTorso(kind, hips, spine, look);
  dressHead(kind, head, look);
  dressLimbs(kind, look, armL, armR, forearmL, forearmR, handL, handR, legL, legR, shinL, shinR);

  const joints = { hips, spine, head, armL, armR, forearmL, forearmR, handL, handR, legL, legR, shinL, shinR };

  const current = new PoseBuf();
  const target = new PoseBuf();
  fillPose(current, 'idle', 0, 0, kind);
  applyPose(joints, current);

  let held: HeldItem = 'none';
  let heldObj: THREE.Group | null = null;
  let lastName: PoseName = 'idle';
  let lastT = 0;
  let disposed = false;

  const rig: CharacterRig = {
    kind,
    root,
    joints,
    eyeHeight: current.eye,
    pose(name: PoseName, t: number, speed = 0) {
      if (disposed) return;
      const dt = lastT === 0 && t === 0 ? 1 / 60 : Math.min(0.05, Math.abs(t - lastT) || 1 / 60);
      lastT = t;
      if (name !== lastName) lastName = name;
      fillPose(target, name, t, speed, kind);
      const a = 1 - Math.exp(-POSE_BLEND * dt);
      current.lerp(target, a);
      applyPose(joints, current);
      rig.eyeHeight = current.eye;
    },
    hold(item: HeldItem) {
      if (disposed || item === held) return;
      if (heldObj) {
        handR.remove(heldObj);
        heldObj = null;
      }
      held = item;
      heldObj = createHeldItem(item);
      if (heldObj) {
        heldObj.position.set(0.05, -0.06, 0.01);
        heldObj.rotation.set(0.1, 0, 0.05);
        handR.add(heldObj);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (heldObj) {
        handR.remove(heldObj);
        heldObj = null;
      }
      root.removeFromParent();
      collectDispose(root);
    },
  };

  return rig;
}
