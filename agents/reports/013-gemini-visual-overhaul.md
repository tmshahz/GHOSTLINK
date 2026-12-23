# 013 · gemini: Make Ghostlink look dark, gritty and expensive — report

**Agent · model:** gemini · Gemini 4 Neon (medium)
**Branch / commits:** `gemini/013-visual-overhaul` · `9341234`, `909e3dc`, `13bb939`, `13e8fed`, `f095520`
**Started / finished:** 2026-12-24 01:09 / 2026-12-24 02:02

## What changed

- `src/game/render/quality.ts` *(new)* — Parses `?quality=low|medium|high` (default `medium`) into a `QualityConfig` governing pixel-ratio caps, shadow-map resolutions, constant SpotLight pool sizes, guard light counts, rain density, bloom, grain, and depth-SSAO.
- `src/game/render/gameView.ts` — Enabled `ACESFilmicToneMapping` + `PCFSoftShadowMap`, replaced flat daytime-like hemisphere fill with dark nocturnal outdoor/indoor ambient + cold moonlight (zero moonlight indoors), added dark `FogExp2`, short-range operative readability rim light, wired `FlashlightsView` and `PostProcess`, and kept `frame()` (320×180 phone camera feed) rendering directly to the default framebuffer before desktop post-processing so it never breaks or flashes.
- `src/game/render/devicesView.ts` — Built a constant-size SpotLight pool (zero mid-game shader recompiles) calibrated to `Simulation.lightAt()` radii with sticky LOS-prioritized slot assignment, smooth fade on spatial reassignment, instant full dark shutoff (light, lens, halo, beam) when `!l.on`, strict same-floor + wall-LOS isolation, upgraded sodium pole and fluorescent ceiling batten fixtures with smooth open-frustum volumetric cones, and shadow-casting locked doors.
- `src/game/render/flashlights.ts` *(new)* — Procedural 256×256 tactical flashlight cookie/gobo (`SpotLight.map`), shadowed player flashlight with wall-raymarched animated dust/rain volumetric frustum + muzzle glare, and guard flashlights whenever `guard.flashlightOn` is true matching `src/game/stealth/config.ts` (`lampRange = 9m`, `lampHalfAngle = 0.42 rad`, along `guard.facing`) using real SpotLights for the nearest guards and wall-clipped beams + ground spill ellipses for distant guards.
- `src/game/render/surfaces.ts` *(new)* — Seeded deterministic 256×256 procedural PBR texture generator (albedo, roughness, Sobel normal maps) for 8 shared material families (`asphalt`, `boardwalk`, `wall`, `indoor`, `wood`, `metal`, `foliage`, `water`, plus `lit`). Injects world-space planar UV projection (zero stretching on scaled instances), macro anti-tiling grime, vertical wall weathering, rain-soaked outdoor puddles with animated raindrop ripples, animated multi-wave reflective dark water, and stretched specular reflections from active outdoor pole lamps.
- `src/game/render/levelMesh.ts` — Routed tile types to the shared PBR surface materials while keeping instancing and spatial chunks intact; restricted shadow casting to `blocksSight` solids, window frames, and upper floors/ceilings so low crates never cast deceptive pitch-black shadows; fixed the pre-existing `y < -0.15` basement bucket cutoff (changed to `y < -0.5`) so dock water at `y = -0.34` is visible again.
- `src/game/render/models/cache.ts` — Added `taperGeo()` helper for sculpted tapered limbs/armour and `rimStd()` grazing-angle Fresnel rim shader injection so characters stay readable in pitch-black rooms.
- `src/game/render/models/character.ts` — Fixed backwards knees (`shinLRZ`/`shinRRZ` are now negative across all 19 poses with grounded boots) and sculpted distinct, silhouette-recognisable rigs under 3,000 triangles per character (`operative`, `guard`, `guard-heavy`, `colonel`, `prisoner`) with zero per-frame allocations in `pose()`.
- `src/game/render/models/models.test.ts` — Added unit test asserting backwards knee bends across all 19 `POSE_NAMES` and grounded foot Y in idle/crouch/hide/place poses.
- `src/game/render/postProcess.ts` *(new)* — Half-float `EffectComposer` with `RenderPass`, thresholded half-res `UnrealBloomPass` (`threshold: 1.08`, `strength: 0.32`, `radius: 0.42`, off on `low`) so only HDR light sources/emissives bloom with zero washout, and custom `CinematicGradeShader` combining ACES tone mapping, cold teal-blue shadow / warm sodium highlight split-toning, subtle luminance-weighted film grain, and single-pass depth-buffer SSAO on `high`.
- `src/game/render/atmosphere.ts` — Rebuilt rain as a player-centered 36×36m slanted streak volume skipping indoor tiles and keeping a 2.1m clearance around the camera, paired with subtle dark outdoor ground mist.
- `src/game/style.css` — Refined `#vignette` radial gradient to frame the dark night viewport subtly without crushing center readability.

