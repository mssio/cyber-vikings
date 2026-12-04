// Watches the big screen's game loop. The game only advances while the tab is
// visible (browsers pause animation frames otherwise), but statuses keep going
// out on a timer, so phones would see a frozen game that ignores their taps.
// This tells the bridge when the loop is not running, so phones can say so.

const MAX_DT = 0.1 // s: after a pause, resume where we stopped instead of jumping
const STALL_MS = 1000

/**
 * Wraps `engine.update`; call before `engine.start()`.
 *
 * @param {{ update: (dt: number) => void }} engine
 * @param {{ now?: () => number, isHidden?: () => boolean }} [deps]
 * @returns {{ isPaused: () => boolean }}
 */
export function watchFrames(
  engine,
  {
    now = () => performance.now(),
    isHidden = () => globalThis.document?.hidden ?? false,
  } = {},
) {
  const update = engine.update.bind(engine)
  let lastFrame = now()
  engine.update = (dt) => {
    update(Math.min(dt, MAX_DT))
    lastFrame = now() // only after a frame that ran: a crash counts as a stall
  }
  return {
    isPaused: () => isHidden() || now() - lastFrame > STALL_MS,
  }
}
