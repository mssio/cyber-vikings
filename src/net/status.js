// What one phone needs to draw its controller, built from the host's game state.
// Sent about 10 times a second per phone, so it stays small and flat.

import { choicesFor, resolveTarget } from "../game/geometry.js"

const OBJECTIVES = { 1: "FIREWALL", 2: "COOLING", 3: "AI CORE" }

const round = (value, decimals) => {
  const f = 10 ** decimals
  return Math.round((value ?? 0) * f) / f
}

const byDamage = (a, b) => b.dmg - a.dmg || a.slot - b.slot

/**
 * @param {Object} state - The engine's entities (`engine.getState()`).
 * @param {string} id - The phone's player id.
 * @returns {Object|null} The status payload, or null for a player the game doesn't know.
 */
export function statusFor(state, id) {
  const me = state?.crew?.players?.[id]
  if (!me) return null

  const { game, fx, boss, combat } = state
  const battle = game.state === "battle"
  const world = { phase: game.phase, boss, bots: combat?.bots ?? [] }
  const aim = battle && boss ? resolveTarget(me, world) : null
  const online = Object.values(state.crew.players).filter(
    (p) => p.offline === null || p.id === id,
  )
  const ranked = online.sort(byDamage)

  return {
    scene: game.state,
    phase: game.phase,
    name: me.name,
    slot: me.slot,
    color: me.color,
    conn: round(me.conn, 2),
    dmg: me.dmg,
    rank: ranked.indexOf(me) + 1,
    crew: online.filter((p) => p.offline === null).length,
    frozen: round(me.frozen, 1),
    down: round(me.down, 1),
    fireReady: !(me.frozen > 0 || me.down > 0),
    objective:
      game.state === "battle" ? (OBJECTIVES[game.phase] ?? null) : null,
    feed: fx?.feed ?? "",
    // Target buttons: what can be picked now, what the phone picked, and what the
    // turret is actually shooting ("bot" while defending).
    choices: battle && boss ? choicesFor(game.phase, boss) : [],
    choice: me.target ?? "auto",
    target: aim?.target ?? null,
    // Seconds left on the countdown or the result screen, for the phone's overlay.
    timer: round(game.timer, 1),
  }
}
