import { encode, parseHostMessage } from "./protocol.js"

function notifyInput(engine, id, msg) {
  switch (msg?.t) {
    case "aim":
      engine.notify("turretAim", { id, angle: msg.a })
      break
    case "fire":
      engine.notify("turretFire", { id, on: msg.on })
      break
    case "special":
      engine.notify("playerSpecial", { id })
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
  intervalMs = 100,
  WebSocketImpl = WebSocket,
  setInterval = globalThis.setInterval,
  clearInterval = globalThis.clearInterval,
}) {
  const players = new Set()
  let ws, retry
  let backoff = 500
  let closed = false

  function clearPlayers() {
    for (const id of players) engine.notify("playerLeave", { id })
    players.clear()
  }

  function open() {
    const socket = new WebSocketImpl(url)
    ws = socket
    socket.addEventListener("open", () => {
      backoff = 500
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
      retry = setTimeout(open, backoff)
      backoff = Math.min(backoff * 2, 5000)
    })
  }

  open()
  const statuses = setInterval(() => {
    if (ws.readyState !== 1 || !players.size) return
    const state = engine.getState()
    for (const id of players) {
      const data = statusFor(state, id)
      if (data == null) continue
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
