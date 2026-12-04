import { describe, expect, test, vi } from "vitest"

import { isStale } from "@/net/fresh.js"

const page = (src) => {
  const doc = document.implementation.createHTMLDocument("")
  const script = doc.createElement("script")
  script.setAttribute("type", "module")
  script.setAttribute("src", src)
  doc.head.append(script)
  return doc
}
const serving = (html) =>
  vi.fn(async () => ({ ok: true, text: async () => html }))

describe("isStale", () => {
  test("a different bundle on the server means stale", async () => {
    const fetch = serving('<script src="/assets/join-NEW456.js"></script>')
    const document = page("/assets/join-OLD123.js")
    expect(await isStale("/join", "join", { fetch, document })).toBe(true)
    expect(fetch).toHaveBeenCalledWith("/join", { cache: "no-store" })
  })

  test("the same bundle is fresh", async () => {
    const fetch = serving('<script src="/assets/join-OLD123.js"></script>')
    const document = page("/assets/join-OLD123.js")
    expect(await isStale("/join", "join", { fetch, document })).toBe(false)
  })

  test("the dev server (no hashed bundle) never reloads", async () => {
    const fetch = serving('<script src="/assets/join-NEW456.js"></script>')
    const document = page("/src/join/main.js")
    expect(await isStale("/join", "join", { fetch, document })).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  test("a failed check never reloads", async () => {
    const document = page("/assets/join-OLD123.js")
    const down = vi.fn(async () => {
      throw new Error("offline")
    })
    expect(await isStale("/join", "join", { fetch: down, document })).toBe(
      false,
    )
    const missing = vi.fn(async () => ({ ok: false }))
    expect(await isStale("/join", "join", { fetch: missing, document })).toBe(
      false,
    )
  })
})
