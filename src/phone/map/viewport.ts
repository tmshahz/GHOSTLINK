/**
 * Pan and zoom maths for the phone map (pure). A view is the world point at the centre of
 * the screen and a scale in screen pixels per metre. North-up: x → right, z → down.
 */
export interface View {
  cx: number;
  cz: number;
  /** Screen px per metre. */
  scale: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface Bounds {
  width: number;
  height: number;
}

export const MAX_SCALE = 28;

/** Scale that fits the whole map. */
export function fitScale(map: Bounds, size: Size, pad = 0.96): number {
  return Math.max(0.05, Math.min(size.w / map.width, size.h / map.height) * pad);
}

export function fitView(map: Bounds, size: Size): View {
  return { cx: map.width / 2, cz: map.height / 2, scale: fitScale(map, size) };
}

export function clampView(v: View, map: Bounds, size: Size): View {
  const scale = Math.min(MAX_SCALE, Math.max(fitScale(map, size) * 0.9, v.scale));
  // Keep the centre inside the map, with half a screen of slack so edges can be centred.
  const slackX = size.w / scale / 2;
  const slackZ = size.h / scale / 2;
  const cx = clamp(v.cx, Math.min(map.width / 2, slackX * 0.3), Math.max(map.width / 2, map.width - slackX * 0.3));
  const cz = clamp(v.cz, Math.min(map.height / 2, slackZ * 0.3), Math.max(map.height / 2, map.height - slackZ * 0.3));
  return { cx, cz, scale };
}

export function toScreen(v: View, size: Size, x: number, z: number): [number, number] {
  return [(x - v.cx) * v.scale + size.w / 2, (z - v.cz) * v.scale + size.h / 2];
}

export function toWorld(v: View, size: Size, sx: number, sy: number): [number, number] {
  return [(sx - size.w / 2) / v.scale + v.cx, (sy - size.h / 2) / v.scale + v.cz];
}

/** Zoom by `factor`, keeping the world point under (sx, sy) where it is on screen. */
export function zoomAt(v: View, size: Size, sx: number, sy: number, factor: number, map?: Bounds): View {
  const [wx, wz] = toWorld(v, size, sx, sy);
  let scale = v.scale * factor;
  if (map) scale = Math.min(MAX_SCALE, Math.max(fitScale(map, size) * 0.9, scale));
  else scale = Math.min(MAX_SCALE, scale);
  return { scale, cx: wx - (sx - size.w / 2) / scale, cz: wz - (sy - size.h / 2) / scale };
}

export function panBy(v: View, dx: number, dy: number): View {
  return { ...v, cx: v.cx - dx / v.scale, cz: v.cz - dy / v.scale };
}

/** A view that fits a rectangle (with padding in px). */
export function focusRect(r: { x: number; z: number; w: number; h: number }, size: Size, padPx = 36): View {
  const scale = Math.min(MAX_SCALE, Math.min((size.w - padPx * 2) / r.w, (size.h - padPx * 2) / r.h));
  return { cx: r.x + r.w / 2, cz: r.z + r.h / 2, scale: Math.max(0.05, scale) };
}

export function lerpView(a: View, b: View, t: number): View {
  if (t <= 0) return { ...a };
  if (t >= 1) return { ...b };
  const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  // Interpolate scale in log space so zooming feels even.
  const scale = Math.exp(Math.log(a.scale) + (Math.log(b.scale) - Math.log(a.scale)) * e);
  return { cx: a.cx + (b.cx - a.cx) * e, cz: a.cz + (b.cz - a.cz) * e, scale };
}

export function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n));
}
