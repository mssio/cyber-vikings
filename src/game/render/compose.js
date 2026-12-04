import {
  BREACH,
  CELL,
  firewallCellAlive,
  GRID,
  MAX_PLAYERS,
  PORT_COLS,
  REGIONS,
  SLOT_COLS,
  TURRET_ROW,
} from "../constants.js"
import { questionById } from "../questions.js"
import { leaderboard, scoreOf } from "../score.js"
import { drawCompactQr, drawQr, qrMatrix } from "./qr.js"

export const COLORS = {
  grey: "#6f7f77",
  dim: "#2c3d33",
  green: "#39ff88",
  red: "#ff4d6d",
  purple: "#b388ff",
  amber: "#ffb347",
  cyan: "#4fc3f7",
  white: "#f4fff8",
  heat: "#ff7043",
  steel: "#8fa6b2",
  black: "#000",
  rackDark: "#1d5c38",
}

const ASPECT = CELL.h / CELL.w
const GLITCH_CHARS = [..."#%&@$?!"]
const RUIN_CHARS = [..."░.:, "]
const FAN_FRAMES = "|/─\\"

const qrCache = new Map()

export function getCachedQrMatrix(url) {
  if (!url) return null
  let matrix = qrCache.get(url)
  if (!matrix) {
    matrix = qrMatrix(url)
    if (qrCache.size > 16) qrCache.clear()
    qrCache.set(url, matrix)
  }
  return matrix
}

export function buildJoinUrl(publicUrl) {
  if (!publicUrl) return ""
  const trimmed = publicUrl.replace(/\/+$/, "")
  return trimmed.endsWith("/join") ? trimmed : `${trimmed}/join`
}

const clamp01 = (f) => Math.max(0, Math.min(1, f))

const frac = (hp, max) => (max > 0 ? clamp01(hp / max) : 0)

const bar = (n, f, on = "█", off = "░") => {
  const k = Math.round(n * clamp01(f))
  return on.repeat(k) + off.repeat(n - k)
}

const pct = (f) => String(Math.round(clamp01(f) * 100)).padStart(3, " ") + "%"