## How to try it (60 seconds)

1. From the worktree, run `npm run dev` and open `http://localhost:5173/` (default `medium`, or test `?quality=low` and `?quality=high`).
2. Press **Enter** at the starting dock: notice wet timber boardwalk planks with puddles and sodium lamp reflections, rippling dark water, slanted rain, hooded sodium pole lamps with smooth volumetric haze, and patrolling guards sweeping their flashlights across the dock.
3. Press **C** to crouch and orbit the camera to verify backwards-bending knees with boots planted on the planks; press **F** to toggle the player's tactical flashlight beam.
4. Open DevTools console and teleport to the house room:
   ```js
   Object.assign(window.ghostlink.sim.player.position, { x: 111.5, z: 23.5 });
   window.ghostlink.sim.player.floor = 0;
   ```
   Then turn off the room lamp (`window.ghostlink.sim.devices.lights.find(l => l.def.id === 'lamp-32').on = false`) to see the room drop immediately to pitch black with only the operative's silhouette rim and spine indicator visible, then press **F** to illuminate the desk and tiled floor with the flashlight.
5. Open the phone companion (or press **P** for desktop phone fallback) and inspect a security camera feed to verify the 320×180 live feed stays sharp and readable with zero desktop flash.

## Screenshots (`agents/reports/013-screens/`)

### Starting dock — before vs. after
| Before | After (default) | After (player flashlight ON) |
|---|---|---|
| ![Before dock](013-screens/before-dock.png) | ![After dock](013-screens/after-dock.png) | ![After dock torch](013-screens/after-dock-torch.png) |

### House room (`111.5, 23.5, floor: 0`) — before vs. after, lamp OFF, flashlight ON
| Before | After (lamp ON) | After (lamp-32 OFF) | After (lamp-32 OFF + flashlight) |
|---|---|---|---|
| ![Before house](013-screens/before-house.png) | ![After house](013-screens/after-house.png) | ![After house off](013-screens/after-house-off.png) | ![After house torch](013-screens/after-house-torch.png) |

### Characters — crouching operative (knee fix) & guard close-up / flashlight
| Before crouch | After crouch | Before guard | After guard | Guard flashlight beam |
|---|---|---|---|---|
| ![Before crouch](013-screens/before-crouch.png) | ![After crouch](013-screens/after-crouch.png) | ![Before guard](013-screens/before-guard.png) | ![After guard](013-screens/after-guard.png) | ![After guard torch](013-screens/after-guard-torch.png) |

### Phone camera feed & Estate walkthrough
| Phone camera feed (`view.frame()`, 320×180) | Warehouse yard (`77.5, 107.5, floor: 0`) |
|---|---|
| ![Phone camera feed](013-screens/phone-feed.jpg) | ![Warehouse yard](013-screens/check-warehouse.png) |

*(House upper floor `floor: 1` and basement sump `floor: -1` were also visited in-browser and verified clean with proper indoor tile surfaces, zero indoor rain, and strict floor-to-floor lamp isolation.)*

## Performance (FPS)

