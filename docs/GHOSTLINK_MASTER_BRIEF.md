# GHOSTLINK

## Master Game, Product, Visual, and Technical Brief

**Document purpose:** This is the primary context document for the Ghostlink project. Claude Code, Codex, and any other development agent should read this file before proposing architecture, creating tasks, changing gameplay systems, or writing implementation code.

**Project status:** Concept and pre-production

**Initial product:** A lightweight, browser-based, single-player 3D stealth game with a real phone companion interface

**Working title:** Ghostlink

**Core promise:** The computer shows the physical infiltration. The phone exposes and manipulates the digital battlefield.

---

## 1. Instructions for Development Agents

Treat this document as the current source of truth for the project's intended experience. When implementation details conflict with the experience described here, preserve the experience and propose the smallest practical technical solution.

Development agents should follow these rules:

1. Build the smallest playable version of the intended experience before expanding content.
2. Prefer simple, readable, modular systems over abstract engine architecture.
3. Do not introduce Blender or require a conventional 3D-art pipeline for the initial game.
4. Do not turn the project into an open-world game, a shooter-first game, or a multiplayer-first game.
5. Do not replace the real companion-phone concept with an ordinary second-screen HUD.
6. Do not place conventional permanent HUD elements on the desktop game unless they are required for basic accessibility or testing.
7. Preserve systemic choice. Avoid scripts that support only one intended solution.
8. Keep the game deployable as a normal website.
9. Use placeholder and procedural assets freely while the game loop is being proven.
10. Add dependencies only when they materially reduce implementation work.
11. Keep simulation authority on the desktop game. The phone should issue commands and display synchronized information, not run the world simulation.
12. Document assumptions and unresolved decisions instead of silently inventing major features.
13. Keep systems data-driven where practical so rooms, guards, devices, objectives, and patrols can be adjusted without rewriting core logic.
14. Optimize for a polished vertical slice consisting of one excellent mission.

When asked to begin implementation, first inspect the repository, summarize the current state, identify the smallest end-to-end milestone, and then work toward a playable result.

---

## 2. Game Summary

Ghostlink is a dark, gritty, isometric 3D stealth game played primarily on a desktop or laptop browser. The player controls an infiltration specialist carrying an illegal network-exploitation system called Ghostlink.

The desktop game represents the physical world:

- Movement
- Cover and concealment
- Guards
- Cameras
- Drones
- Doors
- Lighting
- Sound
- Physical objectives
- Takedowns and escape

The player's real phone represents the digital world:

- Tactical map
- Known and last-known enemy positions
- Mission objectives
- Player status
- Ammunition and equipment
- Camera network
- Door controls
- Drone controls
- Power systems
- Intercepted communications
- Network access
- Hacking minigames
- Trace and electronic-detection status

The player should feel physically capable but informationally incomplete without Ghostlink. The phone is not a novelty controller. It is the player's intelligence, reconnaissance, and electronic-warfare system.

Ghostlink takes inspiration from the tension, readability, infiltration freedom, and low-polygon visual character of early tactical stealth games, particularly the original Metal Gear Solid era. It also takes inspiration from the fantasy of manipulating connected infrastructure found in modern hacking games. These influences should guide the feeling, not be directly copied in characters, story, interface, maps, sounds, or branded visual elements.

---

## 3. Product Vision

The first release should feel like a compact stealth game rather than a technology demonstration.

The experience should be:

- Immediately understandable
- Visually distinctive
- Mechanically replayable
- Lightweight enough for the web
- Playable without installing a native application
- Deep enough that one mission supports many approaches
- Tense without requiring highly complex combat
- Modern in responsiveness but deliberately retro in geometry

The ideal first version contains one dense facility that can support approximately 20 to 40 minutes per successful run. A first-time player may take longer. Experienced players should be able to discover faster, cleaner, or stranger solutions.

Replayability should come from:

- Multiple entrances
- Multiple routes
- Multiple ways to satisfy objectives
- Optional objectives
- Interacting physical and digital systems
- Different equipment selections
- Dynamic alarm consequences
- Player-created mistakes and recoveries
- Performance grading

---

## 4. Core Design Pillars

### 4.1 One dense systemic mission

The first map should be designed as a stealth sandbox. It should not be a linear corridor with occasional branches. Rooms, security systems, patrol routes, access points, light sources, vents, locked doors, and objectives should form an interconnected problem.

### 4.2 The phone is Ghostlink

Precise tactical information lives on the player's phone. The desktop remains visually clean. The phone must enable decisions that cannot be made from the desktop view alone.

### 4.3 Information must be earned

The phone should not provide permanent omniscience. Enemy locations appear when the player compromises cameras, tracks radios, tags enemies, hacks sensors, or temporarily scans a network zone. When tracking is lost, markers become last-known positions.

### 4.4 Every strong action creates a consequence