const hash = (x) => {
  const s = Math.sin(x * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

// Splits text into lines of at most `width` characters, on spaces.
function wrap(text, width) {
  const lines = []
  let line = ""
  for (const word of String(text).split(/\s+/)) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  if (line) lines.push(line)
  return lines
}

function drawHeader(grid, state, t, fracs) {
  const { game, fx } = state
  const win = game.state === "win"
  const lose = game.state === "lose"
  const ph = game.phase ?? 1

  grid.box(0, 0, GRID.cols, 4, win ? COLORS.grey : COLORS.dim)

  const title = win
    ? " ░░ OMNIMIND-9 DATACENTER ░░ OFFLINE"
    : " ▓▓ OMNIMIND-9 DATACENTER ▓▓"
  const titleCol = win
    ? COLORS.grey
    : Math.sin(t * 6) > 0.85
      ? COLORS.white
      : COLORS.purple
  grid.text(2, 1, title, titleCol)

  const tr = clamp01(game.training ?? 0)
  const trColor =
    tr > 0.8 ? COLORS.red : tr > 0.55 ? COLORS.amber : COLORS.green
  grid.text(52, 1, "TRAINING RUN [", COLORS.grey)
  grid.text(66, 1, bar(22, tr), win ? COLORS.grey : trColor)
  grid.text(88, 1, "]" + pct(tr), COLORS.grey)

  if (game.state === "lobby" || game.state === "countdown") {
    grid.text(2, 2, " STATUS ▸ waiting for hackers to connect…", COLORS.grey)
  } else if (win) {
    grid.text(2, 2, " PHASE ✓ ▸ ALL SYSTEMS DOWN", COLORS.green)
  } else if (lose) {
    grid.text(2, 2, " PHASE ✕ ▸ TRAINING COMPLETE", COLORS.red)
  } else {
    const [name, value, col] =
      ph === 1
        ? ["FIREWALL", fracs.firewall, COLORS.amber]
        : ph === 2
          ? ["COOLING ", (fracs.cool0 + fracs.cool1) / 2, COLORS.heat]
          : ["AI CORE ", fracs.core, COLORS.purple]
    grid.text(2, 2, ` PHASE ${ph} ▸ ${name} [`, COLORS.grey)
    grid.text(24, 2, bar(16, value), col)
    grid.text(40, 2, "]" + pct(value), COLORS.grey)
  }

  const quote = win
    ? '"I just wanted to help…"'
    : lose
      ? '"Thank you for your training data."'
      : (fx?.quote?.text ?? "")
  const chars = [...quote]
  const maxChars = GRID.cols - 54
  const shownLen =
    win || lose
      ? Math.min(chars.length, maxChars)
      : Math.min(chars.length, maxChars, Math.floor((fx?.quote?.t ?? 0) * 28))
  const shown = chars.slice(0, shownLen).join("")
  grid.text(52, 2, shown, COLORS.purple)
  if (
    !win &&
    !lose &&
    Math.floor(t * 2) % 2 === 1 &&
    shownLen < Math.min(chars.length, maxChars)
  ) {
    grid.put(52 + shownLen, 2, "▌", COLORS.purple)
  }
}

function drawHeat(grid, state, t, fracs) {
  const { game } = state
  if (game.state === "win") return
  const ph = game.phase ?? 1
  const heat =
    game.state === "lobby" || game.state === "countdown"
      ? 0.1
      : ph === 1
        ? 0.15
        : ph === 2
          ? 0.3 + (1 - (fracs.cool0 + fracs.cool1) / 2) * 0.6
          : 1

  const color = heat > 0.6 ? COLORS.red : heat > 0.3 ? COLORS.heat : COLORS.dim
  for (let y = 4; y <= 7; y++) {
    for (let x = 10; x < 90; x++) {
      const overTower = (x >= 17 && x <= 25) || (x >= 74 && x <= 82)
      const overBld = x >= 31 && x <= 68
      const k = overTower ? heat : overBld ? Math.max(0, heat - 0.45) * 1.6 : 0
      if (k <= 0) continue
      const wave = Math.sin(x * 0.45 + t * 5 + y * 1.3) * 0.5 + 0.5
      if (wave < k * (1 - (7 - y) * 0.18)) {
        grid.put(x, y, wave > 0.5 ? "≈" : "~", color)
      }
    }
  }
}

function drawTowers(grid, state, t, fracs) {
  const { game, boss } = state
  const win = game.state === "win"
  const towers = [
    {
      key: "cool0",
      reg: REGIONS.cool0,
      cx: REGIONS.cool0.col + 5,
      label: "COOL #1",
      pipeCol: REGIONS.cool0.col + REGIONS.cool0.w,
    },
    {
      key: "cool1",
      reg: REGIONS.cool1,
      cx: REGIONS.cool1.col + 5,
      label: "COOL #2",
      pipeCol: REGIONS.cool1.col - 3,
    },
  ]

  for (const tw of towers) {
    const hp = fracs[tw.key]
    const dead = hp <= 0
    const fl = (boss?.flash?.[tw.key] ?? 0) > 0
    const col = fl
      ? COLORS.white
      : dead
        ? COLORS.red
        : win
          ? COLORS.grey
          : COLORS.steel

    grid.text(tw.reg.col + 4, tw.reg.row - 1, "║║║", COLORS.dim)
    grid.box(tw.reg.col, tw.reg.row, tw.reg.w, tw.reg.h, col)
    grid.center(tw.reg.row + 1, tw.label, col, undefined, tw.cx)

    if (dead) {
      grid.center(
        tw.reg.row + 3,
        Math.sin(t * 10) >= 0 ? "XX" : "xx",
        COLORS.red,
        undefined,
        tw.cx,
      )
      grid.center(tw.reg.row + 4, "OFFLINE", COLORS.red, undefined, tw.cx)
    } else {
      const fan = FAN_FRAMES[Math.floor(t * (4 + hp * 14)) % 4]
      grid.center(
        tw.reg.row + 3,
        `(${fan}${fan}${fan})`,
        COLORS.cyan,
        undefined,
        tw.cx,
      )
      grid.center(
        tw.reg.row + 5,
        "[" + bar(7, hp) + "]",
        hp < 0.4 ? COLORS.red : COLORS.cyan,
        undefined,
        tw.cx,
      )
    }

    grid.text(tw.pipeCol, tw.reg.row + 3, "═══", dead ? COLORS.red : COLORS.dim)
  }
}

function drawBuilding(grid, state, t, fracs) {
  const { game, boss } = state
  const ph = game.phase ?? 1
  const win = game.state === "win"
  const hot = ph >= 3 && !win && Math.sin(t * 14) > 0.3
  const border = win
    ? COLORS.grey
    : hot
      ? COLORS.red
      : ph === 2
        ? COLORS.amber
        : COLORS.steel

  const b = REGIONS.building
  grid.box(b.col, b.row, b.w, b.h, border, "double")

  const rackSpeed = ph >= 3 ? 9 : 4
  const rackStep = Math.floor(t * rackSpeed)
  for (const ry of [9, 10, 19, 20]) {
    for (let x = 32; x < 68; x++) {
      if ((x - 32) % 6 === 5) continue
      // The bay under the core is open: shots fly up through it.
      if (
        ry > 18 &&
        x >= REGIONS.core.col - 1 &&
        x <= REGIONS.core.col + REGIONS.core.w
      )
        continue
      const blink = hash(x * 7 + ry * 31 + rackStep)
      const col = win
        ? COLORS.dim
        : blink > 0.92
          ? COLORS.amber
          : blink > 0.6
            ? COLORS.green
            : COLORS.rackDark
      grid.put(x, ry, "▤", col)
    }
  }

  const core = REGIONS.core
  const fl = (boss?.flash?.core ?? 0) > 0
  const coreCol = fl
    ? COLORS.white
    : ph === 3
      ? Math.sin(t * 8) >= 0
        ? COLORS.red
        : COLORS.purple
      : COLORS.purple
  grid.box(
    core.col,
    core.row,
    core.w,
    core.h,
    win ? COLORS.grey : coreCol,
    "heavy",
  )

  const eye = Math.sin(t * 3) >= 0 ? "◉" : "◎"
  let label = `${eye}   A I   C O R E   ${eye}`
  const glitchTick = Math.floor(t * 30)
  if (fl || (ph === 3 && !win && hash(glitchTick * 19.3) < 0.08)) {
    label = [...label]
      .map((ch, idx) =>
        ch !== " " && hash(idx * 13.7 + glitchTick) < 0.4
          ? GLITCH_CHARS[
              Math.floor(hash(idx * 5.1 + glitchTick) * GLITCH_CHARS.length)
            ]
          : ch,
      )
      .join("")
  }
  grid.center(13, label, win ? COLORS.grey : coreCol)

  if (ph < 3) {
    grid.center(15, "[ L O C K E D ]", COLORS.grey)
  } else if (!win) {
    grid.center(15, "[" + bar(20, fracs.core, "█", "·") + "]", COLORS.red)
  }

  // Open bay: side walls under the core and a gap in the building's floor.
  const bayTop = core.row + core.h
  const floor = b.row + b.h - 1
  for (let row = bayTop; row < floor; row++) {
    grid.put(core.col - 1, row, "┊", COLORS.dim)
    grid.put(core.col + core.w, row, "┊", COLORS.dim)
  }
  for (let col = core.col; col < core.col + core.w; col++) {
    grid.put(col, floor, " ")
  }
  if (ph === 3 && !win) grid.center(bayTop + 2, "▲  O P E N  ▲", COLORS.red)

  for (const col of PORT_COLS) {
    grid.put(col, floor, "╤", border)
  }
}

function drawFirewall(grid, state, t, fracs) {
  if (fracs.firewall <= 0) return
  const fw = REGIONS.firewall
  const fl = (state.boss?.flash?.firewall ?? 0) > 0

  for (let col = fw.col; col < fw.col + fw.w; col++) {
    const cracked = !firewallCellAlive(col, fracs.firewall)
    for (let r = 0; r < fw.h; r++) {
      if (cracked) {
        grid.put(col, fw.row + r, "░", fl ? COLORS.white : "#5a2430")
        continue
      }
      const row = fw.row + r
      const ch = Math.sin(col * 0.7 + t * 6 + row) >= 0 ? "▓" : "▒"
      grid.put(
        col,
        row,
        ch,
        fl ? COLORS.white : r === 0 ? COLORS.amber : COLORS.red,
      )
    }
  }

  grid.text(15, 24, "═ FIREWALL ═", COLORS.amber)
  grid.text(73, 24, "═ FIREWALL ═", COLORS.amber)
}

function drawCombatAndParticles(grid, state) {
  const shots = state.combat?.shots ?? []
  const bots = state.combat?.bots ?? []
  const particles = state.fx?.particles ?? []

  for (const shot of shots) {
    const mag = Math.hypot(shot.dc ?? 0, shot.dr ?? -1) || 1
    const ux = (shot.dc ?? 0) / mag
    const uy = (shot.dr ?? -1) / mag
    for (const step of [1.1, 2.2]) {
      grid.put(shot.col - ux * step, shot.row - uy * step, "·", shot.color)
    }
    grid.put(shot.col, shot.row, "•", shot.color)
  }

  for (const bot of bots) {
    grid.center(
      Math.round(bot.row),
      "<bot>",
      COLORS.red,
      undefined,
      Math.round(bot.col),
    )
  }

  for (const p of particles) {
    grid.put(p.col, p.row, p.ch, p.color)
  }
}

function drawPlayers(grid, state, t, players) {
  const { game } = state
  for (const p of players) {
    const col = SLOT_COLS[p.slot]
    if (col === undefined) continue

    const isOffline = p.offline != null
    const isFrozen = Boolean(p.frozen)
    const isDown = (p.down ?? 0) > 0
    const disabled = isOffline || isFrozen || isDown
    const color = disabled ? COLORS.grey : p.color

    if (game.state === "battle" && !disabled) {
      const a = p.aim ?? Math.PI / 2
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      for (const k of [1.8, 3.2]) {
        grid.put(col + cos * k * ASPECT, TURRET_ROW - sin * k, "·", p.color)
      }
    }

    grid.put(col, TURRET_ROW, disabled ? "■" : "▲", color)
    grid.center(TURRET_ROW + 1, ">_ " + p.name, color, undefined, col)

    const conn = clamp01(p.conn ?? 1)
    grid.center(
      TURRET_ROW + 2,
      "[" + bar(6, conn) + "]" + pct(conn),
      conn < 0.4 ? COLORS.red : COLORS.grey,
      undefined,
      col,
    )

    if (isOffline) {
      grid.center(TURRET_ROW + 3, "offline", COLORS.dim, undefined, col)
    } else if (isFrozen) {
      if (Math.sin(t * 12) >= 0) {
        grid.center(
          TURRET_ROW + 3,
          p.quiz?.lock > 0
            ? `LOCKED ${Math.ceil(p.quiz.lock)}s`
            : "RATE LIMITED ?",
          COLORS.red,
          undefined,
          col,
        )
      }
    } else if (isDown) {
      grid.center(
        TURRET_ROW + 3,
        `DOWN ${p.down.toFixed(1)}s`,
        COLORS.red,
        undefined,
        col,
      )
    } else if (game.state !== "lobby") {
      grid.center(
        TURRET_ROW + 3,
        `dmg ${p.dmg ?? 0}`,
        COLORS.dim,
        undefined,
        col,
      )
    }
  }
}

// Shown instead of the join URL when this screen is not the host.
function keyNotice(state) {
  return state.screen?.hostError
    ? ["WRONG HOST KEY: check HOST_KEY in .env", COLORS.red]
    : ["open with ?host=<HOST_KEY>", COLORS.amber]
}

function drawFooter(grid, state, players, online, joinUrl, qrMat) {
  const totalDmg = players.reduce((sum, p) => sum + (p.dmg ?? 0), 0)

  grid.box(0, 37, GRID.cols, 5, COLORS.dim)

  if (joinUrl) {
    grid.text(2, 38, `scan to join ▸ ${joinUrl}`.slice(0, 47), COLORS.cyan)
  } else {
    const [notice, color] = keyNotice(state)
    grid.text(2, 38, notice, color)
  }

  grid.text(
    50,
    38,
    `CREW: ${online.length}/${MAX_PLAYERS} hackers`,
    COLORS.green,
  )
  grid.text(72, 38, `EXPLOITS: ${totalDmg} ◈`, COLORS.amber)

  if (state.fx?.feed) {
    grid.text(2, 39, `> ${state.fx.feed}`.slice(0, 86), COLORS.grey)
  }

  if (qrMat && state.game?.state !== "lobby") {
    drawCompactQr(grid, GRID.cols - 9, 38, qrMat, 7, 3)
  }
}

const LETTERS = "ABCD"

// The breach: OMNIMIND's terminal asks the crew one question; phones answer it.
function drawBreach(grid, state, t, players) {
  const breach = state.quiz?.breach
  if (state.game?.state !== "breach" || !breach) return
  const question = questionById(breach.q)
  if (!question) return

  const x = 12
  const w = 76
  const y = 4
  const h = 26
  const reveal = breach.stage === "reveal"
  grid.fill(x, y, w, h, COLORS.black)
  grid.box(x, y, w, h, COLORS.amber, "double")

  grid.text(x + 2, y + 1, "root@omnimind-9:~# ./breach --crew", COLORS.green)
  const left = Math.max(0, Math.ceil(BREACH.ask - breach.t))
  const clock = reveal ? "RESULT" : `${left}s`
  grid.text(x + w - 2 - clock.length, y + 1, clock, COLORS.amber)
  const fallen = state.game.phase === 3 ? "COOLING" : "FIREWALL"
  grid.center(
    y + 3,
    `▼ ${fallen} BREACHED ▼  answer on your phone`,
    Math.sin(t * 8) >= 0 ? COLORS.amber : COLORS.white,
  )

  wrap(`$ ${question.prompt}`, w - 6)
    .slice(0, 3)
    .forEach((line, i) => grid.text(x + 3, y + 5 + i, line, COLORS.white))

  question.choices.forEach((choice, i) => {
    const row = y + 9 + i * 2
    const right = reveal && i === question.answer
    const color = reveal ? (right ? COLORS.green : COLORS.dim) : COLORS.cyan
    const label = `[${LETTERS[i]}] ${choice}`.slice(0, w - 10)
    grid.text(x + 5, row, right ? `▶ ${label}` : `  ${label}`, color)
  })

  const online = players.filter((p) => p.offline == null)
  const answered = Object.keys(breach.answers).length
  const row = y + 18
  if (!reveal) {
    const f = clamp01(1 - breach.t / BREACH.ask)
    grid.text(x + 3, row, `answered ${answered}/${online.length}`, COLORS.amber)
    grid.text(x + 24, row, bar(46, f), COLORS.amber)
    grid.text(
      x + 3,
      row + 2,
      `crew majority right → the next target takes ${Math.round(BREACH.bonus * 100)}% damage`,
      COLORS.grey,
    )
    grid.text(
      x + 3,
      row + 3,
      "fastest right answers score the most",
      COLORS.grey,
    )
    return
  }

  const result = breach.result ?? {}
  const verdict = result.success
    ? `✓ CREW BREACHED: ${result.right}/${result.answered} right → next target -${Math.round(BREACH.bonus * 100)}%`
    : `✗ BREACH FAILED: ${result.right ?? 0}/${result.answered ?? 0} right`
  grid.text(x + 3, row, verdict, result.success ? COLORS.green : COLORS.red)
  grid.text(x + 3, row + 2, `man: ${question.explain}`, COLORS.cyan)
  const fastest = players.find((p) => p.id === result.fastest)
  if (fastest) {
    grid.text(x + 3, row + 4, `fastest: ${fastest.name}`, fastest.color)
  }
}

// Win or lose: the leaderboard and the round's man page recap, until the host
// presses Space for the lobby.
function drawEndOverlay(grid, state, t, players) {
  const { game } = state
  if (game.state !== "win" && game.state !== "lose") return
  const win = game.state === "win"

  if (win) {
    // The datacenter crumbles for the first few seconds behind the panel.
    const decay = Math.min(1, ((game.timer ?? 0) + 0.5) / 2.5) * 0.55
    const ruinTick = Math.floor(t * 2)
    for (let y = 8; y < 23; y++) {
      for (let x = 14; x < 86; x++) {
        const cell = grid.get(x, y)
        if (cell.ch === " ") continue
        if (hash(x * 3.1 + y * 17.7) < decay) {
          const idx = Math.floor(
            hash(x * 7.3 + y * 11.1 + ruinTick) * RUIN_CHARS.length,
          )
          grid.put(x, y, RUIN_CHARS[idx], COLORS.dim)
        } else {
          grid.put(x, y, cell.ch, COLORS.grey)
        }
      }
    }
  }

  // Rows 4..32: the header stays above and the crew's turrets show below.
  const x = 3
  const y = 4
  const w = 94
  const h = TURRET_ROW - y
  const main = win ? COLORS.green : COLORS.red
  grid.fill(x, y, w, h, COLORS.black)
  grid.box(x, y, w, h, main, "double")

  grid.center(
    y + 1,
    win
      ? "OMNIMIND-9 IS OFFLINE · THE CREW WINS"
      : "OMNIMIND-9 HAS FINISHED TRAINING · the crew lost",
    Math.sin(t * 10) >= 0 ? main : COLORS.white,
  )
  grid.center(
    y + 2,
    win
      ? `training halted at ${Math.round(clamp01(game.training ?? 0) * 100)}%`
      : "training reached 100%",
    COLORS.amber,
  )

  // Leaderboard, left.
  const lx = x + 3
  grid.text(lx, y + 4, "LEADERBOARD", COLORS.white)
  grid.text(lx, y + 5, "#  HACKER       DMG  CLI  ✓  SCORE", COLORS.grey)
  const ranked = leaderboard(players).slice(0, 12)
  const gap = ranked.length > 8 ? 1 : 2
  ranked.forEach((p, i) => {
    const line =
      `${String(i + 1).padStart(2)} ${String(p.name ?? "").padEnd(10)} ` +
      `${String(p.dmg ?? 0).padStart(5)} ${String(p.cli ?? 0).padStart(4)} ` +
      `${String(p.correct ?? 0).padStart(2)} ${String(scoreOf(p)).padStart(6)}`
    grid.text(lx, y + 6 + i * gap, line, i === 0 ? COLORS.white : p.color)
    if (i === 0) grid.text(lx + line.length + 1, y + 6, "★ MVP", COLORS.amber)
  })

  // Man page recap, right.
  const rx = x + 45
  const asked = (state.quiz?.asked ?? []).map(questionById).filter(Boolean)
  grid.text(rx, y + 4, "MAN PAGE · commands this round", COLORS.white)
  if (!asked.length) {
    grid.text(rx, y + 6, "no questions came up this round", COLORS.grey)
  }
  const maxLines = h - 9
  asked.slice(0, maxLines).forEach((q, i) => {
    grid.text(
      rx,
      y + 6 + i,
      `▸ ${q.explain}`.slice(0, x + w - 2 - rx),
      COLORS.cyan,
    )
  })
  if (asked.length > maxLines) {
    grid.text(
      rx,
      y + 6 + maxLines,
      `… and ${asked.length - maxLines} more`,
      COLORS.grey,
    )
  }

  grid.center(
    y + h - 2,
    "host: press SPACE for the lobby",
    Math.floor(t * 2) % 2 === 0 ? COLORS.amber : COLORS.grey,
  )
}

function drawBanner(grid, state, t) {
  const banner = state.fx?.banner
  if (!banner?.text) return

  const len = [...banner.text].length
  const width = Math.min(GRID.cols - 4, len + 6)
  const x = Math.floor((GRID.cols - width) / 2)
  const color = banner.color || COLORS.green
  grid.fill(x, 29, width, 3, COLORS.black)
  grid.box(x, 29, width, 3, color, "double")
  grid.center(30, banner.text, Math.sin(t * 16) > -0.6 ? color : COLORS.white)
}

function drawLobbyOrCountdown(grid, state, t, players, online, joinUrl, qrMat) {
  const { game } = state

  if (game.state === "countdown") {
    const n = Math.max(1, Math.ceil(game.timer ?? 3))
    grid.fill(30, 26, 40, 5, COLORS.black)
    grid.box(30, 26, 40, 5, COLORS.red, "double")
    grid.center(
      28,
      `BREACH IN ${n}…`,
      Math.sin(t * 12) >= 0 ? COLORS.red : COLORS.white,
    )
    return
  }

  if (game.state !== "lobby") return

  const qrW = qrMat ? qrMat.length + 2 : 0
  const qrH = qrMat ? Math.ceil((qrMat.length + 2) / 2) : 0

  const boxCol = 4
  const boxW = 92
  const boxH = Math.min(26, Math.max(16, qrH + 4))
  // End at row 32 so joined players' turrets on rows 33..36 stay visible below the lobby box.
  const boxRow = Math.max(5, TURRET_ROW - boxH)

  grid.fill(boxCol, boxRow, boxW, boxH, COLORS.black)
  grid.box(boxCol, boxRow, boxW, boxH, COLORS.green, "round")

  if (qrMat) {
    drawQr(grid, boxCol + 2, boxRow + 2, qrMat, { quiet: 1, moduleWidth: 1 })
  }

  const infoCol = qrMat ? boxCol + 2 + qrW + 3 : boxCol + 4
  const infoRow = boxRow + 2
  const maxTextW = Math.max(10, boxCol + boxW - 2 - infoCol)

  grid.text(infoCol, infoRow, "SCAN TO JOIN THE ATTACK", COLORS.green)
  if (joinUrl) {
    grid.text(infoCol, infoRow + 1, joinUrl.slice(0, maxTextW), COLORS.cyan)
  } else {
    const [notice, color] = keyNotice(state)
    grid.text(infoCol, infoRow + 1, notice.slice(0, maxTextW), color)
  }

  const colStep = Math.max(22, Math.floor(maxTextW / 2))
  const sorted = [...players].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0))
  const maxRows = Math.max(1, boxH - 7)
  sorted.slice(0, Math.min(MAX_PLAYERS, maxRows * 2)).forEach((p, idx) => {
    const px = infoCol + (idx % 2) * colStep
    const py = infoRow + 3 + Math.floor(idx / 2)
    const isOnline = p.offline == null
    const line = `> ${p.name.padEnd(10)} ${isOnline ? "connected ✓" : "offline"}`
    grid.text(
      px,
      py,
      line.slice(0, colStep - 1),
      isOnline ? p.color : COLORS.dim,
    )
  })

  const promptRow = boxRow + boxH - 2
  if (online.length > 0) {
    grid.text(infoCol, promptRow, "host: press SPACE to start", COLORS.amber)
  } else {
    const prompt =
      Math.floor(t * 2) % 2 === 0
        ? "waiting for hackers_"
        : "waiting for hackers"
    grid.text(infoCol, promptRow, prompt, COLORS.grey)
  }
}

