import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { SLOT_COLS } from "@/game/constants.js"
import { statusFor } from "@/net/status.js"

import { IDS, join } from "./game/helpers.js"

let game
beforeEach(() => {
  game = createGame(gameConfig)
})

const aimAt = (id, col, row) => {
  const { slot } = game.entity("crew").players[id]
  // Cells are 15 × 26 px: convert the grid offset to screen space for the angle.
  const dx = (col - SLOT_COLS[slot]) * 15
  const dy = (32 - row) * 26
  game.notify("turretAim", { id, angle: Math.atan2(dy, dx) })
}

test("a full round never gets stuck and every phone sees its end", () => {
  // given
  join(game, 4)
  game.notify("roundStart").advance(4)
  game.check(game.entity("game").state === "battle", "the battle has begun")
  // when
  IDS.slice(0, 4).forEach((id) => {
    game.notify("turretAim", { id, angle: Math.PI / 2 })
    game.notify("turretFire", { id, on: true })
  })
  game.advance(240)
  // then
  const { state } = game.entity("game")
  game.check(["win", "lose", "lobby"].includes(state), "the round ended")
  for (const id of IDS.slice(0, 4)) {
    expect(statusFor(game.state(), id).scene).toBe(state)
  }
})

test("a crew that aims at each phase's target wins before training ends", () => {
  // given
  join(game, 4)
  game.notify("roundStart").advance(4)
  IDS.slice(0, 4).forEach((id) => game.notify("turretFire", { id, on: true }))
  // when: retarget once a second at whatever the current phase needs
  for (let second = 0; second < 200; second++) {
    const { state, phase } = game.entity("game")
    if (state !== "battle") break
    const { hp } = game.entity("boss")
    IDS.slice(0, 4).forEach((id, i) => {
      if (phase === 1) aimAt(id, 30 + i * 12, 25.5)
      else if (phase === 2) {
        // Each side shoots its own tower: the building blocks shots across.
        const left = SLOT_COLS[game.entity("crew").players[id].slot] < 50
        const near = left ? "cool0" : "cool1"
        const tower = hp[near] > 0 ? near : left ? "cool1" : "cool0"
        aimAt(id, tower === "cool0" ? 21 : 78, 12)
      } else aimAt(id, 50, 14)
    })
    game.advance(1)
  }
  // then
  game.check(game.entity("game").state === "win", "the crew wins")
  game.check(game.entity("game").training < 1, "before training completes")
})
