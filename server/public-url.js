import { setTimeout as delay } from "node:timers/promises"

export async function resolvePublicUrl({
  publicUrl,
  quickTunnelMetrics,
  fetch = globalThis.fetch,
  signal,
}) {
  if (publicUrl) return publicUrl
  if (!quickTunnelMetrics) return null

  const deadline = AbortSignal.timeout(60_000)
  const polling = signal ? AbortSignal.any([signal, deadline]) : deadline
  const url = quickTunnelMetrics.replace(/\/+$/, "") + "/quicktunnel"
  while (!polling.aborted) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.any([polling, AbortSignal.timeout(2000)]),
      })
      if (response.ok) {
        const { hostname } = await response.json()
        if (
          typeof hostname === "string" &&
          /^[a-z0-9-]+\.trycloudflare\.com$/i.test(hostname)
        ) {
          return `https://${hostname}`
        }
      } else {
        await response.body?.cancel()
      }
    } catch {
      // The tunnel may still be starting.
    }
    try {
      await delay(2000, undefined, { signal: polling, ref: false })
    } catch {
      break
    }
  }
  return null
}
