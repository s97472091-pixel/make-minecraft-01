// The game's own art, painted in code: a 64x64 pixel-art atlas of 16x16 block faces (no image
// files, so nothing is borrowed and nothing loads), a soft glow sprite for ember cores, and the
// sky dome's gradient. Every tile is drawn from a fixed seed, so the art is the same every run.

import { createRandom } from './random.js';

export const ATLAS_TILES = 4;
export const TILE_PIXELS = 16;

const TILE_COLORS = {
  0: ['#4f8f47', '#3d7539', '#6cab5b'], // moss top
  1: ['#6d4a33', '#4f8f47', '#8a6347'], // moss side
  2: ['#7a5236', '#654228', '#8f6746'], // soil
  3: ['#6f8a79', '#5a7466', '#a8c2ae'], // lichen
  4: ['#7c7f88', '#686b74', '#93969f'], // stone
  5: ['#454d5c', '#363d4b', '#596377'], // slate
  6: ['#2a1a12', '#ffb347', '#ffe0a3'], // ember core
  7: ['#2f6b5e', '#8fe8c2', '#d8fff0'], // bloom
  8: ['#4a382a', '#6a5240', '#3a2b20'], // bark top
  9: ['#5a4331', '#3d2c1f', '#7b604a'], // bark side
  10: ['#d9d2bd', '#b7ae95', '#efead8'], // bone stone
  11: ['#8a7a62', '#6d604c', '#a3947a'], // spare: packed clay
};

function paintTile(ctx, index, random) {
  const [base, dark, light] = TILE_COLORS[index] ?? TILE_COLORS[4];
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 16, 16);

  if (index === 1) {
    // Moss side: a green cap over brown soil.
    ctx.fillStyle = '#7a5236';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#4f8f47';
    for (let x = 0; x < 16; x += 1) ctx.fillRect(x, 0, 1, 3 + Math.floor(random() * 3));
  }

  if (index === 6) {
    // Ember core: dark rock shot through with amber crystal.
    ctx.fillStyle = '#241a16';
    ctx.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 5; i += 1) {
      const x = 2 + Math.floor(random() * 10);
      const y = 2 + Math.floor(random() * 10);
      ctx.fillStyle = dark;
      ctx.fillRect(x, y, 3 + Math.floor(random() * 3), 3);
      ctx.fillStyle = light;
      ctx.fillRect(x + 1, y + 1, 2, 1);
      ctx.fillRect(x + 1, y, 1, 2);
    }
    ctx.fillStyle = '#ffcf7a';
    ctx.fillRect(7, 1, 1, 2);
    ctx.fillRect(2, 12, 2, 1);
    return;
  }

  if (index === 7) {
    // Bloom: mint coral with bright freckles.
    for (let i = 0; i < 26; i += 1) {
      const x = Math.floor(random() * 16);
      const y = Math.floor(random() * 16);
      ctx.fillStyle = random() < 0.4 ? light : dark;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = light;
    ctx.fillRect(4, 4, 2, 2);
    ctx.fillRect(11, 9, 2, 2);
    return;
  }

  if (index === 8 || index === 9) {
    // Bark: vertical grain, rings on the cut end.
    for (let x = 0; x < 16; x += 2) {
      ctx.fillStyle = random() < 0.5 ? dark : light;
      ctx.fillRect(x, 0, 1, 16);
    }
    if (index === 8) {
      ctx.strokeStyle = '#3a2b20';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(8, 8, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, 8, 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  if (index === 10) {
    // Bone stone: pale, with long sedimentary lines.
    for (let i = 0; i < 4; i += 1) {
      const y = 2 + i * 4;
      ctx.fillStyle = dark;
      ctx.fillRect(0, y, 16, 1);
    }
    ctx.fillStyle = light;
    ctx.fillRect(3, 5, 4, 2);
    ctx.fillRect(9, 12, 5, 2);
    return;
  }

  // Generic speckle pass for moss, soil, lichen, stone and slate.
  const specks = index === 4 ? 22 : index === 5 ? 18 : 26;
  for (let i = 0; i < specks; i += 1) {
    const x = Math.floor(random() * 16);
    const y = Math.floor(random() * 16);
    const w = random() < 0.25 ? 2 : 1;
    ctx.fillStyle = random() < 0.5 ? dark : light;
    ctx.fillRect(x, y, w, 1);
  }
  // A darker rim sells the block edge without a border pass in the shader.
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 15, 16, 1);
  ctx.fillRect(15, 0, 1, 16);
}

/** Paint the shared atlas and return its canvas. */
export function createAtlasCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_TILES * TILE_PIXELS;
  canvas.height = ATLAS_TILES * TILE_PIXELS;
  const ctx = canvas.getContext('2d');
  for (let index = 0; index < 16; index += 1) {
    ctx.save();
    ctx.translate((index % ATLAS_TILES) * TILE_PIXELS, Math.floor(index / ATLAS_TILES) * TILE_PIXELS);
    ctx.beginPath();
    ctx.rect(0, 0, TILE_PIXELS, TILE_PIXELS);
    ctx.clip();
    paintTile(ctx, index, createRandom(1009 + index * 7919));
    ctx.restore();
  }
  return canvas;
}

/** The three.js texture the block meshes and the held block share. */
export function createBlockTexture(atlasCanvas) {
  const texture = new THREE.CanvasTexture(atlasCanvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.encoding = THREE.sRGBEncoding;
  return texture;
}

/** One hotbar icon: a block's side face, drawn at 48x48 from the atlas. */
export function createBlockIcon(atlasCanvas, block) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  const tile = block.tiles[1];
  const sx = (tile % ATLAS_TILES) * TILE_PIXELS;
  const sy = Math.floor(tile / ATLAS_TILES) * TILE_PIXELS;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlasCanvas, sx, sy, TILE_PIXELS, TILE_PIXELS, 0, 0, 48, 48);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 40, 48, 8);
  return canvas.toDataURL('image/png');
}

/** A soft round glow, used for ember cores seen through rock and for the gate. */
export function createGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 232, 178, 1)');
  gradient.addColorStop(0.3, 'rgba(255, 178, 84, 0.72)');
  gradient.addColorStop(0.65, 'rgba(255, 140, 60, 0.22)');
  gradient.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * The sky dome geometry's vertex colours: a dusk that runs from deep teal at the zenith through
 * a lilac band to a warm ember horizon, darker below the horizon so the block world sits in it.
 */
export function paintSkyDome(geometry) {
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const stops = [
    { h: -0.35, color: new THREE.Color('#2b2320') },
    { h: 0.0, color: new THREE.Color('#e8a06a') },
    { h: 0.16, color: new THREE.Color('#b48a8f') },
    { h: 0.45, color: new THREE.Color('#4a5a7d') },
    { h: 1.0, color: new THREE.Color('#16324f') },
  ];
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const h = position.getY(i) / 300;
    let lower = stops[0];
    let upper = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s += 1) {
      if (h >= stops[s].h && h <= stops[s + 1].h) {
        lower = stops[s];
        upper = stops[s + 1];
        break;
      }
    }
    const span = upper.h - lower.h || 1;
    const t = Math.min(1, Math.max(0, (h - lower.h) / span));
    color.copy(lower.color).lerp(upper.color, t);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
