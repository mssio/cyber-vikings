# OMNIMIND Raid: Design

Date: 2026-12-03 · Status: draft for approval
Visual reference: [`docs/mockups/omnimind-raid-mockup.html`](../../mockups/omnimind-raid-mockup.html) (an autoplaying, throwaway mockup the user approved as the target look and feel)

## 1. Intent

A hackathon party game for a live demo in front of judges. The point is the moment when **everyone in the room pulls out their phone, scans a QR code, and seconds later is playing on the projector together**. It has to feel instant, look striking, and be understandable without explanation.

The fiction: a giant AI datacenter, **OMNIMIND-9**, is about to finish its training run. The players are a hacker crew, and every phone is one hacker's terminal. The crew has to take the datacenter down before the TRAINING RUN bar reaches 100%. The tone is satirical: the AI says passive-aggressive lines like "Your request has been rate-limited."

The visual style is **colored ASCII art** on both the big screen and the phones, with animation, screen shake, glitching characters and character particles.

### Success looks like
- A judge scans the QR code and is shooting at the datacenter within about 15 seconds, with no instructions.
- A complete round (lobby → win/lose) fits in **about 3 minutes**, so the judges can play a full game.
- 4–8 people play at once without lag or confusion about which turret is theirs.

### Goals
- QR join from any modern phone browser, no install, no account.
- Co-op boss raid with three phases and a visible countdown (the training bar).
- One `docker compose up` on the dev machine runs everything, including the public tunnel.

### Non-goals
- Accounts, persistent progress, leaderboards across sessions.
- Multiple simultaneous rooms or games. There is one game per running server.
- Native apps, app stores.
- Graphics beyond ASCII on a canvas (no sprites, no WebGL).

### Anti-goals (would count as failure even if it technically works)
- Players can't tell which turret is theirs.
- Joining needs more than scan → type name → play.
- The projector stutters or freezes because of the network.
- A stranger on the internet can take over the big screen or crash the server.

## 2. Constraints

- Built on the existing **Inglorious Engine** starter in this repo (`@inglorious/engine` 24.x, `@inglorious/renderer-2d`, `@inglorious/store`, IngloriousScript `.ijs`). Follow `.agents/skills/engine`, `engine-best-practices` and `store`.
- Node **>= 26** (from `package.json` `engines`), pnpm.
- Everything runs on the **user's dev machine (WSL2 with Docker 29 / Compose v5)**, exposed publicly through **Cloudflare Tunnel** on a subdomain of the user's own domain (e.g. `td.<domain>`). Phones reach it over mobile data or any Wi-Fi.
- Cloudflare closes WebSockets that stay idle for about 100 s, so keepalive is required.
- Public internet: validate every message, rate-limit per connection, cap players.
- Working assumption on team and time: **~24 h, 2–3 coders** (not confirmed by the user). Scope is cut into MVP and stretch goals (section 9) to fit that.

## 3. Approaches considered

| | Approach | Trade-offs |
|---|---|---|
| **A ✅ chosen** | **The big-screen browser tab runs the game.** It runs the engine and is the source of truth. The Node server is a thin WebSocket relay: it validates and rate-limits phone messages, forwards them to the host tab, and forwards the host's per-phone status updates back. | + Smallest server (~200 lines). + All game rules are testable offline with `createGame`. + The projector never waits on the network. + Doesn't depend on `@inglorious/server` compatibility. − If the host tab reloads, the current round is lost (phones keep their identity and rejoin). |
| B | **The server runs the game with `@inglorious/server`**; the big screen and phones only display it. | + Survives a host reload. − Compatibility of server v21 with engine 24 / store 12 is unverified. − The projector renders world state streamed over the network, so hiccups show on screen. |
| C | **A custom Node server runs the engine without a screen.** | + Same as B. − Most work and least proven. Wrong trade for a hackathon. |

The user agreed to A, with all hosting on this machine.

## 4. Architecture

```
                         this machine (Docker Compose)
 ┌──────────────────────────────────────────────────────────────────────┐
 │ service "game" (Node 26)                    port 3000 published        │
 │   ├─ static files: built Vite output (dist/)                          │
 │   │     /            → big screen (host) page                         │
 │   │     /join        → phone controller page                          │
 │   └─ WebSocket relay at /ws                                           │
 │                                                                      │
 │ service "tunnel" (cloudflared)  td.<domain>  →  http://game:3000      │
 └──────────────────────────────────────────────────────────────────────┘
        ▲ http://localhost:3000/?host=<HOST_KEY>          ▲ https/wss://td.<domain>
   big-screen browser tab (projector)                phones (scan the QR)
```

