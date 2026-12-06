# Siege Party world server

Keeps one Siege Party battle going on a home server (a NAS, say) for you and your friends to come back to.
The server runs only the game's rules; each player's device draws the game, so the server has little to do.

- The game runs while anyone is in it and **waits while nobody is**.
- Each device gets **its own kingdom back** whenever it returns (it keeps a key in the browser).
- The world is saved every minute, whenever it pauses, and when the server stops.
- It serves the game pages itself: the **3D version at `/`**, the **painted version at `/2d/`**.

## On TrueNAS (with Tailscale)

1. Make a dataset for it, for example `tank/apps/siege-world`.
2. Apps → Discover Apps → ⋮ → **Install via YAML**, paste [compose.yaml](compose.yaml), and change
   `/mnt/tank/apps/siege-world` to your dataset's path.
3. Open `http://<your NAS's Tailscale name>:8787/` on a device in your tailnet (the 3D game),
   or `…:8787/2d/` (the painted one). Press **Start the world**.
4. Friends: in the Tailscale admin console, **Share** your NAS with them (or invite them to your tailnet).
   They install Tailscale, then open the same address and press **Enter the world**.

To update, stop and start the app: it fetches the newest server and game pages each time it starts.
Ending a world (in the game's menu) keeps it in the data folder as `world-ended-….json`.

## Anywhere else

`node world.mjs` with Node 20 or newer. Settings: `PORT` (8787), `DATA` (./data), `PAGES` (where to fetch the game pages from).

## Building

`node build.mjs` (needs esbuild) bundles `src/` and the game's own engine into `world.mjs`.
