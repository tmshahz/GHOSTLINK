import { describe, expect, it } from 'vitest';
import type { CompanionSnapshot, DeviceSnapshot, MapSnapshot } from '../shared/events';
import {
  actionLabel,
  buildingAt,
  buildingById,
  cameraGroups,
  chargeKind,
  defaultFloor,
  floorName,
  floorShort,
  floorsTopDown,
  formatMissionTime,
  guardLabel,
  needsConfirm,
  onLayer,
  placeLabel,
  reasonText,
  watchableCameras,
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
    expect(needsConfirm('detonate')).toBe(true);
    expect(needsConfirm('trigger')).toBe(false);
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
    expect(watchableCameras(map, state).every((c) => c.zone === 'exterior')).toBe(true);

    const inside: CompanionSnapshot = {
      ...state,
      zones: ['exterior', 'warehouse'],
      player: { ...state.player, building: 'warehouse', floor: 0 },
      devices: state.devices.map((d) => (d.zone === 'warehouse' && d.type === 'camera' ? { ...d, actions: ['watch'] } : d)),
    };
    const again = cameraGroups(map, inside);
    expect(again[0]).toMatchObject({ zone: 'warehouse', owned: true });
    expect(again[1].zone).toBe('exterior');
    expect(watchableCameras(map, inside)[0].zone).toBe('warehouse');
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
});
