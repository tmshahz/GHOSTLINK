/**
 * Small shared pieces: buttons that show a tap at once and what the game answered, the remote
 * camera hack, charge triggers, smooth countdowns and notices.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CompanionSnapshot, DeviceSnapshot } from '../shared/events';
import { REMOTE_HACK_SECONDS } from '../shared/events';
import { gameRate, readClock, syncClock, type Clock } from './clock';
import { buzz } from './haptics';
import { IconLock, ItemIcon } from './icons';
import { actionLabel, blastRisk, cameraOnline, chargeKind, fireAction, reasonText } from './model';
import { remoteHack } from './remoteHack';
import type { GhostlinkState } from './useGhostlink';

/** Why nothing can be done right now (the game is paused, the link is down), or null. */
export const Blocked = createContext<string | null>(null);

const ANSWER_MS = 3000;
const REFUSAL_MS = 2600;

/** One request at a time: pending from the tap until the game answers, then its refusal for a moment. */
export function useRequest(g: GhostlinkState) {
  const [sent, setSent] = useState<{ key: string; id: string; at: number } | null>(null);
  const result = sent ? g.results[sent.id] : undefined;
  const [, wake] = useState(0);
  useEffect(() => {
    if (!sent) return;
    const id = window.setTimeout(() => wake((n) => n + 1), (result ? REFUSAL_MS : ANSWER_MS) + 20);
    return () => window.clearTimeout(id);
  }, [sent, result]);
  const now = Date.now();
  const waiting = sent !== null && !result;
  const silent = waiting && now - sent.at >= ANSWER_MS;
  return {
    start(key: string, id: string) {
      buzz(12);
      setSent({ key, id, at: Date.now() });
    },
    pending: (key: string) => waiting && !silent && sent.key === key,
    refusal: (key: string): string | null => {
      if (sent?.key !== key) return null;
      if (silent) return now - sent.at < ANSWER_MS + REFUSAL_MS ? reasonText('no-answer') : null;
      return result && !result.accepted && now - result.at < REFUSAL_MS ? reasonText(result.reason) : null;
    },
  };
}

/** Counts down between snapshots. `stamp` is the snapshot the number came from. */
export function useCountdown(reported: number, rate: number, stamp: unknown): number {
  const clock = useRef<Clock | null>(null);
  const seen = useRef<unknown>(undefined);
  const [, tick] = useState(0);
  const now = performance.now();
  if (seen.current !== stamp) {
    seen.current = stamp;
    clock.current = syncClock(clock.current, reported, now, rate);
  }
  const running = reported > 0 && rate > 0;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tick((n) => n + 1), 100);
    return () => window.clearInterval(id);
  }, [running]);
  return clock.current ? readClock(clock.current, now) : 0;
}

export function Act({
  label,
  onPress,
  tone = 'cyan',
  icon,
  pending = false,
  refusal = null,
  className = '',
}: {
  label: ReactNode;
  onPress: () => void;
  tone?: 'cyan' | 'stone' | 'amber' | 'red';
  icon?: ReactNode;
  pending?: boolean;
  refusal?: string | null;
  className?: string;
}) {
  const blocked = useContext(Blocked);
  return (
    <button type="button" className={`act ${tone} ${pending ? 'pending' : ''} ${refusal ? 'refused' : ''} ${className}`} disabled={blocked !== null} aria-busy={pending} onClick={() => !pending && onPress()}>
      {icon}
      <span>{blocked ?? refusal ?? (pending ? 'Sent' : label)}</span>
    </button>
  );
}

