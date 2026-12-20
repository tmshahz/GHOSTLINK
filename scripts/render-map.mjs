#!/usr/bin/env node
/**
 * Draws a level as a labelled top-down map (north up), for planning and for briefing
 * other tools.
 *   npm run map              -> docs/maps/<level>.svg, .png and .md
 * Reads the real level data, so re-run it after the map changes.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { annex } from '../src/game/level/annex.ts';

const level = annex;
const S = 26; // pixels per metre (1 tile = 1 m)
const PAD = 40;
const LEGEND_W = 330;
const rows = level.tiles.length;
const cols = level.tiles[0].length;
const W = PAD * 2 + cols * S + LEGEND_W;
const H = PAD * 2 + rows * S + 40;
const X = (x) => PAD + x * S;
const Z = (z) => PAD + z * S;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const ZONE = { utilities: '#2ad4ff', security: '#ff4d5e', admin: '#ffb347', vault: '#c38bff' };
const TILE = {
  ',': '#2a2f36', P: '#2a2f36',
  '.': '#4a5058', _: '#7b8794', X: '#3ddc84', D: '#4a5058',
  '#': '#0d0f12', F: '#2a2f36',
  C: '#8a6a3f', k: '#6d5a44', A: '#6d5a44',
  R: '#1d2633', T: '#3b4652', S: '#3a3128', V: '#26405e',
};
const PROP = { C: 'crate', k: 'desk', A: 'terminal desk', R: 'server rack', T: 'truck', S: 'shelf', V: 'vending' };

const BLOCKS = new Set(['#', 'R', 'T', 'S', 'V']);
/** Area visible from (x, z) between two angles, stopped by walls and tall props. */
function visPoly(x, z, a0, a1, range, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    let d = 0;
    while (d < range) {
      const nd = d + 0.05;
      const ch = level.tiles[Math.floor(z + dz * nd)]?.[Math.floor(x + dx * nd)];
      if (ch === undefined || (BLOCKS.has(ch) && !(Math.floor(x) === Math.floor(x + dx * nd) && Math.floor(z) === Math.floor(z + dz * nd)))) break;
      d = nd;
    }
    pts.push([x + dx * d, z + dz * d]);
  }
  return pts;
}
const poly = (pts) => pts.map(([px, pz]) => `${X(px).toFixed(1)},${Z(pz).toFixed(1)}`).join(' ');

const out = [];
out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">`);
out.push(`<rect width="${W}" height="${H}" fill="#14171b"/>`);
out.push(`<text x="${PAD}" y="26" fill="#e8eef5" font-size="18" font-weight="bold">${esc(level.name)}  ·  ${cols} × ${rows} m  ·  north up</text>`);

// Tiles
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const ch = level.tiles[r][c];
    out.push(`<rect x="${X(c)}" y="${Z(r)}" width="${S}" height="${S}" fill="${TILE[ch] ?? '#000'}"/>`);
    if (ch === 'F') out.push(`<path d="M${X(c)} ${Z(r)}l${S} ${S}M${X(c) + S} ${Z(r)}l${-S} ${S}" stroke="#8b96a3" stroke-width="1.4" opacity="0.7"/>`);
    if (ch === 'R') out.push(`<rect x="${X(c) + 5}" y="${Z(r) + 3}" width="${S - 10}" height="${S - 6}" fill="none" stroke="#4fa3ff" stroke-width="1" opacity="0.6"/>`);
  }
}
// Grid
for (let c = 0; c <= cols; c++) out.push(`<line x1="${X(c)}" y1="${Z(0)}" x2="${X(c)}" y2="${Z(rows)}" stroke="#fff" stroke-opacity="${c % 5 ? 0.04 : 0.12}"/>`);
for (let r = 0; r <= rows; r++) out.push(`<line x1="${X(0)}" y1="${Z(r)}" x2="${X(cols)}" y2="${Z(r)}" stroke="#fff" stroke-opacity="${r % 5 ? 0.04 : 0.12}"/>`);
for (let c = 0; c <= cols; c += 5) out.push(`<text x="${X(c)}" y="${Z(0) - 6}" fill="#8b96a3" font-size="10" text-anchor="middle">${c}</text>`);
for (let r = 0; r <= rows; r += 5) out.push(`<text x="${X(0) - 6}" y="${Z(r) + 4}" fill="#8b96a3" font-size="10" text-anchor="end">${r}</text>`);

