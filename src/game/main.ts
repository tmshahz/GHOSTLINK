import { annexYard } from './level/annexYard';
import { Simulation } from './sim/simulation';
import { GameView } from './render/gameView';
import { Input } from './input';
import { CompanionBridge } from './net/companionBridge';
import { Overlay } from './ui/overlay';
import './style.css';

const FIXED = 1 / 60;

const sim = new Simulation(annexYard);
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

  // --- simulation (fixed step, scaled while uplinked) ---
  acc += realDt;
  const simInput = input.read();
  while (acc >= FIXED) {
    sim.step(FIXED * sim.timeScale, simInput);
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
  overlay.setSubtitle(bark ? bark.text : null);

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
      ...sim.guards.guards.map((g) => `${g.id} ${g.mood} susp ${g.suspicion.toFixed(2)}`),
      `sounds ${sim.lastSounds.map((s) => `${s.category}:${s.radius.toFixed(1)}m`).join(' ')}`,
    ].join('\n'),
  );

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for debugging in the console.
(window as unknown as { ghostlink: unknown }).ghostlink = { sim, view, bridge };
