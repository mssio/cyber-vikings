// The end-of-round ranking: damage dealt plus points from CLI answers.

export const scoreOf = (p) => (p.dmg ?? 0) + (p.cli ?? 0)

/** Players best first: score, then damage, then turret order. */
export const leaderboard = (players) =>
  [...players].sort(
    (a, b) =>
      scoreOf(b) - scoreOf(a) ||
      (b.dmg ?? 0) - (a.dmg ?? 0) ||
      (a.slot ?? 0) - (b.slot ?? 0),
  )
