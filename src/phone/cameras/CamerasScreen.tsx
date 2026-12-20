/**
 * Cameras (vision §6.2): feeds grouped by network and floor. Outside cameras from the start,
 * a building's after its breach. The viewer streams CAMERA_FRAMEs; tap a guard to tag them.
 */
import { useEffect, useRef, useState } from 'react';
import type { CompanionSnapshot, DeviceSnapshot, MapSnapshot } from '../../shared/events';
import { buzz } from '../haptics';
import { DeviceIcon, IconChevron, IconClose, IconLock, IconMap } from '../icons';
import { cameraGroups, cameraListName, cameraOnline, deviceStatus, formatMissionTime, guardLabel, placeLabel, reasonText, secondsLeft, watchableCameras } from '../model';
import type { GhostlinkState } from '../useGhostlink';

export function CamerasScreen({
  g,
  map,
  state,
  onShowOnMap,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  onShowOnMap: (cameraId: string) => void;
}) {
  const groups = cameraGroups(map, state);
  const watching = g.watching ? state.devices.find((d) => d.id === g.watching) : null;

  return (
    <div className="stack cams">
      {watching && (
        <FeedViewer g={g} map={map} state={state} cam={watching} onShowOnMap={onShowOnMap} />
      )}
      {!watching && (
        <section className="panel hint-panel">
          <p>
            Pick a camera to watch. Guards it can see show on the map while you watch, and you can tag them from the feed.
          </p>
        </section>
      )}
      {groups.length === 0 && (
        <section className="panel">
          <p className="dim">No cameras on this level.</p>
        </section>
      )}
      {groups.map((grp) => (
        <section key={grp.zone} className={`panel cam-group ${grp.owned ? 'owned' : 'locked'}`}>
          <header className="cam-group-head">
            <div className="panel-title">{grp.title.toUpperCase()}</div>
            {grp.owned ? (
              <span className="chip ghost">{grp.total} LIVE</span>
            ) : (
              <span className="chip lock">
                <IconLock size={13} /> {grp.total} LOCKED
              </span>
            )}
          </header>
          {!grp.owned && (
            <p className="lock-note">
              {grp.building ? `Get inside the ${grp.building.name.toLowerCase()} and run the breach to unlock every camera on every floor.` : 'Breach this network to view these cameras.'}
            </p>
          )}
          {!grp.owned && (
            <div className="lock-floors">
              {grp.floors.map((fl) => (
                <span key={fl.title}>
                  {fl.title} · {fl.cameras.length}
                </span>
              ))}
            </div>
          )}
          {grp.owned && grp.floors.map((fl) => (
            <div key={fl.title} className="cam-floor">
              {grp.floors.length > 1 || fl.floor !== null ? <div className="cam-floor-title">{fl.title}</div> : null}
              {fl.cameras.map((c) => (
                <CamRow key={c.id} c={c} name={cameraListName(c, fl.near)} on={g.watching === c.id} onWatch={() => g.watch(g.watching === c.id ? null : c.id)} />
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

function CamRow({ c, name, on, onWatch }: { c: DeviceSnapshot; name: string; on: boolean; onWatch: () => void }) {
  const can = c.actions.includes('watch');
  const online = cameraOnline(c);
  return (
    <button type="button" className={`cam-row ${on ? 'on' : ''} ${can ? '' : 'locked'}`} disabled={!can} onClick={onWatch}>
      <span className={`cam-ico ${online ? 'bad' : 'ghost'}`}>
        <DeviceIcon type="camera" />
      </span>
      <span className="cam-name">{name}</span>
      <span className={`cam-state ${online ? '' : 'off'}`}>{on ? 'WATCHING' : deviceStatus(c).toUpperCase()}</span>
    </button>
  );
}

function FeedViewer({
  g,
  map,
  state,
  cam,
  onShowOnMap,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  cam: DeviceSnapshot;
  onShowOnMap: (cameraId: string) => void;
}) {
  const frame = g.frame && g.frame.cameraId === cam.id ? g.frame : null;
  const [, setTick] = useState(0);
  const [tags, setTags] = useState<Record<string, string>>({});
  const [lastTag, setLastTag] = useState<{ enemyId: string; requestId: string } | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const root = useRef<HTMLElement>(null);

  // A camera picked from far down the list starts a feed above the fold: bring it into view.
  useEffect(() => {
    root.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [cam.id]);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    setTags({});
    setLastTag(null);
  }, [cam.id]);

  const list = watchableCameras(map, state);
  const idx = list.findIndex((c) => c.id === cam.id);
  const step = (dir: 1 | -1) => {
    if (list.length < 2) return;
    const next = list[(idx + dir + list.length) % list.length];
    g.watch(next.id);
  };

  const online = cameraOnline(cam);
  const stale = frame ? Date.now() - frame.receivedAt > 2200 : false;
  const lastResult = lastTag ? g.results[lastTag.requestId] : undefined;

  return (
    <section ref={root} className="feed panel ghost" aria-label={`${cam.name} feed`}>
      <div
        className="feed-frame"
        style={{ aspectRatio: frame ? `${frame.width} / ${frame.height}` : '16 / 9' }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('.target')) return;
          swipe.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s) return;
          const dx = e.clientX - s.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.5) step(dx < 0 ? 1 : -1);
        }}
      >
        {frame && <img src={frame.image} alt={`${cam.name} live`} draggable={false} />}
        {frame &&
          online &&
          !stale &&
          frame.targets.map((t) => {
            const req = tags[t.enemyId];
            const res = req ? g.results[req] : undefined;
            const pending = Boolean(req && !res);
            const failed = Boolean(res && !res.accepted);
            const tagged = t.tagged || Boolean(res?.accepted);
            const [u, v, w, h] = t.box;
            return (
              <button
                key={t.enemyId}
                type="button"
                className={`target ${tagged ? 'tagged' : ''} ${pending ? 'pending' : ''} ${failed ? 'failed' : ''}`}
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
                <span className="target-label">{tagged ? `${guardLabel(t.enemyId)} ◆` : pending ? 'TAGGING' : failed ? 'LOST' : 'TAG'}</span>
              </button>
            );
          })}
        <div className="feed-hud">
          <span className="feed-name">
            <i className="rec" /> {cam.name.toUpperCase()}
          </span>
          <span className="feed-time">{frame ? formatMissionTime(frame.time) : '--:--'}</span>
        </div>
        <div className="feed-place">{placeLabel(map, cam)}</div>
        {!online ? (
          <div className="feed-state static">
            NO SIGNAL
            <small>{secondsLeft(cam) > 0 ? `camera off · back in ${secondsLeft(cam)}s` : 'camera off'}</small>
          </div>
        ) : !frame ? (
          <div className="feed-state static">LINKING FEED…</div>
        ) : stale ? (
          <div className="feed-state static">
            SIGNAL LOST<small>waiting for the laptop</small>
          </div>
        ) : null}
      </div>

      <div className="feed-bar">
        <button type="button" className="tool" aria-label="Previous camera" onClick={() => step(-1)} disabled={list.length < 2}>
          <IconChevron dir="left" />
        </button>
        <div className="feed-count">
          {idx + 1} / {list.length}
        </div>
        <button type="button" className="tool" aria-label="Next camera" onClick={() => step(1)} disabled={list.length < 2}>
          <IconChevron dir="right" />
        </button>
        <span className="grow" />
        <button type="button" className="tool" aria-label="Show on map" onClick={() => onShowOnMap(cam.id)}>
          <IconMap />
        </button>
        <button type="button" className="tool" aria-label="Stop watching" onClick={() => g.watch(null)}>
          <IconClose />
        </button>
      </div>
      <div className={`feed-note ${lastResult ? (lastResult.accepted ? 'ok' : 'bad') : ''}`}>
        {lastTag && lastResult
          ? lastResult.accepted
            ? `${guardLabel(lastTag.enemyId)} tagged. They stay on the map.`
            : reasonText(lastResult.reason)
          : frame && frame.targets.length
            ? `${frame.targets.length} in view · tap a guard to tag them`
            : 'Nobody in view. Swipe for the next camera.'}
      </div>
    </section>
  );
}
