import { describe, expect, test } from "vitest"

import {
  BASE_HP,
  CELL,
  REGIONS,
  SHOT,
  SLOT_COLS,
  TURRET_ROW,
} from "@/game/constants.js"
import { aimVector, regionAt, turretOrigin } from "@/game/geometry.js"

const fullBoss = { hp: { ...BASE_HP }, max: { ...BASE_HP } }
const bossWith = (hp) => ({ hp: { ...BASE_HP, ...hp }, max: { ...BASE_HP } })

describe("turretOrigin", () => {
  test("every slot fires from just above its turret", () => {
    SLOT_COLS.forEach((col, slot) => {
      expect(turretOrigin(slot)).toEqual({ col, row: TURRET_ROW - 1 })
    })
  })
})

describe("aimVector", () => {
  test("π/2 is straight up", () => {
    const { dc, dr } = aimVector(Math.PI / 2)
    expect(dc).toBeCloseTo(0)
    expect(dr).toBeLessThan(0)
    expect(dr).toBeCloseTo(-SHOT.speed / (CELL.h / CELL.w))
  })

  test("0 is right and π is left, at full speed", () => {
    expect(aimVector(0).dc).toBeCloseTo(SHOT.speed)
    expect(aimVector(0).dr).toBeCloseTo(0)
    expect(aimVector(Math.PI).dc).toBeCloseTo(-SHOT.speed)
  })
})

describe("regionAt", () => {
  test.each([
    [50, 14, fullBoss, "core"],
    [20, 12, fullBoss, "cool0"],
    [78, 12, fullBoss, "cool1"],
    [32, 9, fullBoss, "armor"],
    [50, 25, fullBoss, "firewall"],
    [50, 25, bossWith({ firewall: 0 }), null],
    [5, 30, fullBoss, null],
    [50, 5, fullBoss, null],
    [50, 20, fullBoss, null], // the open bay under the core
    [32, 20, fullBoss, "armor"],
    [66, 20, fullBoss, "armor"],
  ])("(%d, %d) is %s", (col, row, boss, region) => {
    expect(regionAt(col, row, boss)).toBe(region)
  })

  test("region boxes cover exactly their cells", () => {
    for (const key of ["core", "cool0", "cool1"]) {
      const { col, row, w, h } = REGIONS[key]
      expect(regionAt(col, row, fullBoss)).toBe(key)
      expect(regionAt(col + w - 0.01, row + h - 0.01, fullBoss)).toBe(key)
      expect(regionAt(col - 0.01, row, fullBoss)).not.toBe(key)
      expect(regionAt(col, row + h, fullBoss)).not.toBe(key)
    }
  })

  test("firewall cells die with the firewall's hp", () => {
    const { col, row, w } = REGIONS.firewall
    const half = bossWith({ firewall: BASE_HP.firewall / 2 })
    let alive = 0
    for (let c = col; c < col + w; c++) {
      if (regionAt(c + 0.5, row + 1.5, half) === "firewall") alive++
    }
    expect(alive).toBeGreaterThan(0)
    expect(alive).toBeLessThan(w)
  })
})
