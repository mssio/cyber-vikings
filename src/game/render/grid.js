const DEFAULT_FG = "#6f7f77"

const BOX = {
  single: "┌┐└┘─│",
  double: "╔╗╚╝═║",
  heavy: "┏┓┗┛━┃",
  round: "╭╮╰╯─│",
}

export class Grid {
  constructor(cols, rows) {
    this.cols = cols
    this.rows = rows
    const size = cols * rows
    this.ch = new Array(size)
    this.fg = new Array(size)
    this.bg = new Array(size)
    this.clear()
  }

  clear() {
    this.ch.fill(" ")
    this.fg.fill(DEFAULT_FG)
    this.bg.fill(null)
  }

  put(col, row, ch, fg, bg) {
    const c = Math.round(col)
    const r = Math.round(row)
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return
    const i = r * this.cols + c
    this.ch[i] = ch
    if (fg) this.fg[i] = fg
    if (bg !== undefined) this.bg[i] = bg
  }

  get(col, row) {
    const c = Math.round(col)
    const r = Math.round(row)
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) {
      return { ch: " ", fg: DEFAULT_FG, bg: null }
    }
    const i = r * this.cols + c
    return { ch: this.ch[i], fg: this.fg[i], bg: this.bg[i] }
  }

  text(col, row, str, fg, bg) {
    let i = 0
    for (const ch of str) {
      this.put(col + i, row, ch, fg, bg)
      i++
    }
  }

  center(row, str, fg, bg, cx) {
    const len = [...str].length
    const start =
      cx === undefined
        ? Math.floor((this.cols - len) / 2)
        : Math.round(cx) - Math.floor(len / 2)
    this.text(start, row, str, fg, bg)
  }

  fill(col, row, w, h, bg) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        this.put(col + i, row + j, " ", DEFAULT_FG, bg)
      }
    }
  }

  box(col, row, w, h, fg, style = "single") {
    const chars = BOX[style] ?? BOX.single
    for (let i = 1; i < w - 1; i++) {
      this.put(col + i, row, chars[4], fg)
      this.put(col + i, row + h - 1, chars[4], fg)
    }
    for (let j = 1; j < h - 1; j++) {
      this.put(col, row + j, chars[5], fg)
      this.put(col + w - 1, row + j, chars[5], fg)
    }
    this.put(col, row, chars[0], fg)
    this.put(col + w - 1, row, chars[1], fg)
    this.put(col, row + h - 1, chars[2], fg)
    this.put(col + w - 1, row + h - 1, chars[3], fg)
  }

  drawTo(ctx, { cellW, cellH, font, offsetX = 0, offsetY = 0 }) {
    ctx.save()
    if (offsetX !== 0 || offsetY !== 0) {
      ctx.translate(offsetX, offsetY)
    }
    if (font) ctx.font = font
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"

    let lastFill = null

    for (let r = 0; r < this.rows; r++) {
      const y = r * cellH
      const rowOffset = r * this.cols
      for (let c = 0; c < this.cols; c++) {
        const bg = this.bg[rowOffset + c]
        if (bg) {
          if (bg !== lastFill) {
            ctx.fillStyle = bg
            lastFill = bg
          }
          ctx.fillRect(c * cellW, y, cellW + 0.6, cellH + 0.6)
        }
      }
    }

    for (let r = 0; r < this.rows; r++) {
      const y = (r + 0.55) * cellH
      const rowOffset = r * this.cols
      for (let c = 0; c < this.cols; c++) {
        const i = rowOffset + c
        const ch = this.ch[i]
        if (ch !== " ") {
          const fg = this.fg[i]
          if (fg !== lastFill) {
            ctx.fillStyle = fg
            lastFill = fg
          }
          ctx.fillText(ch, (c + 0.5) * cellW, y)
        }
      }
    }

    ctx.restore()
  }
}
