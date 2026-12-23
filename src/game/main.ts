import { estate } from './level/estate';
import { testMap } from './level/testMap';
import { Simulation } from './sim/simulation';
import { GameView } from './render/gameView';
import { Input } from './input';
import { CompanionBridge } from './net/companionBridge';
import { Overlay } from './ui/overlay';
import { distance } from './stealth/perception';
import { EstateAudio } from './audio/estateAudio';
import './style.css';

const FIXED = 1 / 60;
const sim = new Simulation(new URLSearchParams(location.search).get('level') === 'test' ? testMap : estate);
const view = new GameView(sim, document.getElementById('app')!);
const input = new Input(view.renderer.domElement, view.rig);
const overlay = new Overlay();
const bridge = new CompanionBridge(sim);
const audio = new EstateAudio(sim);
bridge.onCode = (c) => overlay.setCode(c);
bridge.onStatus = (s) => overlay.setStatus(s);
bridge.renderFeed = () => view.frame();
document.querySelector('.sub')!.textContent = sim.level.name;
document.querySelector('.controls')!.textContent =
  'WASD move · Shift sprint · C crouch · Z prone · F light · E interact / hold to copy or escort · Space assist · RMB aim · T tag · H hack · Q / wheel / 1–9 kit · click use / throw · G place · P desktop phone · Shift P alternate · M sound · ` debug';
const reticle = document.createElement('div');
reticle.id = 'reticle';
document.body.append(reticle);
let soundMuted = false;
window.addEventListener('keydown', (event) => {
  if (event.repeat || event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) return;
  if (event.code === 'Enter' && overlay.pairingVisible) void audio.enable();
  if (event.code === 'KeyM' && !overlay.pairingVisible) soundMuted = audio.toggleMute();
}, { capture: true });

let pendingHackUntil = 0;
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
  if (input.consume('KeyH') && sim.hackTarget(controls)) {
    pendingHackUntil = now + 2500;
    if (!bridge.client.linked && !overlay.fallbackVisible) void overlay.toggleFallback();
    if (overlay.fallbackVisible || !bridge.client.linked) document.exitPointerLock?.();
  }
  acc += dt;
  while (acc >= FIXED) {
    const active = sim.mission.status === 'active';
    const hack = pendingHackUntil > now && bridge.client.linked;
    if (hack) pendingHackUntil = 0;
    sim.step(FIXED * sim.timeScale, {
      ...controls,
      // Use the same sightline as the H prompt. Only weapons need the
      // shoulder-to-reticle correction.
      ...(hack ? {} : view.rig.aim(sim)),
      use: input.consume('use'),
      place: input.consume('KeyG'),
      interact: input.consume('KeyE'),
      held: input.down('KeyE'),
      assist: input.consume('Space'),
      tag: input.consume('KeyT'),
      hack,
    });
    if (active) audio.consumeStep(view.rig.yaw);
    acc -= FIXED;
  }
  bridge.update(dt);
  view.render(dt, now / 1000);
  audio.update(view.rig.yaw);
  reticle.hidden = !p.aiming || ended;
  reticle.textContent = p.marker && sim.time-p.marker.at<0.3 ? p.marker.head?'◎':'×':'';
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
    document.exitPointerLock?.();
    overlay.showEnd(
      sim.mission.status,
      [
        (sim.mission.reason ?? 'Extracted') + ' · ' + sim.time.toFixed(0) + 's',
        sim.stats.kills + ' kills · ' + sim.stats.knockouts + ' knockouts · ' + sim.stats.alarms + ' alarms',
        sim.stats.timesSpotted + ' sightings · ' + sim.stats.itemsUsed + ' items used',
        ...(sim.operation
          ?.objectives()
          .filter((o) => o.optional)
          .map((o) => (o.done ? '✓ ' : '○ ') + o.text) ?? []),
        'R to retry',
      ].join('\n'),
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
        'sounds ' + sim.lastSounds.map((s) => s.category) + ' · audio ' + (soundMuted ? 'muted' : 'on') + ' · ' + label,
        ...sim.guards.guards.map((g) => g.id + ' ' + g.mood + ' ' + g.suspicion.toFixed(2)),
      ].join('\n'),
    );
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
Object.assign(window, { ghostlink: { sim, view, bridge } });
