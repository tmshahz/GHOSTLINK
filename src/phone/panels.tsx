import type { CompanionSnapshot, CommsMessage, DeviceSnapshot, IntelEntry, ItemKind, NetworkZoneId } from '../shared/events';
import { DeviceIcon, IconFlash, IconLock, ItemIcon } from './icons';
import { ITEM_HINT, ITEM_SHORT } from './itemMeta';

const ZONES: NetworkZoneId[] = ['utilities', 'admin', 'security', 'vault'];

export function GhostNetPanel({
  state,
  lastReject,
  onAction,
}: {
  state: CompanionSnapshot;
  lastReject?: string;
  onAction: (deviceId: string, action: string) => void;
}) {
  const traceTone = state.trace > 60 ? 'bad' : state.trace > 25 ? 'warn' : 'ok';
  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-title">TRACE</div>
        <div className={`trace-bar ${traceTone}`} role="meter" aria-valuenow={state.trace} aria-valuemin={0} aria-valuemax={100}>
          <div className="trace-fill" style={{ width: `${Math.min(100, state.trace)}%` }} />
          <span className="trace-mark" />
        </div>
        <div className="trace-read">
          <span>{state.trace}%</span>
          <span className={state.trace > 60 ? 'bad' : 'dim'}>{state.trace > 60 ? 'TRACE WARNING' : 'signature quiet'}</span>
        </div>
      </section>

      {ZONES.map((zone) => {
        const devices = state.devices.filter((d) => d.zone === zone);
        if (!devices.length) return null;
        const owned = state.zones.includes(zone);
        return (
          <section key={zone} className={`panel zone ${owned ? 'owned' : 'locked'}`}>
            <div className="zone-head">
              <div className="panel-title">{zone.toUpperCase()} NET</div>
              {owned ? <span className="chip ghost">OWNED</span> : <span className="chip lock"><IconLock /> BREACH REQUIRED</span>}
            </div>
            {devices.map((d) => (
              <DeviceRow key={d.id} d={d} owned={owned} onAction={onAction} />
            ))}
          </section>
        );
      })}
      {lastReject && <div className="bad small pad-x">Rejected: {lastReject}</div>}
    </div>
  );
}

function DeviceRow({
  d,
  owned,
  onAction,
}: {
  d: DeviceSnapshot;
  owned: boolean;
  onAction: (deviceId: string, action: string) => void;
}) {
  return (
    <div className={`device ${owned ? '' : 'locked'}`}>
      <span className={`device-ico ${deviceTone(d)}`}>
        <DeviceIcon type={d.type} />
      </span>
      <span className="device-name">
        {d.name}
        <span className="device-state">{deviceState(d)}</span>
      </span>
      {owned ? (
        d.actions.length ? (
          d.actions.map((a) => (
            <button key={a} className="btn tiny" onClick={() => onAction(d.id, a)}>
              {actionLabel(d, a)}
            </button>
          ))
        ) : (
          <span className="dim small">{d.type === 'terminal' ? 'ACCESS' : '—'}</span>
        )
      ) : (
        <span className="lock-label">
          <IconLock /> LOCK
        </span>
      )}
    </div>
  );
}

