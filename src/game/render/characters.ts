/**
 * Low-poly characters assembled from primitives with procedural animation (brief §5.5).
 */
import * as THREE from 'three';
import type { GuardState, PlayerState } from '../sim/types';
import { coneGradientTexture, emissive, PALETTE, std } from './materials';

interface Rig {
  root: THREE.Group;
  body: THREE.Group; // everything above the hips (crouch lowers this)
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  phase: number;
}

function limb(w: number, h: number, d: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.y = -h / 2;
  m.castShadow = true;
  g.add(m);
  return g;
}

function buildRig(opts: { torso: number; limbs: number; head: number; scale?: number }): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const torsoMat = std(opts.torso, 0.8, 0.1);
  const limbMat = std(opts.limbs, 0.85, 0.05);
  const headMat = std(opts.head, 0.7, 0.05);

  const legL = limb(0.15, 0.82, 0.17, limbMat);
  const legR = limb(0.15, 0.82, 0.17, limbMat);
  legL.position.set(0, 0.84, -0.1);
  legR.position.set(0, 0.84, 0.1);
  root.add(legL, legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.6, 0.44), torsoMat);
  torso.position.y = 1.14;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.22), headMat);
  head.position.y = 1.6;
  head.castShadow = true;
  body.add(torso, head);

  const armL = limb(0.12, 0.62, 0.12, torsoMat);
  const armR = limb(0.12, 0.62, 0.12, torsoMat);
  armL.position.set(0, 1.4, -0.29);
  armR.position.set(0, 1.4, 0.29);
  body.add(armL, armR);

  // Model faces +x. root.rotation.y = -facing turns it to the sim facing.
  if (opts.scale) root.scale.setScalar(opts.scale);
  return { root, body, legL, legR, armL, armR, phase: 0 };
}

function animateWalk(rig: Rig, speed: number, dt: number, crouch: boolean) {
  rig.phase += dt * (2.2 + speed * 2.1);
  const amp = Math.min(1, speed / 2.8) * (crouch ? 0.45 : 0.7);
  const s = Math.sin(rig.phase);
  rig.legL.rotation.z = s * amp;
  rig.legR.rotation.z = -s * amp;
  rig.armL.rotation.z = -s * amp * 0.8;
  rig.armR.rotation.z = s * amp * 0.8;
  const bob = Math.abs(Math.cos(rig.phase)) * 0.04 * Math.min(1, speed);
  const crouchY = crouch ? -0.42 : 0;
  rig.body.position.y += (crouchY + bob - rig.body.position.y) * Math.min(1, dt * 12);
  rig.body.rotation.z += ((crouch ? -0.35 : -Math.min(0.15, speed * 0.03)) - rig.body.rotation.z) * Math.min(1, dt * 10);
  const legScale = crouch ? 0.55 : 1;
  rig.legL.scale.y += (legScale - rig.legL.scale.y) * Math.min(1, dt * 12);
  rig.legR.scale.y = rig.legL.scale.y;
  rig.legL.position.y = rig.legR.position.y = 0.84 * rig.legL.scale.y + (crouch ? 0 : 0);
}

export class PlayerView {
  readonly rig: Rig;
  private ghostLight: THREE.PointLight;
  private ghostStrip: THREE.MeshStandardMaterial;
  private phone: THREE.Mesh;
  private torch: THREE.SpotLight;
  private torchBeam: THREE.Mesh;

