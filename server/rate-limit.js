export function createRateLimiter({
  perSec = 30,
  burst = 60,
  graceMs = 5000,
  now = Date.now,
} = {}) {
  let tokens = burst
  let updatedAt = now()
  let excessSince = null

  return {
    allow() {
      const time = now()
      tokens = Math.min(burst, tokens + ((time - updatedAt) * perSec) / 1000)
      updatedAt = time
      if (tokens < 1) {
        excessSince ??= time
        return false
      }
      tokens -= 1
      excessSince = null
      return true
    },
    shouldClose() {
      return excessSince !== null && now() - excessSince >= graceMs
    },
  }
}
