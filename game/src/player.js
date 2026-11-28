// The digger: a small box that walks, jumps and falls through the block grid (collision tested a
// little at a time so a fast fall cannot tunnel through a floor), a head that turns with the mouse,
// and the block-grid ray that finds what the crosshair is on.

import { PLAYER } from './config.js';

const MAX_STEP = 0.08;

export function createPlayer(world) {
  const body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false, bob: 0 };
  const look = { yaw: 0, pitch: -0.04 };
  let steppedThisStep = false;

  function spawn() {
    body.x = world.spawn.x;
    body.y = world.spawn.y;
    body.z = world.spawn.z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.onGround = false;
    look.yaw = 0;
    look.pitch = -0.06;
  }

  function boxAt(x = body.x, y = body.y, z = body.z) {
    return {
      minX: x - PLAYER.radius,
      maxX: x + PLAYER.radius,
      minY: y,
      maxY: y + PLAYER.height,
      minZ: z - PLAYER.radius,
      maxZ: z + PLAYER.radius,
    };
  }

  function blockedAt(x, y, z) {
    const r = PLAYER.radius;
    const x0 = Math.floor(x - r + 1e-6);
    const x1 = Math.floor(x + r - 1e-6);
    const y0 = Math.floor(y + 1e-6);
    const y1 = Math.floor(y + PLAYER.height - 1e-6);
    const z0 = Math.floor(z - r + 1e-6);
    const z1 = Math.floor(z + r - 1e-6);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) {
          if (world.isSolid(cx, cy, cz)) return true;
        }
      }
    }
    return false;
  }

  /** Does the body overlap this block cell? (No placing a block inside yourself.) */
  function overlapsCell(cx, cy, cz) {
    const box = boxAt();
    return cx + 1 > box.minX && cx < box.maxX && cy + 1 > box.minY && cy < box.maxY && cz + 1 > box.minZ && cz < box.maxZ;
  }

  function blocked() {
    return blockedAt(body.x, body.y, body.z);
  }

  function moveAxis(axis, amount, canStep) {
    if (amount === 0) return;
    const before = body[axis];
    body[axis] += amount;
    if (!blocked()) return;
    if (axis !== 'y' && canStep && !steppedThisStep) {
      const beforeY = body.y;
      body.y += 0.56;
      if (!blocked()) {
        steppedThisStep = true;
        body.onGround = true;
        return;
      }
      body.y = beforeY;
    }
    body[axis] = before;
    if (axis === 'y') {
      if (amount < 0) {
        body.onGround = true;
        const feet = Math.floor(body.y);
        if (feet < body.y && !blockedAt(body.x, feet, body.z)) body.y = feet;
      }
      body.vy = 0;
    } else if (axis === 'x') body.vx = 0;
    else body.vz = 0;
  }

  /** Advance one fixed step with movement axes (-1..1), jump, sprint and look already applied. */
  function update(dt, controls) {
    const speed = controls.sprint ? PLAYER.sprint : PLAYER.walk;
    const sin = Math.sin(look.yaw);
    const cos = Math.cos(look.yaw);
    let wishX = -sin * controls.forward + cos * controls.strafe;
    let wishZ = -cos * controls.forward - sin * controls.strafe;
    const wishLength = Math.hypot(wishX, wishZ);
    if (wishLength > 1) {
      wishX /= wishLength;
      wishZ /= wishLength;
    }
    const grip = body.onGround ? 16 : 4;
    const blend = 1 - Math.exp(-grip * dt);
    body.vx += (wishX * speed - body.vx) * blend;
    body.vz += (wishZ * speed - body.vz) * blend;

    if (controls.jump && body.onGround) {
      body.vy = PLAYER.jump;
      body.onGround = false;
    }
    body.vy = Math.max(-58, body.vy - PLAYER.gravity * dt);

    const dist = Math.max(Math.abs(body.vx), Math.abs(body.vy), Math.abs(body.vz)) * dt;
    const steps = Math.max(1, Math.ceil(dist / MAX_STEP));
    const sx = (body.vx * dt) / steps;
    const sy = (body.vy * dt) / steps;
    const sz = (body.vz * dt) / steps;
    let grounded = body.onGround;
    body.onGround = false;
    steppedThisStep = false;
    for (let i = 0; i < steps; i += 1) {
      moveAxis('x', sx, grounded);
      moveAxis('z', sz, grounded);
      moveAxis('y', sy, false);
      if (body.onGround) grounded = true;
      if (body.vy > 0) grounded = false;
    }

    const speedNow = Math.hypot(body.vx, body.vz);
    if (body.onGround && speedNow > 0.6) body.bob += dt * speedNow * 1.6;
    else body.bob *= 0.92;

    body.x = Math.max(0.6, Math.min(world.width - 0.6, body.x));
    body.z = Math.max(0.6, Math.min(world.depth - 0.6, body.z));
  }

  function eye() {
    return { x: body.x, y: body.y + PLAYER.eye + Math.sin(body.bob * 2) * 0.035, z: body.z };
  }

  function direction() {
    const cosPitch = Math.cos(look.pitch);
    return {
      x: -Math.sin(look.yaw) * cosPitch,
      y: Math.sin(look.pitch),
      z: -Math.cos(look.yaw) * cosPitch,
    };
  }

  /** The first solid block along the crosshair, with the normal of the face it was hit on. */
  function target(maxDistance = PLAYER.reach) {
    const origin = eye();
    const dir = direction();
    return raycastVoxel(world, origin, dir, maxDistance);
  }

  /** Turn the head by mouse pixels. */
  function turn(dx, dy, sensitivity = 0.0023) {
    look.yaw -= dx * sensitivity;
    look.pitch = Math.max(-1.53, Math.min(1.53, look.pitch - dy * sensitivity));
  }

  return { body, look, spawn, boxAt, blockedAt, overlapsCell, update, eye, direction, target, turn };
}

/**
 * Amanatides & Woo grid traversal: walk cell to cell along the ray and return the first solid one.
 * A ray that starts inside a block returns that block with a zero normal (you are buried in it).
 */
export function raycastVoxel(world, origin, dir, maxDistance) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  if (world.isSolid(x, y, z)) return { x, y, z, nx: 0, ny: 0, nz: 0 };

  const stepX = Math.sign(dir.x);
  const stepY = Math.sign(dir.y);
  const stepZ = Math.sign(dir.z);
  const deltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
  const deltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
  const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);
  let maxX = stepX === 0 ? Infinity : stepX > 0 ? (x + 1 - origin.x) * deltaX : (origin.x - x) * deltaX;
  let maxY = stepY === 0 ? Infinity : stepY > 0 ? (y + 1 - origin.y) * deltaY : (origin.y - y) * deltaY;
  let maxZ = stepZ === 0 ? Infinity : stepZ > 0 ? (z + 1 - origin.z) * deltaZ : (origin.z - z) * deltaZ;

  let travelled = 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let guard = 0; guard < 256; guard += 1) {
    if (maxX < maxY && maxX < maxZ) {
      x += stepX;
      travelled = maxX;
      maxX += deltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (maxY < maxZ) {
      y += stepY;
      travelled = maxY;
      maxY += deltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      travelled = maxZ;
      maxZ += deltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (travelled > maxDistance) return null;
    if (world.isSolid(x, y, z)) return { x, y, z, nx, ny, nz };
  }
  return null;
}