  constructor() {
    this.rig = buildRig({ torso: PALETTE.operative, limbs: 0x101215, head: 0x1a1e23 });
    // Goggles + backpack with Ghostlink strip
    this.ghostStrip = emissive(PALETTE.ghost, 1.2);
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.2), this.ghostStrip);
    goggles.position.set(0.12, 1.62, 0);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.4, 0.34), std(0x1e2328, 0.7, 0.2));
    pack.position.set(-0.22, 1.18, 0);
    pack.castShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.04), this.ghostStrip);
    strip.position.set(-0.315, 1.18, 0);
    this.rig.body.add(goggles, pack, strip);

    this.phone = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.08), emissive(PALETTE.ghost, 2));
    this.phone.position.set(0.32, 1.12, 0);
    this.phone.visible = false;
    this.rig.body.add(this.phone);

    this.ghostLight = new THREE.PointLight(PALETTE.ghost, 1.2, 3, 2);
    this.ghostLight.position.set(0, 1.2, 0);
    this.rig.root.add(this.ghostLight);

    // Personal flashlight (F). Cold white, narrow, casts shadows.
    this.torch = new THREE.SpotLight(0xe8f1ff, 40, 11, 0.45, 0.5, 1.4);
    this.torch.position.set(0.3, 1.3, -0.12);
    this.torch.castShadow = true;
    this.torch.shadow.mapSize.set(512, 512);
    this.torch.shadow.bias = -0.002;
    const t = new THREE.Object3D();
    t.position.set(4, 0, -0.12);
    this.rig.body.add(this.torch, t);
    this.torch.target = t;
    this.torch.visible = false;
    const coneGeo = new THREE.ConeGeometry(1.35, 4.5, 18, 1, true);
    coneGeo.translate(0, -2.25, 0);
    coneGeo.rotateZ(Math.PI / 2 - 0.22);
    this.torchBeam = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({ color: 0xe8f1ff, map: coneGradientTexture(), transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    this.torchBeam.position.copy(this.torch.position);
    this.torchBeam.userData.noXray = true;
    this.torchBeam.visible = false;
    this.rig.body.add(this.torchBeam);
  }

  update(p: PlayerState, dt: number, time: number) {
    this.rig.root.position.set(p.position.x, 0, p.position.z);
    this.rig.root.rotation.y = -p.facing;
    const speed = Math.hypot(p.velocity.x, p.velocity.z);
    animateWalk(this.rig, speed, dt, p.stance === 'crouch');
    if (p.uplink) {
      // Uplink stance: arms forward, phone glowing.
      this.rig.armL.rotation.z = this.rig.armR.rotation.z = 1.1;
      this.phone.visible = true;
      this.ghostLight.intensity = 1.6 + Math.sin(time * 6) * 0.4;
      this.ghostLight.distance = 3.2;
    } else {
      this.phone.visible = false;
      this.ghostLight.intensity = 1.2;
      this.ghostLight.distance = 3;
    }
    this.ghostStrip.emissiveIntensity = p.uplink ? 2.4 : 1.0 + Math.sin(time * 1.5) * 0.2;
    this.torch.visible = this.torchBeam.visible = p.flashlight && !p.uplink;
  }
}

export class GuardView {
  readonly rig: Rig;
  readonly flashlight: THREE.SpotLight;
  private beam: THREE.Mesh;
  private beamMat: THREE.MeshBasicMaterial;

  constructor(castShadow: boolean) {
    this.rig = buildRig({ torso: PALETTE.uniform, limbs: 0x353b42, head: 0x2b3036 });
    // Cap, vest, rifle
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.26), std(0x22262b, 0.8));
    cap.position.set(0.03, 1.75, 0);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.48), std(0x2c3238, 0.85, 0.1));
    vest.position.set(0, 1.18, 0);
    vest.castShadow = true;
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.06), std(0x0e1012, 0.5, 0.5));
    rifle.position.set(0.25, 1.1, 0.22);
    rifle.rotation.z = -0.35;
    rifle.castShadow = true;
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.04), emissive(PALETTE.hostile, 0.8));
    radio.position.set(0.17, 1.34, -0.18);
    this.rig.body.add(cap, vest, rifle, radio);

    this.flashlight = new THREE.SpotLight(0xfff1d6, 22, 10, 0.42, 0.55, 1.6);
    this.flashlight.position.set(0.3, 1.25, 0.15);
    this.flashlight.castShadow = castShadow;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.camera.near = 0.3;
    this.flashlight.shadow.bias = -0.002;
    const target = new THREE.Object3D();
    target.position.set(4, 0.1, 0.15);
    this.rig.body.add(this.flashlight, target);
    this.flashlight.target = target;

    // Fake volumetric beam (visible in fog). Cone along +x.
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff1d6,
      map: coneGradientTexture(),
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const coneGeo = new THREE.ConeGeometry(1.3, 4.2, 18, 1, true);
    coneGeo.translate(0, -2.1, 0);
    coneGeo.rotateZ(Math.PI / 2 - 0.2);
    this.beam = new THREE.Mesh(coneGeo, this.beamMat);
    this.beam.position.copy(this.flashlight.position);
    this.rig.body.add(this.beam);
  }

  update(g: GuardState, dt: number) {
    this.rig.root.position.set(g.position.x, 0, g.position.z);
    this.rig.root.rotation.y = -g.facing;
    animateWalk(this.rig, g.speed, dt, false);
    this.rig.armR.rotation.z = 0.5; // holding rifle
    const sweep = g.speed < 0.1 ? Math.sin(performance.now() / 900) * 0.25 : 0;
    this.flashlight.target.position.set(4, 0.1, 0.15 + sweep * 4);
    this.flashlight.visible = g.flashlightOn && g.mood !== 'down';
    this.beam.visible = this.flashlight.visible;
    this.beam.rotation.y = -sweep * 0.9;
    if (g.mood === 'down') {
      this.rig.root.rotation.z = Math.PI / 2;
      this.rig.root.position.y = 0.2;
    } else {
      this.rig.root.rotation.z = 0;
    }
  }
}
