import { createGame } from "@inglorious/engine/test.js"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import gameConfig from "@/game.ijs"
import {
  BOT,
  PALETTE,
  PORT_COLS,
  PORT_ROW,
  SLOT_COLS,
} from "@/game/constants.js"

import { events, IDS, join, patch, player, recordingConfig } from "./helpers.js"

let game
beforeEach(() => {
  game = createGame(recordingConfig(gameConfig))
})
afterEach(() => {
  vi.restoreAllMocks()
})

const combat = () => game.entity("combat")
const boss = () => game.entity("boss")
const SHOOTER = IDS[3] // the 4th join holds slot 6, at col 54

// A battle in the given phase without running the round flow, and no bots unless asked.
const battleIn = (phase, players = 4, { bots = false } = {}) => {
  join(game, players)
  game.notify("battleStart").step()
  patch(game, "game", { state: "battle", phase })
  if (!bots) patch(game, "combat", { botTimer: 999 })
}

// Hold fire at the turret's automatic target (the phase's objective).
const fireUp = (id = SHOOTER) =>
  game.notify("turretFire", { id, on: true }).step()

const setFirewall = (fraction) =>
  patch(game, "boss", {
    hp: { ...boss().hp, firewall: Math.round(boss().max.firewall * fraction) },
  })

describe("firing", () => {
  test("firing player spawns 3 shots per second", () => {
    battleIn(1)
    fireUp()
    game.advance(1)
    const { fired } = combat()
    game.check(
      fired === 3 || fired === 4,
      `3–4 shots in a second, got ${fired}`,
    )
    game.check(
      events(game, "playerFired").every((e) => e.id === SHOOTER),
      "each shot is announced for its owner",
    )
  })

  test("shots start at the turret in the player's color", () => {
    battleIn(1)
    fireUp()
    const [shot] = combat().shots
    game.check(shot.ownerId === SHOOTER, "the shot is the shooter's")
    game.check(shot.color === PALETTE[6], "the shot has slot 6's color")
    game.check(Math.abs(shot.col - SLOT_COLS[6]) < 0.01, "it starts at col 54")
    game.check(shot.dr < 0, "it flies up")
  })

  test("frozen player cannot fire", () => {
    battleIn(1)
    game.notify("playerHit", { id: SHOOTER, frozen: true }).step()
    fireUp()
    game.advance(1)
    game.check(combat().fired === 0, "a rate-limited turret is silent")
  })

  test("a disconnected (down) player cannot fire", () => {
    battleIn(1)
    for (let i = 0; i < 4; i++)
      game.notify("playerHit", { id: SHOOTER, frozen: false })
    game.step()
    fireUp()
    game.advance(1)
    game.check(combat().fired === 0, "a down turret is silent")
  })

  test("no shots outside battle", () => {
    join(game, 4)
    fireUp()
    game.advance(1)
    game.check(combat().fired === 0, "the lobby has no shooting")
  })
})

describe("shots and the boss", () => {
  test("shot aimed straight up from slot 6 (col 54) hits firewall in phase 1", () => {
    battleIn(1)
    fireUp()
    game.advance(0.5)
    const [first] = events(game, "shotHit")
    expect(first).toMatchObject({ target: "firewall", ownerId: SHOOTER })
    game.check(Math.floor(first.col) === 54, "it hits at col 54")
    game.check(first.row >= 25 && first.row < 27, "it hits the firewall rows")
  })

  test("shot cannot pass a live firewall cell", () => {
    // given: col 54 survives at half hp (hash 0.405)
    battleIn(1)
    setFirewall(0.5)
    // when
    fireUp()
    game.advance(0.5)
    // then
    const targets = events(game, "shotHit").map((e) => e.target)
    game.check(targets.length > 0, "the shot hits something")
    game.check(
      targets.every((t) => t === "firewall"),
      "nothing behind the firewall is hit",
    )
  })

  test("a cracked firewall cell still blocks the shot", () => {
    battleIn(1)
    setFirewall(0.3) // col 54 is drawn as a crack below 0.405
    fireUp()
    game.advance(1)
    game.check(
      events(game, "shotHit")[0].target === "firewall",
      "the firewall takes the hit until its HP is gone",
    )
  })

  test("in phase 3 a shot up the middle reaches core", () => {
    battleIn(3)
    setFirewall(0)
    fireUp()
    game.advance(1)
    const [first] = events(game, "shotHit")
    expect(first.target).toBe("core")
    game.check(boss().hp.core < boss().max.core, "the core takes damage")
  })

  test("a shot flies over the building to the tower it was fired at", () => {
    battleIn(2)
    game.notify("turretTarget", { id: IDS[0], target: "cool1" }) // far left → far right
    fireUp(IDS[0])
    game.notify("turretFire", { id: IDS[0], on: false })
    game.advance(2)
    const hits = events(game, "shotHit")
    expect(hits.map((h) => h.target)).toEqual(["cool1"])
    game.check(combat().shots.length === 0, "the shot is spent")
  })

  test("aimed shots fly past bots", () => {
    battleIn(1)
    patch(game, "combat", {
      bots: [{ id: 99, col: 54, row: 28, targetSlot: 6 }],
    })
    fireUp()
    game.advance(0.4)
    game.check(events(game, "botDestroyed").length === 0, "the bot survives")
    game.check(
      events(game, "shotHit")[0]?.target === "firewall",
      "the wall is hit",
    )
  })

  test("a shot moving many cells in one frame still meets the firewall", () => {
    battleIn(1)
    fireUp()
    game.notify("turretFire", { id: SHOOTER, on: false })
    game.notify("update", 0.5).step() // one long frame: ~11 rows
    expect(events(game, "shotHit")[0]?.target).toBe("firewall")
  })
})

