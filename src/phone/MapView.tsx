/**
 * Tactical map: annex tiles, room labels, operative, devices, confirmed/stale tracks.
 * Pinch or double-tap to zoom. North-up.
 */
import { useEffect, useRef } from 'react';
import type { CompanionSnapshot, MapSnapshot } from '../shared/events';

const COLORS = {
  bg: '#05080c',
  floor: '#132028',
  ground: '#0b1218',
  wall: '#2d4a58',
  low: '#1d3440',
  tall: '#243844',
  fence: '#1a2a33',
  door: '#1a3038',
  ghost: '#2ad4ff',
  hostile: '#ff3b30',
  amber: '#ffa53a',
  safe: '#37d67a',
};

export function MapView({ map, state }: { map: MapSnapshot; state: CompanionSnapshot }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const view = useRef({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const lastTap = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const cssW = stage.clientWidth;
      const cssH = stage.clientHeight;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      const g = canvas.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = COLORS.bg;
      g.fillRect(0, 0, cssW, cssH);

      const fit = Math.min(cssW / map.width, cssH / map.height);
      const { scale, x: panX, y: panY } = view.current;
      const cell = fit * scale;
      const ox = (cssW - map.width * cell) / 2 + panX;
      const oy = (cssH - map.height * cell) / 2 + panY;
      g.save();
      g.translate(ox, oy);
      g.scale(cell, cell);

      map.tiles.forEach((row, z) => {
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          let col: string | null = null;
          if (ch === ',' || ch === 'P') col = COLORS.ground;
          else if (ch === '.' || ch === '_' || ch === 'X') col = COLORS.floor;
          else if (ch === '#' || ch === 'R' || ch === 'T' || ch === 'S' || ch === 'V') col = COLORS.wall;
          else if (ch === 'C' || ch === 'k' || ch === 'A') col = COLORS.low;
          else if (ch === 'F') col = COLORS.fence;
          else if (ch === 'D') col = COLORS.door;
          if (col) {
            g.fillStyle = col;
            g.fillRect(x, z, 1.02, 1.02);
          }
        }
      });

      const here = state.player.room;
      for (const room of map.rooms) {
        if (room.id === here) {
          g.fillStyle = 'rgba(42, 212, 255, 0.10)';
          g.fillRect(room.x, room.z, room.w, room.h);
          g.strokeStyle = 'rgba(42, 212, 255, 0.55)';
          g.lineWidth = 0.08;
          g.strokeRect(room.x + 0.04, room.z + 0.04, room.w - 0.08, room.h - 0.08);
        }
        g.fillStyle = room.id === here ? COLORS.ghost : 'rgba(211, 221, 230, 0.45)';
        g.font = `${Math.max(0.55, 9 / cell)}px ui-monospace, monospace`;
        g.textAlign = 'center';
        g.fillText(room.name.toUpperCase(), room.x + room.w / 2, room.z + 0.85);
      }

      for (const d of state.devices) {
        drawDevice(g, d, cell);
      }

      for (const e of state.enemies) {
        const age = Math.max(0, state.time - e.lastSeenAt);
        const stale = e.confidence === 'stale';
        const alpha = stale ? Math.max(0.18, 1 - age / 30) : 1;
        g.save();
        g.globalAlpha = alpha;
        g.translate(e.position.x, e.position.z);
        g.rotate(e.facing);
        g.strokeStyle = g.fillStyle = COLORS.hostile;
        g.lineWidth = 0.1;
        g.beginPath();
        g.moveTo(0.42, 0);
        g.lineTo(-0.28, 0.26);
        g.lineTo(-0.16, 0);
        g.lineTo(-0.28, -0.26);
        g.closePath();
        if (stale) {
          g.setLineDash([0.12, 0.1]);
          g.stroke();
        } else {
          g.fill();
        }
        g.restore();
      }

      const p = state.player;
      g.save();
      g.translate(p.position.x, p.position.z);
      g.rotate(p.facing);
      g.fillStyle = COLORS.ghost;
      g.beginPath();
      g.moveTo(0.55, 0);
      g.lineTo(-0.38, 0.32);
      g.lineTo(-0.22, 0);
      g.lineTo(-0.38, -0.32);
      g.closePath();
      g.fill();
      if (p.flashlight) {
        g.fillStyle = 'rgba(220, 235, 255, 0.18)';
        g.beginPath();
        g.moveTo(0.2, 0);
        g.arc(0.2, 0, 2.4, -0.4, 0.4);
        g.closePath();
        g.fill();
      }
      g.restore();
      g.restore();
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(stage);

    const apply = () => draw();

    const onPointerDown = (ev: PointerEvent) => {
      stage.setPointerCapture(ev.pointerId);
      pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: view.current.scale };
      }
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (!pointers.current.has(ev.pointerId)) return;
      const prev = pointers.current.get(ev.pointerId)!;
      pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.current.size === 2 && pinch.current) {
        const [a, b] = [...pointers.current.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        view.current.scale = clamp(pinch.current.scale * (dist / Math.max(1, pinch.current.dist)), 1, 3.4);
        apply();
        return;
      }
      if (pointers.current.size === 1 && view.current.scale > 1.02) {
        view.current.x += ev.clientX - prev.x;
        view.current.y += ev.clientY - prev.y;
        apply();
      }
    };
    const onPointerUp = (ev: PointerEvent) => {
      pointers.current.delete(ev.pointerId);
      if (pointers.current.size < 2) pinch.current = null;
      const now = Date.now();
      if (now - lastTap.current < 280) {
        view.current.scale = view.current.scale > 1.2 ? 1 : 2.2;
        if (view.current.scale === 1) {
          view.current.x = 0;
          view.current.y = 0;
        }
        apply();
      }
      lastTap.current = now;
    };

    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerUp);
    return () => {
      ro.disconnect();
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', onPointerUp);
      stage.removeEventListener('pointercancel', onPointerUp);
    };
  }, [map, state]);

  const room = map.rooms.find((r) => r.id === state.player.room);

  return (
    <section className="map-wrap">
      <div className="map-meta">
        <span>{room ? room.name : 'Yard'}</span>
        <span className="dim">pinch / double-tap zoom</span>
      </div>
      <div ref={stageRef} className="map-stage">
        <canvas ref={canvasRef} className="map" />
      </div>
      <div className="map-legend">
        <span className="ghost">▲ you</span>
        <span className="bad">▲ confirmed</span>
        <span className="bad hollow">△ stale</span>
        <span>◉ light</span>
        <span className="bad">▣ cam</span>
        <span className="ghost">◆ terminal</span>
      </div>
    </section>
  );
}

