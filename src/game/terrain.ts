import * as THREE from 'three';
import type { QualityLevel } from './settings';
import type { ProceduralTexturePack } from './textures';

export const PLAYABLE_RADIUS = 84;
export const TERRAIN_SIZE = 340;

/**
 * Deterministic multi-octave terrain height function.
 * Keeps the central spawning meadow gentle while raising hills toward the perimeter.
 */
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);

  // Broad rolling hills
  const wave1 = Math.sin(x * 0.032) * Math.cos(z * 0.028) * 1.45;
  const wave2 = Math.sin(x * 0.075 + 1.2) * Math.sin(z * 0.068 - 0.5) * 0.48;
  const wave3 = Math.cos((x + z) * 0.14) * 0.14;

  // Flatten center clearing slightly so movement and combat feel grounded
  const clearingBlend = THREE.MathUtils.smoothstep(dist, 8, 34);
  let h = (wave1 + wave2 + wave3) * (0.22 + 0.78 * clearingBlend);

  // Subtle raised dais at the northern crystal shrine (z around -34)
  const shrineDist = Math.hypot(x, z + 34);
  if (shrineDist < 12) {
    h += THREE.MathUtils.smoothstep(12 - shrineDist, 0, 8) * 0.75;
  }

  // Natural mountain/ridge rise beyond the playable meadow boundary
  if (dist > PLAYABLE_RADIUS - 2) {
    const rim = (dist - (PLAYABLE_RADIUS - 2)) / 24;
    const ridgeNoise = 0.7 + 0.3 * Math.sin(Math.atan2(z, x) * 7 + dist * 0.06);
    h += Math.min(rim * rim * 14, 24) * ridgeNoise;
  }

  return h;
}

export function createTerrainMesh(textures: ProceduralTexturePack): THREE.Mesh {
  const segments = 110;
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const meadowColor = new THREE.Color('#7ec267');
  const sunlitGrass = new THREE.Color('#9bd672');
  const forestMoss = new THREE.Color('#4f844d');
  const pathStone = new THREE.Color('#97917e');
  const ridgeRock = new THREE.Color('#616d67');
  const tempCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    const dist = Math.hypot(x, z);
    const pathCurveX = Math.sin(z * 0.12) * 3.5;
    const distToNorthPath = z < 8 && z > -42 ? Math.abs(x - pathCurveX) : 999;

    tempCol.copy(meadowColor);
    const sunPatch = Math.sin(x * 0.09) * Math.cos(z * 0.09);
    if (sunPatch > 0) {
      tempCol.lerp(sunlitGrass, sunPatch * 0.45);
    }

    const forestFactor = THREE.MathUtils.smoothstep(dist, 34, 72);
    tempCol.lerp(forestMoss, forestFactor * 0.65);

    if (distToNorthPath < 3.0) {
      const pathAlpha = 1 - THREE.MathUtils.smoothstep(distToNorthPath, 1.0, 3.0);
      tempCol.lerp(pathStone, pathAlpha * 0.68);
    }

    if (dist > PLAYABLE_RADIUS + 4) {
      const rockAlpha = THREE.MathUtils.smoothstep(dist, PLAYABLE_RADIUS + 4, PLAYABLE_RADIUS + 26);
      tempCol.lerp(ridgeRock, rockAlpha * 0.78);
    }

    colors[i * 3] = tempCol.r;
    colors[i * 3 + 1] = tempCol.g;
    colors[i * 3 + 2] = tempCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: textures.grassColor,
    bumpMap: textures.grassBump,
    bumpScale: 0.38,
    roughnessMap: textures.grassRoughness,
    roughness: 0.86,
    metalness: 0.02,
    vertexColors: true,
  });

  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  terrain.name = 'FantasyTerrain';
  return terrain;
}

export interface GrassFieldHandle {
  mesh: THREE.InstancedMesh;
  flowersMesh: THREE.InstancedMesh;
  setQuality: (quality: QualityLevel) => void;
  update: (
    dt: number,
    playerPos: THREE.Vector3,
    monsterPos: THREE.Vector3 | null,
    slashPulse: number,
    freezeScenery?: boolean,
  ) => void;
}

/**
 * Creates a dense 68,000-tuft 3D grass field with smooth 4-segment 5-blade tufts
 * covering the full walkable realm & hillsides, with wind sway AND true world-space radial grass parting.
 */
