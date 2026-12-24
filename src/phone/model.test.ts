import { describe, expect, it } from 'vitest';
import type { CompanionSnapshot, DeviceSnapshot, MapSnapshot } from '../shared/events';
import {
  actionLabel,
  blastRisk,
  buildingAt,
  buildingById,
  cameraGroups,
  cameraListName,
  carriedItems,
  chargeKind,
  defaultFloor,
  floorName,
  floorShort,
  floorsTopDown,
  formatMissionTime,
  guardLabel,
  nearestCameras,
  onLayer,
  placeLabel,
  reasonText,
  stepCamera,
} from './model';
import { MockSession } from './mock/session';
import { latestState, run } from './mock/testUtil';

function world(): { map: MapSnapshot; state: CompanionSnapshot } {
  const s = new MockSession();
  s.drain();
  return { map: s.map, state: latestState(run(s, 2))! };
}

const charge = (actions: string[], state: DeviceSnapshot['state'] = {}): DeviceSnapshot => ({
  id: 'c',
  type: 'charge',
  name: 'Charge',
  zone: 'kit',
  position: { x: 0, z: 0 },
  state,
  actions,
});

describe('phone model helpers', () => {
  it('names floors', () => {
    expect([-2, -1, 0, 1, 2].map(floorShort)).toEqual(['B2', 'B', 'G', '1', '2']);
    const { map } = world();
    const main = buildingById(map, 'main')!;
    const third = buildingById(map, 'third')!;
    expect(floorsTopDown(main)).toEqual([2, 1, 0]);
    expect(floorsTopDown(third)).toEqual([1, 0, -1]);
    expect(defaultFloor(third)).toBe(0);
    expect(floorName(third, -1)).toBe('Basement');
    expect(floorName(null, 3)).toBe('Floor 3');
  });

  it('finds buildings by point', () => {
    const { map } = world();
    expect(buildingAt(map, 120, 40)?.id).toBe('main');
    expect(buildingAt(map, 113.5, 184.5)).toBeNull();
  });

  it('labels guards and actions', () => {
    expect(guardLabel('g7')).toBe('G-07');
    expect(guardLabel('guard-12')).toBe('G-12');
    expect(guardLabel('colonel')).toBe('COLONEL');
    const light: DeviceSnapshot = { ...charge(['toggle'], { on: true }), type: 'light' };
    expect(actionLabel(light, 'toggle')).toBe('Kill light');
    expect(actionLabel({ ...light, state: { on: false } }, 'toggle')).toBe('Light on');
  });

  it('tells charges apart by state, then action, then name', () => {
    expect(chargeKind(charge([], { item: 'emp' }))).toBe('emp');
    expect(chargeKind(charge(['detonate']))).toBe('c4');
    expect(chargeKind(charge(['activate']))).toBe('noise-maker');
    expect(chargeKind({ ...charge([]), name: 'EMP charge' })).toBe('emp');
    expect(chargeKind({ ...charge(['detonate']), type: 'light' })).toBeNull();
  });

  it('groups cameras: grounds first, locked buildings flagged, current building first once owned', () => {
    const { map, state } = world();
    const groups = cameraGroups(map, state);
    expect(groups[0]).toMatchObject({ zone: 'exterior', owned: true, title: 'Exterior' });
    expect(groups.slice(1).every((g) => !g.owned)).toBe(true);
    const main = groups.find((g) => g.zone === 'main')!;
    expect(main.floors.map((f) => f.floor)).toEqual([2, 1, 0]);
    expect(nearestCameras(state).every((c) => c.zone === 'exterior')).toBe(true);

    const inside: CompanionSnapshot = {
      ...state,
      zones: ['exterior', 'warehouse'],
      player: { ...state.player, building: 'warehouse', floor: 0 },
      devices: state.devices.map((d) => (d.zone === 'warehouse' && d.type === 'camera' ? { ...d, actions: ['watch'] } : d)),
    };
    const again = cameraGroups(map, inside);
    expect(again[0]).toMatchObject({ zone: 'warehouse', owned: true });
    expect(again[1].zone).toBe('exterior');
    expect(new Set(nearestCameras(inside).map((c) => c.zone))).toEqual(new Set(['exterior', 'warehouse']));
  });

  it('splits outdoor cameras into the open grounds and the ring around each building', () => {
    const { map, state } = world();
    const ext = cameraGroups(map, state).find((g) => g.zone === 'exterior')!;
    const titles = ext.floors.map((f) => f.title);
    expect(titles[0]).toBe('Grounds');
    for (const f of ext.floors.slice(1)) {
      expect(f.title).toMatch(/^Around the /);
      const b = f.near!;
      for (const c of f.cameras) {
        const dx = Math.max(b.x - c.position.x, 0, c.position.x - (b.x + b.w));
        const dz = Math.max(b.z - c.position.z, 0, c.position.z - (b.z + b.h));
        expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(8);
      }
    }
    expect(ext.floors.reduce((n, f) => n + f.cameras.length, 0)).toBe(ext.total);

    const house = { ...map.buildings![0], name: 'Main house' };
    const cam = (name: string): DeviceSnapshot => ({ ...state.devices.find((d) => d.type === 'camera')!, name });
    expect(cameraListName(cam('Main house · front door'), house)).toBe('Front door');
    expect(cameraListName(cam('Main house Entry'), house)).toBe('Entry');
    expect(cameraListName(cam('Main house'), house)).toBe('Main house');
    expect(cameraListName(cam('Seawall, west gate'), null)).toBe('Seawall, west gate');
  });

  it('says where things are', () => {
    const { map, state } = world();
    const cam = state.devices.find((d) => d.id === 'cam-mb-data')!;
    expect(placeLabel(map, cam)).toMatch(/^Main building · 2/);
    expect(placeLabel(map, { position: { x: 1, z: 1 } })).toBe('Outdoors');
  });

  it('decides which layer a marker is drawn on', () => {
    const { map } = world();
    expect(onLayer(null, 0, {}, map)).toBe(true);
    expect(onLayer('main', 0, {}, map)).toBe(true);
    expect(onLayer('main', 2, {}, map)).toBe(false);
    expect(onLayer('main', 2, { main: 2 }, map)).toBe(true);
  });

  it('formats time and reasons', () => {
    expect(formatMissionTime(75.9)).toBe('01:15');
    expect(formatMissionTime(-3)).toBe('00:00');
    expect(reasonText('no-access')).toMatch(/not yours/);
    expect(reasonText('some-new-reason')).toBe('some new reason');
    expect(reasonText(undefined)).toBe('Rejected');
  });

  it('steps through cameras nearest first, wrapping, without reshuffling as the operative moves', () => {
    const { state } = world();
    const order = nearestCameras(state).map((c) => c.id);
    const d = nearestCameras(state).map((c) => Math.hypot(c.position.x - state.player.position.x, c.position.z - state.player.position.z));
    expect(order.length).toBeGreaterThan(3);
    expect(d[0]).toBeLessThanOrEqual(d[order.length - 1]);
    const moved = { ...state, player: { ...state.player, position: { x: 1, z: 1 } } };
    expect(stepCamera(order, order[0], 1, moved)).toBe(order[1]);
    expect(stepCamera(order, order[0], -1, state)).toBe(order[order.length - 1]);
    expect(stepCamera(order, order[order.length - 1], 1, state)).toBe(order[0]);
    // A network that is lost drops out of the round.
    expect(stepCamera(order, order[0], 1, { ...state, zones: [] })).toBe(order[0]);
  });

  it('asks twice only for C4 that would catch the operative', () => {
    const { state } = world();
    const at = state.player.position;
    const outside = { player: { ...state.player, building: null, floor: 0 } };
    const c4 = { ...charge(['detonate'], { kind: 'c4' }), position: { x: at.x + 5, z: at.z } };
    expect(blastRisk(outside, c4)).toBe(true);
    expect(blastRisk(outside, { ...c4, position: { x: at.x + 20, z: at.z } })).toBe(false);
    expect(blastRisk(outside, { ...c4, building: 'main', floor: 1 })).toBe(false);
    expect(blastRisk(outside, { ...c4, actions: ['trigger'], state: { kind: 'emp' } })).toBe(false);
  });

  it('lists smoke but never medkits or loose ammo in the kit', () => {
    const { state } = world();
    const inventory = (['smoke', 'medkit', 'tranq-darts', 'pistol-ammo', 'c4'] as const).map((kind) => ({ kind, name: kind, count: 1 }));
    expect(carriedItems({ player: { ...state.player, inventory } }).map((i) => i.kind)).toEqual(['smoke', 'c4']);
  });
});