- **Host page (`/`)**: the engine game. On load it opens `ws(s)://<same origin>/ws?role=host&key=<HOST_KEY>` (the key is read from the page's address). Phone input arrives as relay messages and is fed into the game with `engine.notify(...)`. A small **network bridge** module (plain JS, outside the game's types) does the translation in both directions, so the game itself never touches sockets.
- **Controller page (`/join`)**: plain JS and DOM styled as an ASCII terminal. It does **not** run the engine. It sends inputs and draws the latest status it received.
- **Relay server**: Node with the `ws` package. It serves `dist/` and handles `/ws`. It holds no game state beyond who is connected.
- **One origin for everything**, so there is no CORS or `?server=` parameter, and `wss://` follows automatically from the page's protocol.
- **Dev mode**: `pnpm dev` (Vite) proxies `/ws` to the relay at `localhost:3000` (Vite `server.proxy` with `ws: true`). Phones can test on the LAN at `http://<lan-ip>:5173/join`, or through the tunnel against the built version.

### Host authentication
Only a connection with the right `HOST_KEY` (from `.env`) can act as host. With no key, a connection is a phone. A second host connection replaces the first (so the host page can reload). The big screen's address is `http://localhost:3000/?host=<HOST_KEY>`.

## 5. Message protocol (JSON over one WebSocket each)

All messages are `{ "t": "<type>", ...fields }`. The relay rejects anything that doesn't match these shapes: unknown `t`, wrong field types, strings over their limits, or messages over 512 bytes.

**Phone → relay**

| t | fields | notes |
|---|---|---|
| `hello` | `id` (uuid, kept in the phone's localStorage), `name` (1–10 chars, `[A-Za-z0-9 _-]`) | first message; reconnects send the same `id` |
| `aim` | `a` (number, radians) | sent while dragging, throttled to ≤ 20/s on the client |
| `fire` | `on` (bool) | hold-to-fire: true on press, false on release |
| `special` | — | `sudo !!` ability (stretch) |
| `vote` | `option` (string from the current vote) | stretch |
| `ping` | — | every 25 s |

**Relay → host**: `join {id, name}`, `leave {id}`, `input {id, msg}` (the validated phone message, passed through).
**Host → relay**: `status {to: id, data}` (one phone) and `broadcast {data}` (all phones), plus `ping`.
**Relay → phone**: `welcome {id}`, `status {data}`, `full` (lobby full, no slot), `hostMissing` (no host connected), `pong`.

**Relay rules**
- Per-connection rate limit: about 30 messages/s with a burst of 60. Over the limit, drop messages; keep exceeding it for 5 s and the connection is closed.
- Player cap `MAX_PLAYERS` (default 12). Connection 13+ gets `full` (stretch: spectator/support role, section 9).
- A reconnect with a known `id` within 60 s is the same player (the host gets `join` with the same `id` and puts them back on their turret).
- Server-side ping/pong keeps every socket alive under Cloudflare's idle timeout and drops dead sockets.
- When the host disconnects, phones get `hostMissing` and the controller shows "waiting for host…".

**Host → phone status payload** (sent per phone about 10 times a second, kept small):
`{ scene, phase, color, slot, conn, dmg, rank, frozen, fireReady, vote?, feed? }`, where `scene` ∈ `lobby | countdown | battle | win | lose`.

## 6. Game design

### Scenes (on the host's `game` entity: `scenes` + `fsm`)
1. **Lobby**: the datacenter idles, a big QR code for `PUBLIC_URL + "/join"` is shown, and joined names appear with their colors. The host presses **Space/Enter** to start (allowed with 1+ players). Phones show "connected ✓, waiting for host". A short 3-2-1 countdown follows, then "BREACH!".
2. **Battle**: three phases (below).
3. **Win**: the datacenter crumbles, then "THE CREW WINS · training halted at N% · MVP". **Lose**: the training bar reaches 100%, then "OMNIMIND-9 HAS FINISHED TRAINING". Either way, after about 8 s or a host keypress it goes back to the lobby, and players stay connected.

### Layout (big screen, a character grid about 100×42, scaled to fit)
Same as the mockup: header with the boss name, the TRAINING RUN bar, the phase/target health bar and the typed-out AI quote. The datacenter is in the center (racks, the AI core box), with cooling towers left and right, a two-row firewall band below, and the player turrets along the bottom row in fixed slots (see Player identity and slots). Each turret has a `▲` in the player's color, `>_ NAME`, a connection bar and damage. The footer has a **small QR code in the corner** (same join URL, so latecomers can join mid-battle), the join URL as text, the crew count, exploits (score) and a kill feed. *(Builder's call: the mockup only had text here.)*