export function createInstancedGrassField(): GrassFieldHandle {
  const bladePositions: number[] = [];
  const bladeNormals: number[] = [];
  const bladeColors: number[] = [];
  const bladeIndices: number[] = [];

  // 5-blade high-detail tuft with slender curved silhouettes
  const bladeConfigs = [
    { angle: 0.12, lean: 0.18, h: 0.68, w: 0.092, ox: 0.0, oz: 0.0 },
    { angle: 1.32, lean: 0.22, h: 0.56, w: 0.082, ox: 0.065, oz: 0.035 },
    { angle: 2.55, lean: 0.19, h: 0.74, w: 0.088, ox: -0.055, oz: 0.048 },
    { angle: 3.78, lean: 0.21, h: 0.50, w: 0.076, ox: -0.03, oz: -0.055 },
    { angle: 5.02, lean: 0.17, h: 0.61, w: 0.084, ox: 0.048, oz: -0.04 },
  ];

  let vOffset = 0;
  for (const b of bladeConfigs) {
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    const segs = 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const y = t * b.h;
      const halfW = b.w * Math.pow(1 - t, 0.72) * 0.5;
      const curve = t * t * b.lean;

      // Deep shaded root AO -> vibrant sunlit tip gradient
      const r = THREE.MathUtils.lerp(0.18, 0.76, t);
      const g = THREE.MathUtils.lerp(0.36, 1.0, t);
      const bl = THREE.MathUtils.lerp(0.14, 0.42, t);

      const lx = -halfW;
      const rx = halfW;

      const wxL = b.ox + lx * cos - curve * sin;
      const wzL = b.oz + lx * sin + curve * cos;
      const wxR = b.ox + rx * cos - curve * sin;
      const wzR = b.oz + rx * sin + curve * cos;

      bladePositions.push(wxL, y, wzL, wxR, y, wzR);
      bladeNormals.push(-sin, 0.55, cos, -sin, 0.55, cos);
      bladeColors.push(r, g, bl, r, g, bl);

      if (s < segs) {
        const i0 = vOffset + s * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        bladeIndices.push(i0, i1, i2, i1, i3, i2);
      }
    }
    vOffset += (segs + 1) * 2;
  }

  const tuftGeo = new THREE.BufferGeometry();
  tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePositions, 3));
  tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bladeNormals, 3));
  tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(bladeColors, 3));
  tuftGeo.setIndex(bladeIndices);
  tuftGeo.computeVertexNormals();

  const uWindTime = { value: 0 };
  const uPlayerPos = { value: new THREE.Vector3(0, 0, 12) };
  const uMonsterPos = { value: new THREE.Vector3(999, 0, 999) };
  const uSlashPulse = { value: 0 };

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.66,
    metalness: 0.04,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uWindTime;
    shader.uniforms.uPlayerPos = uPlayerPos;
    shader.uniforms.uMonsterPos = uMonsterPos;
    shader.uniforms.uSlashPulse = uSlashPulse;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform vec3 uPlayerPos;
        uniform vec3 uMonsterPos;
        uniform float uSlashPulse;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 instPos = instanceMatrix[3].xyz;
        float tipMask = clamp(position.y / 0.72, 0.0, 1.0);
        float tipBend = tipMask * tipMask;

        // Ambient multi-wave wind ripple across the meadow
        float swayX = sin(uWindTime * 2.2 + instPos.x * 0.22 + instPos.z * 0.17) * 0.16
                    + cos(uWindTime * 3.8 + instPos.x * 0.45 + instPos.z * 0.31) * 0.06;
        float swayZ = cos(uWindTime * 1.9 + instPos.z * 0.25 - instPos.x * 0.15) * 0.10;

        // World-space radial grass parting away from Player (and boosted on sword slash!)
        vec2 toInstP = instPos.xz - uPlayerPos.xz;
        float distP = length(toInstP);
        float partRadius = 1.65 + uSlashPulse * 1.55;
        float partStrength = smoothstep(partRadius, 0.18, distP) * (0.74 + uSlashPulse * 0.58);
        vec2 dirP = distP > 0.001 ? toInstP / distP : vec2(1.0, 0.0);

        // Also part grass around nearest active monster
        vec2 toInstM = instPos.xz - uMonsterPos.xz;
        float distM = length(toInstM);
        float partM = smoothstep(1.55, 0.2, distM) * 0.65;
        vec2 dirM = distM > 0.001 ? toInstM / distM : vec2(0.0, 1.0);

        vec3 worldPush = vec3(
          swayX + dirP.x * partStrength + dirM.x * partM,
          0.0,
          swayZ + dirP.y * partStrength + dirM.y * partM
        );

        // Convert worldPush into local tuft space (accounting for random instance Y rotation & scale)
        vec3 axX = instanceMatrix[0].xyz;
        vec3 axZ = instanceMatrix[2].xyz;
        float localPushX = dot(worldPush, axX) / max(dot(axX, axX), 0.0001);
        float localPushZ = dot(worldPush, axZ) / max(dot(axZ, axZ), 0.0001);

        transformed.x += localPushX * tipBend;
        transformed.z += localPushZ * tipBend;
        // Flatten grass height slightly as it bends outward under footsteps
        float squash = clamp(partStrength + partM, 0.0, 1.0);
        transformed.y *= (1.0 - squash * 0.45 * tipMask);`,
      );
  };

  const count = 36000;
  const mesh = new THREE.InstancedMesh(tuftGeo, grassMat, count);
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  let attempts = 0;

  while (placed < count && attempts < count * 3) {
    attempts++;
    const r = Math.sqrt(Math.random()) * (PLAYABLE_RADIUS + 14);
    const theta = Math.random() * Math.PI * 2;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    // Keep shrine stone dais (0, -34) clear of tall grass, and thin grass slightly on the stone footpath
    if (Math.hypot(x, z + 34) < 5.6) continue;
    const pathCurveX = Math.sin(z * 0.12) * 3.5;
    if (z < 7 && z > -38 && Math.abs(x - pathCurveX) < 1.35 && Math.random() < 0.72) {
      continue;
    }

    const y = groundHeightAt(x, z);
    dummy.position.set(x, y - 0.04, z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    const scaleXZ = 0.88 + Math.random() * 0.62;
    const scaleY = 0.74 + Math.random() * 0.86;
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    const hueShift = 0.27 + (Math.random() - 0.5) * 0.075;
    const sat = 0.48 + Math.random() * 0.24;
    const light = 0.36 + Math.random() * 0.21;
    tint.setHSL(hueShift, sat, light);
    mesh.setColorAt(placed, tint);
    placed++;
  }

  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  // Wildflowers & glowing meadow blossoms
  const flowerGeo = new THREE.OctahedronGeometry(0.11, 0);
  flowerGeo.scale(1.2, 0.55, 1.2);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    emissive: 0x224438,
    emissiveIntensity: 0.45,
  });
  const flowerCount = 650;
  const flowersMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const flowerPalette = [
    new THREE.Color('#fef08a'),
    new THREE.Color('#a5f3fc'),
    new THREE.Color('#fbcfe8'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#c4b5fd'),
  ];

  for (let i = 0; i < flowerCount; i++) {
    const r = 3 + Math.sqrt(Math.random()) * (PLAYABLE_RADIUS - 4);
    const theta = Math.random() * Math.PI * 2;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const y = groundHeightAt(x, z);
    dummy.position.set(x, y + 0.30 + Math.random() * 0.16, z);
    dummy.rotation.set(Math.random() * 0.3, Math.random() * Math.PI * 2, Math.random() * 0.3);
    dummy.scale.setScalar(0.75 + Math.random() * 0.65);
    dummy.updateMatrix();
    flowersMesh.setMatrixAt(i, dummy.matrix);
    flowersMesh.setColorAt(i, flowerPalette[i % flowerPalette.length]);
  }
  flowersMesh.instanceMatrix.needsUpdate = true;
  if (flowersMesh.instanceColor) flowersMesh.instanceColor.needsUpdate = true;
  flowersMesh.computeBoundingSphere();

  let windClock = 0;

  return {
    mesh,
    flowersMesh,
    setQuality: (quality: QualityLevel) => {
      if (quality === 'low') {
        mesh.visible = false;
        mesh.count = 0;
        flowersMesh.visible = false;
        flowersMesh.count = 0;
      } else if (quality === 'medium') {
        mesh.visible = true;
        mesh.count = Math.min(placed, 16000);
        flowersMesh.visible = true;
        flowersMesh.count = Math.min(flowerCount, 320);
      } else {
        mesh.visible = true;
        mesh.count = placed;
        flowersMesh.visible = true;
        flowersMesh.count = flowerCount;
      }
    },
    update: (
      dt: number,
      playerPos: THREE.Vector3,
      monsterPos: THREE.Vector3 | null,
      slashPulse: number,
      freezeScenery = false,
    ) => {
      if (!mesh.visible) return;
      if (!freezeScenery) {
        windClock += dt;
      }
      uWindTime.value = windClock;
      uPlayerPos.value.copy(playerPos);
      if (monsterPos) {
        uMonsterPos.value.copy(monsterPos);
      } else {
        uMonsterPos.value.set(999, 0, 999);
      }
      uSlashPulse.value = slashPulse;
    },
  };
}
