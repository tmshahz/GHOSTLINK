/**
 * Ghostlink companion v3 (agents/tasks/015): Map, Cameras, Kit and Comms under one status strip.
 * Two rules hold everything together: common actions take one or two taps, and nothing here ever
 * changes the tab or moves the map unless the player asked. Feeds, the mission view and the two
 * hacks open over the current screen and uncover it again when they close.
 * Mock replay at ?mock=1, real link through useGhostlink.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { HackResult, MapSnapshot } from '../shared/events';
import type { LinkStatus } from '../shared/relayClient';
import { CamerasScreen } from './cameras/CamerasScreen';
import { Feed } from './cameras/Feed';
import { Breach } from './hacking/Breach';
import { QuickHack } from './hacking/QuickHack';
import { IconBreach, IconCams, IconComms, IconKit, IconMap, IconPause } from './icons';
import { KitScreen } from './kit/KitScreen';
import { MapCamera } from './map/mapCamera';
import { MapScreen, whereIs } from './map/MapScreen';
import type { MapTarget } from './map/pick';
import { buildingById, reasonText } from './model';
import { CommsPanel, MissionEnd, MissionView } from './panels';
import { StatusStrip } from './StatusStrip';
import { Blocked, useNotice } from './ui';
import { useCompanionAudio } from './useCompanionAudio';
import { useGhostlink, type GhostlinkState } from './useGhostlink';

type Tab = 'map' | 'cams' | 'kit' | 'comms';

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'map', label: 'Map', icon: <IconMap /> },
  { id: 'cams', label: 'Cameras', icon: <IconCams /> },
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
          <main className="screen">
            <div className="brand">Ghostlink</div>
            <p>Loading the mock mission</p>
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
    <main className="screen">
      <div className="brand">Ghostlink</div>
      <p>Enter the 4-digit code from the game screen</p>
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
      <p className="note">Same Wi-Fi as the laptop. No app install.</p>
      <a href="?mock=1">
        Try the mock mission
      </a>
    </main>
  );
}

function Linked({ code, onReset, onRetry }: { code: string; onReset: () => void; onRetry: () => void }) {
  const g = useGhostlink(code);
  return <Companion g={g} code={code} onReset={onReset} onRetry={onRetry} />;
}

const LINK_WORD: Record<LinkStatus, string | null> = {
  linked: null,
  connecting: 'Connecting',
  waiting: 'Laptop not connected',
  offline: 'Link lost',
  error: 'Link error',
};

/** The map's position outlives every screen, and a retry of the same mission. */
function useMapCamera(map: MapSnapshot | null): MapCamera | null {
  const kept = useRef<{ key: string; camera: MapCamera } | null>(null);
  if (!map) return kept.current?.camera ?? null;
  const key = `${map.levelId}|${map.width}x${map.height}`;
  if (kept.current?.key !== key) kept.current = { key, camera: new MapCamera({ width: map.width, height: map.height }) };
  return kept.current.camera;
}

/** A list that is where you left it when you come back to its tab. */
function Scroll({ id, memory, children }: { id: Tab; memory: Record<string, number>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = memory[id] ?? 0;
  }, [id, memory]);
  return (
    <div ref={ref} className="scroll" onScroll={(e) => (memory[id] = e.currentTarget.scrollTop)}>
      {children}
    </div>
  );
}