// Light pools
const lights = level.devices.filter((d) => d.type === 'light');
for (const l of lights) {
  const pts = visPoly(l.position.x, l.position.z, 0, Math.PI * 2, l.radius, 90);
  out.push(`<polygon points="${poly(pts)}" fill="#ffe9a8" fill-opacity="0.13" stroke="#ffe9a8" stroke-opacity="0.35" stroke-dasharray="3 4"/>`);
}

// Rooms
for (const rm of level.rooms) {
  out.push(`<rect x="${X(rm.x)}" y="${Z(rm.z)}" width="${rm.w * S}" height="${rm.h * S}" fill="none" stroke="#e8eef5" stroke-opacity="0.25" stroke-width="1.5"/>`);
  out.push(`<text x="${X(rm.x + rm.w / 2)}" y="${Z(rm.z) + 16}" fill="#e8eef5" font-size="13" font-weight="bold" text-anchor="middle" opacity="0.9">${esc(rm.name.toUpperCase())}</text>`);
}
const outsideLabels = [
  ['YARD (start)', 24, 35.4], ['BACK ALLEY', 6, 18], ['EAST STRIP', 45.5, 20], ['GATE BOOTH', 4.5, 29.4], ['TRUCK', 20.5, 27.6],
];
for (const [t, x, z] of outsideLabels) out.push(`<text x="${X(x)}" y="${Z(z)}" fill="#cfd8e3" font-size="12" font-weight="bold" text-anchor="middle" opacity="0.75">${t}</text>`);

// Cameras: vision wedge
for (const cam of level.devices.filter((d) => d.type === 'camera')) {
  const { x, z } = cam.position;
  const half = cam.fov / 2 + (cam.sweep ?? 0);
  const pts = [[x, z], ...visPoly(x, z, cam.facing - half, cam.facing + half, cam.range, 60)];
  out.push(`<polygon points="${poly(pts)}" fill="#ff4d5e" fill-opacity="0.16" stroke="#ff4d5e" stroke-opacity="0.55"/>`);
}

