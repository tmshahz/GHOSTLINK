import { estate } from './level/estate';
import { testMap } from './level/testMap';
import { Simulation } from './sim/simulation';
import { GameView } from './render/gameView';
import { Input } from './input';
import { CompanionBridge } from './net/companionBridge';
import { Overlay } from './ui/overlay';
import { distance } from './stealth/perception';
import './style.css';

const FIXED = 1 / 60;
const sim = new Simulation(new URLSearchParams(location.search).get('level') === 'test' ? testMap : estate);
const view = new GameView(sim, document.getElementById('app')!);
const input = new Input(view.renderer.domElement, view.rig);
const overlay = new Overlay();
const bridge = new CompanionBridge(sim);
bridge.onCode = (c) => overlay.setCode(c);
bridge.onStatus = (s) => overlay.setStatus(s);
bridge.renderFeed = () => view.frame();
document.querySelector('.sub')!.textContent = sim.level.name;
document.querySelector('.controls')!.textContent =
  'WASD move · Shift sprint · C crouch · Z prone · F light · E interact · RMB aim · T tag · H hack · Q / wheel / 1–9 kit · click use / throw · G place · P desktop link · Shift P phone · ` debug';
const reticle = document.createElement('div');
reticle.id = 'reticle';
document.body.append(reticle);

let last = performance.now(),
  acc = 0,
  fpsFrames = 0,
  fpsTime = 0,
  fps = 0;
let ended = false,
  lastKit = '',
  debug = false;
const p = sim.player;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (overlay.pairingVisible && input.consume('Enter')) {
    overlay.hidePairing();
    overlay.refreshPill();
    input.enabled = true;
    sim.start();
  }
  if (input.consume('Backquote')) view.setDebug((debug = overlay.toggleDebug()));
  if (input.consume('KeyP')) void overlay.toggleFallback(input.down('ShiftLeft') || input.down('ShiftRight'));
  if (ended && input.consume('KeyR')) location.reload();
  if (input.consume('KeyF')) sim.toggleFlashlight();
  if (input.consume('KeyQ')) sim.cycleEquip();
  const strip = input.down('KeyQ');
  if (input.wheel && p.inventory.length) {
    const i = p.inventory.findIndex((i) => i.kind === p.equipped);
    sim.equip(p.inventory[(i + input.wheel + p.inventory.length) % p.inventory.length].kind);
    input.wheel = 0;
  }
  for (let i = 0; i < 9; i++) if (input.consume('Digit' + (i + 1))) sim.equip(p.inventory[i]?.kind ?? null);
  const controls = input.read();
  acc += dt;
  while (acc >= FIXED) {
    sim.step(FIXED * sim.timeScale, {
      ...controls,
      ...view.rig.aim(sim),
      use: input.consume('use'),
      place: input.consume('KeyG'),
      interact: input.consume('KeyE'),
      tag: input.consume('KeyT'),
      hack: input.consume('KeyH'),
    });
    acc -= FIXED;
  }
  bridge.update(dt);
  view.render(dt, now / 1000);
  reticle.hidden = !p.aiming || ended;
  overlay.setUplink(p.uplink);
  overlay.setPrompt(sim.prompt(controls));
  const bark = sim.guards.guards.find(
    (g) => g.bark && g.bark.until > sim.time && distance(p.position, g.position) < 18,
  )?.bark;
  const pickup = sim.lastPickup && sim.time - sim.lastPickup.time < 2.5 ? sim.lastPickup.text : null;
  overlay.setSubtitle(bark?.text ?? pickup);
  const kit = p.inventory.map((i, index) => ({
    active: i.kind === p.equipped,
    label: index + 1 + ' ' + i.name + ' ×' + i.count,
  }));
  const label = strip
    ? kit.map((i) => (i.active ? '[ ' + i.label + ' ]' : i.label)).join('   ')
    : (kit.find((i) => i.active)?.label ?? 'Hands free');
  if (!overlay.pairingVisible && (label !== lastKit || strip)) {
    overlay.flashKit(label);
    lastKit = label;
  }
  if (!ended && (sim.mission.status === 'complete' || sim.mission.status === 'failed')) {
    ended = true;
    document.exitPointerLock();
    overlay.showEnd(
      sim.mission.status,
      (sim.mission.reason ?? 'Extracted') + ' · ' + sim.time.toFixed(0) + 's · R to retry',
    );
  }
  fpsFrames++;
  fpsTime += dt;
  if (fpsTime > 0.5) {
    fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = fpsTime = 0;
  }
  if (debug)
    overlay.setDebugText(
      [
        'fps ' + fps + ' · ' + view.renderer.info.render.calls + ' draws · ' + sim.time.toFixed(1) + 's',
        [p.position.x.toFixed(1), p.position.z.toFixed(1), p.position.floor ?? 0, p.room, p.stance].join(' / '),
        'light ' + sim.lightAt(p.position).toFixed(2) + ' alert ' + sim.alertLevel + ' trace ' + sim.trace.toFixed(0),
        'zones ' + [...sim.zones] + ' · ' + bridge.client.status + ' ' + bridge.code,
        'sounds ' + sim.lastSounds.map((s) => s.category) + ' · ' + label,
        ...sim.guards.guards.map((g) => g.id + ' ' + g.mood + ' ' + g.suspicion.toFixed(2)),
      ].join('\n'),
    );
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
Object.assign(window, { ghostlink: { sim, view, bridge } });
