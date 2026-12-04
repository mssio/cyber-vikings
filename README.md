# Hackathon Game

A game made with the [Inglorious Engine](https://inglorious-engine.vercel.app/), scaffolded by [@inglorious/create-game](https://www.npmjs.com/package/@inglorious/create-game).

It starts as a small, complete game: collect coins before the time runs out. Every coin is worth as many points as your level, and every 5 points takes you up a level. Move with the arrow keys, WASD, a gamepad or a finger; press Space, the gamepad's A button or tap to play again.

## Run OMNIMIND Raid

Generate a local host key and start the game on Docker Compose.

```sh
cp .env.example .env
sed -i "s/^HOST_KEY=.*/HOST_KEY=$(openssl rand -hex 16)/" .env
docker compose up -d --build game
```

On the projector machine, open `http://localhost:3000/?host=<HOST_KEY>` with the key from your local `.env`. Phones open `/join` from the QR code. For LAN-only play, set `PUBLIC_URL` to the machine's reachable LAN origin, such as `http://192.168.1.20:3000`, and recreate `game` after changing it.

### Named Cloudflare Tunnel

In the Cloudflare Zero Trust dashboard, create a tunnel and route your public hostname to `http://game:3000`. Set `TUNNEL_TOKEN` to the tunnel token and `PUBLIC_URL` to your HTTPS hostname in `.env`. Then run `docker compose up -d --build`. The default stack starts both `game` and `tunnel`. With an empty token, the tunnel service restarts and the local game remains available.

### Quick tunnel

Leave `PUBLIC_URL` empty and set `QUICK_TUNNEL_METRICS=http://tunnel-quick:2000` in `.env`.

```sh
docker compose --profile quick up -d --build game tunnel-quick
curl -fsS http://localhost:3000/config.json
```

Wait for `publicUrl` to contain the temporary HTTPS address before opening the projector page. If it stays empty, find the HTTPS address in `docker compose --profile quick logs tunnel-quick`, set it as `PUBLIC_URL` in `.env`, and run `docker compose --profile quick up -d game`. Reopen the projector page to load the updated QR code. A new quick tunnel can receive a different address.

Run `docker compose --profile quick down` to stop the stack.

### Development and smoke test

Run `pnpm install` and `pnpm dev`. Vite proxies the relay and config to port 3000. For a built game outside Docker, run `pnpm build` and `node --env-file=.env server/index.js`.

```sh
node scripts/smoke.mjs http://localhost:3000 "$(sed -n 's/^HOST_KEY=//p' .env)"
```

To check the tunnel, use the public HTTPS origin in the same command. The smoke test checks phone join, aim and status routing. Run `pnpm test` for the test suite and `pnpm lint` for lint checks.

## How it works

- `src/game.ijs` is the whole game: `types` say how each kind of thing behaves, `entities` are the things in the game.
- A type is a set of event handlers. `update` runs every frame with the seconds since the last one; any other name answers an event sent with `api.notify(name, payload)`, like `coinCollect`.
- Types compose: the player is its own handlers plus `modernControls()` (moves with the input) and `clamped()` (stays on screen).
- `createControlEntities` maps keys, gamepad buttons and taps to the event names the types listen for.
- `test/game.test.js` drives the game frame by frame with `createGame`: press keys, advance time, check entities.

Ideas to make it yours: add an enemy that chases the player, a power-up that slows time, achievements for streaks, a leaderboard.

## Learn more

- [Engine documentation](https://inglorious-engine.vercel.app/)
- [Example games](https://github.com/IngloriousCoderz/inglorious-forge/tree/main/examples/games)

## IngloriousScript

`.ijs` files are JavaScript with vector math: `entity.position += entity.velocity * dt` adds and scales vectors made with `v(x, y, z)`, which needs no import. See [@inglorious/babel-plugin-inglorious-script](https://www.npmjs.com/package/@inglorious/babel-plugin-inglorious-script).

## Git hooks

`pnpm install` sets up Git hooks with Husky. Before every commit, the staged files are formatted with Prettier and linted with ESLint, and the commit stops while a warning is left. Before every push, `pnpm test` must pass. Run `git init` before `pnpm install`, or `pnpm prepare` after it, so the hooks are installed.
