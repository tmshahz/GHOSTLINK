/** Kit: placed charges with their triggers on top, then what's carried. Tap an item to hold it. */
import { useContext, useEffect, useState } from 'react';
import type { CompanionSnapshot, ItemKind, MapSnapshot } from '../../shared/events';
import { buzz } from '../haptics';
import { IconMap, ItemIcon } from '../icons';
import { countLabel, ITEM_HINT } from '../itemMeta';
import { carriedItems, distance, placeLabel } from '../model';
import { Blocked, TriggerButton } from '../ui';
import type { GhostlinkState } from '../useGhostlink';

export function KitScreen({
  g,
  map,
  state,
  onShowOnMap,
}: {
  g: GhostlinkState;
  map: MapSnapshot;
  state: CompanionSnapshot;
  onShowOnMap: (deviceId: string) => void;
}) {
  const blocked = useContext(Blocked) !== null;
  const p = state.player;
  const placed = state.devices.filter((d) => d.type === 'charge');
  const items = carriedItems(state);
  // The tap shows at once; what is really held comes from the game.
  const [asked, setAsked] = useState<{ kind: ItemKind | null } | null>(null);
  useEffect(() => {
    if (!asked) return;
    if (asked.kind === p.equipped) {
      setAsked(null);
      return;
    }
    const id = window.setTimeout(() => setAsked(null), 1500);
    return () => window.clearTimeout(id);
  }, [asked, p.equipped]);

  return (
    <div className="list">
      {placed.length > 0 && <h2>Placed</h2>}
      {placed.map((d) => (
        <div key={d.id} className="placed">
          <div className="placed-where">
            <span>
              {placeLabel(map, d)} · {Math.round(distance(d.position, p.position))} m
            </span>
            <button type="button" className="square" aria-label={`Show ${d.name} on the map`} onClick={() => onShowOnMap(d.id)}>
              <IconMap />
            </button>
          </div>
          <TriggerButton g={g} state={state} d={d} />
        </div>
      ))}
      <h2>Carried</h2>
      {items.length === 0 && <p className="note">Nothing carried.</p>}
      {items.map((item) => {
        const held = p.equipped === item.kind;
        const waiting = asked !== null && (asked.kind === item.kind || (asked.kind === null && held));
        return (
          <button
            key={item.kind}
            type="button"
            className={`row item ${held ? 'on' : ''} ${item.count === 0 ? 'empty' : ''}`}
            aria-pressed={held}
            disabled={blocked}
            onClick={() => {
              const kind = held ? null : item.kind;
              buzz(12);
              setAsked({ kind });
              g.send({ type: 'EQUIP_ITEM', kind });
            }}
          >
            <span className="row-icon">
              <ItemIcon kind={item.kind} />
            </span>
            <span className="row-text">
              <b>{item.name}</b>
              <small>{waiting ? 'Sent' : held ? 'In your hand · tap to put away' : ITEM_HINT[item.kind]}</small>
            </span>
            <span className="row-end count">{countLabel(item.kind, item.count)}</span>
          </button>
        );
      })}
    </div>
  );
}
