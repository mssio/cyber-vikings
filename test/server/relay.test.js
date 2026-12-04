// @vitest-environment node
import { randomUUID } from "node:crypto"
import { once } from "node:events"

import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { WebSocket, WebSocketServer } from "ws"

import { createRelay } from "../../server/relay.js"

let server, relay, time, clients

beforeEach(async () => {
  time = 0
  clients = []
  relay = createRelay({ hostKey: "test-key", now: () => time })
  server = new WebSocketServer({ port: 0 })
  server.on("connection", relay.handleConnection)
  await once(server, "listening")
})

afterEach(async () => {
  relay.close()
  for (const client of clients) client.terminate()
  await new Promise((resolve) => server.close(resolve))
})

async function connect(query = "") {
  const ws = new WebSocket(`ws://localhost:${server.address().port}/${query}`)
  clients.push(ws)
  const messages = []
  ws.on("message", (raw) => messages.push(JSON.parse(raw)))
  await once(ws, "open")
  return { ws, messages, send: (msg) => ws.send(JSON.stringify(msg)) }
}

const host = () => connect("?role=host&key=test-key")
const sees = (client, msg) =>
  vi.waitFor(() => expect(client.messages).toContainEqual(msg))

async function phone(id = randomUUID()) {
  const client = await connect()
  client.send({ t: "hello", id, name: "Ada" })
  return { ...client, id }
}

test("forwards join and aim, answers ping locally, and drops oversized input", async () => {
  const screen = await host()
  const player = await phone()
  await sees(player, { t: "welcome", id: player.id })
  const aim = { t: "aim", a: 1 }
  player.send({ ...aim, pad: "x".repeat(600) })
  player.send({ t: "ping" })
  player.send(aim)
  await sees(player, { t: "pong" })
  await sees(screen, { t: "input", id: player.id, msg: aim })
  expect(screen.messages).toEqual([
    { t: "join", id: player.id, name: "Ada" },
    { t: "input", id: player.id, msg: aim },
  ])
})

test("requires hello from phones", async () => {
  const player = await connect()
  const closed = once(player.ws, "close")
  player.send({ t: "aim", a: 1 })
  expect((await closed)[0]).toBe(4000)
})

test("reserves disconnected ids against the cap and releases expired reservations", async () => {
  const players = await Promise.all(Array.from({ length: 12 }, () => phone()))
  for (const player of players)
    await sees(player, { t: "welcome", id: player.id })
  await sees(await phone(), { t: "full" })
  const screen = await host()
  players[0].ws.close()
  await sees(screen, { t: "leave", id: players[0].id })
  await sees(await phone(), { t: "full" })
  time = 60_000
  const next = await phone()
  await sees(next, { t: "welcome", id: next.id })
})

test("same-id reconnect replaces the old socket without a leave", async () => {
  const screen = await host()
  const first = await phone()
  await sees(first, { t: "welcome", id: first.id })
  const closed = once(first.ws, "close")
  const second = await phone(first.id)
  await sees(second, { t: "welcome", id: second.id })
  expect((await closed)[0]).toBe(4002)
  await vi.waitFor(() => expect(screen.messages).toHaveLength(2))
  expect(screen.messages.every(({ t }) => t === "join")).toBe(true)
})

test("notifies phones when host leaves and replays joins to the next host", async () => {
  const screen = await host()
  const players = await Promise.all([phone(), phone()])
  for (const player of players)
    await sees(player, { t: "welcome", id: player.id })
  screen.ws.close()
  for (const player of players) await sees(player, { t: "hostMissing" })
  const next = await host()
  for (const player of players) {
    await sees(player, { t: "hostBack" })
    await sees(next, { t: "join", id: player.id, name: "Ada" })
  }

  next.send({ t: "status", to: players[0].id, data: { conn: 1 } })
  next.send({ t: "broadcast", data: { scene: "lobby" } })
  await sees(players[0], { t: "status", data: { conn: 1 } })
  await sees(players[1], { t: "status", data: { scene: "lobby" } })
  expect(players[1].messages).not.toContainEqual({
    t: "status",
    data: { conn: 1 },
  })
})

test("drops a tight-loop burst and closes a flood sustained past the grace period", async () => {
  const player = await phone()
  await sees(player, { t: "welcome", id: player.id })
  const closed = once(player.ws, "close")
  for (let i = 0; i < 500; i++) player.send({ t: "ping" })
  await vi.waitFor(() =>
    expect(player.messages.filter(({ t }) => t === "pong")).toHaveLength(59),
  )
  for (let second = 1; second <= 5; second++) {
    time = second * 1000
    for (let i = 0; i < 100; i++) player.send({ t: "ping" })
    await vi.waitFor(() =>
      expect(player.messages.filter(({ t }) => t === "pong")).toHaveLength(
        59 + 30 * second,
      ),
    )
  }
  expect((await closed)[0]).toBe(4008)
})

test("a big screen with the wrong key is told so and closed", async () => {
  const screen = await connect("?role=host&key=wrong")
  const [code] = await once(screen.ws, "close")
  expect(code).toBe(4005)
  expect(screen.messages).toContainEqual({ t: "notHost" })
})
