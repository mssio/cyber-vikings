import { callsTo, createContext } from "@inglorious/renderer-2d/test/canvas.js"
import { describe, expect, test } from "vitest"

import {
  BASE_HP,
  GRID,
  PALETTE,
  SLOT_COLS,
  TURRET_ROW,
} from "@/game/constants.js"
import { QUESTIONS } from "@/game/questions.js"
import { composeScreen } from "@/game/render/compose.js"
import { Grid } from "@/game/render/grid.js"
import { Screen } from "@/game/render/screen.js"

function rowText(grid, row, startCol = 0, endCol = grid.cols) {
  let out = ""
  for (let c = startCol; c < endCol; c++) {
    out += grid.get(c, row).ch
  }
  return out
}

function allText(grid) {
  const lines = []
  for (let r = 0; r < grid.rows; r++) {
    lines.push(rowText(grid, r))
  }
  return lines.join("\n")
}

function makeState(overrides = {}) {
  return {
    game: {
      type: "Game",
      state: "battle",
      timer: 0,
      training: 0.25,
      phase: 1,
      ...overrides.game,
    },
    crew: {
      type: "Crew",
      players: {},
      ...overrides.crew,
    },
    boss: {
      type: "Boss",
      hp: { ...BASE_HP, ...overrides.boss?.hp },
      max: { ...BASE_HP, ...overrides.boss?.max },
      flash: {
        firewall: 0,
        cool0: 0,
        cool1: 0,
        core: 0,
        ...overrides.boss?.flash,
      },
    },
    combat: {
      type: "Combat",
      shots: [],
      bots: [],
      botTimer: 1,
      nextId: 1,
      fired: 0,
      ...overrides.combat,
    },
    fx: {
      type: "Fx",
      particles: [],
      shake: 0,
      banner: null,
      quote: { text: '"Your request has been rate-limited."', t: 5 },
      feed: "",
      ...overrides.fx,
    },
    quiz: { breach: null, asked: [], ...overrides.quiz },
    screen: {
      type: "Screen",
      position: [0, 1092, 0],
      publicUrl: "https://td.example.com",
      ...overrides.screen,
    },
  }
}

function makePlayer(overrides = {}) {
  const slot = overrides.slot ?? 0
  return {
    id: overrides.id ?? `p-${slot}`,
    name: overrides.name ?? "ANA",
    slot,
    color: overrides.color ?? PALETTE[slot],
    conn: 1,
    dmg: 0,
    frozen: 0,
    down: 0,
    aim: Math.PI / 2,
    firing: false,
    cooldown: 0,
    offline: null,
    ...overrides,
  }
}

