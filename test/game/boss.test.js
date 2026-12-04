import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { BASE_HP, hpScale, SHOT } from "@/game/constants.js"

import { events, IDS, join, patch, player, recordingConfig } from "./helpers.js"

let game
beforeEach(() => {
  game = createGame(recordingConfig(gameConfig))
})

const boss = () => game.entity("boss")
const hit = (target, ownerId = IDS[0]) =>
  game.notify("shotHit", { target, ownerId, col: 50, row: 20 }).step()

// A battle in the given phase without running the round flow.
const battleIn = (phase, players = 1) => {
  join(game, players)
  game.notify("battleStart").step()
  patch(game, "game", { state: "battle", phase })
}

describe("hp", () => {
  test("max scales with players at roundStart", () => {
    // given
    join(game, 4)
    // when
    game.notify("battleStart").step()
    // then
    // 4 players scale every part's base HP by 0.6 + 0.4 × 4 = 2.2
    expect(boss().max).toEqual({
      firewall: Math.round(BASE_HP.firewall * 2.2),
      cool0: Math.round(BASE_HP.cool0 * 2.2),
      cool1: Math.round(BASE_HP.cool1 * 2.2),
      core: Math.round(BASE_HP.core * 2.2),
    })
    expect(boss().hp).toEqual(boss().max)
  })

  test("max rounds and counts online players only", () => {
    join(game, 3)
    game.notify("playerLeave", { id: IDS[2] }).step()
    game.notify("battleStart").step()
    for (const key of Object.keys(BASE_HP)) {
      game.check(
        boss().max[key] === Math.round(BASE_HP[key] * hpScale(2)),
        `${key} scales with the 2 online players`,
      )
    }
  })
})

describe("damage gate", () => {
  test("phase 1 ignores core hits", () => {
    battleIn(1)
    hit("core")
    hit("cool0")
    hit("armor")
    game.check(boss().hp.core === boss().max.core, "the core is untouched")
    game.check(boss().hp.cool0 === boss().max.cool0, "towers are untouched")
    game.check(boss().flash.core === 0, "no flash on armored parts")
    game.check(events(game, "damageDealt").length === 0, "no damage dealt")
  })

  test("firewall hit reduces hp and flashes", () => {
    battleIn(1)
    hit("firewall")
    game.check(
      boss().hp.firewall === boss().max.firewall - SHOT.damage,
      "the firewall loses one shot of hp",
    )
    game.check(boss().flash.firewall > 0.1, "the firewall flashes")
    game.advance(0.2)
    game.check(boss().flash.firewall === 0, "the flash fades")
  })

  test("phase 2 hits towers but not the core", () => {
    battleIn(2)
    hit("cool0")
    hit("cool1")
    hit("core")
    hit("firewall")
    game.check(boss().hp.cool0 === boss().max.cool0 - 1, "tower 1 is hit")
    game.check(boss().hp.cool1 === boss().max.cool1 - 1, "tower 2 is hit")
    game.check(boss().hp.core === boss().max.core, "the core is locked")
  })

  test("no damage outside the battle", () => {
    join(game, 1)
    game.notify("battleStart").step()
    hit("firewall")
    game.check(boss().hp.firewall === boss().max.firewall, "lobby hits miss")
  })
})

describe("phases", () => {
  test("firewall at 0 → phaseChange 2", () => {
    battleIn(1)
    patch(game, "boss", { hp: { ...boss().hp, firewall: 2 } })
    hit("firewall")
    game.check(events(game, "phaseChange").length === 0, "not yet")
    hit("firewall")
    expect(events(game, "phaseChange")).toEqual([{ phase: 2 }])
    hit("firewall")
    game.check(boss().hp.firewall === 0, "hp never goes below 0")
    game.check(events(game, "phaseChange").length === 1, "announced once")
  })

  test("phase 2 needs both towers", () => {
    battleIn(2)
    patch(game, "boss", { hp: { ...boss().hp, cool0: 1, cool1: 1 } })
    hit("cool0")
    game.check(
      events(game, "phaseChange").length === 0,
      "one tower is not enough",
    )
    hit("cool0")
    game.check(
      events(game, "damageDealt").length === 1,
      "a dead tower absorbs nothing",
    )
    hit("cool1")
    expect(events(game, "phaseChange")).toEqual([{ phase: 3 }])
  })

  test("core at 0 → roundEnd win", () => {
    battleIn(3)
    patch(game, "boss", { hp: { ...boss().hp, core: 1 } })
    hit("core")
    expect(events(game, "roundEnd")).toEqual([{ result: "win" }])
    game.check(events(game, "phaseChange").length === 0, "no phase 4")
  })
})

describe("credit", () => {
  test("damageDealt credits the shooter", () => {
    battleIn(1, 2)
    hit("firewall", IDS[1])
    hit("firewall", IDS[1])
    hit("armor", IDS[1])
    hit("core", IDS[0])
    expect(events(game, "damageDealt")).toEqual([
      { ownerId: IDS[1], amount: SHOT.damage },
      { ownerId: IDS[1], amount: SHOT.damage },
    ])
    game.check(player(game, IDS[1]).dmg === 2, "+1 per counted hit")
    game.check(player(game, IDS[0]).dmg === 0, "+0 for armor")
  })
})
