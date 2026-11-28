// Boot and the one loop. The title screen orbits the gate; a click descends; play advances in fixed
// 1/60 s steps while the renderer paints every frame and the HUD reads the run's state. R opens a
// fresh run, Esc pauses, and losing or winning hands the screen back to a restart.
//
// ?seed=N fixes the world. ?shot=start|twist|build|lost (with &seed=N) stages one screenshot scene,
// paints it and sets window.__shotReady.

import { STEP } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON, createGame } from './game.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.2;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas, game);
const hud = createHud(renderer.atlasCanvas);
const audio = createAudio();
const input = createInput(canvas);

window.__game = game;

function hideLoading() {
  const loading = document.getElementById('loading');
  if (!loading) return;
  loading.classList.add('done');
  loading.style.display = 'none';
}

function begin() {
  game.sound = audio;
  audio.resume();
  audio.startAmbient();
  game.startRun();
  renderer.rebuildAll();
  input.requestLock();
  hud.update(game);
}

function handleActions(actions) {
  if (actions & ACTION_RESTART) {
    if (game.run.mode === MODE_TITLE) begin();
    else if (game.run.mode === MODE_PLAY || game.run.mode === MODE_PAUSED) {
      game.startRun();
      renderer.rebuildAll();
      hud.update(game);
    } else begin();
  }
  if (actions & ACTION_MUTE) {
    const muted = audio.toggleMute();
    game.say(muted ? 'Sound off' : 'Sound on', 1.4);
  }
  if (actions & ACTION_PAUSE) {
    if (game.run.mode === MODE_PLAY) {
      game.pause();
      input.releaseLock();
    } else if (game.run.mode === MODE_PAUSED) {
      game.resume();
      input.requestLock();
      audio.resume();
    }
  }
}

function runGame() {
  let last = performance.now();
  let accumulator = 0;
  let wasLocked = false;

  window.addEventListener('pointerdown', () => {
    if (shotName) return;
    if (game.run.mode === MODE_TITLE || game.run.mode === MODE_LOST || game.run.mode === MODE_WON) {
      begin();
    } else if (game.run.mode === MODE_PAUSED) {
      game.resume();
      input.requestLock();
      audio.resume();
    } else if (game.run.mode === MODE_PLAY && !input.locked) {
      input.requestLock();
    }
  });

  document.addEventListener('pointerlockchange', () => {
    const locked = input.locked;
    if (wasLocked && !locked && game.run.mode === MODE_PLAY && !document.hidden) game.pause();
    wasLocked = locked;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) {
      game.pause();
      input.releaseLock();
    }
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    handleActions(input.takeActions());
    if (game.run.mode === MODE_PLAY) {
      const look = input.takeLook();
      game.player.turn(look.x, look.y);
      accumulator += dt;
    } else {
      input.takeLook();
      accumulator = 0;
    }

    let slot = input.takeSlot();
    let guard = 0;
    while (accumulator >= STEP && guard < 5) {
      const before = game.run.mode;
      game.step(STEP, {
        forward: input.forward(),
        strafe: input.strafe(),
        jump: input.jump(),
        sprint: input.sprint(),
        mine: input.mine(),
        build: input.build(),
        slot,
      });
      slot = -1;
      accumulator -= STEP;
      guard += 1;
      if (game.run.mode !== before) {
        accumulator = 0;
        if (game.run.mode === MODE_LOST || game.run.mode === MODE_WON) input.releaseLock();
      }
    }

    renderer.render(game, dt);
    hud.update(game);
    hideLoading();
  }

  requestAnimationFrame(frame);
}

function runShot(name) {
  stageShot(name, game);
  renderer.rebuildAll();
  hud.update(game);
  if (params.has('debug')) {
    setTimeout(() => {
      const el = document.getElementById('loading');
      el.classList.remove('done');
      el.textContent = 'DBG ' + JSON.stringify(window.__dbg || { none: true });
    }, 1200);
  }
  let painted = 0;
  // Keep painting: a still scene still needs fresh frames for the browser (and a screenshot) to
  // composite, and this costs nothing while the shot page sits idle.
  function paint() {
    requestAnimationFrame(paint);
    renderer.render(game, 1 / 60);
    hud.update(game);
    painted += 1;
    if (painted === 3) {
      hideLoading();
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

window.addEventListener('error', (event) => {
  const loading = document.getElementById('loading');
  if (!loading) return;
  loading.classList.remove('done');
  loading.textContent = `ERROR: ${event.message}`;
});
window.addEventListener('unhandledrejection', (event) => {
  const loading = document.getElementById('loading');
  if (!loading) return;
  loading.classList.remove('done');
  loading.textContent = `ERROR: ${event.reason && event.reason.message ? event.reason.message : event.reason}`;
});

if (shotName) runShot(shotName);
else runGame();
