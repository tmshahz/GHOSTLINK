/**
 * Kit (vision §6.3): what's placed out in the world with its trigger, and what's carried.
 * Firing a placed charge from here is the "two screens, one action" moment.
 */
import type { CompanionSnapshot, ItemKind, MapSnapshot } from '../../shared/events';
import { IconFlash, IconMap, ItemIcon } from '../icons';
import { countLabel, ITEM_HINT, ITEM_SHORT } from '../itemMeta';
import { CHARGE_ITEM, chargeKind, distance, placeLabel } from '../model';
import { DeviceActions } from '../ui';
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
  const placed = state.devices.filter((d) => d.type === 'charge');
  const p = state.player;
  const equip = (kind: ItemKind | null) => g.send({ type: 'EQUIP_ITEM', kind });

  return (
    <div className="stack kit">
      <section className="panel">
        <header className="cam-group-head">
          <div className="panel-title">PLACED</div>
          <span className="chip ghost">{placed.length}</span>
        </header>
        {placed.length === 0 && <p className="lock-note">Nothing placed. Put down a noise-maker, EMP or C4 on the laptop, then fire it from here or the map.</p>}
        {placed.map((d) => {
          const kind = chargeKind(d);
          return (
            <article key={d.id} className={`placed ${kind ?? ''}`}>
              <div className="placed-head">
                <span className="kit-ico">{kind ? <ItemIcon kind={CHARGE_ITEM[kind]} /> : null}</span>
                <div className="placed-text">
                  <b>{d.name}</b>
                  <small>
                    {placeLabel(map, d)} · {Math.round(distance(d.position, p.position))} m away
                  </small>
                </div>
                <button type="button" className="tool" aria-label={`Show ${d.name} on the map`} onClick={() => onShowOnMap(d.id)}>
                  <IconMap />
                </button>
              </div>
              {d.actions.length ? <DeviceActions g={g} device={d} big /> : <p className="lock-note">Can't fire it right now.</p>}
            </article>
          );
        })}
      </section>

      <section className="panel">
        <header className="cam-group-head">
          <div className="panel-title">CARRIED</div>
          <span className="chip">{p.equipped ? `HOLDING ${ITEM_SHORT[p.equipped]}` : 'HANDS FREE'}</span>
        </header>
        {p.inventory.length === 0 && <p className="lock-note">Nothing carried. Pick things up on the laptop.</p>}
        <div className="kit-grid">
          {p.inventory.map((item) => {
            const held = p.equipped === item.kind;
            const count = countLabel(item.kind, item.count);
            return (
              <button
                key={item.kind}
                type="button"
                className={`kit-card ${held ? 'equipped' : ''} ${item.count === 0 ? 'empty' : ''}`}
                aria-pressed={held}
                onClick={() => equip(held ? null : item.kind)}
              >
                <span className="kit-ico">
                  <ItemIcon kind={item.kind} />
                </span>
                <span className="kit-body">
                  <span className="kit-name">
                    {item.name}
                    {count && <span className="kit-count">{count}</span>}
                  </span>
                  <span className="kit-hint">{ITEM_HINT[item.kind]}</span>
                </span>
                <span className="kit-eq">{held ? 'HELD' : 'EQUIP'}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className={`panel flash ${p.flashlight ? 'on' : ''}`}>
        <div className="flash-row">
          <IconFlash on={p.flashlight} />
          <div>
            <div className="panel-title">FLASHLIGHT</div>
            <div>{p.flashlight ? 'On · you are easier to see' : 'Off · F on the laptop'}</div>
          </div>
        </div>
      </section>
    </div>
  );
}
