/**
 * Close-up procedural characters. Origin between the feet, facing +X.
 * Joint layout matches the contract in models/index.ts.
 * Kinematics: +Z rotation swings a hanging limb FORWARD (+X), so thighs swing +Z
 * while knees bend BACKWARD using NEGATIVE shinLRZ / shinRRZ in every pose.
 */
import * as THREE from 'three';
import type { CharacterKind, CharacterRig, HeldItem, PoseName } from './index';
import { PALETTE, boxGeo, collectDispose, cylGeo, emissive, mesh, rimStd, sphGeo, std, taperGeo } from './cache';
import { createHeldItem } from './items';
import { applyMap, fabricTexture } from './textures';

interface Look {
  height: number;
  bulk: number;
  cloth: THREE.MeshStandardMaterial;
  clothDark: THREE.MeshStandardMaterial;
  vest: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
}

const POSE_BLEND = 14;
const STAND_HIPS_Y = 0.92;
const THIGH_LEN = 0.44;
const SHIN_LEN = 0.4;

/** Scratch pose: every driven channel. Reused every frame, never reallocated. */
class PoseBuf {
  hipsY = STAND_HIPS_Y;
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
  foreLRZ = 0.14;
  foreRRZ = 0.14;
  handLRX = 0;
  handRRX = 0;
  legLRX = 0;
  legLRZ = 0;
  legRRX = 0;
  legRRZ = 0;
  shinLRZ = -0.04;
  shinRRZ = -0.04;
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
  const boot = rimStd('boot', 0x1a1e22, 0.52, 0.2, 0x2a455e, 0.16);
  const leather = rimStd('leather', 0x221d19, 0.55, 0.16, 0x2d4860, 0.16);
  const metal = rimStd('char-metal', 0x525e68, 0.36, 0.72, 0x457094, 0.24);
  const skin = rimStd(
    kind === 'prisoner' ? 'skin-tired' : 'skin',
    kind === 'prisoner' ? PALETTE.skinTired : PALETTE.skin,
    0.66,
    0.03,
    0x334d63,
    0.14,
  );

  switch (kind) {
    case 'operative': {
      const cloth = rimStd('op-cloth', 0x2b343e, 0.78, 0.1, 0x8fa6b7, 0.39);
      applyMap(cloth, fabricTexture('op', 0x2b343e));
      return {
        height: 1.68,
        bulk: 0.98,
        cloth,
        clothDark: rimStd('op-dark', 0x1b222a, 0.7, 0.18, 0x758693, 0.36),
        vest: rimStd('op-vest', 0x212932, 0.64, 0.22, 0x4994ba, 0.38),
        pants: rimStd('op-pants', 0x252d36, 0.82, 0.08, 0x3a7696, 0.32),
        leather,
        metal,
        skin,
        accent: std('op-horn', 0x443931, 0.41, 0.22),
        boot,
      };
    }
    case 'guard': {
      const cloth = rimStd('gd-cloth', 0x525e6b, 0.82, 0.06, 0x2f5372, 0.22);
      applyMap(cloth, fabricTexture('gd', 0x525e6b));
      return {
        height: 1.84,
        bulk: 1.04,
        cloth,
        clothDark: rimStd('gd-dark', 0x2e3740, 0.76, 0.12, 0x2e506d, 0.22),
        vest: rimStd('gd-vest', 0x28313a, 0.74, 0.16, 0x345978, 0.24),
        pants: rimStd('gd-pants', 0x3c4650, 0.84, 0.06, 0x2b4a66, 0.2),
        leather,
        metal,
        skin,
        accent: emissive('hostile', PALETTE.hostile, 1.8),
        boot,
      };
    }
    case 'guard-heavy': {
      const cloth = rimStd('hv-cloth', 0x3d4752, 0.72, 0.2, 0x325777, 0.24);
      applyMap(cloth, fabricTexture('hv', 0x3d4752));
      return {
        height: 1.94,
        bulk: 1.26,
        cloth,
        clothDark: rimStd('hv-dark', 0x252d35, 0.56, 0.36, 0x396285, 0.26),
        vest: rimStd('hv-vest', 0x2a333d, 0.48, 0.44, 0x416e94, 0.28),
        pants: rimStd('hv-pants', 0x313a43, 0.78, 0.14, 0x2e4e6a, 0.22),
        leather,
        metal,
        skin,
        accent: emissive('hostile', PALETTE.hostile, 1.9),
        boot: rimStd('hv-boot', 0x181c20, 0.46, 0.34, 0x31526e, 0.2),
      };
    }
    case 'colonel': {
      const cloth = rimStd('col-cloth', 0x444f3c, 0.74, 0.08, 0x3b5c72, 0.24);
      applyMap(cloth, fabricTexture('col', 0x444f3c));
      return {
        height: 1.84,
        bulk: 0.98,
        cloth,
        clothDark: rimStd('col-dark', 0x2c3426, 0.7, 0.12, 0x37556b, 0.22),
        vest: rimStd('col-vest', 0x36402f, 0.72, 0.1, 0x38586e, 0.22),
        pants: rimStd('col-pants', 0x323b2e, 0.78, 0.06, 0x314e63, 0.2),
        leather: rimStd('col-leather', 0x2c1d13, 0.42, 0.22, 0x465e70, 0.2),
        metal: rimStd('col-brass', 0xb39144, 0.32, 0.78, 0x5c6f7a, 0.2),
        skin,
        accent: emissive('amber', PALETTE.amber, 1.3),
        boot: rimStd('col-boot', 0x17120e, 0.36, 0.26, 0x385266, 0.2),
      };
    }
    case 'prisoner': {
      const cloth = rimStd('pr-cloth', 0x7a6858, 0.9, 0.03, 0x3b5d78, 0.24);
      applyMap(cloth, fabricTexture('pr', 0x7a6858));
      return {
        height: 1.66,
        bulk: 0.86,
        cloth,
        clothDark: rimStd('pr-dark', 0x5a4c40, 0.9, 0.04, 0x335068, 0.2),
        vest: rimStd('pr-vest', 0x6b5c4e, 0.9, 0.03, 0x335068, 0.2),
        pants: rimStd('pr-pants', 0x485059, 0.88, 0.04, 0x314d66, 0.2),
        leather,
        metal,
        skin,
        accent: std('pr-accent', 0x5a4a3c, 0.9, 0.02),
        boot: rimStd('pr-shoe', 0x26211d, 0.82, 0.05, 0x2b455a, 0.16),
      };
    }
  }
}

