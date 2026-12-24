/**
 * A live camera feed. It slides up over whatever you were doing (the map stays visible above it)
 * and closing it, with X or a swipe down, uncovers exactly that. Swipe sideways or use the arrows
 * for the next camera, tap a guard to tag them, one big button to switch the camera off.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { CompanionSnapshot, DeviceSnapshot, MapSnapshot } from '../../shared/events';
import { gameRate } from '../clock';
import { buzz } from '../haptics';
import { IconChevron, IconClose, IconMap } from '../icons';
import { cameraOnline, distance, guardLabel, nearestCameras, placeLabel, reasonText, stepCamera } from '../model';
import { RemoteHackButton, useCountdown } from '../ui';
import type { GhostlinkState } from '../useGhostlink';

const CLOSE_PX = 70;
const SWIPE_PX = 50;

export function Feed({
  g,
  map,
  state,
  cam,
  onClose,
  onShowOnMap,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  cam: DeviceSnapshot;
  onClose: () => void;
  /** Null when the map is already behind the feed. */
  onShowOnMap: ((cameraId: string) => void) | null;
}) {
  // Nearest first, fixed when the feed opens: "next" must not reshuffle while the operative runs.
  const [order] = useState(() => nearestCameras(state).map((c) => c.id));
  const [tags, setTags] = useState<Record<string, string>>({});
  const [lastTag, setLastTag] = useState<{ enemyId: string; requestId: string } | null>(null);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    setTags({});
    setLastTag(null);
  }, [cam.id]);

  const paused = Boolean(state.mission.paused);
  const online = cameraOnline(cam);
  const backIn = Math.ceil(useCountdown(Number(cam.state.secondsLeft ?? 0), gameRate(state), state));
  const frame = g.frame?.cameraId === cam.id ? g.frame : null;
  const stale = frame !== null && Date.now() - frame.receivedAt > 2200;
  const live = frame !== null && online && !stale && !paused;
  const total = Math.max(order.length, 1);
  const step = (dir: 1 | -1) => {
    const next = stepCamera(order, cam.id, dir, state);
    if (next !== cam.id) g.watch(next);
  };

  const onDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    start.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dy = e.clientY - s.y;
    setDrag(dy > 8 && dy > Math.abs(e.clientX - s.x) ? dy : 0);
  };
  const onUp = (e: ReactPointerEvent) => {
    const s = start.current;
    start.current = null;
    setDrag(0);
    if (!s || e.type === 'pointercancel') return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (dy > CLOSE_PX && dy > Math.abs(dx)) onClose();
    else if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  };

  const tagResult = lastTag ? g.results[lastTag.requestId] : undefined;
  const note = tagResult
    ? tagResult.accepted
      ? `${guardLabel(lastTag!.enemyId)} tagged: they stay on the map`
      : reasonText(tagResult.reason)
    : live && frame.targets.length
      ? `${frame.targets.length} in view · tap to tag`
      : live
        ? 'Nobody in view'
        : '';

  return (
    <section
      className="feed"
      aria-label={`${cam.name} feed`}
      style={drag ? { transform: `translateY(${drag}px)`, animation: 'none' } : undefined}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <header className="feed-head">
        <div>
          <h2>{cam.name}</h2>
          <p>
            {placeLabel(map, cam)} · {Math.round(distance(cam.position, state.player.position))} m
          </p>
        </div>
        {onShowOnMap && (
          <button type="button" className="square" aria-label="Show on map" onClick={() => onShowOnMap(cam.id)}>
            <IconMap />
          </button>
        )}
        <button type="button" className="square" aria-label="Close feed" onClick={onClose}>
          <IconClose />
        </button>
      </header>

      <div className={`feed-frame ${live ? '' : 'dark'}`} style={{ aspectRatio: frame ? `${frame.width} / ${frame.height}` : '16 / 9' }}>
        {frame && <img src={frame.image} alt={`${cam.name} live`} draggable={false} />}
        {live &&
          frame.targets.map((t) => {
            const res = tags[t.enemyId] ? g.results[tags[t.enemyId]] : undefined;
            const pending = Boolean(tags[t.enemyId] && !res);
            const tagged = t.tagged || Boolean(res?.accepted);
            const [u, v, w, h] = t.box;
            return (
              <button
                key={t.enemyId}
                type="button"
                className={`target ${tagged ? 'tagged' : ''} ${pending ? 'pending' : ''}`}
                style={{ left: `${u * 100}%`, top: `${v * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
                aria-label={tagged ? `${guardLabel(t.enemyId)} tagged` : `Tag ${guardLabel(t.enemyId)}`}
                onClick={() => {
                  if (tagged || pending) return;
                  const requestId = g.tag(t.enemyId, cam.id);
                  setTags((m) => ({ ...m, [t.enemyId]: requestId }));
                  setLastTag({ enemyId: t.enemyId, requestId });
                  buzz(15);
                }}
              >
                <span>{tagged ? '◆' : pending ? 'Sent' : 'Tag'}</span>
              </button>
            );
          })}
        {!live && (
          <div className="feed-state" role="status">
            {paused ? 'Paused' : !online ? 'Camera off' : frame ? 'Signal lost' : 'Connecting'}
            {!paused && !online && backIn > 0 && <small>Back in {backIn}</small>}
          </div>
        )}
      </div>

      <p className={`feed-note ${tagResult && !tagResult.accepted ? 'bad' : ''}`} role="status">
        <span>{note}</span>
        <span>
          {Math.max(1, order.indexOf(cam.id) + 1)}/{total}
        </span>
      </p>

      <div className="feed-bar">
        <button type="button" className="square big" aria-label="Previous camera" onClick={() => step(-1)} disabled={total < 2}>
          <IconChevron dir="left" />
        </button>
        <RemoteHackButton g={g} state={state} cam={cam} />
        <button type="button" className="square big" aria-label="Next camera" onClick={() => step(1)} disabled={total < 2}>
          <IconChevron dir="right" />
        </button>
      </div>
    </section>
  );
}
