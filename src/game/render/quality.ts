export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityConfig {
  tier: QualityTier;
  pixelRatioCap: number;
  maxPixels: number;
  shadowMapSize: number;
  torchShadowSize: number;
  shadowedLamps: number;
  unshadowedLamps: number;
  guardSpotLights: number;
  guardShadowLights: number;
  torchShadow: boolean;
  rainDrops: number;
  bloom: boolean;
  bloomScale: number;
  postProcess: boolean;
  grain: boolean;
  ao: boolean;
}

const PRESETS: Record<QualityTier, QualityConfig> = {
  low: {
    tier: 'low',
    pixelRatioCap: 1.0,
    maxPixels: 1_200_000,
    shadowMapSize: 512,
    torchShadowSize: 512,
    shadowedLamps: 2,
    unshadowedLamps: 6,
    guardSpotLights: 1,
    guardShadowLights: 0,
    torchShadow: false,
    rainDrops: 700,
    bloom: false,
    bloomScale: 0.25,
    postProcess: true,
    grain: false,
    ao: false,
  },
  medium: {
    tier: 'medium',
    pixelRatioCap: 1.35,
    maxPixels: 2_100_000,
    shadowMapSize: 1024,
    torchShadowSize: 1024,
    shadowedLamps: 4,
    unshadowedLamps: 6,
    guardSpotLights: 2,
    guardShadowLights: 1,
    torchShadow: true,
    rainDrops: 1400,
    bloom: true,
    bloomScale: 0.5,
    postProcess: true,
    grain: true,
    ao: false,
  },
  high: {
    tier: 'high',
    pixelRatioCap: 1.6,
    maxPixels: 2_600_000,
    shadowMapSize: 1024,
    torchShadowSize: 2048,
    shadowedLamps: 6,
    unshadowedLamps: 6,
    guardSpotLights: 3,
    guardShadowLights: 1,
    torchShadow: true,
    rainDrops: 2200,
    bloom: true,
    bloomScale: 0.5,
    postProcess: true,
    grain: true,
    ao: true,
  },
};

export function parseQualityTier(): QualityTier {
  if (typeof location === 'undefined') return 'medium';
  const raw = new URLSearchParams(location.search).get('quality')?.toLowerCase() ?? localStorage.getItem('ghost-quality');
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  return 'medium';
}

export function getQualityConfig(tier: QualityTier = parseQualityTier()): QualityConfig {
  return PRESETS[tier];
}
