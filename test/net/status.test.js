import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { PALETTE } from "@/game/constants.js"
import { QUESTIONS } from "@/game/questions.js"
import { statusFor } from "@/net/status.js"

import { IDS, join, patch, startBattle } from "../game/helpers.js"

let game
beforeEach(() => {
  game = createGame(gameConfig)
})

const status = (id) => statusFor(game.state(), id)

describe("statusFor", () => {
  test("each field from a battle", () => {
    // given
    startBattle(game, 3)
    game
      .notify("damageDealt", { ownerId: IDS[1], amount: 5 })
      .notify("damageDealt", { ownerId: IDS[2], amount: 2 })
      .notify("playerHit", { id: IDS[2], frozen: true })
      .step()
    patch(game, "fx", { feed: "P1 deleted a bot" })
    // when
    const s = status(IDS[2])
    // then
    expect(s).toMatchObject({
      scene: "battle",
      phase: 1,
      name: "P2",
      slot: 5,
      color: PALETTE[5],
      conn: 0.7,
      dmg: 2,
      rank: 2,
      crew: 3,
      down: 0,
      fireReady: false,
      objective: "FIREWALL",
      feed: "P1 deleted a bot",
    })
    game.check(s.frozen > 2.8 && s.frozen <= 3, "frozen seconds left")
    game.check(
      Math.round(s.frozen * 10) / 10 === s.frozen,
      "frozen has one decimal",
    )
  })

  test("conn is rounded to 2 decimals", () => {
    startBattle(game, 1)
    game.notify("playerHit", { id: IDS[0], frozen: false }).step()
    game.advance(0.37)
    const { conn } = status(IDS[0])
    expect(conn).toBe(Math.round(conn * 100) / 100)
    game.check(conn > 0.7 && conn < 0.8, "conn is regenerating")
  })

  test("a fresh player is ready to fire", () => {
    startBattle(game, 1)
    const s = status(IDS[0])
    game.check(s.fireReady === true, "ready")
    game.check(s.frozen === 0 && s.down === 0, "no timers")
  })

  test("a down player is not ready and shows its countdown", () => {
    startBattle(game, 1)
    for (let i = 0; i < 4; i++)
      game.notify("playerHit", { id: IDS[0], frozen: false })
    game.step()
    const s = status(IDS[0])
    game.check(s.fireReady === false, "not ready")
    game.check(s.down > 4.8 && s.down <= 5, "down for 5 s")
  })

  test("rank: dmg descending, ties by lower slot, online only", () => {
    // slots: IDS[0]→0, IDS[1]→11, IDS[2]→5, IDS[3]→6
    startBattle(game, 4)
    game
      .notify("damageDealt", { ownerId: IDS[1], amount: 3 })
      .notify("damageDealt", { ownerId: IDS[2], amount: 3 })
      .notify("damageDealt", { ownerId: IDS[3], amount: 9 })
      .notify("playerLeave", { id: IDS[3] })
      .step()
    expect([0, 1, 2].map((i) => status(IDS[i]).rank)).toEqual([3, 2, 1])
    game.check(status(IDS[0]).crew === 3, "crew counts online players")
  })

  test("objective follows the phase and is null outside battle", () => {
    join(game, 1)
    game.check(status(IDS[0]).objective === null, "none in the lobby")
    game.check(status(IDS[0]).scene === "lobby", "lobby scene")
    game.notify("roundStart").step()
    game.check(status(IDS[0]).scene === "countdown", "countdown scene")
    game.advance(3.1)
    game.notify("phaseChange", { phase: 2 }).step()
    game.check(status(IDS[0]).objective === "COOLING", "phase 2")
    game.notify("phaseChange", { phase: 3 }).step()
    game.check(status(IDS[0]).objective === "AI CORE", "phase 3")
    game.check(status(IDS[0]).phase === 3, "phase field")
  })

  test("carries the countdown so the phone can show BREACH IN n", () => {
    join(game, 1)
    game.notify("roundStart").step()
    game.check(game.entity("game").state === "countdown", "the countdown runs")
    expect(status(IDS[0]).timer).toBeGreaterThan(2)
    expect(status(IDS[0]).timer).toBeLessThanOrEqual(3)
  })

  test("lists the target buttons and what the turret is shooting", () => {
    startBattle(game, 1) // slot 0, far left
    patch(game, "game", { phase: 2 })
    expect(status(IDS[0])).toMatchObject({
      choices: ["cool0", "cool1", "defend"],
      choice: "auto",
      target: "cool0",
    })
    game.notify("turretTarget", { id: IDS[0], target: "cool1" }).step()
    expect(status(IDS[0])).toMatchObject({ choice: "cool1", target: "cool1" })
  })

  test("no target buttons outside battle", () => {
    join(game, 1)
    expect(status(IDS[0]).choices).toEqual([])
  })

  test("unknown id is null", () => {
    join(game, 1)
    expect(status(IDS[9])).toBeNull()
    expect(statusFor({}, IDS[0])).toBeNull()
  })

  test("size under 800 bytes, even with the longest question up", () => {
    startBattle(game, 12)
    game.notify("playerJoin", { id: IDS[0], name: "ABCDEFGHIJ" }).step()
    game.notify("playerHit", { id: IDS[0], frozen: true }).step()
    patch(game, "fx", { feed: "ABCDEFGHIJ got RATE LIMITED" })
    const longest = QUESTIONS.reduce((a, b) =>
      JSON.stringify(a).length > JSON.stringify(b).length ? a : b,
    )
    const crew = game.entity("crew")
    patch(game, "crew", {
      players: {
        ...crew.players,
        [IDS[0]]: { ...crew.players[IDS[0]], quiz: { q: longest.id, lock: 1 } },
      },
    })
    const size = JSON.stringify(status(IDS[0])).length
    game.check(status(IDS[0]).quiz?.q === longest.id, "the question is in")
    game.check(size < 800, `status is ${size} bytes`)
  })
})
