/**
 * Every camera, nearest first, then by network. Tap one to open its feed over the list. The order
 * only refreshes when the operative has really moved, so rows never jump under a thumb.
 */
import { useRef } from 'react';
import type { CompanionSnapshot, DeviceSnapshot, MapSnapshot } from '../../shared/events';
import { DeviceIcon, IconChevron, IconLock } from '../icons';
import { cameraGroups, cameraListName, cameraOnline, deviceStatus, distance, nearestCameras, placeLabel } from '../model';
import type { GhostlinkState } from '../useGhostlink';

const NEAREST = 6;
const RESORT_M = 8;

function useNearest(s: CompanionSnapshot): DeviceSnapshot[] {
  const p = s.player;
  const key = `${s.zones.join()}|${p.building ?? ''}|${p.floor ?? 0}`;
  const kept = useRef<{ key: string; at: { x: number; z: number }; ids: string[] } | null>(null);
  if (!kept.current || kept.current.key !== key || distance(kept.current.at, p.position) > RESORT_M) {
    kept.current = { key, at: p.position, ids: nearestCameras(s).slice(0, NEAREST).map((c) => c.id) };
  }
  return kept.current.ids.flatMap((id) => s.devices.find((d) => d.id === id) ?? []);
}

export function CamerasScreen({
  g,
  map,
  state,
  open,
  onOpen,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  /** Networks unfolded in the list. Kept by the app, so it survives a tab change. */
  open: readonly string[];
  onOpen: (zones: string[]) => void;
}) {
  const nearest = useNearest(state);
  const groups = cameraGroups(map, state);
  const me = state.player.position;
  const row = (c: DeviceSnapshot, name: string, place: string) => (
    <button key={c.id} type="button" className={`row ${g.watching === c.id ? 'on' : ''}`} onClick={() => g.watch(c.id)}>
      <span className={`row-icon ${cameraOnline(c) ? '' : 'off'}`}>
        <DeviceIcon type="camera" size={24} />
      </span>
      <span className="row-text">
        <b>{name}</b>
        {place !== 'Outdoors' && <small>{place}</small>}
      </span>
      <span className="row-end">{cameraOnline(c) ? `${Math.round(distance(c.position, me))} m` : deviceStatus(c)}</span>
    </button>
  );

  return (
    <div className="list">
      <h2>Nearest</h2>
      {nearest.length === 0 && <p className="note">No cameras on your networks.</p>}
      {nearest.map((c) => row(c, c.name, placeLabel(map, c)))}
      <h2>By place</h2>
      {groups.map((grp) =>
        grp.owned ? (
          <section key={grp.zone}>
            <button
              type="button"
              className="row fold"
              aria-expanded={open.includes(grp.zone)}
              onClick={() => onOpen(open.includes(grp.zone) ? open.filter((z) => z !== grp.zone) : [...open, grp.zone])}
            >
              <span className="row-text">
                <b>{grp.title}</b>
              </span>
              <span className="row-end">{grp.total}</span>
              <IconChevron dir={open.includes(grp.zone) ? 'up' : 'down'} />
            </button>
            {open.includes(grp.zone) && grp.floors.map((f) => f.cameras.map((c) => row(c, cameraListName(c, f.near), f.title)))}
          </section>
        ) : (
          <div key={grp.zone} className="row locked">
            <span className="row-icon">
              <IconLock size={22} />
            </span>
            <span className="row-text">
              <b>{grp.title}</b>
              <small>Locked · get inside and breach it</small>
            </span>
            <span className="row-end">{grp.total}</span>
          </div>
        ),
      )}
    </div>
  );
}
