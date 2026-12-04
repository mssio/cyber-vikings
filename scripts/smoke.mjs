import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { on, once } from "node:events"
import process from "node:process"

import { WebSocket } from "ws"

import { encode } from "../src/net/protocol.js"

function connect(url, signal, sockets) {
  const ws = new WebSocket(url)
  sockets.push(ws)
  const messages = on(ws, "message", { signal })
  const opened = once(ws, "open", { signal })
  return { ws, messages, opened }
}

async function expectMessage({ messages }, expected) {
  for (;;) {
    const { value, done } = await messages.next()
    if (done) throw new Error(`Missing ${expected.t}`)
    const [raw] = value
    const message = JSON.parse(raw.toString())
    if (message.t !== expected.t) continue
    assert.deepEqual(message, expected)
    return
  }
}

async function smoke(base, hostKey) {
  const phoneUrl = new URL("/ws", base)
  assert.ok(
    ["http:", "https:"].includes(phoneUrl.protocol),
    "Expected an HTTP(S) URL",
  )
  phoneUrl.protocol = phoneUrl.protocol === "https:" ? "wss:" : "ws:"
  const hostUrl = new URL(phoneUrl)
  hostUrl.search = new URLSearchParams({
    role: "host",
    key: hostKey,
  }).toString()

  const signal = AbortSignal.timeout(3000)
  const sockets = []
  try {
    const host = connect(hostUrl, signal, sockets)
    await host.opened
    const phone = connect(phoneUrl, signal, sockets)
    await phone.opened
    const id = randomUUID()
    const name = "Smoke"
    const aim = { t: "aim", a: 1.2 }
    phone.ws.send(encode({ t: "hello", id, name }))
    phone.ws.send(encode(aim))
    await expectMessage(host, { t: "join", id, name })
    await expectMessage(host, { t: "input", id, msg: aim })
    const data = { scene: "lobby", conn: 1 }
    host.ws.send(encode({ t: "status", to: id, data }))
    await expectMessage(phone, { t: "status", data })
  } finally {
    for (const ws of sockets) ws.terminate()
  }
}

const [, , base, hostKey] = process.argv
if (!base || !hostKey) {
  console.error("Usage: node scripts/smoke.mjs <baseUrl> <hostKey>")
  process.exitCode = 1
} else {
  try {
    await smoke(base, hostKey)
    process.stdout.write("smoke ok\n")
  } catch (error) {
    console.error(`smoke failed: ${error.message}`)
    process.exitCode = 1
  }
}