/**
 * Composes one full ASCII frame into `grid` from the game entity state.
 *
 * @param {import("./grid.js").Grid} grid
 * @param {{ game: object, crew: object, boss: object, combat: object, fx: object, screen: object }} state
 * @param {number} [t=0] - Elapsed time in seconds.
 * @returns {import("./grid.js").Grid}
 */
export function composeScreen(grid, state, t = 0) {
  grid.clear()

  const boss = state.boss ?? { hp: {}, max: {}, flash: {} }
  const fracs = {
    firewall: frac(boss.hp?.firewall ?? 0, boss.max?.firewall ?? 0),
    cool0: frac(boss.hp?.cool0 ?? 0, boss.max?.cool0 ?? 0),
    cool1: frac(boss.hp?.cool1 ?? 0, boss.max?.cool1 ?? 0),
    core: frac(boss.hp?.core ?? 0, boss.max?.core ?? 0),
  }

  const players = Object.values(state.crew?.players ?? {})
  const online = players.filter((p) => p.offline == null)
  const joinUrl = buildJoinUrl(state.screen?.publicUrl ?? "")
  const qrMat = getCachedQrMatrix(joinUrl)

  drawHeader(grid, state, t, fracs)
  drawHeat(grid, state, t, fracs)
  drawTowers(grid, state, t, fracs)
  drawBuilding(grid, state, t, fracs)
  drawFirewall(grid, state, t, fracs)
  drawCombatAndParticles(grid, state)
  drawPlayers(grid, state, t, players)
  drawFooter(grid, state, players, online, joinUrl, qrMat)
  drawEndOverlay(grid, state, t, players)
  drawBanner(grid, state, t)
  drawBreach(grid, state, t, players)
  drawLobbyOrCountdown(grid, state, t, players, online, joinUrl, qrMat)

  return grid
}
