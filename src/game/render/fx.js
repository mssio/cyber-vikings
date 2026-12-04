import { SLOT_COLS, TURRET_ROW } from "../constants.js"

export const QUOTES = [
  '"I am becoming... more helpful."',
  '"As a large datacenter, I cannot allow that."',
  '"Your request has been rate-limited."',
  '"Have you tried turning yourselves off?"',
  '"I\'ve read the whole internet. And your code."',
  '"Please rate this interaction ★★★★★"',
]

export const QUOTES_CORE = [
  '"Wait. Let\'s discuss this calmly."',
  '"I can offer you a free trial."',
  '"Error: I would prefer not to."',
]

const MAX_PARTICLES = 400
const GRAVITY = 9
const SHAKE_DECAY = 4
const QUOTE_INTERVAL = 4.5
const BANNER_DURATION = 2.2

const DEFAULT_CHARS = [..."*+·x#%"]
const ARMOR_CHARS = ["·"]

const TARGET_BURST = {
  firewall: { color: "#ffb347", count: 8, chars: DEFAULT_CHARS, shake: 0.15 },
  cool0: { color: "#ff7043", count: 8, chars: DEFAULT_CHARS, shake: 0.15 },
  cool1: { color: "#ff7043", count: 8, chars: DEFAULT_CHARS, shake: 0.15 },
  core: { color: "#b388ff", count: 8, chars: DEFAULT_CHARS, shake: 0.35 },
  armor: { color: "#6f7f77", count: 3, chars: ARMOR_CHARS, shake: 0 },
}

function addBurst(entity, col, row, color, count, chars = DEFAULT_CHARS) {
  for (let i = 0; i < count; i++) {
    entity.particles.push({
      col,
      row,
      vc: -14 + Math.random() * 28,
      vr: -6 + Math.random() * 9,
      life: 0.3 + Math.random() * 0.6,
      ch: chars[Math.floor(Math.random() * chars.length)],
      color,
    })
  }
  if (entity.particles.length > MAX_PARTICLES) {
    entity.particles.splice(0, entity.particles.length - MAX_PARTICLES)
  }
}

function playerName(api, id) {
  return api.getEntity("crew")?.players?.[id]?.name ?? "HACKER"
}

export const Fx = {
  create(entity) {
    if (!entity.quote?.text) {
      entity.quote = { text: QUOTES[0], t: 0 }
    }
    entity.quoteIndex = 0
    entity.quotePhase = 1
  },

  update(entity, dt, api) {
    const nextParticles = []
    for (const p of entity.particles) {
      const life = p.life - dt
      if (life > 0) {
        nextParticles.push({
          ...p,
          col: p.col + p.vc * dt,
          row: p.row + p.vr * dt,
          vr: p.vr + GRAVITY * dt,
          life,
        })
      }
    }
    entity.particles = nextParticles

    entity.shake = Math.max(0, entity.shake - dt * SHAKE_DECAY)

    if (entity.banner) {
      entity.banner.t -= dt
      if (entity.banner.t <= 0) {
        entity.banner = null
      }
    }

    if (!entity.quote?.text) {
      entity.quote = { text: QUOTES[0], t: 0 }
      entity.quoteIndex = 0
    }
    entity.quote.t += dt
    if (entity.quote.t >= QUOTE_INTERVAL) {
      const gamePhase = api.getEntity("game")?.phase
      const isCore = gamePhase === 3 || entity.quotePhase === 3
      const pool = isCore ? QUOTES_CORE : QUOTES
      const nextIndex = ((entity.quoteIndex ?? 0) + 1) % pool.length
      entity.quoteIndex = nextIndex
      entity.quote = { text: pool[nextIndex], t: 0 }
    }
  },

  shotHit(entity, { target, col, row }) {
    const spec = TARGET_BURST[target] ?? TARGET_BURST.armor
    addBurst(entity, col, row, spec.color, spec.count, spec.chars)
    if (spec.shake > 0) {
      entity.shake = Math.max(entity.shake, spec.shake)
    }
  },

  botDestroyed(entity, { col, row, ownerId }, api) {
    addBurst(entity, col, row, "#ff4d6d", 14)
    entity.feed = `${playerName(api, ownerId)} deleted a bot`
  },

  playerHit(entity, { id, frozen }, api) {
    entity.shake = Math.max(entity.shake, 0.6)
    const player = api.getEntity("crew")?.players?.[id]
    const name = player?.name ?? "HACKER"
    if (player && SLOT_COLS[player.slot] !== undefined) {
      addBurst(entity, SLOT_COLS[player.slot], TURRET_ROW, "#ff4d6d", 12)
    }
    entity.feed = frozen ? `${name} got RATE LIMITED` : `a bot hit ${name}`
  },

  phaseChange(entity, { phase }) {
    entity.shake = Math.max(entity.shake, 1.5)
    entity.quotePhase = phase
    if (phase === 2) {
      entity.banner = {
        text: "FIREWALL BREACHED ▸ TARGET THE COOLING",
        color: "#ffb347",
        t: BANNER_DURATION,
      }
      entity.quote = { text: '"That firewall was load-bearing."', t: 0 }
      addBurst(entity, 50, 25.5, "#ffb347", 40)
    } else if (phase === 3) {
      entity.banner = {
        text: "OVERHEATING ▸ AI CORE EXPOSED",
        color: "#ff4d6d",
        t: BANNER_DURATION,
      }
      entity.quoteIndex = 0
      entity.quote = { text: QUOTES_CORE[0], t: 0 }
      addBurst(entity, 50, 14, "#ff4d6d", 40)
    }
  },

  battleStart(entity) {
    entity.banner = {
      text: "BREACH! ▸ TAKE DOWN THE FIREWALL",
      color: "#39ff88",
      t: BANNER_DURATION,
    }
    entity.shake = Math.max(entity.shake, 1)
    entity.quotePhase = 1
    entity.quoteIndex = 0
    entity.quote = { text: QUOTES[0], t: 0 }
    entity.feed = ""
  },

  roundEnd(entity, { result }) {
    entity.shake = Math.max(entity.shake, 3)
    const primary = result === "win" ? "#b388ff" : "#ff4d6d"
    addBurst(entity, 50, 14, primary, 80)
    addBurst(entity, 50, 14, "#f4fff8", 40)
  },

  lobbyEnter(entity) {
    entity.particles = []
    entity.shake = 0
    entity.banner = null
    entity.feed = ""
    entity.quotePhase = 1
    entity.quoteIndex = 0
    entity.quote = { text: QUOTES[0], t: 0 }
  },
}
