/**
 * Guards who work outside. Patrols inside a building live in that building's own plan.
 * Stops are world tiles [x, z]. Keep them out of the ground reserved for the buildings
 * (agents/tasks/016), which may still grow.
 */
import type { GuardDefinition } from './types';

export interface OutdoorPatrol {
  name: string;
  stops: [x: number, z: number][];
  type?: GuardDefinition['type'];
}

export const outdoorPatrols: OutdoorPatrol[] = [
  { name: 'Jetty west', stops: [[116, 161], [101, 161]] },
  { name: 'Jetty east', stops: [[129, 158], [141, 158]] },
  { name: 'Seawall', stops: [[100, 147], [112, 147]] },
  { name: 'Freight west', stops: [[44, 136], [96, 136]] },
  { name: 'Freight east', stops: [[143, 135], [200, 135]] },
  { name: 'Drive', stops: [[112, 128], [112, 122], [103, 122], [103, 129]] },
  { name: 'West garden', stops: [[80, 112], [80, 70]] },
  { name: 'East garden', stops: [[158, 117], [158, 74]] },
  { name: 'Forecourt', stops: [[98, 64], [141, 64]] },
  { name: 'Motor pool', stops: [[137, 56], [150, 56]], type: 'heavy' },
  { name: 'Rear watch', stops: [[95, 8], [145, 8]] },
  { name: 'Orchard', stops: [[79, 46], [79, 13]] },
];
