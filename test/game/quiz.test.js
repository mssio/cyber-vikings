import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, test } from "vitest"

import gameConfig from "@/game.ijs"
import { BREACH, QUIZ } from "@/game/constants.js"
import { questionById, QUESTIONS } from "@/game/questions.js"
import { leaderboard } from "@/game/score.js"
import { statusFor } from "@/net/status.js"

import {
  events,
  IDS,
  patch,
  player,
  recordingConfig,
  startBattle,
} from "./helpers.js"

let game
beforeEach(() => {
  game = createGame(recordingConfig(gameConfig))
})

const director = () => game.entity("game")
const quiz = () => game.entity("quiz")
const wrongFor = (q) => (questionById(q).answer + 1) % 4
const answer = (id, q, choice) =>
  game.notify("playerAnswer", { id, q, choice }).step()

const freeze = (id = IDS[0]) =>
  game.notify("playerHit", { id, frozen: true }).step()

// Knocks the firewall down with one last hit, which opens the first breach.
const breakFirewall = () => {
  patch(game, "boss", { hp: { ...game.entity("boss").hp, firewall: 1 } })
  game
    .notify("shotHit", {
      target: "firewall",
      ownerId: IDS[0],
      col: 50,
      row: 26,
    })
    .step()
}

describe("question bank", () => {
  test("every question is well formed and unique", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(30)
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length)
    for (const q of QUESTIONS) {
      expect(q.id).toMatch(/^[a-z0-9-]{1,24}$/)
      expect(q.choices).toHaveLength(4)
      expect(new Set(q.choices).size, q.id).toBe(4)
      expect([0, 1, 2, 3]).toContain(q.answer)
      expect(q.explain.length, q.id).toBeLessThanOrEqual(44)
      // read at a glance, mid-battle
      expect(q.prompt.length, q.id).toBeLessThanOrEqual(30)
      for (const c of q.choices) expect(c.length, q.id).toBeLessThanOrEqual(16)
    }
  })
})

describe("rate-limited: answer to recover", () => {
  test("a freeze puts a question on the phone", () => {
    startBattle(game, 1)
    freeze()
    const { quiz: q } = statusFor(game.state(), IDS[0])
    game.check(q?.kind === "recover", "a recovery question")
    expect(q.choices).toHaveLength(4)
    game.check(quiz().asked.includes(q.q), "it joins the recap")
  })

  test("a right answer unfreezes at once and scores", () => {
    startBattle(game, 1)
    freeze()
    const { q } = player(game, IDS[0]).quiz
    answer(IDS[0], q, questionById(q).answer)
    const me = player(game, IDS[0])
    game.check(me.frozen === false, "unfrozen")
    game.check(me.quiz === null, "question gone")
    game.check(me.cli === QUIZ.recoverPoints, "points")
    game.check(me.correct === 1, "counted right")
  })

  test("a wrong answer locks for 1 s, shows the answer, then a new question", () => {
    startBattle(game, 1)
    freeze()
    const { q } = player(game, IDS[0]).quiz
    // when
    answer(IDS[0], q, wrongFor(q))
    // then
    game.check(player(game, IDS[0]).frozen === true, "still frozen")
    const locked = statusFor(game.state(), IDS[0]).quiz
    game.check(locked.lock > QUIZ.lock - 0.1, "locked for 1 s")
    game.check(locked.reveal?.answer === questionById(q).answer, "shows it")
    // mashing during the lock does nothing, even the right answer
    answer(IDS[0], q, questionById(q).answer)
    game.check(player(game, IDS[0]).frozen, "locked answers are ignored")
    // after the lock: a different question, open again, still frozen
    game.advance(QUIZ.lock + 0.05)
    const me = player(game, IDS[0])
    game.check(me.frozen === true, "still frozen")
    game.check(me.quiz.q !== q && me.quiz.lock === 0, "a new question")
  })

  test("only a right answer revives: wrong answers just cost 1 s each", () => {
    startBattle(game, 1)
    freeze()
    for (let i = 0; i < 3; i++) {
      const { q } = player(game, IDS[0]).quiz
      answer(IDS[0], q, wrongFor(q))
      game.advance(QUIZ.lock + 0.05)
    }
    game.check(player(game, IDS[0]).frozen === true, "still rate-limited")
    const { q } = player(game, IDS[0]).quiz
    answer(IDS[0], q, questionById(q).answer)
    game.check(player(game, IDS[0]).frozen === false, "revived by the answer")
  })

  test("an unanswered question keeps the turret frozen", () => {
    startBattle(game, 1)
    freeze()
    game.advance(30)
    game.check(player(game, IDS[0]).frozen === true, "still rate-limited")
  })

  test("a second freeze while frozen keeps the same question", () => {
    startBattle(game, 1)
    freeze()
    const { q } = player(game, IDS[0]).quiz
    freeze()
    game.check(player(game, IDS[0]).quiz.q === q, "same question")
  })

  test("answers to a stale question are ignored", () => {
    startBattle(game, 1)
    freeze()
    const stale = QUESTIONS.find((x) => x.id !== player(game, IDS[0]).quiz.q)
    answer(IDS[0], stale.id, stale.answer)
    game.check(player(game, IDS[0]).frozen === true, "still frozen")
  })
})

