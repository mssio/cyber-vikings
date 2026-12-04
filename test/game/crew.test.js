import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { PALETTE, SHOT } from "@/game/constants.js"
import { resolveTarget } from "@/game/geometry.js"

import { IDS, join, patch, player } from "./helpers.js"

let game
beforeEach(() => {
  game = createGame(gameConfig)
})

const crewSize = () => Object.keys(game.entity("crew").players).length

describe("joining", () => {
  test("first join gets slot 0 and PALETTE[0]", () => {
    // when
    join(game, 1)
    // then
    const p = player(game, IDS[0])
    game.check(p.slot === 0, "the first player takes slot 0")
    game.check(p.color === PALETTE[0], "the first player has slot 0's color")
    game.check(p.name === "P0", "the player keeps its name")
    game.check(p.conn === 1 && p.dmg === 0, "a new player is fresh")
    game.check(p.offline === null, "a new player is online")
  })

  test("joins follow SLOT_ORDER", () => {
    // when
    join(game, 5)
    // then
    const slots = IDS.slice(0, 5).map((id) => player(game, id).slot)
    expect(slots).toEqual([0, 11, 5, 6, 2])
    IDS.slice(0, 5).forEach((id) => {
      const p = player(game, id)
      game.check(p.color === PALETTE[p.slot], "each color matches its slot")
    })
  })

  test("13th join is ignored", () => {
    // given
    join(game, 12)
    // when
    game.notify("playerJoin", { id: IDS[12], name: "LATE" }).step()
    // then
    game.check(crewSize() === 12, "the crew stays at 12")
    game.check(player(game, IDS[12]) === undefined, "the 13th has no turret")
  })

  test("rejoin with a known id while online renames only", () => {
    // given
    join(game, 3)
    game.notify("damageDealt", { ownerId: IDS[1], amount: 4 }).step()
    // when
    game.notify("playerJoin", { id: IDS[1], name: "NEO" }).step()
    // then
    const p = player(game, IDS[1])
    game.check(p.name === "NEO", "the name changes")
    game.check(p.slot === 11 && p.dmg === 4, "slot and damage are kept")
    game.check(crewSize() === 3, "no new player is added")
  })
})

describe("leaving", () => {
  test("leave marks offline, slot kept", () => {
    // given
    join(game, 2)
    // when
    game.notify("playerLeave", { id: IDS[0] }).step()
    game.advance(59)
    // then
    const p = player(game, IDS[0])
    game.check(p !== undefined, "the player is still reserved")
    game.check(p.offline > 58 && p.offline < 60, "offline ages in seconds")
    game.check(p.slot === 0, "the slot is kept")
  })

  test("slot freed after 60 s offline", () => {
    // given
    join(game, 2)
    game.notify("playerLeave", { id: IDS[0] }).step()
    // when
    game.advance(61)
    // then
    game.check(player(game, IDS[0]) === undefined, "the player is gone")
    game.notify("playerJoin", { id: IDS[5], name: "NEW" }).step()
    game.check(player(game, IDS[5]).slot === 0, "a new join takes the slot")
  })

  test("reconnect within 60 s keeps slot and dmg", () => {
    // given
    join(game, 3)
    game.notify("damageDealt", { ownerId: IDS[2], amount: 7 }).step()
    game.notify("playerLeave", { id: IDS[2] }).step()
    game.advance(30)
    // when
    game.notify("playerJoin", { id: IDS[2], name: "P2" }).step()
    // then
    const p = player(game, IDS[2])
    game.check(p.slot === 5, "the same turret")
    game.check(p.dmg === 7, "damage is kept")
    game.check(p.offline === null, "back online")
  })

  test("a reserved slot is not handed to a newcomer", () => {
    // given
    join(game, 1)
    game.notify("playerLeave", { id: IDS[0] }).step()
    // when
    game.notify("playerJoin", { id: IDS[1], name: "NEW" }).step()
    // then
    game.check(player(game, IDS[1]).slot === 11, "the newcomer skips slot 0")
  })

  test("leaving stops firing", () => {
    join(game, 1)
    game.notify("turretFire", { id: IDS[0], on: true }).step()
    game.notify("playerLeave", { id: IDS[0] }).step()
    game.check(
      player(game, IDS[0]).firing === false,
      "an offline turret holds fire",
    )
  })
})

