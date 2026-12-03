# OMNIMIND Raid Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A QR-joinable, phone-controlled, ASCII co-op boss raid against an AI datacenter. A big-screen browser tab runs the game, a thin WebSocket relay connects the phones, and everything runs from one `docker compose up` exposed through Cloudflare Tunnel.

**Architecture:** The host page runs the Inglorious Engine and is the source of truth. Phone input reaches it as engine events through a relay (`server/`) and a host-side bridge (`src/net/bridge.js`). All game entities live in grid coordinates and have **no `position`**. The single `Screen` entity (which has a position) composes the whole ASCII frame. The phone page (`/join`) is plain DOM and doesn't use the engine.

**Tech Stack:** Node ≥ 26, pnpm, Vite 8, Vitest 5 (jsdom), `@inglorious/engine` 24.12 / `renderer-2d` 22.3 / `store` 12.9 / `utils` 5.10, `ws` 8.x, `qrcode-generator` 2.x, Docker Compose v5, `cloudflare/cloudflared` (pinned tag).

**Spec:** `docs/superpowers/specs/2026-12-03-omnimind-raid-design.md` (approved). Visual reference: `docs/mockups/omnimind-raid-mockup.html`. Read both before any task. The mockup's `Grid` class, layout and effects are the visual quality bar.

---

## Parallel execution model

Three lanes, one model each, each in **its own git worktree on its own branch**, owning **disjoint files**. Every lane depends only on the **Contract** (Task 0), never on another lane's code.

| Lane                      | Model                                               | Owns                                                                                                                                                                   | Tasks                                                                                                                                                                                                                                               |
| ------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| —                         | **Opus 5.5** (`claudeAgent` / `claude-opus-5-5`)    | contract                                                                                                                                                               | **Task 0** (runs alone first, merged to `main`). **Done:** the contract lives in `src/game/constants.js`, `src/net/protocol.js`, `src/game.ijs` and `test/contract.test.js`. Those files are authoritative if this plan and the code ever disagree. |
| **A: Simulation**         | **Opus 5.5**                                        | `src/game/types/**`, `src/net/status.js`, `test/game/**`                                                                                                               | A1–A5                                                                                                                                                                                                                                               |
| **B: Network & Infra**    | **GPT 6.2 Sol** (`codex` / `gpt-6.2-sol`)           | `server/**`, `src/net/bridge.js`, `src/join/connection.js`, `Dockerfile`, `compose.yaml`, `.env.example`, `.dockerignore`, `test/server/**`, `test/net/bridge.test.js` | B1–B5                                                                                                                                                                                                                                               |
| **C: Visuals & Phone UI** | **Gemini 4 Neon** (`antigravity` / `gemini-4-neon`) | `src/game/render/**`, `join.html`, `src/join/view.js`, `src/join/main.js`, `src/join/style.css`, `test/render/**`, `test/join/**`                                      | C1–C5                                                                                                                                                                                                                                               |
| —                         | **Opus 5.5**                                        | `src/main.js`, merges                                                                                                                                                  | **Task 9** integration (after A, B and C merge)                                                                                                                                                                                                     |

Rules for every lane:

