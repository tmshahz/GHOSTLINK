/** Small independent desktop receiver for v3. Even local commands go over the relay. */
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import type { CompanionSnapshot, CompanionToGameEvent, GameToCompanionEvent, HackResult } from '../../shared/events';
import { RelayClient } from '../../shared/relayClient';
import { SignalWeave } from '../../phone/hacking/SignalWeave';

type Frame = Extract<GameToCompanionEvent, { type: 'CAMERA_FRAME' }>;
type Hack = { kind: 'camera' | 'breach'; targetId: string; targetName: string; seed: number; hackId?: string };
export function mountLink(host: HTMLElement, code: string, onHack: () => void) {
  const root = createRoot(host);
  root.render(<Link code={code} onHack={onHack} />);
  return () => root.unmount();
}
function Link({ code, onHack }: { code: string; onHack: () => void }) {
  const [state, setState] = useState<CompanionSnapshot>();
  const [feed, setFeed] = useState<Frame>();
  const [hack, setHack] = useState<Hack>();
  const [message, setMessage] = useState('Connecting…');
  const [client, setClient] = useState<RelayClient<CompanionToGameEvent, GameToCompanionEvent>>();
  useEffect(() => {
    const link = new RelayClient<CompanionToGameEvent, GameToCompanionEvent>({
      role: 'phone',
      code,
      onData: (e) => {
        if (e.type === 'SESSION_STATE') setState(e.state);
        if (e.type === 'CAMERA_FRAME') setFeed(e);
        if (e.type === 'HACK_PROMPT') {
          setHack(e);
          onHack();
        }
        if (e.type === 'COMMS') setMessage(e.message.text);
        if (e.type === 'ACTION_RESULT') setMessage(e.accepted ? 'Confirmed' : (e.reason ?? 'Rejected'));
      },
    });
    setClient(link);
    return () => link.close();
  }, [code, onHack]);
  if (!client || !state) return <p>{message}</p>;
  const send = (e: CompanionToGameEvent) => client.send(e);
  const release = () => {
    send({ type: 'PHONE_RELEASED' });
    setHack(undefined);
  };
  const done = (result: HackResult) => {
    if (hack) send({ ...hack, type: 'HACK_FINISHED', result, requestId: String(Date.now()) });
    release();
  };
  if (hack)
    return (
      <SignalWeave
        key={hack.seed}
        seed={hack.seed}
        targetName={hack.targetName}
        onStart={() => send({ type: 'PHONE_ENGAGED', mode: 'hack' })}
        onAbort={release}
        onFinish={done}
      />
    );
  const id = state.player.breachable;
  return (
    <>
      <strong>
        GHOSTLINK · {state.player.building ?? 'Exterior'} / {state.player.floor}
      </strong>
      <p>{message}</p>
      {id && (
        <button onClick={() => setHack({ kind: 'breach', targetId: id, targetName: id, seed: Date.now() })}>
          Breach {id}
        </button>
      )}
      {feed && (
        <>
          <div className="feed">
            <img src={feed.image} />
            {feed.targets.map(({ enemyId, box: [x, y, w, h], tagged }) => (
              <button
                key={enemyId}
                title={'Tag ' + enemyId}
                style={{
                  left: x * 100 + '%',
                  top: y * 100 + '%',
                  width: w * 100 + '%',
                  height: h * 100 + '%',
                  borderColor: tagged ? 'lime' : 'cyan',
                }}
                onClick={() => send({ type: 'TAG_ENEMY', enemyId, viaCameraId: feed.cameraId, requestId: enemyId })}
              />
            ))}
          </div>
          <button
            onClick={() => {
              send({ type: 'WATCH_CAMERA', cameraId: null });
              setFeed(undefined);
            }}
          >
            Stop feed
          </button>
        </>
      )}
      {state.mission.objectives?.map((o) => (
        <p key={o.id}>
          {o.done ? '✓' : '○'} {o.text}
        </p>
      ))}
      <p>
        Alert {state.alertLevel} · Trace {state.trace}%
      </p>
      {state.enemies.map((g) => (
        <p key={g.id}>
          {g.tagged ? '◆' : '◇'} {g.id} · {g.status} · F{g.floor} / {Math.round(g.position.x)}, {Math.round(g.position.z)}
        </p>
      ))}
      {state.devices
        .filter((d) => d.actions.length)
        .sort((a, b) => Number(b.type === 'charge') - Number(a.type === 'charge'))
        .map((d) => (
          <button
            key={d.id}
            onClick={() =>
              d.type === 'camera'
                ? send({ type: 'WATCH_CAMERA', cameraId: d.id })
                : send({ type: 'REQUEST_DEVICE_ACTION', requestId: d.id, deviceId: d.id, action: d.actions[0] })
            }
          >
            {d.name}{' '}
            {d.type === 'charge' && 'F' + d.floor + ' / ' + Math.floor(d.position.x) + ', ' + Math.floor(d.position.z)} ·{' '}
            {d.actions[0]}
          </button>
        ))}
    </>
  );
}