Measured in headless-emulated Chromium via `requestAnimationFrame` (75–90 frame windows) on this Mac (display refresh capped at 75 Hz). Both 1280×720 (`1×`) and Retina `2×` (clamped by each tier's `pixelRatioCap`) were measured:

| Quality | Resolution (`1×` / Retina `2×`) | Dock FPS (`1×` / `2×`) | House FPS (`1×` / `2×`) | Key settings |
|---|---|---|---|---|
| `?quality=low` | `1280×720` / `1280×720` (`1.0×` cap) | **75.0** (13.34 ms) / — | **75.0** (13.34 ms) / — | 2 shadowed lamps, 2 unshadowed, 512px shadows, no bloom/post-process |
| `?quality=medium` *(default)* | `1280×720` / `1728×972` (`1.35×` cap) | **75.0** (13.34 ms) / **74.9** (13.35 ms) | **75.0** (13.34 ms) / **75.0** (13.34 ms) | 4 shadowed lamps, 4 unshadowed, 1024px shadows, half-res bloom, grade + grain, 4× MSAA |
| `?quality=high` | `1280×720` / `2048×1152` (`1.6×` cap) | **75.0** (13.34 ms) / **75.0** (13.33 ms) | **75.0** (13.34 ms) / **75.0** (13.34 ms) | 6 shadowed lamps, 4 unshadowed, 1024px shadows, half-res bloom, grade + grain + depth SSAO |

Zero WebGL errors (`gl.getError() === 0`) across all three quality tiers.

## Light & gameplay alignment / known mismatches

- **Matched:** Every lamp SpotLight's cone radius and falloff matches `Simulation.lightAt()` (`radius = 10m` outdoor / `7.5m` indoor), and slot assignment strongly prioritizes lamps that have `hasLineOfSight` to the player and are within `radius`, so a lamp illuminating the player in the sim will never miss the active light pool.
- **Matched:** Low cover (`C`, `k`, `A`, `h`, `J`) does **not** cast shadows, matching `Simulation.lightAt()` so players aren't tricked into thinking crate shadows hide them.
- **Matched:** Guard flashlights read `guard.flashlightOn`, `guard.facing`, `LAMP_RANGE = 9m`, and `LAMP_HALF_ANGLE = 0.42 rad` directly from gameplay constants.
- **Remaining minor mismatches to note:**
  1. **Unshadowed pool slots (`unshadowedLamps`):** The nearest 2–6 lamps cast true shadow maps; further active slots (slots 5–8 on `medium`) are unshadowed SpotLights gated by `hasLineOfSight(focus, lamp)`. If the player stands right next to a thin wall between two rooms where a distant lamp in the pool is *not* shadowed, a faint penumbra can graze the far side of an adjacent doorway unless that lamp gets promoted to a shadowed slot (which happens automatically as soon as the player approaches it).
  2. **Distant guard flashlights (> `guardSpotLights`):** Only the nearest 2–4 guards (`low: 1`, `medium: 2`, `high: 4`) get real SpotLights; further guards with `flashlightOn` show wall-clipped volumetric frustums, muzzle glare, and projected ground spill ellipses. In extreme edge cases where a 5th nearby guard shines their beam onto vertical walls, those walls won't receive a real SpotLight specular hit until the guard enters the top-N nearest set.
  3. **Fixed ambient vs. `Simulation.lightAt()` outdoor baseline:** Unlit outdoor areas are visually very dark by design (cold nocturnal silhouette), while `Simulation.lightAt()` still applies the level's baseline outdoor ambient for guard vision at close range. Moving under lamp pools vs. dark areas produces clear visual and detection contrast.

## Tuning / decisions

- **Open smooth frustums over `ConeGeometry`:** Standard `ConeGeometry` has pinched apex normals that produced longitudinal facet striping when a guard rushed close to the camera in a dark room. Replacing both lamp haze cones and flashlight beams with open `CylinderGeometry(0.05..0.08, 1, 1, 32..36, 4, true)` frustums with Fresnel edge softening and a near-camera distance fade eliminated all banding cleanly.
- **Strict bloom threshold (`1.08`):** Setting `UnrealBloomPass` threshold above 1.0 in a half-float pipeline guarantees wet dock speculars and bright walls never trigger grey haze; only HDR emissive lenses, cyan operative indicators, and muzzle glare bloom softly.
- **Direct framebuffer phone feed:** Rendering `GameView.frame()` directly to `renderTarget = null` with a brief feed-light lift *before* `PostProcess.render()` runs avoids `EffectComposer` viewport/scissor conflicts, keeps guards crisp at 320×180, and guarantees the desktop never flashes the corner capture.
- **Water visibility fix:** `levelMesh.ts` previously bucketed everything with `y < -0.15` into `this.basement`, hiding the dock's `~` water tiles (`y = -0.34`) on ground floor. Moving the basement threshold to `y < -0.5` restored the water around the pier without touching any level data.

## Edits outside my lane

None. All edits are strictly inside `src/game/render/**` (including `models/**`), the `#vignette` rule in `src/game/style.css`, and `agents/`.

## Unsure about / follow-ups

- **Per-room interior roughness/palette variation:** Currently all indoor rooms share the scuffed tile floor and weathered plaster wall materials; adding subtle per-room tint/roughness modulation (e.g., warmer wood parquet in the house study vs. cold concrete in the warehouse/sump) via tile or room metadata would push visual variety even further.
- **Contact shadows / decals:** Subtle puddle splash rings and dark contact-shadow quads under crates and characters would ground objects even on `?quality=low` and `medium` (where depth-SSAO is off).
- **Guard lantern vs. doorway shadow bias:** On very thin 1-tile door frames, slightly tuning SpotLight `shadow.normalBias` per fixture height could tighten shadows around door jambs even more.
