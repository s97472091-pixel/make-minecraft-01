// Looking at the world: three.js scene, sky dome, sun, fog, one mesh per 16x16 chunk (rebuilt when
// the stone changes), the ember cores' glow through rock, the green buds where a wound is closing,
// break particles, the Hollow Gate's beam, and the block held in the player's hand.

import { BLOCKS, CHUNK, HOTBAR, PALETTE, WORLD } from './config.js';
import { buildChunkGeometry, buildBlockGeometry, createTargetBox } from './mesher.js';
import { createAtlasCanvas, createBlockTexture, createGlowTexture, paintSkyDome } from './textures.js';

const CHUNK_BUDGET = 4;

export function createRenderer(canvas, game) {
  // Treat the game's hex colours as sRGB and light them in linear space, so the sky, the blocks and
  // the fog keep the palette they were picked in instead of washing out.
  if (THREE.ColorManagement) {
    if ('legacyMode' in THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
    if ('enabled' in THREE.ColorManagement) THREE.ColorManagement.enabled = true;
  }
  const atlasCanvas = createAtlasCanvas();
  const blockTexture = createBlockTexture(atlasCanvas);
  const glowTexture = createGlowTexture();

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(PALETTE.fog), 58, 155);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 520);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // Sky: a painted dome and a low sun.
  const skyGeometry = new THREE.SphereGeometry(430, 32, 20);
  paintSkyDome(skyGeometry);
  const sky = new THREE.Mesh(skyGeometry, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false,
  }));
  scene.add(sky);

  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture, color: 0xffe2b0, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sun.scale.set(90, 90, 1);
  sun.position.set(-150, 105, -210);
  scene.add(sun);

  scene.add(new THREE.HemisphereLight(0xbcd6ff, 0x5a4a38, 0.9));
  scene.add(new THREE.AmbientLight(0xffe6c8, 0.22));
  const sunLight = new THREE.DirectionalLight(0xffd3a2, 0.85);
  sunLight.position.set(-60, 90, -50);
  scene.add(sunLight);
  const lamp = new THREE.PointLight(0xffd6a2, 1.5, 24, 2);
  lamp.position.set(0, 0.2, 0);
  camera.add(lamp);

  // Chunks.
  const chunkMaterial = new THREE.MeshLambertMaterial({ map: blockTexture, vertexColors: true });
  const chunks = new Map();
  const columnsX = Math.ceil(WORLD.width / CHUNK);
  const columnsZ = Math.ceil(WORLD.depth / CHUNK);

  function chunkKey(cx, cz) {
    return `${cx},${cz}`;
  }

  function rebuildChunk(cx, cz) {
    const key = chunkKey(cx, cz);
    const geometry = buildChunkGeometry(game.world, cx * CHUNK, cz * CHUNK);
    const existing = chunks.get(key);
    if (existing) {
      scene.remove(existing);
      existing.geometry.dispose();
      chunks.delete(key);
    }
    if (!geometry) return;
    const mesh = new THREE.Mesh(geometry, chunkMaterial);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    chunks.set(key, mesh);
  }

  function rebuildAll() {
    for (const mesh of chunks.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    chunks.clear();
    for (let cz = 0; cz < columnsZ; cz += 1) {
      for (let cx = 0; cx < columnsX; cx += 1) rebuildChunk(cx, cz);
    }
  }

  // Ember cores: a glow that shows through the rock, so exploration has a direction.
  const coreSprites = game.world.cores.map((core) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture, color: 0xffbe72, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false,
    }));
    sprite.scale.set(2.6, 2.6, 1);
    sprite.position.set(core.x + 0.5, core.y + 0.5, core.z + 0.5);
    scene.add(sprite);
    return sprite;
  });

  // The Hollow Gate's beam.
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.85, 26, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffc478, transparent: true, opacity: 0.12, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }),
  );
  beam.position.set(game.world.gate.x, game.world.gate.y + 12, game.world.gate.z);
  scene.add(beam);

  // Buds: little green cubes that appear in a wound just before it heals.
  const budCount = 320;
  const budGeometry = new THREE.BoxGeometry(0.42, 0.42, 0.42);
  const budMaterial = new THREE.MeshBasicMaterial({
    color: 0x9bf6cf, transparent: true, opacity: 0.72, fog: true,
  });
  const buds = new THREE.InstancedMesh(budGeometry, budMaterial, budCount);
  buds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  buds.frustumCulled = false;
  scene.add(buds);
  const budMatrix = new THREE.Matrix4();
  const budQuat = new THREE.Quaternion();
  const budPos = new THREE.Vector3();
  const budScale = new THREE.Vector3();

  // The block the crosshair is on.
  const targetBox = createTargetBox();
  targetBox.visible = false;
  scene.add(targetBox);

  // Particles.
  const MAX_PARTICLES = 260;
  const particlePositions = new Float32Array(MAX_PARTICLES * 3);
  const particleColors = new Float32Array(MAX_PARTICLES * 3);
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  particleGeometry.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));
  const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({
    size: 0.16, vertexColors: true, transparent: true, opacity: 0.95, sizeAttenuation: true,
  }));
  particles.frustumCulled = false;
  scene.add(particles);
  const particlesAlive = [];

  // The held block.
  const handMaterial = new THREE.MeshLambertMaterial({ map: blockTexture, vertexColors: true, emissive: 0x1a1a18 });
  let handMesh = null;
  let handBlock = -1;
  const handPivot = new THREE.Group();
  handPivot.position.set(0.36, -0.26, -0.55);
  handPivot.rotation.set(0.18, 0.62, 0.08);
  camera.add(handPivot);

  function setHandBlock(id) {
    if (id === handBlock) return;
    handBlock = id;
    if (handMesh) {
      handPivot.remove(handMesh);
      handMesh.geometry.dispose();
    }
    const geometry = buildBlockGeometry(id);
    geometry.translate(-0.5, -0.5, -0.5);
    handMesh = new THREE.Mesh(geometry, handMaterial);
    handMesh.scale.setScalar(0.155);
    handPivot.add(handMesh);
  }

  function spawnParticles(x, y, z, color, count, power) {
    const base = new THREE.Color(color);
    for (let i = 0; i < count; i += 1) {
      if (particlesAlive.length >= MAX_PARTICLES) particlesAlive.shift();
      particlesAlive.push({
        x: x + 0.15 + Math.random() * 0.7,
        y: y + 0.15 + Math.random() * 0.7,
        z: z + 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * power,
        vy: Math.random() * power * 0.9 + 0.6,
        vz: (Math.random() - 0.5) * power,
        life: 0.55 + Math.random() * 0.55,
        max: 1.1,
        r: base.r, g: base.g, b: base.b,
      });
    }
  }

  function readFx(dt) {
    for (const event of game.fx) {
      const color = event.id ? BLOCKS[event.id].swatch : PALETTE.ember;
      if (event.type === 'break') spawnParticles(event.x, event.y, event.z, color, 9, 3.2);
      else if (event.type === 'place') spawnParticles(event.x, event.y, event.z, color, 3, 1.4);
      else if (event.type === 'core') spawnParticles(event.x, event.y, event.z, PALETTE.ember, 26, 4.6);
    }
    game.fx.length = 0;

    let write = 0;
    for (let i = particlesAlive.length - 1; i >= 0; i -= 1) {
      const p = particlesAlive[i];
      p.life -= dt;
      if (p.life <= 0) {
        particlesAlive.splice(i, 1);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (const p of particlesAlive) {
      particlePositions[write * 3] = p.x;
      particlePositions[write * 3 + 1] = p.y;
      particlePositions[write * 3 + 2] = p.z;
      particleColors[write * 3] = p.r;
      particleColors[write * 3 + 1] = p.g;
      particleColors[write * 3 + 2] = p.b;
      write += 1;
    }
    particleGeometry.setDrawRange(0, write);
    particleGeometry.attributes.position.needsUpdate = true;
    particleGeometry.attributes.color.needsUpdate = true;
  }

  function updateBuds(time) {
    const list = game.world.buds(budCount);
    if (list.length === 0) {
      buds.visible = false;
      return;
    }
    buds.visible = true;
    for (let i = 0; i < list.length; i += 1) {
      const bud = list[i];
      const pulse = 0.48 + Math.sin(time * 6 + i) * 0.08 + bud.progress * 0.75;
      budPos.set(bud.x + 0.5, bud.y + 0.5, bud.z + 0.5);
      budScale.setScalar(pulse);
      budMatrix.compose(budPos, budQuat, budScale);
      buds.setMatrixAt(i, budMatrix);
    }
    buds.count = list.length;
    buds.instanceMatrix.needsUpdate = true;
  }

  let elapsed = 0;

  function poseCamera(game) {
    if (game.shotPose) {
      camera.position.set(game.shotPose.x, game.shotPose.y, game.shotPose.z);
      camera.rotation.set(game.shotPose.pitch ?? 0, game.shotPose.yaw ?? 0, 0);
      return;
    }
    if (game.run.mode === 'title') {
      const t = elapsed * 0.5;
      const angle = -0.9 + Math.sin(t * 0.14) * 0.35;
      const radius = 24;
      const gate = game.world.gate;
      camera.position.set(gate.x + Math.cos(angle) * radius, gate.y + 9.5 + Math.sin(t * 0.2) * 1.4, gate.z + Math.sin(angle) * radius);
      camera.lookAt(gate.x, gate.y + 4.5, gate.z);
      return;
    }
    const eye = game.player.eye();
    camera.position.set(eye.x, eye.y, eye.z);
    const roll = Math.sin(game.player.body.bob) * 0.008;
    camera.rotation.set(game.player.look.pitch, game.player.look.yaw, roll);
  }

  function updateHand(game) {
    handPivot.visible = game.run.mode === 'play' && !game.shotPose;
    if (!handPivot.visible) return;
    setHandBlock(HOTBAR[game.run.slot]);
    const swing = game.run.swing;
    const bob = game.player.body.bob;
    handPivot.position.set(
      0.36 + Math.sin(bob) * 0.012,
      -0.26 + Math.abs(Math.cos(bob)) * 0.01 - swing * 0.06,
      -0.55 + swing * 0.08,
    );
    handPivot.rotation.set(0.18 - swing * 0.5, 0.62 + swing * 0.2, 0.08);
  }

  function render(game, dt) {
    elapsed += dt;
    readFx(dt);

    for (const key of game.world.takeDirty(CHUNK_BUDGET)) {
      const [cx, cz] = key.split(',').map(Number);
      if (cx >= 0 && cz >= 0 && cx < columnsX && cz < columnsZ) rebuildChunk(cx, cz);
    }

    const time = elapsed;
    game.world.cores.forEach((core, i) => {
      const sprite = coreSprites[i];
      if (!sprite) return;
      sprite.visible = !core.taken;
      if (core.taken) return;
      const pulse = 2.4 + Math.sin(time * 2 + i) * 0.25;
      sprite.scale.set(pulse, pulse, 1);
      sprite.material.opacity = game.run.gateOpen ? 0.6 : 0.42 + Math.sin(time * 2 + i) * 0.08;
    });

    beam.visible = game.run.mode !== 'title';
    beam.material.opacity = game.run.gateOpen ? 0.24 + Math.sin(time * 3) * 0.06 : 0.045;
    beam.rotation.y = time * 0.2;

    updateBuds(time);

    const target = game.run.target;
    if (target && game.run.mode === 'play') {
      targetBox.visible = true;
      targetBox.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    } else {
      targetBox.visible = false;
    }

    poseCamera(game);
    updateHand(game);
    renderer.render(scene, camera);
    window.__dbg = {
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
      programs: renderer.info.programs.length,
      chunks: chunks.size,
      cam: [camera.position.x, camera.position.y, camera.position.z],
      rot: [camera.rotation.x, camera.rotation.y],
      ctx: renderer.getContext ? !!renderer.getContext() : false,
      mode: game.run.mode,
    };
    try {
      const gl = renderer.getContext();
      const px = new Uint8Array(4);
      gl.readPixels(Math.floor(gl.drawingBufferWidth * 0.75), Math.floor(gl.drawingBufferHeight * 0.5), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      window.__dbg.px = Array.from(px);
    } catch (err) {
      window.__dbg.px = String(err);
    }
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  window.addEventListener('resize', onResize);

  rebuildAll();
  return { render, rebuildAll, onResize, atlasCanvas };
}
