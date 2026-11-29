// The four scenes behind the screenshots. Each one is built from the game's own rules — real blocks
// mined (so the stone is really healing), real blocks placed (so they really pin it) — and then the
// camera is put where the shot needs it. ?shot=start|twist|build|lost&seed=N.

import { AIR, BARK, BLOOM, BONE, SOIL, STONE } from './config.js';
import { MODE_LOST, MODE_PLAY } from './game.js';

/** Where a camera at `from` has to look to put `at` in the middle of the frame. */
function poseLookingAt(from, at) {
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const dz = at.z - from.z;
  return {
    x: from.x,
    y: from.y,
    z: from.z,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  };
}

/** Break a run of cells with the game's own mining, so each one leaves a real healing wound. */
function excavate(game, cells) {
  for (const [x, y, z] of cells) game.breakBlock(x, y, z);
}

/** The stepped pit outside the gate: dug, healing, and propped up in four places. */
function digQuarry(game) {
  const { world } = game;
  const gate = world.gate;
  // Pick a flat, treeless patch of ground near the gate for the dig.
  let site = null;
  for (let ring = 0; ring < 2 && !site; ring += 1) {
    const radius = 12 + ring * 4;
    for (let a = 0; a < 16 && !site; a += 1) {
      const angle = (a / 16) * Math.PI * 2 + 0.2;
      const x = Math.round(gate.x + Math.cos(angle) * radius);
      const z = Math.round(gate.z + Math.sin(angle) * radius);
      const top = world.topY(x, z);
      if (world.get(x, top, z) === AIR || world.get(x, top, z) === BARK || world.get(x, top, z) === BLOOM) continue;
      let flat = true;
      for (let dx = -2; dx <= 2 && flat; dx += 1) {
        for (let dz = -2; dz <= 2 && flat; dz += 1) {
          if (Math.abs(world.topY(x + dx, z + dz) - top) > 2) flat = false;
        }
      }
      if (flat) site = { x, z, top };
    }
  }
  if (!site) site = { x: Math.round(gate.x) + 13, z: Math.round(gate.z) + 2, top: world.topY(Math.round(gate.x) + 13, Math.round(gate.z) + 2) };
  const siteX = site.x;
  const siteZ = site.z;
  const top = site.top;
  const cells = [];
  for (let layer = 0; layer < 8; layer += 1) {
    const radius = 8.2 - layer * 0.85;
    const y = top - layer;
    for (let dx = -7; dx <= 7; dx += 1) {
      for (let dz = -7; dz <= 7; dz += 1) {
        if (Math.hypot(dx, dz) > radius) continue;
        cells.push([siteX + dx, y, siteZ + dz]);
      }
    }
  }
  excavate(game, cells);

  // Four stone props at the rim: the blocks that pin the healing shut.
  const props = [
    [siteX - 10, siteZ - 9],
    [siteX + 10, siteZ - 9],
    [siteX - 10, siteZ + 9],
    [siteX + 10, siteZ + 9],
  ];
  for (const [px, pz] of props) {
    const py = top + 1;
    game.buildBlock(px, py, pz, STONE);
    game.buildBlock(px, py + 1, pz, STONE);
    game.buildBlock(px, py + 2, pz, BLOOM);
  }
  // A bark step down into the pit and a bone marker on the rim.
  game.buildBlock(siteX - 2, top, siteZ + 6, BONE);
  game.buildBlock(siteX + 1, top, siteZ - 6, SOIL);
  game.buildBlock(siteX + 2, top, siteZ - 6, BLOOM);

  // Let the nearest wounds show their buds; the rest keep healing on their own timers.
  let i = 0;
  for (const wound of world.healing.values()) {
    wound.t = 0.4 + (i % 11) * 0.28;
    i += 1;
  }
  return { siteX, siteZ, top };
}

/** A stone watchtower on the high ground near the gate, with a walkway toward it. */
function raiseTower(game) {
  const { world } = game;
  const gate = world.gate;
  let site = null;
  for (let a = 0; a < 12; a += 1) {
    const angle = (a / 12) * Math.PI * 2 + 0.3;
    const x = Math.round(gate.x + Math.cos(angle) * 15);
    const z = Math.round(gate.z + Math.sin(angle) * 15);
    const y = world.topY(x, z);
    if (y < gate.y - 1) continue;
    if (!site || y > site.y) site = { x, z, y };
  }
  if (!site) site = { x: Math.round(gate.x) - 12, z: Math.round(gate.z) + 10, y: gate.y - 1 };

  const bx = site.x;
  const bz = site.z;
  const base = site.y;
  const floor = base + 7;
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dz = -2; dz <= 2; dz += 1) game.buildBlock(bx + dx, floor, bz + dz, STONE);
  }
  for (let y = 1; y <= 5; y += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
        if (!edge) continue;
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        const window = y === 3 && (dx === 0 || dz === 0);
        game.buildBlock(bx + dx, floor + y, bz + dz, window ? BLOOM : STONE);
      }
    }
  }
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    game.buildBlock(bx + dx, floor + 6, bz + dz, BONE);
  }
  world.set(bx - 2, floor + 1, bz, AIR);
  world.set(bx - 2, floor + 2, bz, AIR);

  // A stone walkway from the tower toward the gate, with bloom lanterns down one side.
  const dx = gate.x - (bx + 0.5);
  const dz = gate.z - (bz + 0.5);
  const length = Math.hypot(dx, dz) || 1;
  const ux = dx / length;
  const uz = dz / length;
  for (let step = 3; step < 12; step += 1) {
    for (let side = 0; side < 2; side += 1) {
      const px = Math.round(bx + ux * step - uz * side);
      const pz = Math.round(bz + uz * step + ux * side);
      game.buildBlock(px, floor, pz, STONE);
    }
    if (step % 4 === 1) {
      const px = Math.round(bx + ux * step - uz * 2);
      const pz = Math.round(bz + uz * step + ux * 2);
      game.buildBlock(px, floor + 1, pz, BLOOM);
      game.buildBlock(px, floor + 2, pz, BONE);
    }
  }
  return { bx, bz, base, floor, ux, uz };
}

