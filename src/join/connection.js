import { encode } from "../net/protocol.js"

const AIM_INTERVAL = 50

export function connect({
  url,
  id,
  name,
  onStatus,
  onState,
  WebSocketImpl = WebSocket,
}) {
  let ws, retry, aimTimer, pendingAim
  let lastAim = -Infinity
  let backoff = 500
  let stopped = false
  let joined = false

  function sendRaw(msg) {
    if (ws.readyState === 1) ws.send(encode(msg))
  }

  function clearAim() {
    clearTimeout(aimTimer)
    aimTimer = undefined
    pendingAim = undefined
    lastAim = -Infinity
  }

  function flushAim() {
    aimTimer = undefined
    if (!joined || !pendingAim) return
    lastAim = Date.now()
    sendRaw(pendingAim)
    pendingAim = undefined
  }

  function open() {
    const socket = new WebSocketImpl(url)
    ws = socket
    socket.addEventListener("open", () => {
      if (!stopped && ws === socket) sendRaw({ t: "hello", id, name })
    })
    socket.addEventListener("message", ({ data }) => {
      if (stopped || ws !== socket) return
      let msg
      try {
        msg = JSON.parse(data)
      } catch {
        return
      }
      switch (msg?.t) {
        case "welcome":
          joined = true
          backoff = 500
          onState("connected")
          break
        case "hostBack":
          onState("connected")
          break
        case "hostMissing":
          onState("hostMissing")
          break
        case "status":
          onStatus(msg.data)
          break
        case "full":
          close()
          onState("full")
          break
      }
    })
    socket.addEventListener("close", ({ code }) => {
      if (stopped || ws !== socket) return
      joined = false
      clearAim()
      if (code === 4001) {
        close()
        onState("full")
        return
      }
      if (code === 4002) {
        close()
        onState("reconnecting")
        return
      }
      retry = setTimeout(open, backoff)
      backoff = Math.min(backoff * 2, 5000)
      onState("reconnecting")
    })
  }

  function close() {
    if (stopped) return
    stopped = true
    joined = false
    clearAim()
    clearTimeout(retry)
    clearInterval(ping)
    ws.close()
  }

  open()
  const ping = setInterval(() => {
    if (joined) sendRaw({ t: "ping" })
  }, 25_000)
  onState("connecting")

  return {
    send(msg) {
      if (!joined || msg.t === "hello") return
      if (msg.t !== "aim") {
        sendRaw(msg)
        return
      }

      pendingAim = msg
      if (aimTimer !== undefined) return
      const remaining = AIM_INTERVAL - (Date.now() - lastAim)
      if (remaining <= 0) flushAim()
      else aimTimer = setTimeout(flushAim, remaining)
    },
    close,
  }
}
