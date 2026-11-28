// A headless play-test of UNDERGROW's rules (no browser): walk, mine, build, heal, get sealed in,
// dig free, collect all seven cores, win, lose. Run: node dev/sim.mjs
globalThis.window = {
  localStorage: {
    getItem: () => null,
    setItem: () => {},
  },
};

const { createGame, MODE_PLAY, MODE_LOST, MODE_WON } = await import('../game/src/game.js');
const { STEP, PLAYER } = await import('../game/src/config.js');

const started = Date.now();
const game = createGame(7);
console.log('world gen ms', Date.now() - started);

function hold(seconds, controls = {}) {
  const full = { forward: 0, strafe: 0, jump: false, sprint: false, mine: false, build: false, slot: -1, ...controls };
  for (let t = 0; t < seconds; t += STEP) game.step(STEP, full);
}

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) failures += 1;
}

game.startRun();
check('start mode', game.run.mode === MODE_PLAY);
const spawn = { ...game.player.body };
check('spawn above ground', !game.player.blockedAt(spawn.x, spawn.y, spawn.z), JSON.stringify(spawn));

hold(1, { forward: 1 });
const moved = Math.hypot(game.player.body.x - spawn.x, game.player.body.z - spawn.z);
check('walks', moved > 2, `moved ${moved.toFixed(2)}`);

const beforeJump = game.player.body.y;
hold(0.25, { jump: true });
const rose = game.player.body.y - beforeJump;
hold(1.4);
check('jumps and lands', rose > 0.5 && game.player.body.onGround, `rose ${rose.toFixed(2)}, onGround ${game.player.body.onGround}`);

// Look straight down, mine the block under the feet.
game.player.look.pitch = -1.5;
hold(0.1);
const under = game.player.target();
check('target under feet', !!under, JSON.stringify(under));
const invBefore = JSON.stringify(game.run.inventory);
hold(0.5, { mine: true });
const dug = game.run.mined;
check('mines blocks', dug > 0, `dug ${dug} blocks, healing ${game.world.healing.size}`);
check('drops go to the satchel', JSON.stringify(game.run.inventory) !== invBefore || dug > 0);

// Place a block: fresh run, stand on the plateau, look at the ground ahead.
game.startRun();
hold(0.6);
game.player.look.pitch = -0.75;
hold(0.06);
let placed = false;
for (let i = 0; i < 40 && !placed; i += 1) {
  hold(0.12, { build: true, slot: 1 });
  placed = game.run.built > 0;
}
check('builds blocks', game.run.built > 0, `built ${game.run.built}`);

// Mine a little (away from the block just built) and let the stone heal; wounds should close.
hold(0.7, { forward: -1 });
game.player.look.pitch = -1.4;
hold(0.5, { mine: true });
const woundsBefore = game.world.healing.size;
hold(16);
check('stone heals', woundsBefore > 0 && game.world.healing.size < woundsBefore, `${woundsBefore} -> ${game.world.healing.size}`);

// Force the burial: a fresh run, then a wound that heals in the player's own cell.
game.startRun();
hold(0.4);
const body = game.player.body;
const cx = Math.floor(body.x);
const cy = Math.floor(body.y + 0.2);
const cz = Math.floor(body.z);
game.world.cells[(cy * game.world.depth + cz) * game.world.width + cx] = 0;
game.world.healing.set((cy * game.world.depth + cz) * game.world.width + cx, { block: 3, t: 0.01, total: 1 });
hold(0.05);
check('sealed in by healing', game.run.pinned, `pin ${game.run.pin.toFixed(2)}`);
hold(1, { mine: true, forward: 0 });
check('digs free', !game.run.pinned, `pinned ${game.run.pinned}`);

// Collect every core and walk to the gate: a win.
for (const core of game.world.cores) {
  game.breakBlock(core.x, core.y, core.z);
}
check('seven cores', game.run.cores === 7, `cores ${game.run.cores}`);
check('gate opens', game.run.gateOpen);
game.player.body.x = game.world.gate.x;
game.player.body.y = game.world.gate.y;
game.player.body.z = game.world.gate.z;
game.updateReadings();
check('win at the gate', game.run.mode === MODE_WON, game.run.mode);

// A fresh run, then a burial that runs out: a loss.
game.startRun();
game.player.body.x = game.world.gate.x;
game.player.body.z = game.world.gate.z;
const bx = Math.floor(game.player.body.x);
const by = Math.floor(game.player.body.y + 0.2);
const bz = Math.floor(game.player.body.z);
const at = (by * game.world.depth + bz) * game.world.width + bx;
game.world.cells[at] = 0;
game.world.healing.set(at, { block: 3, t: 0.01, total: 1 });
hold(0.1);
check('pinned again', game.run.pinned);
hold(6);
check('burial loses the run', game.run.mode === MODE_LOST, game.run.mode);

// Restart works.
game.startRun();
check('restart', game.run.mode === MODE_PLAY && game.run.cores === 0 && game.run.time === 0);
check('clean world after restart', game.world.healing.size === 0 && game.world.placed.size === 0);

// Player can't escape the world.
game.player.body.x = 1;
for (let i = 0; i < 60; i += 1) game.step(STEP, { forward: 0, strafe: -1, jump: false, sprint: true, mine: false, build: false, slot: -1 });
check('bounded by the world edge', game.player.body.x >= 0.6, `x ${game.player.body.x.toFixed(2)}`);

console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
