/**
 * Dev page for the phone hacks, played on their own: /src/phone/hacking/dev.html
 * (?game=shutter opens the quick camera hack, otherwise the building breach).
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { HackResult } from '../../shared/events';
import { Breach } from './Breach';
import { QuickHack } from './QuickHack';
import '../phone.css';

type Game = 'breach' | 'shutter';

function Dev() {
  const [game, setGame] = useState<Game>(() => (new URLSearchParams(location.search).get('game') === 'shutter' ? 'shutter' : 'breach'));
  const [seed, setSeed] = useState(() => Date.now());
  const [log, setLog] = useState('waiting');
  const key = `${game}-${seed}`;
  const props = {
    seed,
    onStart: () => setLog('started'),
    onAbort: () => setLog('aborted'),
    onFinish: (result: HackResult) => setLog(`${result.outcome} · trace ${result.traceAdded} · ${result.durationMs}ms`),
  };
  const pick = (g: Game) => {
    setGame(g);
    setSeed(Date.now());
    setLog('waiting');
    history.replaceState(null, '', g === 'shutter' ? '?game=shutter' : location.pathname);
  };
  return (
    <main className="screen">
      <div className="brand small">HACK DEV</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn" style={{ opacity: game === 'breach' ? 1 : 0.5 }} onClick={() => pick('breach')}>
          Breach
        </button>
        <button type="button" className="btn" style={{ opacity: game === 'shutter' ? 1 : 0.5 }} onClick={() => pick('shutter')}>
          Shutter
        </button>
      </div>
      <p className="dim small">seed {seed}</p>
      {game === 'breach' ? <Breach key={key} {...props} targetName="Warehouse" /> : <QuickHack key={key} {...props} targetName="Loading camera" />}
      <p className="small">{log}</p>
      <button type="button" className="btn" onClick={() => setSeed(Date.now())}>
        New seed
      </button>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Dev />
  </StrictMode>,
);
