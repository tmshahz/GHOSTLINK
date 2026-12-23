/**
 * Ghostlink companion v2 (docs/vision-v2.md §6): Map, Cameras, Kit, plus simple Comms and
 * Intel. The building breach (Signal) and the quick camera hack (Shutter) open over
 * everything. Mock replay at ?mock=1, real link through useGhostlink.
 */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import type { HackResult } from '../shared/events';
import { CamerasScreen } from './cameras/CamerasScreen';
import { Breach } from './hacking/Breach';
import { QuickHack } from './hacking/QuickHack';
import { IconBreach, IconCams, IconComms, IconIntel, IconKit, IconMap } from './icons';
import { KitScreen } from './kit/KitScreen';
import { MapScreen, type MapFocus } from './map/MapScreen';
import { buildingById, reasonText } from './model';
import { CommsPanel, IntelPanel, MissionEnd } from './panels';
import { Toasts, useToasts } from './ui';
import { useCompanionAudio } from './useCompanionAudio';
import { useGhostlink, type GhostlinkState } from './useGhostlink';

type Tab = 'map' | 'cams' | 'kit' | 'comms' | 'intel';

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'map', label: 'Map', icon: <IconMap /> },
  { id: 'cams', label: 'Cameras', icon: <IconCams /> },
  { id: 'kit', label: 'Kit', icon: <IconKit /> },
  { id: 'comms', label: 'Comms', icon: <IconComms /> },
  { id: 'intel', label: 'Intel', icon: <IconIntel /> },
];

function params() {
  return new URLSearchParams(location.search);
}

function readCode(): string | null {
  const c = params().get('code');
  return c && /^\d{4}$/.test(c) ? c : null;
}

/** Running inside the game's own desktop phone (P), not on a real phone. */
function embedded(): boolean {
  return params().get('embedded') === '1';
}

function isMock(): boolean {
  return params().get('mock') === '1';
}

const MockLinked = lazy(() => import('./MockLinked'));

export function App() {
  if (isMock()) {
    return (
      <Suspense
        fallback={
          <main className="screen center">
            <div className="brand">GHOSTLINK</div>
            <p className="dim">Loading the mock mission…</p>
          </main>
        }
      >
        <MockLinked />
      </Suspense>
    );
  }
  return <RealApp />;
}

function RealApp() {
  const [code, setCode] = useState<string | null>(readCode);
  // Bumped to reconnect with the same code (a fresh relay client), e.g. after a takeover.
  const [attempt, setAttempt] = useState(0);
  if (!code) return <CodeEntry onCode={setCode} />;
  return <Linked key={`${code}:${attempt}`} code={code} onReset={() => setCode(null)} onRetry={() => setAttempt((a) => a + 1)} />;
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
      <a className="dim small" href="?mock=1">
        Try the mock mission
      </a>
    </main>
  );
}

function Linked({ code, onReset, onRetry }: { code: string; onReset: () => void; onRetry: () => void }) {
  const g = useGhostlink(code);
  return <Companion g={g} code={code} onReset={onReset} onRetry={onRetry} />;
}

