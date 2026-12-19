import { annex } from './level/annex';
import { Simulation } from './sim/simulation';
import { GameView } from './render/gameView';
import { Input } from './input';
import { CompanionBridge } from './net/companionBridge';
import { Overlay } from './ui/overlay';
import * as THREE from 'three';
import { ITEM_ORDER } from './sim/simulation';
import type { Vec2 } from '../shared/events';
import './style.css';

const FIXED = 1 / 60;

const sim = new Simulation(annex);
const view = new GameView(sim, document.getElementById('app')!);
const input = new Input();
const overlay = new Overlay();
const bridge = new CompanionBridge(sim);

bridge.onCode = (c) => overlay.setCode(c);
bridge.onStatus = (s) => overlay.setStatus(s);

let last = performance.now();
let acc = 0;
let realTime = 0;
let fpsFrames = 0;
let fpsTime = 0;
let fps = 0;
let ended = false;
const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
let lastKitKey = '';

function aimPoint(): Vec2 | null {
  if (!input.pointer) return null;
  raycaster.setFromCamera(new THREE.Vector2(input.pointer.x, input.pointer.y), view.rig.camera);
  return raycaster.ray.intersectPlane(ground, hit) ? { x: hit.x, z: hit.z } : null;
}

function frame(now: number) {
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  realTime += realDt;

  // --- global keys ---
  if (overlay.pairingVisible && input.consume('Enter')) {
    overlay.hidePairing();
    overlay.refreshPill();
    sim.start();
  }
  if (input.consume('Backquote')) view.setDebug(overlay.toggleDebug());
  if (input.consume('KeyP')) overlay.toggleFallback();
  if (input.consume('KeyL')) sim.requestDeviceAction('lamp-bay', 'toggle'); // dev shortcut (utilities net)
  if (ended && input.consume('KeyR')) location.reload();
  if (input.consume('KeyF')) sim.toggleFlashlight();
  if (input.consume('KeyQ')) sim.cycleEquip();
  ['Digit1', 'Digit2', 'Digit3'].forEach((code, i) => {
    if (input.consume(code)) sim.equip(sim.player.equipped === ITEM_ORDER[i] ? null : ITEM_ORDER[i]);
  });

  // --- simulation (fixed step, scaled while uplinked) ---
  acc += realDt;
  const simInput = input.read();
  simInput.aim = aimPoint();
  let use = input.consumeClick() && !overlay.pairingVisible;
  while (acc >= FIXED) {
    sim.step(FIXED * sim.timeScale, { ...simInput, use });
    use = false;
    acc -= FIXED;
  }
  bridge.update(realDt);

  // --- presentation ---
  view.render(realDt, realTime);
  const p = sim.player;
  overlay.setUplink(p.uplink);
  overlay.setPrompt(
    sim.mission.status === 'active' && p.accessPoint && !p.uplink
      ? bridge.client.linked
        ? 'GHOSTLINK ACCESS POINT · open Ghostlink on your phone'
        : 'GHOSTLINK ACCESS POINT · link your phone (P for desktop fallback)'
      : null,
  );
  const bark = sim.guards.guards.find((g) => g.bark && g.bark.until > sim.time)?.bark;
  const pickup = sim.lastPickup && sim.time - sim.lastPickup.time < 2.5 ? `Picked up: ${sim.lastPickup.text}` : null;
  overlay.setSubtitle(bark ? bark.text : pickup);
  // Temporary item indicator (brief §7): shown when the kit changes, then fades.
  const eq = p.inventory.find((i) => i.kind === p.equipped);
  const kitKey = eq ? `${eq.name}  ·  ${eq.count}` : p.equipped === null && lastKitKey ? 'Hands free' : '';
  if (kitKey !== lastKitKey) {
    if (kitKey) overlay.flashKit(kitKey);
    lastKitKey = kitKey;
  }

  if (!ended && (sim.mission.status === 'complete' || sim.mission.status === 'failed')) {
    ended = true;
    overlay.showEnd(
      sim.mission.status,
      sim.mission.status === 'complete'
        ? `Out in ${sim.time.toFixed(0)}s · max alert ${sim.alertLevel} · trace ${Math.round(sim.trace)}%   —   R to run it again`
        : `${sim.mission.reason ?? 'Detected'}   —   R to try again`,
    );
  }

  fpsFrames++;
  fpsTime += realDt;
  if (fpsTime > 0.5) {
    fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0;
    fpsTime = 0;
  }
  overlay.setDebugText(
    [
      `fps ${fps}   t ${sim.time.toFixed(1)}s   x${sim.timeScale}`,
      `player ${p.position.x.toFixed(1)}, ${p.position.z.toFixed(1)}  ${p.stance}${p.sprinting ? ' sprint' : ''}  ${sim.world.isIndoor(p.position) ? 'indoor' : 'outdoor'}`,
      `light ${sim.lightAt(p.position).toFixed(2)}   alert ${sim.alertLevel}   trace ${sim.trace.toFixed(0)}`,
      `zones ${[...sim.zones].join(', ')}   link ${bridge.client.status} ${bridge.code ?? ''}`,
      `room ${p.room ?? '-'}   torch ${p.flashlight ? 'on' : 'off'}   kit ${p.inventory.map((i) => `${i.kind}:${i.count}`).join(' ') || '-'}`,
      ...sim.guards.guards.map((g) => `${g.id} ${g.mood} susp ${g.suspicion.toFixed(2)}`),
      `sounds ${sim.lastSounds.map((s) => `${s.category}:${s.radius.toFixed(1)}m`).join(' ')}`,
    ].join('\n'),
  );

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for debugging in the console.
(window as unknown as { ghostlink: unknown }).ghostlink = { sim, view, bridge };
