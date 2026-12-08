import * as THREE from 'three';
import type { QualityLevel } from './settings';
import { groundHeightAt, PLAYABLE_RADIUS } from './terrain';
import type { ProceduralTexturePack } from './textures';

export interface WorldCollider {
  x: number;
  z: number;
  radius: number;
}

export interface WalkablePlatform {
  kind: 'cylinder' | 'box';
  x: number;
  z: number;
  topY: number;
  radius?: number;
  halfW?: number;
  halfD?: number;
  cosYaw?: number;
  sinYaw?: number;
}

export interface InteractiveCrystal {
  group: THREE.Group;
  crystalMesh: THREE.Mesh;
  light: THREE.PointLight | null;
  position: THREE.Vector3;
  hitVelocity: number;
  hitFlash: number;
  baseY: number;
}

export interface SparkParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface FantasyWorld {
  colliders: WorldCollider[];
  crystals: InteractiveCrystal[];
  skyMaterial: THREE.ShaderMaterial;
  surfaceHeightAt: (x: number, z: number, currentFootY?: number) => number;
  spawnPunchSparks: (origin: THREE.Vector3, dir: THREE.Vector3, count?: number, tintHex?: number) => void;
  spawnSlamShockwave: (origin: THREE.Vector3, tintHex?: number) => void;
  update: (dt: number, elapsed: number, freezeScenery?: boolean) => void;
  setQuality: (quality: QualityLevel) => void;
  setAtmosphere: (mode: 'day' | 'twilight') => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createFantasyWorld(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
): FantasyWorld {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const colliders: WorldCollider[] = [];
  const platforms: WalkablePlatform[] = [];
  const crystals: InteractiveCrystal[] = [];

  // 1. Gradient Sky Dome
  const skyGeo = track(new THREE.SphereGeometry(280, 32, 20));
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#255b8a') },
    uHorizonColor: { value: new THREE.Color('#bfe3d5') },
    uBottomColor: { value: new THREE.Color('#324d43') },
  };
  const skyMaterial = track(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uBottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(uHorizonColor, uTopColor, smoothstep(0.0, 0.55, max(h, 0.0)));
          col = mix(col, uBottomColor, smoothstep(0.0, -0.25, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMaterial);
  scene.add(skyDome);

  // 2. Magical Forest (Instanced Multi-Part Ancient Trees + Bioluminescent Blossoms + Rocks)
  const rand = seededRand(202607);
  const treeCoords: Array<{ x: number; z: number; scale: number; rotY: number; isMagic: boolean }> = [];

  // Place outer dense forest ring + scattered interior grove clusters (keeping central meadow open!)
  for (let i = 0; i < 185; i++) {
    const isOuter = i < 120;
    const minR = isOuter ? 44 : 16;
    const maxR = isOuter ? 112 : 44;
    const r = minR + Math.sqrt(rand()) * (maxR - minR);
    const angle = rand() * Math.PI * 2;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;

    // Keep northern sightline & winding trail open so the Floating Castle & Shrine are framed dramatically
    const pathCurveX = Math.sin(z * 0.12) * 3.5;
    if (z < 10 && z > -55 && Math.abs(x - pathCurveX) < 7.5) continue;
    if (Math.hypot(x, z) < 11) continue;

    // Avoid overlapping existing trees
    let tooClose = false;
    for (const t of treeCoords) {
      if (Math.hypot(t.x - x, t.z - z) < 5.2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    treeCoords.push({
      x,
      z,
      scale: 0.78 + rand() * 0.72,
      rotY: rand() * Math.PI * 2,
      isMagic: rand() < 0.42,
    });
  }

  const treeCount = treeCoords.length;

  // Trunk geometry (gnarled Lathe trunk with flared root buttresses)
  const trunkPts = [
    new THREE.Vector2(0.95, 0.0),
    new THREE.Vector2(0.72, 0.55),
    new THREE.Vector2(0.54, 1.6),
    new THREE.Vector2(0.44, 3.4),
    new THREE.Vector2(0.34, 5.2),
    new THREE.Vector2(0.22, 6.4),
  ];
  const trunkGeo = track(new THREE.LatheGeometry(trunkPts, 10));
  trunkGeo.computeVertexNormals();
  const trunkMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.barkColor,
      bumpMap: textures.barkBump,
      bumpScale: 0.36,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  // Forked branch boughs (4 per tree)
  const boughGeo = track(new THREE.CylinderGeometry(0.09, 0.25, 3.85, 7));
  boughGeo.translate(0, 1.9, 0);
  boughGeo.rotateZ(0.76);

  // Crossed 3-card curved botanical leaf cluster geometry (lush layered canopy & undergrowth)
  const buildLeafClusterGeo = (): THREE.BufferGeometry => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const planes = 3;
    let vOff = 0;

    for (let p = 0; p < planes; p++) {
      const yaw = (p / planes) * Math.PI;
      const tilt = p === 0 ? 0.30 : p === 1 ? -0.34 : 0.08;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);

      // 3x3 subdivided card with deeper organic dome curvature
      const grid = 2;
      const size = 2.52;
      for (let iy = 0; iy <= grid; iy++) {
        for (let ix = 0; ix <= grid; ix++) {
          const u = ix / grid;
          const v = iy / grid;
          const lx = (u - 0.5) * size;
          const ly = (v - 0.5) * size;
          const domeZ = (1 - ((u - 0.5) * (u - 0.5) + (v - 0.5) * (v - 0.5)) * 2.2) * 0.34;

          // Tilt around X then rotate around Y
          const ty = ly * cosT - domeZ * sinT;
          const tz = ly * sinT + domeZ * cosT;
          const wx = lx * cosY + tz * sinY;
          const wz = -lx * sinY + tz * cosY;

          positions.push(wx, ty, wz);
          const nx = sinY * 0.35;
          const ny = 0.85;
          const nz = cosY * 0.35;
          const nLen = Math.hypot(nx, ny, nz);
          normals.push(nx / nLen, ny / nLen, nz / nLen);
          uvs.push(u, v);
        }
      }

      for (let iy = 0; iy < grid; iy++) {
        for (let ix = 0; ix < grid; ix++) {
          const a = vOff + iy * (grid + 1) + ix;
          const b = a + 1;
          const c = a + (grid + 1);
          const d = c + 1;
          indices.push(a, b, c, b, d, c);
        }
      }
      vOff += (grid + 1) * (grid + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  };

  const leafClusterGeo = track(buildLeafClusterGeo());
  const uLeafWindTime = { value: 0 };

  const leafMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.treeLeafColor,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLeafWindTime = uLeafWindTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uLeafWindTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 instWorld = instanceMatrix[3].xyz;
        float rustle = sin(uLeafWindTime * 2.1 + instWorld.x * 0.35 + instWorld.z * 0.28 + position.x * 1.4) * 0.095;
        float rustleY = cos(uLeafWindTime * 2.7 + instWorld.z * 0.4 + position.y * 1.2) * 0.055;
        transformed.x += rustle;
        transformed.y += rustleY;`,
      );
  };

  const magicBloomGeo = track(new THREE.OctahedronGeometry(0.32, 0));
  const magicBloomMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7ef9ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );

  const clustersPerTree = 30;
  const bushCount = 260;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const boughInst = new THREE.InstancedMesh(boughGeo, trunkMat, treeCount * 4);
  const leafInst = new THREE.InstancedMesh(leafClusterGeo, leafMat, treeCount * clustersPerTree);
  const bushInst = new THREE.InstancedMesh(leafClusterGeo, leafMat, bushCount);
  const bloomInst = new THREE.InstancedMesh(magicBloomGeo, magicBloomMat, treeCount * 2);

  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  boughInst.castShadow = true;
  leafInst.castShadow = true;
  leafInst.receiveShadow = true;
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  const bColor = new THREE.Color();

  treeCoords.forEach((t, idx) => {
    const gy = groundHeightAt(t.x, t.z);
    if (Math.hypot(t.x, t.z) < PLAYABLE_RADIUS + 4) {
      colliders.push({ x: t.x, z: t.z, radius: 0.88 * t.scale });
    }

    // Trunk
    dummy.position.set(t.x, gy - 0.18, t.z);
    dummy.rotation.set((rand() - 0.5) * 0.07, t.rotY, (rand() - 0.5) * 0.07);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    // 4 Forked Boughs radiating around canopy base
    for (let b = 0; b < 4; b++) {
      dummy.position.set(t.x, gy + (3.4 + b * 0.45) * t.scale, t.z);
      dummy.rotation.set(0, t.rotY + b * (Math.PI * 0.5) + 0.35, 0);
      dummy.scale.setScalar(t.scale * (0.78 + (b % 2) * 0.2));
      dummy.updateMatrix();
      boughInst.setMatrixAt(idx * 4 + b, dummy.matrix);
    }

    // 30 Individual Layered Botanical Leaf Clusters across 4 lush canopy tiers
    const baseHue = t.isMagic ? 0.41 + (rand() - 0.5) * 0.12 : 0.28 + (rand() - 0.5) * 0.06;
    const baseSat = t.isMagic ? 0.58 : 0.54;
    const baseLight = t.isMagic ? 0.48 : 0.42;

    for (let lIdx = 0; lIdx < clustersPerTree; lIdx++) {
      let tierAng: number;
      let horizR: number;
      let heightY: number;
      let lScale: number;
      let lightShift: number;

      if (lIdx < 10) {
        // Tier 1: Wide spreading lower bough skirt
        tierAng = t.rotY + (lIdx / 10) * Math.PI * 2 + (rand() - 0.5) * 0.35;
        horizR = (1.65 + rand() * 1.45) * t.scale;
        heightY = (3.65 + rand() * 1.35) * t.scale;
        lScale = t.scale * (0.94 + rand() * 0.42);
        lightShift = -0.07 + (rand() - 0.5) * 0.06;
      } else if (lIdx < 21) {
        // Tier 2: Dense voluminous mid canopy dome
        tierAng = t.rotY + ((lIdx - 10) / 11) * Math.PI * 2 + 0.28 + (rand() - 0.5) * 0.35;
        horizR = (1.0 + rand() * 1.35) * t.scale;
        heightY = (4.8 + rand() * 1.4) * t.scale;
        lScale = t.scale * (0.98 + rand() * 0.42);
        lightShift = 0.0 + (rand() - 0.5) * 0.07;
      } else if (lIdx < 28) {
        // Tier 3: Sunlit upper crown foliage
        tierAng = t.rotY + ((lIdx - 21) / 7) * Math.PI * 2 + 0.6 + (rand() - 0.5) * 0.4;
        horizR = (0.4 + rand() * 0.95) * t.scale;
        heightY = (6.05 + rand() * 1.15) * t.scale;
        lScale = t.scale * (0.92 + rand() * 0.38);
        lightShift = 0.08 + (rand() - 0.5) * 0.06;
      } else {
        // Tier 4: Dense central core (eliminates hollow canopy gaps from below)
        tierAng = rand() * Math.PI * 2;
        horizR = rand() * 0.52 * t.scale;
        heightY = (5.4 + rand() * 1.9) * t.scale;
        lScale = t.scale * (1.04 + rand() * 0.3);
        lightShift = -0.03 + (lIdx - 28) * 0.08;
      }

      dummy.position.set(
        t.x + Math.cos(tierAng) * horizR,
        gy + heightY,
        t.z + Math.sin(tierAng) * horizR,
      );
      dummy.rotation.set((rand() - 0.5) * 0.55, rand() * Math.PI * 2, (rand() - 0.5) * 0.55);
      dummy.scale.set(lScale * 1.12, lScale * 0.94, lScale * 1.12);
      dummy.updateMatrix();
      const instId = idx * clustersPerTree + lIdx;
      leafInst.setMatrixAt(instId, dummy.matrix);

      cColor.setHSL(baseHue + (rand() - 0.5) * 0.04, baseSat, THREE.MathUtils.clamp(baseLight + lightShift, 0.22, 0.72));
      leafInst.setColorAt(instId, cColor);
    }

    // Hanging glowing magic blossoms / lanterns
    for (let m = 0; m < 2; m++) {
      const ang = t.rotY + m * 3.1 + 1.2;
      const dist = (1.8 + m * 0.5) * t.scale;
      dummy.position.set(
        t.x + Math.cos(ang) * dist,
        gy + (3.9 + m * 0.6) * t.scale,
        t.z + Math.sin(ang) * dist,
      );
      dummy.rotation.set(0, ang, 0);
      dummy.scale.setScalar(t.isMagic ? t.scale : 0.001);
      dummy.updateMatrix();
      bloomInst.setMatrixAt(idx * 2 + m, dummy.matrix);
      bColor.set(m === 0 ? 0x5eead4 : 0xc4b5fd);
      bloomInst.setColorAt(idx * 2 + m, bColor);
    }
  });

  // Scatter 260 lush forest underbrush / shrub bushes near tree bases & forest clearings
  for (let i = 0; i < bushCount; i++) {
    let bx = 0;
    let bz = 0;
    if (i < 160 && treeCount > 0) {
      const host = treeCoords[i % treeCount];
      const ang = rand() * Math.PI * 2;
      const dist = (1.3 + rand() * 2.8) * host.scale;
      bx = host.x + Math.cos(ang) * dist;
      bz = host.z + Math.sin(ang) * dist;
    } else {
      const r = 13 + rand() * 76;
      const ang = rand() * Math.PI * 2;
      bx = Math.cos(ang) * r;
      bz = Math.sin(ang) * r;
    }
    const gy = groundHeightAt(bx, bz);
    const bScale = 0.44 + rand() * 0.46;
    dummy.position.set(bx, gy + 0.34 * bScale, bz);
    dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
    dummy.scale.set(bScale * 1.28, bScale * 0.78, bScale * 1.28);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
    cColor.setHSL(0.28 + (rand() - 0.5) * 0.07, 0.52 + rand() * 0.14, 0.34 + rand() * 0.14);
    bushInst.setColorAt(i, cColor);
  }

  [trunkInst, boughInst, leafInst, bushInst, bloomInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  // 3. Sculpted Craggy Granite & Mossy Boulders (layered strata displacement + bump/roughness)
  const rockGeo = track(new THREE.IcosahedronGeometry(1.18, 2));
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    // Ridged strata & craggy rock facet carving
    const ridge1 = Math.abs(Math.sin(vx * 2.1 + vz * 1.7 + 0.6));
    const ridge2 = Math.cos(vy * 3.2 - vx * 1.9) * 0.14;
    const strata = Math.sin(vy * 5.2 + vx * 0.8) * 0.07;
    const disp = 0.84 + ridge1 * 0.24 + ridge2 + strata;
    // Flatten underside slightly so boulders sit naturally embedded in earth
    const flatY = vy < -0.25 ? vy * 0.72 : vy;
    rPos.setXYZ(i, vx * disp * 1.18, flatY * disp * 0.82, vz * disp * 1.02);
  }
  rockGeo.computeVertexNormals();

  const rockMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.stoneRockColor,
      bumpMap: textures.stoneRockBump,
      bumpScale: 0.48,
      roughnessMap: textures.stoneRockRoughness,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const rockCount = 64;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  const rockTint = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const r = 13 + rand() * 78;
    const ang = rand() * Math.PI * 2;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const gy = groundHeightAt(x, z);
    const s = 0.62 + rand() * 1.52;
    const sx = s * (0.9 + rand() * 0.35);
    const sy = s * (0.68 + rand() * 0.34);
    const sz = s * (0.9 + rand() * 0.3);
    dummy.position.set(x, gy + 0.22 * s, z);
    dummy.rotation.set(rand() * 0.35, rand() * Math.PI * 2, rand() * 0.35);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    rockTint.setHSL(0.32 + (rand() - 0.5) * 0.18, 0.08 + rand() * 0.08, 0.78 + rand() * 0.26);
    rockInst.setColorAt(i, rockTint);
    if (r < PLAYABLE_RADIUS) {
      colliders.push({ x, z, radius: 1.04 * Math.max(sx, sz) });
    }
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 4. Ancient Forest Stone Shrine Archway at (0, -34)
  const shrineGroup = new THREE.Group();
  const shrineY = groundHeightAt(0, -34);
  shrineGroup.position.set(0, shrineY, -34);
  scene.add(shrineGroup);

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.castleStoneColor,
      bumpMap: textures.castleStoneBump,
      bumpScale: 0.25,
      color: 0xa4b0ac,
      roughness: 0.85,
      metalness: 0.06,
    }),
  );
  const runeGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  // Stepped circular stone dais (walkable multi-tier platforms + south stone steps!)
  const dais1 = new THREE.Mesh(track(new THREE.CylinderGeometry(5.6, 6.2, 0.45, 24)), stoneMat);
  dais1.position.y = 0.22;
  dais1.receiveShadow = true;
  shrineGroup.add(dais1);
  platforms.push({ kind: 'cylinder', x: 0, z: -34, radius: 5.85, topY: shrineY + 0.445 });

  const dais2 = new THREE.Mesh(track(new THREE.CylinderGeometry(4.1, 4.5, 0.4, 24)), stoneMat);
  dais2.position.y = 0.62;
  dais2.receiveShadow = true;
  shrineGroup.add(dais2);
  platforms.push({ kind: 'cylinder', x: 0, z: -34, radius: 4.25, topY: shrineY + 0.82 });

  // Grand south stone staircase leading smoothly onto dais1 and dais2
  const shrineStepDefs = [
    { zOff: 6.45, w: 3.4, d: 1.25, yTop: 0.24 },
    { zOff: 4.85, w: 3.0, d: 1.25, yTop: 0.64 },
  ];
  for (const st of shrineStepDefs) {
    const stepH = st.yTop + 0.35;
    const stepMesh = new THREE.Mesh(track(new THREE.BoxGeometry(st.w, stepH, st.d)), stoneMat);
    stepMesh.position.set(0, st.yTop - stepH * 0.5, st.zOff);
    stepMesh.castShadow = true;
    stepMesh.receiveShadow = true;
    shrineGroup.add(stepMesh);
    platforms.push({
      kind: 'box',
      x: 0,
      z: -34 + st.zOff,
      halfW: st.w * 0.5,
      halfD: st.d * 0.5,
      cosYaw: 1,
      sinYaw: 0,
      topY: shrineY + st.yTop,
    });
  }

  // 4 Scenic Stepped Ancient Stone Terraces around the meadow/forest for true elevation traversal!
  const terraceSites: Array<{ x: number; z: number; yaw: number; tiers: number }> = [
    { x: 10.5, z: -15.5, yaw: -0.45, tiers: 3 },
    { x: -11.5, z: -17.5, yaw: 0.52, tiers: 3 },
    { x: 15.0, z: 10.5, yaw: -1.1, tiers: 2 },
    { x: -15.5, z: 9.0, yaw: 1.2, tiers: 2 },
  ];
  for (const site of terraceSites) {
    const baseY = groundHeightAt(site.x, site.z);
    const cosY = Math.cos(site.yaw);
    const sinY = Math.sin(site.yaw);
    for (let t = 0; t < site.tiers; t++) {
      const tierRadius = 3.2 - t * 0.85;
      const tierTopOffset = (t + 1) * 0.42;
      const tierHeight = tierTopOffset + 0.5;
      const slab = new THREE.Mesh(
        track(new THREE.CylinderGeometry(tierRadius, tierRadius + 0.25, tierHeight, 10)),
        stoneMat,
      );
      slab.position.set(site.x, baseY + tierTopOffset - tierHeight * 0.5, site.z);
      slab.rotation.y = site.yaw;
      slab.castShadow = true;
      slab.receiveShadow = true;
      scene.add(slab);
      platforms.push({
        kind: 'cylinder',
        x: site.x,
        z: site.z,
        radius: tierRadius + 0.08,
        topY: baseY + tierTopOffset,
      });

      // Approach stepping block on outer edge of first tier
      if (t === 0) {
        const sx = site.x + sinY * (tierRadius + 0.45);
        const sz = site.z + cosY * (tierRadius + 0.45);
        const stepTop = baseY + 0.22;
        const stepMesh = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.72, 1.35)), stoneMat);
        stepMesh.position.set(sx, stepTop - 0.36, sz);
        stepMesh.rotation.y = site.yaw;
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        scene.add(stepMesh);
        platforms.push({
          kind: 'box',
          x: sx,
          z: sz,
          halfW: 1.05,
          halfD: 0.68,
          cosYaw: cosY,
          sinYaw: sinY,
          topY: stepTop,
        });
      }
    }
  }

  // Glowing rune ring inlaid on dais
  const runeRing = new THREE.Mesh(track(new THREE.RingGeometry(2.6, 2.85, 32)), runeGlowMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.y = 0.835;
  shrineGroup.add(runeRing);

  // Twin carved pillars & arch lintel
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 5.4, 0.95)), stoneMat);
    pillar.position.set(side * 3.1, 3.2, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    shrineGroup.add(pillar);
    colliders.push({ x: side * 3.1, z: -34, radius: 0.72 });

    const runeBand = new THREE.Mesh(track(new THREE.BoxGeometry(1.0, 0.24, 1.0)), runeGlowMat);
    runeBand.position.set(side * 3.1, 3.4, 0);
    shrineGroup.add(runeBand);
  }
  const archBeam = new THREE.Mesh(track(new THREE.BoxGeometry(7.8, 0.9, 1.25)), stoneMat);
  archBeam.position.set(0, 6.1, 0);
  archBeam.castShadow = true;
  shrineGroup.add(archBeam);

  // 5. Interactive Punchable Mana Crystals scattered around the meadow & forest
  const crystalPositions: Array<[number, number]> = [
    [6.5, -9],
    [-7.5, -11],
    [0, -34],
    [18, -22],
    [-19, -20],
    [22, 12],
    [-21, 14],
  ];
  const pedestalGeo = track(new THREE.CylinderGeometry(0.55, 0.75, 0.85, 8));
  const crystalGeo = track(new THREE.OctahedronGeometry(0.62, 0));
  crystalGeo.scale(0.85, 1.55, 0.85);

  crystalPositions.forEach(([cx, cz], i) => {
    const gy = groundHeightAt(cx, cz) + (cx === 0 && cz === -34 ? 0.8 : 0);
    const cGroup = new THREE.Group();
    cGroup.position.set(cx, gy, cz);
    scene.add(cGroup);

    const ped = new THREE.Mesh(pedestalGeo, stoneMat);
    ped.position.y = 0.42;
    ped.castShadow = true;
    ped.receiveShadow = true;
    cGroup.add(ped);

    const cMat = track(
      new THREE.MeshPhysicalMaterial({
        color: i === 2 ? 0xfde047 : 0x67e8f9,
        emissive: i === 2 ? 0xf59e0b : 0x06b6d4,
        emissiveIntensity: 0.95,
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 1.0,
      }),
    );
    const cMesh = new THREE.Mesh(crystalGeo, cMat);
    cMesh.position.y = 1.85;
    cMesh.castShadow = true;
    cGroup.add(cMesh);

    let ptLight: THREE.PointLight | null = null;
    if (i < 3) {
      ptLight = new THREE.PointLight(i === 2 ? 0xfbbf24 : 0x38bdf8, 3.2, 11, 2);
      ptLight.position.y = 2.0;
      cGroup.add(ptLight);
    }

    colliders.push({ x: cx, z: cz, radius: 0.78 });
    crystals.push({
      group: cGroup,
      crystalMesh: cMesh,
      light: ptLight,
      position: new THREE.Vector3(cx, gy + 1.6, cz),
      hitVelocity: 0,
      hitFlash: 0,
      baseY: 1.85,
    });
  });

  // 6. FLOATING SKY CASTLE (ปราสาทลอยฟ้า) — Grand multi-part airborne citadel!
  const castleRoot = new THREE.Group();
  const castleBasePos = new THREE.Vector3(0, 44, -108);
  castleRoot.position.copy(castleBasePos);
  scene.add(castleRoot);

  const castleWallMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.castleStoneColor,
      bumpMap: textures.castleStoneBump,
      bumpScale: 0.2,
      color: 0xe2e8f0,
      roughness: 0.65,
      metalness: 0.08,
    }),
  );
  const castleRoofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2558a8,
      roughness: 0.36,
      metalness: 0.32,
    }),
  );
  const castleGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6c453,
      emissive: 0x9a6510,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );
  const castleIslandRockMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.stoneRockColor,
      bumpMap: textures.stoneRockBump,
      bumpScale: 0.42,
      roughnessMap: textures.stoneRockRoughness,
      color: 0x828c92,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  const castleWindowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.75,
      roughness: 0.2,
    }),
  );
  const manaCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    }),
  );

  // Floating island craggy base (inverted mountain)
  const islandTop = new THREE.Mesh(track(new THREE.CylinderGeometry(24, 21, 5.2, 14)), castleIslandRockMat);
  islandTop.position.y = -2.4;
  castleRoot.add(islandTop);

  const islandMid = new THREE.Mesh(track(new THREE.ConeGeometry(21, 22, 11)), castleIslandRockMat);
  islandMid.rotation.x = Math.PI;
  islandMid.position.y = -15.5;
  castleRoot.add(islandMid);

  // Secondary crag spikes underneath
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const spike = new THREE.Mesh(track(new THREE.ConeGeometry(5.5, 14, 7)), castleIslandRockMat);
    spike.rotation.x = Math.PI;
    spike.position.set(Math.cos(a) * 12.5, -10.5 - (i % 2) * 2.5, Math.sin(a) * 12.5);
    castleRoot.add(spike);
  }

  // Grassy garden terrace atop the floating island
  const islandGrass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(23.5, 24.1, 1.1, 16)),
    track(new THREE.MeshStandardMaterial({ color: 0x4b8a44, roughness: 0.85 })),
  );
  islandGrass.position.y = 0.5;
  castleRoot.add(islandGrass);

  // Glowing Arcane Core suspended beneath the island
  const coreCrystal = new THREE.Mesh(track(new THREE.OctahedronGeometry(4.2, 0)), manaCoreMat);
  coreCrystal.scale.set(0.85, 1.8, 0.85);
  coreCrystal.position.y = -27.5;
  castleRoot.add(coreCrystal);

  // Shimmering sky waterfall cascading from the island rim
  const waterfallMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const waterfall = new THREE.Mesh(track(new THREE.PlaneGeometry(3.4, 34, 1, 8)), waterfallMat);
  waterfall.position.set(-14, -17, 16);
  waterfall.rotation.y = 0.45;
  castleRoot.add(waterfall);

  // Curtain walls & battlements
  const wallRing = new THREE.Mesh(track(new THREE.CylinderGeometry(17.5, 18.2, 7.2, 8, 1, true)), castleWallMat);
  wallRing.position.y = 4.6;
  castleRoot.add(wallRing);

  const innerFloor = new THREE.Mesh(track(new THREE.CylinderGeometry(17.4, 17.4, 1.0, 8)), castleWallMat);
  innerFloor.position.y = 1.5;
  castleRoot.add(innerFloor);

  // Grand central keep
  const keepBase = new THREE.Mesh(track(new THREE.BoxGeometry(13.5, 14, 13.5)), castleWallMat);
  keepBase.position.y = 8.5;
  castleRoot.add(keepBase);

  const keepRoof = new THREE.Mesh(track(new THREE.ConeGeometry(10.5, 11, 4)), castleRoofMat);
  keepRoof.rotation.y = Math.PI / 4;
  keepRoof.position.y = 21;
  castleRoot.add(keepRoof);

  // Tall Cathedral Central Spire
  const centralSpire = new THREE.Mesh(track(new THREE.CylinderGeometry(2.8, 3.6, 17, 12)), castleWallMat);
  centralSpire.position.y = 23.5;
  castleRoot.add(centralSpire);

  const centralRoof = new THREE.Mesh(track(new THREE.ConeGeometry(3.6, 10.5, 12)), castleRoofMat);
  centralRoof.position.y = 37.2;
  castleRoot.add(centralRoof);

  const spireFinial = new THREE.Mesh(track(new THREE.OctahedronGeometry(1.1, 0)), castleGoldMat);
  spireFinial.position.y = 43.2;
  castleRoot.add(spireFinial);

  // Glowing rose window on front of keep facing the player (+Z)
  const roseWindow = new THREE.Mesh(track(new THREE.CircleGeometry(2.4, 16)), castleWindowMat);
  roseWindow.position.set(0, 11.2, 6.82);
  castleRoot.add(roseWindow);

  // 4 Corner Turrets + Satellite Floating Spire connected by Arched Bridge
  const turretOffsets: Array<[number, number, number]> = [
    [-12.5, 12.5, 15],
    [12.5, 12.5, 15],
    [-12.5, -12.5, 17],
    [12.5, -12.5, 17],
  ];
  turretOffsets.forEach(([tx, tz, th]) => {
    const tower = new THREE.Mesh(track(new THREE.CylinderGeometry(2.3, 2.7, th, 12)), castleWallMat);
    tower.position.set(tx, th * 0.5 + 1, tz);
    castleRoot.add(tower);

    const tRoof = new THREE.Mesh(track(new THREE.ConeGeometry(3.0, 6.8, 12)), castleRoofMat);
    tRoof.position.set(tx, th + 4.4, tz);
    castleRoot.add(tRoof);

    const tGold = new THREE.Mesh(track(new THREE.SphereGeometry(0.48, 8, 8)), castleGoldMat);
    tGold.position.set(tx, th + 8.0, tz);
    castleRoot.add(tGold);

    const tWin = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 2.1, 0.25)), castleWindowMat);
    tWin.position.set(tx, th * 0.68, tz + 2.45);
    castleRoot.add(tWin);
  });

  // Satellite floating watchtower island to the right + stone sky-bridge
  const satIsland = new THREE.Group();
  satIsland.position.set(30, 3, 6);
  castleRoot.add(satIsland);
  const satRock = new THREE.Mesh(track(new THREE.ConeGeometry(7.2, 13, 8)), castleIslandRockMat);
  satRock.rotation.x = Math.PI;
  satRock.position.y = -6.5;
  satIsland.add(satRock);
  const satTower = new THREE.Mesh(track(new THREE.CylinderGeometry(2.4, 2.8, 14, 10)), castleWallMat);
  satTower.position.y = 7;
  satIsland.add(satTower);
  const satRoof = new THREE.Mesh(track(new THREE.ConeGeometry(3.2, 7.2, 10)), castleRoofMat);
  satRoof.position.y = 17.5;
  satIsland.add(satRoof);

  const skyBridge = new THREE.Mesh(track(new THREE.BoxGeometry(15, 1.3, 3.2)), castleWallMat);
  skyBridge.position.set(22, 3.2, 3);
  skyBridge.rotation.y = -0.22;
  castleRoot.add(skyBridge);

  // Orbiting Golden Arcane Halo Rings around the central castle spire
  const haloRing1 = new THREE.Mesh(track(new THREE.TorusGeometry(9.2, 0.24, 10, 48)), castleGoldMat);
  haloRing1.position.y = 29;
  haloRing1.rotation.x = Math.PI * 0.42;
  castleRoot.add(haloRing1);

  const haloRing2 = new THREE.Mesh(track(new THREE.TorusGeometry(6.5, 0.18, 10, 40)), manaCoreMat);
  haloRing2.position.y = 33;
  haloRing2.rotation.x = -Math.PI * 0.36;
  castleRoot.add(haloRing2);

  // Orbiting Floating Rocks around the castle
  const orbitRocks: Array<{ mesh: THREE.Mesh; radius: number; speed: number; phase: number; yOff: number }> = [];
  const orbitRockGeo = track(new THREE.DodecahedronGeometry(1.4, 0));
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(orbitRockGeo, castleIslandRockMat);
    m.scale.setScalar(0.6 + (i % 3) * 0.45);
    castleRoot.add(m);
    orbitRocks.push({
      mesh: m,
      radius: 26 + (i % 3) * 5.5,
      speed: 0.18 + (i % 4) * 0.06,
      phase: (i / 8) * Math.PI * 2,
      yOff: -12 + (i % 4) * 5.5,
    });
  }

  // Drifting Fluffy Billowy Cumulus Clouds beneath & around the Floating Castle
  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);

  const cloudUniforms = {
    uCloudTime: { value: 0 },
    uTopColor: { value: new THREE.Color(0xffffff) },
    uShadowColor: { value: new THREE.Color(0x9ec0d8) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uOpacity: { value: isSoftwareGl ? 0.82 : 0.88 },
  };
  const cloudMat = track(
    new THREE.ShaderMaterial({
      uniforms: cloudUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uCloudTime;
        varying vec3 vNormalW;
        varying vec3 vViewDirW;
        varying float vHeightRatio;
        void main() {
          vec3 pos = position;
          float billow = sin(pos.x * 0.55 + uCloudTime * 0.45) * cos(pos.z * 0.55 - uCloudTime * 0.35) * 0.16;
          pos += normal * billow;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDirW = normalize(cameraPosition - wp.xyz);
          vHeightRatio = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uShadowColor;
        uniform vec3 uSunDir;
        uniform float uOpacity;
        varying vec3 vNormalW;
        varying vec3 vViewDirW;
        varying float vHeightRatio;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(vViewDirW);
          float wrap = clamp(dot(N, uSunDir) * 0.45 + 0.55, 0.0, 1.0);
          float topMix = smoothstep(0.12, 0.92, mix(vHeightRatio, wrap, 0.62));
          vec3 col = mix(uShadowColor, uTopColor, topMix);
          // Subtle silver-lining rim glow facing sun & soft misty edges facing away
          float rim = pow(clamp(dot(N, V), 0.0, 1.0), 1.35);
          float sunRim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0) * pow(max(dot(V, -uSunDir), 0.0), 2.0);
          col += uTopColor * sunRim * 0.32;
          float alpha = uOpacity * smoothstep(0.05, 0.68, rim);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    }),
  );

  // Displaced organic cumulus puff geometry (multi-lobed cauliflower cloud silhouette)
  const cloudPuffGeo = track(new THREE.IcosahedronGeometry(3.8, 3));
  const cpPos = cloudPuffGeo.attributes.position;
  for (let i = 0; i < cpPos.count; i++) {
    const vx = cpPos.getX(i);
    const vy = cpPos.getY(i);
    const vz = cpPos.getZ(i);
    const lobe =
      1.0 +
      0.16 * Math.sin(vx * 0.95 + 0.4) * Math.cos(vz * 0.85) +
      0.11 * Math.cos(vy * 1.35 - vx * 0.7);
    // Flatten underside slightly like true atmospheric cumulus condensation base
    const flatY = vy < -0.4 ? -0.4 + (vy + 0.4) * 0.42 : vy;
    cpPos.setXYZ(i, vx * lobe, flatY * lobe, vz * lobe);
  }
  cloudPuffGeo.computeVertexNormals();

  const cloudClusters: Array<{ group: THREE.Group; baseX: number; speed: number }> = [];
  for (let c = 0; c < 16; c++) {
    const cg = new THREE.Group();
    const baseX = -125 + c * 17.5;
    const cy = 21 + (c % 4) * 4.2 + (c % 2) * 1.4;
    const cz = -72 - (c % 5) * 16;
    cg.position.set(baseX, cy, cz);

    // 10 multi-scale overlapping billowy cumulus puffs per cloud bank (wide flat base + puffy crown)
    const puffSpecs: Array<[number, number, number, number, number, number]> = [
      [-6.8, -0.8, 0.4, 1.35, 0.56, 1.05],
      [-3.5, 0.1, -0.7, 1.45, 0.82, 1.15],
      [0.0, 1.1, 0.2, 1.55, 1.15, 1.25],
      [3.8, 0.35, 0.8, 1.4, 0.88, 1.1],
      [7.1, -0.7, -0.3, 1.28, 0.52, 1.0],
      [-1.8, 1.9, 1.1, 1.08, 0.95, 1.02],
      [2.1, 1.75, -1.0, 1.05, 0.92, 0.98],
      [-4.9, 0.65, 1.5, 0.98, 0.68, 0.92],
      [5.2, 0.5, 1.6, 0.95, 0.64, 0.88],
      [0.2, -0.95, -1.8, 1.75, 0.46, 1.32],
    ];
    for (let p = 0; p < puffSpecs.length; p++) {
      const [px, py, pz, sx, sy, sz] = puffSpecs[p];
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set(px, py, pz);
      puff.rotation.y = p * 0.75 + c * 0.4;
      puff.scale.set(sx, sy, sz);
      cg.add(puff);
    }

    cloudGroup.add(cg);
    cloudClusters.push({ group: cg, baseX, speed: 0.85 + (c % 4) * 0.28 });
  }

  // 7. Ambient Magical Forest Fireflies / Mana Motes (Points)
  const fireflyCount = 260;
  const ffPositions = new Float32Array(fireflyCount * 3);
  const ffPhases = new Float32Array(fireflyCount);
  const ffBaseY = new Float32Array(fireflyCount);
  for (let i = 0; i < fireflyCount; i++) {
    const r = 4 + rand() * 76;
    const ang = rand() * Math.PI * 2;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const y = groundHeightAt(x, z) + 0.8 + rand() * 5.2;
    ffPositions[i * 3] = x;
    ffPositions[i * 3 + 1] = y;
    ffPositions[i * 3 + 2] = z;
    ffBaseY[i] = y;
    ffPhases[i] = rand() * Math.PI * 2;
  }
  const ffGeo = track(new THREE.BufferGeometry());
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPositions, 3));
  const ffMat = track(
    new THREE.PointsMaterial({
      map: textures.sparkSprite,
      color: 0xa7f3d0,
      size: 0.72,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  scene.add(fireflies);

  // 8. Combat Impact Sparks Pool + Dynamic Transient Impact PointLight
  const impactLight = new THREE.PointLight(0x7ef9ff, 0, 12.5, 2);
  impactLight.castShadow = false;
  scene.add(impactLight);
  let impactLightFlash = 0;

  const maxSparks = 110;
  let activeMaxSparks = maxSparks;
  let sparkScaleFactor = 1.0;
  let hasUploadedEmptySparks = true;
  const sparks: SparkParticle[] = [];
  const sparkPosArray = new Float32Array(maxSparks * 3);
  const sparkGeo = track(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPosArray, 3));
  const sparkMat = track(
    new THREE.PointsMaterial({
      map: textures.sparkSprite,
      color: 0x9ef9ff,
      size: 0.78,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  scene.add(sparkPoints);

  const spawnPunchSparks = (origin: THREE.Vector3, dir: THREE.Vector3, count = 18, tintHex = 0x8ef9ff) => {
    impactLight.position.copy(origin);
    impactLight.color.setHex(tintHex);
    impactLightFlash = sparkScaleFactor < 0.6 ? 0.55 : 1.0;
    sparkMat.color.setHex(tintHex);

    const scaledCount = Math.max(3, Math.round(count * sparkScaleFactor));
    for (let i = 0; i < scaledCount; i++) {
      if (sparks.length >= activeMaxSparks) sparks.shift();
      const spread = 3.2;
      sparks.push({
        x: origin.x + (Math.random() - 0.5) * 0.28,
        y: origin.y + (Math.random() - 0.5) * 0.28,
        z: origin.z + (Math.random() - 0.5) * 0.28,
        vx: dir.x * (2.6 + Math.random() * 3.0) + (Math.random() - 0.5) * spread,
        vy: (Math.random() - 0.12) * 3.8,
        vz: dir.z * (2.6 + Math.random() * 3.0) + (Math.random() - 0.5) * spread,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.28,
      });
    }
    hasUploadedEmptySparks = false;
  };

  // 9. Pooled Ground-Slam Radial Shockwave VFX (Ring + Dome)
  const shockwaveRingGeo = track(new THREE.RingGeometry(0.45, 1.0, 48, 1));
  shockwaveRingGeo.rotateX(-Math.PI / 2);
  const shockwaveDomeGeo = track(new THREE.SphereGeometry(1.0, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5));

  interface ShockwaveSlot {
    ring: THREE.Mesh;
    dome: THREE.Mesh;
    ringMat: THREE.ShaderMaterial;
    domeMat: THREE.MeshBasicMaterial;
    active: boolean;
    life: number;
    maxLife: number;
  }

  const shockwaves: ShockwaveSlot[] = [];
  for (let i = 0; i < 3; i++) {
    const ringMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uProgress: { value: 0 },
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color(0x67e8f9) },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vLocalPos;
          void main() {
            vUv = uv;
            vLocalPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uProgress;
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vLocalPos;
          void main() {
            if (uOpacity <= 0.002) discard;
            float r = length(vLocalPos.xz);
            float outer = smoothstep(1.0, 0.78, r);
            float inner = smoothstep(0.46, 0.72, r);
            float band = outer * inner;
            float ang = atan(vLocalPos.z, vLocalPos.x);
            float rays = 0.72 + 0.28 * sin(ang * 14.0 + uProgress * 6.0);
            vec3 col = mix(uColor, vec3(1.5, 1.75, 1.95), smoothstep(0.65, 0.88, r));
            gl_FragColor = vec4(col, band * rays * uOpacity);
          }
        `,
      }),
    );
    const ring = new THREE.Mesh(shockwaveRingGeo, ringMat);
    ring.visible = false;
    ring.frustumCulled = false;
    scene.add(ring);

    const domeMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x7ef9ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    const dome = new THREE.Mesh(shockwaveDomeGeo, domeMat);
    dome.visible = false;
    dome.frustumCulled = false;
    scene.add(dome);

    shockwaves.push({
      ring,
      dome,
      ringMat,
      domeMat,
      active: false,
      life: 0,
      maxLife: 0.56,
    });
  }

