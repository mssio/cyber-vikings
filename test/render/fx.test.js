import { createGame } from "@inglorious/engine/test.js"
import { describe, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { QUOTES, QUOTES_CORE } from "@/game/render/fx.js"

function setupCrew(game) {
  game
    .notify("patch", {
      id: "crew",
      players: {
        p1: { id: "p1", name: "ANA", slot: 0, color: "#4fc3f7" },
      },
    })
    .step()
}

describe("Fx", () => {
  test("shotHit spawns 8 colored particles by target and 3 dots for armor", () => {
    const cases = [
      ["firewall", "#ffb347", 8],
      ["cool0", "#ff7043", 8],
      ["cool1", "#ff7043", 8],
      ["core", "#b388ff", 8],
      ["armor", "#6f7f77", 3],
    ]

    for (const [target, color, count] of cases) {
      const game = createGame(gameConfig)
      game.notify("shotHit", { target, ownerId: "p1", col: 50, row: 25 }).step()

      const fx = game.entity("fx")
      expect(fx.particles, `${target} spawns ${count} particles`).toHaveLength(
        count,
      )
      for (const p of fx.particles) {
        expect(p.color).toBe(color)
        if (target === "armor") expect(p.ch).toBe("·")
      }
    }
  })

  test("botDestroyed spawns 14 red particles and updates feed with player name", () => {
    const game = createGame(gameConfig)
    setupCrew(game)

    game
      .notify("botDestroyed", { id: 1, col: 40, row: 28, ownerId: "p1" })
      .step()

    const fx = game.entity("fx")
    expect(fx.particles).toHaveLength(14)
    expect(fx.particles.every((p) => p.color === "#ff4d6d")).toBe(true)
    expect(fx.feed).toBe("ANA deleted a bot")
  })

  test("playerHit adds shake >= 0.6 and sets rate-limit or bot-hit feed", () => {
    const game1 = createGame(gameConfig)
    setupCrew(game1)
    game1.notify("playerHit", { id: "p1", frozen: true }).step()

    expect(game1.entity("fx").shake).toBeGreaterThanOrEqual(0.5)
    expect(game1.entity("fx").feed).toBe("ANA got RATE LIMITED")

    const game2 = createGame(gameConfig)
    setupCrew(game2)
    game2.notify("playerHit", { id: "p1", frozen: false }).step()

    expect(game2.entity("fx").shake).toBeGreaterThanOrEqual(0.5)
    expect(game2.entity("fx").feed).toBe("a bot hit ANA")
  })

  test("phaseChange sets phase 2 and phase 3 banners, shake 1.5, and changes quote", () => {
    const game = createGame(gameConfig)
    game.notify("battleStart").step()
    const initialQuote = game.entity("fx").quote.text

    game.notify("phaseChange", { phase: 2 }).step()
    let fx = game.entity("fx")
    expect(fx.banner.text).toBe("FIREWALL BREACHED ▸ TARGET THE COOLING")
    expect(fx.banner.color).toBe("#ffb347")
    expect(fx.shake).toBeGreaterThan(1.3)
    expect(fx.quote.text).not.toBe(initialQuote)

    game.notify("phaseChange", { phase: 3 }).step()
    fx = game.entity("fx")
    expect(fx.banner.text).toBe("OVERHEATING ▸ AI CORE EXPOSED")
    expect(fx.banner.color).toBe("#ff4d6d")
    expect(fx.shake).toBeGreaterThan(1.3)
    expect(QUOTES_CORE).toContain(fx.quote.text)
  })

  test("battleStart sets breach banner", () => {
    const game = createGame(gameConfig)
    game.notify("battleStart").step()

    const fx = game.entity("fx")
    expect(fx.banner.text).toBe("BREACH! ▸ TAKE DOWN THE FIREWALL")
    expect(QUOTES).toContain(fx.quote.text)
  })

  test("roundEnd sets shake 3 and spawns 120 particles", () => {
    const game = createGame(gameConfig)
    game.notify("roundEnd", { result: "win" }).step()

    const fx = game.entity("fx")
    expect(fx.shake).toBeGreaterThan(2.8)
    expect(fx.particles).toHaveLength(120)
  })

  test("lobbyEnter clears particles, shake, banner and feed", () => {
    const game = createGame(gameConfig)
    setupCrew(game)
    game
      .notify("battleStart")
      .notify("botDestroyed", { id: 1, col: 40, row: 28, ownerId: "p1" })
      .notify("roundEnd", { result: "win" })
      .step()

    expect(game.entity("fx").particles.length).toBeGreaterThan(0)

    game.notify("lobbyEnter").step()
    const fx = game.entity("fx")
    expect(fx.particles).toHaveLength(0)
    expect(fx.shake).toBe(0)
    expect(fx.banner).toBeNull()
    expect(fx.feed).toBe("")
  })

  test("particles are capped at 400 and drop when life expires", () => {
    const game = createGame(gameConfig)
    for (let i = 0; i < 6; i++) {
      game.notify("roundEnd", { result: "win" })
    }
    game.step()

    expect(game.entity("fx").particles.length).toBeLessThanOrEqual(400)
    expect(game.entity("fx").particles.length).toBe(400)

    game.advance(1.5)
    expect(game.entity("fx").particles).toHaveLength(0)
  })

  test("particles integrate velocity and gravity and shake decays at 4/s", () => {
    const game = createGame(gameConfig)
    game
      .notify("patch", {
        id: "fx",
        shake: 2,
        particles: [
          { col: 10, row: 20, vc: 10, vr: 0, life: 1, ch: "*", color: "#fff" },
        ],
      })
      .advance(0.25)

    const fx = game.entity("fx")
    expect(fx.shake).toBeCloseTo(1, 1)
    expect(fx.particles[0].col).toBeGreaterThan(12)
    expect(fx.particles[0].vr).toBeGreaterThan(2)
    expect(fx.particles[0].row).toBeGreaterThan(20)
  })

  test("banner expires after its duration", () => {
    const game = createGame(gameConfig)
    game.notify("battleStart").step()
    expect(game.entity("fx").banner).not.toBeNull()

    game.advance(2.5)
    expect(game.entity("fx").banner).toBeNull()
  })

  test("quote rotates after 4.5 s", () => {
    const game = createGame(gameConfig)
    game.notify("battleStart").step()
    const first = game.entity("fx").quote.text

    game.advance(4.6)
    const second = game.entity("fx").quote.text
    expect(second).not.toBe(first)
    expect(QUOTES).toContain(second)
  })
})
