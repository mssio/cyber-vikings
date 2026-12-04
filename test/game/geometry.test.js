import { describe, expect, test } from "vitest"

import {
  BASE_HP,
  CELL,
  REGIONS,
  SHOT,
  SLOT_COLS,
  TURRET_ROW,
} from "@/game/constants.js"
import {
  aimVector,
  choicesFor,
  regionAt,
  resolveTarget,
  turretOrigin,
} from "@/game/geometry.js"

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

  test("a damaged firewall still blocks across its whole width", () => {
    const { col, row, w } = REGIONS.firewall
    const half = bossWith({ firewall: BASE_HP.firewall / 2 })
    for (let c = col; c < col + w; c++) {
      expect(regionAt(c + 0.5, row + 1.5, half)).toBe("firewall")
    }
  })
})

describe("target picking", () => {
  const world = (phase, hp = {}, bots = []) => ({
    phase,
    boss: { hp: { ...BASE_HP, ...hp }, max: { ...BASE_HP } },
    bots,
  })

  test("choices are the live objectives of the phase, plus defend", () => {
    expect(choicesFor(1, world(1).boss)).toEqual(["firewall", "defend"])
    expect(choicesFor(2, world(2).boss)).toEqual(["cool0", "cool1", "defend"])
    expect(choicesFor(2, world(2, { cool0: 0 }).boss)).toEqual([
      "cool1",
      "defend",
    ])
    expect(choicesFor(3, world(3).boss)).toEqual(["core", "defend"])
  })

  test("auto picks the tower on the player's side, then the other", () => {
    const left = { slot: 0, target: "auto" }
    const right = { slot: 11, target: "auto" }
    expect(resolveTarget(left, world(2)).target).toBe("cool0")
    expect(resolveTarget(right, world(2)).target).toBe("cool1")
    expect(resolveTarget(left, world(2, { cool0: 0 })).target).toBe("cool1")
  })

  test("a choice that is not live falls back to the objective", () => {
    const p = { slot: 0, target: "core" }
    expect(resolveTarget(p, world(1)).target).toBe("firewall")
  })

  test("defend aims at the bot coming for this player, else any bot", () => {
    const p = { slot: 6, target: "defend" }
    const bots = [
      { id: 1, col: 40, row: 29, targetSlot: 2 },
      { id: 2, col: 54, row: 26, targetSlot: 6 },
    ]
    expect(resolveTarget(p, world(1, {}, bots))).toMatchObject({
      target: "bot",
      col: 54,
    })
    expect(resolveTarget(p, world(1, {}, [bots[0]]))).toMatchObject({
      target: "bot",
      col: 40,
    })
    expect(resolveTarget(p, world(1)).target).toBe("firewall")
  })

  test("the angle points from the turret to the target", () => {
    const up = resolveTarget({ slot: 6, target: "auto" }, world(1))
    expect(up.angle).toBeCloseTo(Math.PI / 2, 5) // col 54 is inside the wall
    const right = resolveTarget({ slot: 0, target: "cool1" }, world(2))
    expect(right.angle).toBeGreaterThan(0)
    expect(right.angle).toBeLessThan(Math.PI / 2)
  })
})
