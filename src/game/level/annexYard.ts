import type { LevelDefinition } from './types';

/**
 * Milestone map: "Annex Loading Yard" (brief §31, extended with an outdoor approach).
 *
 * The operative starts in the fenced loading yard at night (rain, fog, a guard booth,
 * a parked truck), walks in through the open loading door into the loading bay, then
 * through an inner doorway into the dark security room. A camera watches the exit door
 * on the north wall. The Ghostlink access point (terminal 'A') is on the west wall.
 *
 * Coordinates: x = column (east), z = row (south). Tile (c, r) spans x∈[c,c+1], z∈[r,r+1].
 * Legend: see legend.ts.
 */
// prettier-ignore
const TILES = [
  //         1111111111222222222233
  //1234567890123456789012345678901
  'FFFFFFFFFF###############X######', // 0  north fence + building north wall, exit X at col 25
  'F,,,,,,,,,#....................#', // 1  security room
  'F,,,,,,,,,#..kkk.............R.#', // 2
  'F,,,,,,,,,#..................R.#', // 3
  'F,,,,,,,,,#..........kk......R.#', // 4
  'F,,,,,,,,,#A.................R.#', // 5  'A' = Ghostlink access terminal
  'F,,,,,,,,,#....................#', // 6
  'F,,,,,,,,,#########__###########', // 7  inner wall, doorway at cols 19-20
  'F,,,,,,,,,#....................#', // 8  loading bay
  'F,,,,,,,,,#.CC..........C......#', // 9
  'F,,,,,,,,,#.CC.............CC..#', // 10
  'F,,,,,,,,,#....................#', // 11
  'F,,,,,,,,,####____##############', // 12 south wall, open loading door at cols 14-17
  'F,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,F', // 13 loading yard
  'F,,,,,,,,,,,,,,,,,,,TTTTT,,,,,,F', // 14 parked truck
  'F,,,,,,,,,,,,,,,,,,,TTTTT,,,,,,F', // 15
  'F,,,,,,,CC,,,,,,,,,,,,,,,,,,,,,F', // 16
  'F,,##,,,,,,,,,,,,,,,,,,,,,,,,,,F', // 17 guard booth
  'F,,##,,,,,,,,,,,,,,,,,,,,,,,,,,F', // 18
  'F,,,,P,,,,,,,,,,,,,,,,,,,,,,,,,F', // 19 player spawn
  'F,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,F', // 20
  'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF', // 21 south fence
];

const PI = Math.PI;

export const annexYard: LevelDefinition = {
  id: 'annex-yard',
  name: 'Obsidian Annex — Loading Yard',
  objective: 'Get inside and leave through the security room exit without being seen.',
  tiles: TILES,
  interiors: [{ id: 'annex', name: 'Obsidian Annex', x: 10, z: 0, w: 22, h: 13, wallHeight: 3.2 }],
  ambient: { outdoor: 0.18, indoor: 0.06 },
  startingZones: ['utilities'],
  devices: [
    // --- Utilities zone (controllable from the start: the handler already owns it) ---
    { id: 'lamp-yard', type: 'light', name: 'Yard floodlight pole', position: { x: 12.5, z: 17.5 }, networkZone: 'utilities',
      height: 5.5, radius: 4.5, intensity: 0.75, color: 0xcfdcff, fixture: 'pole', on: true, castShadow: true },
    { id: 'flood-dock', type: 'light', name: 'Loading dock flood', position: { x: 16, z: 13.25 }, networkZone: 'utilities',
      height: 3.6, radius: 3.6, intensity: 0.85, color: 0xe9f0ff, fixture: 'flood', on: true },
    { id: 'lamp-bay', type: 'light', name: 'Loading bay fluorescent', position: { x: 20.5, z: 9.8 }, networkZone: 'utilities',
      height: 3.0, radius: 4.2, intensity: 0.8, color: 0xdbe9ff, fixture: 'fluorescent', on: true },

    { id: 'lamp-booth', type: 'light', name: 'Guard booth lamp', position: { x: 5.15, z: 18.2 }, networkZone: 'utilities',
      height: 2.1, radius: 3.2, intensity: 0.45, color: 0xffcf8a, fixture: 'desk', on: true },

    // --- Security zone (needs a breach from the access terminal) ---
    { id: 'lamp-desk', type: 'light', name: 'Security desk lamp', position: { x: 14, z: 1.6 }, networkZone: 'security',
      height: 1.2, radius: 2.6, intensity: 0.6, color: 0xffd7a0, fixture: 'desk', on: true },
    { id: 'lamp-exit', type: 'light', name: 'Exit door light', position: { x: 25.5, z: 1.1 }, networkZone: 'security',
      height: 2.8, radius: 3.0, intensity: 0.75, color: 0xdfe8ff, fixture: 'fluorescent', on: true },
    { id: 'cam-exit', type: 'camera', name: 'Exit camera', position: { x: 28.6, z: 1.2 }, networkZone: 'security',
      height: 2.7, facing: 2.9, sweep: 0.55, sweepPeriod: 8, fov: 0.95, range: 8.5 },
    { id: 'term-sec', type: 'terminal', name: 'Security terminal', position: { x: 11.5, z: 5.5 }, networkZone: 'security',
      grantsZone: 'security', useRadius: 1.6 },
    { id: 'door-exit', type: 'door', name: 'Service exit', position: { x: 25.5, z: 0.5 }, networkZone: 'security',
      locked: false, isExit: true },
  ],
  guards: [
    {
      id: 'g1', type: 'standard', name: 'Night guard', spawn: { x: 19.5, z: 9.5 }, networkZone: 'security',
      equipment: ['flashlight', 'radio'], loop: true,
      route: [
        { x: 19.5, z: 7.5 },
        { x: 16.5, z: 3.5, wait: 2, look: PI },
        { x: 24.5, z: 2.5, wait: 2.5, look: -PI / 2 },
        { x: 24.5, z: 5.5 },
        { x: 19.5, z: 7.5 },
        { x: 19.5, z: 10.5 },
        { x: 26.5, z: 11.5, wait: 2, look: 0 },
        { x: 14.5, z: 11.5, wait: 2.5, look: PI / 2 },
        { x: 19.5, z: 8.5 },
      ],
    },
  ],
};
