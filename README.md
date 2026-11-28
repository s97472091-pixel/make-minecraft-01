# UNDERGROW

**A first-person voxel sandbox where the stone takes back what you dig.**

Every block you mine in UNDERGROW grows back within seconds. Only blocks *you place* stay — and they pin the healing shut in a 5×5×5 pocket around them. Carry seven ember cores up out of the deep and back to the Hollow Gate before the world closes over you. Tunnels are temporary unless you shore them, the deepest wounds heal fastest, and a healed block closing over your body starts a five-second burial countdown you have to dig your way out of.

<p>
  <a href="https://make.fun/c/make-minecraft-01">
    <img alt="make.fun: Make Minecraft" src="https://make.fun/badge/make-minecraft-01.svg">
    <img alt="make.fun leaderboard rank" src="https://make.fun/badge/make-minecraft-01/s97472091-pixel/make-minecraft-01/rank.svg">
    <img alt="make.fun reward" src="https://make.fun/badge/make-minecraft-01/s97472091-pixel/make-minecraft-01/reward.svg">
  </a>
</p>

Entry for [make.fun's Make Minecraft (with a twist!)](https://make.fun/c/make-minecraft-01) bounty.

## Play

The game is plain static files: open `game/index.html` through any static server, or run:

```sh
node serve.ts
```

then open <http://localhost:8080>. Desktop Chrome with a keyboard and mouse. Everything it loads is a file under `game/`; no network requests, no build step.

| Control | Action |
| --- | --- |
| `W A S D` | walk (arrow keys work too) |
| `SPACE` | jump |
| `SHIFT` | sprint |
| Mouse | look (click the canvas to lock the pointer) |
| Left click | mine — hold to keep digging |
| Right click | build the selected block |
| `1`–`5` / wheel | choose a block |
| `ESC` / `P` | pause |
| `R` | restart the run |
| `M` | mute |

## The loop

1. **Dig** the seven ember cores out of the deep slate. Each one glows through the rock, so the dark has a direction.
2. **Shore** the passages you want to use again: mined blocks heal, placed blocks do not, and a placed block pins the stone around it shut.
3. **Escape** with all seven cores to the Hollow Gate on the hill. If a healing block closes over your body, left-click to dig free before the countdown ends — otherwise the run ends *Buried alive*.

## Hand-in

The entry is handed in by `main.ts`, which copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

```
game/index.html          page shell, HUD styles, the DOM the screens live in
game/src/main.js         boot, title/play/pause/end states, the fixed-step loop, screenshot scenes
game/src/game.js         the rules of a run: cores, scoring, mining, building, burial, win and loss
game/src/world.js        world generation, block access, the healing wounds and the placed-block pins
game/src/mesher.js       chunk geometry: only faces that touch air, tinted by direction
game/src/renderer.js     three.js scene, sky, cores' glow, healing buds, particles, held block
game/src/player.js       body physics, collision, mouse look and the block ray
game/src/hud.js          readings, hotbar, burial warning, title/win/loss screens
game/src/input.js        keyboard, mouse and pointer lock
game/src/audio.js        every sound, synthesised with Web Audio
game/src/textures.js     the block atlas, icons and sky gradient, painted in code
game/src/config.js       all tuning: blocks, palette, player, healing times
game/src/shots.js        the staged scenes behind screenshots/
game/vendor/three.min.js vendored three.js (offline)
screenshots/             four real renders of the game: title, build, twist, buried
main.ts / serve.ts       hand-in program / local static server
vendor/makefun-game.ts   make.fun's dossier library, unchanged from the starter
shots.json               which scene each screenshot came from
```

## License

[MIT](LICENSE).