Powerful hacks and aggressive physical actions should solve one problem while creating another. A blackout removes lights but activates emergency patrols. A camera loop creates a safe route but raises network trace. A fire alarm moves civilians but seals sensitive rooms.

### 4.5 Failure changes the situation

Detection should not automatically end the mission. Alarms, lockdowns, reinforcements, changed patrols, sealed routes, and damaged infrastructure should transform the level. The player should be able to improvise and escape from a bad situation.

### 4.6 Stealth comes before combat

Combat may exist, but it should be dangerous, noisy, resource-intensive, and strategically inferior to controlled infiltration. Ghostlink is not intended to be a browser-based action shooter.

### 4.7 Stylization over detail

Strong silhouettes, camera composition, darkness, fog, material contrast, sound, and animation should carry the presentation. The game does not need detailed faces, realistic skin, complex clothing simulation, or high-resolution environments.

---

## 5. Visual Direction

### 5.1 High-level target

The visual target is the atmosphere and geometric simplicity of an original PlayStation-era tactical stealth game, modernized carefully.

The game should retain:

- Low-polygon architecture
- Angular character silhouettes
- Simplified faces or obscured facial features
- Deliberately limited environmental detail
- Strong light and shadow separation
- Fixed or controlled tactical camera composition
- Slightly compressed, game-like proportions
- Industrial interiors
- Muted surfaces
- High-contrast electronic lights

The game should modernize:

- Resolution
- Frame rate
- Input response
- Camera movement
- Lighting transitions
- Shadow softness
- Animation blending
- Post-processing restraint
- Interface responsiveness
- Audio positioning

The intention is not to create an aggressively pixelated PS1 imitation. The intention is to build a clean low-poly game that carries the visual personality of that era.

### 5.2 Mood

Ghostlink should look and sound like a paranoid spy thriller.

Key mood words:

- Covert
- Cold
- Oppressive
- Industrial
- Nocturnal
- Surveillance-heavy
- Tactical
- Secretive
- Damp
- Electrified
- Institutional

The facility should feel functional rather than decorative. Exposed pipes, concrete walls, loading bays, server racks, fluorescent corridors, steel doors, security glass, rooftop equipment, ventilation ducts, and maintenance tunnels are more appropriate than elaborate futuristic architecture.

### 5.3 Color palette

Base environment:

- Charcoal
- Concrete gray
- Desaturated blue
- Dirty green
- Near-black
- Cold white fluorescent light

Functional accent colors:

- Red for alarms, hostile network activity, and lockdown states
- Cyan or blue for Ghostlink-controlled systems
- Amber for suspicious or unstable systems
- Green used sparingly for confirmed access or safe states

Avoid filling the entire game with neon. Electronic accents should stand out because the world around them is subdued.

### 5.4 Materials and geometry

Initial models should be created using simple procedural or code-defined geometry:

- Boxes for walls, desks, crates, cabinets, and server racks
- Planes for floors, glass, markings, and simple effects
- Cylinders for pipes, cameras, lights, and machinery
- Capsules and grouped primitives for characters
- Cones or transparent volumes for debug vision and scanning
- Modular segments for vents, fences, stairs, railings, and ducts

Small bevels, carefully chosen roughness, ambient occlusion, fog, shadows, and lighting can make primitive geometry feel intentional and modern.

Wall openings should be assembled from modular wall segments instead of relying on complex destructive geometry.

### 5.5 Characters

Initial characters may be stylized low-poly figures assembled from primitive body parts. Faces do not need animation or realistic features. Guards should be readable through silhouette, posture, color accents, equipment, and movement.

Suggested visual distinctions:

- Standard guards: slim silhouette, rifle or sidearm, gray uniform
- Security specialists: equipment pack, visor, blue electronic accents
- Heavy guards: broader silhouette, armor plates, slower movement
- Commander: long coat or distinct shoulder silhouette, red authorization accent
- Player: darker silhouette, compact equipment, subtle cyan Ghostlink light

Procedural walk cycles are acceptable for the earliest prototype. Premade web-ready GLTF character assets and animations may be introduced later without requiring the project owner to use Blender.

### 5.6 Camera

Use a 3D isometric or high tactical camera. Begin with an orthographic camera unless a perspective camera clearly produces a better result.

Desired camera behavior:

- Follows the player smoothly
- Rotates only at defined increments or controlled locations in the initial version
- Keeps the player readable in dark spaces
- Fades roofs and foreground walls that obstruct important action
- Supports limited zoom if it does not reveal unintended areas
- Does not behave like a free third-person camera

Camera limitations are part of the tension. The phone provides information beyond what the camera shows.

### 5.7 Optional retro presentation controls

These may be added after the core game works:

- Slight vertex snapping or geometry instability at a very restrained level
- Low-resolution render mode
- Dithered shadows
- Film grain
- Reduced color mode
- CRT-inspired loading or briefing screens