describe("breach between phases", () => {
  test("the firewall falling pauses the battle", () => {
    startBattle(game, 2)
    breakFirewall()
    game.check(director().state === "breach", "breach")
    game.check(director().phase === 2, "the next phase is set")
    game.check(quiz().breach?.stage === "ask", "a question is up")
    const training = director().training
    const { bots, shots } = game.entity("combat")
    game.check(bots.length === 0 && shots.length === 0, "the field is clear")
    game.advance(5)
    game.check(director().training === training, "training holds")
    game.check(game.entity("combat").bots.length === 0, "no bots spawn")
    const { quiz: q } = statusFor(game.state(), IDS[1])
    game.check(q?.kind === "breach" && q.choices.length === 4, "on phones")
  })

  test("a majority right damages the next objective and scores the fastest most", () => {
    startBattle(game, 3)
    breakFirewall()
    const { q } = quiz().breach
    const right = questionById(q).answer
    const cool0 = game.entity("boss").hp.cool0
    // when: P1 right first, P0 right second, P2 wrong
    answer(IDS[1], q, right)
    game.advance(0.5)
    answer(IDS[0], q, right)
    answer(IDS[2], q, wrongFor(q))
    // then: everyone answered, so it resolves at once
    game.check(quiz().breach.stage === "reveal", "the answer shows")
    game.check(quiz().breach.result.success, "the crew got it")
    const cut = Math.round(game.entity("boss").max.cool0 * BREACH.bonus)
    expect(game.entity("boss").hp.cool0).toBe(cool0 - cut)
    expect(player(game, IDS[1]).cli).toBe(BREACH.points + BREACH.speedPoints[0])
    expect(player(game, IDS[0]).cli).toBe(BREACH.points + BREACH.speedPoints[1])
    expect(player(game, IDS[2]).cli).toBe(0)
    // and the battle resumes after the reveal
    game.advance(BREACH.reveal + 0.1)
    game.check(director().state === "battle", "back to the fight")
    game.check(quiz().breach === null, "breach over")
  })

  test("a minority right gives no bonus", () => {
    startBattle(game, 3)
    breakFirewall()
    const { q } = quiz().breach
    answer(IDS[0], q, questionById(q).answer)
    answer(IDS[1], q, wrongFor(q))
    answer(IDS[2], q, wrongFor(q))
    game.check(!quiz().breach.result.success, "the crew missed")
    game.check(events(game, "breachBonus").length === 0, "no bonus")
    expect(player(game, IDS[0]).cli).toBe(BREACH.points + BREACH.speedPoints[0])
  })

  test("each player answers once; nobody answering times out", () => {
    startBattle(game, 2)
    breakFirewall()
    const { q } = quiz().breach
    answer(IDS[0], q, wrongFor(q))
    answer(IDS[0], q, questionById(q).answer)
    expect(quiz().breach.answers[IDS[0]].choice).toBe(wrongFor(q))
    game.advance(BREACH.ask + BREACH.reveal + 0.2)
    game.check(director().state === "battle", "the breach timed out")
    expect(events(game, "breachEnd")).toHaveLength(1)
  })

  test("the towers falling opens the second breach, the core wins outright", () => {
    startBattle(game, 1)
    breakFirewall()
    game.advance(BREACH.ask + BREACH.reveal + 0.2)
    patch(game, "boss", {
      hp: { ...game.entity("boss").hp, cool0: 0, cool1: 1 },
    })
    game.notify("shotHit", { target: "cool1", ownerId: IDS[0] }).step()
    game.check(director().state === "breach", "second breach")
    expect(quiz().asked).toHaveLength(2)
    game.advance(BREACH.ask + BREACH.reveal + 0.2)
    patch(game, "boss", { hp: { ...game.entity("boss").hp, core: 1 } })
    game.notify("shotHit", { target: "core", ownerId: IDS[0] }).step()
    game.check(director().state === "win", "no breach after the core")
    expect(events(game, "breachStart")).toHaveLength(2)
  })
})

describe("leaderboard", () => {
  test("ranks by damage plus CLI points, then damage, then turret", () => {
    const players = [
      { name: "a", slot: 0, dmg: 100, cli: 0 },
      { name: "b", slot: 1, dmg: 60, cli: 60 },
      { name: "c", slot: 2, dmg: 80, cli: 30 },
      { name: "d", slot: 3, dmg: 80, cli: 30 },
    ]
    expect(leaderboard(players).map((p) => p.name)).toEqual([
      "b",
      "c",
      "d",
      "a",
    ])
  })

  test("phones see their rank and score", () => {
    startBattle(game, 2)
    patch(game, "crew", {
      players: {
        [IDS[0]]: { ...player(game, IDS[0]), dmg: 10, cli: 0 },
        [IDS[1]]: { ...player(game, IDS[1]), dmg: 5, cli: 20 },
      },
    })
    const me = statusFor(game.state(), IDS[0])
    expect(me.score).toBe(10)
    expect(me.rank).toBe(2)
    expect(statusFor(game.state(), IDS[1]).rank).toBe(1)
  })

  test("a new battle clears points and the recap", () => {
    startBattle(game, 1)
    freeze()
    const { q } = player(game, IDS[0]).quiz
    answer(IDS[0], q, questionById(q).answer)
    game.notify("roundEnd", { result: "lose" }).step()
    game.notify("roundStart").step().notify("roundStart").step().advance(3.1)
    game.check(player(game, IDS[0]).cli === 0, "points reset")
    game.check(quiz().asked.length === 0, "recap reset")
  })
})
