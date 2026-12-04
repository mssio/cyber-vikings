// The hacker crew: who is playing, which turret is theirs, and what state it is in.
// Players are keyed by their phone's id. A disconnected player stays (offline) for
// TIMING.reserve seconds so a phone that comes back gets the same turret.

import {
  BOT,
  CONN,
  MAX_PLAYERS,
  PALETTE,
  QUIZ,
  SHOT,
  SLOT_ORDER,
  TIMING,
} from "../constants.js"
import { choicesFor, resolveTarget } from "../geometry.js"
import { pickQuestion, questionById } from "../questions.js"

const tick = (value, dt) => Math.max(0, value - dt)

// A rate-limited player gets a CLI question; answering it right lifts the freeze.
function askQuestion(player, api) {
  const question = pickQuestion(player.quiz?.q)
  player.quiz = { q: question.id, lock: 0 }
  api.notify("questionAsked", { q: question.id })
}

// What a phone may pick right now: nothing outside a battle, and only live targets.
function availableChoices(api) {
  const game = api.getEntity("game")
  const boss = api.getEntity("boss")
  if (game?.state !== "battle" || !boss) return []
  return choicesFor(game.phase, boss)
}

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
    frozen: false, // rate-limited: true until the player answers a question right
    down: 0,
    aim: Math.PI / 2, // where the turret points, worked out from `target`
    target: "auto", // what the phone picked: "auto" or one of TARGET_CHOICES
    firing: false,
    cooldown: 0,
    offline: null,
    cli: 0, // points from right answers
    correct: 0, // right answers this round
    quiz: null, // { q, lock } while rate-limited: the one question to revive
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

  turretTarget(entity, { id, target } = {}, api) {
    const player = entity.players[id]
    if (!player || !availableChoices(api).includes(target)) return
    player.target = target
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

  playerHit(entity, { id, frozen } = {}, api) {
    const player = entity.players[id]
    if (!player) return
    const wasUp = player.conn > 0
    player.conn = Math.max(0, player.conn - BOT.connLoss)
    if (frozen && !player.frozen) {
      player.frozen = true
      askQuestion(player, api)
    }
    if (wasUp && player.conn === 0) player.down = CONN.downTime
  },

  // A rate-limited player's answer. Breach answers are the quiz entity's.
  playerAnswer(entity, { id, q, choice } = {}, api) {
    if (api.getEntity("game")?.state !== "battle") return
    const player = entity.players[id]
    const quiz = player?.quiz
    if (!quiz || quiz.q !== q || quiz.lock > 0 || !player.frozen) return
    if (choice === questionById(q)?.answer) {
      player.frozen = false
      player.quiz = null
      player.cli += QUIZ.recoverPoints
      player.correct += 1
    } else {
      quiz.lock = QUIZ.lock // read the right answer, then back in the fight
    }
  },

  cliScored(entity, { id, points, correct } = {}) {
    const player = entity.players[id]
    if (!player || !Number.isFinite(points)) return
    player.cli += points
    if (correct) player.correct += 1
  },

  damageDealt(entity, { ownerId, amount } = {}) {
    const player = entity.players[ownerId]
    if (player && Number.isFinite(amount)) player.dmg += amount
  },

  battleStart(entity) {
    for (const player of Object.values(entity.players)) {
      player.dmg = 0
      player.conn = 1
      player.frozen = false
      player.down = 0
      player.cooldown = 0
      player.firing = false
      player.target = "auto"
      player.cli = 0
      player.correct = 0
      player.quiz = null
    }
  },

  update(entity, dt, api) {
    const game = api.getEntity("game")
    const world = {
      phase: game?.phase ?? 1,
      boss: api.getEntity("boss"),
      bots: api.getEntity("combat")?.bots ?? [],
    }
    const choices = game?.state === "battle" ? availableChoices(api) : null
    const paused = game?.state === "breach"

    for (const [id, player] of Object.entries(entity.players)) {
      if (player.offline !== null) {
        player.offline += dt
        if (player.offline >= TIMING.reserve) {
          delete entity.players[id]
          continue
        }
      }

      // A picked target that fell (or whose phase ended) hands over to auto,
      // which moves on to whatever is still standing.
      if (
        choices &&
        player.target !== "auto" &&
        !choices.includes(player.target)
      ) {
        player.target = "auto"
      }

      const aim = resolveTarget(player, world)
      if (aim) player.aim = aim.angle

      player.cooldown = tick(player.cooldown, dt)
      // A breach pauses the battle, so quiz lockouts and outages wait too.
      if (paused) continue
      if (player.quiz?.lock > 0) {
        player.quiz.lock = tick(player.quiz.lock, dt)
        if (player.quiz.lock === 0) {
          player.frozen = false
          player.quiz = null
        }
      }

      if (player.down > 0) {
        player.down = tick(player.down, dt)
        if (player.down === 0) player.conn = CONN.downRestore
      } else {
        player.conn = Math.min(1, player.conn + CONN.regen * dt)
      }
    }
  },
}