These should be optional or subtle. Readability and comfort take priority over historical graphical accuracy.

---

## 6. Player Experience and Controls

The player controls one operative from an isometric perspective.

Initial physical actions:

- Walk
- Crouch
- Sprint
- Interact
- Open or close doors
- Pick locks
- Use contextual cover or concealment
- Throw a distraction
- Perform a rear takedown
- Drag or hide an incapacitated person
- Use one currently equipped gadget
- Aim and fire a limited weapon if weapons are included in the current milestone

Avoid adding advanced traversal, free climbing, jumping puzzles, melee combo systems, or complex inventory management during the vertical slice.

The control scheme should work with keyboard and mouse first. Controller support is desirable but not required for the first technical prototype.

---

## 7. Desktop Presentation and Minimal HUD

The desktop game should remain nearly HUD-free.

Do not permanently display:

- Minimap
- Enemy markers
- Health bar
- Detection meter
- Ammunition counter
- Objective list
- Gadget wheel
- Network trace meter

The desktop may display:

- A very small contextual interaction indicator
- A temporary item-selection indicator
- A pause menu
- Accessibility prompts
- Connection status when the phone is disconnected
- Temporary tutorial instructions during onboarding
- Debug overlays in development builds

Physical and audio feedback should communicate general state:

- Breathing indicates exertion or injury
- Character animation indicates serious injury
- Weapon handling suggests low ammunition
- Guard voices communicate suspicion and alarm
- Lighting and music communicate facility alert state
- The Ghostlink device emits subtle audio when receiving information
- A restrained vignette may indicate critical health

An optional desktop fallback version of the phone interface should exist for accessibility, development, and players without a second device. It should not be the default presentation.

---

## 8. Companion Phone Experience

### 8.1 Pairing flow

1. The desktop starts a mission session.
2. The desktop displays a QR code and short pairing code.
3. The player scans the QR code using their phone.
4. The phone opens the Ghostlink web companion as a PWA-compatible page.
5. The phone joins the desktop session through a real-time channel.
6. Both devices show a clear connection confirmation.
7. The mission can begin after pairing, or continue with the desktop fallback if pairing fails.

No native mobile application should be required.

### 8.2 Phone navigation

The initial companion interface should contain five primary sections.

#### Map

- Discovered facility layout
- Player position
- Known cameras and devices
- Known and last-known enemy positions
- Network access points
- Objective areas
- Discovered vents and alternate routes
- Current extraction options

#### GhostNet

- Local network topology
- Connected electronic devices
- Available device actions
- Network-zone ownership
- Trace state
- Hacking access

#### Intelligence

- Intercepted guard communications
- Personnel profiles
- Password fragments
- Schedules
- Discovered codes
- Mission evidence
- Contextual hints presented as intelligence rather than tutorials

#### Status

- Health
- Injury state
- Ammunition
- Gadgets
- Electronic signature
- Current disguise if disguises are implemented
- Optional objectives
- Current mission conditions

#### Comms

- Handler messages
- System warnings
- Prisoner or ally communication
- Mission developments

### 8.3 Phone engagement behavior

Glancing at a static map should not pause the game.

Starting a hack or issuing a major device command should place the desktop character into an uplink stance:

- Weapon lowered
- Character unable to attack
- Movement stopped or heavily limited
- World time reduced to approximately 25 percent
- Guards and devices continue operating
- Player remains vulnerable

The phone should send an engagement event when an active operation begins and a release event when it ends.

### 8.4 Information rules

The phone does not automatically know everything.

Enemy positions become visible when:

- A compromised camera sees the enemy
- A hacked motion sensor detects movement
- A guard's radio or phone is being tracked
- The player manually tags the enemy
- A temporary zone scan is active

When tracking is lost:

- The marker freezes at its final known position
- The marker changes visual style
- Confidence fades over time
- The phone should clearly distinguish confirmed, inferred, and stale information

---

## 9. First Mission: The Obsidian Annex

### 9.1 Premise

The player must infiltrate a private intelligence facility known as the Obsidian Annex and steal the Obsidian Key, a physical security module connected to a large surveillance program.

The Key is stored in a secure underground vault. The player initially knows the approximate location but does not possess the access credentials or complete facility layout.

### 9.2 Map structure

The first complete version should contain three primary playable levels, with rooftop and exterior spaces added as the build matures.

#### Exterior and loading yard

- Delivery entrance
- Guard booth
- Fence line
- Parked vehicles
- Loading doors
- External power equipment
- Maintenance access

#### Ground floor

- Lobby
- Security checkpoint
- Loading area
- Storage
- Break room
- Administrative offices
- Surveillance room
- Stairwell and elevator access

#### Basement

- Detention area
- Generator room
- Maintenance corridors
- Ventilation control
- Backup security room
- Storm-drain access
- Restricted elevator to the vault

