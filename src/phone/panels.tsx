/** Comms, the mission view (opened from the status strip) and the end card. */
import type { CommsMessage, CompanionSnapshot, IntelEntry } from '../shared/events';
import { IconClose } from './icons';
import { formatMissionTime } from './model';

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

/** Objectives, score and recovered files. Opens over the current screen and closes back to it. */
export function MissionView({
  state,
  intel,
  link,
  sound,
  onClose,
}: {
  state: CompanionSnapshot;
  intel: IntelEntry[];
  /** How the phone is connected, with the pairing code. */
  link: string;
  sound: { on: boolean; loading: boolean; toggle: () => void };
  onClose: () => void;
}) {
  const m = state.mission;
  const objectives = m.objectives ?? [{ id: 'main', text: m.objective, optional: false, done: false }];
  return (
    <section className="mission" role="dialog" aria-label="Mission">
      <div className="mission-scroll">
        {m.score !== undefined && (
          <div className="score">
            <span>Score</span>
            <b>{m.score}</b>
          </div>
        )}
        <h2>Objectives</h2>
        <ul>
          {objectives.map((o) => (
            <li key={o.id} className={o.done ? 'done' : ''}>
              <i aria-hidden>{o.done ? '■' : '□'}</i>
              <span>
                {o.text}
                {(o.optional || o.done) && <small>{o.done ? 'Done' : 'Optional'}</small>}
              </span>
            </li>
          ))}
        </ul>
        {intel.length > 0 && <h2>Files</h2>}
        {[...intel].reverse().map((e) => (
          <article key={e.id}>
            <h3>{e.title}</h3>
            <p>{e.body}</p>
          </article>
        ))}
        <h2>Network trace</h2>
        <div className={`trace ${state.trace >= 60 ? 'high' : ''}`}>
          <div>
            <i style={{ transform: `scaleX(${Math.min(1, state.trace / 100)})` }} />
          </div>
          <span>
            {Math.round(state.trace)}%{state.trace >= 60 ? ' · high' : ''}
          </span>
        </div>
        <p className="note">{link}</p>
      </div>
      <div className="mission-foot">
        <button type="button" className="act stone" aria-pressed={sound.on} disabled={sound.loading} onClick={sound.toggle}>
          <span>{sound.loading ? 'Loading sound' : sound.on ? 'Radio sound on' : 'Radio sound off'}</span>
        </button>
        <button type="button" className="square big" aria-label="Close mission" onClick={onClose}>
          <IconClose />
        </button>
      </div>
    </section>
  );
}

/** End of mission, over the bottom of the screen so the map stays readable. */
export function MissionEnd({ state }: { state: CompanionSnapshot }) {
  const m = state.mission;
  const won = m.status === 'complete';
  const st = m.stats;
  const cells: [string, number][] = st
    ? [
        ['Knockouts', st.knockouts],
        ['Kills', st.kills],
        ['Spotted', st.timesSpotted],
        ['Alarms', st.alarms],
      ]
    : [];
  return (
    <section className={`end ${won ? 'won' : 'lost'}`} role="status">
      <h2>{won ? 'Mission complete' : 'Mission failed'}</h2>
      <p>
        {m.reason ?? (won ? 'Extracted' : 'You were stopped')} · {formatMissionTime(state.time)}
      </p>
      {m.score !== undefined && (
        <div className="score">
          <span>Score</span>
          <b>{m.score}</b>
        </div>
      )}
      {cells.length > 0 && (
        <div className="end-stats">
          {cells.map(([k, v]) => (
            <span key={k}>
              <b>{v}</b>
              {k}
            </span>
          ))}
        </div>
      )}
      <p className="note">Play again from the laptop. The phone stays linked.</p>
    </section>
  );
}
