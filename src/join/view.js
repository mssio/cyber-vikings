import { AIM, MAX_PLAYERS } from "../game/constants.js"

const OBJECTIVES = ["FIREWALL", "COOLING", "AI CORE"]

/**
 * Computes the clamped turret aim angle in radians (0 = right, π/2 = up, π = left)
 * from a pointer position inside the aim pad's bounding rect.
 *
 * @param {number} x - Pointer clientX.
 * @param {number} y - Pointer clientY.
 * @param {{ left: number, top: number, width: number, height: number }} rect
 * @returns {number}
 */
export function aimAngleFromPoint(x, y, rect) {
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const dx = x - cx
  const dy = cy - y

  if (dx === 0 && dy === 0) return Math.PI / 2
  if (dy <= 0) return dx < 0 ? AIM.max : AIM.min

  const raw = Math.atan2(dy, dx)
  return Math.max(AIM.min, Math.min(AIM.max, raw))
}

/**
 * Updates the visual aim dot inside `#pad` for a given angle in radians.
 *
 * @param {HTMLElement} dot
 * @param {number} angle
 */
export function positionAimDot(dot, angle) {
  if (!dot) return
  const leftPct = 50 + Math.cos(angle) * 38
  const topPct = 55 - Math.sin(angle) * 40
  dot.style.left = `${leftPct.toFixed(1)}%`
  dot.style.top = `${topPct.toFixed(1)}%`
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
 * Subsequent calls reuse the existing elements so active pointers on `#pad`
 * and `#fire` are never interrupted.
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

  const objective = createEl("section", { id: "objective" })
  objective.append(createEl("div", { class: "obj-label" }, "TARGET"))
  const objGrid = createEl("div", { class: "obj-grid" })
  for (const label of OBJECTIVES) {
    objGrid.append(
      createEl("div", { class: "obj-pill", "data-obj": label }, label),
    )
  }
  objective.append(objGrid)

  const pad = createEl("div", {
    id: "pad",
    role: "application",
    "aria-label": "Aim pad",
  })
  pad.append(
    createEl("div", { class: "pad-arc" }),
    createEl("div", { class: "pad-cross" }, "+"),
    createEl("div", { id: "dot" }, "●"),
    createEl("div", { class: "pad-hint" }, "drag to aim"),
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

  const overlay = createEl("div", { id: "overlay", hidden: true })
  const overlayBox = createEl("div", { class: "overlay-box" })
  overlayBox.append(
    createEl("div", { class: "overlay-title" }),
    createEl("div", { class: "overlay-body" }),
    createEl("div", { class: "overlay-sub" }),
  )
  overlay.append(overlayBox)

  root.append(hdr, objective, pad, fire, special, vote, me, feed, overlay)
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

  if (status.scene === "lobby") {
    const slotNum = typeof status.slot === "number" ? status.slot + 1 : 1
    const crewCount = status.crew ?? 1
    return {
      mode: "lobby",
      title: "OMNIMIND RAID",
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

  if (status.scene === "win") {
    return {
      mode: "win",
      title: "THE CREW WINS",
      body: `your dmg: ${status.dmg ?? 0}`,
      sub: `crew rank: #${status.rank ?? 1} of ${status.crew ?? 1}`,
    }
  }

  if (status.scene === "lose") {
    return {
      mode: "lose",
      title: "OMNIMIND-9 WINS",
      body: `your dmg: ${status.dmg ?? 0}`,
      sub: `crew rank: #${status.rank ?? 1} of ${status.crew ?? 1}`,
    }
  }

  if ((status.frozen ?? 0) > 0) {
    return {
      mode: "rate-limited",
      title: "!! RATE LIMITED !!",
      body: `retry in ${status.frozen.toFixed(1)}s`,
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

  const pills = root.querySelectorAll(".obj-pill")
  for (const pill of pills) {
    const active = status?.objective === pill.dataset.obj
    pill.classList.toggle("active", active)
    pill.textContent = `${active ? "▸ " : ""}${pill.dataset.obj}`
  }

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
