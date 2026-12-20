# Ghostlink v2: Level 1 "The Estate"

The owner's direction after the first playtests (2026-12-20). This replaces the small Annex as the target for the first full level. `GHOSTLINK_MASTER_BRIEF.md` is still the source for tone and the phone/laptop split. Where they disagree, **this file wins**. Items marked *(later)* are out of scope until the core is in.

## 1. The mission

Get into a waterfront estate at night and **steal the incriminating data** from the main building, then get back to the **dock where you started** (extraction).

- **Main objective:** steal the data (main building) → extract at the dock.
- **Optional:** rescue the prisoner held on the top floor of the warehouse and bring her to the dock.
- **Optional:** find C4 somewhere on the estate and destroy the hidden basement dungeon under the third building.
- *(later)* Challenges such as "no one killed", "everyone knocked out", "never seen"; robots; story radio calls with the ops team.

## 2. The map

```text
                 ┌───────────────────────────┐
                 │  MAIN BUILDING (3 floors) │   back of the estate, heavily guarded
                 │  floors step back → balconies / terraces
                 └─────────────┬─────────────┘
                     main yard, roads, walkways, gardens
        ┌──────────────┐                     ┌───────────────────────┐
        │  WAREHOUSE   │                     │  THIRD BUILDING       │
        │  2 floors    │                     │  2 floors + basement  │
        │  top: colonel's office + prisoner  │  basement: dungeon    │
        └──────────────┘                     └───────────────────────┘
                     slope / stairs / path up from the water
        ═══════════════ DOCKS (start + extraction) ═══════════════
```

