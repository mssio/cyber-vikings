import { MAX_PLAYERS } from "../game/constants.js"

// Target buttons, in display order. Only the ones in `status.choices` are shown.
export const TARGET_LABELS = {
  firewall: "FIREWALL",
  cool0: "COOL #1",
  cool1: "COOL #2",
  core: "AI CORE",
  defend: "🛡 DEFEND",
}

function createEl(tag, attrs = {}, text = "") {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v
    else if (k === "hidden") el.hidden = Boolean(v)
    else el.setAttribute(k, v)
  }
  if (text) el.textContent = text
  return el
}

/**
 * Lazily creates the controller DOM structure inside `root` once.
 * Subsequent calls reuse the existing elements so a held `#fire` is never
 * interrupted.
 *
 * @param {HTMLElement} root
 */
export function ensureControllerDom(root) {
  if (root.querySelector("#fire")) return

  const hdr = createEl("header", { id: "hdr" })
  hdr.append(
    createEl("span", { class: "hdr-name" }, ">_ HACKER"),
    createEl("span", { class: "hdr-conn" }, "conn 100%"),
  )

  const targets = createEl("section", { id: "targets" })
  targets.append(createEl("div", { class: "targets-label" }, "TARGET"))
  const grid = createEl("div", { class: "targets-grid" })
  for (const [which, label] of Object.entries(TARGET_LABELS)) {
    grid.append(
      createEl(
        "button",
        { class: "target", type: "button", "data-target": which, hidden: true },
        label,
      ),
    )
  }
  targets.append(
    grid,
    createEl(
      "div",
      { class: "targets-idle" },
      "targets unlock when the battle starts",
    ),
  )

  const fire = createEl("button", { id: "fire", type: "button" }, "$ ./exploit")

  const special = createEl("section", { id: "special", hidden: true })
  const vote = createEl("section", { id: "vote", hidden: true })

  const me = createEl("section", { id: "me" })
  me.append(
    createEl("span", { class: "me-dmg" }, "your dmg: 0"),
    createEl("span", { class: "me-rank" }, "crew rank: #1 of 1"),
  )

  const feed = createEl("footer", { id: "feed" })

  // A CLI question: the player's own while rate-limited, or the crew's in a breach.
  const quiz = createEl("section", { id: "quiz", hidden: true })
  const quizChoices = createEl("div", { class: "quiz-choices" })
  for (let i = 0; i < 4; i++) {
    quizChoices.append(
      createEl("button", {
        class: "quiz-choice",
        type: "button",
        "data-index": i,
      }),
    )
  }
  quiz.append(
    createEl("div", { class: "quiz-head" }),
    createEl("div", { class: "quiz-prompt" }),
    quizChoices,
    createEl("div", { class: "quiz-note" }),
    createEl("div", { class: "quiz-explain" }),
  )

  const overlay = createEl("div", { id: "overlay", hidden: true })
  const overlayBox = createEl("div", { class: "overlay-box" })
  overlayBox.append(
    createEl("div", { class: "overlay-title" }),
    createEl("div", { class: "overlay-body" }),
    createEl("div", { class: "overlay-sub" }),
  )
  overlay.append(overlayBox)

  root.append(hdr, targets, fire, special, vote, me, feed, quiz, overlay)
}

function resolveOverlay(status, connState) {
  if (connState === "full") {
    return {
      mode: "full",
      title: "CREW FULL",
      body: "crew full: try next round",
      sub: `max ${MAX_PLAYERS} hackers online`,
    }
  }

  if (connState === "hostMissing") {
    return {
      mode: "hostMissing",
      title: "HOST OFFLINE",
      body: "waiting for host…",
      sub: "stay connected — you will rejoin automatically",
    }
  }

  if (connState === "reconnecting") {
    return {
      mode: "reconnecting",
      title: "RECONNECTING",
      body: "reconnecting…",
      sub: "holding your turret slot",
    }
  }

  if (!status && connState === "connecting") {
    return {
      mode: "reconnecting",
      title: "CONNECTING",
      body: "connecting…",
      sub: "linking terminal to OMNIMIND-9",
    }
  }

  if (!status) return null

  if (status.paused) {
    return {
      mode: "paused",
      title: "BIG SCREEN PAUSED",
      body: "the game waits for the big screen",
      sub: "its tab must stay open and visible",
    }
  }

  if (status.scene === "lobby") {
    const slotNum = typeof status.slot === "number" ? status.slot + 1 : 1
    const crewCount = status.crew ?? 1
    return {
      mode: "lobby",
      title: "CYBER VIKINGS",
      body: "connected ✓, waiting for host",
      sub: `turret #${slotNum} · crew ${crewCount}/${MAX_PLAYERS}`,
    }
  }

  if (status.scene === "countdown") {
    const secs =
      typeof status.timer === "number"
        ? Math.max(1, Math.ceil(status.timer))
        : null
    return {
      mode: "lobby",
      title: secs ? `BREACH IN ${secs}…` : "BREACH INCOMING…",
      body: "get ready to fire!",
      sub: `turret #${(status.slot ?? 0) + 1}`,
    }
  }

  if (status.scene === "win" || status.scene === "lose") {
    const win = status.scene === "win"
    return {
      mode: status.scene,
      title: win ? "THE CREW WINS" : "OMNIMIND-9 WINS",
      body: `#${status.rank ?? 1} of ${status.crew ?? 1} · score ${status.score ?? 0}`,
      sub: `dmg ${status.dmg ?? 0} · ${status.correct ?? 0} right answers · see the big screen`,
    }
  }

  // A question takes the screen instead of the overlay.
  if (status.quiz) return null

  if (status.frozen) {
    return {
      mode: "rate-limited",
      title: "!! RATE LIMITED !!",
      body: "answer a question to recover",
      sub: "HTTP 429",
    }
  }

  if ((status.down ?? 0) > 0) {
    return {
      mode: "down",
      title: "CONNECTION LOST",
      body: `reconnecting in ${status.down.toFixed(1)}s`,
      sub: "turret offline",
    }
  }

  return null
}

