/**
 * Small shared pieces: device action buttons with request feedback, the two-tap confirm,
 * and the toast stack.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DeviceSnapshot } from '../shared/events';
import { buzz } from './haptics';
import { actionLabel, chargeKind, needsConfirm, reasonText } from './model';
import type { GhostlinkState } from './useGhostlink';

/** First tap arms it for 3 s, second tap fires. For things you can't take back (C4). */
export function ConfirmButton({ label, onConfirm, className = '' }: { label: string; onConfirm: () => void; className?: string }) {
  const [armedUntil, setArmedUntil] = useState(0);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!armedUntil) return;
    const id = window.setInterval(() => {
      if (Date.now() >= armedUntil) setArmedUntil(0);
      setTick((n) => n + 1);
    }, 200);
    return () => window.clearInterval(id);
  }, [armedUntil]);
  const armed = armedUntil > Date.now();
  const left = Math.max(1, Math.ceil((armedUntil - Date.now()) / 1000));
  return (
    <button
      type="button"
      className={`act danger ${armed ? 'armed' : ''} ${className}`}
      onClick={() => {
        if (armed) {
          setArmedUntil(0);
          onConfirm();
        } else {
          setArmedUntil(Date.now() + 3000);
          buzz(20);
        }
      }}
    >
      {armed ? `Tap again · ${left}` : label}
    </button>
  );
}

export type SendState = { action: string; requestId: string } | null;

/** Buttons for every action a device offers, with "sending / done / rejected" under them. */
export function DeviceActions({
  g,
  device,
  onWatch,
  big = false,
}: {
  g: GhostlinkState;
  device: DeviceSnapshot;
  onWatch?: (cameraId: string) => void;
  big?: boolean;
}) {
  const [sent, setSent] = useState<SendState>(null);
  const result = sent ? g.results[sent.requestId] : undefined;
  const fire = (action: string) => setSent({ action, requestId: g.act(device.id, action) });
  const kind = chargeKind(device);

  return (
    <div className="acts-wrap">
      <div className={`acts ${big ? 'big' : ''}`}>
        {device.actions.map((a) => {
          if (a === 'watch') {
            const open = () => (onWatch ? onWatch(device.id) : g.watch(device.id));
            if (g.watching !== device.id) {
              return (
                <button key={a} type="button" className="act primary" onClick={open}>
                  {actionLabel(device, a)}
                </button>
              );
            }
            return (
              <Fragment key={a}>
                <button type="button" className="act primary" onClick={open}>
                  Open feed
                </button>
                <button type="button" className="act dark" onClick={() => g.watch(null)}>
                  Stop feed
                </button>
              </Fragment>
            );
          }
          if (needsConfirm(a)) return <ConfirmButton key={a} label={actionLabel(device, a)} onConfirm={() => fire(a)} />;
          const tone = device.type === 'charge' ? (kind === 'emp' ? 'primary' : 'warn') : a === 'toggle' && device.state.on ? 'dark' : 'primary';
          return (
            <button key={a} type="button" className={`act ${tone}`} onClick={() => fire(a)}>
              {actionLabel(device, a)}
            </button>
          );
        })}
      </div>
      {sent && (
        <div className={`act-feedback ${result ? (result.accepted ? 'ok' : 'bad') : ''}`}>
          {!result ? 'Sending…' : result.accepted ? `${actionLabel(device, sent.action)}: done` : reasonText(result.reason)}
        </div>
      )}
    </div>
  );
}

export interface Toast {
  id: number;
  tone: 'info' | 'bad' | 'good' | 'warn';
  text: ReactNode;
}

/** Shows each toast for a few seconds. Newest on top. */
export function useToasts(): {
  toasts: Toast[];
  push: (tone: Toast['tone'], text: ReactNode, ms?: number) => void;
  dismiss: (id: number) => void;
} {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useRef((id: number) => setToasts((t) => t.filter((x) => x.id !== id))).current;
  const push = useRef((tone: Toast['tone'], text: ReactNode, ms = 3200) => {
    const id = ++seq.current;
    setToasts((t) => [{ id, tone, text }, ...t].slice(0, 3));
    window.setTimeout(() => dismiss(id), ms);
  }).current;
  return { toasts, push, dismiss };
}

/** Transient notices under the top strip. Two lines at most; tap one to clear it. */
export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss?: (id: number) => void }) {
  if (!toasts.length) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`} onClick={() => onDismiss?.(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
