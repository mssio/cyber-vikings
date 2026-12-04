import { encode, parseHostMessage } from "./protocol.js"

function notifyInput(engine, id, msg) {
  switch (msg?.t) {
    case "aim":
      engine.notify("turretAim", { id, angle: msg.a })
      break
    case "target":
      engine.notify("turretTarget", { id, target: msg.which })
      break
    case "fire":
      engine.notify("turretFire", { id, on: msg.on })
      break
    case "special":
      engine.notify("playerSpecial", { id })
      break
    case "answer":
      engine.notify("playerAnswer", { id, q: msg.q, choice: msg.choice })
      break
    case "vote":
      engine.notify("playerVote", { id, option: msg.option })
      break
  }
}

export function createBridge({
  engine,
  url,
  statusFor,
  onRejected = () => {},
  onReconnect = () => {},
  isPaused = () => false,
  intervalMs = 100,
  WebSocketImpl = WebSocket,
  setInterval = globalThis.setInterval,
  clearInterval = globalThis.clearInterval,
}) {
  const players = new Set()
  let ws, retry
  let backoff = 500
  let closed = false
  let opened = false

  function clearPlayers() {
    for (const id of players) engine.notify("playerLeave", { id })
    players.clear()
  }

  function open() {
    const socket = new WebSocketImpl(url)
    ws = socket
    socket.addEventListener("open", () => {
      backoff = 500
      if (opened) onReconnect()
      opened = true
    })
    socket.addEventListener("message", ({ data }) => {
      if (closed || ws !== socket) return
      let message
      try {
        message = JSON.parse(data)
      } catch {
        return
      }
      const { t, id, name, msg } = message ?? {}
      if (typeof id !== "string") return
      if (t === "join") {
        players.add(id)
        engine.notify("playerJoin", { id, name })
      } else if (t === "leave" && players.delete(id)) {
        engine.notify("playerLeave", { id })
      } else if (t === "input" && players.has(id)) {
        notifyInput(engine, id, msg)
      }
    })
    socket.addEventListener("close", ({ code }) => {
      if (closed || ws !== socket) return
      clearPlayers()
      if (code === 4003) {
        close()
        return
      }
      // 4005: the relay refused the host key. Retrying can't fix that.
      if (code === 4005) {
        close()
        onRejected()
        return
      }
      retry = setTimeout(open, backoff)
      backoff = Math.min(backoff * 2, 5000)
    })
  }

  open()
  const statuses = setInterval(() => {
    if (ws.readyState !== 1 || !players.size) return
    const state = engine.getState()
    const paused = isPaused()
    for (const id of players) {
      const status = statusFor(state, id)
      if (status == null) continue
      // The game loop is not running: phones say so instead of looking frozen.
      const data = paused ? { ...status, paused: true } : status
      const raw = encode({ t: "status", to: id, data })
      if (parseHostMessage(raw).ok) ws.send(raw)
    }
  }, intervalMs)
  const ping = setInterval(() => {
    if (ws.readyState === 1) ws.send(encode({ t: "ping" }))
  }, 25_000)

  function close() {
    if (closed) return
    closed = true
    clearTimeout(retry)
    clearInterval(statuses)
    clearInterval(ping)
    clearPlayers()
    ws.close()
  }

  return { close }
}
