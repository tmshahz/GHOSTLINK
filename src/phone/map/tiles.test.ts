import { describe, expect, it } from 'vitest';
// Read-only import from the game's lane: the game's legend is the source of truth for tiles.
import { LEGEND } from '../../game/level/legend';
import { blocksSight, knowsTile, lowCover, tileKind } from './tiles';

describe('phone tile table', () => {
  const chars = Object.keys(LEGEND);

  it('has an entry for every character in the game legend', () => {
    expect(chars.filter((ch) => !knowsTile(ch))).toEqual([]);
  });

  it('draws the game sight blockers as walls or tall props', () => {
    for (const ch of chars) {
      if (LEGEND[ch].blocksSight) expect(blocksSight(tileKind(ch)), `'${ch}'`).toBe(true);
    }
  });

  it('draws the game low cover as low cover or a window sill', () => {
    for (const ch of chars) {
      if (!LEGEND[ch].lowCover) continue;
      const kind = tileKind(ch);
      expect(lowCover(kind) || kind === 'window', `'${ch}' -> ${kind}`).toBe(true);
    }
  });

  it('falls back to floor for characters it has never seen', () => {
    expect(knowsTile('§')).toBe(false);
    expect(tileKind('§')).toBe('floor');
  });
});