### Phases
| Phase | Target | Boss behaviour |
|---|---|---|
| 1 Firewall | Firewall band (gaps open as its HP drops) | spawns bots; CAPTCHA wall drifts and blocks shots (stretch) |
| 2 Overheat | Cooling tower #1 and #2 (each has HP; a dead tower shows OFFLINE) | heat shimmer grows, bots spawn faster |
| 3 Core | AI core (shows an HP bar instead of LOCKED) | fastest bot spawns; hallucination decoys absorb shots (stretch) |

### Player actions
- **Aim**: drag on the phone's aim pad. The turret aims at that angle (the upper half circle). The big screen shows 2 aim dots in front of each turret.
- **Fire**: hold the FIRE button. Shots fire at a fixed rate (~3/s) along the aim angle as character projectiles and hit the first thing they cross: a bot, a firewall cell, a tower, the core, or a decoy.
- Shots only damage the **current phase's target**. Hitting armored parts makes a small "ping" particle and does no damage. That teaches players where to aim without words.

### Boss attacks
- **Bots** (`<bot>`) come out of the datacenter's ports and walk toward a random turret. Shooting a bot removes it. A bot that reaches a turret lowers that player's **conn** and has a 50% chance to **rate-limit** them: the turret is frozen for 3 s, and the phone shows a red "HTTP 429, retry in 3.0s" overlay.
- **conn** recovers slowly. At 0 the player is "disconnected" for 5 s (can't fire). Nobody is ever knocked out permanently.

### Lose / win
- The TRAINING RUN bar starts at 10% and fills to 100% in **~3 min** (faster in phase 3). If it reaches 100%, the crew loses.
- Destroying the core wins.

### Scaling
Boss HP (firewall, towers, core) scales with player count: `base × (0.6 + 0.4 × players)`. The bot spawn rate rises gently with player count. The aim is a 2–3 minute win for a crew that plays reasonably, at any size from 1 to 12. These are starting numbers to tune by playtesting.

### Player identity and slots
- There are **12 fixed turret positions** evenly spaced along the bottom row. They're handed out in a spreading order (`0, 11, 5, 6, 2, 9, 3, 8, 1, 10, 4, 7`), so a small crew is still spread across the screen, and turrets **never move** when someone joins or leaves. *(Builder's call: re-spacing turrets mid-battle would confuse players about which one is theirs.)*
- Each slot has a fixed color from a palette of 12 distinct, readable colors. The phone's accent, name and FIRE button use it.
- **Joining mid-battle** is allowed: the player gets the next free slot immediately.
- **Disconnecting** greys the turret out ("offline") and reserves the slot for 60 s. If the same `id` comes back in time, the player gets the same turret. After that, the slot is free again.
- `id` must be a v4 UUID (unguessable). If a second connection claims an `id` that's already connected, the relay keeps the newer one and closes the older one (this covers a phone that switched networks).

## 7. Phone controller (`/join`)

From the mockup: a header (`>_ NAME`, conn %), the current objective (phase target), an aim pad (drag area with a dot showing the aim), a big FIRE button (hold), the `sudo !!` special with a charge bar (stretch), the vote section (stretch), "your dmg / crew rank", and the last kill-feed line. Overlays: RATE LIMITED (red), waiting for host, crew full, round result.

- The first visit shows a name field (pre-filled with a random hacker name, editable) and a **JOIN** button. Name and `id` are kept in localStorage, so returning phones rejoin with one tap.
- Portrait, one-handed, no scrolling. Turn off text selection, the long-press menu and double-tap zoom on controls.
- Fire on `pointerdown`/`pointerup`; aim with `pointermove` over the pad.
- Reconnect automatically after a dropped connection (backoff 0.5 s → 5 s), shown as "reconnecting…".
- Vibrate on a hit and on rate-limit where supported (stretch).

## 8. Docker Compose (runs everything)

Files at the repo root: `Dockerfile`, `compose.yaml`, `.env.example`, `.dockerignore`.

