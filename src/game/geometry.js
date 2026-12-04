// Where things are on the 100 × 42 character grid. (col, row) floats, row grows
// downward, so "up" on screen is a negative row direction.

import { CELL, REGIONS, SHOT, SLOT_COLS, TURRET_ROW } from "./constants.js"

const ASPECT = CELL.h / CELL.w

export const turretOrigin = (slot) => ({
  col: SLOT_COLS[slot],
  row: TURRET_ROW - 1,
})

// Cells are taller than wide, so a row step covers more screen than a column step:
// dividing the row speed by the aspect keeps shots moving at one speed on screen.
export const aimVector = (angle) => ({
  dc: Math.cos(angle) * SHOT.speed,
  dr: (-Math.sin(angle) * SHOT.speed) / ASPECT,
})

const inBox = (c, r, { col, row, w, h }) =>
  c >= col && c < col + w && r >= row && r < row + h

const { building, core } = REGIONS
// The racks under the core leave an open bay, so shots from the turrets reach it.
const BAY = {
  col: core.col,
  row: core.row + core.h,
  w: core.w,
  h: building.row + building.h - (core.row + core.h),
}

// What a shot at (col, row) runs into, if anything.
export function regionAt(col, row, boss) {
  const c = Math.floor(col)
  const r = Math.floor(row)

  // While it has HP the whole band blocks shots. Its gaps are cracks drawn for
  // show: letting shots through them made rounds stall in phase 1 (shots passed
  // the cracks and hit armor for nothing).
  if (inBox(c, r, REGIONS.firewall))
    return boss.hp.firewall > 0 ? "firewall" : null
  if (inBox(c, r, core)) return "core"
  if (inBox(c, r, REGIONS.cool0)) return "cool0"
  if (inBox(c, r, REGIONS.cool1)) return "cool1"
  if (inBox(c, r, BAY)) return null
  if (inBox(c, r, building)) return "armor"
  return null
}
