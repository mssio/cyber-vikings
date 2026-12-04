import { describe, expect, test } from "vitest"

import { Grid } from "@/game/render/grid.js"
import { drawQr, qrMatrix } from "@/game/render/qr.js"

describe("qr", () => {
  test("qrMatrix decodes size for join URLs at level M", () => {
    // "https://td.example.com/join" is 27 bytes → QR Version 3-M (29×29)
    const matrix = qrMatrix("https://td.example.com/join")
    expect(matrix).toHaveLength(29)
    for (const row of matrix) {
      expect(row).toHaveLength(29)
    }
    // "https://td.example.com" is 22 bytes → QR Version 2-M (25×25)
    expect(qrMatrix("https://td.example.com")).toHaveLength(25)
    // Top-left 7x7 finder pattern outer border is dark
    for (let i = 0; i < 7; i++) {
      expect(matrix[0][i]).toBe(true)
      expect(matrix[6][i]).toBe(true)
      expect(matrix[i][0]).toBe(true)
      expect(matrix[i][6]).toBe(true)
    }
  })

  test("drawQr draws expected cell dimensions using half-blocks", () => {
    const matrix = qrMatrix("https://td.example.com/join")
    const n = matrix.length
    const quiet = 1
    const expectedW = (n + 2 * quiet) * 2
    const expectedH = Math.ceil((n + 2 * quiet) / 2)

    const grid = new Grid(100, 42)
    const size = drawQr(grid, 5, 4, matrix, { quiet })

    expect(size).toEqual({ width: expectedW, height: expectedH })

    const allowed = new Set(["█", "▀", "▄", " "])
    let blockCount = 0
    for (let r = 0; r < expectedH; r++) {
      for (let c = 0; c < expectedW; c++) {
        const cell = grid.get(5 + c, 4 + r)
        expect(allowed.has(cell.ch)).toBe(true)
        expect(cell.bg).toBe("#000")
        if (cell.ch !== " ") blockCount++
      }
    }
    expect(blockCount).toBeGreaterThan(0)
    // Cell outside QR remains untouched
    expect(grid.get(5 + expectedW, 4).bg).toBeNull()
    expect(grid.get(5, 4 + expectedH).bg).toBeNull()
  })

  test("drawQr supports moduleWidth 1 for compact square rendering", () => {
    const matrix = [
      [true, false],
      [false, true],
    ]
    const grid = new Grid(20, 10)
    const size = drawQr(grid, 2, 2, matrix, { quiet: 1, moduleWidth: 1 })

    expect(size).toEqual({ width: 4, height: 2 })
  })
})
