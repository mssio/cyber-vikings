import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { connect } from "../../src/join/connection.js"

const id = "3f1c2a9e-8b4d-4c1a-9e2f-7a6b5c4d3e2f"
const hello = { t: "hello", id, name: "Ada" }
let sockets, client, onStatus, onState
beforeEach(() => {
  vi.useFakeTimers()
  sockets = []
  onStatus = vi.fn()
  onState = vi.fn()
  client = connect({
    url: "ws://raid/ws",
    id,
    name: "Ada",
    onStatus,
    onState,
    WebSocketImpl: class extends EventTarget {
      readyState = 0
      messages = []
      constructor() {
        super()
        sockets.push(this)
      }
      open() {
        this.readyState = 1
        this.dispatchEvent(new Event("open"))
      }
      send(raw) {
        this.messages.push(JSON.parse(raw))
      }
      close() {
        this.readyState = 3
        this.dispatchEvent(new Event("close"))
      }
    },
  })
})
afterEach(() => {
  client?.close()
  vi.useRealTimers()
})

const receive = (message) =>
  sockets
    .at(-1)
    .dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(message) }),
    )

test("sends hello first and rejoins with the same id", () => {
  client.send({ t: "aim", a: 1 })
  sockets[0].open()
  expect(sockets[0].messages).toEqual([hello])
  receive({ t: "welcome", id })
  receive({ t: "hostMissing" })
  receive({ t: "hostBack" })
  receive({ t: "status", data: { conn: 1 } })
  expect(onStatus).toHaveBeenCalledWith({ conn: 1 })
  sockets[0].close()
  expect(onState.mock.calls.flat()).toEqual([
    "connecting",
    "connected",
    "hostMissing",
    "connected",
    "reconnecting",
  ])
  vi.advanceTimersByTime(500)
  sockets[1].open()
  expect(sockets[1].messages).toEqual([hello])
})

test("full stops reconnecting", () => {
  sockets[0].open()
  receive({ t: "full" })
  sockets[0].close()
  vi.advanceTimersByTime(10000)
  expect(onState).toHaveBeenLastCalledWith("full")
  expect(sockets).toHaveLength(1)
})

test("throttles aim to 20 per second and sends the latest trailing angle", () => {
  sockets[0].open()
  receive({ t: "welcome", id })
  for (let a = 0; a < 10; a++) client.send({ t: "aim", a })
  expect(sockets[0].messages).toEqual([hello, { t: "aim", a: 0 }])
  vi.advanceTimersByTime(49)
  expect(sockets[0].messages).toHaveLength(2)
  vi.advanceTimersByTime(1)
  expect(sockets[0].messages[2]).toEqual({ t: "aim", a: 9 })
})
