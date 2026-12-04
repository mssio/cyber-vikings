// OMNIMIND-9's hit points. Only the current phase's targets take damage: hitting
// anything else is armor. Clearing a phase's targets moves the battle on.

import { BASE_HP, hpScale, SHOT } from "../constants.js"

const FLASH = 0.12
const LAST_PHASE = 3
export const PHASE_TARGETS = {
  1: ["firewall"],
  2: ["cool0", "cool1"],
  3: ["core"],
}

const onlineCount = (crew) =>
  Object.values(crew?.players ?? {}).filter((p) => p.offline === null).length

function refill(entity, players) {
  for (const key of Object.keys(BASE_HP)) {
    entity.max[key] = Math.round(BASE_HP[key] * hpScale(players))
    entity.hp[key] = entity.max[key]
    entity.flash[key] = 0
  }
}

export const Boss = {
  battleStart(entity, _, api) {
    refill(entity, onlineCount(api.getEntity("crew")))
  },

  lobbyEnter(entity) {
    for (const key of Object.keys(BASE_HP)) {
      entity.hp[key] = entity.max[key]
      entity.flash[key] = 0
    }
  },

  shotHit(entity, { target, ownerId } = {}, api) {
    const game = api.getEntity("game")
    if (game?.state !== "battle") return
    const targets = PHASE_TARGETS[game.phase]
    if (!targets?.includes(target) || entity.hp[target] <= 0) return

    entity.hp[target] = Math.max(0, entity.hp[target] - SHOT.damage)
    entity.flash[target] = FLASH
    api.notify("damageDealt", { ownerId, amount: SHOT.damage })

    if (targets.some((key) => entity.hp[key] > 0)) return
    if (game.phase < LAST_PHASE) {
      api.notify("phaseChange", { phase: game.phase + 1 })
      api.notify("breachStart")
    } else {
      api.notify("roundEnd", { result: "win" })
    }
  },

  // The crew won a breach: the next objective starts already damaged.
  breachBonus(entity, { fraction } = {}, api) {
    const game = api.getEntity("game")
    if (!Number.isFinite(fraction) || fraction <= 0) return
    for (const key of PHASE_TARGETS[game?.phase] ?? []) {
      const cut = Math.round(entity.max[key] * fraction)
      entity.hp[key] = Math.max(1, entity.hp[key] - cut)
      entity.flash[key] = FLASH
    }
  },

  update(entity, dt) {
    for (const key of Object.keys(entity.flash)) {
      entity.flash[key] = Math.max(0, entity.flash[key] - dt)
    }
  },
}
