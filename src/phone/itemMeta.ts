import type { ItemKind } from '../shared/events';

export const ITEM_HINT: Record<ItemKind, string> = {
  'tranq-pistol': 'Silenced. Puts a guard to sleep. Aim on the laptop.',
  'tranq-darts': 'Darts feed the tranquilizer pistol.',
  pistol: 'Loud and lethal. Guards hear it from far away.',
  'pistol-ammo': 'Rounds feed the pistol.',
  knife: 'Lethal takedown from behind, up close.',
  knuckles: 'Knockout takedown up close. Nobody dies.',
  binoculars: 'Look at a guard and tag them: they show on the map.',
  'noise-maker': 'Throw it, or place it and fire it from the phone.',
  emp: 'Throw it, or place it and trigger it from the phone: cameras and lights go dark nearby.',
  c4: 'Place it on the laptop, detonate it from the phone. Lethal near the blast.',
  smoke: 'Throw it. Guards caught in the cloud are helpless until it clears.',
  medkit: 'Heals you to full when you pick it up.',
  'night-vision': 'See in the dark. Bright light blinds you while you wear them.',
  thermal: 'Shows people and cameras as heat.',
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
  smoke: 'SMOKE',
  medkit: 'MEDKIT',
  'night-vision': 'NVG',
  thermal: 'IR',
};

/** What the count means for an item. */
export function countLabel(kind: ItemKind, count: number): string {
  if (kind === 'tranq-pistol' || kind === 'pistol') return `${count} rds`;
  if (kind === 'knife' || kind === 'knuckles' || kind === 'binoculars' || kind === 'night-vision' || kind === 'thermal') return '';
  return `×${count}`;
}
