import { fileURLToPath } from "node:url"

import babel from "vite-plugin-babel"
import { defineConfig } from "vitest/config"

const RELAY = "localhost:3000"

export default defineConfig({
  plugins: [
    babel({
      include: "src/**",
      filter: /\.ijs$/,
      babelConfig: {
        presets: ["@inglorious/inglorious-script"],
      },
    }),
  ],

  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },

  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        join: fileURLToPath(new URL("./join.html", import.meta.url)),
      },
    },
  },

  // In dev, phones on the LAN open http://<lan-ip>:5173/join.html and the
  // relay (pnpm start) runs on port 3000.
  server: {
    host: true,
    proxy: {
      "/ws": { target: `ws://${RELAY}`, ws: true },
      "/config.json": `http://${RELAY}`,
    },
  },

  test: { environment: "jsdom" },
})
