import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SignalWeave } from './SignalWeave';
import '../phone.css';

function Dev() {
  const [seed, setSeed] = useState(() => Date.now());
  const [log, setLog] = useState('waiting');
  return (
    <main className="screen">
      <div className="brand small">WEAVE DEV</div>
      <p className="dim small">seed {seed}</p>
      <SignalWeave
        key={seed}
        seed={seed}
        targetName="Stairwell camera"
        onStart={() => setLog('started')}
        onAbort={() => setLog('aborted')}
        onFinish={(result) => setLog(`${result.outcome} · trace ${result.traceAdded} · ${result.durationMs}ms`)}
      />
      <p className="small">{log}</p>
      <button className="btn" onClick={() => setSeed(Date.now())}>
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
