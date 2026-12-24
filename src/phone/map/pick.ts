/**
 * What a tap on the map means. Things close together are ambiguous under a thumb, so `pickAll`
 * returns every candidate and the screen lets the player choose instead of guessing.
 */
export type MapTarget =
  | { kind: 'device'; id: string }
  | { kind: 'enemy'; id: string }
  | { kind: 'extraction' }
  | { kind: 'ghost' }
  | { kind: 'building'; id: string };

export interface HitSpot {
  target: MapTarget;
  x: number;
  y: number;
}

export interface BuildingSpot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A thumb reaches this far (px): a 52 px wide target around every icon. */
export const REACH = 26;
/** Closer calls than this (px) are the player's to make. */
export const TOO_CLOSE = 14;
export const MAX_CHOICES = 5;

export function pickAll(spots: readonly HitSpot[], x: number, y: number): MapTarget[] {
  const near = spots
    .map((s) => ({ target: s.target, d: Math.hypot(s.x - x, s.y - y) }))
    .filter((s) => s.d <= REACH)
    .sort((a, b) => a.d - b.d);
  return near.filter((s) => s.d - near[0].d <= TOO_CLOSE).slice(0, MAX_CHOICES).map((s) => s.target);
}

export function buildingUnder(buildings: readonly BuildingSpot[], x: number, y: number): MapTarget | null {
  const b = buildings.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
  return b ? { kind: 'building', id: b.id } : null;
}

export function sameTarget(a: MapTarget, b: MapTarget): boolean {
  return a.kind === b.kind && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');
}
