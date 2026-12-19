/**
 * Basic tactical map (Step 0). Draws the facility from the MAP snapshot and overlays
 * live state: operative, devices, tracked enemies (solid = confirmed, hollow = stale).
 */
import { useEffect, useRef } from 'react';
import type { CompanionSnapshot, MapSnapshot } from '../shared/events';

const COLORS = {
  bg: '#05080c',
  floor: '#132028',
  ground: '#0b1218',
  wall: '#2d4a58',
  low: '#1d3440',
  fence: '#1a2a33',
  ghost: '#2ad4ff',
  hostile: '#ff3b30',
  amber: '#ffa53a',
  safe: '#37d67a',
};

export function MapView({ map, state }: { map: MapSnapshot; state: CompanionSnapshot }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cssW = c.clientWidth;
    const cell = cssW / map.width;
    const cssH = cell * map.height;
    c.style.height = `${cssH}px`;
    c.width = Math.round(cssW * dpr);
    c.height = Math.round(cssH * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr * cell, 0, 0, dpr * cell, 0, 0); // draw in tile units
    g.fillStyle = COLORS.bg;
    g.fillRect(0, 0, map.width, map.height);

    map.tiles.forEach((row, z) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        let col: string | null = null;
        if (ch === ',' || ch === 'P') col = COLORS.ground;
        else if (ch === '.' || ch === '_' || ch === 'X') col = COLORS.floor;
        else if (ch === '#' || ch === 'R' || ch === 'T') col = COLORS.wall;
        else if (ch === 'C' || ch === 'k' || ch === 'A') col = COLORS.low;
        else if (ch === 'F') col = COLORS.fence;
        if (col) {
          g.fillStyle = col;
          g.fillRect(x, z, 1.02, 1.02);
        }
      }
    });

    // Devices
    for (const d of state.devices) {
      const { x, z } = d.position;
      if (d.type === 'light') {
        g.fillStyle = d.state.on ? 'rgba(220,235,255,0.9)' : 'rgba(80,90,100,0.8)';
        g.beginPath();
        g.arc(x, z, 0.22, 0, Math.PI * 2);
        g.fill();
      } else if (d.type === 'camera') {
        const online = d.state.mode === 'online';
        g.fillStyle = online ? COLORS.hostile : COLORS.ghost;
        g.fillRect(x - 0.3, z - 0.3, 0.6, 0.6);
      } else if (d.type === 'terminal') {
        g.strokeStyle = COLORS.ghost;
        g.lineWidth = 0.12;
        g.strokeRect(x - 0.35, z - 0.35, 0.7, 0.7);
      } else if (d.type === 'door') {
        g.fillStyle = COLORS.safe;
        g.fillRect(x - 0.45, z - 0.15, 0.9, 0.3);
      }
    }

    // Enemies Ghostlink knows about
    for (const e of state.enemies) {
      const age = state.time - e.lastSeenAt;
      const alpha = e.confidence === 'confirmed' ? 1 : Math.max(0.15, 1 - age / 20);
      g.globalAlpha = alpha;
      g.strokeStyle = g.fillStyle = COLORS.hostile;
      g.lineWidth = 0.12;
      g.beginPath();
      g.arc(e.position.x, e.position.z, 0.38, 0, Math.PI * 2);
      if (e.confidence === 'confirmed') g.fill();
      else g.stroke();
      g.globalAlpha = 1;
    }

    // Operative
    const p = state.player;
    g.save();
    g.translate(p.position.x, p.position.z);
    g.rotate(p.facing);
    g.fillStyle = COLORS.ghost;
    g.beginPath();
    g.moveTo(0.5, 0);
    g.lineTo(-0.35, 0.3);
    g.lineTo(-0.2, 0);
    g.lineTo(-0.35, -0.3);
    g.closePath();
    g.fill();
    g.restore();
  }, [map, state]);

  return (
    <section className="map-wrap">
      <canvas ref={ref} className="map" />
      <div className="map-legend">
        <span className="ghost">▲ you</span> <span className="bad">■ camera</span> <span className="bad">● confirmed</span> <span className="bad">○ last known</span>
      </div>
    </section>
  );
}