describe("composeScreen", () => {
  test("lobby shows QR and SCAN TO JOIN", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const state = makeState({ game: { state: "lobby" } })

    composeScreen(grid, state, 0)
    const text = allText(grid)

    expect(text).toContain("SCAN TO JOIN THE ATTACK")
    expect(text).toContain("https://td.example.com/join")
    expect(text).toMatch(/[█▀▄]/)
  })

  test("lobby shows host notice when publicUrl is empty", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const state = makeState({
      game: { state: "lobby" },
      screen: { publicUrl: "" },
    })

    composeScreen(grid, state, 0)
    expect(allText(grid)).toContain("open with ?host=<HOST_KEY>")
  })

  test("joined player name appears in its color in lobby", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const ana = makePlayer({ id: "p1", name: "ANA", slot: 0 })
    const state = makeState({
      game: { state: "lobby" },
      crew: { players: { p1: ana } },
    })

    composeScreen(grid, state, 0)

    let found = false
    for (let r = 14; r <= 35; r++) {
      const line = rowText(grid, r)
      const idx = line.indexOf("> ANA")
      if (idx >= 0) {
        expect(grid.get(idx + 2, r).fg).toBe(ana.color)
        found = true
        break
      }
    }
    expect(found).toBe(true)
    expect(allText(grid)).toContain("host: press SPACE to start")
    // Lobby overlay ends above row 33 so joined turrets remain visible below it
    expect(grid.get(SLOT_COLS[0], TURRET_ROW).ch).toBe("▲")
    expect(grid.get(SLOT_COLS[0], TURRET_ROW).fg).toBe(ana.color)
  })

  test("turret for slot 11 drawn at col 94 row 33", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const p11 = makePlayer({ id: "p11", name: "KAI", slot: 11 })
    const state = makeState({
      crew: { players: { p11 } },
    })

    composeScreen(grid, state, 0)

    expect(SLOT_COLS[11]).toBe(94)
    expect(grid.get(94, TURRET_ROW).ch).toBe("▲")
    expect(grid.get(94, TURRET_ROW).fg).toBe(PALETTE[11])
    expect(rowText(grid, TURRET_ROW + 1)).toContain(">_ KAI")
  })

  test("frozen turret is ■ and shows RATE LIMITED", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const p = makePlayer({ id: "p0", name: "ANA", slot: 5, frozen: 2.4 })
    const state = makeState({
      crew: { players: { p0: p } },
    })

    composeScreen(grid, state, 0)

    expect(grid.get(SLOT_COLS[5], TURRET_ROW).ch).toBe("■")
    expect(rowText(grid, TURRET_ROW + 3)).toContain("RATE LIMITED 2.4s")
  })

  test("phase 1 firewall row 25 has cells; firewall hp 0 has none", () => {
    const gridFull = new Grid(GRID.cols, GRID.rows)
    composeScreen(gridFull, makeState({ game: { phase: 1 } }), 0)

    const rowFull = rowText(gridFull, 25, 14, 86)
    expect(rowFull).toMatch(/[▓▒]/)

    const gridEmpty = new Grid(GRID.cols, GRID.rows)
    composeScreen(
      gridEmpty,
      makeState({
        game: { phase: 2 },
        boss: { hp: { firewall: 0 } },
      }),
      0,
    )

    const rowEmpty = rowText(gridEmpty, 25, 14, 86)
    expect(rowEmpty).not.toMatch(/[▓▒]/)
  })

  test("phase 3 core shows hp bar instead of LOCKED", () => {
    const gridP1 = new Grid(GRID.cols, GRID.rows)
    composeScreen(gridP1, makeState({ game: { phase: 1 } }), 0)
    expect(rowText(gridP1, 15)).toContain("[ L O C K E D ]")

    const gridP3 = new Grid(GRID.cols, GRID.rows)
    composeScreen(
      gridP3,
      makeState({
        game: { phase: 3 },
        boss: {
          hp: { firewall: 0, cool0: 0, cool1: 0, core: BASE_HP.core / 2 },
        },
      }),
      0,
    )
    const coreRow = rowText(gridP3, 15)
    expect(coreRow).not.toContain("L O C K E D")
    expect(coreRow).toContain("[██████████··········]")
  })

  test("win shows THE CREW WINS and the leaderboard by score", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const state = makeState({
      game: { state: "win", timer: 5, training: 0.64 },
      crew: {
        players: {
          a: makePlayer({
            id: "a",
            name: "ANA",
            slot: 0,
            dmg: 40,
            cli: 70,
            correct: 3,
          }),
          b: makePlayer({ id: "b", name: "ZED", slot: 11, dmg: 95 }),
        },
      },
    })

    composeScreen(grid, state, 0)
    const text = allText(grid)

    expect(text).toContain("OMNIMIND-9 IS OFFLINE")
    expect(text).toContain("THE CREW WINS")
    expect(text).toContain("training halted at 64%")
    expect(text).toContain("LEADERBOARD")
    // ANA: 40 dmg + 70 CLI = 110 beats ZED's 95
    const ana = text.indexOf(" 1 ANA")
    const zed = text.indexOf(" 2 ZED")
    expect(ana).toBeGreaterThan(-1)
    expect(zed).toBeGreaterThan(ana)
    expect(text).toContain("★ MVP")
    expect(text).toContain("press SPACE for the lobby")
    expect(text).not.toContain("next raid in")
  })

  test("the end screen recaps the commands that came up", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const state = makeState({
      game: { state: "lose", timer: 2, training: 1 },
      quiz: { breach: null, asked: ["ps", "chmod"] },
    })
    composeScreen(grid, state, 0)
    const text = allText(grid)
    expect(text).toContain("MAN PAGE")
    expect(text).toContain("ps aux: list every running process")
    expect(text).toContain("chmod +x FILE: make a file executable")
  })

  test("a breach shows the terminal question, then the answer", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const ask = makeState({
      game: { state: "breach", phase: 2 },
      crew: { players: { a: makePlayer({ id: "a", name: "ANA", slot: 0 }) } },
      quiz: {
        asked: ["ps"],
        breach: { q: "ps", t: 2, stage: "ask", answers: {}, result: null },
      },
    })
    composeScreen(grid, ask, 0)
    let text = allText(grid)
    expect(text).toContain("FIREWALL BREACHED")
    expect(text).toContain("which command lists every process")
    expect(text).toContain("[B] ps aux")
    expect(text).toContain("answered 0/1")

    ask.quiz.breach = {
      ...ask.quiz.breach,
      stage: "reveal",
      result: { success: true, right: 1, answered: 1, fastest: "a" },
    }
    composeScreen(grid, ask, 0)
    text = allText(grid)
    expect(text).toContain("▶ [B] ps aux")
    expect(text).toContain("CREW BREACHED: 1/1 right")
    expect(text).toContain("ps aux: list every running process")
    expect(text).toContain("fastest: ANA")
  })

  test("lose shows HAS FINISHED TRAINING", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const state = makeState({
      game: { state: "lose", timer: 6, training: 1 },
    })

    composeScreen(grid, state, 0)
    const text = allText(grid)

    expect(text).toContain("OMNIMIND-9 HAS FINISHED TRAINING")
    expect(text).toContain("the crew lost")
    expect(text).toContain("reached 100%")
  })

  test("battle footer contains a small QR", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const state = makeState({ game: { state: "battle", phase: 1 } })

    composeScreen(grid, state, 0)

    let qrBlocks = 0
    for (let r = 38; r <= 40; r++) {
      for (let c = 90; c < GRID.cols - 1; c++) {
        if (/[█▀▄]/.test(grid.get(c, r).ch)) qrBlocks++
      }
    }
    expect(qrBlocks).toBeGreaterThan(0)
  })

  test("countdown shows BREACH IN n…", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const state = makeState({ game: { state: "countdown", timer: 2.3 } })

    composeScreen(grid, state, 0)
    expect(allText(grid)).toContain("BREACH IN 3…")
  })

  test("compose never writes outside the grid across 50 random states", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    const scenes = ["lobby", "countdown", "battle", "breach", "win", "lose"]

    for (let i = 0; i < 50; i++) {
      const players = {}
      const count = i % 13
      for (let s = 0; s < count; s++) {
        players[`p${s}`] = makePlayer({
          id: `p${s}`,
          name: `HACKER_${s}`,
          slot: s,
          conn: (i * 0.17 + s * 0.1) % 1,
          dmg: (i * 13 + s * 7) % 500,
          frozen: s % 3 === 0 ? 1.5 : 0,
          down: s % 5 === 0 ? 2.1 : 0,
          offline: s % 7 === 0 ? 12 : null,
          aim: 0.15 + ((i + s) % 10) * 0.28,
        })
      }

      const state = makeState({
        game: {
          state: scenes[i % scenes.length],
          timer: (i * 0.7) % 8,
          training: (i * 0.03) % 1.1,
          phase: (i % 3) + 1,
        },
        crew: { players },
        quiz: {
          asked: QUESTIONS.slice(0, i % 40).map((q) => q.id),
          breach: {
            q: QUESTIONS[i % QUESTIONS.length].id,
            t: (i * 0.9) % 12,
            stage: i % 2 ? "ask" : "reveal",
            answers: { p0: { choice: i % 4, t: 1 } },
            result: {
              success: i % 3 === 0,
              right: 1,
              answered: 2,
              fastest: "p1",
            },
          },
        },
        boss: {
          hp: {
            firewall: i % 2 ? 60 : 0,
            cool0: i % 3 ? 30 : 0,
            cool1: i % 4 ? 30 : 0,
            core: i % 5 ? 90 : 0,
          },
          flash: {
            firewall: i % 3 === 0 ? 0.1 : 0,
            cool0: i % 4 === 0 ? 0.1 : 0,
            cool1: i % 5 === 0 ? 0.1 : 0,
            core: i % 2 === 0 ? 0.1 : 0,
          },
        },
        combat: {
          shots: [
            {
              id: 1,
              ownerId: "p0",
              col: ((i * 9) % 110) - 5,
              row: ((i * 5) % 50) - 4,
              dc: 10,
              dr: -20,
              color: PALETTE[0],
            },
          ],
          bots: [
            {
              id: 2,
              col: (i * 11) % 100,
              row: 23 + (i % 10),
              targetSlot: i % 12,
            },
          ],
        },
        fx: {
          particles: [
            {
              col: -5 + i * 3,
              row: -2 + i,
              vc: 1,
              vr: 1,
              life: 0.5,
              ch: "*",
              color: "#ff4d6d",
            },
          ],
          shake: (i % 4) * 0.5,
          banner:
            i % 2 === 0
              ? {
                  text: "BREACH! ▸ TAKE DOWN THE FIREWALL",
                  color: "#39ff88",
                  t: 1,
                }
              : null,
          quote: {
            text: '"Have you tried turning yourselves off?"',
            t: i * 0.2,
          },
          feed: `HACKER_0 deleted a bot #${i}`,
        },
        screen: {
          publicUrl: i % 10 === 0 ? "" : "https://td.example.com",
        },
      })

      expect(() => composeScreen(grid, state, i * 0.13)).not.toThrow()
      expect(grid.ch).toHaveLength(GRID.cols * GRID.rows)
    }
  })
})

describe("Screen renderer", () => {
  test("renders composed grid onto canvas context via api.getEntities()", () => {
    const state = makeState({ game: { state: "battle", phase: 1 } })
    const { calls, ctx } = createContext()
    const api = {
      getEntities: () => state,
    }

    Screen.render(state.screen, ctx, api)

    expect(callsTo(calls, "fillText").length).toBeGreaterThan(50)
  })

  test("a refused host key is shown in red instead of the QR", () => {
    const grid = new Grid(GRID.cols, GRID.rows)
    composeScreen(
      grid,
      makeState({ screen: { publicUrl: "", hostError: true } }),
      0,
    )
    const text = Array.from({ length: GRID.rows }, (_, r) =>
      rowText(grid, r),
    ).join("\n")
    expect(text).toContain("WRONG HOST KEY")
    expect(text).not.toContain("open with ?host=")
  })
})
