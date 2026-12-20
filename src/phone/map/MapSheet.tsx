/**
 * The popup for whatever was tapped on the map: a device and its actions, a guard, the
 * operative, a building (floors and network), or the extraction point.
 */
import { useRef, type ReactNode } from 'react';
import type { CompanionSnapshot, DeviceSnapshot, FloorIndex, MapSnapshot } from '../../shared/events';
import { DeviceIcon, IconClose, IconLock } from '../icons';
import { ITEM_SHORT } from '../itemMeta';
import {
  buildingById,
  chargeKind,
  defaultFloor,
  deviceStatus,
  distance,
  floorShort,
  floorsTopDown,
  guardLabel,
  guardSourceLabel,
  guardStatusLabel,
  isOwned,
  networkName,
  operativeLocation,
  placeLabel,
} from '../model';
import { DeviceActions } from '../ui';
import type { GhostlinkState } from '../useGhostlink';
import type { MapTarget } from './mapRender';

export function MapSheet({
  g,
  map,
  state,
  target,
  selected,
  onClose,
  onFloor,
  onFly,
  onOpenFeed,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  target: MapTarget;
  selected: Record<string, FloorIndex>;
  onClose: () => void;
  onFloor: (building: string, floor: FloorIndex) => void;
  onFly: (building: string) => void;
  onOpenFeed: (cameraId: string) => void;
}) {
  // Keep the last known device so a fired charge can say so instead of vanishing.
  const lastDevice = useRef<DeviceSnapshot | null>(null);
  let body: ReactNode = null;

  if (target.kind === 'device') {
    const d = state.devices.find((x) => x.id === target.id) ?? null;
    if (d) lastDevice.current = d;
    const dev = d ?? lastDevice.current;
    if (!dev || dev.id !== target.id) return null;
    body = <DeviceBody g={g} map={map} state={state} d={dev} gone={!d} onOpenFeed={onOpenFeed} />;
  } else if (target.kind === 'enemy') {
    const e = state.enemies.find((x) => x.id === target.id);
    if (!e) {
      body = (
        <>
          <SheetHead title={guardLabel(target.id)} sub="Lost track" tone="dim" />
          <p className="sheet-note">No longer seen. Tag guards (binoculars, aiming, or from a feed) to keep them on the map.</p>
        </>
      );
    } else {
      const age = Math.max(0, Math.round(state.time - e.lastSeenAt));
      const tone = e.status === 'dead' || e.status === 'down' ? 'dim' : e.status === 'calm' ? 'bad' : 'warn';
      body = (
        <>
          <SheetHead title={guardLabel(e.id)} sub={`${guardStatusLabel(e)} · ${guardSourceLabel(e)}`} tone={tone} />
          <div className="facts">
            <Fact k="Where" v={placeLabel(map, { position: e.position, floor: e.floor, building: (map.buildings ?? []).find((b) => inRect(b, e.position))?.id ?? null })} />
            <Fact k="Distance" v={`${Math.round(distance(e.position, state.player.position))} m`} />
            <Fact k="Seen" v={e.confidence === 'stale' ? `${age}s ago` : 'Now'} />
          </div>
          {!e.tagged && e.confidence !== 'stale' && <p className="sheet-note">Seen through a camera. Tap them in the feed to tag them for good.</p>}
        </>
      );
    }
  } else if (target.kind === 'operative') {
    const p = state.player;
    const loc = operativeLocation(map, state);
    body = (
      <>
        <SheetHead title="You" sub={`${loc.place}${loc.detail ? ` · ${loc.detail}` : ''}`} tone="ghost" />
        <div className="facts">
          <Fact k="Stance" v={cap(p.stance)} />
          <Fact k="Doing" v={cap(p.uplink ? 'hacking' : (p.activity ?? 'idle'))} />
          <Fact k="Holding" v={p.equipped ? ITEM_SHORT[p.equipped] : 'Hands free'} />
          <Fact k="Flashlight" v={p.flashlight ? 'On · easier to see' : 'Off'} />
        </div>
      </>
    );
  } else if (target.kind === 'extraction') {
    const d = map.extraction ? Math.round(distance(map.extraction, state.player.position)) : 0;
    body = (
      <>
        <SheetHead title="Extraction" sub="The pier you started from" tone="ok" />
        <div className="facts">
          <Fact k="Distance" v={`${d} m`} />
        </div>
        <p className="sheet-note">Get the data, then come back here. Bring the prisoner if you can.</p>
      </>
    );
  } else if (target.kind === 'building') {
    const b = buildingById(map, target.id);
    if (!b) return null;
    const owned = isOwned(state, b.id);
    const cams = state.devices.filter((d) => d.type === 'camera' && d.zone === b.id).length;
    const sel = selected[b.id] ?? defaultFloor(b);
    const foes = state.enemies.filter((e) => inRect(b, e.position) && e.status !== 'dead' && e.status !== 'down').length;
    body = (
      <>
        <SheetHead title={b.name} sub={owned ? 'Network: yours' : 'Network: locked'} tone={owned ? 'ghost' : 'warn'} />
        <div className="floor-row">
          {floorsTopDown(b).map((f) => (
            <button type="button" key={f} className={`floor-btn wide ${sel === f ? 'on' : ''}`} onClick={() => onFloor(b.id, f)}>
              {floorShort(f)}
              <small>{b.floors.find((x) => x.index === f)?.name}</small>
            </button>
          ))}
        </div>
        <div className="facts">
          <Fact k="Cameras" v={owned ? `${cams}, all viewable` : `${cams}, locked`} />
          <Fact k="Guards known" v={String(foes)} />
        </div>
        {!owned && (
          <p className="sheet-note">
            <IconLock size={13} /> Get inside and breach it from the phone to see its cameras and control its lights and doors.
          </p>
        )}
        <div className="acts">
          <button type="button" className="act" onClick={() => onFly(b.id)}>
            Zoom to building
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="sheet" role="dialog" aria-label="Details" data-overlay>
      <button type="button" className="sheet-x" onClick={onClose} aria-label="Close">
        <IconClose />
      </button>
      {body}
    </div>
  );
}

function DeviceBody({
  g,
  map,
  state,
  d,
  gone,
  onOpenFeed,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  d: DeviceSnapshot;
  gone: boolean;
  onOpenFeed: (cameraId: string) => void;
}) {
  const owned = isOwned(state, d.zone) || d.type === 'charge';
  const kind = chargeKind(d);
  const title = d.name;
  const tone = d.type === 'camera' ? (deviceStatus(d) === 'Online' ? 'bad' : 'ghost') : d.type === 'door' && d.state.locked ? 'warn' : d.type === 'charge' ? (kind === 'c4' ? 'bad' : 'warn') : 'ghost';
  const net = d.type === 'charge' ? 'Placed by you' : `${networkName(map, d.zone)} network`;
  return (
    <>
      <SheetHead title={title} sub={gone ? 'Fired' : `${deviceStatus(d)} · ${net}`} tone={gone ? 'dim' : tone} icon={<DeviceIcon type={d.type} />} />
      <div className="facts">
        <Fact k="Where" v={placeLabel(map, d)} />
        <Fact k="Distance" v={`${Math.round(distance(d.position, state.player.position))} m`} />
      </div>
      {gone ? (
        <p className="sheet-note">It went off. Watch the guards.</p>
      ) : d.actions.length ? (
        <DeviceActions g={g} device={d} onWatch={onOpenFeed} big={d.type === 'charge'} />
      ) : (
        <p className="sheet-note">
          {owned ? (
            'Nothing to do with it right now.'
          ) : (
            <>
              <IconLock size={13} /> On the {networkName(map, d.zone)} network. Get inside and breach it to control this.
            </>
          )}
        </p>
      )}
      {d.type === 'camera' && owned && !gone && (
        <p className="sheet-note dim">Switching it off needs you next to it: look at it on the laptop and press hack.</p>
      )}
    </>
  );
}

function SheetHead({ title, sub, tone, icon }: { title: string; sub: string; tone: string; icon?: ReactNode }) {
  return (
    <header className="sheet-head">
      {icon && <span className={`sheet-ico ${tone}`}>{icon}</span>}
      <div>
        <h2>{title}</h2>
        <div className={`sheet-sub ${tone}`}>{sub}</div>
      </div>
    </header>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="fact">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function inRect(b: { x: number; z: number; w: number; h: number }, p: { x: number; z: number }): boolean {
  return p.x >= b.x && p.x < b.x + b.w && p.z >= b.z && p.z < b.z + b.h;
}
