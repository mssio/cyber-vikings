import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { statusFor } from "@/net/status.js"

import { IDS, join } from "./game/helpers.js"

let game
beforeEach(() => {
  game = createGame(gameConfig)
})

test("a full round never gets stuck and every phone sees its end", () => {
  // given
  join(game, 4)
  game.notify("roundStart").advance(4)
  game.check(game.entity("game").state === "battle", "the battle has begun")
  // when
  IDS.slice(0, 4).forEach((id) => {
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

test("a crew that holds fire on auto targets wins, but not instantly", () => {
  // given
  join(game, 4)
  game.notify("roundStart").advance(4)
  // when
  IDS.slice(0, 4).forEach((id) => game.notify("turretFire", { id, on: true }))
  let seconds = 0
  while (game.entity("game").state === "battle" && seconds < 240) {
    game.advance(1)
    seconds += 1
  }
  // then
  game.check(game.entity("game").state === "win", "the crew wins")
  game.check(seconds >= 90, "a round lasts at least 90 s")
  game.check(game.entity("game").training < 0.9, "with some margin left")
})