- **Start:** on one of the private mansion docks. Quiet, calm, a soft opening. Two guards near the docks to learn the tranquilizer on (it's silenced).
- **Up from the docks** into the main yard. The warehouse and the third building are at the front, well spaced, with several roads and walkways between them. The main building is at the very back.
- **Every building has several ways in.** This matters most: front doors, side and back doors, loading doors, windows, climbing to balconies, crawling through drains and shafts.
- **Main building:** three floors. Each floor up is smaller than the one below, so the setbacks make balconies and terraces you can climb to. Most heavily fortified, most cameras.
- **Warehouse:** two floors. The top floor has the colonel's office and the prisoner.
- **Third building:** two floors plus a basement. The basement holds the dungeon (the optional C4 target). Has a crawl route in (a gutter or drain shaft, prone only).
- **Size: at least 5× the Annex on each side**, so roughly **240 × 190 m** for the whole estate (about 25× the area). The owner wants room to roam and to approach every building from different angles. Open ground between buildings needs cover, routes and sightlines worth thinking about, not empty space.
- **Approach variety is the point.** Every building gets several entry types: ground doors (front, side, back, loading), windows, climbing to balconies and roofs, and going **underneath** (drains, service tunnels, crawl spaces). Cameras go **everywhere** (inside every floor and around the outside), so watching feeds and timing matter.

## 3. Playing on the laptop

- **Over-the-shoulder third-person camera** replaces the top-down view. The mouse turns the camera and the character, and WASD moves relative to the camera. Aiming tightens the view over the shoulder and shows a small reticle.
- **Stances:** stand, crouch, **prone** (needed for crawl shafts and for hiding in low cover).
- **Climbing:** at marked spots only (ledges, drainpipes, crates under balconies). Walk up to one and press a key to climb. No free climbing.
- **One small item indicator** on screen (the only HUD). It shows the equipped item and lets you switch with a quick selector (wheel or 1–9 / Q). It fades when you aren't changing items.
- **Tagging:** look at a guard through **binoculars**, or while aiming, and press tag. A tagged guard shows on the phone's map.
- **Camera interaction:** walk close to a security camera, look at it and press the hack key. The phone opens a **quick hack** that switches the camera off for a few seconds.

## 4. The kit

| Item | Laptop | Phone | Kills? |
|---|---|---|---|
| Tranquilizer pistol | aim + shoot, silenced; starting weapon | ammo shown | No (sleep) |
| Pistol | aim + shoot, loud | — | Yes |
| Knife | close-range takedown | — | Yes |
| Knuckle duster | close-range takedown | — | No (knockout) |
| Noise-maker | **throw** or **place** | **activate** remotely when placed | — |
| EMP | **throw** or **place** | **trigger** remotely when placed | — |
| C4 | **place** | **detonate** | Yes, near the blast |
| Binoculars | look + tag | tagged guards appear on the map | — |

Placed devices show on the phone map. Tap one there to fire it. This is the core "two screens, one action" moment.

## 5. What you know, and how you earn it (information rules)

- **No free enemy positions.** The phone map only shows guards you **tagged** (binoculars, aiming, or from a camera feed), plus guards a camera you are watching can see right now.
- **Outside cameras** can be viewed on the phone **from the start**.
- **Inside cameras:** go **inside** a building, then run the **breach minigame** on the phone (anywhere inside, no terminal needed). That unlocks every camera on every floor of that building. While you hack, you stand still in a building you don't control, so pick a quiet spot.
- **Viewing ≠ controlling.** Watching feeds is remote. Switching a camera off needs you physically next to it (see §3).
- Buildings are **heavily covered by cameras**. That makes the feeds rich and makes moving around without hacking risky.
- Lights, doors and other devices: you control them from the phone map once the building is breached (§6).

## 6. The phone (Ghostlink v2)

The phone becomes fewer screens that each do more.

1. **Map (main screen).** The estate, with a **floor switcher** per building. Tap anything for a small popup of actions: a light → "Kill light"; a door → "Unlock / Lock"; a camera → "View feed"; a placed C4 → "Detonate"; a placed noise-maker → "Activate". Tagged guards are drawn here. The old GhostNet list folds into this screen.
2. **Cameras.** Feeds grouped by building and floor: outside ones from the start, inside ones after a breach. Tap a feed to watch it. You can **tag guards from a feed**.
3. **Kit.** What you carry, what is placed out in the world, and remote triggers.
4. **Comms / Intel.** *(later)* All dialogue happens on the phone, Codex-style.

Breach (building) and quick hack (one camera) are both versions of Signal Weave: a longer one for a building, a short 5–8 s one for a camera.

## 7. Characters and set pieces

- **Prisoner escort:** press and hold to take her hand; she follows you. Let go and she stays put and hides. Clear the way, come back for her, reach the dock.
- **Dungeon:** when the operative first sees it, there's a line of reaction (on the phone, as dialogue). The optional objective appears: find C4 and blow it up.
- *(later)* Robots, challenges, ops-team radio story.

## 8. How we build it (technical approach)

- **Floors as stacked grids ("2.5D").** Keep the fast, testable grid sim: one grid per floor, plus links between floors (stairs, ladders, climb spots, drops) and special tiles (crawl shafts: prone only; balcony edges). Guard AI, pathfinding and sight extend to floors. No physics engine. This keeps Codex's guard brain and all the tests.
- **Third-person camera:** a perspective camera with collision (pulls in instead of clipping through walls) and pointer-lock mouse look. Walls are full height. No more cutaway.
- **Camera feeds on the phone:** the laptop renders the chosen camera's view small and sends it to the phone a few times a second over the existing relay. Same-Wi-Fi speeds handle this easily. The phone doesn't need its own 3D renderer.
- **Look:** still procedural and low-poly, but closer up, so characters and props need more care (better models, more detail where the camera gets close).
- **Greybox first.** Block out the whole estate with simple shapes, walk it, fix the flow, then add detail. That's how levels are normally made.

## 9. Phases

| Phase | Goal | Done when |
|---|---|---|
| **A. Foundations v2** (Codex) | Third-person camera, floors, climb, prone, tagging, new item selector, camera feeds to the phone, building breach without terminals. Tested in a **small test map** (one 2-floor building with a balcony, a crawl shaft, a few cameras and guards). | It feels good to move, climb, crawl, tag and watch a feed |
| **B. Estate greybox** (Codex) | The whole map blocked out: docks, yard, 3 buildings, all floors, entry routes, guard routes, cameras | You can walk from the dock to the data and back several different ways |
| **C. Mission content** | Data steal + extraction, prisoner escort, C4 + dungeon, full kit, phone remote triggers | The full mission is playable start to finish |
| **D. Polish** | Art pass, lighting, sound, balance from playtests | Owner's playtest says "yes" |

## 10. Who does what (2026-12-20)

- **Codex (GPT-6.3-Astra):** the whole game side. Foundations (third-person camera, floors, climb, prone, tagging, item selector, camera feeds, building breach), the estate map, and guards across floors with the new kit. Cards 007 → 008 → 009, in order.
- **Claude Code:** the phone (Ghostlink v2, both hack minigames), the contract (`src/shared/**`), the relay, reviewing and merging everything, and orchestration (cards, board, decisions). Card 011.
- **Grok (Cursor):** close-up procedural character models (operative, guard, prisoner) and the prop kit, in their own folder. Card 010.
- **Owner:** playtests, sketches the estate with GPT if wanted, decides the open questions.

## 11. Assumptions (change any of these)

1. Over-the-shoulder camera with mouse look (pointer lock), like modern third-person stealth games.
2. Killing is allowed (pistol, knife, C4). The brief's no-kill rule becomes a later challenge instead.
3. Tags stay on until the guard is knocked out or killed.
4. Climbing and crawling happen only at authored spots.
5. Camera feeds are low-frame-rate images streamed from the laptop.
6. Terminals are removed. A building's breach can be done anywhere inside it.
