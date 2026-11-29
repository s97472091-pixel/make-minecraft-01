// The interface: the run's readings (cores, score, depth, clock), the hotbar, the healing countdown,
// and the title, pause, win and burial screens. Everything here is plain DOM over the canvas, so the
// text stays crisp in a screenshot at any size.

import { BEST_KEY, BLOCKS, CORE_GOAL, HOTBAR, PRESSURE } from './config.js';
import { createBlockIcon } from './textures.js';

const byId = (id) => document.getElementById(id);

function formatClock(seconds) {
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

const ORDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function bearingName(dx, dz) {
  const angle = Math.atan2(dx, -dz);
  const index = Math.round(angle / (Math.PI / 4));
  return ORDINALS[((index % 8) + 8) % 8];
}

export function createHud(atlasCanvas) {
  const el = {
    hud: byId('hud'),
    screen: byId('screen'),
    pips: byId('pips'),
    cores: byId('core-count'),
    score: byId('score'),
    depth: byId('depth'),
    time: byId('time'),
    sense: byId('sense-value'),
    hotbar: byId('hotbar'),
    pin: byId('pin'),
    pinTime: byId('pin-time'),
    pinBar: byId('pin-bar'),
    pressure: byId('pressure'),
    pressureBar: byId('pressure-bar'),
    pressureValue: byId('pressure-value'),
    gateNote: byId('gate-note'),
    toast: byId('toast'),
  };

  const pipNodes = [];
  for (let i = 0; i < CORE_GOAL; i += 1) {
    const pip = document.createElement('i');
    el.pips.appendChild(pip);
    pipNodes.push(pip);
  }

  const slots = HOTBAR.map((id, index) => {
    const node = document.createElement('div');
    node.className = 'slot';
    node.innerHTML = `<span class="key">${index + 1}</span><img alt="${BLOCKS[id].name}"><span class="count">0</span>`;
    node.querySelector('img').src = createBlockIcon(atlasCanvas, BLOCKS[id]);
    el.hotbar.appendChild(node);
    return node;
  });

  let shownMode = null;
  let lastPip = -1;
  let lastMessage = '';
  let lastSlot = -1;
  let lastPressure = -1;
  let lastPressureWord = '';
  let lastPressureLevel = '';

  function titleScreen(best) {
    return `<div class="title-inner">
      <div class="kicker">A voxel sandbox with a memory</div>
      <h1 class="wordmark">UNDER<span>GROW</span></h1>
      <p class="tagline">Every block you dig <b>grows back</b>. Only what you build stays.
        Take seven ember cores out of the deep — and climb out before the stone closes behind you.</p>
      <div class="rules">
        <div><b>DIG</b> Ember cores sleep in the deep slate; each glows through the rock.</div>
        <div><b>SHORE</b> Tunnels heal in seconds. Every block you place pins a 5×5×5 pocket shut.</div>
        <div><b>ESCAPE</b> Carry all seven to the Hollow Gate before the healing seals you in.</div>
      </div>
      <div class="cta">CLICK TO DESCEND</div>
      <div class="keys">WASD move · SPACE jump · SHIFT sprint · LEFT CLICK mine · RIGHT CLICK build ·
        1–5 pick a block · ESC pause</div>
      <div class="best">BEST SCORE ${best > 0 ? String(best) : '—'}</div>
    </div>`;
  }

  function overScreen(game, lost) {
    const { run } = game;
    return `<div class="over-inner ${lost ? 'lost' : 'won'}">
      <div class="verdict ${lost ? '' : 'good'}">${lost ? 'RUN OVER' : 'ESCAPED'}</div>
      <div class="headline">${lost ? 'Buried alive' : 'You brought the light out'}</div>
      <p class="blurb">${
        lost
          ? 'A healed block closed over you and the count ran out. The stone keeps everything you leave behind.'
          : `Seven ember cores carried back through a world that was closing behind you. Depth ${run.bestDepth} m.`
      }</p>
      <div class="score-table">
        <div><span>EMBER CORES</span><b>${run.cores} / ${CORE_GOAL}</b></div>
        <div><span>DEEPEST</span><b>${run.bestDepth} m</b></div>
        <div><span>SCORE</span><b>${run.score}</b></div>
      </div>
      <div class="again">PRESS R OR CLICK TO DESCEND AGAIN</div>
    </div>`;
  }

  function rebuildScreen(game) {
    const { mode } = game.run;
    el.screen.className = '';
    if (mode === 'title') {
      el.screen.classList.add('title');
      el.screen.innerHTML = titleScreen(readBest());
    } else if (mode === 'lost' || mode === 'won') {
      el.screen.classList.add('over');
      el.screen.innerHTML = overScreen(game, mode === 'lost');
    } else if (mode === 'paused') {
      el.screen.classList.add('paused');
      el.screen.innerHTML =
        '<div class="paused-inner"><h2>PAUSED</h2><p>CLICK OR PRESS P TO GO BACK DOWN</p></div>';
    } else {
      el.screen.classList.add('hidden');
    }
    if (mode === 'title') el.screen.classList.remove('hidden');
    shownMode = mode;
  }

  function readBest() {
    try {
      return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
    } catch {
      return 0;
    }
  }

  function update(game) {
    const { run } = game;
    if (run.mode !== shownMode) rebuildScreen(game);
    const playing = run.mode === 'play' || run.mode === 'paused' || run.mode === 'lost' || run.mode === 'won';
    el.hud.classList.toggle('hidden', !playing);
    if (!playing) return;

    if (run.cores !== lastPip) {
      el.cores.textContent = String(run.cores);
      pipNodes.forEach((pip, i) => pip.classList.toggle('on', i < run.cores));
      lastPip = run.cores;
    }
    el.score.textContent = String(run.score);
    el.depth.textContent = String(run.bestDepth);
    el.time.textContent = formatClock(run.time);

    if (run.nearest) {
      el.sense.textContent = `${bearingName(run.nearest.dx, run.nearest.dz)} · ${Math.round(run.nearest.distance)} m`;
    } else if (run.gateOpen) {
      el.sense.textContent = `THE HOLLOW GATE · ${Math.round(run.gateDistance)} m`;
    } else {
      el.sense.textContent = '—';
    }

    el.gateNote.classList.toggle('hidden', !run.gateOpen || run.mode !== 'play');

    if (run.slot !== lastSlot) {
      slots.forEach((slot, i) => slot.classList.toggle('active', i === run.slot));
      lastSlot = run.slot;
    }
    slots.forEach((slot, i) => {
      const id = HOTBAR[i];
      const count = run.inventory[id] ?? 0;
      const countNode = slot.querySelector('.count');
      if (countNode.textContent !== String(count)) countNode.textContent = String(count);
      slot.classList.toggle('empty', count <= 0);
    });

    const pinned = run.pinned && run.mode === 'play';
    el.pin.classList.toggle('hidden', !pinned);
    if (pinned) {
      el.pinTime.textContent = Math.max(0, run.pin).toFixed(1);
      el.pinBar.style.width = `${Math.max(0, Math.min(1, run.pin / run.pinLimit)) * 100}%`;
    }

    // Stone pressure: a thin bar plus one word, written only when either actually changes.
    const pressure = Math.max(0, Math.min(1, run.pressure ?? 0));
    const percent = Math.round(pressure * 100);
    if (percent !== lastPressure) {
      el.pressureBar.style.width = `${percent}%`;
      lastPressure = percent;
    }
    const level = pressure >= PRESSURE.critical ? 'critical' : pressure >= PRESSURE.warn ? 'warn' : 'calm';
    const word = level === 'critical' ? 'CLOSING' : level === 'warn' ? 'SHORING' : pressure > 0.02 ? 'SETTLING' : 'QUIET';
    if (word !== lastPressureWord) {
      el.pressureValue.textContent = word;
      lastPressureWord = word;
    }
    if (level !== lastPressureLevel) {
      el.pressure.classList.toggle('warn', level === 'warn');
      el.pressure.classList.toggle('critical', level === 'critical');
      lastPressureLevel = level;
    }

    const message = run.message && run.messageTimer > 0 ? run.message : '';
    if (message !== lastMessage) {
      el.toast.textContent = message;
      el.toast.classList.toggle('show', message !== '');
      lastMessage = message;
    }
  }

  return { update, readBest, rebuildScreen };
}
