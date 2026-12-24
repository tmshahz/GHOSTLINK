export const combat = {
  health: 5,
  immunity: 0.6,
  shove: 0.95,
  meleeDelay: 1.5,
  blast: 3,
  range: 18,
  reacquire: 16, // After losing the trail, close the gap before committing to a fresh aim.
  windup: 0.8,
  interval: 1.2,
  shooters: 2,
  baseAccuracy: 0.88,
  distancePenalty: 0.65,
  dark: 0.16,
  sprint: 0.52,
  low: 0.64,
  sleep: 45,
  stir: 5,
  dartMemory: 20,
  stagger: 0.65,
  body: 2,
  heavy: 3,
  headRadius: 0.235,
  smokeRadius: 3.5,
  smokeDuration: 7,
  outageRange: 10,
} as const;

export const vision = {
  eyeHeight: 1.65, // Guard eye height in metres.
  range: 9, // Guard sight distance in metres.
  fov: 1.6, // Full horizontal guard field in radians.
  base: 1.04, // Suspicion per second at full light and walking speed at 5 m.
  falloff: 0.07, // Linear distance penalty per metre beyond the reference point.
  reference: 5, // Reference distance in metres.
  ambient: 0.065, // Minimum light factor in pitch darkness.
  still: 0.64, // Motion multiplier at rest.
  walkSpeed: 2.8, // Speed at which motion reaches the walking multiplier.
  sprint: 1.4, // Maximum motion multiplier.
  crouch: 0.42, // Smaller silhouette behind and between cover.
  peripheral: 0.6, // Maximum penalty at the edge of the cone.
  near: 1.5, // Point-blank recognition distance.
  nearRate: 2.5, // Minimum rate inside point-blank distance.
  personalLight: 0.6, // Exposure floor when carrying a lit flashlight.
  torchRate: 0.54, // A visible lit torch stands out even at rest.
  beamRange: 8, // Distance over which direct glare draws attention.
  beamHalfAngle: 0.42, // Player beam half-width in radians.
  beamRate: 0.86, // Minimum rate when looking into the beam.
  lampRange: 9, // Guard flashlight reach.
  lampHalfAngle: 0.42, // Guard flashlight half-width in radians.
  lampLight: 0.8, // Brightness in a guard's beam.
  overlook: 3, // A mounted camera sees over nearby low cover.
  focused: 1.15, // Multiplier when a guard is paying attention.
  decay: 0.22, // Suspicion lost per unseen second.
  stale: 30, // Lifetime of a frozen camera fix in seconds.
};

export const behavior = {
  walk: 1.35, // Patrol and return speed in m/s.
  investigate: 2.1, // Brisk movement toward evidence.
  run: 3.4, // Pursuit and emergency dispatch speed.
  turn: 4, // Maximum turn speed in rad/s.
  scan: 0.14, // Gentle patrol gaze offset, radians either side of travel.
  scanPeriod: 4.8, // Seconds for a full walking glance.
  notice: 0.35, // Suspicion needed to stop and look.
  quiet: 2, // Delay before checking a weak stimulus.
  inspect: 3.5, // Seconds looking around at an investigation site.
  search: 10, // Seconds checking nearby hiding spots.
  radius: 6, // Search radius in metres.
  lose: 8, // Seconds out of view before pursuit becomes search.
  catch: 1, // Contact distance in metres.
  radio: 20, // Local radio radius before facility-wide alert.
  camera: 6, // Distance to notice a disabled device.
  blocked: 2, // Pause at a newly locked door.
  bark: 2.5, // Subtitle lifetime.
  loud: 0.7, // Minimum intensity to investigate immediately.
  muffled: 0.5, // Fraction of hearing radius through walls.
};
