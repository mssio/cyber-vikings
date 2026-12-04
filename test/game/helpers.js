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

// The repo's config plus a `recorder` entity that keeps every listed event it hears,
// so a test can see what the simulation announced: `events("phaseChange")`.
export const RECORDED = [
  "battleStart",
  "lobbyEnter",
  "playerFired",
  "shotHit",
  "damageDealt",
  "botDestroyed",
  "playerHit",
  "phaseChange",
  "roundEnd",
  "breachStart",
  "breachEnd",
  "breachBonus",
  "cliScored",
]

export function recordingConfig(config) {
  const Recorder = Object.fromEntries(
    RECORDED.map((name) => [
      name,
      (entity, payload) => {
        entity.events.push({ name, payload })
      },
    ]),
  )
  return {
    ...config,
    types: { ...config.types, Recorder },
    entities: {
      ...config.entities,
      recorder: { type: "Recorder", events: [] },
    },
  }
}

export const events = (game, name) =>
  game
    .entity("recorder")
    .events.filter((e) => e.name === name)
    .map((e) => e.payload)

// Sets fields on an entity directly, for a given that no event produces yet.
export const patch = (game, id, fields) =>
  game.notify("patch", { id, ...fields }).step()
