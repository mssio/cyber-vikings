import { Engine } from "@inglorious/engine/core/engine.js"
import { createRenderer } from "@inglorious/renderer-2d/index.js"

import game from "./game.ijs"
import { createBridge } from "./net/bridge.js"
import { watchFrames } from "./net/frames.js"
import { isStale } from "./net/fresh.js"
import { statusFor } from "./net/status.js"

const CONFIG_RETRY_MS = 2000

// The big screen: open as http://localhost:3000/?host=<HOST_KEY>. Without the key
// the screen asks for it (an empty publicUrl draws that notice instead of a QR).
const hostKey = new URLSearchParams(location.search).get("host")

const canvas = document.getElementById("canvas")
const engine = new Engine(createRenderer(canvas), game)
await engine.init()
const frames = watchFrames(engine)
engine.start()

if (hostKey) {
  const wsBase = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`
  createBridge({
    engine,
    url: `${wsBase}/ws?role=host&key=${encodeURIComponent(hostKey)}`,
    statusFor,
    // The relay refused the key: drop the QR (phones would find no game) and
    // say so on screen.
    onRejected: () =>
      engine.notify("patch", { id: "screen", publicUrl: "", hostError: true }),
    // The server restarted: if it was a deploy, run the new build (same URL,
    // same key). Phones do the same and rejoin.
    onReconnect: async () => {
      if (await isStale("/", "main")) location.reload()
    },
    isPaused: frames.isPaused,
  })
  showJoinUrl()
  keepAwake()
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) keepAwake() // the lock is dropped whenever the tab hides
  })
}

// The relay knows the public address (PUBLIC_URL, or the quick tunnel's, which
// can take a few seconds to appear). Until it does, phones on the same network
// can still use this page's own address.
async function showJoinUrl() {
  const publicUrl = await fetchPublicUrl()
  if (engine.getState().screen?.hostError) return
  setPublicUrl(publicUrl ?? location.origin)
  if (!publicUrl) {
    const timer = setInterval(async () => {
      const url = await fetchPublicUrl()
      if (!url) return
      clearInterval(timer)
      setPublicUrl(url)
    }, CONFIG_RETRY_MS)
  }
}

// Ask the browser not to dim or sleep the display while the game runs. Needs
// HTTPS or localhost; browsers without it just carry on.
async function keepAwake() {
  try {
    await navigator.wakeLock?.request("screen")
  } catch {
    // Denied (e.g. low battery): nothing to do.
  }
}

async function fetchPublicUrl() {
  try {
    const response = await fetch("/config.json", { cache: "no-store" })
    if (!response.ok) return null
    const { publicUrl } = await response.json()
    return publicUrl || null
  } catch {
    return null
  }
}

function setPublicUrl(publicUrl) {
  engine.notify("patch", {
    id: "screen",
    publicUrl: publicUrl.replace(/\/$/, ""),
  })
}
