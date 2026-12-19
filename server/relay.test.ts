import { describe, expect, it } from 'vitest';
import { RelayHub, type RelaySocket } from './relay';
import type { RelayToClient } from '../src/shared/relayProtocol';

function fakeSocket() {
  const inbox: RelayToClient[] = [];
  const sock: RelaySocket & { inbox: RelayToClient[]; closed: boolean } = {
    inbox,
    closed: false,
    send: (t: string) => inbox.push(JSON.parse(t)),
    close() {
      this.closed = true;
    },
  };
  return sock;
}

const last = (s: { inbox: RelayToClient[] }) => s.inbox[s.inbox.length - 1];

describe('RelayHub', () => {
  it('pairs a host and a phone and forwards data both ways', () => {
    const hub = new RelayHub();
    const host = fakeSocket();
    const phone = fakeSocket();

    hub.handleMessage(host, JSON.stringify({ op: 'host' }));
    const hosted = host.inbox[0];
    expect(hosted.op).toBe('hosted');
    const code = (hosted as { code: string }).code;
    expect(code).toMatch(/^\d{4}$/);

    hub.handleMessage(phone, JSON.stringify({ op: 'join', code }));
    expect(phone.inbox.map((m) => m.op)).toEqual(['joined', 'peer']);
    expect(last(host)).toEqual({ op: 'peer', present: true });

    hub.handleMessage(phone, JSON.stringify({ op: 'send', data: { type: 'PHONE_RELEASED' } }));
    expect(last(host)).toEqual({ op: 'data', data: { type: 'PHONE_RELEASED' } });

    hub.handleMessage(host, JSON.stringify({ op: 'send', data: 42 }));
    expect(last(phone)).toEqual({ op: 'data', data: 42 });
  });

  it('rejects unknown codes', () => {
    const hub = new RelayHub();
    const phone = fakeSocket();
    hub.handleMessage(phone, JSON.stringify({ op: 'join', code: '0000' }));
    expect(last(phone)).toEqual({ op: 'error', reason: 'no-such-room' });
  });

  it('lets a reloaded host reclaim its room with the token', () => {
    let now = 0;
    const hub = new RelayHub({ now: () => now, emptyRoomTtlMs: 1000 });
    const host = fakeSocket();
    hub.handleMessage(host, JSON.stringify({ op: 'host' }));
    const { code, token } = host.inbox[0] as { code: string; token: string };
    hub.handleClose(host);

    now = 500;
    const host2 = fakeSocket();
    hub.handleMessage(host2, JSON.stringify({ op: 'host', code, token }));
    expect(host2.inbox[0]).toEqual({ op: 'hosted', code, token });
  });

  it('expires empty rooms', () => {
    let now = 0;
    const hub = new RelayHub({ now: () => now, emptyRoomTtlMs: 1000 });
    const host = fakeSocket();
    hub.handleMessage(host, JSON.stringify({ op: 'host' }));
    hub.handleClose(host);
    now = 2000;
    hub.handleMessage(fakeSocket(), JSON.stringify({ op: 'join', code: '1234' })); // triggers sweep
    expect(hub.roomCount).toBe(0);
  });

  it('tells the host when the phone leaves', () => {
    const hub = new RelayHub();
    const host = fakeSocket();
    const phone = fakeSocket();
    hub.handleMessage(host, JSON.stringify({ op: 'host' }));
    const code = (host.inbox[0] as { code: string }).code;
    hub.handleMessage(phone, JSON.stringify({ op: 'join', code }));
    hub.handleClose(phone);
    expect(last(host)).toEqual({ op: 'peer', present: false });
  });
});
