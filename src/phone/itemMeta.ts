import type { ItemKind } from '../shared/events';

export const ITEM_HINT: Record<ItemKind, string> = {
  'tranq-pistol': 'Tranq: click a guard on the laptop',
  'tranq-darts': 'Darts feed the pistol. Pick them up on the laptop.',
  'noise-maker': 'Noise-maker: click a spot on the laptop to throw',
  emp: 'EMP: click a spot on the laptop to throw',
};

export const ITEM_SHORT: Record<ItemKind, string> = {
  'tranq-pistol': 'TRANQ',
  'tranq-darts': 'DARTS',
  'noise-maker': 'NOISE',
  emp: 'EMP',
};
