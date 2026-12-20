import type { ItemKind } from '../shared/events';

export const ITEM_HINT: Record<ItemKind, string> = {
  'tranq-pistol': 'Tranq: click a guard on the laptop',
  'tranq-darts': 'Darts feed the pistol. Pick them up on the laptop.',
  'noise-maker': 'Noise-maker: click a spot on the laptop to throw',
  emp: 'EMP: click a spot on the laptop to throw',
  pistol: 'Pistol: loud and lethal',
  'pistol-ammo': 'Rounds feed the pistol',
  knife: 'Knife: lethal takedown up close',
  knuckles: 'Knuckle duster: knockout up close',
  binoculars: 'Binoculars: look and tag guards',
  c4: 'C4: place it, detonate from the map',
};

export const ITEM_SHORT: Record<ItemKind, string> = {
  'tranq-pistol': 'TRANQ',
  'tranq-darts': 'DARTS',
  'noise-maker': 'NOISE',
  emp: 'EMP',
  pistol: 'PISTOL',
  'pistol-ammo': 'AMMO',
  knife: 'KNIFE',
  knuckles: 'KNUCKLES',
  binoculars: 'BINOCS',
  c4: 'C4',
};
