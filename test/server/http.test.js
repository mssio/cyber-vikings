// @vitest-environment node
import { spawnSync } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { get } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import process from "node:process"

import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { WebSocket } from "ws"

import { createServer } from "../../server/http.js"

let distDir, app
beforeEach(async () => {
  distDir = await mkdtemp(join(tmpdir(), "raid-"))
  await writeFile(join(distDir, "join.html"), "<main>phone</main>")
})
afterEach(async () => {
  await app?.close()
  app = undefined
  await rm(distDir, { recursive: true, force: true })
})

async function start(options) {
  app = await createServer({
    distDir,
    hostKey: "test-only-host-key",
    port: 0,
    ...options,
  })
  return `http://localhost:${app.port}`
}

test("serves health and the configured public URL", async () => {
  const base = await start({ publicUrl: "https://raid.example" })
  const health = await fetch(base + "/healthz")
  expect(health.status).toBe(200)
  expect(await health.text()).toBe("ok")
  expect(await (await fetch(base + "/config.json")).json()).toEqual({
    publicUrl: "https://raid.example",
  })
})

test("discovers the quick tunnel hostname", async () => {
  const metrics = vi.fn(async () =>
    Response.json({ hostname: "raid.trycloudflare.com" }),
  )
  const base = await start({
    quickTunnelMetrics: "http://metrics:2000",
    fetch: metrics,
  })
  expect(await (await fetch(base + "/config.json")).json()).toEqual({
    publicUrl: "https://raid.trycloudflare.com",
  })
  expect(metrics.mock.calls[0][0]).toBe("http://metrics:2000/quicktunnel")
})

test("serves join HTML and rejects traversal before URL normalization", async () => {
  const base = await start()
  const page = await fetch(base + "/join")
  expect(page.headers.get("content-type")).toContain("text/html")
  expect(await page.text()).toBe("<main>phone</main>")
  const status = await new Promise((resolve, reject) => {
    get({ port: app.port, path: "/%2e%2e/private" }, (res) => {
      res.resume()
      resolve(res.statusCode)
    }).on("error", reject)
  })
  expect(status).toBe(400)
})

test("pages are revalidated; hashed bundles are cached for good", async () => {
  await mkdir(join(distDir, "assets"))
  await writeFile(join(distDir, "assets", "join-abc123.js"), "1")
  await writeFile(join(distDir, "style.css"), "a{}")
  const base = await start()
  const cache = async (path) =>
    (await fetch(base + path)).headers.get("cache-control")
  expect(await cache("/join")).toBe("no-cache")
  expect(await cache("/style.css")).toBe("no-cache")
  expect(await cache("/assets/join-abc123.js")).toContain("immutable")
})

test("upgrades only /ws", async () => {
  const base = (await start()).replace("http:", "ws:")
  const ws = new WebSocket(base + "/ws")
  await once(ws, "open")
  ws.close()
  await expect(once(new WebSocket(base + "/other"), "open")).rejects.toThrow()
})

test("missing HOST_KEY exits 1", () => {
  const result = spawnSync(process.execPath, ["server/index.js"], {
    env: { ...process.env, HOST_KEY: "" },
    encoding: "utf8",
    timeout: 3000,
  })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain("HOST_KEY")
})