export function Companion({ g, code, onReset, onRetry }: { g: GhostlinkState; code: string; onReset: () => void; onRetry?: () => void }) {
  const s = g.state;
  const map = g.map;
  const camera = useMapCamera(map);
  const [tab, setTab] = useState<Tab>('map');
  const [picked, setPicked] = useState<MapTarget[]>([]);
  // The popup that was open when a feed slid over it: hidden meanwhile, back when the feed closes.
  const [covered, setCovered] = useState<MapTarget[] | null>(null);
  const [mission, setMission] = useState(false);
  const [breach, setBreach] = useState<{ building: string; seed: number } | null>(null);
  const [openZones, setOpenZones] = useState<string[]>([]);
  const scrolls = useRef<Record<string, number>>({}).current;
  const [seenComms, setSeenComms] = useState(0);
  const { notice, push } = useNotice();
  const audio = useCompanionAudio(g.comms, s?.time);

  const watching = g.watching;
  const lastPicked = useRef(picked);
  lastPicked.current = picked;
  useLayoutEffect(() => setCovered(watching ? lastPicked.current : null), [watching]);

  // How much of the map the feed covers.
  const feedRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLElement>(null);
  const [inset, setInset] = useState(0);
  const feedCam = s?.devices.find((d) => d.id === watching) ?? null;
  const feedOpen = feedCam !== null;
  const paused = Boolean(s?.mission.paused);

  // Hack answers have no button left to show them on, so they go to the strip.
  const lastHackRequest = useRef<string | null>(null);
  const hackFeedback = lastHackRequest.current ? g.results[lastHackRequest.current] : undefined;
  const playHackResult = audio.hackResult;
  useEffect(() => {
    if (!hackFeedback || hackFeedback.requestId !== lastHackRequest.current) return;
    lastHackRequest.current = null;
    playHackResult(hackFeedback.accepted);
    if (!hackFeedback.accepted) push('bad', reasonText(hackFeedback.reason));
  }, [hackFeedback, playHackResult, push]);

  // Older games have no live alert ring: say level changes in words.
  const lastAlertAt = useRef(0);
  const hasRing = s?.threat !== undefined;
  useEffect(() => {
    const a = g.alert;
    if (!a || a.at === lastAlertAt.current) return;
    lastAlertAt.current = a.at;
    if (!hasRing) push(a.level >= 2 ? 'bad' : a.level === 1 ? 'warn' : 'good', a.level === 0 ? 'All clear' : a.reason.replace(/-/g, ' '));
  }, [g.alert, hasRing, push]);

  const zonesKey = s?.zones.join(',') ?? '';
  const knownZones = useRef<string | null>(null);
  useEffect(() => {
    if (!s) return;
    const prev = knownZones.current;
    knownZones.current = zonesKey;
    if (prev === null) return;
    for (const z of s.zones) {
      if (!prev.split(',').includes(z)) push('good', `${buildingById(map, z)?.name ?? z} is yours`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonesKey]);

  const intelCount = g.intel.length;
  const knownIntel = useRef(intelCount);
  useEffect(() => {
    if (intelCount > knownIntel.current) push('info', `File found · ${g.intel[intelCount - 1].title}`);
    knownIntel.current = intelCount;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intelCount]);

  const commsCount = g.comms.length;
  const toastedComms = useRef(0);
  useEffect(() => {
    const fresh = g.comms.slice(toastedComms.current);
    toastedComms.current = commsCount;
    const m = fresh[fresh.length - 1];
    if (m && tab !== 'comms') push(m.from === 'intercept' ? 'warn' : 'info', <><b>{m.from}</b> {m.text}</>, 4200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commsCount]);

  useEffect(() => {
    if (tab === 'comms') setSeenComms(commsCount);
  }, [tab, commsCount]);

  // A breach can only run while the game says it's possible.
  const breachable = s?.player.breachable ?? null;
  const uplink = s?.player.uplink ?? false;
  useEffect(() => {
    if (breach && breachable !== breach.building && !uplink) setBreach(null);
  }, [breach, breachable, uplink]);

  const prompt = g.hackPrompt;
  const hacking = Boolean(s && map && (breach || prompt));

  // Nobody can see the feed behind a hack, so the laptop needn't draw it.
  const send = g.send;
  useEffect(() => {
    if (!hacking || !watching) return;
    send({ type: 'WATCH_CAMERA', cameraId: null });
    return () => send({ type: 'WATCH_CAMERA', cameraId: watching });
  }, [hacking, watching, send]);

  useLayoutEffect(() => {
    const el = feedRef.current;
    if (!feedOpen || hacking || !el) {
      setInset(0);
      return;
    }
    const measure = () => setInset(Math.max(0, el.offsetHeight - (tabsRef.current?.offsetHeight ?? 0)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [feedOpen, hacking]);

  if (g.status === 'error') {
    return (
      <main className="screen">
        <div className="brand">Ghostlink</div>
        <p className="bad">{g.statusDetail ?? 'Link error'}</p>
        {onRetry && /took over/i.test(g.statusDetail ?? '') && (
          <>
            <p>
              {embedded()
                ? 'Your phone has the link now. Press P to close this, or take the link back here.'
                : "Probably the laptop's own phone (P). Close it there, then take the link back."}
            </p>
            <button className="act cyan" onClick={onRetry}>
              Take the link back · {code}
            </button>
          </>
        )}
        <button className="act stone" onClick={onReset}>
          Enter a different code
        </button>
      </main>
    );
  }

  if (!s || !map || !camera) {
    return (
      <main className="screen">
        <div className="brand">Ghostlink</div>
        <p>{g.status === 'linked' ? 'Loading the mission' : (LINK_WORD[g.status] ?? 'Connecting')}</p>
        <p className="note">Keep the game open on the laptop.</p>
      </main>
    );
  }

  const finishHack = (kind: 'breach' | 'camera', targetId: string, result: HackResult, hackId?: string) => {
    const requestId = g.newRequestId();
    if (result.outcome !== 'aborted') lastHackRequest.current = requestId;
    g.send({ type: 'HACK_FINISHED', requestId, kind, targetId, hackId, result });
    if (result.outcome === 'aborted') g.send({ type: 'PHONE_RELEASED' });
  };

  let hack: ReactNode = null;
  if (breach) {
    hack = (
      <Breach
        seed={breach.seed}
        targetName={buildingById(map, breach.building)?.name ?? breach.building}
        paused={paused}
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
    );
  } else if (prompt) {
    // Shutter runs on its own clock, so a pause puts it away and starts it again.
    hack = paused ? (
      <div className="paused-hack">
        <IconPause />
        <p>The hack starts again when the game does.</p>
      </div>
    ) : (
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
    );
  }

  const showOnMap = (deviceId: string) => {
    const at = whereIs(s, deviceId);
    if (!at) return;
    const target: MapTarget[] = [{ kind: 'device', id: deviceId }];
    camera.lookAt(at.position, at, performance.now());
    setPicked(target);
    if (feedOpen) setCovered(target);
    setTab('map');
  };

  const status = s.mission.status;
  const over = status === 'complete' || status === 'failed';
  const blocked = LINK_WORD[g.status] ? 'No link' : paused ? 'Paused' : status === 'briefing' ? 'Not started' : over ? 'Mission over' : null;
  const breachB = !blocked && breachable ? buildingById(map, breachable) : null;
  const unread = Math.max(0, commsCount - seenComms);
  const bar = breachB !== null || status === 'briefing';

  return (
    <Blocked.Provider value={blocked}>
      <main className={`shell ${blocked === 'Paused' ? 'is-paused' : ''}`}>
        <StatusStrip state={s} map={map} linkWord={LINK_WORD[g.status]} notice={notice} onOpen={() => setMission((m) => !m)} />

        {hack ? (
          <div className="hack-stage">{hack}</div>
        ) : (
          <>
            <div className={`body ${bar ? 'with-bar' : ''}`}>
              <div key={tab} className="view">
                {tab === 'map' && (
                  <MapScreen g={g} map={map} state={s} camera={camera} picked={picked} covered={feedOpen && covered === picked} onPick={setPicked} inset={inset} />
                )}
                {tab === 'cams' && (
                  <Scroll id="cams" memory={scrolls}>
                    <CamerasScreen g={g} map={map} state={s} open={openZones} onOpen={setOpenZones} />
                  </Scroll>
                )}
                {tab === 'kit' && (
                  <Scroll id="kit" memory={scrolls}>
                    <KitScreen g={g} map={map} state={s} onShowOnMap={showOnMap} />
                  </Scroll>
                )}
                {tab === 'comms' && (
                  <Scroll id="comms" memory={scrolls}>
                    <CommsPanel comms={g.comms} />
                  </Scroll>
                )}
              </div>
              {breachB && breachable && (
                <button type="button" className="bar breach-cta" onClick={() => setBreach({ building: breachable, seed: Date.now() })}>
                  <IconBreach />
                  <span>
                    <b>Breach {breachB.name}</b>
                    <small>Unlocks its cameras, lights and doors</small>
                  </span>
                </button>
              )}
              {status === 'briefing' && <div className="bar">Start the mission on the laptop</div>}
            </div>

            <nav ref={tabsRef} className="tabs" aria-label="Ghostlink sections">
              {TABS.map((t) => (
                <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
                  {t.icon}
                  <span>{t.label}</span>
                  {t.id === 'comms' && unread > 0 && tab !== 'comms' && <i>{unread}</i>}
                </button>
              ))}
            </nav>

            {feedCam && (
              <div ref={feedRef} className="feed-layer">
                <Feed g={g} map={map} state={s} cam={feedCam} onClose={() => g.watch(null)} onShowOnMap={tab === 'map' ? null : showOnMap} />
              </div>
            )}
          </>
        )}

        {over && !hack && <MissionEnd state={s} />}
        {mission && (
          <MissionView
            state={s}
            intel={g.intel}
            link={g.mock ? 'Mock mission' : `Linked · ${code}`}
            sound={{ on: audio.audible, loading: audio.loading, toggle: () => void audio.toggle() }}
            onClose={() => setMission(false)}
          />
        )}
        {g.mock && <MockMenu mock={g.mock} />}
      </main>
    </Blocked.Provider>
  );
}

function MockMenu({ mock }: { mock: NonNullable<GhostlinkState['mock']> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mock">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Mock {Math.floor(mock.time)}s
      </button>
      {open && (
        <div role="menu">
          {mock.actions.map((a) => (
            <button
              type="button"
              key={a.id}
              role="menuitem"
              onClick={() => {
                mock.run(a.id);
                setOpen(false);
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
