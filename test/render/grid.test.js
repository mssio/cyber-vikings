import { callsTo, createContext } from "@inglorious/renderer-2d/test/canvas.js"
import { describe, expect, test } from "vitest"

import { Grid } from "@/game/render/grid.js"

describe("Grid", () => {
  test("put out of bounds is ignored", () => {
    const grid = new Grid(10, 5)
    grid.put(-1, 0, "X", "#fff")
    grid.put(0, -1, "X", "#fff")
    grid.put(10, 0, "X", "#fff")
    grid.put(0, 5, "X", "#fff")
    grid.put(100, 100, "X", "#fff")

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 10; c++) {
        expect(grid.get(c, r).ch).toBe(" ")
      }
    }
  })

  test("put rounds coordinates and stores fg and bg", () => {
    const grid = new Grid(10, 5)
    grid.put(2.6, 1.4, "@", "#39ff88", "#000")

    expect(grid.get(3, 1)).toEqual({
      ch: "@",
      fg: "#39ff88",
      bg: "#000",
    })
  })

  test("text handles multi-byte chars", () => {
    const grid = new Grid(10, 3)
    grid.text(1, 1, "◉ A", "#b388ff")

    expect(grid.get(1, 1).ch).toBe("◉")
    expect(grid.get(2, 1).ch).toBe(" ")
    expect(grid.get(3, 1).ch).toBe("A")
    expect(grid.get(4, 1).ch).toBe(" ")
  })

  test("text handles surrogate pair emojis as single code points", () => {
    const grid = new Grid(10, 3)
    grid.text(0, 0, "🚀X", "#fff")

    expect(grid.get(0, 0).ch).toBe("🚀")
    expect(grid.get(1, 0).ch).toBe("X")
  })

  test("center places ABC at cols 48-50 on a 100-wide grid", () => {
    const grid = new Grid(100, 10)
    grid.center(2, "ABC", "#39ff88")

    expect(grid.get(47, 2).ch).toBe(" ")
    expect(grid.get(48, 2).ch).toBe("A")
    expect(grid.get(49, 2).ch).toBe("B")
    expect(grid.get(50, 2).ch).toBe("C")
    expect(grid.get(51, 2).ch).toBe(" ")
  })

  test("center supports explicit cx", () => {
    const grid = new Grid(100, 10)
    grid.center(3, "COOL #1", "#8fa6b2", undefined, 21)

    expect(grid.get(17, 3).ch).toBe(" ")
    expect(grid.get(18, 3).ch).toBe("C")
    expect(grid.get(24, 3).ch).toBe("1")
    expect(grid.get(25, 3).ch).toBe(" ")
  })

  test("box double corners are ╔╗╚╝", () => {
    const grid = new Grid(20, 10)
    grid.box(2, 1, 6, 4, "#39ff88", "double")

    expect(grid.get(2, 1).ch).toBe("╔")
    expect(grid.get(7, 1).ch).toBe("╗")
    expect(grid.get(2, 4).ch).toBe("╚")
    expect(grid.get(7, 4).ch).toBe("╝")
    expect(grid.get(3, 1).ch).toBe("═")
    expect(grid.get(2, 2).ch).toBe("║")
    expect(grid.get(3, 2).ch).toBe(" ")
  })

  test("fill paints background across rectangle and clear resets grid", () => {
    const grid = new Grid(10, 5)
    grid.fill(1, 1, 3, 2, "#3a0d16")

    expect(grid.get(1, 1).bg).toBe("#3a0d16")
    expect(grid.get(3, 2).bg).toBe("#3a0d16")
    expect(grid.get(4, 2).bg).toBeNull()

    grid.clear()
    expect(grid.get(1, 1)).toEqual({ ch: " ", fg: "#6f7f77", bg: null })
  })

  test("drawTo skips spaces and fillText lands at cell centers", () => {
    const grid = new Grid(10, 5)
    grid.text(2, 1, "A B", "#39ff88")
    grid.fill(0, 0, 2, 1, "#111")

    const { calls, ctx } = createContext()
    grid.drawTo(ctx, {
      cellW: 15,
      cellH: 26,
      font: "20px monospace",
      offsetX: 3,
      offsetY: -2,
    })

    const textCalls = callsTo(calls, "fillText")
    expect(textCalls).toHaveLength(2)
    expect(textCalls[0]).toEqual(["fillText", "A", 2.5 * 15, 1.55 * 26])
    expect(textCalls[1]).toEqual(["fillText", "B", 4.5 * 15, 1.55 * 26])

    const rectCalls = callsTo(calls, "fillRect")
    expect(rectCalls).toHaveLength(2)

    const translateCalls = callsTo(calls, "translate")
    expect(translateCalls).toEqual([["translate", 3, -2]])
  })
})