#### Underground vault

- Authentication checkpoint
- Sensor corridor
- Server chamber
- Obsidian Key storage
- Emergency tunnel or service exit

#### Rooftop, later milestone

- Communications antenna
- Drone docking area
- Maintenance lift
- Spotlights
- Rooftop patrol

### 9.3 Entry routes

The finished mission should support at least five entry approaches.

#### Front lobby

Use a stolen or cloned identity. Low immediate physical danger, but heavy surveillance and escalating credential checks.

#### Loading yard

Use vehicles, crates, schedules, and maintenance access. This is the most balanced route.

#### Storm drain

Enter near detention and utilities. The route is dark, noisy, partially flooded, and physically constrained.

#### Rooftop

Reach the communications system early but face drones, spotlights, and exposed traversal.

#### Power station

Compromise electricity before entering. This creates darkness while activating backup systems and emergency patrols.

The first playable prototype only needs one functioning entrance. Additional entrances should be added after the core loop works.

---

## 10. Objectives

### 10.1 Primary objective

Steal the Obsidian Key and reach a valid extraction point.

### 10.2 Vault-access solutions

The final mission should allow several ways to gain access:

1. Clone the security commander's credential.
2. Steal a code from the director's office.
3. Rescue the prisoner, who knows a maintenance bypass.
4. Compromise two separate network relays.
5. Trigger an emergency state that exposes a temporary route.
6. Force the commander to open the vault.
7. Disable the magnetic lock by destroying or cutting backup power.

These options should emerge from systems and discovered information. The interface should not simply list all solutions at mission start.

### 10.3 Optional objectives

Potential optional objectives include:

- Rescue the imprisoned whistleblower
- Delete records identifying Ghostlink's creator
- Sabotage drone prototypes
- Photograph evidence of illegal surveillance
- Recover a missing operative's remains or equipment
- Plant false evidence against a rival organization
- Complete the mission without killing anyone
- Complete the mission without a full alarm
- Leave no discovered bodies
- Leave no destroyed security devices

The first vertical slice should implement one optional objective: rescue the prisoner.

---

## 11. Core Gameplay Loop

The intended loop is:

1. Observe the environment.
2. Find physical concealment.
3. Reach or discover a digital access point.
4. Use the phone to gather intelligence or alter a system.
5. Exploit the temporary opening.
6. Move deeper into the facility.
7. Adapt when guards or security systems respond.
8. Complete primary or optional objectives.
9. Choose an extraction route.
10. Review the operational report on the phone.

The player should repeatedly alternate between physical infiltration and digital manipulation.

---

## 12. Stealth Systems

### 12.1 Visibility

Enemy detection should consider:

- Distance
- Direct line of sight
- Player lighting level
- Player movement speed
- Standing or crouching
- Partial cover
- Guard alertness
- Player disguise, if implemented
- Whether the guard is using a flashlight or enhanced sensor

Use authored light zones for gameplay logic rather than sampling rendered pixels. Visual lighting and stealth calculations should agree closely enough to feel fair, but they do not need to be the same technical system.

Conceptual detection rate:

```text
detectionRate = baseVision
  * distanceFactor
  * lightFactor
  * movementFactor
  * stanceFactor
  * alertnessFactor
```

### 12.2 Sound

Player actions generate sound events containing:

- Position
- Radius
- Intensity
- Category
- Duration

Sound-generating actions include:

- Walking on loud surfaces
- Sprinting
- Opening a door quickly
- Dropping or throwing an object
- Gunfire
- Breaking equipment
- Moving through water
- Carrying or dropping a body
- Activating machinery

Guards within range should investigate according to alertness, obstruction, and sound category.

### 12.3 Bodies and evidence

Incapacitated or dead characters may be discovered. The player should eventually be able to drag bodies into dark rooms, storage containers, or other concealment areas.

Evidence may include:

- Bodies
- Destroyed cameras
- Forced doors
- Dropped weapons
- Blood if lethal combat is included
- Suspicious network logs
- Missing personnel

The first prototype only needs incapacitated bodies and discovery reactions.

---

## 13. Enemy AI

Use a finite-state model with understandable transitions.

Initial states:

- Patrol
- Suspicious
- Investigate
- Search
- Alert
- Lockdown response
- Return to patrol

### Patrol

The guard follows authored waypoints and may pause, look around, use a terminal, speak to another guard, or check a door.

### Suspicious

The guard noticed incomplete information such as brief movement, an unusual sound, an open door, or a missing system response.

### Investigate

The guard moves toward a point of interest and examines the surrounding area.

### Search

The guard has meaningful evidence and searches nearby hiding locations, routes, or rooms. Other guards may be notified.

### Alert

The player has been identified. Guards coordinate, pursue, protect objectives, and call reinforcements.

