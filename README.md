# Ghostlink

A browser stealth game. The laptop shows the physical infiltration; your real phone is Ghostlink, the device that sees and controls the facility's network.

**Status:** Step 0 + bigger map. A rainy night yard outside a seven-room building (office, security, server room, corridor, storage, loading bay, break room), phone pairing by QR code, light and door control from the phone, flashlight, item pickups, and a placeholder breach that disables cameras. Guards are still blind (task 003).

## Play it locally

```bash
npm install
npm run dev
```

1. Open http://localhost:5173 on your computer.
2. Scan the QR code with your phone (same Wi-Fi), or press **P** to use the desktop phone fallback.
3. Press **Enter**. Move with **WASD**, **Shift** to sprint, **C** to crouch, **F** flashlight, **1–3 / Q** kit, **click** to use an item, mouse wheel to zoom, **`** for the debug overlay.

## For contributors and agents

Read [AGENTS.md](AGENTS.md). Who is doing what lives in [agents/](agents/README.md): the [board](agents/BOARD.md), task cards, reports and the [log](agents/LOG.md). The full design brief is [docs/GHOSTLINK_MASTER_BRIEF.md](docs/GHOSTLINK_MASTER_BRIEF.md) and decisions are in [docs/decisions.md](docs/decisions.md).
