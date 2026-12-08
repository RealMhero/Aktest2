import * as THREE from 'three';
import {
  MONSTER_TIER_STATS,
  type MonsterKind,
  type MonsterTierStats,
} from './progression';
import { groundHeightAt, PLAYABLE_RADIUS } from './terrain';
import type { ProceduralTexturePack } from './textures';
import type { WorldCollider } from './world';

export type { MonsterKind };
export type MonsterAIState = 'patrol' | 'chase' | 'windup' | 'attack' | 'hitstun' | 'dead';

export interface MonsterAttackEvent {
  origin: THREE.Vector3;
  atk: number;
  level: number;
  attackMult: number;
  isBossSlam?: boolean;
}

function createLatheLimb(profile: Array<[number, number]>, segments = 12): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

const _toPlayer = new THREE.Vector3();
const _toHome = new THREE.Vector3();

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const levelLabelTexCache = new Map<string, THREE.CanvasTexture>();

function getSharedLevelLabelTexture(level: number, isBoss: boolean): THREE.CanvasTexture {
  const key = `${isBoss ? 'boss' : 'mob'}_${level}`;
  const cached = levelLabelTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = isBoss ? 'rgba(69, 10, 10, 0.92)' : 'rgba(15, 18, 28, 0.88)';
  ctx.strokeStyle = isBoss ? '#fbbf24' : level >= 5 ? '#f87171' : '#fcd34d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 28px Cinzel, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isBoss ? '#fde68a' : level >= 5 ? '#fca5a5' : '#fef3c7';
  ctx.fillText(isBoss ? `BOSS Lv.${level}` : `Lv.${level}`, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  levelLabelTexCache.set(key, tex);
  return tex;
}

function buildMonsterCrescentGeo(
  innerR: number,
  outerR: number,
  arcSpan: number,
  arcSegs = 40,
  radSegs = 6,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= arcSegs; i++) {
    const u = i / arcSegs;
    const angle = Math.PI * 0.5 - arcSpan * 0.5 + u * arcSpan;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const belly = Math.pow(Math.sin(u * Math.PI), 0.48);
    const rOut = innerR + (outerR - innerR) * (0.14 + 0.86 * belly);

    for (let j = 0; j <= radSegs; j++) {
      const v = j / radSegs;
      const r = THREE.MathUtils.lerp(innerR, rOut, v);
      const camber = Math.sin(u * Math.PI) * 0.07 * (v - 0.5);
      positions.push(cosA * r, sinA * r, camber);
      uvs.push(u, v);
    }
  }

  const stride = radSegs + 1;
  for (let i = 0; i < arcSegs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createMonsterSwipeShaderMaterial(coreHex: [number, number, number], edgeHex: [number, number, number]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex[0], coreHex[1], coreHex[2]) },
      uEdgeColor: { value: new THREE.Color(edgeHex[0], edgeHex[1], edgeHex[2]) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform float uOpacity;
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uEdgeColor;
      varying vec2 vUv;

      void main() {
        if (uOpacity <= 0.002) discard;

        float head = mix(-0.14, 1.38, uProgress);
        float behind = head - vUv.x;
        float leadMask = smoothstep(-0.05, 0.11, behind);
        float tailMask = 1.0 - smoothstep(0.06, 0.68, behind);
        float sweepMask = leadMask * tailMask;

        float endFade = pow(clamp(sin(vUv.x * 3.14159265), 0.0, 1.0), 0.42);
        float outerFeather = smoothstep(1.0, 0.60, vUv.y);
        float innerFeather = smoothstep(0.0, 0.52, vUv.y);
        float radialProfile = pow(clamp(outerFeather * innerFeather * 2.35, 0.0, 1.0), 1.45);

        float claw1 = exp(-pow((vUv.y - 0.50) * 8.2, 2.0));
        float claw2 = exp(-pow((vUv.y - 0.67) * 8.6, 2.0));
        float claw3 = exp(-pow((vUv.y - 0.82) * 9.5, 2.0));
        float clawBands = claw1 * 0.65 + claw2 * 0.92 + claw3 * 0.80;

        float smoke1 = 0.5 + 0.5 * sin(vUv.y * 19.0 - vUv.x * 8.0 + uTime * 15.0);
        float smoke2 = 0.5 + 0.5 * sin(vUv.y * 31.0 + vUv.x * 13.0 - uTime * 21.0);
        float wisp = mix(0.55, 1.15, smoke1 * 0.6 + smoke2 * 0.4);
        float tailDissolve = smoothstep(0.0, 0.58, tailMask + (smoke1 - 0.45) * 0.36);

        float alpha = clamp(
          sweepMask * endFade * (radialProfile * 0.48 + radialProfile * clawBands * 0.85) * wisp * tailDissolve * uOpacity * 1.25,
          0.0,
          1.0
        );
        vec3 col = mix(uEdgeColor, uCoreColor, clamp(clawBands * 0.72 + leadMask * (1.0 - tailMask) * 0.25, 0.0, 1.0));
        col *= 0.82 + clawBands * 0.55;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export class DemonMonster {
  public readonly kind: MonsterKind;
  public readonly stats: MonsterTierStats;
  public readonly level: number;
  public readonly name: string;
  public readonly atk: number;
  public readonly def: number;
  public readonly xpReward: number;
  public readonly isBoss: boolean;
  public readonly hitReach: number;

  public readonly group: THREE.Group;
  public readonly homePos: THREE.Vector3;
  public readonly position: THREE.Vector3;
  public yaw = 0;

  public maxHp: number;
  public hp: number;
  public state: MonsterAIState = 'patrol';
  public autoRespawn = true;

  // Articulated rig nodes
  private pelvis: THREE.Group;
  private waist: THREE.Group;
  private chest: THREE.Group;
  private head: THREE.Group;
  private leftShoulder: THREE.Group;
  private leftElbow: THREE.Group;
  private rightShoulder: THREE.Group;
  private rightElbow: THREE.Group;
  private leftHip: THREE.Group;
  private leftKnee: THREE.Group;
  private rightHip: THREE.Group;
  private rightKnee: THREE.Group;
  private leftWing: THREE.Group;
  private rightWing: THREE.Group;
  private tail1: THREE.Group;
  private tail2: THREE.Group;
  private tail3: THREE.Group;
  private swipeArcMesh: THREE.Mesh;
  private swipeMat: THREE.ShaderMaterial;
  private attackLight: THREE.PointLight;
  private attackLightIntensity = 0;
  private leftClawGlow: THREE.Sprite;
  private rightClawGlow: THREE.Sprite;
  private hpBarGroup: THREE.Group;
  private hpBarFill: THREE.Mesh;
  private bossCoreMat: THREE.MeshStandardMaterial | null = null;

  // Animation & AI timers
  private gaitPhase = Math.random() * Math.PI * 2;
  private animTime = Math.random() * 10;
  private patrolAngle = Math.random() * Math.PI * 2;
  private patrolTimer = 1.5 + Math.random() * 2;
  private stateTimer = 0;
  private attackCooldown = 0;
  private attackSwingHand: 'left' | 'right' = 'right';
  private attackCount = 0;
  private bossSlamMode = false;
  private attackHitFired = false;
  private hitFlash = 0;
  private knockbackVel = new THREE.Vector3();
  private skinMat: THREE.MeshStandardMaterial;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    spawnX: number,
    spawnZ: number,
    textures: ProceduralTexturePack,
    kind: MonsterKind = 'lv5',
  ) {
    this.kind = kind;
    this.stats = MONSTER_TIER_STATS[kind];
    this.level = this.stats.level;
    this.name = this.stats.name;
    this.atk = this.stats.atk;
    this.def = this.stats.def;
    this.xpReward = this.stats.xpReward;
    this.maxHp = this.stats.maxHp;
    this.hp = this.stats.maxHp;
    this.isBoss = kind === 'boss_lv10';
    this.hitReach = this.stats.hitReach;
    this.autoRespawn = !this.isBoss;

    this.group = new THREE.Group();
    this.group.name = this.isBoss ? 'AbyssalBossLv10' : kind === 'lv3' ? 'GryphonMonsterLv3' : 'DemonGargoyleLv5';

    const gy = groundHeightAt(spawnX, spawnZ);
    this.homePos = new THREE.Vector3(spawnX, gy, spawnZ);
    this.position = new THREE.Vector3(spawnX, gy, spawnZ);
    this.yaw = this.isBoss ? 0 : Math.random() * Math.PI * 2;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    // Tier-specific PBR materials
    if (kind === 'lv3') {
      this.skinMat = new THREE.MeshStandardMaterial({
        map: textures.gryphonFur,
        color: 0xd9b382,
        roughness: 0.68,
        metalness: 0.04,
        emissive: 0x000000,
      });
    } else if (this.isBoss) {
      this.skinMat = new THREE.MeshStandardMaterial({
        map: textures.bossSkin,
        color: 0x564e66,
        roughness: 0.56,
        metalness: 0.14,
        emissive: 0x000000,
      });
    } else {
      this.skinMat = new THREE.MeshStandardMaterial({
        map: textures.demonSkin,
        color: 0xa65054,
        roughness: 0.64,
        metalness: 0.06,
        emissive: 0x000000,
      });
    }

    const faceMat = new THREE.MeshStandardMaterial({
      map: kind === 'lv3' ? textures.gryphonFace : this.isBoss ? textures.bossSkullFace : textures.demonFace,
      roughness: this.isBoss ? 0.48 : 0.56,
      metalness: 0.06,
    });

    const hornMat = new THREE.MeshStandardMaterial({
      color: kind === 'lv3' ? 0x4b3f35 : this.isBoss ? 0x8f8270 : 0x5c4c3a,
      roughness: 0.68,
      metalness: 0.12,
    });

    const spikeMat = new THREE.MeshStandardMaterial({
      color: this.isBoss ? 0xd9ceb8 : kind === 'lv3' ? 0xd8c39b : 0xbda27a,
      roughness: 0.48,
      metalness: 0.08,
    });

    const clawMat = new THREE.MeshStandardMaterial({
      color: kind === 'lv3' ? 0x2f251b : 0x1d171c,
      roughness: 0.34,
      metalness: 0.28,
    });

    const wingMembraneMat = new THREE.MeshStandardMaterial({
      map: kind === 'lv3' ? textures.gryphonWing : this.isBoss ? textures.bossWing : textures.demonWing,
      color: kind === 'lv3' ? 0xd2ac78 : this.isBoss ? 0x99423e : 0xb56d65,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const armorPlateMat = new THREE.MeshStandardMaterial({
      map: this.isBoss ? textures.bossArmor : textures.armorSteel,
      color: this.isBoss ? 0x3b3d4a : kind === 'lv3' ? 0x7c5a3a : 0x5c422c,
      roughness: this.isBoss ? 0.36 : 0.68,
      metalness: this.isBoss ? 0.76 : 0.25,
    });

    const leatherMat = new THREE.MeshStandardMaterial({
      color: kind === 'lv3' ? 0x62452b : this.isBoss ? 0x3d2a22 : 0x5c422c,
      roughness: 0.82,
      metalness: 0.08,
    });

    const trimMetalMat = new THREE.MeshStandardMaterial({
      color: kind === 'lv3' ? 0xd4a44a : this.isBoss ? 0x9ca3af : 0x8a929c,
      roughness: 0.32,
      metalness: 0.84,
    });

    this.swipeMat = createMonsterSwipeShaderMaterial(
      kind === 'lv3' ? [1.35, 1.18, 0.56] : this.isBoss ? [1.85, 0.52, 0.22] : [1.45, 0.76, 0.30],
      kind === 'lv3' ? [0.22, 0.76, 1.05] : this.isBoss ? [1.15, 0.08, 0.14] : [0.86, 0.16, 0.06],
    );

    this.disposables.push(
      this.skinMat,
      faceMat,
      hornMat,
      spikeMat,
      clawMat,
      wingMembraneMat,
      armorPlateMat,
      leatherMat,
      trimMetalMat,
      this.swipeMat,
    );

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };

    // Scale according to tier (Lv3 = 1.06, Lv5 = 1.18, Boss Lv10 = 2.45)
    const scaleRoot = new THREE.Group();
    scaleRoot.scale.setScalar(this.stats.scale);
    this.group.add(scaleRoot);

    // Contact shadow disc
    const shadowSize = this.isBoss ? 3.2 : 1.45;
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(shadowSize, shadowSize));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: this.isBoss ? 0.68 : 0.52,
    });
    this.disposables.push(shadowMat);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.03;
    this.group.add(shadow);

    // Pelvis + Belt + Buckle + Skirt / Loincloth
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.94, 0);
    scaleRoot.add(this.pelvis);

    const pelvisGeo = trackGeo(
      createLatheLimb([
        [0.02, -0.09],
        [0.148, -0.04],
        [0.165, 0.04],
        [0.145, 0.14],
      ], 14),
    );
    pelvisGeo.scale(1.1, 1, 0.78);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, this.skinMat);
    pelvisMesh.castShadow = this.isBoss;
    this.pelvis.add(pelvisMesh);

    const belt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.178, 0.085, 14)), leatherMat);
    belt.scale.set(1.12, 1, 0.82);
    belt.position.y = 0.1;
    this.pelvis.add(belt);

    const buckle = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.028, this.isBoss ? 6 : 8)),
      trimMetalMat,
    );
    buckle.rotation.x = Math.PI * 0.5;
    buckle.position.set(0, 0.1, 0.144);
    this.pelvis.add(buckle);

    // Skirt / Tassets matching each monster sheet
    if (kind === 'lv3') {
      // 3289.png layered bronze-trimmed leather warrior pteruges skirt
      for (let sIdx = -3; sIdx <= 3; sIdx++) {
        const stripLen = 0.30 + (Math.abs(sIdx) <= 1 ? 0.06 : 0);
        const plate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, stripLen, 0.022)), armorPlateMat);
        const ang = sIdx * 0.42;
        plate.position.set(Math.sin(ang) * 0.165, 0.04 - stripLen * 0.45, Math.cos(ang) * 0.13);
        plate.rotation.y = ang;
        plate.rotation.x = -0.14;
        this.pelvis.add(plate);
      }
    } else if (this.isBoss) {
      // 3290.png steel hip faulds + tattered leather apron + chain accent
      for (let sIdx = -2; sIdx <= 2; sIdx++) {
        const stripLen = 0.34 + (sIdx === 0 ? 0.14 : 0.04);
        const mat = Math.abs(sIdx) >= 2 ? armorPlateMat : leatherMat;
        const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.086, stripLen, 0.026)), mat);
        const ang = sIdx * 0.45;
        strip.position.set(Math.sin(ang) * 0.168, 0.04 - stripLen * 0.46, Math.cos(ang) * 0.135);
        strip.rotation.y = ang;
        strip.rotation.x = -0.12;
        this.pelvis.add(strip);
      }
    } else {
      for (let sIdx = -2; sIdx <= 2; sIdx++) {
        const stripLen = 0.28 + (sIdx === 0 ? 0.12 : Math.abs(sIdx) === 1 ? 0.05 : 0);
        const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, stripLen, 0.018)), leatherMat);
        const ang = sIdx * 0.36;
        strip.position.set(Math.sin(ang) * 0.155, 0.05 - stripLen * 0.48, Math.cos(ang) * 0.125);
        strip.rotation.y = ang;
        strip.rotation.x = -0.08;
        this.pelvis.add(strip);
      }
    }

    // 3-Segment Articulated Tail
    const spikeGeo = trackGeo(new THREE.ConeGeometry(0.016, 0.072, 6));
    this.tail1 = new THREE.Group();
    this.tail1.position.set(0, 0.04, -0.11);
    this.pelvis.add(this.tail1);
    const t1Mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.055, 0.38, 8)), this.skinMat);
    t1Mesh.rotation.x = -Math.PI * 0.42;
    t1Mesh.position.set(0, -0.04, -0.18);
    this.tail1.add(t1Mesh);

    this.tail2 = new THREE.Group();
    this.tail2.position.set(0, -0.09, -0.35);
    this.tail1.add(this.tail2);
    const t2Mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.04, 0.40, 8)), this.skinMat);
    t2Mesh.rotation.x = -Math.PI * 0.48;
    t2Mesh.position.set(0, 0.02, -0.19);
    this.tail2.add(t2Mesh);

    this.tail3 = new THREE.Group();
    this.tail3.position.set(0, 0.03, -0.38);
    this.tail2.add(this.tail3);
    const t3Mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.026, 0.36, 8)), this.skinMat);
    t3Mesh.rotation.x = -Math.PI * 0.45;
    t3Mesh.position.set(0, 0.04, -0.17);

    if (kind === 'lv3') {
      // Lion-griffin dark tufted tail plume
      const plume = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.055, 0.18, 7)), hornMat);
      plume.rotation.x = Math.PI * 0.55;
      plume.position.set(0, 0.07, -0.37);
      this.tail3.add(t3Mesh, plume);
    } else {
      const tailTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.048, 0.15, 4)), this.isBoss ? armorPlateMat : hornMat);
      tailTip.scale.set(1.2, 1, 0.45);
      tailTip.rotation.x = -Math.PI * 0.45;
      tailTip.position.set(0, 0.07, -0.36);
      this.tail3.add(t3Mesh, tailTip);

      for (let sp = 0; sp < (this.isBoss ? 4 : 3); sp++) {
        const ts = new THREE.Mesh(spikeGeo, this.isBoss ? spikeMat : spikeMat);
        ts.position.set(0, 0.045, -0.07 - sp * 0.095);
        ts.rotation.x = -0.35;
        this.tail2.add(ts);
      }
    }

    // Waist & Muscular Chest
    this.waist = new THREE.Group();
    this.waist.position.set(0, 0.14, 0);
    this.pelvis.add(this.waist);

    const abGeo = trackGeo(
      createLatheLimb([
        [0.136, 0.0],
        [0.144, 0.08],
        [0.158, 0.16],
        [0.168, 0.21],
      ], 14),
    );
    abGeo.scale(1.08, 1, 0.76);
    const abMesh = new THREE.Mesh(abGeo, this.skinMat);
    this.waist.add(abMesh);

    this.chest = new THREE.Group();
    this.chest.position.set(0, 0.20, 0);
    this.waist.add(this.chest);

    const chestGeo = trackGeo(
      createLatheLimb([
        [0.162, 0.0],
        [0.198, 0.10],
        [0.218, 0.20],
        [0.195, 0.27],
        [0.095, 0.31],
        [0.068, 0.32],
      ], 16),
    );
    chestGeo.scale(1.18, 1, 0.78);
    const chestMesh = new THREE.Mesh(chestGeo, this.skinMat);
    chestMesh.castShadow = true;
    this.chest.add(chestMesh);

    if (kind === 'lv3') {
      // 3289.png Feathered Eagle Collar Mantle + Twin Steel Brooch Clasps
      const mantleGeo = trackGeo(new THREE.ConeGeometry(0.245, 0.23, 12, 1, true));
      mantleGeo.scale(1.22, 1, 0.86);
      const mantle = new THREE.Mesh(mantleGeo, wingMembraneMat);
      mantle.position.set(0, 0.245, 0);
      this.chest.add(mantle);

      const broochGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 12));
      broochGeo.rotateX(Math.PI * 0.5);
      for (const side of [-1, 1]) {
        const brooch = new THREE.Mesh(broochGeo, trimMetalMat);
        brooch.position.set(side * 0.175, 0.235, 0.13);
        this.chest.add(brooch);
      }
    } else if (this.isBoss) {
      // 3290.png Glowing Molten Furnace Heart Core + Exposed Bone Ribcage Armor + Dorsal Spine
      this.bossCoreMat = new THREE.MeshStandardMaterial({
        color: 0xffaa33,
        emissive: 0xff5a14,
        emissiveIntensity: 2.2,
        roughness: 0.25,
      });
      this.disposables.push(this.bossCoreMat);
      const coreOrb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.088, 14, 12)), this.bossCoreMat);
      coreOrb.scale.set(1.05, 1.35, 0.65);
      coreOrb.position.set(0, 0.08, 0.128);
      this.chest.add(coreOrb);

      // Central sternum bone plate + 4 pairs of curved bone ribs wrapping the chest
      const sternum = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.24, 0.045)), spikeMat);
      sternum.position.set(0, 0.16, 0.162);
      this.chest.add(sternum);

      for (let r = 0; r < 4; r++) {
        const ry = 0.065 + r * 0.056;
        const ribR = 0.172 + (r === 2 ? 0.022 : r === 1 ? 0.015 : 0);
        const ribGeo = trackGeo(new THREE.TorusGeometry(ribR, 0.016, 6, 14, Math.PI * 0.85));
        const rib = new THREE.Mesh(ribGeo, spikeMat);
        rib.rotation.x = Math.PI * 0.5;
        rib.rotation.z = -Math.PI * 0.42;
        rib.position.set(0, ry, 0.015);
        rib.scale.set(1.18, 0.78, 1);
        this.chest.add(rib);
      }

      // Dorsal bone spine down back
      for (let sp = 0; sp < 5; sp++) {
        const ds = new THREE.Mesh(spikeGeo, spikeMat);
        ds.position.set(0, 0.02 + sp * 0.065, -0.17);
        ds.rotation.x = -1.2;
        this.chest.add(ds);
      }
    } else {
      // Lv.5 Demon pecs & collarbone bone spikes
      const pecGeo = trackGeo(new THREE.SphereGeometry(0.092, 10, 8));
      pecGeo.scale(1.08, 0.85, 0.6);
      for (const side of [-1, 1]) {
        const pec = new THREE.Mesh(pecGeo, this.skinMat);
        pec.position.set(side * 0.09, 0.155, 0.105);
        pec.rotation.y = side * -0.18;
        this.chest.add(pec);

        for (let k = 0; k < 2; k++) {
          const sp = new THREE.Mesh(spikeGeo, spikeMat);
          sp.position.set(side * (0.12 + k * 0.055), 0.295 - k * 0.02, 0.02);
          sp.rotation.z = side * (-0.35 - k * 0.22);
          this.chest.add(sp);
        }
      }
    }

    // Articulated Wings
    const buildWing = (side: -1 | 1) => {
      const wingRoot = new THREE.Group();
      wingRoot.position.set(side * 0.11, 0.23, -0.12);
      this.chest.add(wingRoot);

      if (kind === 'lv3') {
        // Feathered Gryphon Angel Wing (golden-brown layered feathers)
        const wingBone = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.026, 0.58, 7)), this.skinMat);
        wingBone.rotation.z = side * -1.12;
        wingBone.position.set(side * 0.25, 0.16, -0.04);
        wingRoot.add(wingBone);

        const wShape = new THREE.Shape();
        wShape.moveTo(0, 0.02);
        wShape.quadraticCurveTo(0.42, 0.42, 0.94, 0.24);
        wShape.lineTo(0.76, -0.14);
        wShape.quadraticCurveTo(0.55, -0.34, 0.34, -0.44);
        wShape.quadraticCurveTo(0.14, -0.38, 0.03, -0.24);
        wShape.closePath();

        const wGeo = trackGeo(new THREE.ShapeGeometry(wShape, 8));
        const wMesh = new THREE.Mesh(wGeo, wingMembraneMat);
        wMesh.scale.x = side;
        wMesh.position.set(0, 0.04, -0.05);
        wMesh.rotation.y = side * 0.32;
        wMesh.castShadow = true;
        wingRoot.add(wMesh);
      } else {
        // Demon / Boss Bat Wing with scalloped membrane & wing thumb spur
        const strut1 = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.58, 7)),
          this.isBoss ? armorPlateMat : this.skinMat,
        );
        strut1.rotation.z = side * -1.05;
        strut1.position.set(side * 0.24, 0.18, -0.04);
        wingRoot.add(strut1);

        const wingThumb = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.016, 0.085, 6)), clawMat);
        wingThumb.position.set(side * 0.49, 0.34, -0.05);
        wingThumb.rotation.z = side * -0.35;
        wingRoot.add(wingThumb);

        const wShape = new THREE.Shape();
        wShape.moveTo(0, 0);
        wShape.lineTo(0.48, 0.34);
        wShape.lineTo(0.92, 0.16);
        wShape.quadraticCurveTo(0.72, -0.14, 0.56, -0.38);
        wShape.quadraticCurveTo(0.42, -0.18, 0.28, -0.40);
        wShape.quadraticCurveTo(0.16, -0.20, 0.04, -0.34);
        wShape.closePath();

        const wGeo = trackGeo(new THREE.ShapeGeometry(wShape, 8));
        const wMesh = new THREE.Mesh(wGeo, wingMembraneMat);
        wMesh.scale.x = side;
        wMesh.position.set(0, 0.02, -0.05);
        wMesh.rotation.y = side * 0.28;
        wMesh.castShadow = this.isBoss;
        wingRoot.add(wMesh);
      }
      return wingRoot;
    };

    this.leftWing = buildWing(-1);
    this.rightWing = buildWing(1);

    // Neck & Tier-Distinct Head (Eagle Beak vs Demon Skull vs 4-Horned Bone Skull)
    const neck = new THREE.Group();
    neck.position.set(0, 0.315, 0.01);
    this.chest.add(neck);
    const neckMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.072, 0.10, 10)), this.skinMat);
    neckMesh.position.y = 0.04;
    neck.add(neckMesh);

    this.head = new THREE.Group();
    this.head.position.set(0, 0.095, 0.015);
    neck.add(this.head);

    const skullGeo = trackGeo(new THREE.SphereGeometry(0.118, 18, 16));
    skullGeo.rotateY(-Math.PI / 2);
    skullGeo.scale(0.90, 1.12, 1.02);
    const skullMesh = new THREE.Mesh(skullGeo, faceMat);
    skullMesh.position.y = 0.105;
    skullMesh.castShadow = true;
    this.head.add(skullMesh);

    if (kind === 'lv3') {
      // Sculpted hooked Eagle Beak + Swept Feathered Ear Tufts + Curved Ram Horns
      const upperBeak = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.036, 0.115, 6)), clawMat);
      upperBeak.rotation.x = Math.PI * 0.56;
      upperBeak.position.set(0, 0.085, 0.145);
      const hookTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.018, 0.048, 5)), clawMat);
      hookTip.rotation.x = Math.PI * 0.92;
      hookTip.position.set(0, 0.058, 0.195);
      this.head.add(upperBeak, hookTip);

      const tuftGeo = trackGeo(new THREE.ConeGeometry(0.032, 0.14, 6));
      for (const side of [-1, 1]) {
        const tuft = new THREE.Mesh(tuftGeo, wingMembraneMat);
        tuft.position.set(side * 0.125, 0.148, -0.02);
        tuft.rotation.z = side * -0.95;
        tuft.rotation.x = -0.35;
        this.head.add(tuft);

        const hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.055, 0.195, 0.015),
          new THREE.Vector3(side * 0.095, 0.275, -0.01),
          new THREE.Vector3(side * 0.088, 0.375, 0.025),
        ]);
        const hGeo = trackGeo(new THREE.TubeGeometry(hornCurve, 10, 0.018, 6, false));
        const hMesh = new THREE.Mesh(hGeo, hornMat);
        this.head.add(hMesh);
      }
    } else {
      // Bat ears (Lv5) or armored skull cheek horns (Boss Lv10)
      if (!this.isBoss) {
        const earGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.125, 6));
        for (const side of [-1, 1]) {
          const ear = new THREE.Mesh(earGeo, this.skinMat);
          ear.position.set(side * 0.125, 0.145, -0.015);
          ear.rotation.z = side * -1.05;
          ear.rotation.y = side * -0.25;
          this.head.add(ear);
        }
      }

      // Main Curved Ribbed Horns
      for (const side of [-1, 1]) {
        const hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.072, 0.185, 0.015),
          new THREE.Vector3(side * (this.isBoss ? 0.18 : 0.155), this.isBoss ? 0.265 : 0.255, 0.01),
          new THREE.Vector3(side * (this.isBoss ? 0.22 : 0.178), this.isBoss ? 0.39 : 0.365, -0.02),
          new THREE.Vector3(side * (this.isBoss ? 0.14 : 0.125), this.isBoss ? 0.50 : 0.455, 0.035),
        ]);
        const hornGeo = trackGeo(new THREE.TubeGeometry(hornCurve, 12, this.isBoss ? 0.032 : 0.026, 7, false));
        const hPos = hornGeo.attributes.position;
        for (let i = 0; i < hPos.count; i++) {
          const py = hPos.getY(i);
          const t = THREE.MathUtils.clamp((py - 0.185) / 0.30, 0, 1);
          const center = hornCurve.getPoint(t);
          const shrink = 1 - t * 0.82;
          hPos.setXYZ(
            i,
            center.x + (hPos.getX(i) - center.x) * shrink,
            center.y + (hPos.getY(i) - center.y) * shrink,
            center.z + (hPos.getZ(i) - center.z) * shrink,
          );
        }
        hornGeo.computeVertexNormals();
        const hornMesh = new THREE.Mesh(hornGeo, hornMat);
        hornMesh.castShadow = this.isBoss;
        this.head.add(hornMesh);

        // Extra pair of inner crown horns for Boss Lv.10 (matching 4 horns on 3290.png)
        if (this.isBoss) {
          const innerHorn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.022, 0.16, 6)), hornMat);
          innerHorn.position.set(side * 0.052, 0.245, 0.025);
          innerHorn.rotation.z = side * -0.18;
          this.head.add(innerHorn);
        }
      }
    }

    // Articulated Arms, Pauldrons & Weapons
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.252, 0.245, 0);
      this.chest.add(shoulder);

      if (this.isBoss) {
        // Spiked dark steel pauldron
        const pauldron = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.098, 12, 10)), armorPlateMat);
        pauldron.scale.set(1.15, 0.9, 1.05);
        shoulder.add(pauldron);
        for (let k = 0; k < 2; k++) {
          const sp = new THREE.Mesh(spikeGeo, spikeMat);
          sp.position.set(side * 0.068, 0.055 - k * 0.04, (k - 0.5) * 0.045);
          sp.rotation.z = side * -0.95;
          shoulder.add(sp);
        }
      } else {
        const deltoid = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 12, 10)), this.skinMat);
        shoulder.add(deltoid);
        if (kind === 'lv5') {
          for (let k = 0; k < 2; k++) {
            const sp = new THREE.Mesh(spikeGeo, spikeMat);
            sp.position.set(side * 0.062, 0.032 - k * 0.045, (k - 0.5) * 0.035);
            sp.rotation.z = side * -1.05;
            shoulder.add(sp);
          }
        }
      }

      const upperArmGeo = trackGeo(
        createLatheLimb([
          [0.048, -0.28],
          [0.056, -0.18],
          [0.062, -0.10],
          [0.058, 0.0],
        ], 12),
      );
      const upperArm = new THREE.Mesh(upperArmGeo, this.skinMat);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28, 0);
      shoulder.add(elbow);

      const elbowBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 10, 8)), this.skinMat);
      elbow.add(elbowBall);

      const forearmGeo = trackGeo(
        createLatheLimb([
          [0.036, -0.26],
          [0.045, -0.16],
          [0.052, -0.07],
          [0.048, 0.0],
        ], 12),
      );
      const forearm = new THREE.Mesh(forearmGeo, this.isBoss ? armorPlateMat : this.skinMat);
      elbow.add(forearm);

      if (kind === 'lv3') {
        // Bronze vambrace cuff
        const bracer = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.046, 0.04, 0.11, 10)), armorPlateMat);
        bracer.position.set(0, -0.19, 0);
        elbow.add(bracer);
      } else {
        for (let k = 0; k < 2; k++) {
          const fSp = new THREE.Mesh(spikeGeo, spikeMat);
          fSp.position.set(side * 0.048, -0.08 - k * 0.075, -0.015);
          fSp.rotation.z = side * -1.2;
          elbow.add(fSp);
        }
      }

      const palm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.085, 0.078)), this.isBoss ? armorPlateMat : this.skinMat);
      palm.position.set(0, -0.30, 0.004);
      elbow.add(palm);

      const clawGeo = trackGeo(new THREE.ConeGeometry(0.01, 0.065, 5));
      for (let f = 0; f < 4; f++) {
        const claw = new THREE.Mesh(clawGeo, clawMat);
        claw.position.set(0, -0.365, (f - 1.5) * 0.019);
        claw.rotation.x = Math.PI;
        claw.rotation.z = side * -0.22;
        elbow.add(claw);
      }

      // Boss Lv.10 Jagged Spiked Bone-Steel Greatsword in Right Hand (matches 3290.png!)
      if (this.isBoss && side === 1) {
        const swordGroup = new THREE.Group();
        swordGroup.position.set(0, -0.32, 0.04);
        swordGroup.rotation.x = Math.PI * 0.44;
        elbow.add(swordGroup);

        const hilt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 8)), leatherMat);
        const crossguard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.035, 0.04)), trimMetalMat);
        crossguard.position.y = 0.11;
        const bladeMat = new THREE.MeshStandardMaterial({
          color: 0x2f313d,
          roughness: 0.28,
          metalness: 0.85,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.45,
        });
        this.disposables.push(bladeMat);
        const blade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.055, 0.88, 4)), bladeMat);
        blade.scale.set(0.35, 1, 1.35);
        blade.position.y = 0.56;
        swordGroup.add(hilt, crossguard, blade);

        // Jagged bone barbs along greatsword spine
        for (let b = 0; b < 4; b++) {
          const barb = new THREE.Mesh(spikeGeo, spikeMat);
          barb.position.set(0, 0.24 + b * 0.14, -0.042);
          barb.rotation.x = -0.9;
          swordGroup.add(barb);
        }
      }

      const glowHex = kind === 'lv3' ? 0x38bdf8 : this.isBoss ? 0xff4518 : 0xff7b36;
      const clawGlowMat = new THREE.SpriteMaterial({
        map: textures.sparkSprite,
        color: glowHex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.disposables.push(clawGlowMat);
      const clawGlow = new THREE.Sprite(clawGlowMat);
      clawGlow.position.set(0, -0.34, 0.02);
      clawGlow.scale.setScalar(this.isBoss ? 0.78 : 0.58);
      elbow.add(clawGlow);

      return { shoulder, elbow, clawGlow };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    this.leftShoulder = leftArm.shoulder;
    this.leftElbow = leftArm.elbow;
    this.leftClawGlow = leftArm.clawGlow;
    this.rightShoulder = rightArm.shoulder;
    this.rightElbow = rightArm.elbow;
    this.rightClawGlow = rightArm.clawGlow;

    // Articulated Muscular Legs & Feet
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, -0.04, 0);
      this.pelvis.add(hip);

      const hipBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.076, 10, 8)), this.skinMat);
      hip.add(hipBall);

      const thighGeo = trackGeo(
        createLatheLimb([
          [0.06, -0.41],
          [0.072, -0.28],
          [0.082, -0.14],
          [0.080, 0.0],
        ], 12),
      );
      thighGeo.scale(0.95, 1, 1.06);
      const thigh = new THREE.Mesh(thighGeo, this.skinMat);
      hip.add(thigh);

      if (kind !== 'lv3') {
        for (let k = 0; k < 2; k++) {
          const tSp = new THREE.Mesh(spikeGeo, spikeMat);
          tSp.position.set(side * 0.078, -0.14 - k * 0.11, 0);
          tSp.rotation.z = side * -1.3;
          hip.add(tSp);
        }
      }

      const knee = new THREE.Group();
      knee.position.set(0, -0.415, 0);
      hip.add(knee);

      const kneeGuard = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.062, 10, 8)),
        this.isBoss ? armorPlateMat : this.skinMat,
      );
      knee.add(kneeGuard);

      const shinGeo = trackGeo(
        createLatheLimb([
          [0.040, -0.40],
          [0.048, -0.28],
          [0.062, -0.15],
          [0.056, 0.0],
        ], 12),
      );
      const shin = new THREE.Mesh(shinGeo, this.isBoss ? armorPlateMat : this.skinMat);
      knee.add(shin);

      const foot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.094, 0.052, 0.21)), this.isBoss ? armorPlateMat : this.skinMat);
      foot.position.set(0, -0.435, 0.052);
      knee.add(foot);

      const toeClawGeo = trackGeo(new THREE.ConeGeometry(0.014, 0.072, 5));
      for (let t = 0; t < 4; t++) {
        const tClaw = new THREE.Mesh(toeClawGeo, clawMat);
        tClaw.rotation.x = Math.PI * 0.52;
        tClaw.position.set((t - 1.5) * 0.022, -0.445, 0.18);
        knee.add(tClaw);
      }

      return { hip, knee };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    this.leftHip = leftLeg.hip;
    this.leftKnee = leftLeg.knee;
    this.rightHip = rightLeg.hip;
    this.rightKnee = rightLeg.knee;

    // Volumetric Swipe Crescent & Dynamic Attack PointLight
    const swipeScale = this.isBoss ? 2.15 : 1.0;
    const swipeGeo = trackGeo(buildMonsterCrescentGeo(0.62 * swipeScale, 1.38 * swipeScale, Math.PI * 0.96, 40, 6));
    this.swipeArcMesh = new THREE.Mesh(swipeGeo, this.swipeMat);
    this.swipeArcMesh.position.set(0, 1.34 * this.stats.scale, 0.48 * this.stats.scale);
    this.swipeArcMesh.rotation.set(Math.PI * 0.48, -0.34, 0.14);
    this.swipeArcMesh.visible = false;
    this.swipeArcMesh.frustumCulled = false;
    this.group.add(this.swipeArcMesh);

    this.attackLight = new THREE.PointLight(
      kind === 'lv3' ? 0x7dd3fc : this.isBoss ? 0xff4d1a : 0xff6b2b,
      0,
      this.isBoss ? 11.5 : 5.6,
      2,
    );
    this.attackLight.castShadow = false;
    this.attackLight.position.set(0, 1.45 * this.stats.scale, 0.9);
    this.group.add(this.attackLight);

    // Floating Overhead HP Bar + Level Crest Badge
    this.hpBarGroup = new THREE.Group();
    this.hpBarGroup.position.set(0, this.stats.hpBarHeight, 0);
    this.hpBarGroup.visible = this.isBoss;
    this.group.add(this.hpBarGroup);

    const barWidth = this.isBoss ? 2.45 : 1.12;
    const barHeight = this.isBoss ? 0.20 : 0.125;
    const barBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide });
    const barFillMat = new THREE.MeshBasicMaterial({
      color: this.isBoss ? 0xf59e0b : kind === 'lv3' ? 0x38bdf8 : 0xef4444,
      side: THREE.DoubleSide,
    });
    const lvTex = getSharedLevelLabelTexture(this.level, this.isBoss);
    const lvMat = new THREE.MeshBasicMaterial({
      map: lvTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(barBgMat, barFillMat, lvMat);

    const barBg = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(barWidth, barHeight)), barBgMat);
    this.hpBarFill = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(barWidth - 0.08, barHeight * 0.68)), barFillMat);
    this.hpBarFill.position.z = 0.005;

    const lvBadge = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(this.isBoss ? 1.55 : 0.85, this.isBoss ? 0.38 : 0.22)),
      lvMat,
    );
    lvBadge.position.set(0, this.isBoss ? 0.34 : 0.22, 0.005);

    this.hpBarGroup.add(barBg, this.hpBarFill, lvBadge);
  }

  public forceRespawn(x: number, z: number): void {
    const gy = groundHeightAt(x, z);
    this.homePos.set(x, gy, z);
    this.position.set(x, gy, z);
    this.hp = this.maxHp;
    this.state = 'patrol';
    this.stateTimer = 0;
    this.attackCooldown = 0.5;
    this.hitFlash = 0;
    this.knockbackVel.set(0, 0, 0);
    this.group.position.copy(this.position);
    this.group.rotation.set(0, this.yaw, 0);
    this.group.scale.setScalar(1);
    this.group.visible = true;
    this.pelvis.position.y = 0.94;
    this.waist.rotation.set(0, 0, 0);
    this.chest.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.leftShoulder.rotation.set(0, 0, -0.22);
    this.leftElbow.rotation.set(-0.58, 0, 0);
    this.rightShoulder.rotation.set(0, 0, 0.22);
    this.rightElbow.rotation.set(-0.58, 0, 0);
    this.leftHip.rotation.set(0, 0, 0);
    this.rightHip.rotation.set(0, 0, 0);
    this.leftKnee.rotation.set(0.08, 0, 0);
    this.rightKnee.rotation.set(0.08, 0, 0);
    this.hpBarGroup.visible = this.isBoss;
  }

  public takeDamage(amount: number, attackerPos: THREE.Vector3): boolean {
    if (this.state === 'dead') return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 1.0;

    // Boss resists heavy knockback compared to regular monsters
    _toPlayer.copy(this.position).sub(attackerPos);
    _toPlayer.y = 0;
    if (_toPlayer.lengthSq() > 0.001) {
      _toPlayer.normalize();
      this.knockbackVel.copy(_toPlayer).multiplyScalar(this.isBoss ? 2.4 : 7.5);
    }

    if (this.hp <= 0) {
      this.state = 'dead';
      this.stateTimer = 0;
      this.hpBarGroup.visible = false;
      this.swipeMat.uniforms.uOpacity.value = 0;
      this.swipeArcMesh.visible = false;
      return true;
    }

    if (this.state !== 'attack' && (!this.isBoss || Math.random() < 0.35)) {
      this.state = 'hitstun';
      this.stateTimer = this.isBoss ? 0.14 : 0.26;
    }
    return false;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    colliders: WorldCollider[],
    onMonsterAttackHit: (ev: MonsterAttackEvent) => void,
    getSurfaceHeight: (x: number, z: number, currentFootY?: number) => number = groundHeightAt,
    playerAlive = true,
  ): void {
    this.animTime += dt;
    if (this.attackCooldown > 0) {
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    }

    if (this.bossCoreMat) {
      this.bossCoreMat.emissiveIntensity = 1.9 + Math.sin(this.animTime * 4.5) * 0.55;
    }

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 4.5);
      this.skinMat.emissive.setRGB(this.hitFlash * 0.85, this.hitFlash * 0.25, 0.05 * this.hitFlash);
    }

    if (this.knockbackVel.lengthSq() > 0.01) {
      this.position.x += this.knockbackVel.x * dt;
      this.position.z += this.knockbackVel.z * dt;
      this.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * 9));
    }

    // Handle Dead / Heart-Clutch Collapse / Optional Respawn
    if (this.state === 'dead') {
      this.stateTimer += dt;
      const t = this.stateTimer;

      this.attackLightIntensity = THREE.MathUtils.damp(this.attackLightIntensity, 0, 14, dt);
      this.attackLight.intensity = this.attackLightIntensity;
      (this.leftClawGlow.material as THREE.SpriteMaterial).opacity = 0;
      (this.rightClawGlow.material as THREE.SpriteMaterial).opacity = 0;
      this.swipeMat.uniforms.uOpacity.value = 0;
      this.swipeArcMesh.visible = false;

      const clutch = smoothstep01(0, 0.34, t);
      const kneel = smoothstep01(0.42, 1.04, t);
      const fall = smoothstep01(0.92, 1.84, t);
      const tremble = Math.sin(this.animTime * 24) * 0.035 * clutch * (1 - fall);

      this.rightShoulder.rotation.x = THREE.MathUtils.damp(this.rightShoulder.rotation.x, -0.88 * clutch, 16, dt);
      this.rightShoulder.rotation.y = THREE.MathUtils.damp(this.rightShoulder.rotation.y, -0.48 * clutch, 16, dt);
      this.rightShoulder.rotation.z = THREE.MathUtils.damp(this.rightShoulder.rotation.z, -0.42 * clutch + tremble, 16, dt);
      this.rightElbow.rotation.x = THREE.MathUtils.damp(this.rightElbow.rotation.x, -1.84 * clutch, 16, dt);

      this.leftShoulder.rotation.x = THREE.MathUtils.damp(this.leftShoulder.rotation.x, -0.68 * clutch, 14, dt);
      this.leftShoulder.rotation.y = THREE.MathUtils.damp(this.leftShoulder.rotation.y, 0.38 * clutch, 14, dt);
      this.leftShoulder.rotation.z = THREE.MathUtils.damp(this.leftShoulder.rotation.z, 0.32 * clutch - tremble, 14, dt);
      this.leftElbow.rotation.x = THREE.MathUtils.damp(this.leftElbow.rotation.x, -1.56 * clutch, 14, dt);

      this.waist.rotation.x = THREE.MathUtils.damp(this.waist.rotation.x, 0.24 * clutch + 0.14 * kneel, 10, dt);
      this.chest.rotation.x = THREE.MathUtils.damp(this.chest.rotation.x, 0.28 * clutch + 0.12 * kneel, 10, dt);
      this.chest.rotation.y = THREE.MathUtils.damp(this.chest.rotation.y, -0.14 * clutch + tremble * 1.4, 10, dt);
      const headPain = clutch * (1 - kneel) * -0.26 + kneel * 0.42;
      this.head.rotation.x = THREE.MathUtils.damp(this.head.rotation.x, headPain, 10, dt);

      this.leftHip.rotation.x = THREE.MathUtils.damp(this.leftHip.rotation.x, -0.46 * kneel + 0.38 * fall, 10, dt);
      this.rightHip.rotation.x = THREE.MathUtils.damp(this.rightHip.rotation.x, -0.34 * kneel + 0.32 * fall, 10, dt);
      this.leftKnee.rotation.x = THREE.MathUtils.damp(this.leftKnee.rotation.x, 1.44 * kneel - 0.52 * fall, 10, dt);
      this.rightKnee.rotation.x = THREE.MathUtils.damp(this.rightKnee.rotation.x, 1.38 * kneel - 0.48 * fall, 10, dt);
      this.pelvis.position.y = THREE.MathUtils.damp(this.pelvis.position.y, 0.94 - 0.36 * kneel - 0.14 * fall, 10, dt);

      this.leftWing.rotation.y = THREE.MathUtils.damp(this.leftWing.rotation.y, 0.62 * clutch + 0.22 * fall, 8, dt);
      this.rightWing.rotation.y = THREE.MathUtils.damp(this.rightWing.rotation.y, -0.62 * clutch - 0.22 * fall, 8, dt);
      this.tail1.rotation.y = THREE.MathUtils.damp(this.tail1.rotation.y, 0.18 * fall, 6, dt);
      this.tail2.rotation.y = THREE.MathUtils.damp(this.tail2.rotation.y, 0.22 * fall, 6, dt);
      this.tail3.rotation.y = THREE.MathUtils.damp(this.tail3.rotation.y, 0.25 * fall, 6, dt);

      const groundAt = getSurfaceHeight(this.position.x, this.position.z, this.position.y);
      this.position.y = THREE.MathUtils.damp(this.position.y, groundAt, 16, dt);
      this.group.position.set(this.position.x, this.position.y + 0.22 * fall * this.stats.scale, this.position.z);
      this.group.rotation.x = THREE.MathUtils.lerp(0, Math.PI * 0.45, fall);
      this.group.rotation.z = THREE.MathUtils.lerp(0, 0.22, fall);

      const fadeStart = this.isBoss ? 3.8 : 2.65;
      const shrink = t > fadeStart ? Math.max(0, 1 - (t - fadeStart) * 1.3) : 1;
      this.group.scale.setScalar(shrink);
      this.group.visible = shrink > 0.01;

      if (this.autoRespawn && t >= 14.0) {
        this.forceRespawn(this.homePos.x, this.homePos.z);
      }
      return;
    }

    _toPlayer.copy(playerPos).sub(this.position);
    const distToPlayer = Math.hypot(_toPlayer.x, _toPlayer.z);
    const distFromHome = Math.hypot(this.position.x - this.homePos.x, this.position.z - this.homePos.z);

    // Show overhead level & HP bar when hurt or near player
    const showHp = this.hp < this.maxHp || distToPlayer < (this.isBoss ? 36 : 15);
    this.hpBarGroup.visible = showHp;
    if (showHp) {
      const ratio = THREE.MathUtils.clamp(this.hp / this.maxHp, 0.01, 1);
      const fillWidth = (this.isBoss ? 2.45 : 1.12) - 0.08;
      this.hpBarFill.scale.x = ratio;
      this.hpBarFill.position.x = -(1 - ratio) * (fillWidth * 0.5);
      this.hpBarGroup.lookAt(cameraPos);
    }

    // AI State Transitions
    let moveSpeed = 0;
    let desiredYaw = this.yaw;

    const windupDur = this.isBoss ? (this.bossSlamMode ? 0.72 : 0.55) : 0.46;
    const attackDur = this.isBoss ? 0.62 : 0.52;

    if (this.state === 'hitstun') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = distToPlayer < this.stats.aggroRange + 2 ? 'chase' : 'patrol';
      }
    } else if (this.state === 'windup') {
      this.stateTimer += dt;
      desiredYaw = Math.atan2(_toPlayer.x, _toPlayer.z);
      if (this.stateTimer >= windupDur) {
        this.state = 'attack';
        this.stateTimer = 0;
        this.attackHitFired = false;
        this.attackCount++;
        this.attackSwingHand = this.isBoss ? 'right' : this.attackSwingHand === 'right' ? 'left' : 'right';
      }
    } else if (this.state === 'attack') {
      this.stateTimer += dt;
      desiredYaw = Math.atan2(_toPlayer.x, _toPlayer.z);
      if (this.stateTimer < 0.24 && distToPlayer > this.stats.bodyRadius + 0.85) {
        moveSpeed = this.isBoss ? 4.4 : 3.2;
      }
      if (this.stateTimer >= 0.2 && !this.attackHitFired) {
        this.attackHitFired = true;
        const reach = this.bossSlamMode ? this.stats.hitReach + 1.4 : this.stats.hitReach;
        if (distToPlayer < reach) {
          onMonsterAttackHit({
            origin: this.position.clone(),
            atk: this.atk,
            level: this.level,
            attackMult: this.bossSlamMode ? 1.45 : 1.0,
            isBossSlam: this.bossSlamMode,
          });
        }
      }
      if (this.stateTimer >= attackDur) {
        this.state = playerAlive ? 'chase' : 'patrol';
        this.stateTimer = 0;
        this.attackCooldown = this.isBoss ? 1.25 : 1.05;
      }
    } else if (playerAlive && distToPlayer < this.stats.aggroRange && distFromHome < this.stats.leashRange) {
      this.state = 'chase';
      desiredYaw = Math.atan2(_toPlayer.x, _toPlayer.z);
      if (distToPlayer <= this.stats.attackRange && this.attackCooldown <= 0) {
        this.state = 'windup';
        this.stateTimer = 0;
        this.bossSlamMode = this.isBoss && this.attackCount % 3 === 2;
      } else if (distToPlayer > (this.isBoss ? 3.2 : 1.75)) {
        moveSpeed = this.stats.moveSpeed;
      }
    } else {
      this.state = 'patrol';
      this.patrolTimer -= dt;
      if (this.patrolTimer <= 0) {
        this.patrolTimer = 2.4 + Math.random() * 2.5;
        this.patrolAngle += (Math.random() - 0.5) * 2.2;
      }
      if (distFromHome > (this.isBoss ? 9.5 : 7.5)) {
        _toHome.copy(this.homePos).sub(this.position);
        desiredYaw = Math.atan2(_toHome.x, _toHome.z);
      } else {
        desiredYaw = this.patrolAngle;
      }
      moveSpeed = this.isBoss ? 1.9 : 1.65;
    }

    this.yaw += shortestAngleDiff(this.yaw, desiredYaw) * Math.min(1, dt * 8);
    if (moveSpeed > 0.05) {
      this.position.x += Math.sin(this.yaw) * moveSpeed * dt;
      this.position.z += Math.cos(this.yaw) * moveSpeed * dt;
    }

    const mRadius = this.stats.bodyRadius;
    for (const col of colliders) {
      const dx = this.position.x - col.x;
      const dz = this.position.z - col.z;
      const d = Math.hypot(dx, dz);
      const minD = col.radius + mRadius;
      if (d < minD && d > 0.001) {
        this.position.x += (dx / d) * (minD - d);
        this.position.z += (dz / d) * (minD - d);
      }
    }

    const pdx = this.position.x - playerPos.x;
    const pdz = this.position.z - playerPos.z;
    const pDist = Math.hypot(pdx, pdz);
    const minPlayerDist = mRadius + 0.72;
    if (pDist < minPlayerDist && pDist > 0.001) {
      const push = minPlayerDist - pDist;
      this.position.x += (pdx / pDist) * push * 0.6;
      this.position.z += (pdz / pDist) * push * 0.6;
    }

    const rDist = Math.hypot(this.position.x, this.position.z);
    if (rDist > PLAYABLE_RADIUS - 3.5) {
      const s = (PLAYABLE_RADIUS - 3.5) / rDist;
      this.position.x *= s;
      this.position.z *= s;
    }

    const targetGroundY = getSurfaceHeight(this.position.x, this.position.z, this.position.y);
    this.position.y = THREE.MathUtils.damp(this.position.y, targetGroundY, targetGroundY > this.position.y ? 22 : 16, dt);
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    // Articulated Animation
    const isMoving = moveSpeed > 0.1;
    const isChasing = this.state === 'chase';
    if (isMoving) {
      this.gaitPhase += dt * (isChasing ? (this.isBoss ? 6.8 : 9.5) : 4.5);
    }

    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const legAmp = isMoving ? (isChasing ? 0.7 : 0.36) : 0;
    const kneeAmp = isMoving ? (isChasing ? 1.1 : 0.6) : 0.12;

    this.leftHip.rotation.x = THREE.MathUtils.damp(this.leftHip.rotation.x, -s * legAmp, 12, dt);
    this.rightHip.rotation.x = THREE.MathUtils.damp(this.rightHip.rotation.x, s * legAmp, 12, dt);
    this.leftKnee.rotation.x = THREE.MathUtils.damp(this.leftKnee.rotation.x, Math.max(0, c) * kneeAmp + 0.08, 12, dt);
    this.rightKnee.rotation.x = THREE.MathUtils.damp(this.rightKnee.rotation.x, Math.max(0, -c) * kneeAmp + 0.08, 12, dt);

    const bob = isMoving ? Math.abs(s) * (isChasing ? 0.065 : 0.025) : Math.sin(this.animTime * 2.2) * 0.012;
    this.pelvis.position.y = THREE.MathUtils.damp(this.pelvis.position.y, 0.94 + bob, 14, dt);

    let chestLean = isChasing ? 0.24 : 0.08;
    let chestTwist = isMoving ? -s * 0.14 : 0;
    let lShoulderX = isMoving ? s * 0.52 : -0.18;
    let rShoulderX = isMoving ? -s * 0.52 : -0.18;
    const lShoulderY = 0;
    const rShoulderY = 0;
    let lShoulderZ = -0.22;
    let rShoulderZ = 0.22;
    let lElbowX = -0.58;
    let rElbowX = -0.58;
    let swipeOpacity = 0;
    let swipeProgress = 0;
    let targetAttackLight = 0;
    let leftGlowAlpha = 0;
    let rightGlowAlpha = 0;

    if (this.state === 'windup') {
      const k = THREE.MathUtils.clamp(this.stateTimer / windupDur, 0, 1);
      if (this.bossSlamMode) {
        chestLean = -0.32 * k;
        lShoulderX = -2.15 * k;
        rShoulderX = -2.15 * k;
        lShoulderZ = -0.28 * k;
        rShoulderZ = 0.28 * k;
        lElbowX = -0.45 * k;
        rElbowX = -0.45 * k;
        leftGlowAlpha = 0.85 * k;
        rightGlowAlpha = 0.85 * k;
        targetAttackLight = 5.5 * k;
      } else {
        chestLean = -0.18 * k;
        const isRight = this.attackSwingHand === 'right';
        chestTwist = (isRight ? -0.48 : 0.48) * k;
        targetAttackLight = (this.isBoss ? 4.5 : 2.2) * k;
        if (isRight) {
          rShoulderX = -1.75 * k;
          rShoulderZ = 0.65 * k;
          rElbowX = -1.1 * k;
          rightGlowAlpha = 0.65 * k;
        } else {
          lShoulderX = -1.75 * k;
          lShoulderZ = -0.65 * k;
          lElbowX = -1.1 * k;
          leftGlowAlpha = 0.65 * k;
        }
      }
    } else if (this.state === 'attack') {
      const p = THREE.MathUtils.clamp(this.stateTimer / attackDur, 0, 1);
      const strike = Math.sin(Math.min(p * 1.4, 1) * Math.PI);
      if (this.bossSlamMode) {
        chestLean = 0.56 * strike;
        lShoulderX = -1.9 + 2.35 * p;
        rShoulderX = -1.9 + 2.35 * p;
        lElbowX = -0.18;
        rElbowX = -0.18;
        targetAttackLight = strike * 9.5;
        leftGlowAlpha = strike * 0.9;
        rightGlowAlpha = strike * 0.9;
      } else {
        const isRight = this.attackSwingHand === 'right';
        chestLean = 0.38 * strike;
        chestTwist = (isRight ? 0.65 : -0.65) * strike;
        if (isRight) {
          rShoulderX = -1.55 + 1.2 * p;
          rShoulderZ = 0.65 - 1.25 * strike;
          rElbowX = -0.25;
        } else {
          lShoulderX = -1.55 + 1.2 * p;
          lShoulderZ = -0.65 + 1.25 * strike;
          lElbowX = -0.25;
        }
        if (p < 0.78) {
          const localT = p / 0.78;
          const arc = Math.sin(localT * Math.PI);
          swipeOpacity = arc * 0.92;
          swipeProgress = localT;
          targetAttackLight = arc * (this.isBoss ? 8.2 : 4.8);
          if (isRight) rightGlowAlpha = arc * 0.72;
          else leftGlowAlpha = arc * 0.72;

          this.swipeArcMesh.scale.set(isRight ? 1 : -1, 1, 1);
          this.swipeArcMesh.position.set(0, 1.34 * this.stats.scale, 0.48 * this.stats.scale);
          this.swipeArcMesh.rotation.set(Math.PI * 0.48, isRight ? -0.36 : 0.36, isRight ? -0.14 : 0.14);
        }
      }
    } else if (this.state === 'hitstun') {
      chestLean = -0.32;
      lShoulderZ = -0.55;
      rShoulderZ = 0.55;
    }

    this.waist.rotation.x = THREE.MathUtils.damp(this.waist.rotation.x, chestLean * 0.45, 14, dt);
    this.chest.rotation.x = THREE.MathUtils.damp(this.chest.rotation.x, chestLean * 0.55, 14, dt);
    this.chest.rotation.y = THREE.MathUtils.damp(this.chest.rotation.y, chestTwist, 16, dt);
    this.head.rotation.x = THREE.MathUtils.damp(this.head.rotation.x, -chestLean * 0.65, 12, dt);

    this.leftShoulder.rotation.x = THREE.MathUtils.damp(this.leftShoulder.rotation.x, lShoulderX, 16, dt);
    this.leftShoulder.rotation.y = THREE.MathUtils.damp(this.leftShoulder.rotation.y, lShoulderY, 16, dt);
    this.leftShoulder.rotation.z = THREE.MathUtils.damp(this.leftShoulder.rotation.z, lShoulderZ, 16, dt);
    this.leftElbow.rotation.x = THREE.MathUtils.damp(this.leftElbow.rotation.x, lElbowX, 16, dt);

    this.rightShoulder.rotation.x = THREE.MathUtils.damp(this.rightShoulder.rotation.x, rShoulderX, 16, dt);
    this.rightShoulder.rotation.y = THREE.MathUtils.damp(this.rightShoulder.rotation.y, rShoulderY, 16, dt);
    this.rightShoulder.rotation.z = THREE.MathUtils.damp(this.rightShoulder.rotation.z, rShoulderZ, 16, dt);
    this.rightElbow.rotation.x = THREE.MathUtils.damp(this.rightElbow.rotation.x, rElbowX, 16, dt);

    const wingSpeed = this.state === 'windup' || isChasing ? 7.5 : 2.6;
    const wingAmp = this.state === 'windup' ? 0.55 : isChasing ? 0.42 : 0.16;
    const wingBeat = Math.sin(this.animTime * wingSpeed) * wingAmp;
    this.leftWing.rotation.y = THREE.MathUtils.damp(this.leftWing.rotation.y, 0.28 + wingBeat, 10, dt);
    this.rightWing.rotation.y = THREE.MathUtils.damp(this.rightWing.rotation.y, -0.28 - wingBeat, 10, dt);

    this.tail1.rotation.y = Math.sin(this.animTime * 2.4) * 0.25;
    this.tail2.rotation.y = Math.sin(this.animTime * 2.4 - 0.9) * 0.32;
    this.tail3.rotation.y = Math.sin(this.animTime * 2.4 - 1.8) * 0.38;

    this.swipeMat.uniforms.uOpacity.value = swipeOpacity;
    this.swipeMat.uniforms.uProgress.value = swipeProgress;
    this.swipeMat.uniforms.uTime.value = this.animTime;
    this.swipeArcMesh.visible = swipeOpacity > 0.005;

    this.attackLightIntensity = THREE.MathUtils.damp(
      this.attackLightIntensity,
      targetAttackLight,
      targetAttackLight > this.attackLightIntensity ? 22 : 12,
      dt,
    );
    this.attackLight.intensity = this.attackLightIntensity;

    const lGlowMat = this.leftClawGlow.material as THREE.SpriteMaterial;
    const rGlowMat = this.rightClawGlow.material as THREE.SpriteMaterial;
    lGlowMat.opacity = THREE.MathUtils.damp(lGlowMat.opacity, leftGlowAlpha, 16, dt);
    rGlowMat.opacity = THREE.MathUtils.damp(rGlowMat.opacity, rightGlowAlpha, 16, dt);
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