### Lockdown

The facility changes state. Doors, patrol assignments, drones, lights, and extraction routes may change.

Guards should react to changed environmental state, not only to the player's body. Examples include an unexpectedly open door, disabled camera, missing coworker, activated alarm, or broken light.

---

## 14. Enemy and Device Types

### Standard guard

- Basic patrol and investigation behavior
- Radio communication
- Vulnerable to distractions and rear takedowns

### Security specialist

- Repairs or reboots compromised devices
- Investigates network anomalies
- Can partially restore a disabled subnet

### Heavy guard

- Strong frontal resistance
- Slow movement
- Assigned to high-security areas

### Commander

- Carries high-level authorization
- Changes patrol behavior
- May initiate lockdown
- Functions as a moving opportunity rather than a conventional boss

### Camera

- Authored rotation arc
- Detection cone
- Local network membership
- Loop, disable, redirect, or destroy states

### Recon drone

- Authored flight route
- Scan cone
- Network connection
- Can be jammed, hijacked, avoided, or disabled with EMP

The first prototype requires standard guards and cameras. Drones should follow after phone-controlled devices and guard AI are stable.

---

## 15. Facility Alert Model

Suggested global alert levels:

### Level 0: Normal

- Standard patrols
- Normal lighting
- Doors follow routine access rules

### Level 1: Suspicious

- Nearby guards investigate
- Selected doors are checked
- Security staff review local systems

### Level 2: Search

- Patrol routes expand
- Guards communicate more frequently
- Important doors may lock
- Drones may deploy

### Level 3: Full lockdown

- Critical areas seal
- Emergency lighting activates
- Reinforcements respond
- Extraction options change
- Vault protection increases

The global alert level and individual guard states should be separate. One guard may be suspicious without the entire facility entering lockdown.

---

## 16. Network Zones and Electronic Systems

The facility should be divided into local digital zones:

1. Administration
2. Security
3. Utilities
4. Vault

Each device belongs to one zone. The player must physically approach a valid access point or compromise a connected device before controlling that zone.

Possible devices:

- Cameras
- Doors
- Lights
- Alarms
- Motion sensors
- Drone docks
- Elevators
- Ventilation
- Fire controls
- Radios
- Terminals
- Backup generators

Possible phone actions:

- Loop camera
- Rotate camera
- Disable camera temporarily
- Unlock or lock door
- Hold a door open
- Trigger false motion alert
- Jam radio traffic
- Track a guard radio
- Disable lights
- Trigger emergency lighting
- Deploy or recall drone
- Hijack drone feed
- Create false alarm
- Delay lockdown command

Actions should have cooldowns, resource costs, trace consequences, or physical consequences.

---

## 17. Hacking Minigame: Signal Weave

Signal Weave is the initial phone hacking system.

The phone displays a network graph containing:

- Entry node
- Target node
- Relay nodes
- Security nodes
- Optional intelligence nodes
- Device-control nodes
- Moving or timed trace threat

The player connects compatible nodes to create a route from the entry point to the desired target. Each connection consumes bandwidth or increases trace.

The player can:

- Complete a direct route quickly
- Take a longer route to gain optional intelligence
- Disable a security node
- Accept higher trace for stronger control
- Abort before detection

Possible outcomes:

- Clean breach
- Noisy breach
- Partial breach
- Failed breach
- Temporary overclocked access

The first version should be touch-friendly, visually readable, and completable in approximately 10 to 25 seconds. Avoid turning it into a complicated programming simulation.

A successful tracking-node breach may reveal confirmed enemy positions within that network zone for a limited period. Markers become last-known positions when the scan ends.

---

## 18. Interacting Systems

The following relationships define the intended systemic depth.

| Player action | Immediate benefit | Possible consequence |
| --- | --- | --- |
| Lock a door | Delays a patrol | A specialist is called to inspect it |
| Loop a camera | Creates a crossing window | Network trace increases |
| Destroy a camera | Permanently removes its view | Destruction is quickly detected |
| Jam guard radios | Prevents coordination | Security knows interference is present |
| Disable lights | Creates concealment | Flashlight patrols deploy |
| Hijack a drone | Provides reconnaissance | Drone control begins tracing the player |
| Trigger a fire alarm | Moves personnel | Sensitive areas seal automatically |
| Release the prisoner | Gains intelligence | Escorting the prisoner complicates stealth |
| Disable the generator | Weakens security | Phone network coverage degrades |
| Incapacitate a guard | Removes an immediate threat | A missing check-in creates suspicion |

New systems should connect to existing systems rather than existing as isolated minigames.

---

## 19. Equipment and Player Capabilities

Suggested initial loadout:

- Suppressed tranquilizer pistol with limited ammunition
- Throwable noise-maker
- Two EMP charges
- Lockpick
- Fiber-optic door camera or equivalent scouting tool
- Ghostlink phone

