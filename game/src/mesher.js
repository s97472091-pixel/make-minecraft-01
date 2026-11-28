// Turning the block grid into triangles. One chunk is 16 x 16 columns of the full world height;
// only faces that touch air are emitted, each face is tinted by its direction (a fake sun), and the
// whole thing is packed into a single unindexed geometry with the atlas texture on it. Also builds
// the one-block geometry the held block uses.

import { AIR, BLOCKS, CHUNK, WORLD } from './config.js';
import { hashCell } from './random.js';

const ATLAS_TILES = 4;

/** The six faces: outward direction, four corners in counter-clockwise order seen from outside,
 *  the matching UV corners, the light it catches, and which atlas tile it uses. */
const FACES = [
  { dir: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], uvs: [[0, 0], [0, 1], [1, 1], [1, 0]], shade: 0.83, tile: 'side' },
  { dir: [-1, 0, 0], corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], uvs: [[0, 0], [0, 1], [1, 1], [1, 0]], shade: 0.74, tile: 'side' },
  { dir: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 1.0, tile: 'top' },
  { dir: [0, -1, 0], corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.55, tile: 'bottom' },
  { dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.9, tile: 'side' },
  { dir: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.68, tile: 'side' },
];

const TILE_INDEX = { top: 0, side: 1, bottom: 2 };

function pushFace(out, x, y, z, face, tile, tint) {
  const row = Math.floor(tile / ATLAS_TILES);
  const col = tile % ATLAS_TILES;
  const u0 = col / ATLAS_TILES;
  const v0 = (ATLAS_TILES - 1 - row) / ATLAS_TILES;
  const cornerOrder = [0, 1, 2, 0, 2, 3];
  for (const c of cornerOrder) {
    const corner = face.corners[c];
    const uv = face.uvs[c];
    out.pos.push(x + corner[0], y + corner[1], z + corner[2]);
    out.norm.push(face.dir[0], face.dir[1], face.dir[2]);
    out.uv.push(u0 + uv[0] / ATLAS_TILES, v0 + uv[1] / ATLAS_TILES);
    const light = face.shade * tint;
    out.color.push(light, light, light);
  }
}

function makeGeometry(out) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.pos), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(out.norm), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.uv), 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(out.color), 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Build one chunk's geometry, or null when the chunk is empty air. */
export function buildChunkGeometry(world, originX, originZ) {
  const out = { pos: [], norm: [], uv: [], color: [] };
  const xEnd = Math.min(originX + CHUNK, WORLD.width);
  const zEnd = Math.min(originZ + CHUNK, WORLD.depth);
  const height = WORLD.height;

  for (let y = 0; y < height; y += 1) {
    for (let z = originZ; z < zEnd; z += 1) {
      for (let x = originX; x < xEnd; x += 1) {
        const id = world.cells[(y * WORLD.depth + z) * WORLD.width + x];
        if (id === AIR) continue;
        const block = BLOCKS[id];
        if (!block.solid) continue;
        const tint = 0.93 + hashCell(x, y, z) * 0.14;
        for (const face of FACES) {
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];
          if (world.isSolid(nx, ny, nz)) continue;
          const tile = block.tiles[TILE_INDEX[face.tile]];
          const boost = id === 5 ? 1.32 : id === 6 ? 1.4 : 1;
          pushFace(out, x, y, z, face, tile, tint * boost);
        }
      }
    }
  }

  if (out.pos.length === 0) return null;
  return makeGeometry(out);
}

/** A single block's geometry, with its corner at the origin: the held block and the HUD's target box. */
export function buildBlockGeometry(blockId) {
  const out = { pos: [], norm: [], uv: [], color: [] };
  const block = BLOCKS[blockId];
  for (const face of FACES) {
    pushFace(out, 0, 0, 0, face, block.tiles[TILE_INDEX[face.tile]], 1);
  }
  return makeGeometry(out);
}

/** A wireframe cube for the block the player is aiming at. */
export function createTargetBox() {
  const size = 1.006;
  const box = new THREE.BoxGeometry(size, size, size);
  const edges = new THREE.EdgesGeometry(box);
  const lines = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.85 }),
  );
  box.dispose();
  return lines;
}