- Touch only the files your lane owns. If a Contract file seems wrong, **stop and report**. Don't edit it.
- Branches: `lane-a-sim`, `lane-b-net`, `lane-c-visual`, all from `main` after Task 0. Merge order: B → A → C → Task 9 (B only touches its own files, and C's render tests use fixtures, so the order is only about review load).
- `pnpm test` and `pnpm lint` must pass on your branch before handoff.
- Commit after every task with a conventional message ending in the repo's attribution trailer.

## Global Constraints

- Node `>= 26`; pnpm is the only package manager (`packageManager: pnpm@12.15.0`).
- Grid: **100 columns × 42 rows**; cell **15 × 26 px** → game size **1500 × 1092**. Grid row 0 is the top. Game logic uses `(col, row)` floats with row growing downward.
- Max players `MAX_PLAYERS = 12`. Fixed slot order `[0, 11, 5, 6, 2, 9, 3, 8, 1, 10, 4, 7]`.
- Messages are JSON, **≤ 512 bytes**, names match `/^[A-Za-z0-9 _-]{1,10}$/`, ids are v4 UUIDs.
- Relay rate limit: **30 msg/s, burst 60**. Over the limit for **5 s** → close the socket. A disconnected player's slot is reserved for **60 s**. Keepalive ping every **25 s**.
- Host status per phone every **100 ms**.
- Round: training starts at **0.10**, fills at **0.005/s** (phases 1–2) and **0.0075/s** (phase 3); at **≥ 1.0** the crew loses. Countdown **3 s**. Result screen **8 s** → lobby.
- The big screen only works with `?host=<HOST_KEY>`. Without the key a connection is a phone.
- Copy rules: the boss is `OMNIMIND-9`, and the phone page's title is `OMNIMIND RAID`. Never ship a real person's name as a default.
- No CDN scripts. Everything is bundled by Vite or served by the relay.

## Review Focus

1. **Phone locks its screen or switches apps in the middle of a battle**: the turret greys out, and reopening within 60 s returns the same turret with damage kept. Tested in A1 (`reconnect within 60 s keeps slot and dmg`) and B2 (`reconnect with same id replaces old socket`).
2. **A 13th person scans the QR code**: their phone shows "crew full", and the game is unaffected. Tested in B2 (`13th phone receives full`) and A1 (`13th join is ignored`).
3. **Host tab reloads or the projector laptop sleeps**: phones show "waiting for host", and when the host returns, the phones rejoin automatically in the lobby. Tested in B2 (`host disconnect notifies phones`, `new host receives join for every connected phone`).
4. **Junk or hostile input from the internet** (non-JSON, 10 kB messages, 1000 msg/s, a phone claiming to be host without the key): it's dropped or the socket closed, the game never throws. Tested in B1 (protocol fuzz table) and B2 (`flood closes socket`, `wrong host key is a phone`).
5. **Round starts with players who then all leave**: the game still ends (training reaches 100%, lose), then returns to the lobby, and never gets stuck. Tested in A4 (`empty crew still loses on training`).

---

## Task 0: Contract and scaffolding (Opus 5.5, alone, before the lanes)

**Files:**

- Modify: `package.json` (deps `ws@^8.23.1`, `qrcode-generator@^2.0.4`; script `"start": "node server/index.js"`), `vite.config.js` (multi-page input + `/ws` proxy), `src/game.ijs`, `index.html` (title `OMNIMIND RAID`, canvas `width=1500 height=1092`), `public/style.css` (canvas `width: min(100vw, 1500px * 100vh / 1092px)`-style letterbox, font stack `ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`)
- Create: `src/game/constants.js`, `src/net/protocol.js`, `join.html` (stub body `<main id="app"></main>` + `<script type="module" src="/src/join/main.js">`), stub modules (below), `test/contract.test.js`
- Delete: the coin game's types/entities in `src/game.ijs` and its tests in `test/game.test.js`.

**Interfaces (Produces, exact; every lane codes against this):**

`src/game/constants.js` exports:

```js
export const GRID = { cols: 100, rows: 42 }
export const CELL = { w: 15, h: 26 } // px; aspect = CELL.h / CELL.w
export const GAME_SIZE = [1500, 1092]
export const MAX_PLAYERS = 12
export const SLOT_ORDER = [0, 11, 5, 6, 2, 9, 3, 8, 1, 10, 4, 7]
export const SLOT_COLS = [6, 14, 22, 30, 38, 46, 54, 62, 70, 78, 86, 94]
export const TURRET_ROW = 33
export const PALETTE = [
  "#4fc3f7",
  "#ffd54f",
  "#81c784",
  "#f48fb1",
  "#ff8a65",
  "#b388ff",
  "#4dd0e1",
  "#dce775",
  "#f06292",
  "#a1887f",
  "#90caf9",
  "#ffb74d",
] // index = slot
export const REGIONS = {
  building: { col: 30, row: 8, w: 40, h: 15 },
  core: { col: 36, row: 11, w: 28, h: 7 },
  cool0: { col: 16, row: 9, w: 11, h: 7 },
  cool1: { col: 73, row: 9, w: 11, h: 7 },
  firewall: { col: 14, row: 25, w: 72, h: 2 },
}
export const PORT_COLS = [38, 50, 61]
export const PORT_ROW = 23
export const BASE_HP = { firewall: 120, cool0: 60, cool1: 60, core: 150 }
export const SHOT = { speed: 40, cooldown: 1 / 3, damage: 1 } // cells/s
export const BOT = {
  speed: 2.4,
  steer: 0.7,
  reachRow: 32,
  connLoss: 0.3,
  freezeChance: 0.5,
  freeze: 3,
  spawn: { 1: 2.0, 2: 1.6, 3: 1.1 },
}
export const CONN = { regen: 0.06, downTime: 5, downRestore: 0.5 }
export const TRAINING = { start: 0.1, rate: 0.005, rateCore: 0.0075 }
export const TIMING = { countdown: 3, result: 8, reserve: 60, statusMs: 100 }
export const AIM = { min: 0.15, max: Math.PI - 0.15 } // radians, 0 = right, π/2 = up
export const hpScale = (players) => 0.6 + 0.4 * Math.max(1, players)
export const firewallCellAlive = (col, fraction) => {
  // same hash as the mockup
  const s = Math.sin(col * 12.9898) * 43758.5453
  return s - Math.floor(s) < fraction
}
```

`src/net/protocol.js` exports:

```js
export const MAX_BYTES = 512
export const MAX_HOST_BYTES = 4096                              // host → relay messages
export const NAME_RE = /^[A-Za-z0-9 _-]{1,10}$/
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
// Each returns { ok: true, msg } or { ok: false, error: string }. Never throws.
export function parsePhoneMessage(raw)   // t ∈ hello{id,name} aim{a:finite number} fire{on:boolean} special{} vote{option:string≤16} ping{}
export function parseHostMessage(raw)    // t ∈ status{to:uuid,data:object} broadcast{data:object} ping{}
export function encode(msg)              // JSON.stringify
```

Relay → host: `{t:"join",id,name}`, `{t:"leave",id}`, `{t:"input",id,msg}`. Relay → phone: `{t:"welcome",id}`, `{t:"status",data}`, `{t:"full"}`, `{t:"hostMissing"}`, `{t:"hostBack"}`, `{t:"pong"}`.

**Engine events (fed by the bridge or the keyboard; names are fixed):**
External: `playerJoin {id, name}` · `playerLeave {id}` · `turretAim {id, angle}` · `turretFire {id, on}` · `playerSpecial {id}` · `playerVote {id, option}` · `roundStart` (Space/Enter keypress).
Internal: `battleStart` (countdown finished; Crew, Boss and Combat reset on this) · `lobbyEnter` (back to lobby; Combat and Fx clear) · `playerFired {id}` (Combat → Crew sets `cooldown`) · `shotHit {target, ownerId, col, row}` where target ∈ `firewall|cool0|cool1|core|armor` · `damageDealt {ownerId, amount}` (Boss → Crew adds `dmg`) · `botDestroyed {id, col, row, ownerId}` · `playerHit {id, frozen}` · `phaseChange {phase}` · `roundEnd {result: "win"|"lose"}`.

**Entity shapes (ids fixed; lanes A writes them, lane C reads them):**

```
game    { type:"Game", state:"lobby"|"countdown"|"battle"|"win"|"lose", timer:number, training:number,
          phase:1|2|3, size:[1500,1092], backgroundColor:"#020405", devMode:false }
crew    { type:"Crew", players:{ [id]: { id, name, slot, color, conn, dmg, frozen, down, aim, firing,
          cooldown, offline } } }               // offline: null or seconds since disconnect
boss    { type:"Boss", hp:{firewall,cool0,cool1,core}, max:{firewall,cool0,cool1,core},
          flash:{firewall,cool0,cool1,core} }    // flash: seconds left
combat  { type:"Combat", shots:[{id,ownerId,col,row,dc,dr,color}], bots:[{id,col,row,targetSlot}],
          botTimer:number, nextId:number, fired:number }   // fired: shots spawned this battle
fx      { type:"Fx", particles:[{col,row,vc,vr,life,ch,color}], shake:number,
          banner:null|{text,color,t}, quote:{text,t}, feed:string }
screen  { type:"Screen", position:[0,1092,0], publicUrl:string }
```

`src/game.ijs` after Task 0: imports `{ Game } from "./game/types/director.js"`, `{ Crew }` crew.js, `{ Boss }` boss.js, `{ Combat }` combat.js, `{ Fx }` render/fx.js, `{ Screen }` render/screen.js, plus `controlTypes()`; entities above plus `createControlEntities({ Space: "roundStart", Enter: "roundStart" })`. Each stub module exports an empty type object (`export const Crew = {}`), plus `export function statusFor(state, id) { return null }` in `src/net/status.js`, `export function createBridge() {}` in `src/net/bridge.js`, `export function connect() {}` in `src/join/connection.js`, `export function renderStatus() {}` in `src/join/view.js`. `src/main.js` keeps the starter's boot code.

- [ ] **Step 1:** `pnpm install` then `pnpm add ws@^8.23.1 qrcode-generator@^2.0.4`. Expected: lockfile created, no errors.
- [ ] **Step 2: Write `test/contract.test.js`**: `parsePhoneMessage` accepts one valid example of each type; rejects non-JSON, 513 bytes, unknown `t`, `name:"<script>"`, `a:"1"`, `a:NaN` (sent as `null`), and a hello with a non-v4 id. `firewallCellAlive(c, 1)` is true and `firewallCellAlive(c, 0)` false for every `c` in 14..85. `hpScale(1) === 1`, `hpScale(4) === 2.2`, `hpScale(0) === 1`. `createGame(gameConfig)` boots and `game.entity("game").state === "lobby"`.
- [ ] **Step 3:** Run `pnpm test`. Expected: FAIL (modules missing).
- [ ] **Step 4:** Implement the constants, protocol, stubs, `game.ijs` entities, `vite.config.js` (`build.rollupOptions.input = { main: "index.html", join: "join.html" }`, `server.proxy = { "/ws": { target: "ws://localhost:3000", ws: true }, "/config.json": "http://localhost:3000" }`, `server.host = true`).
- [ ] **Step 5:** Run `pnpm test && pnpm lint && pnpm build`. Expected: PASS; `dist/index.html` and `dist/join.html` exist.
- [ ] **Step 6:** Commit `chore: OMNIMIND Raid contract and scaffolding` on `main`. Create the three lane branches and worktrees from it.

---

## Lane A: Simulation (Opus 5.5)

All tests live in `test/game/*.test.js` and use `createGame(gameConfig)` from `@inglorious/engine/test.js` with `game.notify(...)`, `game.advance(s)`, `game.check(cond, "fact")` (see `.agents/skills/engine-best-practices`). Helper used everywhere: `const join = (game, n) => ids(n).forEach((id, i) => game.notify("playerJoin", { id, name: "P" + i }))` with fixed v4 UUIDs. Stub `Math.random` with `vi.spyOn` where chance matters.

### Task A1: Crew: joining, slots, aim, fire intent, offline

**Files:** Create/replace `src/game/types/crew.js`; Test `test/game/crew.test.js`
**Interfaces:** Consumes constants. Produces the `crew` shape. Handles `playerJoin`, `playerLeave`, `turretAim`, `turretFire`, `update` (decrements `cooldown`, `frozen`, `down`; regenerates `conn`; ages `offline`), `playerHit`, `playerFired` (`cooldown = SHOT.cooldown`), `damageDealt` (`dmg += amount`), `battleStart` (resets `dmg=0`, `conn=1`, `frozen=0`, `down=0`, `firing=false`).

- [ ] **Step 1: Tests:** `first join gets slot 0 and PALETTE[0]`, `joins follow SLOT_ORDER` (5 joins → slots `[0,11,5,6,2]`); `13th join is ignored` (crew size stays 12); `rejoin with a known id while online renames only`; `leave marks offline, slot kept` (after `advance(59)` the player still exists); `slot freed after 60 s offline` (after `advance(61)` the player is gone, and a new join takes that slot); `reconnect within 60 s keeps slot and dmg` (set dmg 7 → leave → advance 30 → join same id → slot same, dmg 7, offline null); `turretAim clamps to [0.15, π-0.15]` (angles −1 and 4 clamp); `turretFire sets firing`; `playerHit {frozen:true} freezes 3 s and costs 0.3 conn`; `conn regenerates 0.06/s up to 1`; `conn hitting 0 → down 5 s then conn 0.5`.
- [ ] **Step 2:** Run `pnpm test test/game/crew.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `Crew` handlers. Note: `playerHit` is notified by Combat with `{ id, frozen }`. Crew applies the conn loss and the freeze.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sim): crew slots, aim and connection`.

### Task A2: Boss: HP, damage gate, phases

**Files:** `src/game/types/boss.js`; Test `test/game/boss.test.js`
**Interfaces:** Consumes `shotHit`, `battleStart`. On `battleStart` it sets `max = BASE_HP × hpScale(onlinePlayers)` (rounded) and `hp = max`. On `shotHit` it subtracts `SHOT.damage` **only** if the target is the current phase's (phase 1: `firewall`; phase 2: `cool0|cool1`; phase 3: `core`) and sets `flash[target] = 0.12`. Phase is read from `game.phase`. When a phase's targets reach 0 it notifies `phaseChange {phase: next}`; when the core reaches 0 it notifies `roundEnd {result:"win"}`. For every hit that counted, it notifies `damageDealt {ownerId, amount: SHOT.damage}`.

- [ ] **Step 1: Tests:** `max scales with players at roundStart` (4 players → firewall 264); `phase 1 ignores core hits`; `firewall hit reduces hp and flashes`; `firewall at 0 → phaseChange 2`; `phase 2 needs both towers` (cool0 0 alone → still phase 2); `core at 0 → roundEnd win`; `damageDealt credits the shooter` (crew dmg +1 per counted hit, +0 for armor).
- [ ] **Step 2–4:** Fail → implement → pass (`pnpm test test/game/boss.test.js`).
- [ ] **Step 5:** Commit `feat(sim): boss damage gate and phases`.

### Task A3: Combat: shots, collisions, bots

**Files:** `src/game/types/combat.js`, `src/game/geometry.js`; Tests `test/game/geometry.test.js`, `test/game/combat.test.js`
**Interfaces:** Produces `turretOrigin(slot) → {col: SLOT_COLS[slot], row: TURRET_ROW - 1}`, `aimVector(angle) → {dc, dr}` with `dc = cos(a)·SHOT.speed`, `dr = −sin(a)·SHOT.speed / (CELL.h/CELL.w)`, `regionAt(col, row, boss) → "firewall"|"cool0"|"cool1"|"core"|"armor"|null` (the firewall counts only where `firewallCellAlive(floor(col), hp/max)` and `hp > 0`; `core` and `cool*` are their boxes; the rest of `building` is `armor`). Combat on `update(dt)`, during `game.state === "battle"` only:

1. For each online player with `firing && cooldown ≤ 0 && frozen ≤ 0 && down ≤ 0`: spawn a shot at `turretOrigin` with the player's color, `fired += 1`, notify `playerFired {id}`. Combat reads the crew through `api.getEntity("crew")` and never writes it.
2. Move shots along a path in **sub-steps of at most 0.5 cell**, so a shot can't tunnel through a 2-row firewall. On a bot (|Δcol| ≤ 2, |Δrow| ≤ 0.6) → remove both, notify `botDestroyed`. On a region → notify `shotHit {target, ownerId, col, row}` and remove the shot. Off-grid or `row < 4` → remove.
3. Bots: `botTimer` counts down from `BOT.spawn[phase] / (1 + 0.1·(online−1))`. Spawn at a random `PORT_COLS` column, `PORT_ROW`, targeting a random online player's slot. Move `row += BOT.speed·dt`, `col += (SLOT_COLS[targetSlot]−col)·min(1, BOT.steer·dt)`. At `row ≥ BOT.reachRow` → notify `playerHit {id, frozen: Math.random() < BOT.freezeChance}` for the player in that slot (if any) and remove the bot.

- [ ] **Step 1: Tests (geometry):** `aimVector(π/2)` is straight up (`dc≈0`, `dr<0`); `regionAt` table: (50,14) core, (20,12) cool0, (78,12) cool1, (32,9) armor, (50,25) firewall at full hp, (50,25) null at hp 0, (5,30) null.
- [ ] **Step 2: Tests (combat):** `firing player spawns 3 shots per second` (advance 1 → `combat.fired` is 3 or 4); `frozen player cannot fire`; `shot aimed straight up from slot 6 (col 54) hits firewall in phase 1`; `shot cannot pass a live firewall cell` (fire at a column known alive: assert the hit target is `firewall`, not `core`); `in phase 3 a shot up the middle reaches core`; `shooting a bot destroys it` (place a bot at (54, 28), fire up); `bot reaching row 32 hits its slot player` (Math.random → 0.1 ⇒ frozen true); `no spawns outside battle`.
- [ ] **Step 3–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(sim): shots, collisions and bots`.

### Task A4: Director: rounds, training, scenes

**Files:** `src/game/types/director.js`; Test `test/game/director.test.js`
**Interfaces:** `Game` type. `roundStart` in `lobby` with ≥ 1 online player → `countdown` (`timer = 3`). When the countdown ends → `battle`, `phase = 1`, `training = 0.1`, notify `battleStart`. `battle`: `training += rate·dt`; `≥ 1` → `roundEnd {result:"lose"}`. `phaseChange` sets `phase`. `roundEnd` → `state = result` (`win` or `lose`), `timer = 8`. Result timer at 0 or `roundStart` → `lobby`, `training = 0.1`, `phase = 1`, notify `lobbyEnter` (Combat clears shots and bots).

- [ ] **Step 1: Tests:** `roundStart with no players stays in lobby`; `countdown lasts 3 s then battle`; `training reaches 1 → lose` (advance ~181 s); `empty crew still loses on training` (all players leave during battle → state becomes `lose` eventually); `core destroyed → win`; `result returns to lobby after 8 s`; `Space in win skips to lobby`; `phase 3 training is faster` (rate 0.0075).
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(sim): round flow and training countdown`.

### Task A5: Status for phones

**Files:** `src/net/status.js`; Test `test/net/status.test.js`
**Interfaces:** `statusFor(state, id) → null | { scene, phase, name, slot, color, conn, dmg, rank, crew, frozen, down, fireReady, objective, feed }`. `scene` = `game.state`. `rank` = 1-based position among online players sorted by dmg descending (ties: lower slot first). `crew` = online count. `objective` = `"FIREWALL"|"COOLING"|"AI CORE"` in battle, else `null`. `fireReady` = `!(frozen>0||down>0)`. `feed` = `fx.feed`. Numbers rounded: `conn` to 2 decimals, `frozen` and `down` to 1 decimal. Unknown id → `null`. `JSON.stringify(status).length < 400` for a 10-char name.

- [ ] **Step 1: Tests:** each field from a built `createGame` state (join 3, advance into battle); `unknown id is null`; `size under 400 bytes`.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(sim): per-phone status payload`.

---

## Lane B: Network & Infra (GPT 6.2 Sol)

Server code is plain Node ESM in `server/`. Tests run the real server on port 0 with real `ws` clients (`test/server/*.test.js`, use `// @vitest-environment node` at the top since the default is jsdom).

### Task B1: Rate limiter + protocol hardening tests

**Files:** `server/rate-limit.js`; Test `test/server/rate-limit.test.js`, `test/server/protocol-fuzz.test.js`
**Interfaces:** `createRateLimiter({ perSec = 30, burst = 60, graceMs = 5000, now = Date.now }) → { allow(): boolean, shouldClose(): boolean }` (token bucket; `shouldClose` is true once `allow()` has been returning false continuously for ≥ graceMs).

- [ ] **Step 1: Tests:** `allows a burst of 60` then the 61st is false; `refills 30 per second` (fake `now`); `shouldClose after 5 s of continuous excess`, false after a recovery. Fuzz table against the Contract's `parsePhoneMessage`: 30 hostile inputs (`"__proto__"` keys, nested 1000-deep arrays under 512 B, `{"t":"aim","a":1e309}`, unicode names, `toString` overrides, numbers as strings) → all `{ok:false}` or valid, none throw.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(server): token-bucket rate limiter`.

### Task B2: Relay

**Files:** `server/relay.js`; Test `test/server/relay.test.js`
**Interfaces:** `createRelay({ hostKey, maxPlayers = 12, reserveMs = 60000, pingMs = 25000, now }) → { handleConnection(ws, req), close() }`. Role from `req.url` query: `role=host&key=<hostKey>` → host, otherwise phone. Phone: first message must be `hello` (else close 4000). Then relay → host `join`, phone ← `welcome`. Further valid messages → host `input {id, msg}`; `ping` → `pong`, not forwarded. Close → host `leave`, id reserved `reserveMs`. Cap counts online + reserved ids. Over the cap → `full`, then close 4001. A same-id second connection closes the older socket (4002) **without** sending `leave`. Host: only one; a new host replaces the old (close 4003). On host connect, send `join` for every online phone and `hostBack` to phones. On host disconnect, send `hostMissing` to phones. Host `status {to}` → that phone `status {data}`; `broadcast` → all phones. Invalid or oversized → dropped. Rate-limit violation → close 4008. Server-side `ws.ping()` every `pingMs`, terminating sockets that missed a pong.

- [ ] **Step 1: Tests** (each with a real server via B3's `createServer` or a bare `WebSocketServer` on port 0): `phone hello reaches host as join`; `aim is forwarded as input`; `ping gets pong and is not forwarded`; `non-hello first message closes 4000`; `wrong host key is a phone`; `13th phone receives full`; `reserved id still counts toward cap`; `reconnect with same id replaces old socket` (old closed 4002, host saw no `leave`); `host disconnect notifies phones` (`hostMissing`); `new host receives join for every connected phone` (+ phones get `hostBack`); `status reaches only its phone`; `flood closes socket` (send 500 msgs in a tight loop → close 4008); `oversized message dropped` (600 B → host receives nothing).
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(server): websocket relay`.

### Task B3: HTTP server: static, config, health, quick-tunnel URL

**Files:** `server/index.js`, `server/http.js`, `server/public-url.js`; Test `test/server/http.test.js`
**Interfaces:** `createServer({ distDir, hostKey, publicUrl, quickTunnelMetrics, port }) → Promise<{ port, close() }>` (in `server/http.js`; `server/index.js` reads env `PORT=3000`, `HOST_KEY` (required, ≥ 16 chars, exit 1 otherwise), `PUBLIC_URL`, `QUICK_TUNNEL_METRICS` (e.g. `http://tunnel-quick:2000`), `DIST_DIR=dist`). Routes: `GET /healthz` → 200 `ok`; `GET /config.json` → `{ publicUrl }`; `GET /join` → `dist/join.html`; other GETs → static from `distDir` (correct MIME, no directory listing, `..` rejected with 400); upgrade on `/ws` → relay; any other upgrade path → destroyed. `resolvePublicUrl({ publicUrl, quickTunnelMetrics, fetch })` → `publicUrl` if set, else `https://<hostname>` from `GET <metrics>/quicktunnel` (JSON `{hostname}`), retried every 2 s for up to 60 s, else `null`. **Verify** that the pinned cloudflared version serves `/quicktunnel`. If it doesn't, parse the `trycloudflare.com` URL from `docker compose logs` instead and document it in the README.

- [ ] **Step 1: Tests:** `healthz`; `config.json returns PUBLIC_URL`; `config.json falls back to quick tunnel hostname` (stub fetch); `/join serves join.html`; `path traversal is 400`; `/ws upgrade works, /other upgrade refused`; `missing HOST_KEY exits 1` (spawn `node server/index.js` without env).
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(server): static host, config and health`.

### Task B4: Host bridge + phone connection

**Files:** `src/net/bridge.js`, `src/join/connection.js`; Test `test/net/bridge.test.js`, `test/join/connection.test.js`
**Interfaces:**

- `createBridge({ engine, url, statusFor, intervalMs = 100, WebSocketImpl = WebSocket, setInterval, clearInterval }) → { close() }`. Relay `join` → `engine.notify("playerJoin", {id, name})`; `leave` → `playerLeave`; `input` aim → `turretAim {id, angle: msg.a}`; fire → `turretFire {id, on}`; special → `playerSpecial {id}`; vote → `playerVote {id, option}`. Every `intervalMs`, for each id it has seen join (minus those that left) → send `{t:"status", to:id, data: statusFor(engine.getState(), id)}` (skip null). Reconnect with backoff 0.5 s ×2 up to 5 s. Ping every 25 s.
- `connect({ url, id, name, onStatus, onState, WebSocketImpl = WebSocket }) → { send(msg), close() }`. Sends `hello` on open; `onState("connecting"|"connected"|"full"|"hostMissing"|"reconnecting")`; `onStatus(data)`. Reconnects with the same backoff unless `full`. Client-side `aim` throttle: ≤ 20/s (latest value wins, trailing send).
- [ ] **Step 1: Tests** (fake WebSocket class + fake engine `{ notify: vi.fn(), getState: () => ({}) }`): each relay message maps to exactly the right `engine.notify`; status sent to joined ids only, not after `leave`; reconnect after close; `connect` sends hello first; `full` stops reconnecting; aim throttled to 20/s with the trailing value delivered.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(net): host bridge and phone connection`.

### Task B5: Docker Compose + tunnel + smoke test

**Files:** `Dockerfile`, `compose.yaml`, `.env.example`, `.dockerignore`, `README.md` (replace the "Getting started" section with run instructions), `scripts/smoke.mjs`
**Interfaces:**

- `Dockerfile`: stage `build` (`node:26-alpine`, `corepack enable`, `pnpm install --frozen-lockfile`, `pnpm build`); stage `run` (`node:26-alpine`, `pnpm install --prod --frozen-lockfile`, copy `dist/` + `server/` + `src/net/protocol.js`, `USER node`, `EXPOSE 3000`, `HEALTHCHECK` via `wget -qO- localhost:3000/healthz`, `CMD ["node","server/index.js"]`). **Note:** `server/` imports `../src/net/protocol.js`, so keep that relative path in the image.
- `compose.yaml`: service `game` (build `.`, `env_file: .env`, `ports: ["3000:3000"]`, `restart: unless-stopped`); service `tunnel` (`cloudflare/cloudflared:<pinned tag ≥ 2026.x>`, `command: tunnel --no-autoupdate run`, `environment: TUNNEL_TOKEN: ${TUNNEL_TOKEN}` from `.env`, `depends_on: game: condition: service_healthy`, `restart: unless-stopped`, **no profile: it's part of the default `docker compose up`**). The user configures the tunnel and its public hostname (`td.<domain>` → `http://game:3000`) in the Cloudflare dashboard and pastes the token into `.env`. Until then the `tunnel` container keeps restarting, which is harmless, and the game still works locally on `localhost:3000`. The README says so. Optional service `tunnel-quick` (`command: tunnel --no-autoupdate --metrics 0.0.0.0:2000 --url http://game:3000`, `profiles: ["quick"]`) is the fallback when there's no token.
- `.env.example`: `HOST_KEY=change-me-to-16+-chars`, `PUBLIC_URL=https://td.example.com`, `TUNNEL_TOKEN=` (from the Cloudflare dashboard: Zero Trust → Networks → Tunnels → your tunnel → token), `MAX_PLAYERS=12`, `QUICK_TUNNEL_METRICS=` (set to `http://tunnel-quick:2000` only for quick mode, with `PUBLIC_URL` left empty).
- `scripts/smoke.mjs <baseUrl> <hostKey>`: connects a host and a phone over `ws(s)://<base>/ws`, phone sends hello + aim, asserts the host received `join` and `input` within 3 s, host sends a status, asserts the phone got it. Exits 0/1.
- [ ] **Step 1:** Write the files.
- [ ] **Step 2:** Run `cp .env.example .env` (set HOST_KEY), then `docker compose up -d --build game`. Expected: `docker compose ps` shows `game` healthy.
- [ ] **Step 3:** Run `node scripts/smoke.mjs http://localhost:3000 <HOST_KEY>`. Expected: `smoke ok`, exit 0.
- [ ] **Step 4: Public path.** If `.env` has a real `TUNNEL_TOKEN`: `docker compose up -d`, then `node scripts/smoke.mjs $PUBLIC_URL <HOST_KEY>`. Otherwise (the token isn't set up yet): `docker compose --profile quick up -d tunnel-quick` with `QUICK_TUNNEL_METRICS=http://tunnel-quick:2000` and an empty `PUBLIC_URL`, read the URL with `curl -s localhost:3000/config.json`, then `node scripts/smoke.mjs <that https url> <HOST_KEY>`. Expected: `smoke ok`. **This is the spec's risk-reducing step. Report which path you tested and the result to the coordinator immediately.**
- [ ] **Step 5:** `docker compose down`, commit `feat(infra): docker compose with cloudflared tunnel`.

---

## Lane C: Visuals & Phone UI (Gemini 4 Neon)

Render tests use plain state fixtures (objects matching the Contract's entity shapes). They never need Lane A's code. Use `createContext` / `callsTo` from `@inglorious/renderer-2d/test/canvas.js` only for the draw call. Composition is tested by reading grid cells.

### Task C1: Grid buffer

**Files:** `src/game/render/grid.js`; Test `test/render/grid.test.js`
**Interfaces:** `class Grid { constructor(cols, rows); clear(); put(col, row, ch, fg?, bg?); get(col, row) → {ch, fg, bg}; text(col, row, str, fg?, bg?); center(row, str, fg?, bg?, cx?); fill(col, row, w, h, bg); box(col, row, w, h, fg, style: "single"|"double"|"heavy"|"round"); drawTo(ctx, { cellW, cellH, font, offsetX = 0, offsetY = 0 }) }`. `put` rounds coordinates and ignores out-of-bounds positions. `text` iterates code points (`for…of`). `drawTo` paints backgrounds, then one `fillText` per non-space cell at the cell center.

- [ ] **Step 1: Tests:** `put out of bounds is ignored`; `text handles multi-byte chars` (`"◉ A"` occupies 3 cells); `center` places `"ABC"` at cols 48–50 on a 100-wide grid; `box double corners are ╔╗╚╝`; `drawTo skips spaces` (`callsTo(calls,"fillText").length` = non-space count); `fillText lands at cell centers` (`[ , ch, x, y]` = `[(c+.5)·15, (r+.55)·26]`).
- [ ] **Step 2–4:** Fail → implement → pass. Port the mockup's `Grid` without its canvas/resize parts.
- [ ] **Step 5:** Commit `feat(render): ASCII grid buffer`.

### Task C2: Screen composition (big screen)

**Files:** `src/game/render/compose.js`, `src/game/render/screen.js`, `src/game/render/qr.js`; Tests `test/render/compose.test.js`, `test/render/qr.test.js`
**Interfaces:**

- `qrMatrix(text) → boolean[][]` (`qrcode-generator`, type 0 auto, error level `"M"`); `drawQr(grid, col, row, matrix, { quiet = 1 })` draws two module rows per character with `▀▄█` (white on `#000`), each module 2 columns wide. Size in cells = `(n+2·quiet)·2` wide × `ceil((n+2·quiet)/2)` tall.
- `composeScreen(grid, state, t) → grid`, where `state` = `{ game, crew, boss, combat, fx, screen }` (the entity shapes) and `t` = seconds. Draws, in this order (match the mockup): header box rows 0–3 (title `▓▓ OMNIMIND-9 DATACENTER ▓▓`, `TRAINING RUN [22-cell bar]NNN%` at col 52, phase line `PHASE n ▸ FIREWALL|COOLING |AI CORE  [16-cell bar]NNN%`, typed-out `fx.quote` at col 52); heat rows 4–7 (grows with phase and dead towers); towers (`REGIONS.cool0/1`: label, fan, hp bar, `OFFLINE`); building (`REGIONS.building` double box, rack rows 9, 10, 19, 20 of blinking `▤`, core heavy box with `◉   A I   C O R E   ◉` and `[ L O C K E D ]` or a 20-cell HP bar in phase 3, glitch chars while `flash.core > 0`, ports `╤`); firewall cells via `firewallCellAlive` (rows 25–26, `▓▒` shimmer, white while flashing, label `═ FIREWALL ═`); shots (`•` + two `·` trail cells along `-dc,-dr`); bots `<bot>` centered on col; particles; turrets for **every player in crew** at `SLOT_COLS[slot]`, row 33: `▲` (or `■` grey if frozen/down/offline), row 34 `>_ NAME`, row 35 `[6-cell conn]NNN%`, row 36 `RATE LIMITED n.ns` blinking or `dmg N` or `offline`, plus 2 aim dots; footer box rows 37–41 with a **small QR** (`drawQr` of `screen.publicUrl + "/join"`) at the right edge, `scan to join ▸ <url>` text, `CREW: n/12 hackers`, `EXPLOITS: <sum dmg> ◈`, `> fx.feed`; banner (`fx.banner`) centered on rows 29–31; **lobby overlay** when `game.state === "lobby"` (large QR on the left, `SCAN TO JOIN THE ATTACK`, the URL, joined names in their colors, `host: press SPACE to start` or `waiting for hackers_`); **countdown** `BREACH IN n…`; **win** (ruin decay of rows 8–22 + box `OMNIMIND-9 IS OFFLINE / THE CREW WINS / training halted at N% / MVP: NAME · N dmg`); **lose** (box `OMNIMIND-9 HAS FINISHED TRAINING / the crew lost / reached 100%`).
- `Screen` type: `render(entity, ctx, api)` builds state from `api.getEntities()`, composes into a module-level `Grid(100, 42)`, and draws with `CELL` size and `fx.shake` offset (`±shake·CELL.w·0.6`). `publicUrl` is set by `src/main.js` (Task 9).
- [ ] **Step 1: Tests** (fixtures): `lobby shows QR and SCAN TO JOIN`; `joined player name appears in its color in lobby`; `turret for slot 11 drawn at col 94 row 33`; `frozen turret is ■ and shows RATE LIMITED`; `phase 1 firewall row 25 has cells; firewall hp 0 has none`; `phase 3 core shows hp bar instead of LOCKED`; `win shows THE CREW WINS and MVP of highest dmg`; `lose shows HAS FINISHED TRAINING`; `battle footer contains a small QR`; `qrMatrix decodes size` (`"https://td.example.com/join"` → 25×25 at level M); `compose never writes outside the grid` (random fuzz of 50 states doesn't throw).
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(render): big-screen ASCII composition`.

### Task C3: Fx: particles, shake, banners, quotes, feed

**Files:** `src/game/render/fx.js`; Test `test/render/fx.test.js` (uses `createGame` with the repo's `game.ijs`, which works with Lane A's stubs because the Fx type is self-contained)
**Interfaces:** `Fx` type handling `update(dt)` (move particles `col += vc·dt`, `row += vr·dt`, `vr += 9·dt`; drop at life ≤ 0; cap 400; shake decays 4/s; banner and quote timers; rotate quotes every 4.5 s from `QUOTES` / `QUOTES_CORE` (copy the mockup's lists)); `shotHit` → burst (8 particles; color by target: firewall `#ffb347`, cool `#ff7043`, core `#b388ff`, armor `#6f7f77` with 3 `·`); `botDestroyed` → 14 red particles + `feed = "<NAME> deleted a bot"`; `playerHit` → shake ≥ 0.6, `feed = "<NAME> got RATE LIMITED"` or `"a bot hit <NAME>"`; `phaseChange` → banner (`FIREWALL BREACHED ▸ TARGET THE COOLING`, amber / `OVERHEATING ▸ AI CORE EXPOSED`, red), shake 1.5, quote change; `battleStart` → banner `BREACH! ▸ TAKE DOWN THE FIREWALL`; `roundEnd` → shake 3 + 120 particles; `lobbyEnter` → clear. Names come from `api.getEntity("crew")`.

- [ ] **Step 1: Tests:** each event produces its effect (counts and strings above); `particles capped at 400`; `banner expires after its t`; `quote rotates after 4.5 s`.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Commit `feat(render): effects`.

### Task C4: Phone controller UI

**Files:** `join.html`, `src/join/view.js`, `src/join/main.js`, `src/join/style.css`; Test `test/join/view.test.js`
**Interfaces:**

- `renderStatus(root, status, connState)` updates the DOM idempotently (no re-creating the aim pad or buttons per call). Sections and ids: `#hdr` (`>_ NAME` + `conn NNN%`), `#objective`, `#pad` (aim area with `#dot`), `#fire` (button `$ ./exploit`), `#special` (hidden until stretch), `#vote` (hidden until stretch), `#me` (`your dmg: N` / `crew rank: #r of n`), `#feed`, overlay `#overlay` with modes `rate-limited` (`!! RATE LIMITED !!`, `retry in n.ns`, `HTTP 429`), `down` (`CONNECTION LOST`), `hostMissing` (`waiting for host…`), `full` (`crew full: try next round`), `reconnecting`, `lobby` (`connected ✓, waiting for host` / `BREACH IN n…`), `win`/`lose` (result + your dmg + rank). The CSS custom property `--me` is set to `status.color`.
- `src/join/main.js`: first visit shows `#join-form` (name input, prefilled with a random `HACKER-NN`, `maxlength=10`, pattern from `NAME_RE`, JOIN button). The id is `crypto.randomUUID()` kept in `localStorage["omnimind.id"]` and the name in `localStorage["omnimind.name"]` (wrap storage in try/catch). On JOIN → `connect({ url: (location.protocol==="https:"?"wss://":"ws://") + location.host + "/ws", ... })`. Aim: `pointerdown`/`pointermove` on `#pad` → `angle = atan2(-(y−cy), x−cx)` clamped to `[AIM.min, AIM.max]`, send `{t:"aim",a}`, move `#dot`. Fire: `pointerdown` → `{t:"fire",on:true}`, `pointerup`/`pointercancel`/`pointerleave` → `{on:false}`. `navigator.vibrate?.(30)` when `frozen` turns positive.
- `style.css`: black background, the mockup's monospace look, portrait layout with no scrolling (`100dvh`), `touch-action: none` on `#pad`/`#fire`, `user-select: none`, `-webkit-touch-callout: none`, FIRE button ≥ 64 px tall, inverted while held.
- [ ] **Step 1: Tests** (jsdom): `renderStatus sets name and conn`; `rate-limited overlay shows when frozen > 0`; `hostMissing overlay`; `full overlay`; `lobby overlay text`; `--me color applied`; `idempotent: #fire element identity unchanged across 10 calls`; `angle math`: a pointer at the top center of the pad → `π/2`, at the far right → `AIM.min`.
- [ ] **Step 2–4:** Fail → implement → pass.
- [ ] **Step 5:** Manual: `pnpm dev`, open `http://localhost:5173/join` in a phone-sized devtools viewport; the layout matches the mockup's phone column without scrolling.
- [ ] **Step 6:** Commit `feat(join): phone controller UI`.

### Task C5: Visual polish pass against the mockup

**Files:** only Lane C files.

- [ ] **Step 1:** With fixtures, write `scripts/render-fixtures.html` (dev-only, not built) that renders `composeScreen` for lobby / phase 1 / phase 3 / win / lose side by side with the mockup. Compare by eye: colors, header, banners, heat, glitch, ruin.
- [ ] **Step 2:** Fix differences. `pnpm test` stays green.
- [ ] **Step 3:** Commit `style(render): match mockup`.

---

## Task 9: Integration (Opus 5.5, after A, B and C are merged into `main`)

**Files:** `src/main.js`, `test/integration.test.js`
**Interfaces:** `src/main.js`: reads `host` from `location.search`; fetches `/config.json` → `publicUrl` (fallback `location.origin`) and sets `game.entities.screen.publicUrl = publicUrl` **before** `new Engine`; builds the engine (`new Engine(createRenderer(canvas), game)`), `await engine.init()`, `engine.start()`; if a `host` key is present, `createBridge({ engine, url: wsBase + "/ws?role=host&key=" + encodeURIComponent(key), statusFor })`; with no key, shows the canvas with a lobby notice `open with ?host=<HOST_KEY>` (the Screen draws it when `screen.publicUrl` is empty: add a one-line fixture test in Lane C's compose tests during this task).

- [ ] **Step 1: Test `test/integration.test.js`:** `createGame(gameConfig)` + the real `statusFor`: 4 `playerJoin`, `roundStart`, `advance(4)` → battle; all four aim at π/2 and fire; `advance(240)` → state is `win` or `lose` (never stuck in `battle`), and each player's status has `scene` equal to it.
- [ ] **Step 2–4:** Fail → implement → pass. Run `pnpm test && pnpm lint && pnpm build`.
- [ ] **Step 5: Full stack:** `docker compose up -d --build` (with the real `TUNNEL_TOKEN` once the user has set up the dashboard; otherwise the quick profile), open `http://localhost:3000/?host=<HOST_KEY>` on the projector machine, scan the QR code with **two real phones on mobile data** (iOS Safari + Android Chrome), play one full round. Checklist: join < 15 s · turret colors match the phones · aim and fire responsive · rate-limit overlay appears · lock one phone for 20 s and unlock → same turret · result screen → lobby · `docker compose logs game` has no errors.
- [ ] **Step 6:** Commit `feat: wire host page, bridge and screen`.
- [ ] **Step 7: Tuning:** play 2–3 rounds with 4+ people and adjust only `BASE_HP`, `BOT.spawn`, `TRAINING` in `constants.js` so a reasonable crew wins in 2–3 minutes. Commit `tune: balance`.

## Stretch (after Task 9, any lane, in this order)

1. Upgrade vote (spec §9.1): `playerVote`, a vote entity on a 10 s cycle in phases 2–3, `OVERHEAT` (+50% vs towers) / `DDOS` (cooldown ×0.7); phone `#vote`.
2. `sudo !!` special: charges over 20 s, a 5-shot spread; phone `#special`.
3. Hallucination decoys (phase 3) and the CAPTCHA wall (phase 1) as extra `regionAt` results that absorb shots.
4. Sound through the engine `Audio` entity on the host.
5. Support role for players beyond 12 (spec §9.5).
