// The shared contract for every lane: layout, balance and timing.
// Grid coordinates: (col, row) floats, row 0 at the top, row grows downward.

export const GRID = { cols: 100, rows: 42 }
export const CELL = { w: 15, h: 26 } // px; aspect = CELL.h / CELL.w
export const GAME_SIZE = [GRID.cols * CELL.w, GRID.rows * CELL.h] // 1500 × 1092

export const MAX_PLAYERS = 12
export const SLOT_ORDER = [0, 11, 5, 6, 2, 9, 3, 8, 1, 10, 4, 7]
export const SLOT_COLS = [6, 14, 22, 30, 38, 46, 54, 62, 70, 78, 86, 94]
export const TURRET_ROW = 33
// Index = slot.
export const PALETTE = [
  "#4fc3f7",
  "#ffd54f",
  "#81c784",
  "#f48fb1",
  "#ff8a65",
  "#b388ff",
  "#4dd0e1",
  "#dce775",
  "#f06292",
  "#a1887f",
  "#90caf9",
  "#ffb74d",
]

export const REGIONS = {
  building: { col: 30, row: 8, w: 40, h: 15 },
  core: { col: 36, row: 11, w: 28, h: 7 },
  cool0: { col: 16, row: 9, w: 11, h: 7 },
  cool1: { col: 73, row: 9, w: 11, h: 7 },
  firewall: { col: 14, row: 25, w: 72, h: 2 },
}
export const PORT_COLS = [38, 50, 61]
export const PORT_ROW = 23

export const SHOT = { speed: 40, cooldown: 1 / 3, damage: 1 } // speed in cells/s

// HP is per player: each phase falls in PHASE_SECONDS when the whole crew holds
// fire on it. The two cooling towers share one phase, so each gets half.
export const PHASE_SECONDS = 10
const PHASE_HP = Math.round((PHASE_SECONDS * SHOT.damage) / SHOT.cooldown) // 60
export const BASE_HP = {
  firewall: PHASE_HP,
  cool0: PHASE_HP / 2,
  cool1: PHASE_HP / 2,
  core: PHASE_HP,
}
export const BOT = {
  speed: 2.4,
  steer: 0.7,
  reachRow: 32,
  connLoss: 0.3,
  freezeChance: 0.5, // a frozen (rate-limited) turret stays down until its quiz is answered right
  spawn: { 1: 2.0, 2: 1.6, 3: 1.1 },
}
export const CONN = { regen: 0.06, downTime: 5, downRestore: 0.5 }
export const TRAINING = { start: 0.1, rate: 0.005, rateCore: 0.006 }
export const TIMING = { countdown: 3, reserve: 60, statusMs: 100 }

// CLI questions. A rate-limited player stays frozen until they answer one right;
// a wrong answer shows the answer for `lock` seconds, then a new question comes up.
export const QUIZ = { lock: 1, recoverPoints: 10 }
// The breach between phases: everyone answers one question while the battle
// pauses (`ask` s at most), then the answer shows for `reveal` s. If most of the
// answering crew is right, the next objective loses `bonus` of its max HP.
export const BREACH = {
  ask: 9,
  reveal: 3,
  bonus: 0.2,
  points: 20,
  speedPoints: [15, 10, 5], // extra for the fastest right answers
}
export const AIM = { min: 0.15, max: Math.PI - 0.15 } // radians, 0 = right, π/2 = up

export const hpScale = (players) => Math.max(1, players)

// Same hash as the mockup: a firewall column survives while its hash is below the
// firewall's remaining HP fraction, so gaps open in a stable, scattered pattern.
export const firewallCellAlive = (col, fraction) => {
  const s = Math.sin(col * 12.9898) * 43758.5453
  return s - Math.floor(s) < fraction
}
