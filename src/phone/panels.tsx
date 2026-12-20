/**
 * Comms and Intel: kept simple for now (vision §6.4: dialogue on the phone comes later).
 */
import type { CommsMessage, CompanionSnapshot, IntelEntry } from '../shared/events';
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

export function IntelPanel({ state, intel }: { state: CompanionSnapshot; intel: IntelEntry[] }) {
  const objectives = state.mission.objectives ?? [{ id: 'main', text: state.mission.objective, optional: false, done: false }];
  const main = objectives.filter((o) => !o.optional);
  const optional = objectives.filter((o) => o.optional);
  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-title">OBJECTIVES</div>
        <ul className="objectives">
          {main.map((o) => (
            <li key={o.id} className={o.done ? 'done' : ''}>
              <i aria-hidden>{o.done ? '■' : '□'}</i>
              {o.text}
            </li>
          ))}
        </ul>
        {optional.length > 0 && (
          <>
            <div className="panel-title">OPTIONAL</div>
            <ul className="objectives optional">
              {optional.map((o) => (
                <li key={o.id} className={o.done ? 'done' : ''}>
                  <i aria-hidden>{o.done ? '■' : '□'}</i>
                  {o.text}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {intel.length === 0 && (
        <section className="panel">
          <p className="dim">No recovered files yet. Breached networks turn up intel.</p>
        </section>
      )}
      {[...intel].reverse().map((e) => (
        <article key={e.id} className="intel-card">
          <div className="panel-title">{e.category.toUpperCase()}</div>
          <h2>{e.title}</h2>
          <p>{e.body}</p>
        </article>
      ))}
    </div>
  );
}

/** End of mission: the laptop shows the same debrief. Sits over the bottom of the screen so the map stays readable. */
export function MissionEnd({ state }: { state: CompanionSnapshot }) {
  const m = state.mission;
  const won = m.status === 'complete';
  const required = (m.objectives ?? []).filter((o) => !o.optional);
  const done = required.filter((o) => o.done).length;
  const st = m.stats;
  const cells: [string, number][] = st
    ? [
        ['Spotted', st.timesSpotted],
        ['Alarms', st.alarms],
        ['Knockouts', st.knockouts],
        ['Kills', st.kills],
        ['Items used', st.itemsUsed],
      ]
    : [];
  return (
    <section className={`mission-end ${won ? 'complete' : 'failed'}`} role="status">
      <div className="mission-end-title">{won ? 'MISSION COMPLETE' : 'OPERATION COMPROMISED'}</div>
      <div className="mission-end-sub">{m.reason ?? (won ? 'Extracted' : 'Mission failed')}</div>
      <div className="mission-end-meta">
        {formatMissionTime(state.time)}
        {required.length > 0 && ` · ${done} of ${required.length} objectives`}
      </div>
      {cells.length > 0 && (
        <div className="mission-end-stats">
          {cells.map(([k, v]) => (
            <span key={k}>
              <b>{v}</b>
              {k}
            </span>
          ))}
        </div>
      )}
      <div className="mission-end-hint">Press R on the laptop to play again. The phone stays linked.</div>
    </section>
  );
}

