// UNDERGROW, tuning in one place. The game is a first-person voxel sandbox in a world of
// hand-cut blocks: y is up, one unit is one block, seconds are seconds. Everything the game
// balances on lives here: the world's size, the block table, the player's body and the two
// numbers of the twist (how long a wound takes to heal, and how long you have once it heals
// around you).

/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The world's size in blocks: x wide, y tall, z deep. */
export const WORLD = { width: 96, height: 48, depth: 96 };
/** A chunk is this many columns square, full height: the unit the renderer rebuilds. */
export const CHUNK = 16;

/** Ember cores needed to open the Hollow Gate and the run's goal. */
export const CORE_GOAL = 7;
/** Points: one per block mined, this many per core, a purse for getting out alive. */
export const SCORE = { perBlock: 1, perCore: 250, escape: 750 };

/** The player's body and reach. */
export const PLAYER = {
  radius: 0.32,
  height: 1.8,
  eye: 1.62,
  walk: 4.9,
  sprint: 7.6,
  jump: 9.4,
  gravity: 28,
  reach: 5.4,
};

/** The twist: a wound in the stone heals after this many seconds, less the deeper it is. */
export const HEAL = { base: 13, perDepth: 0.26, min: 4.5, jitter: 1.6 };
/** How long you have to dig free once a healed block closes over you. */
export const BURIAL_SECONDS = 5.5;
/** Placed blocks pin the stone this many blocks around them (a 5x5x5 cube) shut. */
export const PIN_RADIUS = 2;
/** How many seconds before healing a green bud starts to show in the wound. */
export const BUD_SECONDS = 3.4;

/** Blocks. Each has a name, an atlas tile for its top, side and bottom faces, and a hardness
 *  (the seconds before the next block can be mined). */
export const AIR = 0;
export const MOSS = 1;
export const SOIL = 2;
export const STONE = 3;
export const SLATE = 4;
export const EMBER = 5;
export const BLOOM = 6;
export const BARK = 7;
export const BONE = 8;
export const LICHEN = 9;

export const BLOCKS = [
  { id: AIR, name: 'air', solid: false, tiles: null, hardness: 0, drop: AIR },
  { id: MOSS, name: 'moss', solid: true, tiles: [0, 1, 2], hardness: 0.2, drop: SOIL, swatch: '#5c9b52' },
  { id: SOIL, name: 'soil', solid: true, tiles: [2, 2, 2], hardness: 0.2, drop: SOIL, swatch: '#7a5236' },
  { id: STONE, name: 'stone', solid: true, tiles: [4, 4, 4], hardness: 0.32, drop: STONE, swatch: '#7c7f88' },
  { id: SLATE, name: 'slate', solid: true, tiles: [5, 5, 5], hardness: 0.5, drop: STONE, swatch: '#454d5c' },
  { id: EMBER, name: 'ember core', solid: true, tiles: [6, 6, 6], hardness: 0.6, drop: AIR, swatch: '#ffb655' },
  { id: BLOOM, name: 'bloom', solid: true, tiles: [7, 7, 7], hardness: 0.16, drop: BLOOM, swatch: '#7fe0bb' },
  { id: BARK, name: 'bark', solid: true, tiles: [8, 9, 8], hardness: 0.3, drop: BARK, swatch: '#5a4331' },
  { id: BONE, name: 'bone stone', solid: true, tiles: [10, 10, 10], hardness: 0.55, drop: BONE, swatch: '#d9d2bd' },
  { id: LICHEN, name: 'lichen', solid: true, tiles: [3, 3, 3], hardness: 0.24, drop: SOIL, swatch: '#7d9a8b' },
];

/** Hotbar: the blocks you can place, in order (keys 1 to 5). */
export const HOTBAR = [SOIL, STONE, BARK, BLOOM, BONE];
/** What the satchel starts with: enough to shore the first tunnel. */
export const START_KIT = { [SOIL]: 16, [STONE]: 10, [BARK]: 6, [BLOOM]: 0, [BONE]: 0 };

export const BEST_KEY = 'undergrow-best';

/** The palette the renderer, HUD and sky share. */
export const PALETTE = {
  skyTop: '#16324f',
  skyMid: '#8d7f93',
  skyLow: '#e8a06a',
  fog: '#c99a7a',
  ember: '#ffb655',
  bloom: '#8fe8c2',
  danger: '#ff6a5c',
  ink: '#0c1411',
};