describe("aim and fire", () => {
  test("turretTarget keeps a valid choice and ignores junk", () => {
    join(game, 1)
    game.notify("battleStart").step()
    patch(game, "game", { state: "battle", phase: 1 })
    game.notify("turretTarget", { id: IDS[0], target: "defend" }).step()
    game.check(player(game, IDS[0]).target === "defend", "defend is kept")
    game.notify("turretTarget", { id: IDS[0], target: "__proto__" }).step()
    game.check(player(game, IDS[0]).target === "defend", "junk is ignored")
  })

  test("a target that is not available cannot be picked", () => {
    join(game, 1)
    game.notify("turretTarget", { id: IDS[0], target: "defend" }).step()
    game.check(player(game, IDS[0]).target === "auto", "nothing before battle")
    game.notify("battleStart").step()
    patch(game, "game", { state: "battle", phase: 1 })
    game.notify("turretTarget", { id: IDS[0], target: "core" }).step()
    game.check(player(game, IDS[0]).target === "auto", "core is not up yet")
    patch(game, "game", { phase: 2 })
    patch(game, "boss", { hp: { ...game.entity("boss").hp, cool0: 0 } })
    game.notify("turretTarget", { id: IDS[0], target: "cool0" }).step()
    game.check(player(game, IDS[0]).target === "auto", "a fallen tower is out")
  })

  test("a picked target that falls moves the turret to what is left", () => {
    join(game, 1) // slot 0, far left: auto would pick cool0 first
    game.notify("battleStart").step()
    patch(game, "game", { state: "battle", phase: 2 })
    game.notify("turretTarget", { id: IDS[0], target: "cool0" }).step()
    game.check(player(game, IDS[0]).target === "cool0", "cool0 is picked")
    // when
    patch(game, "boss", { hp: { ...game.entity("boss").hp, cool0: 0 } })
    game.step()
    // then
    game.check(player(game, IDS[0]).target === "auto", "the pick hands over")
    const aim = resolveTarget(player(game, IDS[0]), {
      phase: 2,
      boss: game.entity("boss"),
    })
    game.check(aim.target === "cool1", "and the turret moves to cool1")
  })

  test("a picked target from an ended phase moves on to the next one", () => {
    join(game, 1)
    game.notify("battleStart").step()
    patch(game, "game", { state: "battle", phase: 1 })
    game.notify("turretTarget", { id: IDS[0], target: "firewall" }).step()
    patch(game, "game", { phase: 2 })
    game.step()
    game.check(player(game, IDS[0]).target === "auto", "the pick is dropped")
  })

  test("the turret turns toward its target", () => {
    join(game, 1) // slot 0, far left
    game.notify("battleStart").step()
    patch(game, "game", { state: "battle", phase: 2 })
    game.notify("turretTarget", { id: IDS[0], target: "cool1" }).step(2)
    const { aim } = player(game, IDS[0])
    game.check(aim > 0 && aim < Math.PI / 2, "it points up and to the right")
  })

  test("a new battle resets the choice to auto", () => {
    join(game, 1)
    game.notify("battleStart").step()
    patch(game, "game", { state: "battle", phase: 1 })
    game.notify("turretTarget", { id: IDS[0], target: "defend" }).step()
    game.notify("battleStart").step()
    game.check(player(game, IDS[0]).target === "auto", "back to auto")
  })

  test("turretFire sets firing", () => {
    join(game, 1)
    game.notify("turretFire", { id: IDS[0], on: true }).step()
    game.check(player(game, IDS[0]).firing === true, "pressing fires")
    game.notify("turretFire", { id: IDS[0], on: false }).step()
    game.check(player(game, IDS[0]).firing === false, "releasing stops")
  })

  test("events for unknown players are ignored", () => {
    join(game, 1)
    game
      .notify("turretAim", { id: IDS[9], angle: 1 })
      .notify("turretFire", { id: IDS[9], on: true })
      .notify("playerHit", { id: IDS[9], frozen: true })
      .notify("playerLeave", { id: IDS[9] })
      .step()
    game.check(crewSize() === 1, "no player is created")
  })

  test("playerFired sets the cooldown, which runs out", () => {
    join(game, 1)
    game.notify("playerFired", { id: IDS[0] })
    game.step()
    const { cooldown } = player(game, IDS[0])
    game.check(cooldown > 0 && cooldown <= SHOT.cooldown, "cooldown is set")
    game.advance(SHOT.cooldown)
    game.check(player(game, IDS[0]).cooldown === 0, "cooldown runs out")
  })
})

