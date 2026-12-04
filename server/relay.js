import {
  encode,
  MAX_BYTES,
  MAX_HOST_BYTES,
  parseHostMessage,
  parsePhoneMessage,
} from "../src/net/protocol.js"
import { createRateLimiter } from "./rate-limit.js"

const OPEN = 1

function send(ws, message) {
  if (ws?.readyState !== OPEN) return
  if (ws.bufferedAmount > 64 * 1024) {
    ws.terminate()
    return
  }
  ws.send(encode(message))
}

export function createRelay({
  hostKey,
  maxPlayers = 12,
  reserveMs = 60_000,
  pingMs = 25_000,
  now = Date.now,
}) {
  const connections = new Map()
  const players = new Map()
  let host = null

  function broadcast(message) {
    for (const { ws } of players.values()) send(ws, message)
  }

  function join(ws, { id, name }) {
    const time = now()
    for (const [playerId, player] of players) {
      if (!player.ws && player.expiresAt <= time) players.delete(playerId)
    }
    const previous = players.get(id)
    if (!previous && players.size >= maxPlayers) {
      send(ws, { t: "full" })
      ws.close(4001)
      return false
    }
    players.set(id, { ws, name })
    previous?.ws?.close(4002)
    send(host, { t: "join", id, name })
    send(ws, { t: "welcome", id })
    if (!host) send(ws, { t: "hostMissing" })
    return true
  }

  function handleConnection(ws, req) {
    const { searchParams } = new URL(req.url, "http://localhost")
    const wantsHost = searchParams.get("role") === "host"
    const isHost =
      Boolean(hostKey) && wantsHost && searchParams.get("key") === hostKey
    // A big screen with the wrong key must find out, not quietly become a phone.
    if (wantsHost && !isHost) {
      send(ws, { t: "notHost" })
      ws.close(4005)
      return
    }
    // The host sends one status per player every 100 ms.
    const multiplier = isHost ? maxPlayers : 1
    const limiter = createRateLimiter({
      now,
      perSec: 30 * multiplier,
      burst: 60 * multiplier,
    })
    const connection = { alive: true }
    connections.set(ws, connection)
    let id
    let excessSince
    let lastDrop = -Infinity

    ws.on("error", () => ws.terminate())
    ws.on("pong", () => {
      connection.alive = true
    })
    ws.on("close", () => {
      connections.delete(ws)
      if (host === ws) {
        host = null
        broadcast({ t: "hostMissing" })
      }
      if (id && players.get(id)?.ws === ws) {
        players.set(id, { ws: null, expiresAt: now() + reserveMs })
        send(host, { t: "leave", id })
      }
    })

    ws.on("message", (raw, binary) => {
      if (ws.readyState !== OPEN) return
      if (!limiter.allow()) {
        const time = now()
        // A refilled token amid ongoing drops does not end a flood.
        if (time - lastDrop > 1000) excessSince = time
        lastDrop = time
        if (limiter.shouldClose() || time - excessSince >= 5000) ws.close(4008)
        return
      }
      if (binary || raw.length > (isHost ? MAX_HOST_BYTES : MAX_BYTES)) return
      const parsed = (isHost ? parseHostMessage : parsePhoneMessage)(
        raw.toString(),
      )
      if (!parsed.ok) return
      const { msg } = parsed

      if (isHost) {
        if (host !== ws) return
        if (msg.t === "status")
          send(players.get(msg.to)?.ws, { t: "status", data: msg.data })
        if (msg.t === "broadcast") broadcast({ t: "status", data: msg.data })
        if (msg.t === "ping") send(ws, { t: "pong" })
        return
      }

      if (!id) {
        if (msg.t !== "hello") ws.close(4000)
        else if (join(ws, msg)) id = msg.id
      } else if (msg.t === "ping") {
        send(ws, { t: "pong" })
      } else if (msg.t !== "hello" && players.get(id)?.ws === ws) {
        send(host, { t: "input", id, msg })
      }
    })

    if (isHost) {
      const previous = host
      host = ws
      previous?.close(4003)
      for (const [id, { ws: phone, name }] of players) {
        if (!phone) continue
        send(ws, { t: "join", id, name })
        send(phone, { t: "hostBack" })
      }
    }
  }

  const heartbeat = setInterval(() => {
    for (const [ws, connection] of connections) {
      if (!connection.alive) ws.terminate()
      else if (ws.readyState === OPEN) {
        connection.alive = false
        ws.ping()
      }
    }
  }, pingMs)
  heartbeat.unref()

  return {
    handleConnection,
    close() {
      clearInterval(heartbeat)
      players.clear()
      host = null
      for (const ws of connections.keys()) ws.terminate()
    },
  }
}
