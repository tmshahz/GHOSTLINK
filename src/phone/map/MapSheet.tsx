/**
 * The popup for whatever was tapped: what it is, where, and its actions as big buttons by the
 * thumb. When several things were under the thumb it lists them, each with its main action.
 */
import { useRef, type ReactNode } from 'react';
import type { CompanionSnapshot, DeviceSnapshot, MapSnapshot } from '../../shared/events';
import { DeviceIcon, IconClose, IconEstate, IconExit, IconGuard, IconLock, ItemIcon } from '../icons';
import { buildingAt, buildingById, chargeKind, deviceStatus, distance, guardLabel, guardSourceLabel, guardStatusLabel, isOwned, placeLabel } from '../model';
import { Act, DeviceActions } from '../ui';
import type { GhostlinkState } from '../useGhostlink';
import type { MapTarget } from './pick';

interface Props {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  onPick: (targets: MapTarget[]) => void;
  onZoom: (buildingId: string) => void;
}

interface Card {
  icon: ReactNode;
  title: string;
  sub: string;
  body?: ReactNode;
}

export function MapSheet({ targets, ...p }: Props & { targets: MapTarget[] }) {
  // Remember the device: a charge that just went off can say so instead of vanishing.
  const last = useRef<DeviceSnapshot | null>(null);
  const cards = targets.map((t) => ({ t, card: describe(t, p, last) }));
  const single = cards.length === 1 ? cards[0].card : null;
  return (
    <div className="popup" role="dialog" aria-label={single ? single.title : 'Which one?'} data-overlay>
      <header>
        {single && <span className="row-icon">{single.icon}</span>}
        <div>
          <h2>{single ? single.title : 'Which one?'}</h2>
          {single && <p>{single.sub}</p>}
        </div>
        <button type="button" className="square" onClick={() => p.onPick([])} aria-label="Close">
          <IconClose />
        </button>
      </header>
      {single
        ? single.body
        : cards.map(({ t, card }) => (
            <button key={'id' in t ? t.id : t.kind} type="button" className="row" onClick={() => p.onPick([t])}>
              <span className="row-icon">{card.icon}</span>
              <span className="row-text">
                <b>{card.title}</b>
                <small>{card.sub}</small>
              </span>
            </button>
          ))}
    </div>
  );
}

function describe(t: MapTarget, { g, map, state, onZoom }: Props, last: { current: DeviceSnapshot | null }): Card {
  const metres = (at: { x: number; z: number }) => `${Math.round(distance(at, state.player.position))} m`;
  switch (t.kind) {
    case 'device': {
      const d = state.devices.find((x) => x.id === t.id);
      if (d) last.current = d;
      const dev = d ?? (last.current?.id === t.id ? last.current : null);
      if (!dev) return { icon: null, title: 'Gone', sub: 'No longer there' };
      const charge = chargeKind(dev);
      const icon = charge ? <ItemIcon kind={charge} /> : <DeviceIcon type={dev.type} size={24} />;
      if (!d) return { icon, title: dev.name, sub: charge ? 'Fired' : 'Gone' };
      const locked = d.type !== 'charge' && !isOwned(state, d.zone);
      const status = d.type === 'charge' ? '' : `${locked ? 'Locked network' : deviceStatus(d)} · `;
      return {
        icon,
        title: d.name,
        sub: `${status}${metres(d.position)}`,
        body: locked ? (
          <p className="note">Get inside the {(buildingById(map, d.zone)?.name ?? 'building').toLowerCase()} and breach it to control this.</p>
        ) : (
          <DeviceActions g={g} state={state} d={d} onWatch={g.watch} />
        ),
      };
    }
    case 'enemy': {
      const e = state.enemies.find((x) => x.id === t.id);
      if (!e) return { icon: <IconGuard />, title: guardLabel(t.id), sub: 'Lost track of them' };
      const seen = e.confidence === 'stale' ? `seen ${Math.max(0, Math.round(state.time - e.lastSeenAt))}s ago` : guardSourceLabel(e).toLowerCase();
      const building = buildingAt(map, e.position.x, e.position.z)?.id ?? null;
      return {
        icon: <IconGuard />,
        title: guardLabel(e.id),
        sub: `${guardStatusLabel(e)} · ${seen} · ${metres(e.position)}`,
        body: <p className="note">{placeLabel(map, { position: e.position, floor: e.floor, building })}</p>,
      };
    }
    case 'ghost':
      return {
        icon: <IconGuard />,
        title: 'They last saw you here',
        sub: state.lastKnown ? `${Math.max(0, Math.round(state.time - state.lastKnown.at))}s ago · ${metres(state.lastKnown.position)}` : 'They gave up',
        body: <p className="note">Guards are searching around this spot. Stay away from it.</p>,
      };
    case 'extraction':
      return { icon: <IconExit />, title: 'Way out', sub: map.extraction ? `${metres(map.extraction)} away` : '', body: <p className="note">Finish the job, then get back here.</p> };
    case 'building': {
      const b = buildingById(map, t.id);
      const owned = isOwned(state, t.id);
      const cams = state.devices.filter((d) => d.type === 'camera' && d.zone === t.id).length;
      return {
        icon: owned ? <IconEstate /> : <IconLock size={22} />,
        title: b?.name ?? t.id,
        sub: `${owned ? 'Your network' : 'Locked network'} · ${cams} cameras`,
        body: <Act tone="stone" label="Zoom in" onPress={() => onZoom(t.id)} />,
      };
    }
  }
}