/**
 * Idempotently updates the phone controller DOM from the latest status payload
 * and connection state.
 *
 * @param {HTMLElement} root
 * @param {object | null} status
 * @param {"connecting"|"connected"|"full"|"hostMissing"|"reconnecting"} [connState]
 */
export function renderStatus(root, status, connState = "connected") {
  ensureControllerDom(root)

  if (status?.color) {
    root.style.setProperty("--me", status.color)
  }

  const nameEl = root.querySelector(".hdr-name")
  const connEl = root.querySelector(".hdr-conn")
  if (status) {
    nameEl.textContent = `>_ ${status.name ?? "HACKER"}`
    const connPct = Math.round(Math.max(0, Math.min(1, status.conn ?? 1)) * 100)
    connEl.textContent = `conn ${connPct}%`
    connEl.classList.toggle("low", (status.conn ?? 1) < 0.4)
  }

  const choices = status?.choices ?? []
  // The turret's real target ("bot" while defending) lights up; the phone's own
  // pick gets a marker so a player can see their choice even when it falls back.
  const shooting = status?.target === "bot" ? "defend" : status?.target
  for (const button of root.querySelectorAll(".target")) {
    const which = button.dataset.target
    button.hidden = !choices.includes(which)
    button.classList.toggle("active", which === shooting)
    button.classList.toggle("chosen", which === status?.choice)
  }
  root.querySelector(".targets-idle").hidden = choices.length > 0

  const fireEl = root.querySelector("#fire")
  if (status) {
    fireEl.classList.toggle("disabled", status.fireReady === false)
  }

  const dmgEl = root.querySelector(".me-dmg")
  const rankEl = root.querySelector(".me-rank")
  if (status) {
    dmgEl.textContent = `your dmg: ${status.dmg ?? 0}`
    rankEl.textContent = `crew rank: #${status.rank ?? 1} of ${status.crew ?? 1}`
  }

  const feedEl = root.querySelector("#feed")
  feedEl.textContent = status?.feed ? `> ${status.feed}` : ""

  // While the big screen is paused, answers would not count: hide the question.
  renderQuiz(
    root.querySelector("#quiz"),
    status?.paused ? null : (status?.quiz ?? null),
  )

  const overlay = root.querySelector("#overlay")
  const modal = resolveOverlay(status, connState)
  if (!modal) {
    overlay.hidden = true
    overlay.dataset.mode = ""
  } else {
    overlay.hidden = false
    overlay.dataset.mode = modal.mode
    overlay.querySelector(".overlay-title").textContent = modal.title
    overlay.querySelector(".overlay-body").textContent = modal.body
    overlay.querySelector(".overlay-sub").textContent = modal.sub
  }
}

function quizNote(quiz) {
  if (quiz.kind === "recover") {
    if (quiz.reveal)
      return ["✗ wrong — next question in " + Math.ceil(quiz.lock) + "s", "bad"]
    return ["answer right to get your turret back", ""]
  }
  if (quiz.reveal) {
    return quiz.reveal.success
      ? ["✓ CREW BREACHED — next target damaged", "good"]
      : ["✗ BREACH FAILED — most of the crew missed", "bad"]
  }
  if (quiz.picked !== null)
    return ["answer locked in — waiting for the crew…", ""]
  return [`one answer each · fastest right answers score most`, ""]
}

/**
 * Shows the current question, or hides the panel. Buttons lock while an answer
 * is in, after a wrong answer (2 s), and once the right answer is revealed.
 *
 * @param {HTMLElement} panel
 * @param {object | null} quiz - `status.quiz`
 */
export function renderQuiz(panel, quiz) {
  panel.hidden = !quiz
  if (!quiz) {
    panel.dataset.q = ""
    return
  }
  panel.dataset.q = quiz.q
  panel.dataset.kind = quiz.kind

  const head =
    quiz.kind === "recover"
      ? "!! RATE LIMITED (HTTP 429)"
      : `>_ BREACH · ${quiz.reveal ? "result" : Math.ceil(quiz.left) + "s"}`
  panel.querySelector(".quiz-head").textContent = head
  panel.querySelector(".quiz-prompt").textContent = `$ ${quiz.prompt}`

  const locked =
    quiz.reveal !== null ||
    (quiz.kind === "recover" && quiz.lock > 0) ||
    (quiz.kind === "breach" && quiz.picked !== null)
  const answer = quiz.reveal?.answer
  for (const button of panel.querySelectorAll(".quiz-choice")) {
    const i = Number(button.dataset.index)
    button.textContent = quiz.choices[i] ?? ""
    button.disabled = locked
    button.classList.toggle("picked", quiz.picked === i)
    button.classList.toggle("right", answer === i)
  }

  const [note, tone] = quizNote(quiz)
  const noteEl = panel.querySelector(".quiz-note")
  noteEl.textContent = note
  noteEl.dataset.tone = tone
  panel.querySelector(".quiz-explain").textContent = quiz.reveal
    ? quiz.reveal.explain
    : ""
}