Potential alternative equipment:

- Smoke grenade
- Temporary identity credential
- Camera spider
- Medical injector
- Signal jammer
- Lethal pistol

The player should not carry every tool. Loadout limitations create different solutions.

The earliest prototype can omit firearms entirely and use movement, distraction, one rear takedown, and phone hacking.

---

## 20. No-Kill and Combat Philosophy

The mission should be completable without killing anyone.

Non-lethal options may include:

- Avoidance
- Distraction
- Rear choke or takedown
- Tranquilizer
- Gas or environmental incapacitation
- Locking guards in a room
- Redirecting patrols
- Disabling communications

Lethal force may be possible, but it should:

- Generate louder or more permanent evidence
- Reduce mission grade
- Change dialogue or story outcomes
- Increase security response
- Consume scarce resources

Do not make lethal combat the easiest universal solution.

---

## 21. Mission Debrief and Replayability

The phone should present an operational report after extraction.

Track:

- Primary objective completion
- Optional objective completion
- Enemies killed
- Enemies incapacitated
- Bodies discovered
- Alarms triggered
- Maximum alert level
- Cameras destroyed
- Doors forced
- Network trace
- Evidence left behind
- Mission time
- Entry and extraction routes
- Unique discoveries

Possible operation titles:

- Ghost
- Phantom
- Operator
- Saboteur
- Predator
- Improviser
- Disaster

The grading system should reward unusual recovery and systemic creativity, not only perfect stealth.

---

## 22. Technical Direction

### 22.1 Proposed stack

- TypeScript
- React 19
- Vite
- Three.js
- React Three Fiber
- React Three Drei where useful
- Rapier through React Three Rapier for collision and character movement
- Recast Navigation or a simpler waypoint/pathfinding solution for enemy movement
- Supabase Realtime for desktop-to-phone events
- A small state store such as Zustand, or a purpose-built store if simpler
- Vercel for web deployment

The stack is provisional. Preserve the architectural separation described below even if individual libraries change.

### 22.2 Main runtime boundaries

#### Desktop game

Responsible for:

- World simulation
- Player movement
- Guard AI
- Detection
- Physics
- Doors and devices
- Objectives
- Alert state
- Validation of phone commands
- Saving mission state

#### Phone companion

Responsible for:

- Rendering synchronized tactical information
- Accepting touch input
- Running hacking interface logic where appropriate
- Sending requested actions to the desktop
- Showing acknowledged results

#### Realtime service

Responsible for:

- Pairing sessions
- Relaying discrete events
- Connection presence
- Reconnection support
- Expiring session credentials

The phone must not directly decide whether a hack succeeds in the world. It sends a request or minigame result. The desktop validates the command against authoritative mission state.

### 22.3 Event examples

```ts
type CompanionToGameEvent =
  | { type: 'PHONE_ENGAGED'; mode: 'map' | 'hack' | 'device' }
  | { type: 'PHONE_RELEASED' }
  | { type: 'REQUEST_DEVICE_ACTION'; deviceId: string; action: string }
  | { type: 'HACK_COMPLETED'; hackId: string; result: HackResult }
  | { type: 'SELECT_OBJECTIVE'; objectiveId: string };

type GameToCompanionEvent =
  | { type: 'SESSION_STATE'; state: CompanionSnapshot }
  | { type: 'ENEMY_OBSERVED'; enemy: TrackedEnemy }
  | { type: 'ENEMY_LOST'; enemyId: string; lastKnownPosition: Vector3Data }
  | { type: 'DEVICE_STATE_CHANGED'; device: DeviceSnapshot }
  | { type: 'ALERT_LEVEL_CHANGED'; level: number }
  | { type: 'INTEL_DISCOVERED'; intel: IntelEntry }
  | { type: 'ACTION_RESULT'; requestId: string; accepted: boolean; reason?: string };
```

Do not stream every transform at the rendering frame rate. Send compact snapshots at controlled intervals and discrete events when meaningful state changes.

### 22.4 Session security

- Use short-lived session tokens
- Do not expose privileged backend keys to either client
- Expire inactive mission sessions
- Validate all phone commands on the desktop or trusted session layer
- Restrict a session to its paired devices
- Allow reconnection without leaving an indefinitely active room

---

## 23. Data-Driven Level Structure

Represent the level using readable data where practical.

Example room definition:

```ts
interface RoomDefinition {
  id: string;
  name: string;
  position: [number, number, number];
  size: [number, number, number];
  floor: number;
  lightLevel: number;
  networkZone: NetworkZoneId;
  tags: string[];
}
```

Example guard definition:

```ts
interface GuardDefinition {
  id: string;
  type: 'standard' | 'specialist' | 'heavy' | 'commander';
  spawn: [number, number, number];
  patrolRouteId: string;
  networkZone: NetworkZoneId;
  equipment: string[];
}
```