function addTaperLimb(
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  top = 0.52,
  bot = 0.4,
) {
  parent.add(mesh(taperGeo(top, bot, 8), mat, w, h, d, 0, -h / 2, 0));
}

function addTilted(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  const m = mesh(geo, mat, sx, sy, sz, x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function dressHead(kind: CharacterKind, head: THREE.Object3D, look: Look) {
  // Sculpted neck + rounded cranium + jaw (avoids cube-head look)
  head.add(mesh(cylGeo(8), look.skin, 0.095, 0.1, 0.095, 0.0, 0.02, 0));
  head.add(mesh(sphGeo(10, 8), look.skin, 0.195, 0.215, 0.18, 0.015, 0.155, 0));
  head.add(mesh(taperGeo(0.48, 0.36, 8), look.skin, 0.14, 0.09, 0.145, 0.045, 0.085, 0));
  // Subtle nose bridge
  head.add(mesh(boxGeo(), look.skin, 0.032, 0.04, 0.024, 0.112, 0.145, 0));

  {
    const eyeMat = std('eye', 0x161210, 0.35, 0.1);
    head.add(mesh(boxGeo(), eyeMat, 0.02, 0.016, 0.032, 0.104, 0.16, -0.036));
    head.add(mesh(boxGeo(), eyeMat, 0.02, 0.016, 0.032, 0.104, 0.16, 0.036));
  }

  if (kind === 'operative') {
    const hair = std('op-hair', 0x15110e, 0.92);
    const wool = rimStd('pakol', 0x242427, 0.94, 0.03, 0xa8a399, 0.32);
    head.add(mesh(sphGeo(12, 8), hair, 0.16, 0.22, 0.2, -0.052, 0.151, 0));
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * Math.PI;
      head.add(
        mesh(
          sphGeo(7, 5),
          hair,
          0.073,
          0.104,
          0.064,
          -0.09 * Math.cos(a) - 0.02,
          0.103 + 0.015 * Math.cos(i * 2),
          0.084 * Math.sin(a),
        ),
      );
    }
    head.add(mesh(taperGeo(0.5, 0.38, 10), hair, 0.16, 0.085, 0.161, 0.045, 0.078, 0));
    for (const side of [-1, 1]) {
      addTilted(head, boxGeo(), hair, 0.027, 0.012, 0.055, 0.105, 0.182, 0.038 * side, side * 0.15, 0, 0);
      addTilted(head, sphGeo(7, 5), hair, 0.045, 0.028, 0.08, 0.11, 0.111, 0.027 * side, side * 0.18, 0, 0);
      head.add(mesh(sphGeo(6, 4), look.skin, 0.036, 0.054, 0.026, 0.008, 0.145, 0.092 * side));
    }
    addTilted(head, sphGeo(16, 8), wool, 0.293, 0.104, 0.259, -0.008, 0.264, 0, 0.05, 0, 0.03);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.119, 0.029, 7, 18), wool);
    brim.rotation.x = Math.PI / 2 + 0.045;
    brim.scale.y = 0.91;
    brim.position.set(-0.004, 0.232, 0);
    head.add(brim);
    addTilted(head, cylGeo(8), std('cigar', 0x62381c, 0.85), 0.016, 0.119, 0.016, 0.166, 0.097, 0.045, 0, 0, 1.65);
    head.add(mesh(sphGeo(8, 6), emissive('ember', 0xff6525, 0.65), 0.013, 0.015, 0.015, 0.226, 0.092, 0.045));
  } else if (kind === 'guard') {
    // Close-cropped hair cap tucked cleanly inside head, peaked patrol cap + visor brim + earpiece
    const hair = std('hair-short', 0x1d1814, 0.85, 0.03);
    head.add(mesh(sphGeo(10, 6), hair, 0.198, 0.13, 0.184, -0.005, 0.185, 0));
    head.add(mesh(taperGeo(0.46, 0.52, 10), look.clothDark, 0.215, 0.08, 0.205, 0.008, 0.235, 0));
    addTilted(head, boxGeo(), look.clothDark, 0.13, 0.016, 0.17, 0.115, 0.202, 0, 0, 0, -0.12);
    // Tactical comms headset on left ear
    head.add(mesh(cylGeo(8), look.vest, 0.045, 0.055, 0.04, 0.01, 0.145, -0.098));
    addTilted(head, boxGeo(), look.metal, 0.075, 0.01, 0.01, 0.07, 0.105, -0.075, 0, -0.35, -0.18);
  } else if (kind === 'guard-heavy') {
    // Massive domed ballistic riot helmet + armored face shield + visor + twin rails
    head.add(mesh(sphGeo(10, 8), look.clothDark, 0.275, 0.25, 0.255, 0.005, 0.175, 0));
    head.add(mesh(cylGeo(10), look.vest, 0.25, 0.11, 0.235, 0.01, 0.115, 0));
    // Dark reflective armored visor
    const visorMat = std('hv-visor', 0x101820, 0.14, 0.75);
    addTilted(head, boxGeo(), visorMat, 0.055, 0.07, 0.205, 0.125, 0.16, 0, 0, 0, -0.06);
    // Top helmet ridge + side tactical rails + red sensor pip
    head.add(mesh(boxGeo(), look.metal, 0.16, 0.03, 0.05, 0.0, 0.295, 0));
    head.add(mesh(boxGeo(), look.metal, 0.1, 0.03, 0.025, 0.02, 0.19, -0.13));
    head.add(mesh(boxGeo(), look.metal, 0.1, 0.03, 0.025, 0.02, 0.19, 0.13));
    head.add(mesh(boxGeo(), look.accent, 0.02, 0.02, 0.02, 0.14, 0.215, -0.065));
  } else if (kind === 'colonel') {
    // Distinguished tall peaked officer visor cap with golden cord & crest insignia
    const hair = std('hair-col', 0x45494e, 0.78, 0.05);
    head.add(mesh(sphGeo(8, 6), hair, 0.195, 0.11, 0.18, -0.008, 0.175, 0));
    // Flared officer cap crown
    addTilted(head, taperGeo(0.58, 0.46, 10), look.clothDark, 0.24, 0.095, 0.23, -0.005, 0.26, 0, 0, 0, 0.08);
    // Glossy leather peak visor
    addTilted(head, boxGeo(), look.boot, 0.135, 0.015, 0.175, 0.115, 0.21, 0, 0, 0, -0.2);
    // Golden band + front officer eagle/crest badge
    head.add(mesh(cylGeo(10), look.metal, 0.215, 0.022, 0.205, 0.005, 0.222, 0));
    head.add(mesh(boxGeo(), look.accent, 0.025, 0.038, 0.042, 0.11, 0.268, 0));
  } else {
    // Prisoner: fuller unkempt hair silhouette, no headgear or armor
    const hair = rimStd('hair-pr', 0x382a22, 0.88, 0.03, 0x304a60, 0.18);
    head.add(mesh(sphGeo(10, 8), hair, 0.225, 0.185, 0.21, -0.018, 0.175, 0));
    addTilted(head, taperGeo(0.48, 0.42, 8), hair, 0.13, 0.2, 0.195, -0.068, 0.06, 0, 0, 0, -0.15);
  }
}

