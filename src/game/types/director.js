// The round: lobby → countdown → battle ⇄ breach → win/lose → (host) lobby. The game
// entity holds the scene in `state`, the TRAINING RUN bar in `training` and the boss
// phase in `phase`. A breach pauses the battle between phases (see quiz.js); the
// win/lose leaderboard stays up until the host presses Space or Enter.

import { fsm } from "@inglorious/store/fsm"

import { TIMING, TRAINING } from "../constants.js"

const hasOnlinePlayer = (crew) =>
  Object.values(crew?.players ?? {}).some((p) => p.offline === null)

function enterLobby(entity, api) {
  entity.state = "lobby"
  entity.timer = 0
  entity.training = TRAINING.start
  entity.phase = 1
  api.notify("lobbyEnter")
}

// `timer` counts up here: seconds since the result, for the end screen's animation.
const showResult = {
  update(entity, dt) {
    entity.timer += dt
  },
  roundStart(entity, _, api) {
    enterLobby(entity, api)
  },
}

export const Game = [
  fsm({
    lobby: {
      roundStart(entity, _, api) {
        if (!hasOnlinePlayer(api.getEntity("crew"))) return
        entity.state = "countdown"
        entity.timer = TIMING.countdown
      },
    },

    countdown: {
      update(entity, dt, api) {
        entity.timer = Math.max(0, entity.timer - dt)
        if (entity.timer > 0) return
        entity.state = "battle"
        entity.phase = 1
        entity.training = TRAINING.start
        api.notify("battleStart")
      },
    },

    battle: {
      update(entity, dt, api) {
        const rate = entity.phase === 3 ? TRAINING.rateCore : TRAINING.rate
        entity.training = Math.min(1, entity.training + rate * dt)
        if (entity.training >= 1) api.notify("roundEnd", { result: "lose" })
      },
      phaseChange(entity, { phase } = {}) {
        if ([1, 2, 3].includes(phase)) entity.phase = phase
      },
      breachStart(entity) {
        entity.state = "breach"
      },
      roundEnd(entity, { result } = {}) {
        if (result !== "win" && result !== "lose") return
        entity.state = result
        entity.timer = 0
      },
    },

    // Bots, shots and the TRAINING RUN bar all hold still while the crew answers.
    breach: {
      breachEnd(entity) {
        entity.state = "battle"
      },
    },

    win: showResult,
    lose: showResult,
  }),
]
