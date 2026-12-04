import { expect, test, vi } from "vitest"

import { watchFrames } from "@/net/frames.js"

const setup = ({ hidden = false } = {}) => {
  let time = 0
  const engine = { update: vi.fn() }
  const real = engine.update
  const frames = watchFrames(engine, {
    now: () => time,
    isHidden: () => hidden,
  })
  return { engine, real, frames, tick: (ms) => (time += ms) }
}

test("a running loop is not paused", () => {
  const { engine, frames, tick } = setup()
  for (let i = 0; i < 100; i++) {
    tick(16)
    engine.update(0.016)
  }
  expect(frames.isPaused()).toBe(false)
})

test("no frame for over a second is paused, until frames come back", () => {
  const { engine, frames, tick } = setup()
  tick(1200)
  expect(frames.isPaused()).toBe(true)
  engine.update(1.2)
  expect(frames.isPaused()).toBe(false)
})

test("a hidden tab is paused straight away", () => {
  const { frames } = setup({ hidden: true })
  expect(frames.isPaused()).toBe(true)
})

test("a frame that throws counts as a stall", () => {
  const { engine, real, frames, tick } = setup()
  real.mockImplementation(() => {
    throw new Error("boom")
  })
  tick(1200)
  expect(() => engine.update(0.016)).toThrow("boom")
  expect(frames.isPaused()).toBe(true)
})

test("the first frame after a pause resumes instead of jumping ahead", () => {
  const { engine, real } = setup()
  engine.update(42) // a tab hidden for 42 s
  expect(real).toHaveBeenCalledWith(0.1)
  engine.update(0.016)
  expect(real).toHaveBeenLastCalledWith(0.016)
})