function dressTorso(kind: CharacterKind, hips: THREE.Object3D, spine: THREE.Object3D, look: Look) {
  const b = look.bulk;

  // Pelvis & belt (keeps solid BoxGeometry core along hips -> spine for zero waist gap in every pose)
  hips.add(mesh(boxGeo(), look.pants, 0.21 * b, 0.16, 0.28 * b, 0, -0.03, 0));
  hips.add(mesh(boxGeo(), look.leather, 0.23 * b, 0.055, 0.305 * b, 0, 0.05, 0));
  hips.add(mesh(boxGeo(), look.cloth, 0.185 * b, 0.22, 0.265 * b, 0, 0.16, 0));

  // Tapered athletic torso core: narrower waist -> broader upper chest & rounded shoulders
  spine.add(mesh(boxGeo(), look.cloth, 0.19 * b, 0.26, 0.275 * b, 0, 0.06, 0));
  spine.add(mesh(taperGeo(0.54, 0.43, 8), look.cloth, 0.24 * b, 0.34, 0.37 * b, 0.005, 0.29, 0));
  // Rounded trapezius / shoulder bridge
  spine.add(mesh(boxGeo(), look.cloth, 0.18 * b, 0.11, 0.42 * b, 0, 0.425, 0));

  // Belt buckle + side utility pouches for tactical characters
  if (kind !== 'operative' && kind !== 'prisoner') {
    hips.add(mesh(boxGeo(), look.metal, 0.025, 0.045, 0.055, 0.118 * b, 0.05, 0));
    hips.add(mesh(boxGeo(), look.vest, 0.08, 0.09, 0.055, 0.04, 0.02, -0.165 * b));
    hips.add(mesh(boxGeo(), look.leather, 0.075, 0.13, 0.05, 0.02, -0.02, 0.165 * b));
  }

  if (kind === 'operative') {
    const edge = rimStd('op-edge', 0x36383a, 0.74, 0.06, 0xa0b2bd, 0.43);
    spine.add(mesh(taperGeo(0.49, 0.54, 12), look.cloth, 0.3, 0.28, 0.4, 0, 0.03, 0));
    spine.add(mesh(taperGeo(0.55, 0.49, 12), look.cloth, 0.293, 0.42, 0.421, 0, 0.267, 0));
    spine.add(mesh(taperGeo(0.53, 0.5, 12), edge, 0.236, 0.143, 0.255, -0.014, 0.492, 0));
    for (const side of [-1, 1]) {
      addTilted(spine, boxGeo(), edge, 0.038, 0.357, 0.073, 0.143, 0.302, 0.068 * side, 0.33 * side, 0, -0.04);
      addTilted(spine, boxGeo(), look.cloth, 0.042, 0.1, 0.121, 0.13, 0.443, 0.115 * side, -0.3 * side, 0, -0.12);
      spine.add(mesh(sphGeo(8, 6), look.cloth, 0.187, 0.142, 0.157, 0, 0.409, 0.201 * side));
    }
    spine.add(mesh(sphGeo(8, 5), look.accent, 0.023, 0.033, 0.033, 0.155, 0.115, 0));
    spine.add(mesh(boxGeo(), edge, 0.012, 0.48, 0.008, -0.145, 0.192, 0));
  } else if (kind === 'guard') {
    // Bulky patrol plate carrier, front pouches, shoulder radio with whip & red status LED
    spine.add(mesh(boxGeo(), look.vest, 0.27, 0.31, 0.39, 0.015, 0.28, 0));
    for (const z of [-0.1, 0.0, 0.1]) {
      spine.add(mesh(boxGeo(), look.clothDark, 0.05, 0.1, 0.072, 0.155, 0.19, z));
    }
    // Shoulder straps & patrol radio on left chest
    spine.add(mesh(boxGeo(), look.clothDark, 0.26, 0.045, 0.06, 0.01, 0.455, -0.13));
    spine.add(mesh(boxGeo(), look.clothDark, 0.26, 0.045, 0.06, 0.01, 0.455, 0.13));
    spine.add(mesh(boxGeo(), look.clothDark, 0.055, 0.095, 0.045, 0.145, 0.37, -0.14));
    spine.add(mesh(cylGeo(6), look.metal, 0.008, 0.18, 0.008, 0.145, 0.49, -0.15));
    spine.add(mesh(boxGeo(), look.accent, 0.02, 0.02, 0.02, 0.175, 0.405, -0.14));
    // Back utility pack
    spine.add(mesh(boxGeo(), look.clothDark, 0.1, 0.22, 0.24, -0.17, 0.27, 0));
  } else if (kind === 'guard-heavy') {
    // Massive juggernaut silhouette: wide ballistic pauldrons, armored gorget collar, angled blast plates, heavy backpack
    spine.add(mesh(boxGeo(), look.vest, 0.35, 0.38, 0.5, 0.02, 0.28, 0));
    // Angled front ceramic chest plate + rear plate
    addTilted(spine, boxGeo(), look.clothDark, 0.08, 0.28, 0.38, 0.2, 0.29, 0, 0, 0, -0.08);
    spine.add(mesh(boxGeo(), look.clothDark, 0.16, 0.34, 0.36, -0.22, 0.3, 0));
    // High armored blast collar (gorget)
    spine.add(mesh(cylGeo(8), look.vest, 0.26, 0.09, 0.3, 0.0, 0.47, 0));
    // Wide overlapping ballistic pauldrons on both shoulders
    addTilted(spine, boxGeo(), look.vest, 0.22, 0.15, 0.19, 0.0, 0.44, -0.32, -0.22, 0, 0);
    addTilted(spine, boxGeo(), look.vest, 0.22, 0.15, 0.19, 0.0, 0.44, 0.32, 0.22, 0, 0);
    // Heavy ammo pouches + red status beacon on chest
    for (const z of [-0.12, 0, 0.12]) {
      spine.add(mesh(boxGeo(), look.leather, 0.06, 0.11, 0.085, 0.23, 0.17, z));
    }
    spine.add(mesh(boxGeo(), look.accent, 0.026, 0.026, 0.026, 0.245, 0.4, -0.13));
  } else if (kind === 'colonel') {
    // Crisp tailored officer greatcoat silhouette: flared coat skirt, wide lapels, golden epaulettes, Sam Browne cross-strap
    spine.add(mesh(taperGeo(0.54, 0.46, 8), look.cloth, 0.25, 0.36, 0.38, 0.0, 0.28, 0));
    // Flared greatcoat lower skirt hanging from hips (moves cleanly with stance!)
    hips.add(mesh(taperGeo(0.45, 0.62, 10), look.cloth, 0.3, 0.5, 0.39, -0.015, -0.16, 0));
    // Broad lapels + high stiff officer collar
    addTilted(spine, boxGeo(), look.clothDark, 0.035, 0.26, 0.075, 0.13, 0.31, -0.075, 0.18, 0, 0);
    addTilted(spine, boxGeo(), look.clothDark, 0.035, 0.26, 0.075, 0.13, 0.31, 0.075, -0.18, 0, 0);
    spine.add(mesh(cylGeo(8), look.clothDark, 0.17, 0.075, 0.18, 0.01, 0.47, 0));
    // Diagonal Sam Browne leather cross-belt & brass buckle
    addTilted(spine, boxGeo(), look.leather, 0.26, 0.042, 0.44, 0.015, 0.25, 0, 0.72, 0, 0);
    // Broad golden/amber braided shoulder boards (unmistakable silhouette!)
    spine.add(mesh(boxGeo(), look.metal, 0.11, 0.032, 0.15, 0.0, 0.465, -0.21));
    spine.add(mesh(boxGeo(), look.metal, 0.11, 0.032, 0.15, 0.0, 0.465, 0.21));
    spine.add(mesh(boxGeo(), look.accent, 0.025, 0.04, 0.035, 0.138, 0.39, -0.095));
  } else {
    // Prisoner: lean, narrower shoulders, loose worn shirt, open collar, NO armor or pack
    spine.add(mesh(taperGeo(0.46, 0.44, 8), look.cloth, 0.21, 0.32, 0.31, 0, 0.26, 0));
    spine.add(mesh(cylGeo(8), look.clothDark, 0.15, 0.055, 0.16, 0.015, 0.45, 0));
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
  const armW = 0.105 * b;

  // Rounded shoulder caps + tapered upper arms & forearms
  armL.add(mesh(sphGeo(8, 6), look.cloth, armW * 1.05, armW * 1.05, armW * 1.05, 0, -0.01, 0));
  armR.add(mesh(sphGeo(8, 6), look.cloth, armW * 1.05, armW * 1.05, armW * 1.05, 0, -0.01, 0));
  addTaperLimb(armL, look.cloth, armW, 0.29, armW, 0.52, 0.43);
  addTaperLimb(armR, look.cloth, armW, 0.29, armW, 0.52, 0.43);

  // Elbow joints + tapered forearms (prisoner has bare forearms / rolled sleeves!)
  const foreMat = kind === 'prisoner' ? look.skin : look.cloth;
  forearmL.add(mesh(sphGeo(6, 5), look.cloth, armW * 0.85, armW * 0.85, armW * 0.85, 0, 0, 0));
  forearmR.add(mesh(sphGeo(6, 5), look.cloth, armW * 0.85, armW * 0.85, armW * 0.85, 0, 0, 0));
  addTaperLimb(forearmL, foreMat, armW * 0.9, 0.27, armW * 0.9, 0.48, 0.36);
  addTaperLimb(forearmR, foreMat, armW * 0.9, 0.27, armW * 0.9, 0.48, 0.36);

  // Hands / tactical gloves
  const handMat = kind === 'operative' || kind === 'guard-heavy' ? look.clothDark : look.skin;
  handL.add(mesh(boxGeo(), handMat, 0.055, 0.085, 0.072, 0.015, -0.04, 0));
  handR.add(mesh(boxGeo(), handMat, 0.055, 0.085, 0.072, 0.015, -0.04, 0));

  // Tapered thighs, rounded knees, tapered calves
  const thigh = 0.135 * b;
  addTaperLimb(legL, look.pants, thigh, THIGH_LEN, thigh, 0.56, 0.43);
  addTaperLimb(legR, look.pants, thigh, THIGH_LEN, thigh, 0.56, 0.43);
  shinL.add(mesh(sphGeo(8, 6), look.pants, thigh * 0.84, thigh * 0.84, thigh * 0.84, 0, 0, 0));
  shinR.add(mesh(sphGeo(8, 6), look.pants, thigh * 0.84, thigh * 0.84, thigh * 0.84, 0, 0, 0));
  addTaperLimb(shinL, look.pants, thigh * 0.9, SHIN_LEN, thigh * 0.9, 0.48, 0.36);
  addTaperLimb(shinR, look.pants, thigh * 0.9, SHIN_LEN, thigh * 0.9, 0.48, 0.36);

  // Sculpted boots (ankle cuff + sculpted foot + toe cap) with bottom sole at y = -0.48
  const bootW = 0.125 * b;
  for (const shin of [shinL, shinR]) {
    if (kind === 'prisoner') {
      // Simple flat low shoes
      shin.add(mesh(boxGeo(), look.boot, 0.2, 0.07, bootW * 0.92, 0.04, -0.445, 0));
    } else {
      // Tall combat / officer boot shaft + heel + rounded toe cap
      const shaftH = kind === 'colonel' ? 0.24 : 0.14;
      shin.add(mesh(cylGeo(8), look.boot, bootW * 0.92, shaftH, bootW * 0.92, 0, -0.4 + shaftH / 2 - 0.02, 0));
      shin.add(mesh(boxGeo(), look.boot, 0.21, 0.085, bootW, 0.038, -0.438, 0));
      shin.add(mesh(sphGeo(8, 6), look.boot, 0.09, 0.075, bootW * 0.95, 0.125, -0.442, 0));
    }
  }

  if (kind === 'operative') {
    for (const wrist of [forearmL, forearmR]) wrist.add(mesh(cylGeo(8), look.boot, 0.093, 0.095, 0.092, 0, -0.232, 0));
  } else if (kind === 'guard') {
    const patch = std('unit-patch', 0xed8628, 0.78);
    for (const [i, arm] of [armL, armR].entries()) {
      arm.add(mesh(boxGeo(), look.clothDark, 0.155, 0.111, 0.155, 0, -0.03, 0));
      arm.add(mesh(boxGeo(), patch, 0.089, 0.059, 0.028, 0, -0.102, i ? 0.065 : -0.065));
    }
  } else if (kind === 'guard-heavy') {
    // Heavy armored elbow pads, shin greaves, and thigh armor plates
    forearmL.add(mesh(boxGeo(), look.vest, 0.07, 0.13, 0.11, -0.03, -0.08, 0));
    forearmR.add(mesh(boxGeo(), look.vest, 0.07, 0.13, 0.11, -0.03, -0.08, 0));
    shinL.add(mesh(boxGeo(), look.vest, 0.075, 0.24, 0.145, 0.055, -0.13, 0));
    shinR.add(mesh(boxGeo(), look.vest, 0.075, 0.24, 0.145, 0.055, -0.13, 0));
    legL.add(mesh(boxGeo(), look.vest, 0.11, 0.18, 0.06, 0.02, -0.2, -0.1));
    legR.add(mesh(boxGeo(), look.vest, 0.11, 0.18, 0.06, 0.02, -0.2, 0.1));
  }
}

function fillPose(out: PoseBuf, name: PoseName, t: number, speed: number, kind: CharacterKind) {
  const spd = Math.max(0, Math.min(1, speed));
  const tired = kind === 'prisoner' ? 1 : 0;
  out.hipsY = STAND_HIPS_Y;
  out.hipsRX = 0;
  out.hipsRY = 0;
  out.hipsRZ = 0;
  out.spineRX = 0;
  out.spineRY = 0;
  out.spineRZ = tired ? -0.1 : 0;
  out.headRX = 0;
  out.headRY = 0;
  out.headRZ = tired ? 0.12 : 0;
  out.armLRX = 0.08;
  out.armLRY = 0;
  out.armLRZ = 0.06;
  out.armRRX = -0.08;
  out.armRRY = 0;
  out.armRRZ = 0.06;
  out.foreLRZ = 0.16;
  out.foreRRZ = 0.16;
  out.handLRX = 0;
  out.handRRX = 0;
  out.legLRX = 0.02;
  out.legLRZ = 0.03;
  out.legRRX = -0.02;
  out.legRRZ = -0.03;
  // Negative shinRZ bends the knee BACKWARD (never forward!)
  out.shinLRZ = -0.05;
  out.shinRRZ = -0.05;
  out.eye = kind === 'prisoner' ? 1.54 : kind==='operative'?1.8:1.65;

  const walkish = name === 'walk' || name === 'run' || name === 'idle';
  if (walkish) {
    const runAmt = name === 'run' ? 1 : name === 'walk' ? spd : 0;
    const walkAmt = name === 'idle' ? 0 : name === 'run' ? 1 : Math.max(spd, 0.15);
    if (name === 'idle') {
      const b = Math.sin(t * 1.6);
      out.spineRZ = (tired ? -0.1 : 0) + b * 0.015;
      out.armLRZ = 0.06 + b * 0.02;
      out.armRRZ = 0.06 - b * 0.02;
      out.hipsY = STAND_HIPS_Y + b * 0.006;
      return;
    }
    const freq = 5.4 + runAmt * 3.4;
    const phase = t * freq;
    const s = Math.sin(phase);
    const amp = 0.16 + walkAmt * 0.4 + runAmt * 0.2;
    out.legLRZ = s * amp;
    out.legRRZ = -s * amp;
    // Knee flexes backward (-Z) during swing and push-off, keeping feet natural & grounded
    out.shinLRZ = -0.06 - Math.max(0, -s) * (0.45 + runAmt * 0.42) - Math.max(0, s) * 0.12;
    out.shinRRZ = -0.06 - Math.max(0, s) * (0.45 + runAmt * 0.42) - Math.max(0, -s) * 0.12;
    out.armLRZ = -s * amp * 0.72;
    out.armRRZ = s * amp * 0.72;
    out.foreLRZ = 0.22 + Math.max(0, -s) * 0.35 + runAmt * 0.45;
    out.foreRRZ = 0.22 + Math.max(0, s) * 0.35 + runAmt * 0.45;
    out.hipsY = STAND_HIPS_Y - amp * amp * 0.14 + Math.abs(Math.cos(phase)) * 0.025 * walkAmt;
    out.spineRZ = (tired ? -0.1 : 0) - runAmt * 0.15 - walkAmt * 0.04;
    out.hipsRY = s * 0.045 * walkAmt;
    return;
  }

  if (name === 'crouch-idle' || name === 'crouch-walk' || name === 'hide') {
    const moving = name === 'crouch-walk';
    const phase = t * 5.2;
    const s = Math.sin(phase);
    const amp = moving ? 0.22 + spd * 0.1 : 0;
    if (name === 'hide') {
      // Deep tucked crouch: thighs forward (+1.32), knees bent sharply backward (-2.02), feet planted on floor
      out.hipsY = 0.49;
      out.spineRZ = -0.48;
      out.headRZ = 0.32;
      out.legLRZ = 1.32;
      out.legRRZ = 1.24;
      out.shinLRZ = -2.02;
      out.shinRRZ = -1.96;
      out.armLRZ = 0.65;
      out.armRRZ = 0.65;
      out.foreLRZ = 0.75;
      out.foreRRZ = 0.75;
      out.eye = 0.96;
      return;
    }
    // Athletic tactical crouch: front thigh +1.14 / knee -1.58, rear thigh +0.86 / knee -1.68 -> both soles on y=0!
    out.hipsY = 0.62 + (moving ? Math.abs(Math.cos(phase)) * 0.018 : 0);
    out.spineRZ = -0.34;
    out.headRZ = 0.28;
    out.legLRZ = (moving ? 0.98 : 1.14) + s * amp;
    out.legRRZ = (moving ? 0.98 : 0.86) - s * amp;
    out.shinLRZ = moving ? -1.58 - Math.max(0, -s) * 0.26 : -1.58;
    out.shinRRZ = moving ? -1.58 - Math.max(0, s) * 0.26 : -1.68;
    out.armLRZ = 0.26 - s * amp * 0.5;
    out.armRRZ = 0.26 + s * amp * 0.5;
    out.foreLRZ = 0.52;
    out.foreRRZ = 0.52;
    out.eye = 1.08;
    return;
  }

  if (name === 'prone-idle' || name === 'prone-crawl') {
    const crawl = name === 'prone-crawl';
    const phase = t * 4.4;
    const s = Math.sin(phase);
    out.hipsY = 0.2;
    out.hipsRZ = -1.46;
    out.spineRZ = -0.05;
    out.headRZ = 0.42;
    out.armLRZ = 1.2 + (crawl ? s * 0.35 : 0);
    out.armRRZ = 1.2 + (crawl ? -s * 0.35 : 0);
    out.foreLRZ = 0.45;
    out.foreRRZ = 0.45;
    out.legLRZ = 0.06 + (crawl ? -s * 0.24 : 0);
    out.legRRZ = 0.06 + (crawl ? s * 0.24 : 0);
    // Negative knee bend tilts calves gently upward behind thighs (never downward through the floor)
    out.shinLRZ = -0.14 - (crawl ? Math.max(0, s) * 0.22 : 0);
    out.shinRRZ = -0.14 - (crawl ? Math.max(0, -s) * 0.22 : 0);
    out.eye = 0.34;
    return;
  }

  if (name === 'climb') {
    const phase = t * 5.5;
    const s = Math.sin(phase);
    out.hipsY = 0.86;
    out.spineRZ = -0.18;
    out.armLRZ = 2.25 + s * 0.45;
    out.armRRZ = 2.25 - s * 0.45;
    out.foreLRZ = 0.55;
    out.foreRRZ = 0.55;
    out.legLRZ = 0.78 - s * 0.38;
    out.legRRZ = 0.78 + s * 0.38;
    out.shinLRZ = -0.95 + s * 0.25;
    out.shinRRZ = -0.95 - s * 0.25;
    out.eye = 1.56;
    return;
  }

  if (name === 'aim-pistol') {
    out.armRRZ = 1.44;
    out.armRRX = -0.06;
    out.foreRRZ = 0.08;
    out.armLRZ = 1.28;
    out.armLRX = -0.4;
    out.foreLRZ = 0.55;
    out.spineRZ = -0.06;
    out.headRZ = -0.04;
    out.legLRZ = 0.14;
    out.legRRZ = -0.12;
    out.shinLRZ = -0.16;
    out.shinRRZ = -0.08;
    out.hipsY = STAND_HIPS_Y - 0.02;
    out.eye = 1.63;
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
    out.hipsY = STAND_HIPS_Y - e * 0.1;
    out.spineRZ = -0.15 - e * 0.25;
    out.armRRZ = 0.2 + e * 1.3;
    out.armLRZ = 0.2 + e * 1.1;
    out.foreRRZ = 0.22;
    out.legLRZ = e * 0.45;
    out.legRRZ = -e * 0.18;
    out.shinLRZ = -0.06 - e * 0.45;
    out.shinRRZ = -0.06 - e * 0.22;
    out.eye = 1.56;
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
    out.legLRZ = 0.18 * release;
    out.shinLRZ = -0.18 * release;
    out.eye = 1.64;
    return;
  }

  if (name === 'place') {
    const u = Math.min(1, t / 0.6);
    const e = u * u * (3 - 2 * u);
    out.hipsY = STAND_HIPS_Y - e * 0.31;
    out.spineRZ = -0.18 - e * 0.42;
    out.armRRZ = 0.3 + e * 0.9;
    out.foreRRZ = 0.32;
    out.legLRZ = e * 1.12;
    out.legRRZ = e * 0.84;
    out.shinLRZ = -0.05 - e * 1.52;
    out.shinRRZ = -0.05 - e * 1.62;
    out.headRZ = e * 0.28;
    out.eye = 1.65 - e * 0.56;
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
    out.hipsY = STAND_HIPS_Y - 0.05;
    out.spineRZ = 0.22 + s * 0.06;
    out.spineRX = s * 0.08;
    out.armLRZ = -0.4;
    out.armRRZ = -0.35;
    out.armLRX = 0.5;
    out.armRRX = -0.5;
    out.legLRZ = 0.22;
    out.legRRZ = -0.18;
    out.shinLRZ = -0.28;
    out.shinRRZ = -0.18;
    out.headRZ = 0.15;
    out.eye = 1.52;
    return;
  }

  if (name === 'down-unconscious' || name === 'down-dead') {
    const dead = name === 'down-dead';
    out.hipsY = 0.18;
    out.hipsRZ = dead ? -1.52 : -1.35;
    out.hipsRX = dead ? 0.35 : 0.15;
    out.spineRZ = dead ? 0.1 : -0.05;
    out.headRZ = dead ? 0.2 : 0.4;
    out.headRY = dead ? 0.4 : 0.1;
    out.armLRZ = dead ? 0.8 : 0.4;
    out.armRRZ = dead ? -0.3 : 0.5;
    out.armLRX = 0.6;
    out.armRRX = -0.4;
    out.legLRZ = dead ? 0.35 : 0.22;
    out.legRRZ = dead ? 0.08 : 0.3;
    out.shinLRZ = -0.22;
    out.shinRRZ = dead ? -0.48 : -0.26;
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

// Two shaped half panels pivot independently from the waist. The four
// horizontal rings widen below the hips and open along both seams.
function coat(hips: THREE.Object3D) {
  const fabric = rimStd('op-skirt', 0x1d2025, 0.86, 0.02, 0x96aabb, 0.39);
  fabric.side = THREE.DoubleSide;
  const panels = [-1, 1].map((side) => {
    const vertices: number[] = [],
      indices: number[] = [];
    for (let row = 0; row < 4; row++) {
      const t = [0, 0.26, 0.63, 1][row];
      for (let col = 0; col <= 14; col++) {
        const angle = (col * Math.PI) / 14;
        const fold = Math.cos(8 * angle) * t * 0.018;
        vertices.push(
          (0.157 + 0.103 * t + fold) * Math.cos(angle) - 0.055 * t,
          -0.81 * t + 0.03 * t * Math.cos(angle),
          side * ((0.2 + 0.094 * t + fold) * Math.sin(angle) + 0.017 * t * t),
        );
        const n = row * 15 + col;
        if (row && col) indices.push(n - 16, n - 1, n, n - 16, n, n - 15);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const panel = new THREE.Mesh(geo, fabric);
    panel.position.y = 0.223;
    panel.castShadow = true;
    hips.add(panel);
    return panel;
  });
  return (p: PoseBuf, t: number, speed: number) => {
    const crouch = THREE.MathUtils.clamp((0.86 - p.hipsY) * 3, 0, 1);
    const prone = Math.abs(p.hipsRZ) > 1;
    for (let i = 0; i < 2; i++) {
      const panel = panels[i],
        thigh = i ? p.legRRZ : p.legLRZ;
      panel.scale.y = prone ? 0.76 : 1 - 0.35 * crouch;
      panel.scale.x = prone ? 0.69 : 1;
      panel.rotation.z = prone ? 0 : Math.min(0.36, thigh * 0.45) - speed * 0.42 - crouch * 0.23;
      panel.rotation.x = (i ? -1 : 1) * (speed * 0.18 + 0.025 * Math.sin(t * 5 + i));
    }
  };
}

export function createCharacter(kind: CharacterKind): CharacterRig {
  const look = lookFor(kind);
  const root = new THREE.Group();
  root.name = `character:${kind}`;

  const hips = joint(root, 0, STAND_HIPS_Y, 0);
  const spine = joint(hips, 0, 0.25, 0);
  const head = joint(spine, 0, 0.5, 0);
  const armL = joint(spine, 0, 0.42, -0.22 * look.bulk);
  const armR = joint(spine, 0, 0.42, 0.22 * look.bulk);
  const forearmL = joint(armL, 0, -0.29, 0);
  const forearmR = joint(armR, 0, -0.29, 0);
  const handL = joint(forearmL, 0, -0.27, 0);
  const handR = joint(forearmR, 0, -0.27, 0);
  const legL = joint(hips, 0, 0, -0.1 * look.bulk);
  const legR = joint(hips, 0, 0, 0.1 * look.bulk);
  const shinL = joint(legL, 0, -THIGH_LEN, 0);
  const shinR = joint(legR, 0, -THIGH_LEN, 0);

  dressTorso(kind, hips, spine, look);
  dressHead(kind, head, look);
  dressLimbs(kind, look, armL, armR, forearmL, forearmR, handL, handR, legL, legR, shinL, shinR);

  const joints = { hips, spine, head, armL, armR, forearmL, forearmR, handL, handR, legL, legR, shinL, shinR };

  const tails = kind === 'operative' ? coat(hips) : null;
  const current = new PoseBuf();
  const target = new PoseBuf();
  fillPose(current, 'idle', 0, 0, kind);
  applyPose(joints, current);

  // Normalize the actual dressed silhouette including headwear.
  const bounds = new THREE.Box3().setFromObject(root, true);
  const scale = look.height / bounds.max.y;
  root.scale.set(scale, scale, scale);
  let held: HeldItem = 'none';
  let heldObj: THREE.Group | null = null;
  let lastName: PoseName = 'idle';
  let lastT = 0;
  let disposed = false;

  const rig: CharacterRig = {
    kind,
    root,
    joints,
    eyeHeight: current.eye * scale,
    pose(name: PoseName, t: number, speed = 0) {
      if (disposed) return;
      const dt = lastT === 0 && t === 0 ? 1 / 60 : Math.min(0.05, Math.abs(t - lastT) || 1 / 60);
      lastT = t;
      if (name !== lastName) lastName = name;
      fillPose(target, name, t, speed, kind);
      const a = 1 - Math.exp(-POSE_BLEND * dt);
      current.lerp(target, a);
      applyPose(joints, current);
      tails?.(current, t, speed);
      rig.eyeHeight = current.eye * scale;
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