function drawDevice(g: CanvasRenderingContext2D, d: CompanionSnapshot['devices'][number], cell: number) {
  const { x, z } = d.position;
  g.save();
  g.translate(x, z);
  if (d.type === 'light') {
    const on = Boolean(d.state.on);
    g.fillStyle = on ? 'rgba(220,235,255,0.95)' : 'rgba(80,90,100,0.85)';
    g.strokeStyle = on ? '#dce9ff' : '#6d7a86';
    g.lineWidth = 0.08;
    g.beginPath();
    g.arc(0, 0, 0.22, 0, Math.PI * 2);
    if (on) g.fill();
    else g.stroke();
  } else if (d.type === 'camera') {
    const online = d.state.mode === 'online';
    g.fillStyle = online ? COLORS.hostile : COLORS.ghost;
    g.strokeStyle = g.fillStyle;
    g.lineWidth = 0.08;
    g.beginPath();
    g.moveTo(0.28, 0);
    g.lineTo(-0.22, 0.2);
    g.lineTo(-0.22, -0.2);
    g.closePath();
    if (online) g.fill();
    else g.stroke();
    const left = Number(d.state.secondsLeft ?? 0);
    if (!online && left > 0) {
      g.fillStyle = COLORS.ghost;
      g.font = `${Math.max(0.5, 8 / cell)}px ui-monospace, monospace`;
      g.textAlign = 'left';
      g.fillText(`${left}s`, 0.34, 0.12);
    }
  } else if (d.type === 'terminal') {
    g.strokeStyle = COLORS.ghost;
    g.lineWidth = 0.1;
    g.strokeRect(-0.28, -0.28, 0.56, 0.56);
    g.fillStyle = COLORS.ghost;
    g.fillRect(-0.08, -0.08, 0.16, 0.16);
  } else if (d.type === 'door') {
    const locked = Boolean(d.state.locked);
    g.fillStyle = locked ? COLORS.amber : COLORS.safe;
    g.fillRect(-0.42, -0.12, 0.84, 0.24);
    if (locked) {
      g.strokeStyle = COLORS.amber;
      g.lineWidth = 0.07;
      g.strokeRect(-0.42, -0.12, 0.84, 0.24);
    }
  }
  g.restore();
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}
