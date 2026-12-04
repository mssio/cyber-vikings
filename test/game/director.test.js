import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { TRAINING } from "@/game/constants.js"

import {
  events,
  IDS,
  join,
  patch,
  recordingConfig,
  startBattle,
} from "./helpers.js"

let game
beforeEach(() => {
  game = createGame(recordingConfig(gameConfig))
})

const director = () => game.entity("game")

const win = () => {
  game.notify("phaseChange", { phase: 3 }).step()
  patch(game, "boss", { hp: { ...game.entity("boss").hp, core: 1 } })
  return game
    .notify("shotHit", { target: "core", ownerId: IDS[0], col: 50, row: 14 })
    .step()
}

describe("lobby", () => {
  test("roundStart with no players stays in lobby", () => {
    game.notify("roundStart").step()
    game.check(director().state === "lobby", "nobody to play with")
  })

  test("roundStart with only offline players stays in lobby", () => {
    join(game, 2)
    game
      .notify("playerLeave", { id: IDS[0] })
      .notify("playerLeave", { id: IDS[1] })
    game.notify("roundStart").step()
    game.check(director().state === "lobby", "offline players don't count")
  })

  test("Space starts the round", () => {
    join(game, 1)
    game.press("Space")
    game.check(director().state === "countdown", "the host's key starts it")
  })
})

describe("countdown", () => {
  test("countdown lasts 3 s then battle", () => {
    // given
    join(game, 2)
    // when
    game.notify("roundStart").step()
    // then
    game.check(director().state === "countdown", "counting down")
    game.advance(2.8)
    game.check(director().state === "countdown", "still counting at 2.8 s")
    game.advance(0.3)
    const d = director()
    game.check(d.state === "battle", "battle after 3 s")
    game.check(d.phase === 1, "phase 1")
    game.check(d.training > 0.1 && d.training < 0.101, "training starts at 0.1")
    game.check(events(game, "battleStart").length === 1, "battleStart once")
  })

  test("roundStart during countdown or battle changes nothing", () => {
    startBattle(game, 1)
    game.notify("roundStart").step()
    game.check(director().state === "battle", "the battle goes on")
    game.check(events(game, "battleStart").length === 1, "no restart")
  })
})

describe("battle", () => {
  test("training reaches 1 → lose", () => {
    // given
    startBattle(game, 1)
    // when
    game.advance(178)
    game.check(director().state === "battle", "still fighting at ~178 s")
    for (let i = 0; i < 300 && director().state === "battle"; i++) game.step()
    // then
    game.check(director().state === "lose", "training finished")
    game.check(director().training === 1, "the bar is full")
    expect(events(game, "roundEnd")).toEqual([{ result: "lose" }])
    game.advance(60)
    game.check(director().state === "lose", "the leaderboard stays up")
  })

  test("empty crew still loses on training", () => {
    startBattle(game, 2)
    game
      .notify("playerLeave", { id: IDS[0] })
      .notify("playerLeave", { id: IDS[1] })
    game.advance(185)
    game.check(director().state === "lose", "an empty crew loses")
    game.advance(30)
    game.check(director().state === "lose", "and stays on the leaderboard")
  })

  test("phaseChange sets the phase", () => {
    startBattle(game, 1)
    game.notify("phaseChange", { phase: 2 }).step()
    game.check(director().phase === 2, "phase 2")
  })

  test("phase 3 training is faster", () => {
    startBattle(game, 1)
    const before = director().training
    game.advance(10)
    const slow = director().training - before
    game.notify("phaseChange", { phase: 3 }).step()
    const mid = director().training
    game.advance(10)
    const fast = director().training - mid
    expect(slow).toBeCloseTo(TRAINING.rate * 10, 2)
    expect(fast).toBeCloseTo(TRAINING.rateCore * 10, 2)
  })

  test("core destroyed → win", () => {
    startBattle(game, 1)
    win()
    game.check(director().state === "win", "the crew wins")
  })

  test("only the first result counts", () => {
    startBattle(game, 1)
    game
      .notify("roundEnd", { result: "win" })
      .notify("roundEnd", { result: "lose" })
      .step()
    game.check(director().state === "win", "win sticks")
  })
})

describe("result", () => {
  test("the result never moves on by itself", () => {
    startBattle(game, 1)
    win()
    game.advance(120)
    game.check(director().state === "win", "the leaderboard is still up")
    game.check(events(game, "lobbyEnter").length === 0, "no auto lobby")
    game.check(events(game, "battleStart").length === 1, "no auto retry")
  })

  test("roundStart on the result goes back to the lobby, crew kept", () => {
    // given
    startBattle(game, 2)
    win()
    game.advance(20)
    // when
    game.notify("roundStart").step()
    // then
    const d = director()
    game.check(d.state === "lobby", "back in the lobby")
    game.check(d.training === TRAINING.start && d.phase === 1, "reset")
    game.check(events(game, "lobbyEnter").length === 1, "lobbyEnter once")
    game.check(
      Object.keys(game.entity("crew").players).length === 2,
      "players stay connected",
    )
  })

  test("Space in win skips to lobby", () => {
    startBattle(game, 1)
    win()
    game.press("Space")
    game.check(director().state === "lobby", "the host skips the result")
    game.check(events(game, "lobbyEnter").length === 1, "lobbyEnter once")
  })

  test("a new round can start after the lobby", () => {
    startBattle(game, 1)
    win()
    game.notify("roundStart").step() // the host leaves the leaderboard
    game.notify("roundStart").step() // and starts the next raid
    game.advance(3.1)
    game.check(director().state === "battle", "a second round")
    game.check(
      game.entity("boss").hp.core === game.entity("boss").max.core,
      "fresh boss",
    )
  })
})