describe("connection", () => {
  test("playerHit {frozen:true} freezes 3 s and costs 0.3 conn", () => {
    // given
    join(game, 1)
    // when
    game.notify("playerHit", { id: IDS[0], frozen: true }).step()
    // then
    const p = player(game, IDS[0])
    expect(p.conn).toBeCloseTo(0.7, 2)
    game.check(p.frozen > 2.9 && p.frozen <= 3, "frozen for 3 s")
    game.advance(2.8)
    game.check(player(game, IDS[0]).frozen > 0, "still frozen before 3 s")
    game.advance(0.3)
    game.check(player(game, IDS[0]).frozen === 0, "thawed after 3 s")
  })

  test("playerHit {frozen:false} only costs conn", () => {
    join(game, 1)
    game.notify("playerHit", { id: IDS[0], frozen: false }).step()
    game.check(player(game, IDS[0]).frozen === 0, "not frozen")
    expect(player(game, IDS[0]).conn).toBeCloseTo(0.7, 2)
  })

  test("conn regenerates 0.06/s up to 1", () => {
    // given
    join(game, 1)
    game.notify("playerHit", { id: IDS[0], frozen: false }).step()
    // when
    game.advance(1)
    // then
    expect(player(game, IDS[0]).conn).toBeCloseTo(0.76, 2)
    game.advance(10)
    game.check(player(game, IDS[0]).conn === 1, "conn tops out at 1")
  })

  test("conn hitting 0 → down 5 s then conn 0.5", () => {
    // given
    join(game, 1)
    // when
    for (let i = 0; i < 4; i++)
      game.notify("playerHit", { id: IDS[0], frozen: false })
    game.step()
    // then
    let p = player(game, IDS[0])
    game.check(p.conn === 0, "conn bottoms out at 0")
    game.check(p.down > 4.9 && p.down <= 5, "down for 5 s")
    game.advance(4.8)
    p = player(game, IDS[0])
    game.check(p.down > 0 && p.conn === 0, "no regen while down")
    game.advance(0.3)
    p = player(game, IDS[0])
    game.check(p.down === 0, "back up after 5 s")
    expect(p.conn).toBeGreaterThanOrEqual(0.5)
    expect(p.conn).toBeLessThan(0.52)
  })
})

describe("scoring and rounds", () => {
  test("damageDealt adds to the shooter only", () => {
    join(game, 2)
    game.notify("damageDealt", { ownerId: IDS[1], amount: 1 })
    game.notify("damageDealt", { ownerId: IDS[1], amount: 1 }).step()
    game.check(player(game, IDS[1]).dmg === 2, "the shooter is credited")
    game.check(player(game, IDS[0]).dmg === 0, "others are not")
  })

  test("battleStart resets every player", () => {
    // given
    join(game, 2)
    game
      .notify("damageDealt", { ownerId: IDS[0], amount: 9 })
      .notify("playerHit", { id: IDS[0], frozen: true })
      .notify("turretFire", { id: IDS[0], on: true })
      .step()
    // when
    game.notify("battleStart").step()
    // then
    const p = player(game, IDS[0])
    game.check(p.dmg === 0, "damage reset")
    game.check(p.conn === 1, "conn reset")
    game.check(p.frozen === 0 && p.down === 0, "no freeze or down")
    game.check(p.firing === false, "not firing")
    game.check(p.slot === 0, "slot kept")
  })
})
