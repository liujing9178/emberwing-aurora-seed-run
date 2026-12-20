# emberwing-aurora-seed-run

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/liujing9178/emberwing-aurora-seed-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/liujing9178/emberwing-aurora-seed-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Emberwing: Aurora Seed Run** — a complete original flight game.
You pilot Emberwing, a little brass ornithopter with flapping canvas wings,
sowing glowing dawn-seeds: thread the seed-rings over a polar fjord, ride
the crosswind through an ember canyon, then fly five rings by lantern-light
under the aurora on tight fuel — and settle her gently onto the meadow
strip for a graded landing (S/A/B/C).

Chase and cockpit cameras (C), lit brass gauges, an artificial horizon,
compass tape, speed and altitude tapes, fuel/hull/throttle bars, a route
chart, glide-path lanterns that change colour on approach, stall warnings,
sun-motes to gather, landing skids (G) and an air-brake (SPACE). Energy
flight model: climbing spends speed, diving buys it, banking turns her, and
below 56 knots she stalls. Every mountain, pine, cabin, cloud, aurora band
and gauge is drawn by the game's own canvas code; every sound — wingbeat
engine, wind, seed chimes — is synthesized with WebAudio. No network
requests, no external assets, no build step: static files under `game/`,
playable offline in desktop Chrome.

Controls: ←→ / A D bank, ↑↓ climb/dive (or hold the mouse and steer),
W/S throttle, SPACE air-brake, G skids, C cockpit, P pause, R restart,
M sound, 1/2/3 pick a mission on the title screen.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
