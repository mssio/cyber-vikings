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

// ── Target picking ─────────────────────────────────────────────────────────────
// Phones choose WHAT to shoot; the turret works out the angle. "defend" shoots the
// bot closest to reaching this player (any bot if none is coming for them).

export const TARGET_CHOICES = ["firewall", "cool0", "cool1", "core", "defend"]
const PHASE_TARGETS = { 1: ["firewall"], 2: ["cool0", "cool1"], 3: ["core"] }
const POINTS = {
  cool0: { col: 21.5, row: 12.5 },
  cool1: { col: 78.5, row: 12.5 },
  core: { col: 50, row: 14.5 },
}
const FIREWALL_ROW = REGIONS.firewall.row + REGIONS.firewall.h / 2
const FIREWALL_COLS = [
  REGIONS.firewall.col + 1,
  REGIONS.firewall.col + REGIONS.firewall.w - 2,
]

/** Choices a phone can pick right now: the live objectives of this phase, plus defend. */
export function choicesFor(phase, boss) {
  const live = (PHASE_TARGETS[phase] ?? []).filter((t) => boss.hp[t] > 0)
  return [...live, "defend"]
}

function objectivePoint(target, slot) {
  if (target !== "firewall") return POINTS[target]
  const col = Math.min(
    FIREWALL_COLS[1],
    Math.max(FIREWALL_COLS[0], SLOT_COLS[slot]),
  )
  return { col, row: FIREWALL_ROW }
}

function autoObjective(phase, boss, slot) {
  const live = (PHASE_TARGETS[phase] ?? []).filter((t) => boss.hp[t] > 0)
  if (live.length < 2) return live[0] ?? null
  // Two towers: each side of the crew takes the tower on its side first.
  const near = SLOT_COLS[slot] < 50 ? "cool0" : "cool1"
  return live.includes(near) ? near : live[0]
}

function nearestBot(bots, slot) {
  const mine = bots.filter((b) => b.targetSlot === slot)
  const pool = mine.length ? mine : bots
  return pool.reduce((best, b) => (!best || b.row > best.row ? b : best), null)
}

/**
 * Where a player's turret is aiming.
 *
 * @returns {{ target: string, col: number, row: number, angle: number } | null}
 *   `target` is a region name or "bot"; null when there is nothing to shoot.
 */
export function resolveTarget(player, { phase, boss, bots = [] }) {
  const origin = turretOrigin(player.slot)
  const choice = player.target ?? "auto"
  let target = null
  let point = null

  if (choice === "defend") {
    const bot = nearestBot(bots, player.slot)
    if (bot) {
      target = "bot"
      point = bot
    }
  } else if (choicesFor(phase, boss).includes(choice)) {
    target = choice
  }
  if (!target) target = autoObjective(phase, boss, player.slot)
  if (!target) return null
  if (!point) point = objectivePoint(target, player.slot)

  // Screen space: cells are taller than wide, and rows grow downward.
  const angle = Math.atan2(
    (origin.row - point.row) * ASPECT,
    point.col - origin.col,
  )
  return { target, col: point.col, row: point.row, angle }
}
