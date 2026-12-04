// @vitest-environment node
import { expect, test } from "vitest"

import { createRateLimiter } from "../../server/rate-limit.js"

test("allows a burst of 60 and refills 30 per second", () => {
  let time = 0
  const limiter = createRateLimiter({ now: () => time })
  for (let i = 0; i < 60; i++) expect(limiter.allow()).toBe(true)
  expect(limiter.allow()).toBe(false)
  time = 1000
  for (let i = 0; i < 30; i++) expect(limiter.allow()).toBe(true)
  expect(limiter.allow()).toBe(false)
})

test("closes after continuous excess and resets on recovery", () => {
  let time = 0
  const limiter = createRateLimiter({ perSec: 0.1, now: () => time })
  for (let i = 0; i <= 60; i++) limiter.allow()
  for (time = 1; time <= 5000; time++) {
    limiter.allow()
    expect(limiter.shouldClose()).toBe(time === 5000)
  }
  time = 11000
  expect(limiter.allow()).toBe(true)
  expect(limiter.shouldClose()).toBe(false)
})
