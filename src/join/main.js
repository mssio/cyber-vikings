import "./style.css"

import { isStale } from "../net/fresh.js"
import { NAME_RE } from "../net/protocol.js"
import { connect } from "./connection.js"
import { ensureControllerDom, renderStatus } from "./view.js"

const STORAGE_ID = "omnimind.id"
const STORAGE_NAME = "omnimind.name"
// Set just before a reload for a new build, so the page joins again on its own.
const STORAGE_AUTOJOIN = "omnimind.autojoin"

function randomUuidV4() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore private-mode / disabled storage errors.
  }
}

function getOrCreateId() {
  const existing = readStorage(STORAGE_ID)
  if (existing) return existing
  const id = randomUuidV4()
  writeStorage(STORAGE_ID, id)
  return id
}

function defaultHackerName() {
  const saved = readStorage(STORAGE_NAME)
  if (saved && NAME_RE.test(saved)) return saved
  const num = Math.floor(10 + Math.random() * 90)
  return `HACKER-${num}`
}

function buildJoinForm(initialName) {
  const form = document.createElement("form")
  form.id = "join-form"
  form.noValidate = true

  const title = document.createElement("h1")
  title.className = "join-title"
  title.textContent = ">_ CYBER VIKINGS"

  const sub = document.createElement("p")
  sub.className = "join-sub"
  sub.textContent = "pick your handle and breach the datacenter"

  const field = document.createElement("label")
  field.className = "join-field"

  const label = document.createElement("span")
  label.className = "join-label"
  label.textContent = "HACKER HANDLE (1–10 CHARS)"

  const input = document.createElement("input")
  input.id = "name-input"
  input.type = "text"
  input.maxLength = 10
  input.required = true
  input.autocomplete = "nickname"
  input.spellcheck = false
  input.pattern = NAME_RE.source.slice(1, -1)
  input.value = initialName

  field.append(label, input)

  const err = document.createElement("p")
  err.id = "join-error"

  const btn = document.createElement("button")
  btn.id = "join-btn"
  btn.type = "submit"
  btn.textContent = "JOIN"

  form.append(title, sub, field, err, btn)
  return { form, input, err }
}

function bindControls(controllerEl, send) {
  ensureControllerDom(controllerEl)
  const fire = controllerEl.querySelector("#fire")

  // Tap a target: the turret turns to it on the big screen. Marked chosen right
  // away; the next status confirms it.
  for (const button of controllerEl.querySelectorAll(".target")) {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault()
      for (const other of controllerEl.querySelectorAll(".target")) {
        other.classList.toggle("chosen", other === button)
      }
      send({ t: "target", which: button.dataset.target })
      navigator.vibrate?.(15)
    })
  }

  // Tap an answer: the host checks it. Locked right away so a tap can't repeat.
  const quiz = controllerEl.querySelector("#quiz")
  for (const button of controllerEl.querySelectorAll(".quiz-choice")) {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault()
      if (button.disabled || !quiz.dataset.q) return
      for (const other of controllerEl.querySelectorAll(".quiz-choice")) {
        other.disabled = true
      }
      button.classList.add("picked")
      send({
        t: "answer",
        q: quiz.dataset.q,
        choice: Number(button.dataset.index),
      })
      navigator.vibrate?.(15)
    })
  }

  let firing = false
  const startFire = (event) => {
    event.preventDefault()
    if (firing) return
    firing = true
    fire.classList.add("held")
    fire.setPointerCapture?.(event.pointerId)
    send({ t: "fire", on: true })
  }

  const stopFire = () => {
    if (!firing) return
    firing = false
    fire.classList.remove("held")
    send({ t: "fire", on: false })
  }

  fire.addEventListener("pointerdown", startFire)
  fire.addEventListener("pointerup", stopFire)
  fire.addEventListener("pointercancel", stopFire)
  fire.addEventListener("pointerleave", stopFire)
  fire.addEventListener("lostpointercapture", stopFire)
  window.addEventListener("blur", stopFire)
}

function readSession(key) {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function writeSession(key, value) {
  try {
    if (value === null) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, value)
  } catch {
    // Private mode: the player taps JOIN again after the reload.
  }
}

// The server was redeployed while this phone was connected: load the new page
// and rejoin with the same id and name.
async function reloadIfStale() {
  if (!(await isStale("/join", "join"))) return
  writeSession(STORAGE_AUTOJOIN, "1")
  location.reload()
}

function boot() {
  const app = document.getElementById("app")
  if (!app) return

  const id = getOrCreateId()
  const { form, input, err } = buildJoinForm(defaultHackerName())

  const controllerEl = document.createElement("div")
  controllerEl.id = "controller"
  controllerEl.hidden = true

  app.append(form, controllerEl)

  let lastStatus = null
  let connState = "connecting"
  let wasFrozen = false

  form.addEventListener("submit", (event) => {
    event.preventDefault()
    const name = input.value.trim()
    if (!NAME_RE.test(name)) {
      err.textContent = "Use 1–10 letters, digits, spaces, _ or -"
      input.focus()
      return
    }
    err.textContent = ""
    writeStorage(STORAGE_NAME, name)

    form.hidden = true
    controllerEl.hidden = false
    renderStatus(controllerEl, null, "connecting")

    const wsProtocol = location.protocol === "https:" ? "wss://" : "ws://"
    const url = `${wsProtocol}${location.host}/ws`

    const conn = connect({
      url,
      id,
      name,
      onStatus(status) {
        const isFrozen = Boolean(status?.frozen)
        if (isFrozen && !wasFrozen) {
          navigator.vibrate?.(30)
        }
        wasFrozen = isFrozen
        lastStatus = status
        renderStatus(controllerEl, lastStatus, connState)
      },
      onState(state) {
        if (state === "connected" && connState === "reconnecting") {
          reloadIfStale()
        }
        connState = state
        renderStatus(controllerEl, lastStatus, connState)
      },
    })

    bindControls(controllerEl, (msg) => conn?.send(msg))
  })

  if (readSession(STORAGE_AUTOJOIN)) {
    writeSession(STORAGE_AUTOJOIN, null)
    form.requestSubmit()
  }
}

boot()