  let shockwaveCursor = 0;
  const spawnSlamShockwave = (origin: THREE.Vector3, tintHex = 0x7ef9ff) => {
    const slot = shockwaves[shockwaveCursor];
    shockwaveCursor = (shockwaveCursor + 1) % shockwaves.length;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.56;
    slot.ring.position.set(origin.x, origin.y + 0.09, origin.z);
    slot.ring.scale.setScalar(0.5);
    slot.ring.visible = true;
    slot.ringMat.uniforms.uColor.value.setHex(tintHex);

    slot.dome.position.set(origin.x, origin.y + 0.02, origin.z);
    slot.dome.scale.set(0.5, 0.35, 0.5);
    slot.dome.visible = true;
    slot.domeMat.color.setHex(tintHex);

    impactLight.position.set(origin.x, origin.y + 0.85, origin.z);
    impactLight.color.setHex(tintHex);
    impactLightFlash = sparkScaleFactor < 0.6 ? 0.95 : 1.6;
    sparkMat.color.setHex(tintHex);

    // Radial ground-impact spark eruption
    const radialSparks = Math.max(10, Math.round(34 * sparkScaleFactor));
    for (let i = 0; i < radialSparks; i++) {
      if (sparks.length >= activeMaxSparks) sparks.shift();
      const ang = (i / radialSparks) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 3.8 + Math.random() * 5.2;
      sparks.push({
        x: origin.x + Math.cos(ang) * 0.4,
        y: origin.y + 0.16,
        z: origin.z + Math.sin(ang) * 0.4,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * 4.4,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.32,
      });
    }
    hasUploadedEmptySparks = false;
  };

