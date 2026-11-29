// The rules of one run: the world, the digger, the satchel, the seven ember cores, the clock, the
// stone's healing and the Hollow Gate. A run ends when the player carries all seven cores back to
// the gate (won) or when a healed block closes over them and the burial count runs out (lost).
// The renderer and the HUD only read this state; the loop only calls step().

import {
  AIR,
  BEST_KEY,
  BLOCKS,
  BURIAL_SECONDS,
  CORE_GOAL,
  EMBER,
  HOTBAR,
  PRESSURE,
  SCORE,
  START_KIT,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const MINE_COOLDOWN = 0.12;
/** Pressure holds this many seconds after the last block heals before it starts to bleed away. */
const PRESSURE_GRACE = 1;

export function createGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  player.spawn();

  const run = {
    mode: MODE_TITLE,
    time: 0,
    cores: 0,
    score: 0,
    mined: 0,
    built: 0,
    healed: 0,
    bestDepth: 0,
    inventory: { ...START_KIT },
    slot: 1,
    pin: 0,
    pinLimit: BURIAL_SECONDS,
    pinned: false,
    pressure: 0,
    pressurePeak: 0,
    pressureQuiet: 0,
    message: '',
    messageTimer: 0,
    gateOpen: false,
    gateDistance: 0,
    nearest: null,
    target: null,
    mineCooldown: 0,
    swing: 0,
    won: false,
  };

  /** One-shot things the renderer turns into particles and flashes. */
  const fx = [];
  /** The audio module, handed over by main.js. A silent stub keeps the game runnable on its own. */
  const sound = {
    mine() {}, place() {}, core() {}, regrow() {}, pin() {}, freed() {}, win() {}, lose() {}, gate() {},
  };

  function say(text, seconds = 2.8) {
    run.message = text;
    run.messageTimer = seconds;
  }

  function readBest() {
    try {
      return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
    } catch {
      return 0;
    }
  }

  function saveBest() {
    try {
      const best = readBest();
      if (run.score > best) window.localStorage.setItem(BEST_KEY, String(run.score));
    } catch {
      // storage can be off; the best then lasts this visit only
    }
  }

  function startRun() {
    world.reset();
    player.spawn();
    Object.assign(run, {
      mode: MODE_PLAY,
      time: 0,
      cores: 0,
      score: 0,
      mined: 0,
      built: 0,
      healed: 0,
      bestDepth: 0,
      inventory: { ...START_KIT },
      slot: 1,
      pin: 0,
      pinned: false,
      pressure: 0,
      pressurePeak: 0,
      pressureQuiet: 0,
      message: '',
      messageTimer: 0,
      gateOpen: false,
      gateDistance: 0,
      nearest: null,
      target: null,
      mineCooldown: 0,
      swing: 0,
      won: false,
    });
    fx.length = 0;
    say('Seven ember cores sleep below. The stone heals what you dig.', 4.2);
  }

  function toTitle() {
    run.mode = MODE_TITLE;
    run.pinned = false;
    run.shotPose = null;
  }

  function pause() {
    if (run.mode === MODE_PLAY) run.mode = MODE_PAUSED;
  }

  function resume() {
    if (run.mode === MODE_PAUSED) run.mode = MODE_PLAY;
  }

  function finishLost() {
    run.mode = MODE_LOST;
    run.pinned = false;
    sound.lose();
    saveBest();
  }

  function finishWon() {
    run.mode = MODE_WON;
    run.score += SCORE.escape;
    run.won = true;
    sound.win();
    saveBest();
  }

  function collectCore(x, y, z) {
    for (const core of world.cores) {
      if (core.x === x && core.y === y && core.z === z && !core.taken) {
        core.taken = true;
        run.cores += 1;
        run.score += SCORE.perCore;
        fx.push({ type: 'core', x, y, z });
        sound.core();
        if (run.cores >= CORE_GOAL) {
          run.gateOpen = true;
          say('All seven cores. The Hollow Gate is lit — get out.', 5);
          sound.gate();
        } else {
          say(`Ember core ${run.cores} of ${CORE_GOAL}`, 2.4);
        }
        return;
      }
    }
  }

  /** Break the block at a cell (the shot scenes use this too); returns the block id or AIR. */
  function breakBlock(x, y, z) {
    const id = world.mine(x, y, z);
    if (id === AIR) return AIR;
    run.mined += 1;
    run.score += SCORE.perBlock;
    run.swing = 1;
    fx.push({ type: 'break', x, y, z, id });
    sound.mine(id);
    if (id === EMBER) collectCore(x, y, z);
    else {
      const drop = BLOCKS[id].drop;
      if (drop && HOTBAR.includes(drop)) run.inventory[drop] = (run.inventory[drop] ?? 0) + 1;
    }
    return id;
  }

  function buildBlock(x, y, z, id) {
    if (!world.place(x, y, z, id)) return false;
    run.built += 1;
    fx.push({ type: 'place', x, y, z, id });
    sound.place(id);
    return true;
  }

  /** Place the block in the selected hotbar slot against the face the crosshair is on. */
  function placeFromTarget() {
    const target = run.target;
    if (!target) return false;
    if (target.nx === 0 && target.ny === 0 && target.nz === 0) return false;
    const x = target.x + target.nx;
    const y = target.y + target.ny;
    const z = target.z + target.nz;
    const id = HOTBAR[run.slot];
    if ((run.inventory[id] ?? 0) <= 0) {
      say(`No ${BLOCKS[id].name} left — mine some`, 1.8);
      return false;
    }
    if (player.overlapsCell(x, y, z)) return false;
    if (!buildBlock(x, y, z, id)) return false;
    run.inventory[id] -= 1;
    return true;
  }

  /** Break whatever block is inside the player's body, so a sealed-in player can always dig free. */
  function breakEncasing() {
    const box = player.boxAt();
    for (let y = Math.floor(box.minY); y <= Math.floor(box.maxY); y += 1) {
      for (let z = Math.floor(box.minZ); z <= Math.floor(box.maxZ); z += 1) {
        for (let x = Math.floor(box.minX); x <= Math.floor(box.maxX); x += 1) {
          if (!world.isSolid(x, y, z)) continue;
          breakBlock(x, y, z);
          run.mineCooldown = MINE_COOLDOWN;
          return true;
        }
      }
    }
    return false;
  }

  function updateReadings() {
    const body = player.body;
    const depth = Math.max(0, Math.round(world.groundAt(Math.floor(body.x), Math.floor(body.z)) - body.y));
    if (depth > run.bestDepth) run.bestDepth = depth;

    let nearest = null;
    for (const core of world.cores) {
      if (core.taken) continue;
      const dx = core.x + 0.5 - body.x;
      const dz = core.z + 0.5 - body.z;
      const dy = core.y + 0.5 - (body.y + 0.9);
      const distance = Math.hypot(dx, dz, dy);
      if (!nearest || distance < nearest.distance) nearest = { dx, dz, distance };
    }
    run.nearest = nearest;

    const gx = world.gate.x - body.x;
    const gz = world.gate.z - body.z;
    run.gateDistance = Math.hypot(gx, gz);
    if (run.gateOpen && run.gateDistance < 2.8 && Math.abs(body.y - world.gate.y) < 5) finishWon();
  }

  /** Advance one fixed step of play. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    if (run.messageTimer > 0) run.messageTimer -= dt;
    if (run.mineCooldown > 0) run.mineCooldown -= dt;
    run.swing = Math.max(0, run.swing - dt * 5.5);
    if (controls.slot >= 0 && controls.slot < HOTBAR.length) run.slot = controls.slot;

    player.update(dt, controls);
    run.target = player.target();

    if (controls.mine && run.mineCooldown <= 0) {
      if (run.pinned) {
        breakEncasing();
      } else if (run.target) {
        const broken = breakBlock(run.target.x, run.target.y, run.target.z);
        run.mineCooldown = MINE_COOLDOWN + (BLOCKS[broken]?.hardness ?? 0) * 0.4;
      }
      if (run.pinned && !player.blockedAt(player.body.x, player.body.y, player.body.z)) {
        run.pinned = false;
        run.pin = 0;
        sound.freed();
        say('Free. Keep moving.', 1.8);
      }
    }
    if (controls.build && run.mineCooldown <= 0) {
      if (placeFromTarget()) run.mineCooldown = MINE_COOLDOWN;
    }

    const healing = world.update(dt, player.boxAt(), 1 + PRESSURE.rush * run.pressure);
    if (healing.regrown > 0) {
      run.healed += healing.regrown;
      // Each block that truly closes presses the stone: the deeper the run, the faster it builds.
      const deep = 1 + Math.min(1, run.bestDepth / 30) * 0.4;
      run.pressure = Math.min(1, run.pressure + healing.regrown * PRESSURE.gain * deep);
      if (run.pressure > run.pressurePeak) run.pressurePeak = run.pressure;
      run.pressureQuiet = 0;
      sound.regrow();
    } else {
      // A moment's grace, then the pressure bleeds away while the stone stays quiet.
      run.pressureQuiet += dt;
      if (run.pressureQuiet > PRESSURE_GRACE) {
        run.pressure = Math.max(0, run.pressure - PRESSURE.decay * dt);
      }
    }
    if (healing.sealed) {
      run.pinned = true;
      run.pin = BURIAL_SECONDS;
      sound.pin();
      say('The stone closed over you — dig free!', 2.6);
    }
    if (run.pinned) {
      run.pin -= dt;
      if (run.pin <= 0) {
        finishLost();
        return;
      }
    }

    updateReadings();
    if (run.mode !== MODE_PLAY) return;
    if (!run.gateOpen && run.cores >= CORE_GOAL) run.gateOpen = true;
  }

  return {
    world,
    player,
    run,
    fx,
    sound,
    startRun,
    toTitle,
    pause,
    resume,
    step,
    breakBlock,
    buildBlock,
    placeFromTarget,
    updateReadings,
    say,
    readBest,
  };
}
