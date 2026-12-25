/**
 * The storm, as a pure function of mission time. The renderer lights the sky with it, the sound
 * follows it with thunder, and the simulation uses it to expose the operative.
 */

/** Lightning brightness, 0 (dark) to 1. */
export function lightning(time: number) {
  const phase = (time + 25) % 37;
  const elapsed = phase > 11 ? phase - 11 : phase;
  return elapsed < 0.62 ? Math.sin((Math.PI * elapsed) / 0.62) * Math.exp(-elapsed * 3.3) : 0;
}
