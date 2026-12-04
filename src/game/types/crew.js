// The hacker crew: who is playing, which turret is theirs, and what state it is in.
// Players are keyed by their phone's id. A disconnected player stays (offline) for
// TIMING.reserve seconds so a phone that comes back gets the same turret.

import {
  AIM,
  BOT,
  CONN,
  MAX_PLAYERS,
  PALETTE,
  SHOT,
  SLOT_ORDER,
  TIMING,
} from "../constants.js"

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const tick = (value, dt) => Math.max(0, value - dt)

function freeSlot(players) {
  const taken = new Set(Object.values(players).map((p) => p.slot))
  return SLOT_ORDER.find((slot) => !taken.has(slot))
}

function createPlayer(id, name, slot) {
  return {
    id,
    name,
    slot,
    color: PALETTE[slot],
    conn: 1,
    dmg: 0,
    frozen: 0,
    down: 0,
    aim: Math.PI / 2,
    firing: false,
    cooldown: 0,
    offline: null,
  }
}

export const Crew = {
  playerJoin(entity, { id, name } = {}) {
    if (typeof id !== "string") return
    const known = entity.players[id]
    if (known) {
      known.name = name ?? known.name
      known.offline = null
      return
    }
    if (Object.keys(entity.players).length >= MAX_PLAYERS) return
    const slot = freeSlot(entity.players)
    if (slot === undefined) return
    entity.players[id] = createPlayer(id, name, slot)
  },

  playerLeave(entity, { id } = {}) {
    const player = entity.players[id]
    if (!player) return
    player.offline = 0
    player.firing = false
  },

  turretAim(entity, { id, angle } = {}) {
    const player = entity.players[id]
    if (!player || !Number.isFinite(angle)) return
    player.aim = clamp(angle, AIM.min, AIM.max)
  },

  turretFire(entity, { id, on } = {}) {
    const player = entity.players[id]
    if (!player || player.offline !== null) return
    player.firing = Boolean(on)
  },

  playerFired(entity, { id } = {}) {
    const player = entity.players[id]
    if (player) player.cooldown = SHOT.cooldown
  },

  playerHit(entity, { id, frozen } = {}) {
    const player = entity.players[id]
    if (!player) return
    const wasUp = player.conn > 0
    player.conn = Math.max(0, player.conn - BOT.connLoss)
    if (frozen) player.frozen = BOT.freeze
    if (wasUp && player.conn === 0) player.down = CONN.downTime
  },

  damageDealt(entity, { ownerId, amount } = {}) {
    const player = entity.players[ownerId]
    if (player && Number.isFinite(amount)) player.dmg += amount
  },

  battleStart(entity) {
    for (const player of Object.values(entity.players)) {
      player.dmg = 0
      player.conn = 1
      player.frozen = 0
      player.down = 0
      player.cooldown = 0
      player.firing = false
    }
  },

  update(entity, dt) {
    for (const [id, player] of Object.entries(entity.players)) {
      if (player.offline !== null) {
        player.offline += dt
        if (player.offline >= TIMING.reserve) {
          delete entity.players[id]
          continue
        }
      }

      player.cooldown = tick(player.cooldown, dt)
      player.frozen = tick(player.frozen, dt)

      if (player.down > 0) {
        player.down = tick(player.down, dt)
        if (player.down === 0) player.conn = CONN.downRestore
      } else {
        player.conn = Math.min(1, player.conn + CONN.regen * dt)
      }
    }
  },
}
