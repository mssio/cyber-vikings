import qrcode from "qrcode-generator"

const QR_FG = "#f4fff8"
const QR_BG = "#000"

/**
 * Generates a QR code boolean matrix (true = dark module) using automatic type
 * sizing and error correction level M.
 *
 * @param {string} text
 * @returns {boolean[][]}
 */
export function qrMatrix(text) {
  const qr = qrcode(0, "M")
  qr.addData(text)
  qr.make()
  const count = qr.getModuleCount()
  const matrix = []
  for (let r = 0; r < count; r++) {
    const row = []
    for (let c = 0; c < count; c++) {
      row.push(qr.isDark(r, c))
    }
    matrix.push(row)
  }
  return matrix
}

/**
 * Draws a QR code matrix into an ASCII Grid using half-block characters
 * (▀, ▄, █) so two module rows fit per character row.
 *
 * Renders light modules and the quiet zone in white on a black background so
 * dark QR modules appear black inside a light quiet border (standard polarity
 * for reliable phone camera scanning).
 *
 * @param {import("./grid.js").Grid} grid
 * @param {number} col
 * @param {number} row
 * @param {boolean[][]} matrix
 * @param {{ quiet?: number, moduleWidth?: number }} [options]
 * @returns {{ width: number, height: number }}
 */
export function drawQr(
  grid,
  col,
  row,
  matrix,
  { quiet = 1, moduleWidth = 2 } = {},
) {
  const n = matrix.length
  const total = n + quiet * 2
  const rows = Math.ceil(total / 2)
  const width = total * moduleWidth

  const isLight = (mr, mc) => {
    const r = mr - quiet
    const c = mc - quiet
    if (r < 0 || c < 0 || r >= n || c >= n) return true
    return !matrix[r][c]
  }

  for (let ry = 0; ry < rows; ry++) {
    const mr0 = ry * 2
    const mr1 = mr0 + 1
    const hasBot = mr1 < total
    for (let mc = 0; mc < total; mc++) {
      const top = isLight(mr0, mc)
      const bot = hasBot ? isLight(mr1, mc) : false
      const ch = top && bot ? "█" : top ? "▀" : bot ? "▄" : " "
      const baseCol = col + mc * moduleWidth
      for (let k = 0; k < moduleWidth; k++) {
        grid.put(baseCol + k, row + ry, ch, QR_FG, QR_BG)
      }
    }
  }

  return { width, height: rows }
}

/**
 * Draws a compact preview of a QR matrix into a bounded grid box (for the
 * 5-row battle footer). Screen.render overlays a pixel-crisp scannable QR in
 * the same footer corner.
 *
 * @param {import("./grid.js").Grid} grid
 * @param {number} col
 * @param {number} row
 * @param {boolean[][]} matrix
 * @param {number} cols
 * @param {number} rows
 */
export function drawCompactQr(grid, col, row, matrix, cols, rows) {
  const n = matrix.length
  if (!n || cols <= 0 || rows <= 0) return

  const sampleLight = (sr, sc) => {
    const mr = Math.min(n - 1, Math.floor((sr * n) / (rows * 2)))
    const mc = Math.min(n - 1, Math.floor((sc * n) / cols))
    return !matrix[mr][mc]
  }

  for (let ry = 0; ry < rows; ry++) {
    for (let cx = 0; cx < cols; cx++) {
      const top = sampleLight(ry * 2, cx)
      const bot = sampleLight(ry * 2 + 1, cx)
      const ch = top && bot ? "█" : top ? "▀" : bot ? "▄" : " "
      grid.put(col + cx, row + ry, ch, QR_FG, QR_BG)
    }
  }
}
