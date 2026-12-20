import { describe, expect, it } from 'vitest';
import { annex } from '../game/level/annex';
import { annexMapSnapshot, roomAt } from './annexMap';

describe('annexMapSnapshot', () => {
  it('mirrors the real annex tiles and rooms', () => {
    const map = annexMapSnapshot();
    expect(map.levelId).toBe(annex.id);
    expect(map.tiles).toEqual(annex.tiles);
    expect(map.rooms.map((r) => r.id)).toEqual(annex.rooms.map((r) => r.id));
    expect(map.width).toBe(48);
    expect(map.height).toBe(38);
  });

  it('places the office terminal inside the admin office', () => {
    const map = annexMapSnapshot();
    expect(roomAt(map, 13.5, 8.5)).toBe('office');
    expect(roomAt(map, 2.5, 35.5)).toBeNull();
  });
});
