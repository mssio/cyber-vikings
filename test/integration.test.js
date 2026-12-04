import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { PHASE_SECONDS } from "@/game/constants.js"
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

test.each([1, 4, 8])(
  "%i players holding fire on auto clear each phase in PHASE_SECONDS when no bot gets through",
  (players) => {
    // given
    join(game, players)
    game.notify("roundStart").advance(4)
    // when
    IDS.slice(0, players).forEach((id) =>
      game.notify("turretFire", { id, on: true }),
    )
    const phaseTimes = { 1: 0, 2: 0, 3: 0 }
    const FRAMES = 6
    const STEP = FRAMES * 0.016 // the test helper steps 16 ms frames
    let elapsed = 0
    const fighting = () =>
      ["battle", "breach"].includes(game.entity("game").state)
    while (fighting() && elapsed < 300) {
      // Only battle time counts: a breach pauses the fight between phases.
      if (game.entity("game").state === "battle") {
        phaseTimes[game.entity("game").phase] += STEP
      }
      game.notify("patch", { id: "combat", bots: [] })
      game.step(FRAMES)
      elapsed += STEP
    }
    // then
    game.check(game.entity("game").state === "win", "the crew wins")
    for (const phase of [1, 2, 3]) {
      // PHASE_SECONDS of damage, plus each shot's flight and shots still in the air when a tower falls
      expect(phaseTimes[phase], `phase ${phase}`).toBeGreaterThanOrEqual(
        PHASE_SECONDS - 0.5,
      )
      expect(phaseTimes[phase], `phase ${phase}`).toBeLessThan(
        PHASE_SECONDS + 3,
      )
    }
  },
)