// Guard routes
const GUARD_COLORS = ['#ff9f43', '#f368e0', '#feca57', '#54a0ff'];
level.guards.forEach((g, i) => {
  const col = GUARD_COLORS[i % GUARD_COLORS.length];
  const pts = [...g.route, ...(g.loop ? [g.route[0]] : [])];
  out.push(`<polyline points="${pts.map((p) => `${X(p.x)},${Z(p.z)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="6 4" opacity="0.85"/>`);
  g.route.forEach((p) => {
    if (p.wait) out.push(`<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="4" fill="${col}"/>`);
  });
  out.push(`<circle cx="${X(g.spawn.x)}" cy="${Z(g.spawn.z)}" r="9" fill="${col}" stroke="#000" stroke-width="1.5"/>`);
  out.push(`<text x="${X(g.spawn.x)}" y="${Z(g.spawn.z) + 4}" fill="#000" font-size="10" font-weight="bold" text-anchor="middle">${esc(g.id.toUpperCase())}</text>`);
});

// Devices
for (const d of level.devices) {
  const cx = X(d.position.x);
  const cz = Z(d.position.z);
  const zc = ZONE[d.networkZone] ?? '#fff';
  if (d.type === 'light') {
    out.push(`<circle cx="${cx}" cy="${cz}" r="5" fill="#ffe9a8" stroke="${zc}" stroke-width="2"/>`);
  } else if (d.type === 'camera') {
    out.push(`<rect x="${cx - 6}" y="${cz - 6}" width="12" height="12" fill="#ff4d5e" stroke="#fff" stroke-width="1.5"/>`);
  } else if (d.type === 'terminal') {
    out.push(`<path d="M${cx} ${cz - 10}l10 10l-10 10l-10 -10z" fill="#2ad4ff" stroke="#fff" stroke-width="1.5"/>`);
    out.push(`<text x="${cx + 14}" y="${cz + 4}" fill="#2ad4ff" font-size="11" font-weight="bold">TERMINAL → ${esc(d.grantsZone)} net</text>`);
  } else if (d.type === 'door') {
    if (d.isExit) {
      out.push(`<rect x="${cx - 13}" y="${cz - 9}" width="26" height="18" rx="3" fill="#3ddc84" stroke="#fff"/>`);
      out.push(`<text x="${cx}" y="${cz + 4}" fill="#000" font-size="10" font-weight="bold" text-anchor="middle">EXIT</text>`);
    } else {
      out.push(`<rect x="${cx - 9}" y="${cz - 9}" width="18" height="18" fill="${d.locked ? '#c0392b' : '#3ddc84'}" stroke="${zc}" stroke-width="2.5"/>`);
      out.push(`<text x="${cx}" y="${cz + 4}" fill="#fff" font-size="10" font-weight="bold" text-anchor="middle">D</text>`);
    }
  }
}

// Items
const ITEM = { 'tranq-pistol': ['P', 'Tranq pistol'], 'tranq-darts': ['d', 'Tranq darts'], 'noise-maker': ['N', 'Noise-maker'], emp: ['E', 'EMP'] };
for (const it of level.items) {
  const [glyph] = ITEM[it.kind];
  out.push(`<circle cx="${X(it.position.x)}" cy="${Z(it.position.z)}" r="9" fill="#0b1f2a" stroke="#2ad4ff" stroke-width="2"/>`);
  out.push(`<text x="${X(it.position.x)}" y="${Z(it.position.z) + 4}" fill="#2ad4ff" font-size="11" font-weight="bold" text-anchor="middle">${glyph}</text>`);
}

// Player spawn
const spawnRow = level.tiles.findIndex((r) => r.includes('P'));
const spawnCol = level.tiles[spawnRow].indexOf('P');
out.push(`<path d="M${X(spawnCol + 0.5)} ${Z(spawnRow + 0.5) - 11}l9 18h-18z" fill="#2ad4ff" stroke="#fff" stroke-width="1.5"/>`);
out.push(`<text x="${X(spawnCol + 0.5) + 14}" y="${Z(spawnRow + 0.5) + 5}" fill="#2ad4ff" font-size="12" font-weight="bold">YOU START</text>`);

// Scale bar
out.push(`<line x1="${X(0)}" y1="${Z(rows) + 22}" x2="${X(10)}" y2="${Z(rows) + 22}" stroke="#e8eef5" stroke-width="3"/>`);
out.push(`<text x="${X(10) + 8}" y="${Z(rows) + 26}" fill="#e8eef5" font-size="12">10 m  (1 square = 1 m)</text>`);

// Legend
let ly = PAD;
const lx = PAD + cols * S + 30;
const line = (svgIcon, label) => {
  out.push(`<g transform="translate(${lx},${ly})">${svgIcon}</g><text x="${lx + 30}" y="${ly + 5}" fill="#cfd8e3" font-size="12">${esc(label)}</text>`);
  ly += 22;
};
const head = (t) => {
  ly += 8;
  out.push(`<text x="${lx}" y="${ly}" fill="#e8eef5" font-size="13" font-weight="bold">${t}</text>`);
  ly += 18;
};
head('Ground');
for (const [ch, label] of [[',', 'Outdoor ground'], ['.', 'Indoor floor'], ['_', 'Doorway (open)'], ['#', 'Wall (blocks sight)']]) line(`<rect x="-8" y="-8" width="16" height="16" fill="${TILE[ch]}" stroke="#555"/>`, label);
line(`<rect x="-8" y="-8" width="16" height="16" fill="${TILE.F}" stroke="#555"/><path d="M-8 -8l16 16M8 -8l-16 16" stroke="#8b96a3"/>`, 'Fence (see-through)');
head('Cover');
for (const ch of ['C', 'k']) line(`<rect x="-8" y="-8" width="16" height="16" fill="${TILE[ch]}"/>`, `${PROP[ch]}: low cover, hides you crouched`);
for (const ch of ['S', 'R', 'T', 'V']) line(`<rect x="-8" y="-8" width="16" height="16" fill="${TILE[ch]}" stroke="#555"/>`, `${PROP[ch]}: tall, blocks sight`);
head('Devices (ring colour = network)');
line(`<circle r="5" fill="#ffe9a8" stroke="${ZONE.utilities}" stroke-width="2"/>`, 'Light + its pool (dashed)');
line(`<rect x="-6" y="-6" width="12" height="12" fill="#ff4d5e" stroke="#fff"/>`, 'Camera + view (incl. sweep)');
line(`<path d="M0 -9l9 9l-9 9l-9 -9z" fill="#2ad4ff" stroke="#fff"/>`, 'Ghostlink terminal (hack here)');
line(`<rect x="-8" y="-8" width="16" height="16" fill="#c0392b"/>`, 'Door, locked (phone can unlock)');
line(`<rect x="-12" y="-8" width="24" height="16" rx="3" fill="#3ddc84"/>`, 'Exit (mission goal)');
for (const [z, c] of Object.entries(ZONE)) line(`<circle r="6" fill="none" stroke="${c}" stroke-width="3"/>`, `${z} network${level.startingZones.includes(z) ? ' (yours from start)' : ''}`);
head('Guards (dashed = patrol route)');
level.guards.forEach((g, i) => line(`<circle r="8" fill="${GUARD_COLORS[i]}"/>`, `${g.id.toUpperCase()} ${g.name}${g.equipment.includes('flashlight') ? ', flashlight' : ''}`));
line(`<circle r="4" fill="#ccc"/>`, 'Dot = stops and looks around');
head('Items');
for (const [, [glyph, name]] of Object.entries(ITEM)) line(`<circle r="9" fill="#0b1f2a" stroke="#2ad4ff" stroke-width="2"/><text y="4" fill="#2ad4ff" font-size="11" font-weight="bold" text-anchor="middle">${glyph}</text>`, name);
line(`<path d="M0 -10l9 18h-18z" fill="#2ad4ff"/>`, 'Player start');

out.push('</svg>');

const dir = resolve(process.cwd(), 'docs/maps');
mkdirSync(dir, { recursive: true });
const base = resolve(dir, level.id);
writeFileSync(`${base}.svg`, out.join('\n'));

// Facts sheet to paste next to the picture
const md = [];
md.push(`# ${level.name}: current map facts`, '', `Generated by \`npm run map\` from \`src/game/level/annex.ts\`. Picture: \`${level.id}.png\`.`, '');
md.push(`- Size: ${cols} × ${rows} m (1 square = 1 m). North is up. Player starts in the south-west of the yard.`);
md.push(`- Objective: ${level.objective}`);
md.push(`- Networks the player owns at the start: ${level.startingZones.join(', ')}. Others need a hack at a terminal.`);
md.push(`- Starting kit: ${level.startingLoadout.map((i) => `${i.kind} ×${i.amount}`).join(', ')}`, '');
md.push('## Rooms', '', '| Room | Size (m) |', '|---|---|');
for (const r of level.rooms) md.push(`| ${r.name} | ${r.w} × ${r.h} |`);
md.push('', '## Devices', '', '| Device | Type | Network | Notes |', '|---|---|---|---|');
for (const d of level.devices) {
  const note = d.type === 'camera' ? `range ${d.range} m, sweeps` : d.type === 'terminal' ? `hack here → gives ${d.grantsZone} net` : d.type === 'door' ? (d.isExit ? 'mission exit' : d.locked ? 'starts locked' : 'open') : `${d.radius} m pool`;
  md.push(`| ${d.name} | ${d.type} | ${d.networkZone} | ${note} |`);
}
md.push('', '## Guards', '');
for (const g of level.guards) md.push(`- **${g.name}** (${g.id}): ${g.route.length}-point patrol${g.equipment.includes('flashlight') ? ', carries a flashlight' : ''}.`);
md.push('', '## Items', '');
for (const it of level.items) md.push(`- ${ITEM[it.kind][1]}${it.amount ? ` ×${it.amount}` : ''}: in the ${level.rooms.find((r) => it.position.x >= r.x && it.position.x < r.x + r.w && it.position.z >= r.z && it.position.z < r.z + r.h)?.name ?? 'yard / outside'}`);
md.push('', '## How surveillance works right now', '');
md.push('- The phone only shows a guard while a camera on a network you own can see them; then a hollow "last seen" marker for 30 s.');
md.push(`- All ${level.devices.filter((d) => d.type === 'camera').length} cameras are on the security network, so before the hack the phone shows no guards at all, outside included.`);
md.push('- Hacking the office terminal gives the whole security network (all cameras, the server door, security lights), but you still only see what those cameras are pointed at.');
writeFileSync(`${base}.md`, md.join('\n') + '\n');

// PNG via headless Chrome (throwaway profile), else the SVG is enough (open it in a browser)
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
try {
  const profile = mkdtempSync(join(tmpdir(), 'ghostlink-map-'));
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`, '--force-device-scale-factor=1.5',
    `--window-size=${W},${H}`, `--screenshot=${base}.png`, pathToFileURL(`${base}.svg`).href], { stdio: 'ignore', timeout: 60000 });
  rmSync(profile, { recursive: true, force: true });
  console.log(`wrote ${base}.svg, .png, .md`);
} catch {
  console.log(`wrote ${base}.svg and .md (no PNG: set CHROME=/path/to/chrome, or open the SVG in a browser)`);
}
