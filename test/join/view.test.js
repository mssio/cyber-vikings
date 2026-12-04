import { describe, expect, test } from "vitest"

import { AIM } from "@/game/constants.js"
import { aimAngleFromPoint, renderStatus } from "@/join/view.js"

function makeRoot() {
  const root = document.createElement("div")
  document.body.appendChild(root)
  return root
}

function makeStatus(overrides = {}) {
  return {
    scene: "battle",
    phase: 1,
    name: "ANA",
    slot: 0,
    color: "#4fc3f7",
    conn: 0.85,
    dmg: 42,
    rank: 2,
    crew: 5,
    frozen: 0,
    down: 0,
    fireReady: true,
    objective: "FIREWALL",
    feed: "ANA deleted a bot",
    ...overrides,
  }
}

describe("phone controller view", () => {
  test("renderStatus sets name and conn", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ name: "ANA", conn: 0.85 }), "connected")

    const hdr = root.querySelector("#hdr")
    expect(hdr.textContent).toContain(">_ ANA")
    expect(hdr.textContent).toContain("conn 85%")
    expect(root.querySelector("#objective").textContent).toContain("FIREWALL")
    expect(root.querySelector("#me").textContent).toContain("your dmg: 42")
    expect(root.querySelector("#me").textContent).toContain(
      "crew rank: #2 of 5",
    )
    expect(root.querySelector("#feed").textContent).toContain(
      "ANA deleted a bot",
    )
    expect(root.querySelector("#overlay").hidden).toBe(true)
  })

  test("rate-limited overlay shows when frozen > 0", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({ frozen: 2.3, fireReady: false }),
      "connected",
    )

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("rate-limited")
    expect(overlay.textContent).toContain("!! RATE LIMITED !!")
    expect(overlay.textContent).toContain("retry in 2.3s")
    expect(overlay.textContent).toContain("HTTP 429")
  })

  test("down overlay shows when down > 0", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ down: 3.5, fireReady: false }), "connected")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("down")
    expect(overlay.textContent).toContain("CONNECTION LOST")
  })

  test("hostMissing overlay", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus(), "hostMissing")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("hostMissing")
    expect(overlay.textContent).toContain("waiting for host…")
  })

  test("full overlay", () => {
    const root = makeRoot()
    renderStatus(root, null, "full")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("full")
    expect(overlay.textContent).toContain("crew full: try next round")
  })

  test("lobby overlay text", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ scene: "lobby" }), "connected")

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("lobby")
    expect(overlay.textContent).toContain("connected ✓, waiting for host")
  })

  test("win and lose overlays show result, dmg, and rank", () => {
    const root = makeRoot()
    renderStatus(
      root,
      makeStatus({ scene: "win", dmg: 120, rank: 1, crew: 4 }),
      "connected",
    )

    const overlay = root.querySelector("#overlay")
    expect(overlay.hidden).toBe(false)
    expect(overlay.dataset.mode).toBe("win")
    expect(overlay.textContent).toContain("THE CREW WINS")
    expect(overlay.textContent).toContain("120")
    expect(overlay.textContent).toContain("#1 of 4")

    renderStatus(
      root,
      makeStatus({ scene: "lose", dmg: 60, rank: 3, crew: 4 }),
      "connected",
    )
    expect(overlay.dataset.mode).toBe("lose")
    expect(overlay.textContent).toContain("OMNIMIND-9")
    expect(overlay.textContent).toContain("60")
  })

  test("--me color applied", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus({ color: "#ffd54f" }), "connected")

    expect(root.style.getPropertyValue("--me")).toBe("#ffd54f")
  })

  test("idempotent: #fire and #pad element identity unchanged across 10 calls", () => {
    const root = makeRoot()
    renderStatus(root, makeStatus(), "connected")

    const fireEl = root.querySelector("#fire")
    const padEl = root.querySelector("#pad")
    const dotEl = root.querySelector("#dot")
    expect(fireEl).not.toBeNull()
    expect(padEl).not.toBeNull()
    expect(dotEl).not.toBeNull()

    for (let i = 0; i < 10; i++) {
      renderStatus(
        root,
        makeStatus({ dmg: i * 5, frozen: i === 5 ? 1.2 : 0 }),
        i === 7 ? "reconnecting" : "connected",
      )
      expect(root.querySelector("#fire")).toBe(fireEl)
      expect(root.querySelector("#pad")).toBe(padEl)
      expect(root.querySelector("#dot")).toBe(dotEl)
    }
  })

  test("angle math: top center is pi/2, far right is AIM.min, far left is AIM.max", () => {
    const rect = { left: 100, top: 200, width: 200, height: 200 }

    // Top center: x = 200, y = 200
    expect(aimAngleFromPoint(200, 200, rect)).toBeCloseTo(Math.PI / 2, 5)
    // Far right: x = 300, y = 300
    expect(aimAngleFromPoint(300, 300, rect)).toBeCloseTo(AIM.min, 5)
    // Far left: x = 100, y = 300
    expect(aimAngleFromPoint(100, 300, rect)).toBeCloseTo(AIM.max, 5)
    // Below bottom-right clamps to AIM.min
    expect(aimAngleFromPoint(280, 380, rect)).toBeCloseTo(AIM.min, 5)
    // Below bottom-left clamps to AIM.max (never flips to far right)
    expect(aimAngleFromPoint(120, 380, rect)).toBeCloseTo(AIM.max, 5)
  })
})
