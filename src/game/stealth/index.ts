import type { LevelDefinition } from '../level/types';
import type { StealthSystem } from '../sim/types';
import { CameraNetwork } from './cameras';

export function createStealthSystem(_level: LevelDefinition): StealthSystem {
  return new CameraNetwork();
}