export function KitPanel({
  state,
  onEquip,
}: {
  state: CompanionSnapshot;
  onEquip: (kind: ItemKind | null) => void;
}) {
  return (
    <div className="stack">
      <section className={`panel flash ${state.player.flashlight ? 'on' : ''}`}>
        <div className="flash-row">
          <IconFlash on={state.player.flashlight} />
          <div>
            <div className="panel-title">FLASHLIGHT</div>
            <div>{state.player.flashlight ? 'ON · you are easier to see' : 'OFF · F on the laptop'}</div>
          </div>
        </div>
      </section>
      {state.player.inventory.length === 0 && (
        <section className="panel">
          <p className="dim">Nothing carried. Walk over pickups on the laptop.</p>
        </section>
      )}
      {state.player.inventory.map((item) => {
        const equipped = state.player.equipped === item.kind;
        return (
          <button
            key={item.kind}
            className={`kit-card ${equipped ? 'equipped' : ''}`}
            onClick={() => onEquip(equipped ? null : item.kind)}
          >
            <span className="kit-ico">
              <ItemIcon kind={item.kind} />
            </span>
            <span className="kit-body">
              <span className="kit-name">
                {item.name}
                <span className="kit-count">×{item.count}</span>
              </span>
              <span className="kit-hint">{ITEM_HINT[item.kind]}</span>
            </span>
            <span className="kit-eq">{equipped ? 'HELD' : ITEM_SHORT[item.kind]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CommsPanel({ comms }: { comms: CommsMessage[] }) {
  const feed = [...comms].reverse();
  return (
    <div className="stack">
      {feed.length === 0 && (
        <section className="panel">
          <p className="dim">No traffic yet.</p>
        </section>
      )}
      {feed.map((m) => (
        <article key={m.id} className={`comms-card ${m.from}`}>
          <header>
            <span className="from">{m.from.toUpperCase()}</span>
            <span className="when">{formatMissionTime(m.time)}</span>
          </header>
          <p>{m.text}</p>
        </article>
      ))}
    </div>
  );
}

export function IntelPanel({
  mock,
  objective,
  intel,
}: {
  mock: boolean;
  objective: string;
  intel: IntelEntry[];
}) {
  const entries = mock ? MOCK_INTEL : intel;
  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-title">OBJECTIVE</div>
        <p>{objective}</p>
      </section>
      {entries.length === 0 && (
        <section className="panel">
          <p className="dim">No recovered files. Radio intercepts land in Comms.</p>
        </section>
      )}
      {entries.map((e) => (
        <article key={e.id} className="intel-card">
          <div className="panel-title">{e.category.toUpperCase()}</div>
          <h2>{e.title}</h2>
          <p>{e.body}</p>
        </article>
      ))}
    </div>
  );
}

const MOCK_INTEL: IntelEntry[] = [
  {
    id: 'mock-1',
    title: 'Night guard',
    body: 'Patrols security room and the main corridor. Carries a flashlight and radio. Do not assume he is alone on the cameras.',
    category: 'personnel',
  },
  {
    id: 'mock-2',
    title: 'Yard patrol',
    body: 'Walks the fence line with a torch. The floodlight pole is on the utilities net — yours already.',
    category: 'personnel',
  },
  {
    id: 'mock-3',
    title: 'Office terminal',
    body: 'Admin office, west desk. Close enough and Ghostlink can breach the security net: cameras, stairwell lights, server door.',
    category: 'code',
  },
  {
    id: 'mock-4',
    title: 'Storage side door',
    body: 'Locked from the alley. Utilities net. Unlock from GhostNet if you want a quieter way in.',
    category: 'schedule',
  },
];

function deviceState(d: DeviceSnapshot): string {
  if (d.type === 'door') return d.state.locked ? 'LOCKED' : 'OPEN';
  if (d.type === 'light') return d.state.on ? 'ON' : 'OFF';
  if (d.type === 'camera') {
    const mode = String(d.state.mode ?? 'online').toUpperCase();
    const left = Number(d.state.secondsLeft ?? 0);
    return left > 0 ? `${mode} ${left}s` : mode;
  }
  if (d.type === 'terminal') return d.state.inRange ? 'IN RANGE' : 'TERMINAL';
  return '';
}

function deviceTone(d: DeviceSnapshot): string {
  if (d.type === 'camera') return d.state.mode === 'online' ? 'bad' : 'ghost';
  if (d.type === 'light') return d.state.on ? 'lit' : 'dim';
  if (d.type === 'door') return d.state.locked ? 'warn' : 'ok';
  if (d.type === 'terminal') return 'ghost';
  return '';
}

function actionLabel(d: DeviceSnapshot, action: string): string {
  if (action === 'toggle') return d.state.on ? 'KILL' : 'LIGHT';
  if (action === 'unlock') return 'UNLOCK';
  if (action === 'lock') return 'LOCK';
  if (action === 'disable') return 'DISABLE';
  return action.toUpperCase();
}

function formatMissionTime(t: number): string {
  const s = Math.max(0, Math.floor(t));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
