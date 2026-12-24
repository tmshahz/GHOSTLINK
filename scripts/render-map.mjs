#!/usr/bin/env node
/** North-up estate atlas. Run with Node 24 and Chrome, or set CHROME. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
// Node strips TypeScript but unlike Vite needs explicit local extensions.
registerHooks({
  resolve(specifier, context, next) {
    return next(
      context.parentURL?.endsWith('/level/estate.ts') && specifier.startsWith('./') ? specifier + '.ts' : specifier,
      context,
    );
  },
});
const { estate: level } = await import('../src/game/level/estate.ts');

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = resolve('docs/maps');
mkdirSync(dir, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'estate-atlas-'));
const palette = {
  ' ': '#08111b',
  g: '#223935',
  p: '#525f66',
  b: '#83674f',
  '~': '#102b46',
  ',': '#37444d',
  '.': '#3b4958',
  '=': '#586670',
  '#': '#091521',
  C: '#956945',
  h: '#427056',
  S: '#776247',
  k: '#867355',
  T: '#788083',
  R: '#132734',
  D: '#55d8a3',
  W: '#ffcd72',
  v: '#39a6bc',
  F: '#748392',
  G: '#938996',
  J: '#ddbb7c',
  P: '#43deef',
  '^': '#38b1c7',
  _: '#537482',
};
const point = (x, y) => x + ',' + y;
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
function sheet(building, floor) {
  const ground = !building;
  const tiles = ground ? level.tiles : floor.tiles;
  const scale = ground ? 9 : 30,
    margin = 44,
    top = 108;
  const w = tiles[0].length * scale,
    h = tiles.length * scale;
  const width = w + 2 * margin + 320,
    height = Math.max(1024, top + h + 50);
  const x = (u) => margin + (u - (building?.x ?? 0)) * scale,
    y = (v) => top + (v - (building?.z ?? 0)) * scale;
  const rows = [];
  const text = (u, v, label, size = 15, color = '#e1f0f7', align = 'start') =>
    rows.push(
      `<text x="${u}" y="${v}" fill="${color}" font-size="${size}" text-anchor="${align}" stroke="#09141f" stroke-width="4" paint-order="stroke">${escape(label)}</text>`,
    );
  const rect = (u, v, a, b, c) => rows.push(`<rect x="${u}" y="${v}" width="${a}" height="${b}" fill="${c}"/>`);
  const circle = (u, v, r, c) =>
    rows.push(`<circle cx="${u}" cy="${v}" r="${r}" fill="${c}" stroke="#0b1420" stroke-width="2"/>`);
  const inSheet = (p) =>
    (p.floor ?? 0) === (floor?.index ?? 0) &&
    (ground
      ? !level.buildings.some((b) => p.x >= b.x && p.x < b.x + b.w && p.z >= b.z && p.z < b.z + b.h)
      : p.x >= building.x && p.x < building.x + building.w && p.z >= building.z && p.z < building.z + building.h);
  const name = ground ? 'Estate grounds' : building.name + '   /   ' + floor.name;
  rect(0, 0, width, height, '#08111b');
  text(margin, 37, 'G H O S T L I N K      /      FIELD  ATLAS', 14, '#65def9');
  text(margin, 81, name, 32);
  text(margin + w, 79, tiles[0].length + ' × ' + tiles.length + ' m     ↑  N', 17, '#98acbc', 'end');
  tiles.forEach((row, j) => {
    for (let i = 0; i < row.length;) {
      let n = 1;
      while (row[i + n] === row[i]) n++;
      rect(margin + i * scale, top + j * scale, n * scale, scale, palette[row[i]] ?? '#465266');
      i += n;
    }
  });
  const grid = ground ? 20 : 5;
  for (let i = 0; i < tiles[0].length; i++)
    if ((i + (building?.x ?? 0)) % grid === 0) {
      const u = margin + i * scale;
      rect(u, top, 1, h, '#ffffff20');
      text(u, top + h + 24, String(i + (building?.x ?? 0)), 13, '#91abbd', 'middle');
    }
  for (let j = 0; j < tiles.length; j++)
    if ((j + (building?.z ?? 0)) % grid === 0) {
      const v = top + j * scale;
      rect(margin, v, w, 1, '#ffffff20');
      text(margin - 6, v + 5, String(j + (building?.z ?? 0)), 13, '#91abbd', 'end');
    }
  if (ground)
    for (const b of level.buildings) {
      rect(x(b.x), y(b.z), b.w * scale, b.h * scale, '#101c29');
      text(x(b.x + b.w / 2), y(b.z + b.h / 2), b.name, 24, '#e7f3f5', 'middle');
      for (const [j, row] of b.floors.find((f) => !f.index).tiles.entries())
        for (let i = 0; i < row.length; i++)
          if ('DWv'.includes(row[i])) rect(x(b.x + i), y(b.z + j), scale + 2, scale + 2, palette[row[i]]);
    }
  const listX = margin + w + 28;
  let ly = top + 10;
  function legend(s, c = '#afc2cc') {
    text(listX, ly, s, 15, c);
    ly += 25;
  }
  legend('SYMBOLS', '#68e2f9');
  for (const [s, c] of [
    ['●  Camera and centre line', '#ff756f'],
    ['●  Light circuit', '#ffdf8b'],
    ['●  Kit cache', '#7ceaff'],
    ['—  Patrol waypoints', '#ffa974'],
    ['■  Door', '#55d8a3'],
    ['■  Vaultable window', '#ffcd72'],
    ['■  Crawl duct', '#39bdcf'],
    ['●  Floor link', '#b6a5ff'],
  ])
    legend(s, c);
  for (const d of level.devices.filter((d) => inSheet(d.position))) {
    const u = x(d.position.x),
      v = y(d.position.z);
    if(d.id==='warehouse-cage')text(u-10,v-7,'LOCK',13,'#ffb34c','end');
    if (d.type === 'light') circle(u, v, ground ? 4 : 6, '#ffdf8b');
    if (d.type !== 'camera') continue;
    circle(u, v, ground ? 5 : 7, '#ff756f');
    rows.push(
      `<path d="M${u} ${v} l${Math.cos(d.facing) * 24} ${Math.sin(d.facing) * 24}" stroke="#ff756f" stroke-width="3"/>`,
    );
  }
  ly += 18;
  legend('PATROLS', '#68e2f9');
  for (const g of level.guards.filter((g) => inSheet(g.spawn))) {
    const stops = [g.spawn, ...g.route].map((p) => point(x(p.x), y(p.z))).join(' ');
    rows.push(`<polyline points="${stops}" fill="none" stroke="#ffa974" stroke-dasharray="6 4" stroke-width="2"/>`);
    text(x(g.spawn.x), y(g.spawn.z), g.id, 15, '#ffa974', 'middle');
    legend(g.id + '    ' + g.name);
  }
  if (floor)
    for (const room of floor.rooms)
      text(x(room.x + room.w / 2), y(room.z + room.h / 2) - 18, room.name, 19, '#ffffff', 'middle');
  for (const l of level.links)
    for (const p of [l.from, l.to])
      if (inSheet(p)) {
        circle(x(p.x), y(p.z), 6, '#b6a5ff');
        text(x(p.x) + 8, y(p.z) - 8, l.kind, 14, '#c7bcff');
      }
  for (const item of level.items.filter((i) => inSheet(i.position))) {
    const u = x(item.position.x),
      v = y(item.position.z);
    circle(u, v, 5, '#7ceaff');
    text(u + 8, v + 16, item.kind, 14, '#7ceaff');
  }
  for (const [label, p] of Object.entries({ ...level.targets, 'Start / extract': level.extraction }))
    if (inSheet(p)) {
      circle(x(p.x), y(p.z), 9, '#ebff99');
      text(x(p.x) + 14, y(p.z) + 5, label.toUpperCase(), 17, '#ebff99');
    }
  const file = ground ? 'estate-ground' : 'estate-' + building.id + '-' + (floor.index < 0 ? 'basement' : floor.index);
  const svg = join(temp, file + '.svg');
  writeFileSync(
    svg,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Helvetica, Arial, sans-serif" font-weight="600">${rows.join('')}</svg>`,
  );
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--user-data-dir=' + join(temp, 'profile'),
      '--force-device-scale-factor=1',
      '--window-size=' + width + ',' + height,
      '--screenshot=' + join(dir, file + '.png'),
      pathToFileURL(svg).href,
    ],
    { stdio: 'ignore', timeout: 30000 },
  );
  console.log('Wrote ' + file + '.png');
}
try {
  sheet();
  for (const b of level.buildings) for (const f of b.floors) sheet(b, f);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