/**
 * Stage one screenshot scene. `name` is start (the title), twist (the quarry healing), build (the
 * tower) or lost (buried); anything else is the title.
 */
export function stageShot(name, game) {
  game.shotPose = null;
  game.startRun();
  const { world, player, run } = game;

  if (name === 'twist' || name === 'lost') {
    const quarry = digQuarry(game);
    run.mode = MODE_PLAY;
    run.cores = name === 'lost' ? 3 : 2;
    run.score = name === 'lost' ? 1180 : 860;
    run.bestDepth = 18;
    run.time = name === 'lost' ? 214 : 96;
    run.inventory = { [SOIL]: 7, [STONE]: 2, [BARK]: 4, [BLOOM]: 6, [BONE]: 1 };
    run.slot = 4;

    if (name === 'lost') {
      const pose = poseLookingAt(
        { x: quarry.siteX - 11, y: quarry.top + 3.4, z: quarry.siteZ + 7.5 },
        { x: quarry.siteX + 1, y: quarry.top - 3.5, z: quarry.siteZ - 2 },
      );
      game.shotPose = pose;
      player.body.x = quarry.siteX - 10;
      player.body.y = quarry.top - 1;
      player.body.z = quarry.siteZ + 7;
      player.look.yaw = pose.yaw;
      player.look.pitch = pose.pitch;
      run.mode = MODE_LOST;
      run.pinned = false;
      run.message = '';
      run.messageTimer = 0;
    } else {
      const pose = poseLookingAt(
        { x: quarry.siteX - 11, y: quarry.top + 3.6, z: quarry.siteZ + 7.5 },
        { x: quarry.siteX + 2.5, y: quarry.top - 3.5, z: quarry.siteZ - 3.5 },
      );
      game.shotPose = pose;
      player.body.x = quarry.siteX - 11;
      player.body.y = quarry.top + 1;
      player.body.z = quarry.siteZ + 7.5;
      player.look.yaw = pose.yaw;
      player.look.pitch = pose.pitch;
      run.message = 'The stone is healing — shore it or lose the way back';
      run.messageTimer = 3;
      // The HUD's pressure bar has to be visibly mid-warning in this shot.
      run.pressure = 0.72;
      run.pressurePeak = 0.72;
    }
    run.target = player.target();
    game.updateReadings();
    return;
  }

  if (name === 'build') {
    const tower = raiseTower(game);
    run.mode = MODE_PLAY;
    run.cores = 4;
    run.score = 1420;
    run.bestDepth = 24;
    run.time = 188;
    run.inventory = { [SOIL]: 12, [STONE]: 34, [BARK]: 9, [BLOOM]: 5, [BONE]: 3 };
    run.slot = 1;
    run.pressure = 0.55;
    run.pressurePeak = 0.55;
    player.body.x = tower.bx + tower.ux * 4 + 0.5;
    player.body.y = tower.floor + 1.02;
    player.body.z = tower.bz + tower.uz * 4 + 0.5;
    const pose = poseLookingAt(
      { x: tower.bx + 0.5 - tower.ux * 11 + tower.uz * 6, y: tower.floor + 6.5, z: tower.bz + 0.5 - tower.uz * 11 - tower.ux * 6 },
      { x: tower.bx + 0.5 + tower.ux * 3, y: tower.floor + 1.5, z: tower.bz + 0.5 + tower.uz * 3 },
    );
    game.shotPose = pose;
    run.target = player.target();
    game.updateReadings();
    return;
  }

  // The title: the gate seen from the south-east, cropped to the right of the title block.
  game.toTitle();
  const gate = world.gate;
  const pose = poseLookingAt(
    { x: gate.x + 11, y: gate.y + 4.4, z: gate.z + 12.5 },
    { x: gate.x - 9, y: gate.y + 4.2, z: gate.z - 1 },
  );
  game.shotPose = pose;
  run.cores = 0;
  run.score = 0;
}
