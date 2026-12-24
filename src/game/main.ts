import { Menus, settings } from './ui/menus';
import { Hud } from './ui/hud';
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
const hudRoot = document.getElementById('hud')!;
let hud = new Hud();
let soundMuted = false,
  enabledSound = false;
function sound() {
  if (!enabledSound) {
    enabledSound = true;
    void audio.enable();
  }
}
window.addEventListener('pointerdown', sound, { capture: true });
window.addEventListener(
  'keydown',
  (e) => {
    sound();
    if (e.code === 'KeyM' && !e.repeat && input.enabled) soundMuted = audio.toggleMute();
  },
  { capture: true },
);
const menus = new Menus(sim, overlay, (cmd) => {
  if (cmd === 'apply') {
    view.applyQuality();
    return;
  }
  input.clear();
  if (cmd === 'pause') {
    sim.hold('menu', true);
    input.enabled = false;
    document.exitPointerLock?.();
    return;
  }
  if (cmd === 'restart' || cmd === 'quit') {
    bridge.reset();
    audio.reset();
    input.reset();
    hud = new Hud();
    pendingHackUntil = 0;
    if (cmd === 'quit') {
      menus.show('Title');
      return;
    }
  }
  menus.close();
  input.enabled = true;
  sim.hold('menu', false);
  if (cmd !== 'resume') {
    sim.start();
    overlay.refreshPill();
  }
  input.lock();
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && !overlay.fallbackVisible && !sim.player.uplink && !pendingHackUntil)
    menus.pause();
});
let pendingHackUntil = 0;
let last = performance.now(),
  acc = 0,
  fpsFrames = 0,
  fpsTime = 0,
  fps = 0;
let debug = false,
  clock = 0;
const p = sim.player;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  input.sensitivity = settings.sensitivity / 100;
  input.invert = settings.invert;
  audio.volume = settings.volume / 100;
  view.brightness = settings.brightness / 100;
  view.reduced = settings.reduced;
  document.body.classList.toggle('reduced', settings.reduced);
  const wheel = input.wheel;
  if (pendingHackUntil && pendingHackUntil < now) pendingHackUntil = 0;
  if (input.consume('Backquote')) view.setDebug((debug = overlay.toggleDebug()));
  if (input.consume('KeyP')) void overlay.toggleFallback(input.down('ShiftLeft') || input.down('ShiftRight'));

  if (input.consume('KeyF')) sim.toggleFlashlight();
  if (input.consume('KeyQ')) sim.cycleEquip();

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
  acc += sim.paused ? 0 : dt;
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
    if (active && !sim.paused) audio.consumeStep(view.rig.yaw);
    acc -= FIXED;
  }
  bridge.update(dt);
  if (!sim.paused) clock += dt;
  view.render(sim.paused ? 0 : dt, clock);
  audio.update(view.rig.yaw);
  if (!menus.open && sim.mission.status !== 'active') {
    input.enabled = false;
    input.clear();
    document.exitPointerLock?.();
    if (overlay.fallbackVisible) void overlay.toggleFallback();
    menus.show('Debrief');
  }
  hudRoot.hidden = menus.open;
  if (!menus.open) hud.update(sim, view.rig.yaw, wheel);
  overlay.setUplink(p.uplink);
  overlay.setPrompt(sim.prompt(controls));
  const bark = sim.guards.guards.find(
    (g) => g.bark && g.bark.until > sim.time && distance(p.position, g.position) < 18,
  )?.bark;
  const pickup = sim.lastPickup && sim.time - sim.lastPickup.time < 2.5 ? sim.lastPickup.text : null;
  overlay.setSubtitle(bark?.text ?? pickup);
  const label = p.equipped;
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
        [
          p.health + ' HP',
          sim.guards.threat.phase,
          sim.stats.timesSpotted + ' sightings',
          sim.operation?.stolen ? 'copied' : 'seeking',
          sim.operation?.prisoner.rescued ? 'rescued' : sim.operation?.prisoner.following ? 'escorting' : 'solo',
          p.hit?.at,
          p.hit?.from.x,
        ].join(' / '),
        'zones ' + [...sim.zones] + ' · ' + bridge.client.status + ' ' + bridge.code,
        'sounds ' + sim.lastSounds.map((s) => s.category) + ' · audio ' + (soundMuted ? 'muted' : 'on') + ' · ' + label,
        ...sim.guards.guards.map((g) => g.id + ' ' + g.mood + ' ' + g.suspicion.toFixed(2)),
      ].join('\n'),
    );
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
Object.assign(window, { ghostlink: { sim, view, bridge } });
