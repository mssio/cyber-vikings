import { once } from "node:events"
import { open, realpath } from "node:fs/promises"
import { createServer as createHttpServer } from "node:http"
import { extname, resolve, sep } from "node:path"
import { pipeline } from "node:stream/promises"

import { WebSocketServer } from "ws"

import { resolvePublicUrl } from "./public-url.js"
import { createRelay } from "./relay.js"

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
}

function reply(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "content-type": type })
  res.end(body)
}

async function serveFile(res, root, path) {
  const target = await realpath(resolve(root, "." + path))
  if (!target.startsWith(root.endsWith(sep) ? root : root + sep)) {
    return reply(res, 400, "Bad path")
  }
  const file = await open(target)
  try {
    const info = await file.stat()
    if (!info.isFile()) return reply(res, 404, "Not found")
    res.writeHead(200, {
      "content-type": mime[extname(target)] ?? "application/octet-stream",
      "content-length": info.size,
      // Hashed bundles never change, so they can be kept; everything else (the
      // pages above all) is checked on every load so a deploy reaches each phone.
      "cache-control": target.includes(`${sep}assets${sep}`)
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    })
    await pipeline(file.createReadStream({ autoClose: false }), res)
  } finally {
    await file.close()
  }
}

export async function createServer({
  distDir = "dist",
  hostKey,
  publicUrl,
  quickTunnelMetrics,
  fetch,
  port = 3000,
  maxPlayers,
} = {}) {
  const root = await realpath(distDir)
  const relay = createRelay({ hostKey, maxPlayers })
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 })
  const discovery = new AbortController()
  let advertisedUrl = publicUrl || null

  const http = createHttpServer(async (req, res) => {
    if (req.method !== "GET") return reply(res, 405, "Method not allowed")
    let path
    try {
      path = decodeURIComponent(req.url.split("?", 1)[0])
      if (
        !path.startsWith("/") ||
        path.includes("\\") ||
        path.includes("\0") ||
        path.split("/").includes("..")
      ) {
        return reply(res, 400, "Bad path")
      }
    } catch {
      return reply(res, 400, "Bad path")
    }

    if (path === "/healthz") return reply(res, 200, "ok")
    if (path === "/config.json") {
      res.setHeader("cache-control", "no-store")
      return reply(
        res,
        200,
        JSON.stringify({ publicUrl: advertisedUrl }),
        "application/json",
      )
    }
    const page =
      path === "/" ? "/index.html" : path === "/join" ? "/join.html" : path
    try {
      await serveFile(res, root, page)
    } catch {
      if (!res.headersSent) reply(res, 404, "Not found")
      else res.destroy()
    }
  })

  http.on("upgrade", (req, socket, head) => {
    if (req.url.split("?", 1)[0] !== "/ws") return socket.destroy()
    sockets.handleUpgrade(req, socket, head, (ws) =>
      relay.handleConnection(ws, req),
    )
  })

  try {
    http.listen(port)
    await once(http, "listening")
  } catch (error) {
    relay.close()
    sockets.close()
    throw error
  }

  void resolvePublicUrl({
    publicUrl,
    quickTunnelMetrics,
    fetch,
    signal: discovery.signal,
  }).then((url) => {
    advertisedUrl = url
  })

  return {
    port: http.address().port,
    close() {
      discovery.abort()
      relay.close()
      return Promise.all([
        new Promise((done) => sockets.close(done)),
        new Promise((done) => http.close(done)),
      ])
    },
  }
}
