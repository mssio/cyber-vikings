// Shared setup for the simulation tests: fixed v4 ids and a crew join.
export const IDS = Array.from(
  { length: 13 },
  (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
)

export const ids = (n) => IDS.slice(0, n)

export const join = (game, n) => {
  ids(n).forEach((id, i) => game.notify("playerJoin", { id, name: "P" + i }))
  return game.step()
}

export const player = (game, id) => game.entity("crew").players[id]

// Joins n players, starts the round and runs the countdown into the battle.
export const startBattle = (game, n) => {
  join(game, n)
  game.notify("roundStart").step()
  return game.advance(3.1)
}