Example device definition:

```ts
interface DeviceDefinition {
  id: string;
  type: 'camera' | 'door' | 'light' | 'sensor' | 'terminal' | 'droneDock';
  position: [number, number, number];
  rotation: [number, number, number];
  networkZone: NetworkZoneId;
  initialState: Record<string, unknown>;
  supportedActions: string[];
}
```

The first map may be authored directly through TypeScript or JSON. A visual browser-based level editor is a later convenience, not a prerequisite.

---

## 24. Suggested Repository Structure

```text
ghostlink/
  apps/
    game/
      src/
        game/
        scenes/
        entities/
        systems/
        ai/
        level/
        rendering/
        audio/
        ui/
    companion/
      src/
        screens/
        hacking/
        map/
        realtime/
        ui/
  packages/
    shared/
      src/
        events/
        schemas/
        constants/
        types/
    mission-data/
      src/
        rooms/
        devices/
        guards/
        objectives/
  docs/
    GHOSTLINK_MASTER_BRIEF.md
    architecture.md
    mission-design.md
    decisions.md
```

A monorepo is useful because the game and phone companion share event types and mission schemas. If monorepo setup slows the first prototype, begin as one Vite application with separate routes and extract packages later.

---

## 25. Performance and Web Constraints

The game should prioritize broad desktop-browser performance.

Guidelines:

- Keep geometry low-poly
- Reuse materials
- Instance repeated props where practical
- Limit shadow-casting lights
- Use simple collision shapes
- Avoid excessive transparent surfaces
- Use level-based or room-based visibility culling where useful
- Keep textures small and limited
- Avoid large uncompressed audio or model files
- Profile before introducing elaborate post-processing
- Treat mobile companion performance separately from desktop rendering

The initial target is a smooth experience on a modern midrange laptop browser. Exact frame-rate and download-size budgets should be established after the first complete room prototype.

---

## 26. Accessibility and Fallbacks

Plan for:

- Desktop fallback for the phone interface
- Remappable keyboard controls later
- Adjustable text size on the phone
- High-contrast network-state indicators
- Patterns or icons in addition to color
- Reduced screen shake
- Optional retro visual effects
- Adjustable time slowdown while hacking
- Subtitles for guard dialogue and radio messages
- A pause option for players unable to manage two live screens

Accessibility features should preserve the fantasy while making the core experience usable.

---

## 27. Audio Direction

Audio is essential to the spy-thriller mood and should compensate for simple visuals.

Desired sound categories:

- Low industrial ambience
- Distant ventilation and machinery
- Fluorescent hum
- Radio chatter
- Footsteps differentiated by surface
- Door motors and magnetic locks
- Camera movement
- Drone rotors
- Electronic pulses from Ghostlink
- Alert-state music layers
- Minimal, tense infiltration score

Music should escalate in layers rather than switching instantly from silence to action music.

Guard voice lines should clearly communicate AI state without needing a desktop detection meter.

---

## 28. Narrative Tone

The story should be restrained, conspiratorial, and grounded enough to feel plausible.

Avoid:

- Excessive exposition
- Constant comedy
- Superhero abilities
- Bright cyberpunk spectacle
- Long opening cutscenes
- A world-ending plot in the first mission

Prefer:

- Intercepted communications
- Environmental storytelling
- Contradictory intelligence
- Uncertain allegiances
- Corporate or state surveillance
- Moral ambiguity
- Small human consequences inside a larger conspiracy

The first mission should reveal a wider story without requiring that wider story to be built immediately.

---

## 29. Explicit Non-Goals for the Vertical Slice

Do not build the following during the initial vertical slice:

- Open world
- Driving
- Large outdoor city
- Online competitive multiplayer
- Mandatory cooperative play
- Native iOS or Android applications
- Photorealistic rendering
- Full facial animation
- Complex dialogue trees
- Character customization
- Crafting
- Large weapon inventory
- Advanced ballistics
- Destructible environment simulation
- Procedural mission generation
- User-generated levels
- Persistent economy
- Live-service systems
- Account system unless required for technical deployment
- More than one complete mission

---

## 30. Development Roadmap

### Phase 0: Technical spike

Goal: Prove that the visual direction, movement, and phone connection work.

Deliverables:

- One dark 3D room made from primitives
- Isometric camera
- Capsule player movement and collision
- One light zone
- One desktop session code
- Phone page connects to the desktop
- Phone button changes a light in the room

Exit condition: The project demonstrates the physical-digital relationship end to end.

### Phase 1: Stealth room

Goal: Prove basic stealth.

Deliverables:

- Three connected rooms
- One patrolling guard
- Vision and hearing
- Crouch and sprint
- Suspicious, investigate, search, and alert states
- One door
- One camera
- Phone displays map and tracked guard position
- Phone can temporarily disable the camera

