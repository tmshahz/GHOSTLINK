/**
 * Vibration for the phone. Browsers refuse (and log an error) until the page has had a user
 * gesture, so skip it until then; also skip where the API is missing (iOS Safari).
 */
export function buzz(pattern: number | number[]): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return;
    navigator.vibrate(pattern);
  } catch {
    /* unsupported */
  }
}

/** The phone asks for less movement (Settings > Accessibility). */
export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
