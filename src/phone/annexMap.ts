/**
 * Read-only MAP snapshot built from the real annex level.
 * Mock mode uses this so the phone map matches the laptop without talking to the game.
 */
import { annex } from '../game/level/annex';
import type { MapSnapshot } from '../shared/events';

export function annexMapSnapshot(): MapSnapshot {
  return {
    levelId: annex.id,
    name: annex.name,
    width: annex.tiles[0]?.length ?? 0,
    height: annex.tiles.length,
    tiles: annex.tiles,
    interiors: annex.interiors.map(({ id, name, x, z, w, h }) => ({ id, name, x, z, w, h })),
    rooms: annex.rooms.map(({ id, name, x, z, w, h }) => ({ id, name, x, z, w, h })),
  };
}

export function roomAt(map: MapSnapshot, x: number, z: number): string | null {
  for (const r of map.rooms) {
    if (x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.h) return r.id;
  }
  return null;
}