Exit condition: A player can cross the space through observation, timing, distraction, or hacking.

### Phase 2: Companion gameplay

Goal: Make the phone necessary and interesting.

Deliverables:

- GhostNet screen
- Signal Weave minigame
- Local network zone
- Last-known enemy positions
- Phone engagement and time slowdown
- Trace consequences
- Reconnection handling

Exit condition: Using the phone creates meaningful tactical choices and vulnerability.

### Phase 3: Mission skeleton

Goal: Build a complete beginning-to-end run.

Deliverables:

- One entry route
- Ground floor and basement graybox
- Primary objective
- Prisoner optional objective
- One vault-access solution
- Extraction
- Mission debrief

Exit condition: The mission can be started, completed, failed, and replayed.

### Phase 4: Systemic expansion

Goal: Add replayability.

Deliverables:

- Additional entrances
- Additional vault solutions
- Power system
- More guard types
- Drones
- Lockdown state
- Alternative extraction routes
- Equipment selection
- No-kill grading

Exit condition: At least three substantially different successful routes are possible.

### Phase 5: Atmosphere and polish

Goal: Turn the graybox into a coherent spy game.

Deliverables:

- Final low-poly materials
- Lighting pass
- Fog and restrained post-processing
- Audio and music layering
- Improved animations
- Onboarding
- Accessibility options
- Performance optimization
- Browser compatibility testing

Exit condition: The vertical slice feels intentionally designed rather than technically assembled.

---

## 31. First Implementation Milestone

The first implementation milestone should be deliberately small:

> A player walks through one dark 3D security room while one guard patrols. A camera blocks the exit. The player scans a QR code, opens Ghostlink on their phone, completes a small hack, temporarily disables the camera, and crosses the room without being detected.

This milestone proves:

- Web-based 3D rendering
- Player movement
- Guard AI
- Camera detection
- Isometric readability
- Dark low-poly art direction
- Phone pairing
- Realtime events
- Active phone hacking
- Physical consequences of digital actions

Do not begin by constructing the full facility. Build this room first.

---

## 32. Definition of a Successful Vertical Slice

The Ghostlink vertical slice is successful when:

- It loads from a normal web URL
- It does not require Blender-created project files
- A phone pairs through a QR code
- The player understands why the phone matters
- The game remains playable with minimal desktop HUD
- The visual presentation feels dark, gritty, low-poly, and deliberate
- Guards respond believably enough to create tension
- Darkness and sound create useful stealth choices
- At least three approaches can complete the mission
- The prisoner optional objective changes the run
- Detection changes the mission without always ending it
- A no-kill completion is possible
- Mission results encourage replay
- Performance is acceptable on the intended desktop browser class

---

## 33. Open Design Decisions

These decisions should be resolved through prototypes rather than long theoretical debate:

1. Orthographic camera or restrained perspective camera?
2. Free camera rotation, 90-degree rotation, or authored fixed angles?
3. Direct WASD movement relative to camera or point-and-click movement?
4. How much does time slow during phone hacking?
5. Can the player move slowly while using the phone?
6. How long should enemy tracking remain current?
7. Does the first slice include firearms or only takedowns and distractions?
8. Does the player have a limited hacking resource, a trace system, cooldowns, or a combination?
9. Are darkness calculations room-based, zone-based, or local-volume based?
10. How much vertical overlap can the isometric camera display clearly?
11. Does the prisoner follow the player, hide on command, or escape independently?
12. What happens if the phone disconnects during an active hack?
13. Should a perfect run be possible on the first attempt, or require intelligence learned across runs?

Record decisions and reasoning in a lightweight decisions document as development progresses.

---

## 34. Potential Future Expansion

These ideas are intentionally deferred until the first mission works:

- Handler co-op, with a second player operating Ghostlink
- Additional facilities and mission locations
- Persistent campaign choices
- Player equipment progression
- User-selected infiltration contracts
- Daily challenge modifiers
- Seeded mission variants
- Optional first-person camera for specific interactions
- Replay ghosts or route visualization
- Mission editor
- Native wrapper for mobile companion
- Shared community challenge scoring

None of these should influence initial architecture enough to delay the vertical slice.

---

## 35. Final Creative North Star

Ghostlink should create moments like this:

The player is crouched in an unlit maintenance room. A guard waits outside while another approaches from the corridor. The desktop shows only the dark room, the character, and moving flashlight spill under the door. The player looks down at their real phone. A compromised motion sensor shows two uncertain enemy positions. The player routes a temporary connection through the security network, locks the corridor door, kills the lights in the neighboring room, and creates a false camera alert on the opposite side of the facility. One guard turns away. The other calls for a technician. The player puts the phone down, quietly opens the maintenance hatch, and moves.

That relationship between incomplete information, physical vulnerability, electronic control, and improvised escape is Ghostlink.

