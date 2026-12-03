import process from "node:process"

import { createServer } from "./http.js"

const {
  HOST_KEY,
  PORT = "3000",
  MAX_PLAYERS = "12",
  PUBLIC_URL,
  QUICK_TUNNEL_METRICS,
  DIST_DIR = "dist",
} = process.env
if (!HOST_KEY || HOST_KEY.trim().length < 16) {
  console.error("HOST_KEY must be at least 16 characters")
  process.exit(1)
}
const maxPlayers = Number(MAX_PLAYERS)
if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 12) {
  console.error("MAX_PLAYERS must be an integer from 1 to 12")
  process.exit(1)
}
const app = await createServer({
  hostKey: HOST_KEY,
  port: Number(PORT),
  maxPlayers,
  publicUrl: PUBLIC_URL,
  quickTunnelMetrics: QUICK_TUNNEL_METRICS,
  distDir: DIST_DIR,
})
process.stdout.write(`OMNIMIND Raid listening on port ${app.port}\n`)
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => void app.close())
}
