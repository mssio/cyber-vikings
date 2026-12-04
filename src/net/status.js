// What one phone needs to draw its controller, built from the host's game state.
// Sent about 10 times a second per phone, so it stays small and flat.

import { BREACH } from "../game/constants.js"
import { choicesFor, resolveTarget } from "../game/geometry.js"
import { questionById } from "../game/questions.js"
import { leaderboard, scoreOf } from "../game/score.js"

const OBJECTIVES = { 1: "FIREWALL", 2: "COOLING", 3: "AI CORE" }

const round = (value, decimals) => {
  const f = 10 ** decimals
  return Math.round((value ?? 0) * f) / f
}

// The question on this phone, if any: the crew-wide breach question, or the
// player's own while rate-limited. Answers stay on the host until they count.
function quizFor(state, me) {
  const { game, quiz } = state
  const breach = quiz?.breach
  if (game.state === "breach" && breach) {
    const question = questionById(breach.q)
    if (!question) return null
    const reveal = breach.stage === "reveal"
    const mine = breach.answers[me.id]
    return {
      kind: "breach",
      q: question.id,
      prompt: question.prompt,
      choices: question.choices,
      picked: mine?.choice ?? null,
      left: reveal ? 0 : round(Math.max(0, BREACH.ask - breach.t), 1),
      reveal: reveal
        ? {
            answer: question.answer,
            explain: question.explain,
            success: breach.result?.success ?? false,
          }
        : null,
    }
  }
  if (game.state === "battle" && me.frozen > 0 && me.quiz) {
    const question = questionById(me.quiz.q)
    if (!question) return null
    const locked = me.quiz.lock > 0
    return {
      kind: "recover",
      q: question.id,
      prompt: question.prompt,
      choices: question.choices,
      lock: round(me.quiz.lock, 1),
      left: round(me.frozen, 1),
      // After a wrong answer: the right one, while the buttons are locked.
      reveal: locked
        ? { answer: question.answer, explain: question.explain }
        : null,
    }
  }
  return null
}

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
  const ranked = leaderboard(online)

  return {
    scene: game.state,
    phase: game.phase,
    name: me.name,
    slot: me.slot,
    color: me.color,
    conn: round(me.conn, 2),
    dmg: me.dmg,
    score: scoreOf(me),
    correct: me.correct ?? 0,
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
    // Seconds left on the countdown, for the phone's overlay.
    timer: round(game.timer, 1),
    quiz: quizFor(state, me),
  }
}
