/**
 * The slim strip on every screen: the alert ring (same as the laptop's), where you are, the current
 * objective, your health and, for a few seconds, the latest notice. Tapping it opens the mission view over whatever you were doing.
 */
import { useEffect, useRef, useState } from 'react';
import type { CompanionSnapshot, MapSnapshot, Threat } from '../shared/events';
import { IconPause } from './icons';
import { operativeLocation } from './model';
import type { Notice } from './ui';
import { alertView, currentObjective, healthView, ringDash } from './status';

const R = 17;
/** How long the green "Clear" stays before the ring goes away. */
const CLEAR_MS = 2600;

function Mark({ phase }: { phase: Threat['phase'] }) {
  if (phase === 'alert') return <path d="M20 11v11M20 26.5v3" />;
  if (phase === 'evasion') return <path d="M11 20c5-6.5 13-6.5 18 0-5 6.5-13 6.5-18 0M12 28 28 12" strokeWidth="2.4" />;
  if (phase === 'caution') return <path d="M15.5 16.5c0-6 9-6 9 0 0 3.5-4.5 3.5-4.5 7M20 27v2.6" />;
  return <path d="M13 20.5l5 5 9-11" />;
}

function useAlert(state: CompanionSnapshot) {
  const view = alertView(state);
  const phase = view?.phase ?? 'clear';
  const [clearing, setClearing] = useState(false);
  const before = useRef(phase);
  useEffect(() => {
    const was = before.current;
    before.current = phase;
    if (phase !== 'clear' || was === 'clear') {
      setClearing(false);
      return;
    }
    setClearing(true);
    const id = window.setTimeout(() => setClearing(false), CLEAR_MS);
    return () => window.clearTimeout(id);
  }, [phase]);
  return view && (phase !== 'clear' || clearing) ? view : null;
}

export function StatusStrip({
  state,
  map,
  linkWord,
  notice: latest,
  onOpen,
}: {
  state: CompanionSnapshot;
  map: MapSnapshot;
  linkWord: string | null;
  notice: Notice | null;
  onOpen: () => void;
}) {
  const alert = useAlert(state);
  const health = healthView(state);
  const paused = Boolean(state.mission.paused);
  // Older games send only the alert level: say it in words.
  const oldAlert = state.threat === undefined && state.alertLevel > 0 ? `Alert ${state.alertLevel}` : null;
  const place = operativeLocation(map, state).place;
  const word = linkWord ?? (paused ? 'Paused' : (alert?.word ?? oldAlert ?? place));
  const tone = linkWord ? 'caution' : paused ? 'paused' : (alert?.phase ?? (oldAlert ? (state.alertLevel > 1 ? 'alert old' : 'caution') : 'quiet'));

  // A notice may take both lines, but never the word for an alert; it waits out a pause or a lost link.
  const quiet = tone === 'quiet';
  const notice = paused || linkWord ? null : latest;

  return (
    <button type="button" className={`strip ${tone}`} onClick={onOpen} aria-label={`${word}. ${currentObjective(state)}. Open mission`}>
      {paused ? (
        <span className="strip-pause">
          <IconPause />
        </span>
      ) : (
        alert && (
          <svg key={alert.phase} className="ring" viewBox="0 0 40 40" aria-hidden>
            <circle cx="20" cy="20" r={R} className="ring-back" />
            <circle cx="20" cy="20" r={R} className="ring-fill" strokeDasharray={ringDash(alert.remaining, R)} transform="rotate(-90 20 20)" />
            <g className="ring-mark">
              <Mark phase={alert.phase} />
            </g>
          </svg>
        )
      )}
      <span className="strip-text" aria-live="polite">
        {(!notice || !quiet) && <b>{word}</b>}
        {notice ? (
          <span key={notice.id} className={`notice ${notice.tone} ${quiet ? 'two' : ''}`}>
            {notice.text}
          </span>
        ) : (
          <span>{paused ? 'Resume on the laptop' : currentObjective(state)}</span>
        )}
      </span>
      {health && (
        <span className={`health ${health.low ? 'low' : ''}`} role="img" aria-label={`Health ${health.now} of ${health.max}`}>
          <span className="health-bars">
            {Array.from({ length: health.max }, (_, i) => (
              <i key={i} className={i < health.now ? 'on' : ''} />
            ))}
          </span>
          <small>{health.low ? 'Low' : 'Health'}</small>
        </span>
      )}
    </button>
  );
}
