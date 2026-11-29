// The world: 96 x 48 x 96 blocks generated from a seed (rolling moss hills, a canyon, caves, ember
// veins, bramble trees, bone ruins and the Hollow Gate), the reading and writing of cells, and the
// twist itself. Every natural block the player mines becomes a wound with a timer; when the timer
// runs out the stone heals, unless a block the player placed is near enough to pin it shut. The
// world keeps its freshly generated cells as a snapshot so a restart is instant.

import {
  AIR,
  BARK,
  BLOCKS,
  BLOOM,
  BONE,
  CHUNK,
  CORE_GOAL,
  EMBER,
  HEAL,
  LICHEN,
  MOSS,
  PIN_RADIUS,
  SLATE,
  SOIL,
  STONE,
  WORLD,
} from './config.js';
import { createRandom, fbm2, fbm3 } from './random.js';

const { width: W, height: H, depth: D } = WORLD;

export function createWorld(seed) {
  const cells = new Uint8Array(W * H * D);
  const snapshot = new Uint8Array(W * H * D);
  const ground = new Int16Array(W * D);
  /** Wounds the stone is healing: cell index -> { block, t, total }. */
  const healing = new Map();
  /** Cells the player built in: these never heal, and they pin their neighbours shut. */
  const placed = new Set();
  const cores = [];
  const dirty = new Set();
  const gate = { x: W / 2, y: 32, z: D / 2 };
  const spawn = { x: W / 2, y: 33, z: D / 2 + 3 };
  const random = createRandom(seed);

  const index = (x, y, z) => (y * D + z) * W + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D;

  function get(x, y, z) {
    if (y < 0) return SLATE;
    if (!inside(x, y, z)) return AIR;
    return cells[index(x, y, z)];
  }

  function isSolid(x, y, z) {
    return BLOCKS[get(x, y, z)].solid;
  }

  function markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    dirty.add(`${cx},${cz}`);
    if (x % CHUNK === 0 && cx > 0) dirty.add(`${cx - 1},${cz}`);
    if (x % CHUNK === CHUNK - 1) dirty.add(`${cx + 1},${cz}`);
    if (z % CHUNK === 0 && cz > 0) dirty.add(`${cx},${cz - 1}`);
    if (z % CHUNK === CHUNK - 1) dirty.add(`${cx},${cz + 1}`);
  }

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    cells[index(x, y, z)] = id;
    markDirty(x, z);
  }

  /** The highest solid block in a column, or 0 for a hole. */
  function topY(x, z) {
    for (let y = H - 1; y >= 0; y -= 1) if (isSolid(x, y, z)) return y;
    return 0;
  }

  /** The freshly generated height of a column, used for how deep a wound is. */
  function groundAt(x, z) {
    if (x < 0 || z < 0 || x >= W || z >= D) return 28;
    return ground[x + z * W];
  }

  function isPinned(x, y, z) {
    for (let dy = -PIN_RADIUS; dy <= PIN_RADIUS; dy += 1) {
      const py = y + dy;
      if (py < 0 || py >= H) continue;
      for (let dz = -PIN_RADIUS; dz <= PIN_RADIUS; dz += 1) {
        const pz = z + dz;
        if (pz < 0 || pz >= D) continue;
        for (let dx = -PIN_RADIUS; dx <= PIN_RADIUS; dx += 1) {
          const px = x + dx;
          if (px < 0 || px >= W) continue;
          if (placed.has(index(px, py, pz))) return true;
        }
      }
    }
    return false;
  }

  function healDelay(x, y, z) {
    const depth = Math.max(0, groundAt(x, z) - y);
    const base = Math.max(HEAL.min, HEAL.base - depth * HEAL.perDepth);
    return base + random() * HEAL.jitter;
  }

  function generate() {
    cells.fill(AIR);
    healing.clear();
    placed.clear();
    cores.length = 0;
    dirty.clear();

    const cx = Math.floor(W / 2);
    const cz = Math.floor(D / 2);

    // 1. Rolling ground: moss over soil over stone, slate in the deep.
    for (let z = 0; z < D; z += 1) {
      for (let x = 0; x < W; x += 1) {
        let height = 27 + fbm2(x * 0.031, z * 0.031, 4, seed) * 6.2 + fbm2(x * 0.096 + 9, z * 0.096 + 4, 2, seed) * 1.7;
        const toGate = Math.hypot(x - cx, z - cz);
        if (toGate < 12) height = Math.max(height, 32.5 - toGate * 0.22);
        height = Math.max(19, Math.min(38, Math.round(height)));
        ground[x + z * W] = height;
        for (let y = 0; y <= height; y += 1) {
          let id = STONE;
          if (y < 12) id = SLATE;
          if (y <= height - 5) id = y < 12 ? SLATE : STONE;
          else if (y < height) id = SOIL;
          else id = MOSS;
          cells[index(x, y, z)] = id;
        }
        cells[index(x, 0, z)] = SLATE;
      }
    }

    // 2. Caves and caverns, hollowed out of the stone but kept below the crust.
    for (let z = 1; z < D - 1; z += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        const height = ground[x + z * W];
        for (let y = 3; y < height - 2; y += 1) {
          const worm = fbm3(x * 0.058, y * 0.085, z * 0.058, 3, seed + 11);
          const hall = fbm3(x * 0.026 + 7, y * 0.041 + 3, z * 0.026 + 5, 2, seed + 41);
          if (worm > 0.34 || hall > 0.47) cells[index(x, y, z)] = AIR;
        }
      }
    }

    // 3. The Scar: a canyon the player has to bridge, if they want the far side.
    for (let z = 5; z < D - 5; z += 1) {
      const path = cx + Math.sin(z * 0.082) * 15 + Math.sin(z * 0.029 + 1.7) * 4;
      const half = 3.4 + Math.sin(z * 0.17) * 1.2;
      for (let x = Math.floor(path - half); x <= Math.ceil(path + half); x += 1) {
        if (x < 3 || x > W - 4) continue;
        const height = ground[x + z * W];
        const floor = Math.max(7, height - 12);
        for (let y = floor; y <= height + 1; y += 1) cells[index(x, y, z)] = AIR;
        for (let y = floor - 1; y > 2; y -= 1) {
          if (cells[index(x, y, z)] === AIR) continue;
          cells[index(x, y, z)] = y < 14 ? SLATE : STONE;
        }
      }
    }

    // 4. Ember veins: seven cores, buried deep and spread around the world.
    for (let i = 0; i < CORE_GOAL; i += 1) {
      let cell = null;
      for (let attempt = 0; attempt < 90 && !cell; attempt += 1) {
        const angle = (i / CORE_GOAL) * Math.PI * 2 + random() * 0.9;
        const radius = 15 + random() * 27;
        const x = Math.max(4, Math.min(W - 5, Math.round(cx + Math.cos(angle) * radius)));
        const z = Math.max(4, Math.min(D - 5, Math.round(cz + Math.sin(angle) * radius)));
        const y = 6 + Math.floor(random() * 12);
        if (get(x, y, z) !== STONE && get(x, y, z) !== SLATE) continue;
        cell = { x, y, z };
      }
      if (!cell) cell = { x: cx + 6 + i, y: 8, z: cz - 9 };
      set(cell.x, cell.y, cell.z, EMBER);
      // A small hollow so the core's glow has somewhere to spill.
      set(cell.x + 1, cell.y, cell.z, AIR);
      set(cell.x + 1, cell.y + 1, cell.z, AIR);
      cores.push({ x: cell.x, y: cell.y, z: cell.z, taken: false });
    }

    // 5. Bramble trees: bark and pale bloom, landmarks on the surface.
    let trees = 0;
    for (let attempt = 0; attempt < 220 && trees < 20; attempt += 1) {
      const x = 4 + Math.floor(random() * (W - 8));
      const z = 4 + Math.floor(random() * (D - 8));
      if (Math.hypot(x - cx, z - cz) < 10) continue;
      const top = topY(x, z);
      if (get(x, top, z) !== MOSS) continue;
      if (Math.abs(topY(x + 1, z) - top) > 1 || Math.abs(topY(x, z + 1) - top) > 1) continue;
      const trunk = 3 + Math.floor(random() * 3);
      for (let h = 1; h <= trunk; h += 1) set(x, top + h, z, BARK);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          set(x + dx, top + trunk, z + dz, BLOOM);
          if (dx === 0 && dz === 0) set(x, top + trunk + 1, z, BLOOM);
        }
      }
      trees += 1;
    }

    // 6. Bone ruins: broken pillars and one leaning arch, older than the moss.
    for (let ruin = 0; ruin < 5; ruin += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 16 + random() * 20;
      const x = Math.max(5, Math.min(W - 6, Math.round(cx + Math.cos(angle) * radius)));
      const z = Math.max(5, Math.min(D - 6, Math.round(cz + Math.sin(angle) * radius)));
      const base = topY(x, z);
      const tall = 2 + Math.floor(random() * 4);
      for (let h = 1; h <= tall; h += 1) {
        if (h === tall && random() < 0.4) break;
        set(x, base + h, z, BONE);
      }
      if (random() < 0.5) set(x, base, z, LICHEN);
    }

    // 7. The Hollow Gate: a small plateau, a bone arch and a bloom lantern on each post.
    const plateau = topY(cx, cz);
    gate.y = plateau;
    for (let dx = -4; dx <= 4; dx += 1) {
      for (let dz = -4; dz <= 4; dz += 1) {
        if (Math.hypot(dx, dz) > 4.4) continue;
        set(cx + dx, plateau, cz + dz, STONE);
        for (let dy = 1; dy <= 6; dy += 1) set(cx + dx, plateau + dy, cz + dz, AIR);
      }
    }
    for (const side of [-2, 2]) {
      for (let h = 1; h <= 4; h += 1) set(cx + side, plateau + h, cz, BONE);
      set(cx + side, plateau + 6, cz, BLOOM);
    }
    for (let dx = -2; dx <= 2; dx += 1) set(cx + dx, plateau + 5, cz, BONE);
    set(cx, plateau + 5, cz, BLOOM);
    // A short stair up the south face, so the gate reads as a place from the ground.
    for (let dz = 3; dz <= 5; dz += 1) {
      for (let h = 1; h <= Math.max(1, 5 - dz); h += 1) set(cx, plateau - h + 1, cz + dz, BONE);
    }

    gate.x = cx + 0.5;
    gate.z = cz + 0.5;
    gate.y = plateau + 1;
    spawn.x = cx + 0.5;
    spawn.z = cz + 3.2;
    spawn.y = topY(cx, cz + 3) + 1.02;

    snapshot.set(cells);
  }

  /** A fresh run: the same world, every wound healed, every build gone. */
  function reset() {
    cells.set(snapshot);
    healing.clear();
    placed.clear();
    dirty.clear();
    for (const core of cores) core.taken = false;
    const chunks = Math.ceil(W / CHUNK) * Math.ceil(D / CHUNK);
    for (let c = 0; c < chunks; c += 1) {
      dirty.add(`${c % Math.ceil(W / CHUNK)},${Math.floor(c / Math.ceil(W / CHUNK))}`);
    }
  }

  /** Break a block; returns the id that was there, or AIR when there was nothing to break. */
  function mine(x, y, z) {
    if (!inside(x, y, z) || y <= 0) return AIR;
    const id = cells[index(x, y, z)];
    if (id === AIR) return AIR;
    cells[index(x, y, z)] = AIR;
    markDirty(x, z);
    const at = index(x, y, z);
    const wasBuilt = placed.delete(at);
    if (!wasBuilt && id !== EMBER && !isPinned(x, y, z)) {
      const t = healDelay(x, y, z);
      healing.set(at, { block: id, t, total: t });
    }
    return id;
  }

  /** Place a block; returns false when the cell is taken or out of the world. */
  function place(x, y, z, id) {
    if (!inside(x, y, z) || id === AIR || cells[index(x, y, z)] !== AIR) return false;
    cells[index(x, y, z)] = id;
    placed.add(index(x, y, z));
    healing.delete(index(x, y, z));
    markDirty(x, z);
    return true;
  }

  /**
   * Advance the stone's healing by dt. `box` is the player's body, so a block healing into it can
   * be reported, and `speed` scales every wound's timer (stone pressure rushes the healing).
   * Returns how many blocks healed and whether one closed over the player.
   */
  function update(dt, box, speed = 1) {
    if (healing.size === 0) return { regrown: 0, sealed: false };
    let regrown = 0;
    let sealed = false;
    for (const [at, wound] of healing) {
      wound.t -= dt * speed;
      if (wound.t > 0) continue;
      healing.delete(at);
      if (cells[at] !== AIR) continue;
      const x = at % W;
      const z = Math.floor(at / W) % D;
      const y = Math.floor(at / (W * D));
      if (isPinned(x, y, z)) continue;
      cells[at] = wound.block;
      markDirty(x, z);
      regrown += 1;
      if (
        box &&
        x + 1 > box.minX && x < box.maxX &&
        y + 1 > box.minY && y < box.maxY &&
        z + 1 > box.minZ && z < box.maxZ
      ) sealed = true;
    }
    return { regrown, sealed };
  }

  /**
   * Wounds close enough to healing that a bud should show, and only those on the surface of a hole
   * (a bud deep inside solid rock would never be seen, and a pit full of floating buds reads as
   * noise): the twist's warning light, where the player can actually see it.
   */
  function buds(limit) {
    const out = [];
    for (const [at, wound] of healing) {
      if (wound.t > 2.8) continue;
      const x = at % W;
      const z = Math.floor(at / W) % D;
      const y = Math.floor(at / (W * D));
      if (cells[at] !== AIR) continue;
      const exposed =
        isSolid(x + 1, y, z) || isSolid(x - 1, y, z) ||
        isSolid(x, y + 1, z) || isSolid(x, y - 1, z) ||
        isSolid(x, y, z + 1) || isSolid(x, y, z - 1);
      if (!exposed) continue;
      out.push({ x, y, z, progress: 1 - wound.t / 2.8 });
      if (out.length >= limit) break;
    }
    return out;
  }

  function takeDirty(limit) {
    const out = [];
    for (const key of dirty) {
      out.push(key);
      dirty.delete(key);
      if (out.length >= limit) break;
    }
    return out;
  }

  generate();

  return {
    seed,
    width: W,
    height: H,
    depth: D,
    cells,
    cores,
    gate,
    spawn,
    healing,
    placed,
    get,
    set,
    isSolid,
    topY,
    groundAt,
    mine,
    place,
    update,
    buds,
    takeDirty,
    reset,
    healingCount: () => healing.size,
  };
}

/** Break the chunk key the renderer uses back into its column origin. */
export function chunkOrigin(key) {
  const [cx, cz] = key.split(',').map(Number);
  return { x: cx * CHUNK, z: cz * CHUNK };
}
