// The breach between phases and the round's recap.
//
// When a phase falls the boss announces `breachStart`: the director pauses the
// battle and this entity asks the whole crew one question. It ends when everyone
// online has answered or BREACH.ask runs out, scores the right answers (the
// fastest get extra), shows the answer for BREACH.reveal seconds, then announces
// `breachEnd`. `asked` lists every question that came up this round, in order,
// for the end screen's recap.

import { BREACH } from "../constants.js"
import { pickQuestion, questionById } from "../questions.js"

const onlineIds = (crew) =>
  Object.values(crew?.players ?? {})
    .filter((p) => p.offline === null)
    .map((p) => p.id)

function noteAsked(entity, q) {
  if (q && !entity.asked.includes(q)) entity.asked.push(q)
}

function resolve(entity, api) {
  const breach = entity.breach
  const question = questionById(breach.q)
  const answers = Object.entries(breach.answers)
  const right = answers
    .filter(([, a]) => a.choice === question.answer)
    .sort(([, a], [, b]) => a.t - b.t)

  right.forEach(([id], i) => {
    const points = BREACH.points + (BREACH.speedPoints[i] ?? 0)
    api.notify("cliScored", { id, points, correct: true })
  })

  const success = answers.length > 0 && right.length * 2 > answers.length
  if (success) api.notify("breachBonus", { fraction: BREACH.bonus })

  breach.stage = "reveal"
  breach.revealAt = breach.t
  breach.result = {
    success,
    right: right.length,
    answered: answers.length,
    fastest: right[0]?.[0] ?? null,
  }
}

export const Quiz = {
  battleStart(entity) {
    entity.breach = null
    entity.asked = []
  },

  lobbyEnter(entity) {
    entity.breach = null
  },

  questionAsked(entity, { q } = {}) {
    noteAsked(entity, q)
  },

  breachStart(entity) {
    const question = pickQuestion(entity.asked)
    entity.breach = {
      q: question.id,
      t: 0,
      stage: "ask",
      answers: {},
      result: null,
      revealAt: 0,
    }
    noteAsked(entity, question.id)
  },

  playerAnswer(entity, { id, q, choice } = {}, api) {
    const breach = entity.breach
    if (!breach || breach.stage !== "ask" || q !== breach.q) return
    if (!onlineIds(api.getEntity("crew")).includes(id)) return
    if (breach.answers[id]) return // one answer each
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) return
    breach.answers[id] = { choice, t: breach.t }
  },

  update(entity, dt, api) {
    const breach = entity.breach
    if (!breach) return
    breach.t += dt

    if (breach.stage === "ask") {
      const online = onlineIds(api.getEntity("crew"))
      const allIn =
        online.length > 0 && online.every((id) => breach.answers[id])
      if (allIn || breach.t >= BREACH.ask) resolve(entity, api)
      return
    }

    if (breach.t - breach.revealAt >= BREACH.reveal) {
      entity.breach = null
      api.notify("breachEnd")
    }
  },
}