  const surfaceHeightAt = (x: number, z: number, currentFootY = 999): number => {
    let h = groundHeightAt(x, z);
    const maxStepUp = 0.74;
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.topY > currentFootY + maxStepUp) continue;
      if (p.kind === 'cylinder') {
        const dx = x - p.x;
        const dz = z - p.z;
        const r = p.radius ?? 0;
        if (dx * dx + dz * dz <= r * r && p.topY > h) {
          h = p.topY;
        }
      } else {
        const dx = x - p.x;
        const dz = z - p.z;
        const cosY = p.cosYaw ?? 1;
        const sinY = p.sinYaw ?? 0;
        const localX = dx * cosY - dz * sinY;
        const localZ = dx * sinY + dz * cosY;
        if (Math.abs(localX) <= (p.halfW ?? 0) && Math.abs(localZ) <= (p.halfD ?? 0) && p.topY > h) {
          h = p.topY;
        }
      }
    }
    return h;
  };

  const setAtmosphere = (mode: 'day' | 'twilight') => {
    if (mode === 'day') {
      skyUniforms.uTopColor.value.set('#255b8a');
      skyUniforms.uHorizonColor.value.set('#bfe3d5');
      skyUniforms.uBottomColor.value.set('#324d43');
      cloudUniforms.uTopColor.value.set('#ffffff');
      cloudUniforms.uShadowColor.value.set('#9ec0d8');
      cloudUniforms.uOpacity.value = isSoftwareGl ? 0.82 : 0.88;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set('#b7dcd0');
        scene.fog.density = 0.0046;
      }
      ffMat.opacity = 0.72;
    } else {
      skyUniforms.uTopColor.value.set('#0b1633');
      skyUniforms.uHorizonColor.value.set('#2a4e6e');
      skyUniforms.uBottomColor.value.set('#122026');
      cloudUniforms.uTopColor.value.set('#93b4dc');
      cloudUniforms.uShadowColor.value.set('#273957');
      cloudUniforms.uOpacity.value = isSoftwareGl ? 0.72 : 0.78;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set('#1e3a52');
        scene.fog.density = 0.0054;
      }
      ffMat.opacity = 1.0;
    }
  };

  let sceneryClock = 0;
  let activeFireflyCount = fireflyCount;

  const setQuality = (quality: QualityLevel) => {
    const shadowsEnabled = !isSoftwareGl;
    if (quality === 'low') {
      activeMaxSparks = 42;
      sparkScaleFactor = 0.45;
      trunkInst.castShadow = false;
      boughInst.castShadow = false;
      leafInst.castShadow = false;
      bushInst.castShadow = false;
      rockInst.castShadow = false;
      fireflies.visible = false;
      activeFireflyCount = 0;
    } else if (quality === 'medium') {
      activeMaxSparks = 76;
      sparkScaleFactor = 0.72;
      trunkInst.castShadow = shadowsEnabled;
      boughInst.castShadow = shadowsEnabled;
      leafInst.castShadow = false; // Alpha-cutout shadow map skip boosts FPS markedly
      bushInst.castShadow = false;
      rockInst.castShadow = shadowsEnabled;
      fireflies.visible = true;
      activeFireflyCount = 120;
      ffGeo.setDrawRange(0, activeFireflyCount);
    } else {
      activeMaxSparks = maxSparks;
      sparkScaleFactor = 1.0;
      trunkInst.castShadow = shadowsEnabled;
      boughInst.castShadow = shadowsEnabled;
      leafInst.castShadow = shadowsEnabled;
      bushInst.castShadow = shadowsEnabled;
      rockInst.castShadow = shadowsEnabled;
      fireflies.visible = true;
      activeFireflyCount = fireflyCount;
      ffGeo.setDrawRange(0, fireflyCount);
    }
    if (sparks.length > activeMaxSparks) {
      sparks.splice(0, sparks.length - activeMaxSparks);
    }
  };

  const update = (dt: number, _elapsed: number, freezeScenery = false) => {
    if (!freezeScenery) {
      sceneryClock += dt;
    }

    uLeafWindTime.value = sceneryClock;
    cloudUniforms.uCloudTime.value = sceneryClock;

    if (impactLightFlash > 0) {
      impactLightFlash = Math.max(0, impactLightFlash - dt * 5.2);
      impactLight.intensity = impactLightFlash * impactLightFlash * 10.5;
    }

    if (!freezeScenery) {
      // Gentle floating bob of the Sky Castle
      castleRoot.position.y = castleBasePos.y + Math.sin(sceneryClock * 0.55) * 1.15;
      haloRing1.rotation.z = sceneryClock * 0.24;
      haloRing2.rotation.z = -sceneryClock * 0.38;
      coreCrystal.rotation.y = sceneryClock * 0.5;

      for (let i = 0; i < orbitRocks.length; i++) {
        const r = orbitRocks[i];
        const ang = r.phase + sceneryClock * r.speed;
        r.mesh.position.set(
          Math.cos(ang) * r.radius,
          r.yOff + Math.sin(sceneryClock * 1.1 + r.phase) * 0.9,
          Math.sin(ang) * r.radius,
        );
        r.mesh.rotation.y += dt * 0.4;
      }

      // Drift clouds gently
      for (let i = 0; i < cloudClusters.length; i++) {
        const c = cloudClusters[i];
        c.group.position.x = ((c.baseX + sceneryClock * c.speed + 120) % 240) - 120;
      }

      // Float fireflies when visible
      if (fireflies.visible && activeFireflyCount > 0) {
        const posAttr = ffGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < activeFireflyCount; i++) {
          const ph = ffPhases[i];
          posAttr.setY(i, ffBaseY[i] + Math.sin(sceneryClock * 1.4 + ph) * 0.45);
        }
        posAttr.needsUpdate = true;
      }
    }

    // Animate interactive crystals (ambient hover pauses if freezeScenery; hit flash & spring always run!)
    for (let i = 0; i < crystals.length; i++) {
      const cr = crystals[i];
      if (!freezeScenery || cr.hitFlash > 0) {
        cr.crystalMesh.rotation.y += dt * ((freezeScenery ? 0 : 1.1) + cr.hitFlash * 8.0);
      }
      if (!freezeScenery) {
        cr.crystalMesh.position.y = cr.baseY + Math.sin(sceneryClock * 2.2 + cr.position.x) * 0.14;
      }
      if (cr.hitFlash > 0) {
        cr.hitFlash = Math.max(0, cr.hitFlash - dt * 2.8);
        const mat = cr.crystalMesh.material as THREE.MeshPhysicalMaterial;
        mat.emissiveIntensity = 0.95 + cr.hitFlash * 2.8;
        cr.crystalMesh.scale.setScalar(1 + cr.hitFlash * 0.24);
        if (cr.light) cr.light.intensity = 3.2 + cr.hitFlash * 7.5;
      }
      if (Math.abs(cr.hitVelocity) > 0.001 || Math.abs(cr.crystalMesh.rotation.z) > 0.001) {
        const springForce = -110 * cr.crystalMesh.rotation.z - 8 * cr.hitVelocity;
        cr.hitVelocity += springForce * dt;
        cr.crystalMesh.rotation.z += cr.hitVelocity * dt;
      }
    }

    // Update shockwaves
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      if (!sw.active) continue;
      sw.life += dt;
      const t = Math.min(1, sw.life / sw.maxLife);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const ringRadius = 0.65 + easeOut * 4.9;
      sw.ring.scale.setScalar(ringRadius);
      sw.ringMat.uniforms.uProgress.value = t;
      sw.ringMat.uniforms.uOpacity.value = (1 - t) * (1 - t) * 1.15;

      const domeScaleXZ = 0.55 + easeOut * 3.1;
      const domeScaleY = (0.45 + easeOut * 1.35) * (1 - t * 0.45);
      sw.dome.scale.set(domeScaleXZ, domeScaleY, domeScaleXZ);
      sw.domeMat.opacity = Math.max(0, (1 - t) * (1 - t) * 0.42);

      if (t >= 1) {
        sw.active = false;
        sw.ring.visible = false;
        sw.dome.visible = false;
      }
    }

    // Update punch sparks & upload only when sparks are active or transitioning cleanly to empty
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      sp.vy -= 5.5 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
    }

    if (sparks.length > 0 || !hasUploadedEmptySparks) {
      for (let i = 0; i < maxSparks; i++) {
        if (i < sparks.length) {
          sparkPosArray[i * 3] = sparks[i].x;
          sparkPosArray[i * 3 + 1] = sparks[i].y;
          sparkPosArray[i * 3 + 2] = sparks[i].z;
        } else {
          sparkPosArray[i * 3] = 0;
          sparkPosArray[i * 3 + 1] = -999;
          sparkPosArray[i * 3 + 2] = 0;
        }
      }
      (sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      hasUploadedEmptySparks = sparks.length === 0;
    }
  };

  return {
    colliders,
    crystals,
    skyMaterial,
    surfaceHeightAt,
    spawnPunchSparks,
    spawnSlamShockwave,
    update,
    setQuality,
    setAtmosphere,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
