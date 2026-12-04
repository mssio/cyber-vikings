import { CELL, GRID } from "../constants.js"
import { buildJoinUrl, composeScreen, getCachedQrMatrix } from "./compose.js"
import { Grid } from "./grid.js"

const FONT_SIZE = Math.min(CELL.h * 0.8, CELL.w * 1.62)
const FONT = `${FONT_SIZE.toFixed(1)}px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`

const grid = new Grid(GRID.cols, GRID.rows)
let elapsed = 0

function drawFooterQrCanvas(ctx, publicUrl, offsetX, offsetY) {
  const matrix = getCachedQrMatrix(buildJoinUrl(publicUrl))
  if (!matrix?.length) return

  const n = matrix.length
  const quiet = 1
  const total = n + quiet * 2
  const maxPx = 112
  const modPx = Math.max(2, Math.floor(maxPx / total))
  const size = total * modPx

  const footerTop = 37 * CELL.h
  const footerHeight = 5 * CELL.h
  const x0 = Math.round(GRID.cols * CELL.w - size - 14 + offsetX)
  const y0 = Math.round(footerTop + (footerHeight - size) / 2 + offsetY)

  ctx.save()
  ctx.fillStyle = "#f4fff8"
  ctx.fillRect(x0, y0, size, size)
  ctx.fillStyle = "#000"
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(
          x0 + (c + quiet) * modPx,
          y0 + (r + quiet) * modPx,
          modPx,
          modPx,
        )
      }
    }
  }
  ctx.restore()
}

export const Screen = {
  update(_, dt) {
    elapsed += dt
  },

  render(entity, ctx, api) {
    const entities = api.getEntities()
    const state = {
      game: entities.game,
      crew: entities.crew,
      boss: entities.boss,
      combat: entities.combat,
      fx: entities.fx,
      screen: entity,
    }

    composeScreen(grid, state, elapsed)

    const shake = state.fx?.shake ?? 0
    const maxOffset = shake * CELL.w * 0.6
    const offsetX = maxOffset > 0 ? (Math.random() * 2 - 1) * maxOffset : 0
    const offsetY = maxOffset > 0 ? (Math.random() * 2 - 1) * maxOffset : 0

    grid.drawTo(ctx, {
      cellW: CELL.w,
      cellH: CELL.h,
      font: FONT,
      offsetX,
      offsetY,
    })

    if (entity?.publicUrl && state.game?.state !== "lobby") {
      drawFooterQrCanvas(ctx, entity.publicUrl, offsetX, offsetY)
    }
  },
}