- **`game` service**: multi-stage build. Stage 1 runs `pnpm install` + `pnpm build` (Vite builds both `index.html` and `join.html`). Stage 2 runs `node server/index.js` with production dependencies only, as a non-root user. It publishes `3000:3000` (so the projector can use `localhost:3000`), has `restart: unless-stopped` and a healthcheck on `/healthz`.
- **`tunnel` service**: the `cloudflare/cloudflared` image (pinned version) running `tunnel --no-autoupdate run` with `TUNNEL_TOKEN` from `.env`. It's a named tunnel created once in the Cloudflare dashboard, with the public hostname `td.<domain>` → `http://game:3000`. `depends_on: game`.
- **`tunnel-quick` service** under a `quick` profile: the fallback when no account or token is available. It runs `cloudflared tunnel --url http://game:3000`, which gives a random `*.trycloudflare.com` address. The host page must show the right QR code in that case: `PUBLIC_URL` is unset, so the server gets the quick-tunnel hostname from cloudflared's metrics endpoint (`/quicktunnel`; *verify this exists in the pinned version*) and passes it to the host page through `/config.json`.
- **`.env`**: `HOST_KEY`, `PUBLIC_URL` (e.g. `https://td.<domain>`), `TUNNEL_TOKEN`, `MAX_PLAYERS=12`.
- **Run**: `cp .env.example .env`, fill it in, then `docker compose up -d --build`, then open `http://localhost:3000/?host=<HOST_KEY>` on the projector machine. Fallback: `docker compose --profile quick up -d --build`.
- **Offline / bad venue Wi-Fi fallback**: connect this machine and the phones to a phone hotspot. The tunnel keeps working over it.

Assumption (unconfirmed): the projector is driven by this same machine. If another laptop drives it, it opens `https://td.<domain>/?host=<HOST_KEY>` instead, which works but adds network dependency to the big screen.

## 9. Scope

### MVP (must work for the demo)
1. Compose stack + tunnel; the host page shows the QR code.
2. Relay with validation, rate limit, cap, keepalive, reconnect-same-id.
3. Lobby → countdown → battle → win/lose → lobby loop.
4. Phone join, aim, hold-to-fire, status display, rate-limited overlay.
5. Three phases, bots, conn and rate-limit, training-bar lose condition, scaling.
6. The ASCII renderer for the big screen at the mockup's quality bar: colors, header bars, phase banner, screen shake, hit flicker, character particles.

### Stretch (in rough priority order)
1. Upgrade vote between phases (e.g. OVERHEAT: +50% vs towers, DDOS: faster fire).
2. `sudo !!` special (charged burst shot or area attack).
3. Hallucination decoys (phase 3), CAPTCHA wall (phase 1).
4. Sound effects + music through the engine's `Audio` entity (on the host only).
5. Overflow players (13+) as support: tap to repair a turret's conn, or spot (mark) a bot.
6. Phone vibration; end-of-round stats per player on the phone.

## 10. Testing

- **Game rules**: Vitest + `createGame` from `@inglorious/engine/test`, driving phone input with `game.notify("playerJoin" | "turretAim" | "turretFire", ...)` and `game.advance(seconds)`. Cover joining and slot assignment, reconnecting to the same slot, the damage gate per phase, phase transitions, rate-limit freeze timing, training-bar lose, core-destroyed win, HP scaling. Given/when/then, one game per test (`engine-best-practices`).
- **Relay**: Vitest against a real server on a random port with real `ws` clients: message validation, rate limiting, player cap, host key, reconnect routing, host-missing notification.
- **Controller page**: manual on real phones (iOS Safari + Android Chrome) through the tunnel, with mobile data on.
- **Risk-reducing first step**: before any game work, run `docker compose up` with a relay echo and a stub host page, then confirm one phone on mobile data reaches it through the tunnel and messages travel both ways.

## 11. Build order (2–3 people)

| Step | Person 1 (game) | Person 2 (net / infra) | Person 3 (phone UI), or shared |
|---|---|---|---|
| 1 | Grid/ASCII render function in the engine, static datacenter on screen | Relay + compose + tunnel echo test | `/join` page: name entry, layout with hard-coded status |
| 2 | Turrets, aim, projectiles, phases, bots (driven by keyboard/tests) | Network bridge on the host: relay ↔ `engine.notify` | Aim pad + hold-fire sending real messages |
| 3 | Scenes: lobby/QR, countdown, win/lose; scaling | Per-phone status messages, reconnect, rate-limit/cap tests | Status rendering, overlays, reconnect UI |
| 4 | Juice: shake, particles, quotes, banners | Hotspot fallback rehearsal, quick-tunnel profile | Playtest + tuning with everyone's phones |
| 5 | Stretch goals in priority order | | |

## 12. Left to the builder
- Exact file and module structure, the vite multi-page config, which QR library to use (a small, maintained MIT library, bundled, not loaded from a CDN).
- How the ASCII grid render hooks into renderer-2d (a custom `render` per entity drawing onto one shared grid, or one "Screen" entity that composes everything). The mockup's `Grid` class shows one approach that performs well.
- Exact numbers (HP, rates, colors) as starting values to tune by playtesting.
- Whether to use the engine's crowd `createPool` for projectiles and bots, or ordinary entities.

## 13. Open questions
- Team size and hackathon length (assumed ~24 h, 2–3 coders).
- Does this machine drive the projector? (assumed yes)
- Any hackathon theme or judging criteria that should change the fiction or the scope?
