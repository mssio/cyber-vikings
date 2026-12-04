import { describe, expect, test } from "vitest"

import { renderStatus } from "@/join/view.js"

function makeRoot() {
  const root = document.createElement("div")
  document.body.appendChild(root)
  return root
}

function makeStatus(overrides = {}) {
  return {
    scene: "battle",
    phase: 1,
    name: "ANA",
    slot: 0,
    color: "#4fc3f7",
    conn: 0.85,
    dmg: 42,
    rank: 2,
    crew: 5,
    frozen: 0,
    down: 0,
    fireReady: true,
    objective: "FIREWALL",
    choices: ["firewall", "defend"],
    choice: "auto",
    target: "firewall",
    feed: "ANA deleted a bot",
    ...overrides,
  }
}

describe("phone controller view", () => {
  test("renderStatus sets name and conn", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ name: "ANA", conn: 0.85 }), "connected")

    const hdr = root.querySelector("#hdr")
    expect(hdr.textContent).toContain(">_ ANA")
    expect(hdr.textContent).toContain("conn 85%")
    expect(root.querySelector("#me").textContent).toContain("your dmg: 42")
    expect(root.querySelector("#me").textContent).toContain(
      "crew rank: #2 of 5",
    )
    expect(root.querySelector("#feed").textContent).toContain(
      "ANA deleted a bot",
    )
    expect(root.querySelector("#overlay").hidden).toBe(true)
  })

  test("rate-limited overlay shows when frozen > 0", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({ frozen: true, fireReady: false }),
      "connected",
    )

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("rate-limited")
    expect(overlay.textContent).toContain("!! RATE LIMITED !!")
    expect(overlay.textContent).toContain("answer a question to recover")
    expect(overlay.textContent).toContain("HTTP 429")
  })

  test("down overlay shows when down > 0", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ down: 3.5, fireReady: false }), "connected")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("down")
    expect(overlay.textContent).toContain("CONNECTION LOST")
  })

  test("hostMissing overlay", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus(), "hostMissing")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("hostMissing")
    expect(overlay.textContent).toContain("waiting for host…")
  })

  test("full overlay", () => {
    const root = makeRoot()
    renderStatus(root, null, "full")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("full")
    expect(overlay.textContent).toContain("crew full: try next round")
  })

  test("lobby overlay text", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ scene: "lobby" }), "connected")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("lobby")
    expect(overlay.textContent).toContain("connected ✓, waiting for host")
  })

  test("win and lose overlays show result, dmg, and rank", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({ scene: "win", dmg: 120, rank: 1, crew: 4 }),
      "connected",
    )

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("win")
    expect(overlay.textContent).toContain("THE CREW WINS")
    expect(overlay.textContent).toContain("120")
    expect(overlay.textContent).toContain("#1 of 4")

    renderStatus(
      root,
      makeStatus({ scene: "lose", dmg: 60, rank: 3, crew: 4 }),
      "connected",
    )
    expect(overlay.dataset.mode).toBe("lose")
    expect(overlay.textContent).toContain("OMNIMIND-9")
    expect(overlay.textContent).toContain("60")
  })

  test("the end screen shows the phone's score and rank", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({
        scene: "win",
        dmg: 80,
        score: 125,
        correct: 2,
        rank: 1,
        crew: 3,
      }),
      "connected",
    )
    const text = root.querySelector("#overlay").textContent
    expect(text).toContain("#1 of 3 · score 125")
    expect(text).toContain("2 right answers")
  })

  const recover = (extra = {}) => ({
    kind: "recover",
    q: "ps",
    prompt: "which command lists every process?",
    choices: ["ls", "ps aux", "cd /proc", "chmod"],
    lock: 0,
    reveal: null,
    ...extra,
  })

  test("rate-limited with a question: the question replaces the overlay", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({ frozen: 2.4, fireReady: false, quiz: recover() }),
      "connected",
    )
    const quiz = root.querySelector("#quiz")
    expect(quiz.hidden).toBe(false)
    expect(root.querySelector("#overlay").hidden).toBe(true)
    expect(quiz.dataset.q).toBe("ps")
    expect(quiz.textContent).toContain("RATE LIMITED")
    expect(quiz.textContent).toContain("which command lists every process?")
    const buttons = [...quiz.querySelectorAll(".quiz-choice")]
    expect(buttons.map((b) => b.textContent)).toEqual([
      "ls",
      "ps aux",
      "cd /proc",
      "chmod",
    ])
    expect(buttons.every((b) => !b.disabled)).toBe(true)
  })

  test("a wrong answer locks the buttons and shows the right one", () => {
    const root = makeRoot()
    const quiz = recover({
      lock: 1.6,
      reveal: { answer: 1, explain: "ps aux: list every running process" },
    })
    renderStatus(root, makeStatus({ frozen: 2.4, quiz }), "connected")
    const panel = root.querySelector("#quiz")
    const buttons = [...panel.querySelectorAll(".quiz-choice")]
    expect(buttons.every((b) => b.disabled)).toBe(true)
    expect(buttons[1].classList.contains("right")).toBe(true)
    expect(panel.textContent).toContain("wrong — next question in 2s")
    expect(panel.textContent).toContain("ps aux: list every running process")
  })

  test("a breach question locks once answered and shows the result", () => {
    const root = makeRoot()
    const breach = {
      kind: "breach",
      q: "ps",
      prompt: "which command lists every process?",
      choices: ["ls", "ps aux", "cd /proc", "chmod"],
      picked: null,
      left: 6.2,
      reveal: null,
    }
    renderStatus(
      root,
      makeStatus({ scene: "breach", quiz: breach }),
      "connected",
    )
    const panel = root.querySelector("#quiz")
    expect(panel.textContent).toContain("BREACH · 7s")
    expect(panel.querySelector(".quiz-choice").disabled).toBe(false)

    renderStatus(
      root,
      makeStatus({ scene: "breach", quiz: { ...breach, picked: 1 } }),
      "connected",
    )
    expect(panel.querySelector(".quiz-choice").disabled).toBe(true)
    expect(panel.querySelectorAll(".quiz-choice")[1].classList).toContain(
      "picked",
    )

    const reveal = {
      answer: 1,
      explain: "ps aux: list every running process",
      success: true,
    }
    renderStatus(
      root,
      makeStatus({
        scene: "breach",
        quiz: { ...breach, picked: 1, left: 0, reveal },
      }),
      "connected",
    )
    expect(panel.textContent).toContain("CREW BREACHED")

    renderStatus(root, makeStatus({ quiz: null }), "connected")
    expect(panel.hidden).toBe(true)
  })

  test("a paused big screen hides the question and says so", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({ scene: "breach", paused: true, quiz: recover() }),
      "connected",
    )
    expect(root.querySelector("#quiz").hidden).toBe(true)
    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("paused")
    expect(overlay.textContent).toContain("BIG SCREEN PAUSED")
  })

  test("--me color applied", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ color: "#ffd54f" }), "connected")

    expect(root.style.getPropertyValue("--me")).toBe("#ffd54f")
  })

  test("idempotent: #fire and target buttons keep their identity", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus(), "connected")
    const fireEl = root.querySelector("#fire")
    const defend = root.querySelector('[data-target="defend"]')
    for (let i = 0; i < 10; i++) {
      renderStatus(
        root,
        makeStatus({ dmg: i * 5, frozen: i === 5 ? 1.2 : 0 }),
        i === 7 ? "reconnecting" : "connected",
      )
      expect(root.querySelector("#fire")).toBe(fireEl)
      expect(root.querySelector('[data-target="defend"]')).toBe(defend)
    }
  })

  test("shows only the targets that can be picked now", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({ choices: ["cool0", "cool1", "defend"], target: "cool1" }),
    )
    const visible = [...root.querySelectorAll(".target")]
      .filter((b) => !b.hidden)
      .map((b) => b.dataset.target)
    expect(visible).toEqual(["cool0", "cool1", "defend"])
    expect(root.querySelector('[data-target="cool1"]').classList).toContain(
      "active",
    )
  })

  test("defending lights up DEFEND and marks the player's pick", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ choice: "defend", target: "bot" }))
    const defend = root.querySelector('[data-target="defend"]')
    expect(defend.classList).toContain("active")
    expect(defend.classList).toContain("chosen")
  })

  test("outside battle the targets wait", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ scene: "lobby", choices: [] }))
    expect([...root.querySelectorAll(".target")].every((b) => b.hidden)).toBe(
      true,
    )
    expect(root.querySelector(".targets-idle").hidden).toBe(false)
  })
})
