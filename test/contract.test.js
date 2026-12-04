import { createGame } from "@inglorious/engine/test.js"
import { describe, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import {
  BASE_HP,
  firewallCellAlive,
  hpScale,
  PHASE_SECONDS,
  SHOT,
} from "@/game/constants.js"
import { parseHostMessage, parsePhoneMessage } from "@/net/protocol.js"

const ID = "3f1c2a9e-8b4d-4c1a-9e2f-7a6b5c4d3e2f"

describe("phone protocol", () => {
  test.each([
    { t: "hello", id: ID, name: "Ana_01" },
    { t: "aim", a: 1.2 },
    { t: "fire", on: true },
    { t: "target", which: "cool1" },
    { t: "answer", q: "ps", choice: 1 },
    { t: "special" },
    { t: "vote", option: "OVERHEAT" },
    { t: "ping" },
  ])("accepts $t", (msg) => {
    const result = parsePhoneMessage(JSON.stringify(msg))
    expect(result.ok, "a valid message is accepted").toBe(true)
    expect(result.msg).toEqual(msg)
  })

  test.each([
    ["non-JSON", "{nope"],
    ["oversized", JSON.stringify({ t: "ping", pad: "x".repeat(520) })],
    ["unknown type", JSON.stringify({ t: "launch" })],
    ["html name", JSON.stringify({ t: "hello", id: ID, name: "<script>" })],
    ["string angle", JSON.stringify({ t: "aim", a: "1" })],
    ["NaN angle (null on the wire)", JSON.stringify({ t: "aim", a: NaN })],
    ["infinite angle", '{"t":"aim","a":1e309}'],
    ["non-v4 id", JSON.stringify({ t: "hello", id: "1234", name: "Ana" })],
    ["array", "[1,2]"],
    ["unknown target", JSON.stringify({ t: "target", which: "toString" })],
    [
      "answer out of range",
      JSON.stringify({ t: "answer", q: "ps", choice: 4 }),
    ],
    ["negative answer", JSON.stringify({ t: "answer", q: "ps", choice: -1 })],
    [
      "fractional answer",
      JSON.stringify({ t: "answer", q: "ps", choice: 1.5 }),
    ],
    ["string answer", JSON.stringify({ t: "answer", q: "ps", choice: "1" })],
    ["answer without question", JSON.stringify({ t: "answer", choice: 1 })],
    ["odd question id", JSON.stringify({ t: "answer", q: "<b>", choice: 1 })],
    ["prototype type", JSON.stringify({ t: "toString" })],
  ])("rejects %s", (_, raw) => {
    expect(parsePhoneMessage(raw).ok).toBe(false)
  })

  test("drops unknown fields", () => {
    const { msg } = parsePhoneMessage(
      JSON.stringify({ t: "fire", on: false, extra: 1 }),
    )
    expect(msg).toEqual({ t: "fire", on: false })
  })
})

describe("host protocol", () => {
  test("accepts a status for a phone", () => {
    const raw = JSON.stringify({ t: "status", to: ID, data: { conn: 1 } })
    expect(parseHostMessage(raw).ok).toBe(true)
  })

  test("rejects a status without a target", () => {
    const raw = JSON.stringify({ t: "status", data: {} })
    expect(parseHostMessage(raw).ok).toBe(false)
  })
})

describe("constants", () => {
  test("the firewall is whole at full HP and gone at zero", () => {
    for (let col = 14; col <= 85; col++) {
      expect(firewallCellAlive(col, 1)).toBe(true)
      expect(firewallCellAlive(col, 0)).toBe(false)
    }
  })

  test("HP scales with the crew, never below one player", () => {
    expect(hpScale(1)).toBe(1)
    expect(hpScale(4)).toBe(4)
    expect(hpScale(0)).toBe(1)
  })

  test("a crew holding fire clears each phase in PHASE_SECONDS", () => {
    const dps = SHOT.damage / SHOT.cooldown
    for (const players of [1, 4, 12]) {
      const scale = hpScale(players)
      const firewall = BASE_HP.firewall * scale
      const towers = (BASE_HP.cool0 + BASE_HP.cool1) * scale
      const core = BASE_HP.core * scale
      for (const hp of [firewall, towers, core]) {
        expect(hp / (dps * players)).toBeCloseTo(PHASE_SECONDS)
      }
    }
  })
})

describe("game config", () => {
  test("boots into the lobby", () => {
    const game = createGame(gameConfig)
    game.step()
    game.check(
      game.entity("game").state === "lobby",
      "the game opens on the lobby",
    )
  })
})
