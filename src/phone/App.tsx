/**
 * Ghostlink companion: covert intelligence device.
 * Five tabs, mock replay at ?mock=1, real link through useGhostlink.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { IconComms, IconIntel, IconKit, IconMap, IconNet } from './icons';
import { MapView } from './MapView';
import { CommsPanel, GhostNetPanel, IntelPanel, KitPanel } from './panels';
import { SignalWeave } from './hacking/SignalWeave';
import { useGhostlink, type GhostlinkState } from './useGhostlink';
import { useMockGhostlink } from './useMockGhostlink';

type Tab = 'map' | 'net' | 'intel' | 'kit' | 'comms';

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'map', label: 'Map', icon: <IconMap /> },
  { id: 'net', label: 'GhostNet', icon: <IconNet /> },
  { id: 'intel', label: 'Intel', icon: <IconIntel /> },
  { id: 'kit', label: 'Kit', icon: <IconKit /> },
  { id: 'comms', label: 'Comms', icon: <IconComms /> },
];

function params() {
  return new URLSearchParams(location.search);
}

function readCode(): string | null {
  const c = params().get('code');
  return c && /^\d{4}$/.test(c) ? c : null;
}

function isMock(): boolean {
  return params().get('mock') === '1';
}

export function App() {
  if (isMock()) return <MockLinked />;
  return <RealApp />;
}

function RealApp() {
  const [code, setCode] = useState<string | null>(readCode);
  if (!code) return <CodeEntry onCode={setCode} />;
  return <Linked code={code} onReset={() => setCode(null)} />;
}

function CodeEntry({ onCode }: { onCode: (c: string) => void }) {
  const [v, setV] = useState('');
  return (
    <main className="screen center">
      <div className="brand">GHOSTLINK</div>
      <p className="dim">Enter the 4-digit code shown on the game screen.</p>
      <input
        className="code-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={4}
        value={v}
        autoFocus
        aria-label="Pairing code"
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, 4);
          setV(next);
          if (next.length === 4) {
            history.replaceState(null, '', `?code=${next}`);
            onCode(next);
          }
        }}
      />
      <p className="dim small">Same Wi-Fi as the laptop. No app install.</p>
    </main>
  );
}

function Linked({ code, onReset }: { code: string; onReset: () => void }) {
  const g = useGhostlink(code);
  return <Companion g={g} code={code} mock={false} onReset={onReset} />;
}

function MockLinked() {
  const g = useMockGhostlink();
  return <Companion g={g} code="MOCK" mock onReset={() => undefined} />;
}

function Companion({
  g,
  code,
  mock,
  onReset,
}: {
  g: GhostlinkState;
  code: string;
  mock: boolean;
  onReset: () => void;
}) {
  const s = g.state;
  const [tab, setTab] = useState<Tab>('map');
  const [hacking, setHacking] = useState(false);
  const [seenComms, setSeenComms] = useState(0);

  const unread = Math.max(0, g.comms.length - seenComms);

  const terminal = s?.player.accessPoint ? s.devices.find((d) => d.id === s.player.accessPoint) : null;
  const hackTargets = useMemo(
    () => (terminal && s ? s.devices.filter((d) => d.type === 'camera' && d.zone === terminal.zone) : []),
    [terminal, s],
  );

  if (g.status === 'error') {
    return (
      <main className="screen center">
        <div className="brand">GHOSTLINK</div>
        <p className="bad">{g.statusDetail ?? 'Link error'}</p>
        <button className="btn" onClick={onReset}>
          Enter a different code
        </button>
      </main>
    );
  }

  const alert = s?.alertLevel ?? 0;
  const trace = s?.trace ?? 0;

  return (
    <main className="shell">
      <header className="topstrip">
        <div className="brand small">GHOSTLINK</div>
        <div className={`link ${g.status}`}>
          {mock ? 'MOCK' : g.status === 'linked' ? `LINKED · ${code}` : g.status.toUpperCase()}
        </div>
        <div className={`pill alert a${alert}`}>
          <span className="dot" />
          ALERT {alert}
        </div>
        <div className={`pill trace ${trace > 60 ? 'hot' : trace > 25 ? 'warm' : ''}`}>TRACE {trace}%</div>
      </header>

      {!s || !g.map ? (
        <p className="dim pad wait">Waiting for the game… keep the game tab open.</p>
      ) : hacking && terminal && hackTargets[0] ? (
        <div className="hack-stage">
          <SignalWeave
            seed={Date.now()}
            targetName={hackTargets[0].name}
            onStart={() => g.send({ type: 'PHONE_ENGAGED', mode: 'hack' })}
            onAbort={() => {
              setHacking(false);
              g.send({ type: 'PHONE_RELEASED' });
            }}
            onFinish={(result) => {
              setHacking(false);
              g.send({
                type: 'HACK_COMPLETED',
                requestId: g.newRequestId(),
                accessPointId: terminal.id,
                targetDeviceId: hackTargets[0].id,
                result,
              });
            }}
          />
        </div>
      ) : (
        <div className="stage">
          {tab === 'map' && <MapView map={g.map} state={s} />}
          {tab === 'net' && (
            <GhostNetPanel
              state={s}
              lastReject={g.lastResult && !g.lastResult.accepted ? g.lastResult.reason : undefined}
              onAction={(deviceId, action) =>
                g.send({ type: 'REQUEST_DEVICE_ACTION', requestId: g.newRequestId(), deviceId, action })
              }
            />
          )}
          {tab === 'intel' && <IntelPanel mock={mock} objective={s.mission.objective} intel={[]} />}
          {tab === 'kit' && (
            <KitPanel
              state={s}
              onEquip={(kind) => g.send({ type: 'EQUIP_ITEM', kind })}
            />
          )}
          {tab === 'comms' && <CommsPanel comms={g.comms} />}

          {s.mission.status !== 'active' && (
            <div className="mission-status">
              {s.mission.status === 'briefing' && 'Press Enter on the game screen to begin.'}
              {s.mission.status === 'complete' && 'SECTOR CLEARED'}
              {s.mission.status === 'failed' && 'OPERATION COMPROMISED'}
            </div>
          )}
        </div>
      )}

      {s?.player.accessPoint && !hacking && terminal && hackTargets[0] && (
        <button className="breach-cta" onClick={() => setHacking(true)}>
          BREACH {terminal.zone.toUpperCase()} NET → {hackTargets[0].name}
        </button>
      )}

      <nav className="tabs" aria-label="Ghostlink sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${tab === t.id ? 'on' : ''}`}
            onClick={() => {
              setTab(t.id);
              if (t.id === 'comms') setSeenComms(g.comms.length);
            }}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.id === 'comms' && unread > 0 && tab !== 'comms' && <i className="badge">{unread}</i>}
          </button>
        ))}
      </nav>
    </main>
  );
}
