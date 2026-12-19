/**
 * Ghostlink companion — STEP 0 VERSION.
 *
 * Functional but deliberately plain: pairing, link status, a basic tactical map,
 * device controls and a PLACEHOLDER breach. The real five-section UI and the
 * Signal Weave minigame are the Cursor lane (docs/tasks/cursor-01-phone-ui.md).
 */
import { useEffect, useState } from 'react';
import type { DeviceSnapshot } from '../shared/events';
import { MapView } from './MapView';
import { useGhostlink } from './useGhostlink';

function readCode(): string | null {
  const c = new URLSearchParams(location.search).get('code');
  return c && /^\d{4}$/.test(c) ? c : null;
}

export function App() {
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
        maxLength={4}
        value={v}
        autoFocus
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, 4);
          setV(next);
          if (next.length === 4) {
            history.replaceState(null, '', `?code=${next}`);
            onCode(next);
          }
        }}
      />
    </main>
  );
}

function Linked({ code, onReset }: { code: string; onReset: () => void }) {
  const g = useGhostlink(code);
  const s = g.state;
  const [hacking, setHacking] = useState(false);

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

  const terminal = s?.player.accessPoint ? s.devices.find((d) => d.id === s.player.accessPoint) : null;
  const hackTargets = terminal ? s!.devices.filter((d) => d.type === 'camera' && d.zone === terminal.zone) : [];

  return (
    <main className="screen">
      <header className="bar">
        <span className="brand small">GHOSTLINK</span>
        <span className={`link ${g.status}`}>{g.status === 'linked' ? `LINKED · ${code}` : g.status.toUpperCase()}</span>
      </header>

      {!s || !g.map ? (
        <p className="dim pad">Waiting for the game… keep the game tab open.</p>
      ) : (
        <>
          <section className="meters">
            <Meter label="ALERT" value={`${s.alertLevel}`} tone={s.alertLevel > 0 ? 'bad' : 'ok'} />
            <Meter label="TRACE" value={`${s.trace}%`} tone={s.trace > 60 ? 'bad' : s.trace > 25 ? 'warn' : 'ok'} />
            <Meter label="STANCE" value={s.player.stance.toUpperCase()} tone="ok" />
            <Meter label="NETS" value={s.zones.join(' ').toUpperCase() || '—'} tone="ghost" />
          </section>

          <MapView map={g.map} state={s} />

          {terminal && !hacking && (
            <section className="panel ghost">
              <div className="panel-title">ACCESS POINT · {terminal.name}</div>
              {hackTargets.map((t) => (
                <button key={t.id} className="btn ghost" disabled={t.state.mode !== 'online'} onClick={() => setHacking(true)}>
                  Breach {t.zone.toUpperCase()} net → {t.name}
                </button>
              ))}
            </section>
          )}

          {hacking && terminal && hackTargets[0] && (
            <PlaceholderBreach
              onStart={() => g.send({ type: 'PHONE_ENGAGED', mode: 'hack' })}
              onDone={(outcome) => {
                setHacking(false);
                if (outcome === 'aborted') {
                  g.send({ type: 'PHONE_RELEASED' });
                  return;
                }
                g.send({
                  type: 'HACK_COMPLETED',
                  requestId: g.newRequestId(),
                  accessPointId: terminal.id,
                  targetDeviceId: hackTargets[0].id,
                  result: { outcome, traceAdded: outcome === 'clean' ? 12 : 30, durationMs: 6000 },
                });
              }}
            />
          )}

          <section className="panel">
            <div className="panel-title">DEVICES</div>
            {s.devices.filter((d) => d.type !== 'terminal' && d.type !== 'door').map((d) => (
              <DeviceRow key={d.id} d={d} onAction={(action) => g.send({ type: 'REQUEST_DEVICE_ACTION', requestId: g.newRequestId(), deviceId: d.id, action })} />
            ))}
            {g.lastResult && !g.lastResult.accepted && <div className="bad small">Rejected: {g.lastResult.reason}</div>}
          </section>

          <section className="panel">
            <div className="panel-title">COMMS</div>
            {g.comms.slice(-4).reverse().map((m) => (
              <div key={m.id} className={`comms ${m.from}`}>
                <span className="from">{m.from.toUpperCase()}</span> {m.text}
              </div>
            ))}
          </section>

          {s.mission.status !== 'active' && (
            <div className="mission-status">
              {s.mission.status === 'briefing' && 'Press Enter on the game screen to begin.'}
              {s.mission.status === 'complete' && 'SECTOR CLEARED'}
              {s.mission.status === 'failed' && 'OPERATION COMPROMISED'}
            </div>
          )}
        </>
      )}
    </main>
  );
}

function Meter({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'warn' | 'bad' | 'ghost' }) {
  return (
    <div className={`meter ${tone}`}>
      <div className="meter-label">{label}</div>
      <div className="meter-value">{value}</div>
    </div>
  );
}

function DeviceRow({ d, onAction }: { d: DeviceSnapshot; onAction: (a: string) => void }) {
  const locked = d.actions.length === 0;
  const stateText =
    d.type === 'light' ? (d.state.on ? 'ON' : 'OFF') : d.type === 'camera' ? `${String(d.state.mode).toUpperCase()}${d.state.secondsLeft ? ` ${d.state.secondsLeft}s` : ''}` : '';
  return (
    <div className={`device ${locked ? 'locked' : ''}`}>
      <span className="device-name">
        {d.name}
        <span className="device-zone"> · {d.zone}</span>
      </span>
      <span className="device-state">{stateText}</span>
      {locked ? (
        <span className="lock">🔒</span>
      ) : (
        d.actions.map((a) => (
          <button key={a} className="btn tiny" onClick={() => onAction(a)}>
            {a}
          </button>
        ))
      )}
    </div>
  );
}

/** PLACEHOLDER for Signal Weave: tap three relay nodes in order. Replaced in the Cursor lane. */
function PlaceholderBreach({ onStart, onDone }: { onStart: () => void; onDone: (o: 'clean' | 'noisy' | 'aborted') => void }) {
  const [step, setStep] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const order = [2, 0, 3, 1];
  useEffect(() => {
    onStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className="panel ghost">
      <div className="panel-title">BREACH (placeholder) · tap nodes {order.map((n) => n + 1).join(' → ')}</div>
      <div className="nodes">
        {[0, 1, 2, 3].map((n) => (
          <button
            key={n}
            className={`node ${order.indexOf(n) < step ? 'done' : ''}`}
            onClick={() => {
              if (order[step] === n) {
                const next = step + 1;
                setStep(next);
                if (next === order.length) onDone(mistakes === 0 ? 'clean' : 'noisy');
              } else setMistakes((m) => m + 1);
            }}
          >
            {n + 1}
          </button>
        ))}
      </div>
      <button className="btn" onClick={() => onDone('aborted')}>
        Abort
      </button>
    </section>
  );
}
