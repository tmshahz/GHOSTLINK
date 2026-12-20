/**
 * Mounts the Ghostlink relay on the Vite dev/preview server:
 *   ws://<host>:<port>/relay       WebSocket relay
 *   http://<host>:<port>/relay-info  LAN URLs the phone can reach (for the QR code)
 */
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { networkInterfaces } from 'node:os';
import type { Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { RelayHub } from './relay';
import { RELAY_INFO_PATH, RELAY_MAX_MESSAGE_BYTES, RELAY_PATH, type RelayInfo } from '../src/shared/relayProtocol';

function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const ni of list ?? []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  // Prefer typical home/office LAN ranges first.
  return out.sort((a, b) => score(b) - score(a));
}

function score(ip: string): number {
  if (ip.startsWith('192.168.')) return 3;
  if (ip.startsWith('10.')) return 2;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 1;
  return 0;
}

function attach(httpServer: Server | null | undefined, getPort: () => number | undefined, use: (path: string, fn: (req: IncomingMessage, res: import('node:http').ServerResponse) => void) => void) {
  if (!httpServer) return;
  const hub = new RelayHub();
  const wss = new WebSocketServer({ noServer: true, maxPayload: RELAY_MAX_MESSAGE_BYTES * 4 });

  wss.on('connection', (ws: WebSocket) => {
    const sock = { send: (t: string) => ws.send(t), close: () => ws.close() };
    ws.on('message', (buf) => hub.handleMessage(sock, buf.toString()));
    ws.on('close', () => hub.handleClose(sock));
    ws.on('error', () => hub.handleClose(sock));
  });

  httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== RELAY_PATH) return; // leave Vite's HMR socket alone
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  use(RELAY_INFO_PATH, (_req, res) => {
    const port = getPort();
    const info: RelayInfo = { networkUrls: port ? lanAddresses().map((ip) => `http://${ip}:${port}`) : [] };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(info));
  });
}

function portOf(server: Server | null | undefined): number | undefined {
  const addr = server?.address();
  return addr && typeof addr === 'object' ? addr.port : undefined;
}

export function ghostlinkRelay(): Plugin {
  return {
    name: 'ghostlink-relay',
    configureServer(server) {
      const http = server.httpServer as Server | null;
      attach(http, () => portOf(http), (p, fn) => server.middlewares.use(p, fn));
    },
    configurePreviewServer(server) {
      const http = server.httpServer as Server | null;
      attach(http, () => portOf(http), (p, fn) => server.middlewares.use(p, fn));
    },
  };
}