describe("bots", () => {
  test("shooting a bot destroys it", () => {
    // given
    battleIn(1)
    patch(game, "combat", {
      bots: [{ id: 99, col: 54, row: 28, targetSlot: 6 }],
    })
    // when
    game.notify("turretTarget", { id: SHOOTER, target: "defend" })
    fireUp()
    game.advance(0.4)
    // then
    const [destroyed] = events(game, "botDestroyed")
    expect(destroyed).toMatchObject({ id: 99, ownerId: SHOOTER })
    game.check(combat().bots.length === 0, "the bot is gone")
    game.check(
      events(game, "playerHit").length === 0,
      "a destroyed bot hits nobody",
    )
  })

  test("bot reaching row 32 hits its slot player", () => {
    // given
    battleIn(1)
    vi.spyOn(Math, "random").mockReturnValue(0.1)
    patch(game, "combat", {
      bots: [{ id: 7, col: 54, row: 31.99, targetSlot: 6 }],
    })
    // when
    game.step()
    // then
    expect(events(game, "playerHit")).toEqual([{ id: SHOOTER, frozen: true }])
    game.check(combat().bots.length === 0, "the bot is spent")
    game.check(player(game, SHOOTER).frozen > 0, "the player is rate-limited")
  })

  test("a bot hit freezes only on a bad roll", () => {
    battleIn(1)
    vi.spyOn(Math, "random").mockReturnValue(0.9)
    patch(game, "combat", {
      bots: [{ id: 7, col: 54, row: 31.99, targetSlot: 6 }],
    })
    game.step()
    expect(events(game, "playerHit")).toEqual([{ id: SHOOTER, frozen: false }])
  })

  test("bots spawn at a port and walk toward an online turret", () => {
    // given
    battleIn(1, 4, { bots: true })
    vi.spyOn(Math, "random").mockReturnValue(0)
    // when
    game.advance(BOT.spawn[1] / (1 + 0.1 * 3) + 0.05)
    // then
    const [bot] = combat().bots
    game.check(bot !== undefined, "a bot has spawned")
    game.check(
      bot.targetSlot === 0,
      "it targets the first online player's slot",
    )
    game.check(bot.row > PORT_ROW && bot.row < PORT_ROW + 1, "it left the port")
    game.check(bot.col < PORT_COLS[0], "it steers toward col 6")
  })

  test("bots spawn faster in phase 3", () => {
    battleIn(3, 1, { bots: true })
    patch(game, "combat", { botTimer: 0 })
    game.advance(BOT.spawn[3] * 3 - 0.1)
    game.check(combat().bots.length === 3, "one bot every 1.1 s")
  })

  test("no spawns with nobody online", () => {
    battleIn(1, 1, { bots: true })
    game.notify("playerLeave", { id: IDS[0] }).step()
    game.advance(5)
    game.check(combat().bots.length === 0, "no target, no bot")
  })

  test("no spawns outside battle", () => {
    join(game, 4)
    game.advance(10)
    game.check(combat().bots.length === 0, "the lobby has no bots")
  })
})

describe("rounds", () => {
  test("lobbyEnter clears shots and bots", () => {
    battleIn(1)
    patch(game, "combat", {
      bots: [{ id: 1, col: 50, row: 24, targetSlot: 6 }],
    })
    fireUp()
    game.notify("lobbyEnter").step()
    game.check(combat().shots.length === 0, "no shots")
    game.check(combat().bots.length === 0, "no bots")
  })

  test("battleStart resets the battle's shots, bots and count", () => {
    battleIn(1)
    fireUp()
    game.advance(0.5)
    game.notify("battleStart").step()
    game.check(combat().fired === 0, "count reset")
    game.check(combat().shots.length <= 1, "old shots cleared")
    game.check(combat().bots.length === 0, "no bots")
    game.check(combat().botTimer > 1, "the first bot is a breath away")
  })
})