export function Companion({ g, code, onReset, onRetry }: { g: GhostlinkState; code: string; onReset: () => void; onRetry?: () => void }) {
  const s = g.state;
  const map = g.map;
  const [tab, setTab] = useState<Tab>('map');
  const [breach, setBreach] = useState<{ building: string; seed: number } | null>(null);
  const [mapFocus, setMapFocus] = useState<MapFocus | null>(null);
  const [seenComms, setSeenComms] = useState(0);
  const [menu, setMenu] = useState(false);
  const { toasts, push, dismiss } = useToasts();
  const audio = useCompanionAudio(g.comms, s?.time);
  const lastHackRequest = useRef<string | null>(null);
  const hackFeedback = lastHackRequest.current ? g.results[lastHackRequest.current] : undefined;
  const playHackResult = audio.hackResult;
  useEffect(() => {
    if (!hackFeedback || hackFeedback.requestId !== lastHackRequest.current) return;
    lastHackRequest.current = null;
    playHackResult(hackFeedback.accepted);
  }, [hackFeedback, playHackResult]);

  // Toasts: rejected requests, alert changes, network gained, comms while elsewhere.
  const lastResultId = useRef<string | null>(null);
  useEffect(() => {
    const r = g.lastResult;
    if (!r || r.requestId === lastResultId.current) return;
    lastResultId.current = r.requestId;
    if (!r.accepted && r.reason !== 'aborted') push('bad', reasonText(r.reason));
  }, [g.lastResult, push]);

  const lastAlertAt = useRef(0);
  useEffect(() => {
    const a = g.alert;
    if (!a || a.at === lastAlertAt.current) return;
    lastAlertAt.current = a.at;
    push(a.level >= 2 ? 'bad' : a.level === 1 ? 'warn' : 'good', `ALERT ${a.level} · ${a.reason.replace(/-/g, ' ')}`);
  }, [g.alert, push]);

  const zonesKey = s?.zones.join(',') ?? '';
  const knownZones = useRef<string | null>(null);
  useEffect(() => {
    if (!s) return;
    const prev = knownZones.current;
    knownZones.current = zonesKey;
    if (prev === null) return;
    for (const z of s.zones) {
      if (!prev.split(',').includes(z)) {
        const b = buildingById(map, z);
        push('good', `${(b?.name ?? z).toUpperCase()} NETWORK IS YOURS`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonesKey]);

  const commsCount = g.comms.length;
  const toastedComms = useRef(0);
  useEffect(() => {
    if (commsCount <= toastedComms.current) {
      toastedComms.current = commsCount;
      return;
    }
    const fresh = g.comms.slice(toastedComms.current);
    toastedComms.current = commsCount;
    if (tab === 'comms') return;
    const m = fresh[fresh.length - 1];
    if (m) push(m.from === 'intercept' ? 'warn' : 'info', <><b>{m.from.toUpperCase()}</b> {m.text}</>, 5200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commsCount]);

  useEffect(() => {
    if (tab === 'comms') setSeenComms(commsCount);
  }, [tab, commsCount]);

  // A breach can only run while the game says it's possible.
  const breachable = s?.player.breachable ?? null;
  useEffect(() => {
    if (breach && breachable !== breach.building && !s?.player.uplink) setBreach(null);
  }, [breach, breachable, s?.player.uplink]);

  if (g.status === 'error') {
    return (
      <main className="screen center">
        <div className="brand">GHOSTLINK</div>
        <p className="bad">{g.statusDetail ?? 'Link error'}</p>
        {onRetry && /took over/i.test(g.statusDetail ?? '') && (
          <>
            <p className="dim">
              {embedded()
                ? 'Your phone has the link now. Press P to close this, or take the link back here.'
                : "Probably the laptop's own phone (P). Close it there, then take the link back."}
            </p>
            <button className="btn primary" onClick={onRetry}>
              Take the link back · {code}
            </button>
          </>
        )}
        <button className="btn" onClick={onReset}>
          Enter a different code
        </button>
      </main>
    );
  }

  const alert = s?.alertLevel ?? 0;
  const trace = s?.trace ?? 0;
  const unread = Math.max(0, commsCount - seenComms);
  const prompt = g.hackPrompt;
  const breachB = buildingById(map, breachable);

  const finishHack = (kind: 'breach' | 'camera', targetId: string, result: HackResult, hackId?: string) => {
    const requestId = g.newRequestId();
    if (result.outcome !== 'aborted') lastHackRequest.current = requestId;
    g.send({ type: 'HACK_FINISHED', requestId, kind, targetId, hackId, result });
    if (result.outcome === 'aborted') g.send({ type: 'PHONE_RELEASED' });
  };

  let overlay: ReactNode = null;
  if (s && map && breach) {
    const b = buildingById(map, breach.building);
    overlay = (
      <div className="hack-stage">
        <Breach
          seed={breach.seed}
          targetName={b?.name ?? breach.building}
          paused={s.mission.paused}
          onStart={() => g.send({ type: 'PHONE_ENGAGED', mode: 'hack' })}
          onAbort={() => {
            setBreach(null);
            finishHack('breach', breach.building, { outcome: 'aborted', traceAdded: 0, durationMs: 0 });
          }}
          onFinish={(result) => {
            setBreach(null);
            finishHack('breach', breach.building, result);
          }}
        />
      </div>
    );
  } else if (s && map && prompt) {
    overlay = (
      <div className="hack-stage">
        <QuickHack
          key={prompt.hackId}
          seed={prompt.seed}
          targetName={prompt.targetName}
          onStart={() => g.send({ type: 'PHONE_ENGAGED', mode: 'hack' })}
          onAbort={() => {
            g.clearHackPrompt(prompt.hackId);
            finishHack('camera', prompt.targetId, { outcome: 'aborted', traceAdded: 0, durationMs: 0 }, prompt.hackId);
          }}
          onFinish={(result) => {
            g.clearHackPrompt(prompt.hackId);
            finishHack('camera', prompt.targetId, result, prompt.hackId);
          }}
        />
      </div>
    );
  }

  const showOnMap = (deviceId: string) => {
    setTab('map');
    setMapFocus({ target: { kind: 'device', id: deviceId }, nonce: Date.now() });
  };

  return (
    <main className="shell">
      <header className="topstrip">
        <div className="brand small">GHOSTLINK</div>
        {g.mock ? (
          <button type="button" className="link linked mock-btn" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
            MOCK ▾
          </button>
        ) : (
          <div className={`link ${g.status}`}>{g.status === 'linked' ? `LINKED · ${code}` : g.status.toUpperCase()}</div>
        )}
        <div className="pills">
          <div className={`pill alert a${alert}`}>
            <span className="dot" />
            ALERT {alert}
          </div>
          <div className={`pill trace ${trace > 60 ? 'hot' : trace > 25 ? 'warm' : ''}`}>
            TRACE
            <span className="trace-mini" aria-hidden>
              <span style={{ width: `${Math.min(100, trace)}%` }} />
            </span>
            {trace}
          </div>
          {s?.player.uplink && <div className="pill uplink">UPLINK</div>}
          <button className="pill sound-control" type="button" aria-pressed={audio.audible} disabled={audio.loading} onClick={() => void audio.toggle()}>
            {audio.loading ? 'Loading audio…' : audio.audible ? 'Sound on' : 'Sound off'}
          </button>
        </div>
      </header>

      {menu && g.mock && (
        <div className="mock-menu" role="menu">
          <div className="panel-title">MOCK · {Math.floor(g.mock.time)}s</div>
          {g.mock.actions.map((a) => (
            <button
              type="button"
              key={a.id}
              role="menuitem"
              className="btn"
              onClick={() => {
                g.mock!.run(a.id);
                setMenu(false);
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      {!overlay && <Toasts toasts={toasts} onDismiss={dismiss} />}

      {!s || !map ? (
        <p className="dim pad wait">Waiting for the game… keep the game tab open.</p>
      ) : overlay ? (
        overlay
      ) : (
        <div className={`stage ${tab === 'map' ? 'flush' : ''}`}>
          {tab === 'map' && (
            <MapScreen
              g={g}
              map={map}
              state={s}
              focus={mapFocus}
              onOpenFeed={(id) => {
                g.watch(id);
                setTab('cams');
              }}
            />
          )}
          {tab === 'cams' && <CamerasScreen g={g} map={map} state={s} onShowOnMap={showOnMap} />}
          {tab === 'kit' && <KitScreen g={g} map={map} state={s} onShowOnMap={showOnMap} />}
          {tab === 'comms' && <CommsPanel comms={g.comms} />}
          {tab === 'intel' && <IntelPanel state={s} intel={g.intel} />}

          {s.mission.status === 'briefing' && <div className="mission-status briefing">Press Enter on the game screen to begin.</div>}
          {(s.mission.status === 'complete' || s.mission.status === 'failed') && <MissionEnd state={s} />}
        </div>
      )}

      {s && map && !overlay && breachable && breachB && (
        <button type="button" className="breach-cta" onClick={() => setBreach({ building: breachable, seed: Date.now() })}>
          <IconBreach />
          <span>
            <b>BREACH {breachB.name.toUpperCase()}</b>
            <small>Unlocks every camera, light and door inside. You stand still while you hack.</small>
          </span>
        </button>
      )}

      {!overlay && (
        <nav className="tabs" aria-label="Ghostlink sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab ${tab === t.id ? 'on' : ''}`}
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.id === 'comms' && unread > 0 && tab !== 'comms' && <i className="badge">{unread}</i>}
              {t.id === 'cams' && g.watching && tab !== 'cams' && <i className="live-dot" />}
            </button>
          ))}
        </nav>
      )}
    </main>
  );
}

