import {
  controlTypes,
  createControlEntities,
} from "@inglorious/engine/behaviors/input/controls.js"

import { BASE_HP, GAME_SIZE, TRAINING } from "./game/constants.js"
import { Fx } from "./game/render/fx.js"
import { Screen } from "./game/render/screen.js"
import { Boss } from "./game/types/boss.js"
import { Combat } from "./game/types/combat.js"
import { Crew } from "./game/types/crew.js"
import { Game } from "./game/types/director.js"
import { Quiz } from "./game/types/quiz.js"

const [WIDTH, HEIGHT] = GAME_SIZE

// Entity shapes are the contract in docs/superpowers/plans/2026-12-03-omnimind-raid.md.
// Only `screen` has a position: it draws the whole ASCII frame from the others.
export default {
  types: {
    ...controlTypes(),
    Game,
    Crew,
    Boss,
    Combat,
    Quiz,
    Fx,
    Screen,
  },

  entities: {
    ...createControlEntities({ Space: "roundStart", Enter: "roundStart" }),

    game: {
      type: "Game",
      devMode: false,
      size: v(WIDTH, HEIGHT),
      backgroundColor: "#020405",
      state: "lobby",
      timer: 0,
      training: TRAINING.start,
      phase: 1,
    },

    crew: { type: "Crew", players: {} },

    boss: {
      type: "Boss",
      hp: { ...BASE_HP },
      max: { ...BASE_HP },
      flash: { firewall: 0, cool0: 0, cool1: 0, core: 0 },
    },

    combat: {
      type: "Combat",
      shots: [],
      bots: [],
      botTimer: 0,
      nextId: 1,
      fired: 0,
    },

    // The breach question between phases, and every question asked this round.
    quiz: { type: "Quiz", breach: null, asked: [] },

    fx: {
      type: "Fx",
      particles: [],
      shake: 0,
      banner: null,
      quote: { text: "", t: 0 },
      feed: "",
    },

    screen: {
      type: "Screen",
      position: v(0, HEIGHT, 0),
      publicUrl: "",
      hostError: false,
    },
  },
}