/** "Disable 6s": one tap, then its countdown, then the wait, or why it can't be used. */
export function RemoteHackButton({ g, state, cam }: { g: GhostlinkState; state: CompanionSnapshot; cam: DeviceSnapshot }) {
  const req = useRequest(g);
  const hack = remoteHack(state, cam);
  const seconds = 'seconds' in hack ? hack.seconds : 0;
  const left = useCountdown(seconds, gameRate(state), state);
  // The longest value seen in this phase is the full bar.
  const full = useRef({ kind: '', max: 0 });
  if (full.current.kind !== hack.kind) full.current = { kind: hack.kind, max: seconds };
  full.current.max = Math.max(full.current.max, seconds);

  switch (hack.kind) {
    case 'hidden':
      return null;
    case 'ready':
      return (
        <Act
          className="main"
          label={`Disable ${REMOTE_HACK_SECONDS}s`}
          pending={req.pending(cam.id)}
          refusal={req.refusal(cam.id)}
          onPress={() => req.start(cam.id, g.act(cam.id, 'disable'))}
        />
      );
    case 'off':
    case 'in-use':
    case 'recharging': {
      const word = hack.kind === 'off' ? 'Camera off' : hack.kind === 'in-use' ? 'Used on another camera' : 'Recharging';
      const n = Math.ceil(left);
      return (
        <div className={`act main wait ${hack.kind}`} role="timer" aria-label={`${word}, ${n} seconds`}>
          <i style={{ transform: `scaleX(${full.current.max ? Math.min(1, left / full.current.max) : 0})` }} />
          <span>
            {word}
            {n > 0 && <b>{n}</b>}
          </span>
        </div>
      );
    }
    default:
      return (
        <div className="act main wait">
          <span>
            {hack.kind === 'locked' && <IconLock size={20} />}
            {hack.kind === 'locked' ? 'Locked network' : hack.kind === 'paused' ? 'Paused' : 'Not available now'}
          </span>
        </div>
      );
  }
}

const CHARGE_WORD = { c4: 'C4', 'noise-maker': 'Noise', emp: 'EMP' } as const;

/** Fires a placed charge. One tap, except C4 with the operative inside the blast: that asks again. */
export function TriggerButton({ g, state, d, metres }: { g: GhostlinkState; state: CompanionSnapshot; d: DeviceSnapshot; metres?: number }) {
  const req = useRequest(g);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);
  const kind = chargeKind(d);
  const action = fireAction(d);
  if (!action) return null;
  const word = `${actionLabel(d, action)}${kind ? ` ${CHARGE_WORD[kind]}` : ''}`;
  return (
    <Act
      className={`trigger ${armed ? 'armed' : ''}`}
      tone={kind === 'c4' ? 'red' : kind === 'emp' ? 'cyan' : 'amber'}
      icon={kind ? <ItemIcon kind={kind} /> : null}
      label={
        armed ? (
          'Too close · tap again'
        ) : (
          <>
            {word}
            {metres !== undefined && <small>{metres} m</small>}
          </>
        )
      }
      pending={req.pending(d.id)}
      refusal={req.refusal(d.id)}
      onPress={() => {
        if (!armed && blastRisk(state, d)) {
          buzz(30);
          setArmed(true);
          return;
        }
        setArmed(false);
        req.start(d.id, g.act(d.id, action));
      }}
    />
  );
}

/** Everything a device offers, as big buttons. */
export function DeviceActions({ g, state, d, onWatch }: { g: GhostlinkState; state: CompanionSnapshot; d: DeviceSnapshot; onWatch: (cameraId: string) => void }) {
  const req = useRequest(g);
  if (d.type === 'charge') return <TriggerButton g={g} state={state} d={d} />;
  if (d.type === 'camera') {
    return (
      <div className="acts">
        {(d.actions.includes('watch') || !cameraOnline(d)) && <Act tone="stone" label={actionLabel(d, 'watch')} onPress={() => onWatch(d.id)} />}
        <RemoteHackButton g={g} state={state} cam={d} />
      </div>
    );
  }
  return (
    <div className="acts">
      {d.actions.map((a) => (
        <Act key={a} className="main" label={actionLabel(d, a)} pending={req.pending(a)} refusal={req.refusal(a)} onPress={() => req.start(a, g.act(d.id, a))} />
      ))}
    </div>
  );
}

export interface Notice {
  id: number;
  tone: 'info' | 'bad' | 'good' | 'warn';
  text: ReactNode;
}

/** A notice stays at least this long before the next one; ones that would wait too long are dropped
 *  (radio lines are all in Comms). */
const READ_MS = 2000;
const MAX_WAIT_MS = 4000;

/** The latest short notice. It shows inside the status strip, so it never covers a control. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const seq = useRef(0);
  const freeAt = useRef(0);
  const push = useRef((tone: Notice['tone'], text: ReactNode, ms = 3200) => {
    // Give each notice time to be read: radio chatter must not wipe out "Warehouse is yours".
    const now = Date.now();
    const at = Math.max(now, freeAt.current);
    if (at - now > MAX_WAIT_MS) return;
    freeAt.current = at + READ_MS;
    const id = ++seq.current;
    window.setTimeout(() => setNotice({ id, tone, text }), at - now);
    window.setTimeout(() => setNotice((n) => (n?.id === id ? null : n)), at - now + ms);
  }).current;
  return { notice, push };
}
