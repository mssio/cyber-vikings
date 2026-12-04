import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { createBridge } from "../../src/net/bridge.js"

let sockets, engine, bridge, statusFor
beforeEach(() => {
  vi.useFakeTimers()
  sockets = []
  engine = { notify: vi.fn(), getState: () => ({}) }
  statusFor = vi.fn(() => ({ conn: 1 }))
  bridge = createBridge({
    engine,
    url: "ws://raid/ws",
    statusFor,
    WebSocketImpl: class extends EventTarget {
      readyState = 1
      send = vi.fn()
      constructor() {
        super()
        sockets.push(this)
      }
      close() {
        this.dispatchEvent(new Event("close"))
      }
    },
  })
})
afterEach(() => {
  bridge?.close()
  vi.useRealTimers()
})

const receive = (message) =>
  sockets
    .at(-1)
    .dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(message) }),
    )
const id = "3f1c2a9e-8b4d-4c1a-9e2f-7a6b5c4d3e2f"

test("maps each relay message to its engine event", () => {
  receive({ t: "join", id, name: "Ada" })
  for (const msg of [
    { t: "aim", a: 1 },
    { t: "target", which: "defend" },
    { t: "fire", on: true },
    { t: "special" },
    { t: "vote", option: "OVERHEAT" },
    { t: "answer", q: "ps", choice: 2 },
  ])
    receive({ t: "input", id, msg })
  receive({ t: "leave", id })
  expect(engine.notify.mock.calls).toEqual([
    ["playerJoin", { id, name: "Ada" }],
    ["turretAim", { id, angle: 1 }],
    ["turretTarget", { id, target: "defend" }],
    ["turretFire", { id, on: true }],
    ["playerSpecial", { id }],
    ["playerVote", { id, option: "OVERHEAT" }],
    ["playerAnswer", { id, q: "ps", choice: 2 }],
    ["playerLeave", { id }],
  ])
})

test("sends status only to joined ids with a status", () => {
  vi.advanceTimersByTime(100)
  expect(sockets[0].send).not.toHaveBeenCalled()
  receive({ t: "join", id, name: "Ada" })
  vi.advanceTimersByTime(100)
  expect(sockets[0].send.mock.calls.map(([raw]) => JSON.parse(raw))).toEqual([
    { t: "status", to: id, data: { conn: 1 } },
  ])
  statusFor.mockReturnValueOnce(null)
  vi.advanceTimersByTime(100)
  receive({ t: "leave", id })
  vi.advanceTimersByTime(100)
  expect(sockets[0].send).toHaveBeenCalledTimes(1)
})

test("reconnects with backoff and clears known ids", () => {
  receive({ t: "join", id, name: "Ada" })
  sockets[0].close()
  vi.advanceTimersByTime(499)
  expect(sockets).toHaveLength(1)
  vi.advanceTimersByTime(1)
  expect(sockets).toHaveLength(2)
  vi.advanceTimersByTime(100)
  expect(sockets[1].send).not.toHaveBeenCalled()
  expect(engine.notify).toHaveBeenLastCalledWith("playerLeave", { id })
})

test("a refused host key stops retrying and reports it", () => {
  bridge.close()
  const onRejected = vi.fn()
  const opened = []
  bridge = createBridge({
    engine,
    url: "ws://raid/ws",
    statusFor,
    onRejected,
    WebSocketImpl: class extends EventTarget {
      readyState = 1
      send = vi.fn()
      constructor() {
        super()
        opened.push(this)
      }
      close() {}
    },
  })
  const refused = Object.assign(new Event("close"), { code: 4005 })
  opened[0].dispatchEvent(refused)
  vi.advanceTimersByTime(10_000)
  expect(onRejected).toHaveBeenCalledOnce()
  expect(opened).toHaveLength(1)
})

test("reports a reconnect, not the first connection", () => {
  const onReconnect = vi.fn()
  const sockets2 = []
  const second = createBridge({
    engine,
    url: "ws://raid/ws",
    statusFor,
    onReconnect,
    WebSocketImpl: class extends EventTarget {
      readyState = 1
      send = vi.fn()
      constructor() {
        super()
        sockets2.push(this)
      }
      close() {}
    },
  })
  sockets2[0].dispatchEvent(new Event("open"))
  expect(onReconnect).not.toHaveBeenCalled()
  sockets2[0].dispatchEvent(new Event("close"))
  vi.advanceTimersByTime(600)
  sockets2[1].dispatchEvent(new Event("open"))
  expect(onReconnect).toHaveBeenCalledTimes(1)
  second.close()
})

test("statuses say paused while the big screen's loop is not running", () => {
  let paused = false
  const sockets3 = []
  const third = createBridge({
    engine,
    url: "ws://raid/ws",
    statusFor: () => ({ conn: 1 }),
    isPaused: () => paused,
    WebSocketImpl: class extends EventTarget {
      readyState = 1
      send = vi.fn()
      constructor() {
        super()
        sockets3.push(this)
      }
      close() {}
    },
  })
  sockets3[0].dispatchEvent(
    new MessageEvent("message", {
      data: JSON.stringify({ t: "join", id, name: "Ada" }),
    }),
  )
  const sent = () => JSON.parse(sockets3[0].send.mock.calls.at(-1)[0]).data
  vi.advanceTimersByTime(100)
  expect(sent().paused).toBeUndefined()
  paused = true
  vi.advanceTimersByTime(100)
  expect(sent()).toEqual({ conn: 1, paused: true })
  third.close()
})
