// Everything that flies: the crew's shots and OMNIMIND-9's bots. Combat reads the crew
// and the boss and tells them what happened; it never writes to them.

import { BOT, GRID, PORT_COLS, PORT_ROW, SLOT_COLS } from "../constants.js"
import {
  aimVector,
  regionAt,
  resolveTarget,
  turretOrigin,
} from "../geometry.js"

const SUB_STEP = 0.5 // cells: thinner than the 2-row firewall, so nothing tunnels
const TOP_ROW = 4 // the header starts above this
const BOT_REACH = { col: 2, row: 0.6 } // "<bot>" is 5 cells wide

const pick = (list) => list[Math.floor(Math.random() * list.length)]

const onlinePlayers = (crew) =>
  Object.values(crew?.players ?? {}).filter((p) => p.offline === null)

const canFire = (p) =>
  p.firing && p.cooldown <= 0 && p.frozen <= 0 && p.down <= 0

const spawnInterval = (phase, online) =>
  (BOT.spawn[phase] ?? BOT.spawn[1]) / (1 + 0.1 * (Math.max(1, online) - 1))

const offGrid = (col, row) =>
  col < 0 || col >= GRID.cols || row >= GRID.rows || row < TOP_ROW

function clear(entity) {
  entity.shots = []
  entity.bots = []
}

function fireShots(entity, players, world, api) {
  for (const p of players) {
    if (!canFire(p)) continue
    const aim = resolveTarget(p, world)
    if (!aim) continue
    const { col, row } = turretOrigin(p.slot)
    const { dc, dr } = aimVector(aim.angle)
    entity.shots.push({
      id: entity.nextId++,
      ownerId: p.id,
      col,
      row,
      dc,
      dr,
      color: p.color,
      target: aim.target, // the only thing this shot can hit
    })
    entity.fired += 1
    api.notify("playerFired", { id: p.id })
  }
}

// Walks a shot along its path; returns true when the shot is spent. A shot only
// meets what it was fired at: aimed shots fly over the building and past bots,
// defend shots fly past the datacenter.
function moveShot(entity, shot, dt, boss, api) {
  const distance = Math.hypot(shot.dc, shot.dr) * dt
  const steps = Math.max(1, Math.ceil(distance / SUB_STEP))
  const stepCol = (shot.dc * dt) / steps
  const stepRow = (shot.dr * dt) / steps

  for (let i = 0; i < steps; i++) {
    shot.col += stepCol
    shot.row += stepRow
    const { col, row, ownerId } = shot

    if (offGrid(col, row)) return true

    if (shot.target !== "bot") {
      if (regionAt(col, row, boss) === shot.target) {
        api.notify("shotHit", { target: shot.target, ownerId, col, row })
        return true
      }
      continue
    }

    const botIndex = entity.bots.findIndex(
      (bot) =>
        Math.abs(bot.col - col) <= BOT_REACH.col &&
        Math.abs(bot.row - row) <= BOT_REACH.row,
    )
    if (botIndex >= 0) {
      const [bot] = entity.bots.splice(botIndex, 1)
      api.notify("botDestroyed", {
        id: bot.id,
        col: bot.col,
        row: bot.row,
        ownerId,
      })
      return true
    }
  }
  return false
}

function moveShots(entity, dt, boss, api) {
  for (let i = entity.shots.length - 1; i >= 0; i--) {
    if (moveShot(entity, entity.shots[i], dt, boss, api)) {
      entity.shots.splice(i, 1)
    }
  }
}

function spawnBots(entity, dt, phase, players) {
  entity.botTimer -= dt
  if (entity.botTimer > 0) return
  entity.botTimer += spawnInterval(phase, players.length)
  if (!players.length) return
  entity.bots.push({
    id: entity.nextId++,
    col: pick(PORT_COLS),
    row: PORT_ROW,
    targetSlot: pick(players).slot,
  })
}

function moveBots(entity, dt, players, api) {
  for (let i = entity.bots.length - 1; i >= 0; i--) {
    const bot = entity.bots[i]
    bot.row += BOT.speed * dt
    bot.col +=
      (SLOT_COLS[bot.targetSlot] - bot.col) * Math.min(1, BOT.steer * dt)
    if (bot.row < BOT.reachRow) continue

    entity.bots.splice(i, 1)
    const victim = players.find((p) => p.slot === bot.targetSlot)
    if (victim) {
      api.notify("playerHit", {
        id: victim.id,
        frozen: Math.random() < BOT.freezeChance,
      })
    }
  }
}

export const Combat = {
  battleStart(entity, _, api) {
    clear(entity)
    entity.fired = 0
    const online = onlinePlayers(api.getEntity("crew")).length
    entity.botTimer = spawnInterval(1, online)
  },

  roundEnd(entity) {
    clear(entity)
  },

  // A breach wipes the field: the next phase starts with no bots or stray shots.
  breachStart(entity) {
    clear(entity)
  },

  lobbyEnter(entity) {
    clear(entity)
  },

  update(entity, dt, api) {
    const game = api.getEntity("game")
    if (game?.state !== "battle") return

    const players = onlinePlayers(api.getEntity("crew"))
    const boss = api.getEntity("boss")

    fireShots(
      entity,
      players,
      { phase: game.phase, boss, bots: entity.bots },
      api,
    )
    moveShots(entity, dt, boss, api)
    spawnBots(entity, dt, game.phase, players)
    moveBots(entity, dt, players, api)
  },
}
