# Ghostlink

A browser stealth game. The laptop shows the physical infiltration; your real phone is Ghostlink, the device that sees and controls the facility's network.

**Status:** Step 0. A playable foundation: a rainy outdoor loading yard → loading bay → dark security room, phone pairing by QR code, light control from the phone, a placeholder breach that disables the exit camera.

## Play it locally

```bash
npm install
npm run dev
```

1. Open http://localhost:5173 on your computer.
2. Scan the QR code with your phone (same Wi-Fi), or press **P** to use the desktop phone fallback.
3. Press **Enter**. Move with **WASD**, **Shift** to sprint, **C** to crouch, mouse wheel to zoom, **`** for the debug overlay.

## For contributors and agents

Read [AGENTS.md](AGENTS.md). The full design brief is [docs/GHOSTLINK_MASTER_BRIEF.md](docs/GHOSTLINK_MASTER_BRIEF.md), decisions are in [docs/decisions.md](docs/decisions.md), and task cards are in [docs/tasks/](docs/tasks/).
