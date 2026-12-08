import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ArrowProjectileManager } from './arrows';
import { SoundFX } from './audio';
import {
  ArticulatedCharacter,
  type CharacterLocomotionState,
  type SkillEvent,
  type WeaponMode,
} from './character';
import { SkillVFXManager, type SkillKitId, type SkillSlot } from './skills';
import {
  createInstancedGrassField,
  createTerrainMesh,
  groundHeightAt,
  PLAYABLE_RADIUS,
} from './terrain';
import { createProceduralTextures } from './textures';
import { createFantasyWorld } from './world';
import { DemonMonster } from './monster';
import {
  DEFAULT_GAME_SETTINGS,
  type GameSettings,
} from './settings';
import {
  calculateMonsterDamage,
  calculatePlayerDamage,
  computePlayerStats,
  getXpRequiredForLevel,
  type PlayerCombatStats,
} from './progression';

export type CameraPreset = 'close' | 'standard' | 'scenic';
export type AtmosphereMode = 'day' | 'twilight';

export interface FloatingDamagePopup {
  id: number;
  xPct: number;
  yPct: number;
  amount: number;
  isCrit: boolean;
  isPlayerHurt?: boolean;
  createdAt: number;
}

export interface BossHudState {
  alive: boolean;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  nextSpawnSec: number;
  distanceM: number;
}

export interface HudSnapshot {
  locomotion: CharacterLocomotionState;
  speedMps: number;
  manaHits: number;
  monstersSlain: number;
  playerHp: number;
  playerMaxHp: number;
  playerLevel: number;
  playerExp: number;
  playerExpToNext: number;
  playerAtk: number;
  playerDef: number;
  levelUpFlash: boolean;
  zoomMultiplier: number;
  boss: BossHudState;
  damagePopups: FloatingDamagePopup[];
  hurtFlash: number;
  comboStep: number;
  weaponMode: WeaponMode;
  isAirborne: boolean;
  isSliding: boolean;
  isPlunging: boolean;
  isTransformed: boolean;
  isTransforming: boolean;
  isDead: boolean;
  canRespawn: boolean;
  coords: { x: number; z: number };
  skillKit: SkillKitId;
  skillCooldowns: [number, number, number, number];
  skillMaxCooldowns: [number, number, number, number];
  activeSkillActive: boolean;
}

const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _skillScratch1 = new THREE.Vector3();
const _skillScratch2 = new THREE.Vector3();
const _skillScratch3 = new THREE.Vector3();
const _skillScratch4 = new THREE.Vector3();
const _skillScratch5 = new THREE.Vector3();
const _scratchOrigin = new THREE.Vector3();
const _scratchDir = new THREE.Vector3();
const _scratchUp = new THREE.Vector3(0, 1, 0);
const _targetCenter = new THREE.Vector3();
const _strikeTargetPool = [
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
];
const _sunOffset = new THREE.Vector3(24, 38, 22);
const EMPTY_POPUPS: FloatingDamagePopup[] = [];
const BASE_CAM_DIST = 6.6;
const MIN_CAM_DIST = 1.65;
const MAX_CAM_DIST = BASE_CAM_DIST * 5.0; // Up to 5x zoom!
const BOSS_SPAWN_INTERVAL_SEC = 300; // 1 Boss Lv.10 every 5 minutes

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

function buildProceduralHdrEnv(
  pmrem: THREE.PMREMGenerator,
  mode: AtmosphereMode,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();

  // Gradient sky dome inside PMREM capture scene with HDR light bounces
  const skyGeo = new THREE.SphereGeometry(20, 24, 16);
  const pos = skyGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color(mode === 'day' ? '#4fa8e8' : '#0b1836');
  const horizon = new THREE.Color(mode === 'day' ? '#dcf4ec' : '#1e3554');
  const ground = new THREE.Color(mode === 'day' ? '#3f6b3a' : '#11221e');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / 20;
    if (ny >= 0) {
      tmp.copy(horizon).lerp(zenith, Math.pow(ny, 0.65));
    } else {
      tmp.copy(horizon).lerp(ground, Math.min(1, Math.pow(-ny, 0.55) * 1.25));
    }
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

  const skyMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // HDR primary sun/moon emitter orb (>1.0 linear brightness for true steel specular glints)
  const sunOrbGeo = new THREE.SphereGeometry(2.4, 16, 12);
  const sunOrbMat = new THREE.MeshBasicMaterial({
    color: mode === 'day' ? new THREE.Color(6.2, 5.4, 4.1) : new THREE.Color(2.4, 3.0, 5.2),
  });
  const sunOrb = new THREE.Mesh(sunOrbGeo, sunOrbMat);
  sunOrb.position.set(10, 14, 9);
  envScene.add(sunOrb);

  // Cool sky-castle / aurora fill highlight
  const fillOrbGeo = new THREE.SphereGeometry(3.2, 12, 10);
  const fillOrbMat = new THREE.MeshBasicMaterial({
    color: mode === 'day' ? new THREE.Color(1.4, 2.3, 2.8) : new THREE.Color(0.8, 2.4, 2.7),
  });
  const fillOrb = new THREE.Mesh(fillOrbGeo, fillOrbMat);
  fillOrb.position.set(-11, 7, -12);
  envScene.add(fillOrb);

  const rt = pmrem.fromScene(envScene, 0.035);
  skyGeo.dispose();
  skyMat.dispose();
  sunOrbGeo.dispose();
  sunOrbMat.dispose();
  fillOrbGeo.dispose();
  fillOrbMat.dispose();
  return rt;
}

export class FantasyGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private dayEnvRT: THREE.WebGLRenderTarget;
  private twilightEnvRT: THREE.WebGLRenderTarget;
  private hdrRT: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private textures: ReturnType<typeof createProceduralTextures>;
  private grassField: ReturnType<typeof createInstancedGrassField>;
  private terrain: THREE.Mesh;
  private world: ReturnType<typeof createFantasyWorld>;
  private character: ArticulatedCharacter;
  private arrows: ArrowProjectileManager;
  private skills: SkillVFXManager;
  private monsters: DemonMonster[] = [];
  private bossMonster: DemonMonster | null = null;
  private bossSpawnTimer = BOSS_SPAWN_INTERVAL_SEC;
  public readonly sound: SoundFX;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private settings: GameSettings = { ...DEFAULT_GAME_SETTINGS };
  private atmosphere: AtmosphereMode = 'day';
  private simElapsed = 0;
  private lastFrameMs = performance.now();
  private lodFrameCounter = 0;
  private monsterLodDt = new WeakMap<DemonMonster, number>();

  // Input state
  private joystickVec = { x: 0, y: 0 };
  private keys = new Set<string>();

  // Character kinematics & RPG progression stats
  private charPos = new THREE.Vector3(0, 0, 12);
  private charYaw = Math.PI; // Faces -Z toward the shrine and floating castle on spawn!
  private currentSpeed = 0;
  private verticalVel = 0;
  private isGrounded = true;
  private readonly gravity = 24.5;
  private readonly jumpSpeed = 11.2;
  private jumpCrouchTimer = 0;
  private lastJumpPressTime = -10;
  private lastAttackPressTime = -10;
  private slideSparkTimer = 0;
  private cameraShake = 0;
  private footstepTimer = 0;
  private manaHits = 0;
  private monstersSlain = 0;
  private playerLevel = 1;
  private playerExp = 0;
  private playerHp = 100;
  private levelUpBannerTimer = 0;
  private nextPopupId = 1;
  private damagePopups: FloatingDamagePopup[] = [];
  private timeSinceLastHurt = 10;
  private hurtFlash = 0;
  private isPlayerDead = false;
  private playerDeathTimer = 0;
  private bowLockedTarget: DemonMonster | null = null;
  private bowAimYaw = Math.PI;

  // Third-person camera orbit & 5x zoom state
  private camYaw = 0; // 0 => camera sits at +Z looking toward -Z (behind character)
  private camPitch = 0.24; // slight downward look angle
  private camDist = BASE_CAM_DIST;
  private targetCamDist = BASE_CAM_DIST;
  private targetCamPitch = 0.24;
  private camLookOffsetY = 1.48;
  private smoothCamPos = new THREE.Vector3(0, 3.2, 18.6);
  private smoothCamLook = new THREE.Vector3(0, 1.48, 12);

  // Multi-pointer orbit drag + pinch-to-zoom tracking on canvas
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private hudThrottle = 0;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.sound = new SoundFX();

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xb7dcd0, 0.0044);

    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.15, 560);

    // Procedural HDR Sky/Sun/Meadow PMREM Environments for rich armor & castle reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.dayEnvRT = buildProceduralHdrEnv(pmremGenerator, 'day');
    this.twilightEnvRT = buildProceduralHdrEnv(pmremGenerator, 'twilight');
    this.scene.environment = this.dayEnvRT.texture;
    this.scene.environmentIntensity = 1.15;
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Outdoor Fantasy HDR Lighting
    this.hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x355c32, 0.82);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.35);
    this.sunLight.position.copy(_sunOffset);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 95;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7ee8fa, 0.62);
    this.rimLight.position.set(-20, 14, -26);
    this.scene.add(this.rimLight);

    // Half-Float HDR Post-Processing Pipeline (GPU only; Software WebGL renders directly with identical lighting)
    if (!this.isSoftwareGl) {
      this.hdrRT = new THREE.WebGLRenderTarget(initW, initH, {
        type: THREE.HalfFloatType,
        samples: 2,
      });
      this.composer = new EffectComposer(this.renderer, this.hdrRT);
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(initW, initH);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(initW * 0.5)), Math.max(1, Math.floor(initH * 0.5))),
        0.24,
        0.42,
        0.96,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Build World, Terrain, 3D Grass & Articulated Character
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.terrain = createTerrainMesh(this.textures);
    this.scene.add(this.terrain);

    this.grassField = createInstancedGrassField();
    this.scene.add(this.grassField.mesh);
    this.scene.add(this.grassField.flowersMesh);

    this.world = createFantasyWorld(this.scene, this.textures, this.isSoftwareGl);
    this.arrows = new ArrowProjectileManager(this.scene);
    this.skills = new SkillVFXManager(this.scene, this.textures);

    this.character = new ArticulatedCharacter(this.textures);
    this.charPos.y = this.world.surfaceHeightAt(this.charPos.x, this.charPos.z);
    this.character.group.position.copy(this.charPos);
    this.character.group.rotation.y = this.charYaw;
    this.scene.add(this.character.group);

    // Spawn 2 Lv.3 Gryphon Scouts + 2 Lv.5 Demon Gargoyles per spawn point
    const monsterSpawnPoints: Array<[number, number]> = [
      [18, 2],
      [-18, 4],
      [14, -20],
      [-14, -22],
      [0, -48],
      [28, 26],
      [-28, 24],
      [34, -36],
    ];
    for (const [mx, mz] of monsterSpawnPoints) {
      const gryA = new DemonMonster(mx - 2.6, mz + 1.8, this.textures, 'lv3');
      const gryB = new DemonMonster(mx + 2.6, mz - 1.8, this.textures, 'lv3');
      const demA = new DemonMonster(mx + 2.4, mz + 2.2, this.textures, 'lv5');
      const demB = new DemonMonster(mx - 2.4, mz - 2.2, this.textures, 'lv5');
      this.monsters.push(gryA, gryB, demA, demB);
      this.scene.add(gryA.group, gryB.group, demA.group, demB.group);
    }

    // Spawn 1 Boss Level 10 Abyssal Archfiend immediately (and respawn every 5 minutes)
    this.bossMonster = new DemonMonster(0, -34, this.textures, 'boss_lv10');
    this.monsters.push(this.bossMonster);
    this.scene.add(this.bossMonster.group);
    this.bossSpawnTimer = BOSS_SPAWN_INTERVAL_SEC;

    // Initial third-person camera placement framing hero + shrine + floating sky castle
    this.snapCameraToCharacter();

    if (!this.isSoftwareGl) {
      for (const tex of Object.values(this.textures)) {
        if (tex instanceof THREE.Texture) {
          this.renderer.initTexture(tex);
        }
      }
      this.renderer.compile(this.scene, this.camera);
    }
    this.skills.finishPrewarm();
    this.arrows.finishPrewarm();

    this.bindEvents();
    this.startLoop();
  }

  private snapCameraToCharacter(): void {
    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;
    this.smoothCamLook.set(this.charPos.x, this.charPos.y + this.camLookOffsetY, this.charPos.z);
    this.smoothCamPos.set(
      this.charPos.x + Math.sin(this.camYaw) * horiz,
      this.charPos.y + this.camLookOffsetY + vert,
      this.charPos.z + Math.cos(this.camYaw) * horiz,
    );
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothCamLook);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleVisibilityChange = (): void => {
    this.keys.clear();
    this.activePointers.clear();
    this.lastPinchDist = null;
    this.joystickVec.x = 0;
    this.joystickVec.y = 0;
    this.lastFrameMs = performance.now();
    this.clock.getDelta();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.isPlayerDead) {
      if ((e.code === 'Enter' || e.code === 'Space') && this.playerDeathTimer >= 0.95 && !e.repeat) {
        e.preventDefault();
        this.respawnPlayer();
      }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.triggerJump();
      return;
    }
    if (e.code === 'KeyJ' || e.code === 'KeyF') {
      e.preventDefault();
      if (!e.repeat) this.triggerAttack();
      return;
    }
    if (e.code === 'KeyC' || e.code === 'KeyE' || e.code === 'ControlLeft') {
      e.preventDefault();
      if (!e.repeat) this.triggerSlide();
      return;
    }
    if (e.code === 'KeyQ' || e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) this.toggleWeaponMode();
      return;
    }
    if (e.code === 'KeyR' || e.code === 'KeyT') {
      e.preventDefault();
      if (!e.repeat) this.triggerTransform();
      return;
    }
    if (e.code === 'Digit1' || e.code === 'Numpad1') {
      e.preventDefault();
      if (!e.repeat) this.triggerSkill(1);
      return;
    }
    if (e.code === 'Digit2' || e.code === 'Numpad2') {
      e.preventDefault();
      if (!e.repeat) this.triggerSkill(2);
      return;
    }
    if (e.code === 'Digit3' || e.code === 'Numpad3') {
      e.preventDefault();
      if (!e.repeat) this.triggerSkill(3);
      return;
    }
    if (e.code === 'Digit4' || e.code === 'Numpad4') {
      e.preventDefault();
      if (!e.repeat) this.triggerSkill(4);
      return;
    }
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      e.preventDefault();
      this.adjustZoomMultiplier(0.45);
      return;
    }
    if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      e.preventDefault();
      this.adjustZoomMultiplier(-0.45);
      return;
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const prev = this.activePointers.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (this.activePointers.size >= 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist !== null) {
        const delta = this.lastPinchDist - dist;
        this.targetCamDist = THREE.MathUtils.clamp(
          this.targetCamDist + delta * 0.048,
          MIN_CAM_DIST,
          MAX_CAM_DIST,
        );
      }
      this.lastPinchDist = dist;
      return;
    }

    // Responsive, effortless free camera rotation
    this.camYaw -= dx * 0.0072;
    this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch + dy * 0.0056, -0.28, 1.18);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.lastPinchDist = null;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    const step = Math.max(0.35, this.targetCamDist * 0.085);
    const dir = Math.sign(e.deltaY);
    if (dir !== 0) {
      this.targetCamDist = THREE.MathUtils.clamp(this.targetCamDist + dir * step, MIN_CAM_DIST, MAX_CAM_DIST);
    }
  };

  public setJoystickInput(x: number, y: number): void {
    this.joystickVec.x = THREE.MathUtils.clamp(x, -1, 1);
    this.joystickVec.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  private launchJumpNow(speedMultiplier = 1.0): void {
    this.jumpCrouchTimer = 0;
    this.character.clearJumpCrouch();
    this.isGrounded = false;
    this.verticalVel = this.jumpSpeed * speedMultiplier;
    this.character.setAirborneState(false, this.verticalVel, false);
    this.sound.playJump();

    const dustDir = _moveVec.set(-Math.sin(this.charYaw), 0.35, -Math.cos(this.charYaw)).normalize();
    _scratchOrigin.set(this.charPos.x, this.charPos.y + 0.1, this.charPos.z);
    this.world.spawnPunchSparks(_scratchOrigin, dustDir, 12, 0xc7f9cc);
  }

  public triggerJump(): void {
    if (this.isPlayerDead || this.character.isTransforming()) return;
    const now = performance.now() * 0.001;
    this.lastJumpPressTime = now;

    if (!this.isGrounded) {
      if (
        now - this.lastAttackPressTime <= 0.24 &&
        !this.character.isPlunging() &&
        (this.character.weaponMode !== 'bow' || this.character.canTriggerBowAirVolley())
      ) {
        this.startAirSpecialFromJump();
      }
      return;
    }

    if (now - this.lastAttackPressTime <= 0.22) {
      this.launchJumpNow(this.character.weaponMode === 'bow' ? 1.06 : 1.04);
      this.startAirSpecialFromJump();
      return;
    }

    if (this.jumpCrouchTimer > 0) return;
    this.jumpCrouchTimer = 0.095;
    this.character.startJumpCrouch();
  }

  public triggerSlide(): void {
    if (this.isPlayerDead || !this.isGrounded || this.character.isTransforming()) return;
    this.jumpCrouchTimer = 0;
    if (this.character.triggerSlide()) {
      this.sound.playSlide();
      this.slideSparkTimer = 0.05;
      const backDir = _moveVec.set(-Math.sin(this.charYaw), 0.28, -Math.cos(this.charYaw)).normalize();
      _scratchOrigin.set(this.charPos.x, this.charPos.y + 0.14, this.charPos.z);
      this.world.spawnPunchSparks(_scratchOrigin, backDir, 16, 0xd9f99d);
    }
  }

  public triggerTransform(): void {
    if (this.isPlayerDead) return;
    const res = this.character.triggerTransform();
    if (!res.started) return;

    this.jumpCrouchTimer = 0;
    this.sound.playTransform(res.toSeraphic);
    _scratchOrigin.set(this.charPos.x, this.charPos.y + 0.9, this.charPos.z);
    this.world.spawnPunchSparks(
      _scratchOrigin,
      _scratchUp,
      res.toSeraphic ? 24 : 14,
      res.toSeraphic ? 0xbae6fd : 0xfde68a,
    );
  }

  public triggerSkill(slot: SkillSlot): void {
    if (this.isPlayerDead || this.character.isTransforming()) return;
    const res = this.character.triggerSkill(slot);
    if (!res.started) return;

    this.jumpCrouchTimer = 0;
    if (this.character.weaponMode === 'bow') {
      const facing = _moveVec.set(Math.sin(this.charYaw), 0, Math.cos(this.charYaw));
      const target = this.arrows.findBestTarget(this.charPos, facing, this.monsters);
      this.bowLockedTarget = target;
      if (target) {
        this.bowAimYaw = Math.atan2(target.position.x - this.charPos.x, target.position.z - this.charPos.z);
      } else {
        this.bowAimYaw = this.charYaw;
      }
      if (res.kit !== 'seraph_bow' || slot !== 4) {
        this.sound.playBowDraw();
      }
    } else {
      this.sound.playSwordSlash(slot === 4 ? 3 : slot);
    }
  }

  private findSkillTargetCenter(maxDist = 18, defaultForwardDist = 6.2, out: THREE.Vector3 = _targetCenter): THREE.Vector3 {
    const facingX = Math.sin(this.charYaw);
    const facingZ = Math.cos(this.charYaw);
    if (this.bowLockedTarget && this.bowLockedTarget.state !== 'dead') {
      const d = Math.hypot(
        this.bowLockedTarget.position.x - this.charPos.x,
        this.bowLockedTarget.position.z - this.charPos.z,
      );
      if (d <= maxDist + 6) {
        return out.set(
          this.bowLockedTarget.position.x,
          this.world.surfaceHeightAt(this.bowLockedTarget.position.x, this.bowLockedTarget.position.z),
          this.bowLockedTarget.position.z,
        );
      }
    }

    let best: DemonMonster | null = null;
    let bestScore = -Infinity;
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (m.state === 'dead') continue;
      const dx = m.position.x - this.charPos.x;
      const dz = m.position.z - this.charPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist || dist < 0.2) continue;
      const align = (dx * facingX + dz * facingZ) / dist;
      const score = align * 12 - dist * 0.45;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    if (best) {
      return out.set(
        best.position.x,
        this.world.surfaceHeightAt(best.position.x, best.position.z),
        best.position.z,
      );
    }
    const tx = this.charPos.x + facingX * defaultForwardDist;
    const tz = this.charPos.z + facingZ * defaultForwardDist;
    return out.set(tx, this.world.surfaceHeightAt(tx, tz), tz);
  }

  private getPlayerStats(): PlayerCombatStats {
    return computePlayerStats(
      this.playerLevel,
      this.playerExp,
      this.character.armorEquipped,
      this.character.transformed,
      this.character.weaponMode,
    );
  }

  private pushDamagePopup(worldPos: THREE.Vector3, amount: number, isCrit: boolean, isPlayerHurt = false): void {
    _projVec.copy(worldPos);
    _projVec.y += 0.45 + Math.random() * 0.35;
    _projVec.project(this.camera);
    if (_projVec.z >= 1 || _projVec.z <= -1) return;

    const xPct = THREE.MathUtils.clamp((_projVec.x * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 4, 8, 92);
    const yPct = THREE.MathUtils.clamp((-_projVec.y * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 3, 12, 86);
    this.damagePopups.push({
      id: this.nextPopupId++,
      xPct,
      yPct,
      amount,
      isCrit,
      isPlayerHurt,
      createdAt: performance.now(),
    });
    if (this.damagePopups.length > 12) {
      this.damagePopups.splice(0, this.damagePopups.length - 12);
    }
  }

  private awardExp(xp: number): void {
    if (xp <= 0) return;
    this.playerExp += xp;
    let leveledUp = false;
    let needed = getXpRequiredForLevel(this.playerLevel);
    while (this.playerExp >= needed && this.playerLevel < 99) {
      this.playerExp -= needed;
      this.playerLevel++;
      leveledUp = true;
      needed = getXpRequiredForLevel(this.playerLevel);
    }
    if (leveledUp) {
      this.levelUpBannerTimer = 2.6;
      const stats = this.getPlayerStats();
      this.playerHp = stats.maxHp;
      this.sound.playLevelUp();
      _scratchOrigin.set(this.charPos.x, this.charPos.y + 0.12, this.charPos.z);
      this.world.spawnSlamShockwave(_scratchOrigin, 0xfef08a);
      _scratchOrigin.set(this.charPos.x, this.charPos.y + 1.15, this.charPos.z);
      this.world.spawnPunchSparks(_scratchOrigin, _scratchUp, 34, 0xfde047);
    }
  }

  private damageMonster(
    m: DemonMonster,
    rawSkillDamage: number,
    hitDir: THREE.Vector3,
    sparkTint = 0x7dd3fc,
    sparkCount = 24,
  ): void {
    if (m.state === 'dead') return;
    const stats = this.getPlayerStats();
    const skillRatio = Math.max(0.35, rawSkillDamage / 36);
    const { damage, isCrit } = calculatePlayerDamage(stats, skillRatio, m.level, m.def);
    const killed = m.takeDamage(damage, this.charPos);
    _scratchOrigin.set(m.position.x, m.position.y + m.stats.hpBarHeight * 0.5, m.position.z);
    this.pushDamagePopup(_scratchOrigin, damage, isCrit, false);
    this.world.spawnPunchSparks(
      _scratchOrigin,
      hitDir,
      killed ? 38 : isCrit ? sparkCount + 10 : sparkCount,
      isCrit ? 0xfef08a : sparkTint,
    );

    if (killed) {
      this.monstersSlain++;
      this.sound.playMonsterSlain();
      this.awardExp(m.xpReward);
    } else {
      this.sound.playMonsterHit();
    }
  }

  private applySkillAreaDamage(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    sparkTint = 0x7dd3fc,
    sparkCount = 24,
  ): DemonMonster[] {
    const hitMonsters: DemonMonster[] = [];
    const hitDir = _skillScratch4.set(Math.sin(this.charYaw), 0.25, Math.cos(this.charYaw)).normalize();
    for (const cr of this.world.crystals) {
      const dist = Math.hypot(cr.position.x - center.x, cr.position.z - center.z);
      if (dist < radius) {
        cr.hitFlash = 1.0;
        cr.hitVelocity = (Math.random() > 0.5 ? 1 : -1) * 18;
        this.manaHits++;
        this.awardExp(6);
        this.sound.playCrystalHit();
        this.world.spawnPunchSparks(cr.position, hitDir, sparkCount, sparkTint);
      }
    }
    for (const m of this.monsters) {
      if (m.state === 'dead') continue;
      const dist = Math.hypot(m.position.x - center.x, m.position.z - center.z);
      if (dist < radius + m.stats.bodyRadius * 0.7) {
        hitMonsters.push(m);
        this.damageMonster(m, damage, hitDir, sparkTint, sparkCount);
      }
    }
    return hitMonsters;
  }

  private handleSkillEvent(ev: SkillEvent): void {
    const beatIndex = ev.beatIndex ?? 0;
    const facing = _skillScratch1.set(Math.sin(this.charYaw), 0, Math.cos(this.charYaw)).normalize();
    const chestOrigin = _skillScratch2.set(this.charPos.x, this.charPos.y + 1.25, this.charPos.z);

    if (ev.kit === 'normal_sword') {
      if (ev.slot === 1) {
        const hitCenter = _skillScratch3.copy(chestOrigin).addScaledVector(facing, 1.9);
        const hits = this.applySkillAreaDamage(hitCenter, 3.3, ev.beat === 'uppercut' ? 56 : 44, 0x7dd3fc, 28);
        const boltEnd = _skillScratch4;
        if (hits[0]) {
          boltEnd.set(hits[0].position.x, hits[0].position.y + (ev.beat === 'uppercut' ? 2.4 : 1.2), hits[0].position.z);
        } else {
          boltEnd.set(hitCenter.x, hitCenter.y + (ev.beat === 'uppercut' ? 1.8 : 0.1), hitCenter.z);
        }
        this.skills.spawnLightningBolt(ev.worldOrigin, boltEnd, {
          maxAge: 0.3,
          jag: 0.34,
          width: 0.056,
          branches: 3,
          withLight: true,
        });
        if (ev.beat === 'uppercut') {
          this.skills.spawnRadialLightningBurst(boltEnd, 3.2, 6, 0x38bdf8);
          this.world.spawnSlamShockwave(_skillScratch4.set(hitCenter.x, this.charPos.y + 0.1, hitCenter.z), 0x7dd3fc);
          this.cameraShake = 0.2;
        }
        this.sound.playSwordSlash(ev.beat === 'uppercut' ? 3 : 1);
        this.sound.playLightningBolt(ev.beat === 'uppercut' ? 1.2 : 0.9);
      } else if (ev.slot === 2) {
        const targetPos = this.findSkillTargetCenter(16, 9.5);
        const apexPos = _skillScratch3.set(targetPos.x, targetPos.y + 1.28, targetPos.z);
        this.skills.launchShieldBoomerang(ev.worldOrigin, apexPos);
        this.sound.playShieldThrow();
        this.sound.playLightningBolt(0.85);
      } else if (ev.slot === 3) {
        if (ev.beat === 'shield_raise') {
          this.skills.spawnHandChargeAura(0.45, false);
          this.skills.spawnLightningBolt(
            ev.worldOrigin,
            _skillScratch3.copy(ev.worldOrigin).add(_skillScratch4.set(0, 7.5, 0)),
            { maxAge: 0.28, jag: 0.38, width: 0.044, branches: 2, glowHex: 0x7dd3fc },
          );
          this.sound.playLightningBolt(0.75);
        } else {
          // Bring shield down -> sky lightning bolts strike surrounding monsters!
          let targetCount = 0;
          for (let i = 0; i < this.monsters.length && targetCount < _strikeTargetPool.length; i++) {
            const m = this.monsters[i];
            if (m.state === 'dead') continue;
            const d = Math.hypot(m.position.x - this.charPos.x, m.position.z - this.charPos.z);
            if (d <= 15) {
              _strikeTargetPool[targetCount].copy(m.position);
              targetCount++;
            }
          }
          if (targetCount === 0) {
            this.findSkillTargetCenter(15, 5.5, _strikeTargetPool[0]);
            targetCount = 1;
          }
          for (let i = 0; i < targetCount; i++) {
            const tp = _strikeTargetPool[i];
            const skyTop = _skillScratch3.set(
              tp.x + (Math.random() - 0.5) * 1.4,
              tp.y + 15,
              tp.z + (Math.random() - 0.5) * 1.4,
            );
            this.skills.spawnLightningBolt(skyTop, tp, {
              maxAge: 0.38,
              jag: 0.48,
              width: 0.068,
              branches: 3,
              withLight: i === 0,
            });
            this.world.spawnSlamShockwave(tp, 0x38bdf8);
            this.applySkillAreaDamage(tp, 3.6, 78, 0x7dd3fc, 28);
          }
          this.cameraShake = 0.28;
          this.sound.playLightningBolt(1.3);
        }
      } else {
        // Normal Sword Skill 4: 2 giant slashes + forward thrust wave
        if (ev.beat === 'slash1' || ev.beat === 'slash2') {
          const cleaveCenter = _skillScratch3.copy(chestOrigin).addScaledVector(facing, 2.2);
          this.applySkillAreaDamage(cleaveCenter, 3.8, 46, 0xbae6fd, 26);
          const arcStart = _skillScratch4.set(cleaveCenter.x - facing.z * 1.8, cleaveCenter.y + 0.4, cleaveCenter.z + facing.x * 1.8);
          const arcEnd = _skillScratch2.set(cleaveCenter.x + facing.z * 1.8, cleaveCenter.y - 0.3, cleaveCenter.z - facing.x * 1.8);
          this.skills.spawnLightningBolt(arcStart, arcEnd, { maxAge: 0.24, jag: 0.32, width: 0.048, branches: 2 });
          this.sound.playSwordSlash(beatIndex);
          this.sound.playLightningBolt(0.85);
        } else {
          this.skills.launchSwordWave(ev.worldOrigin, facing);
          this.skills.spawnLightningBolt(
            chestOrigin,
            _skillScratch3.copy(chestOrigin).addScaledVector(facing, 4.5),
            {
              maxAge: 0.24,
              jag: 0.3,
              width: 0.05,
              branches: 2,
              withLight: true,
            },
          );
          this.cameraShake = 0.2;
          this.sound.playSwordSlash(3);
          this.sound.playLightningBolt(1.1);
        }
      }
      return;
    }

    if (ev.kit === 'normal_bow') {
      const aimDir = _skillScratch5.set(Math.sin(this.bowAimYaw), 0, Math.cos(this.bowAimYaw)).normalize();
      if (ev.slot === 1) {
        // 3 lightning arrows flying together
        for (const offset of [-0.14, 0, 0.14]) {
          const c = Math.cos(offset);
          const s = Math.sin(offset);
          const dir = _skillScratch3.set(aimDir.x * c - aimDir.z * s, 0.02, aimDir.x * s + aimDir.z * c).normalize();
          this.arrows.launchArrow(ev.worldOrigin, dir, this.monsters, offset === 0 ? this.bowLockedTarget : null, false, false, {
            scale: 1.24,
            speed: 38,
            damage: 48,
            isLightning: true,
            noHoming: offset !== 0,
          });
        }
        this.skills.spawnRadialLightningBurst(ev.worldOrigin, 2.4, 5, 0x38bdf8);
        this.sound.playBowRelease();
        this.sound.playLightningBolt(0.9);
      } else if (ev.slot === 2) {
        // Shoot 3 arrows into the sky + overhead magic rune ring + 3 falling blue lightning arrows
        this.arrows.launchArrow(ev.worldOrigin, ev.forwardDir, this.monsters, null, false, false, {
          isSkyShot: true,
          isLightning: true,
          speed: 34,
          maxAge: 0.38,
        });
        this.sound.playBowRelease();
        if (ev.beatIndex === 0) {
          const targetCenter = this.findSkillTargetCenter(26, 8.5);
          this.skills.spawnSkyArrowRain(targetCenter, this.bowLockedTarget);
          this.sound.playMagicCircle();
        }
      } else if (ev.slot === 3) {
        // Leap somersault ground shot + erupting ground lightning arrows
        const ix = this.charPos.x + facing.x * 2.4;
        const iz = this.charPos.z + facing.z * 2.4;
        const impactCenter = _skillScratch3.set(ix, this.world.surfaceHeightAt(ix, iz), iz);
        const topStart = _skillScratch4.set(this.charPos.x, this.charPos.y + 2.2, this.charPos.z);
        this.skills.spawnLightningBolt(topStart, impactCenter, {
          maxAge: 0.32,
          jag: 0.3,
          width: 0.056,
          branches: 2,
          withLight: true,
        });
        this.skills.spawnGroundArrowEruption(impactCenter, this.world.surfaceHeightAt);
        this.world.spawnSlamShockwave(impactCenter, 0x38bdf8);
        this.applySkillAreaDamage(impactCenter, 5.4, 72, 0x7dd3fc, 30);
        this.cameraShake = 0.24;
        this.sound.playBowRelease();
        this.sound.playLightningBolt(1.2);
      } else {
        // Spin 360 firing radial lightning arrows & radial lightning arcs around player
        const origin = _skillScratch3.set(this.charPos.x, this.charPos.y + 1.35, this.charPos.z);
        const count = 6;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + beatIndex * 0.52;
          const dir = _skillScratch4.set(Math.sin(ang), 0.02, Math.cos(ang));
          const launchOrigin = _skillScratch5.copy(origin).addScaledVector(dir, 0.6);
          this.arrows.launchArrow(launchOrigin, dir, this.monsters, null, false, false, {
            scale: 1.18,
            speed: 34,
            damage: 46,
            isLightning: true,
            noHoming: true,
          });
        }
        this.skills.spawnRadialLightningBurst(origin, 6.4, 8, 0x38bdf8);
        this.sound.playBowRelease();
        this.sound.playLightningBolt(1.0);
      }
      return;
    }

    if (ev.kit === 'seraph_sword') {
      if (ev.slot === 1) {
        if (ev.beat === 'twirl_charge') {
          this.skills.spawnHandChargeAura(0.45, true);
          const lPos = this.character.getLeftHandWorldPos(_skillScratch3);
          const rPos = this.character.getRightHandWorldPos(_skillScratch4);
          _skillScratch5.copy(lPos).addScaledVector(_scratchUp, 2.2);
          this.skills.spawnLightningBolt(lPos, _skillScratch5, { maxAge: 0.38, jag: 0.28, width: 0.042, glowHex: 0xbae6fd });
          _skillScratch5.copy(rPos).addScaledVector(_scratchUp, 2.2);
          this.skills.spawnLightningBolt(rPos, _skillScratch5, { maxAge: 0.38, jag: 0.28, width: 0.042, glowHex: 0x38bdf8 });
          this.sound.playLightningBolt(0.85);
        } else {
          // Arms fling open -> omni-directional lightning explosion
          const burstPos = _skillScratch3.set(this.charPos.x, this.charPos.y + 1.35, this.charPos.z);
          this.skills.spawnRadialLightningBurst(burstPos, 8.2, 12, 0x7dd3fc);
          const groundBurst = _skillScratch4.set(this.charPos.x, this.charPos.y + 0.15, this.charPos.z);
          this.world.spawnSlamShockwave(groundBurst, 0x7dd3fc);
          this.world.spawnSlamShockwave(groundBurst, 0xffffff);
          this.applySkillAreaDamage(this.charPos, 7.6, 88, 0xbae6fd, 36);
          this.cameraShake = 0.3;
          this.sound.playDivineImpact();
        }
      } else if (ev.slot === 2) {
        const hitCenter = _skillScratch3.copy(chestOrigin).addScaledVector(facing, 2.3);
        const isRight = ev.beat === 'right_slash';
        this.applySkillAreaDamage(hitCenter, 4.2, isRight ? 70 : 58, 0xbae6fd, 30);
        const p1 = _skillScratch4.set(hitCenter.x + (isRight ? 2.2 : -2.2), hitCenter.y + 0.8, hitCenter.z + 0.5);
        const p2 = _skillScratch5.set(hitCenter.x + (isRight ? -2.2 : 2.2), hitCenter.y - 0.4, hitCenter.z - 0.5);
        this.skills.spawnLightningBolt(p1, p2, { maxAge: 0.32, jag: 0.38, width: 0.06, branches: 3, withLight: true });
        this.world.spawnSlamShockwave(_skillScratch4.set(hitCenter.x, this.charPos.y + 0.12, hitCenter.z), 0x7dd3fc);
        this.cameraShake = 0.22;
        this.sound.playSwordSlash(isRight ? 3 : 1);
        this.sound.playLightningBolt(1.15);
      } else if (ev.slot === 3) {
        if (ev.beat === 'left_cleave') {
          const cleaveCenter = _skillScratch3.copy(chestOrigin).addScaledVector(facing, 2.0);
          this.applySkillAreaDamage(cleaveCenter, 3.6, 48, 0xbae6fd, 22);
          this.skills.spawnLightningBolt(chestOrigin, cleaveCenter, { maxAge: 0.22, jag: 0.25, width: 0.044 });
          this.sound.playSwordSlash(1);
          this.sound.playLightningBolt(0.8);
        } else if (ev.beat === 'dual_plunge_jump') {
          this.world.spawnPunchSparks(chestOrigin, _scratchUp, 22, 0xbae6fd);
        } else {
          // Dual-sword earth plunge lightning blast
          const groundPos = _skillScratch3.set(
            this.charPos.x,
            this.world.surfaceHeightAt(this.charPos.x, this.charPos.z),
            this.charPos.z,
          );
          _skillScratch4.set(groundPos.x, groundPos.y + 0.6, groundPos.z);
          this.skills.spawnRadialLightningBurst(_skillScratch4, 7.2, 10, 0x38bdf8);
          for (let b = 0; b < 5; b++) {
            const a = (b / 5) * Math.PI * 2;
            const bx = groundPos.x + Math.cos(a) * 2.5;
            const bz = groundPos.z + Math.sin(a) * 2.5;
            const bEnd = _skillScratch4.set(bx, groundPos.y, bz);
            const bTop = _skillScratch5.set(bx, groundPos.y + 12, bz);
            this.skills.spawnLightningBolt(bTop, bEnd, {
              maxAge: 0.38,
              jag: 0.44,
              width: 0.062,
              branches: 2,
              withLight: b === 0,
            });
          }
          this.world.spawnSlamShockwave(groundPos, 0x7dd3fc);
          this.world.spawnSlamShockwave(groundPos, 0xfef08a);
          this.applySkillAreaDamage(groundPos, 6.6, 108, 0xbae6fd, 38);
          this.cameraShake = 0.38;
          this.sound.playDivineImpact();
        }
      } else {
        // Skill 4: 4 light-speed flashes + beat 5 colossal God-Sword drop
        if (ev.beat === 'light_slash') {
          const hitCenter = _skillScratch3.copy(chestOrigin).addScaledVector(facing, 2.5);
          this.applySkillAreaDamage(hitCenter, 4.4, 34, 0xe0f2fe, 18);
          const offX = (Math.random() - 0.5) * 3.4;
          const offZ = (Math.random() - 0.5) * 3.4;
          _skillScratch4.set(hitCenter.x - offX, hitCenter.y + 1.4, hitCenter.z - offZ);
          _skillScratch5.set(hitCenter.x + offX, hitCenter.y - 0.5, hitCenter.z + offZ);
          this.skills.spawnLightningBolt(_skillScratch4, _skillScratch5, {
            maxAge: 0.2,
            jag: 0.3,
            width: 0.048,
            branches: 2,
            withLight: beatIndex === 0,
          });
          this.sound.playSwordSlash((beatIndex % 3) + 1);
          this.sound.playLightningBolt(0.8);
        } else {
          const dropCenter = this.findSkillTargetCenter(16, 4.8);
          this.skills.spawnGodDrop(dropCenter, false);
          this.sound.playMagicCircle();
        }
      }
      return;
    }

    // seraph_bow
    const aimDir = _skillScratch5.set(Math.sin(this.bowAimYaw), 0, Math.cos(this.bowAimYaw)).normalize();
    if (ev.slot === 1) {
      // Giant arrow straight ahead + giant glowing avian wings
      this.skills.spawnWingBurst(ev.worldOrigin, aimDir);
      this.arrows.launchArrow(ev.worldOrigin, aimDir, this.monsters, this.bowLockedTarget, false, true, {
        scale: 2.55,
        speed: 45,
        damage: 115,
        isLightning: true,
        hitRadius: 2.1,
      });
      this.skills.spawnRadialLightningBurst(ev.worldOrigin, 3.6, 6, 0x7dd3fc);
      this.cameraShake = 0.22;
      this.sound.playBowRelease();
      this.sound.playLightningBolt(1.25);
    } else if (ev.slot === 2) {
      // Sky shot + Colossal celestial arrow drop
      this.arrows.launchArrow(ev.worldOrigin, ev.forwardDir, this.monsters, null, false, true, {
        isSkyShot: true,
        isLightning: true,
        scale: 1.5,
        speed: 38,
        maxAge: 0.36,
      });
      const dropCenter = this.findSkillTargetCenter(26, 8.5);
      this.skills.spawnGodDrop(dropCenter, true);
      this.sound.playBowRelease();
      this.sound.playMagicCircle();
    } else if (ev.slot === 3) {
      // 3 shots: normal, 360 spin, leap-backward shot
      const scale = beatIndex === 1 ? 1.28 : beatIndex === 2 ? 1.55 : 1.9;
      const dmg = beatIndex === 1 ? 54 : beatIndex === 2 ? 68 : 88;
      this.arrows.launchArrow(ev.worldOrigin, aimDir, this.monsters, this.bowLockedTarget, false, true, {
        scale,
        speed: 40,
        damage: dmg,
        isLightning: true,
        hitRadius: beatIndex === 3 ? 1.75 : 1.35,
      });
      if (beatIndex >= 2) {
        this.skills.spawnRadialLightningBurst(ev.worldOrigin, beatIndex === 3 ? 5.2 : 3.6, 7, 0x38bdf8);
      }
      this.sound.playBowRelease();
      this.sound.playLightningBolt(0.85 + beatIndex * 0.15);
    } else {
      // Stand raising bow/hands skyward + Ground & Sky Magic Rune Rings + Lightning Prison Cage Compress
      const cageCenter = this.findSkillTargetCenter(22, 6.5);
      this.skills.spawnHandChargeAura(1.9, true);
      this.skills.spawnLightningCage(cageCenter, cageCenter.y);
      this.sound.playMagicCircle();
      this.sound.playLightningBolt(1.2);
    }
  }

  private startAirSpecialFromJump(): void {
    if (this.character.weaponMode === 'bow') {
      const facing = _moveVec.set(Math.sin(this.charYaw), 0, Math.cos(this.charYaw));
      const target = this.arrows.findBestTarget(this.charPos, facing, this.monsters);
      this.bowLockedTarget = target;
      if (target) {
        this.bowAimYaw = Math.atan2(target.position.x - this.charPos.x, target.position.z - this.charPos.z);
      } else {
        this.bowAimYaw = this.charYaw;
      }
      if (this.character.triggerBowAirVolley()) {
        if (this.verticalVel < 4.8) {
          this.verticalVel = 5.4;
        }
        this.sound.playBowDraw();
      }
      return;
    }

    if (this.character.triggerPlungeSlash()) {
      if (this.verticalVel > -1.0 && this.verticalVel < 4.5) {
        this.verticalVel = 5.2;
      }
      this.sound.playSwordSlash(2);
    }
  }

  public triggerAttack(): void {
    if (this.isPlayerDead || this.character.isTransforming()) return;
    const now = performance.now() * 0.001;
    this.lastAttackPressTime = now;

    // Simultaneous Jump + Attack OR airborne Attack -> Front-Flip Sword Stab OR Single Mid-Air 3-Arrow Bow Volley!
    if (!this.isGrounded || this.jumpCrouchTimer > 0 || now - this.lastJumpPressTime <= 0.24) {
      if (this.character.weaponMode === 'bow' && !this.character.canTriggerBowAirVolley()) {
        return;
      }
      if (this.isGrounded) {
        this.launchJumpNow(this.character.weaponMode === 'bow' ? 1.06 : 1.04);
      }
      this.startAirSpecialFromJump();
      return;
    }

    const started = this.character.triggerAttack();
    if (started) {
      if (this.character.weaponMode === 'bow') {
        const facing = _moveVec.set(Math.sin(this.charYaw), 0, Math.cos(this.charYaw));
        const target = this.arrows.findBestTarget(this.charPos, facing, this.monsters);
        this.bowLockedTarget = target;
        if (target) {
          this.bowAimYaw = Math.atan2(target.position.x - this.charPos.x, target.position.z - this.charPos.z);
        } else {
          this.bowAimYaw = this.charYaw;
        }
        this.sound.playBowDraw();
      } else if (this.character.armorEquipped || this.character.transformed) {
        this.sound.playSwordSlash(this.character.currentCombo);
        if (this.character.currentCombo === 3) {
          this.sound.playShieldBash();
        }
      } else {
        this.sound.playPunchWhoosh(this.character.currentCombo);
      }
    }
  }

  public triggerPunch(): void {
    this.triggerAttack();
  }

  public setArmorEquipped(equipped: boolean): void {
    this.character.setArmorEquipped(equipped);
  }

  public setWeaponMode(mode: WeaponMode): void {
    this.character.setWeaponMode(mode);
  }

  public toggleWeaponMode(): WeaponMode {
    const next: WeaponMode = this.character.weaponMode === 'sword' ? 'bow' : 'sword';
    this.character.setWeaponMode(next);
    return next;
  }

  public setCameraPreset(preset: CameraPreset): void {
    if (preset === 'close') {
      this.targetCamDist = BASE_CAM_DIST * 0.65;
      this.targetCamPitch = 0.2;
      this.camLookOffsetY = 1.55;
    } else if (preset === 'standard') {
      this.targetCamDist = BASE_CAM_DIST;
      this.targetCamPitch = 0.24;
      this.camLookOffsetY = 1.48;
    } else {
      // Wide scenic view tilted gently upward to showcase both character and Floating Castle
      this.targetCamDist = BASE_CAM_DIST * 2.2;
      this.targetCamPitch = 0.14;
      this.camLookOffsetY = 1.85;
    }
  }

  public setZoomMultiplier(mult: number): void {
    const clamped = THREE.MathUtils.clamp(mult, MIN_CAM_DIST / BASE_CAM_DIST, 5.0);
    this.targetCamDist = clamped * BASE_CAM_DIST;
  }

  public adjustZoomMultiplier(delta: number): void {
    const current = this.targetCamDist / BASE_CAM_DIST;
    this.setZoomMultiplier(current + delta);
  }

  public applySettings(next: GameSettings): void {
    const prevQuality = this.settings.quality;
    const prevHdr = this.settings.hdrEnabled;
    this.settings = { ...next };

    if (prevQuality !== next.quality) {
      const targetDpr = this.isSoftwareGl
        ? 1
        : next.quality === 'low'
          ? 1
          : next.quality === 'medium'
            ? Math.min(window.devicePixelRatio, 1.35)
            : Math.min(window.devicePixelRatio, 2);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setPixelRatio(targetDpr);
      this.renderer.setSize(w, h);
      if (this.composer) {
        this.composer.setPixelRatio(targetDpr);
        this.composer.setSize(w, h);
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
      }

      const shadowsOn = !this.isSoftwareGl && next.quality !== 'low';
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sunLight.castShadow = shadowsOn;
      const targetShadowSize = next.quality === 'high' ? 2048 : 1024;
      if (shadowsOn && this.sunLight.shadow.mapSize.x !== targetShadowSize) {
        this.sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      this.renderer.shadowMap.needsUpdate = true;

      this.grassField.setQuality(next.quality);
      this.world.setQuality(next.quality);
      this.skills.setQuality(next.quality);
      this.arrows.setQuality(next.quality);
    }

    if (prevHdr !== next.hdrEnabled || prevQuality !== next.quality) {
      this.updateLightingAndPost();
    }
  }

  private updateLightingAndPost(): void {
    const mode = this.atmosphere;
    const hdr = this.settings.hdrEnabled;
    const q = this.settings.quality;

    this.renderer.toneMapping = hdr ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;

    if (mode === 'day') {
      this.scene.environment = this.dayEnvRT.texture;
      this.scene.environmentIntensity = hdr ? 1.15 : 0.85;
      this.sunLight.color.set(0xfff0d4);
      this.sunLight.intensity = hdr ? 2.35 : 1.72;
      this.hemiLight.color.set(0xbbe6ff);
      this.hemiLight.groundColor.set(0x355c32);
      this.hemiLight.intensity = hdr ? 0.82 : 0.68;
      this.rimLight.color.set(0x7ee8fa);
      this.rimLight.intensity = hdr ? 0.62 : 0.42;
      this.renderer.toneMappingExposure = hdr ? 1.12 : 1.0;
      if (this.bloomPass) {
        this.bloomPass.strength = q === 'low' ? 0.12 : q === 'medium' ? 0.18 : 0.24;
        this.bloomPass.threshold = 0.96;
      }
    } else {
      this.scene.environment = this.twilightEnvRT.texture;
      this.scene.environmentIntensity = hdr ? 1.05 : 0.78;
      this.sunLight.color.set(0xa5b4fc);
      this.sunLight.intensity = hdr ? 1.38 : 1.12;
      this.hemiLight.color.set(0x38bdf8);
      this.hemiLight.groundColor.set(0x142621);
      this.hemiLight.intensity = hdr ? 0.7 : 0.62;
      this.rimLight.color.set(0x5eead4);
      this.rimLight.intensity = hdr ? 0.72 : 0.52;
      this.renderer.toneMappingExposure = hdr ? 1.2 : 1.0;
      if (this.bloomPass) {
        this.bloomPass.strength = q === 'low' ? 0.18 : q === 'medium' ? 0.26 : 0.34;
        this.bloomPass.threshold = 0.86;
      }
    }
  }

  public setAtmosphere(mode: AtmosphereMode): void {
    this.atmosphere = mode;
    this.world.setAtmosphere(mode);
    this.updateLightingAndPost();
  }

  public resetCharacterPosition(): void {
    this.charPos.set(0, this.world.surfaceHeightAt(0, 12), 12);
    this.charYaw = Math.PI;
    this.verticalVel = 0;
    this.jumpCrouchTimer = 0;
    this.character.clearJumpCrouch();
    this.isGrounded = true;
    this.camYaw = 0;
    this.setCameraPreset('standard');
    this.snapCameraToCharacter();
  }

  public respawnPlayer(): void {
    this.isPlayerDead = false;
    this.playerDeathTimer = 0;
    this.playerHp = this.getPlayerStats().maxHp;
    this.hurtFlash = 0;
    this.timeSinceLastHurt = 10;
    this.currentSpeed = 0;
    this.keys.clear();
    this.joystickVec.x = 0;
    this.joystickVec.y = 0;
    this.character.revive();
    this.resetCharacterPosition();
    this.sound.playRevive();
    this.world.spawnPunchSparks(
      _scratchOrigin.set(this.charPos.x, this.charPos.y + 1.0, this.charPos.z),
      _scratchUp,
      26,
      0xfef08a,
    );
  }

  private executePlungeGroundImpact(groundY: number): void {
    this.character.notifyPlungeLanded();
    this.sound.playPlungeSlam();
    this.cameraShake = 0.28;
    this.smoothCamPos.y -= 0.14;

    const impactPos = _scratchOrigin.set(this.charPos.x, groundY, this.charPos.z);
    const forwardDir = _scratchDir.set(Math.sin(this.charYaw), 0.2, Math.cos(this.charYaw)).normalize();
    this.world.spawnSlamShockwave(impactPos, 0x7ef9ff);

    const plungeReach = this.character.transformed ? 5.25 : 4.75;
    const plungeDmg = this.character.transformed ? 90 : this.character.armorEquipped ? 72 : 52;

    for (const cr of this.world.crystals) {
      const dist = Math.hypot(cr.position.x - impactPos.x, cr.position.z - impactPos.z);
      if (dist < plungeReach) {
        cr.hitFlash = 1.0;
        cr.hitVelocity = (Math.random() > 0.5 ? 1 : -1) * 20;
        this.manaHits++;
        this.awardExp(6);
        this.sound.playCrystalHit();
        this.world.spawnPunchSparks(cr.position, forwardDir, 32, 0x7ef9ff);
      }
    }

    for (const m of this.monsters) {
      if (m.state === 'dead') continue;
      const dx = m.position.x - impactPos.x;
      const dy = m.position.y - impactPos.y;
      const dz = m.position.z - impactPos.z;
      const dist = Math.hypot(dx, dy * 0.5, dz);
      if (dist < plungeReach + m.stats.bodyRadius * 0.65) {
        this.damageMonster(m, plungeDmg, forwardDir, 0xfde047, 24);
      }
    }
  }

  private startLoop(): void {
    this.lastFrameMs = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;

      if (!this.isSoftwareGl) {
        const nowMs = performance.now();
        const targetInterval = 1000 / Math.max(30, this.settings.targetFps);
        const deltaMs = nowMs - this.lastFrameMs;

        // Smooth FPS pacing: skip frames early when below target interval
        if (deltaMs < targetInterval - 1.5) {
          this.frameId = requestAnimationFrame(tick);
          return;
        }

        // Catch up cleanly without phase drift or spiral-of-death
        this.lastFrameMs =
          deltaMs > targetInterval * 2.5 ? nowMs : nowMs - (deltaMs % targetInterval);
        const dt = Math.min(deltaMs * 0.001, 0.05);
        this.simElapsed += dt;

        if (!this.contextLost) {
          this.stepSimulation(dt, this.simElapsed);
          if (this.settings.hdrEnabled && this.composer) {
            this.composer.render();
          } else {
            this.renderer.render(this.scene, this.camera);
          }
        }
        this.frameId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.simElapsed += dt;
      if (!this.contextLost) {
        this.stepSimulation(dt, this.simElapsed);
        this.renderer.render(this.scene, this.camera);
      }
      afterDraw(tick);
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stepSimulation(dt: number, elapsed: number): void {
    // 1. Combine Virtual Joystick + Keyboard Input (suppressed while knight is fallen)
    let ix = this.isPlayerDead ? 0 : this.joystickVec.x;
    let iy = this.isPlayerDead ? 0 : this.joystickVec.y;
    let keyMag = 0;

    let kx = 0;
    let ky = 0;
    if (!this.isPlayerDead) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    }

    if (kx !== 0 || ky !== 0) {
      const kLen = Math.hypot(kx, ky);
      const shiftRun = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      keyMag = shiftRun ? 1.0 : 0.48; // Keyboard defaults to smooth walk, Shift = run!
      ix = (kx / kLen) * keyMag;
      iy = (ky / kLen) * keyMag;
    }

    const inputMag = this.isPlayerDead ? 0 : Math.min(Math.hypot(ix, iy), 1);
    const isRunning = inputMag > 0.58;
    const walkSpeed = 3.4;
    const runSpeed = 7.6;

    let targetSpeed = 0;
    if (inputMag > 0.05) {
      if (isRunning) {
        targetSpeed = THREE.MathUtils.lerp(walkSpeed, runSpeed, (inputMag - 0.58) / 0.42);
      } else {
        targetSpeed = THREE.MathUtils.lerp(1.4, walkSpeed, inputMag / 0.58);
      }
    }
    const inBowAction = !this.isPlayerDead && this.character.isInBowAction();
    if (inBowAction) {
      targetSpeed *= 0.32;
    } else if (this.character.isSkillActive()) {
      targetSpeed *= 0.24;
    } else if (this.character.isSliding()) {
      targetSpeed *= 0.22;
    }
    this.currentSpeed = THREE.MathUtils.damp(this.currentSpeed, targetSpeed, 10, dt);

    // 2. Camera-relative horizontal movement vector
    if (inputMag > 0.05 && this.currentSpeed > 0.05) {
      // Camera forward on XZ plane is (-sin(camYaw), -cos(camYaw)); right is (cos(camYaw), -sin(camYaw))
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      const forwardInput = -iy; // joystick up (y < 0) => forward
      const rightInput = ix;

      const worldDirX = rightInput * cosY - forwardInput * sinY;
      const worldDirZ = -rightInput * sinY - forwardInput * cosY;
      _moveVec.set(worldDirX, 0, worldDirZ).normalize();

      this.charPos.x += _moveVec.x * this.currentSpeed * dt;
      this.charPos.z += _moveVec.z * this.currentSpeed * dt;

      // Rotate character smoothly toward movement direction unless aiming bow!
      if (!inBowAction) {
        const targetYaw = Math.atan2(_moveVec.x, _moveVec.z);
        this.charYaw += shortestAngleDiff(this.charYaw, targetYaw) * Math.min(1, dt * 12);
      }

      // Subtle grass footsteps (suppressed while airborne, sliding, or floating in Seraphic form)
      if (this.isGrounded && !this.character.isSliding() && !this.character.transformed) {
        this.footstepTimer -= dt * (isRunning ? 1.75 : 1.05);
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.42;
          this.sound.playFootstep(isRunning);
        }
      }
    }

    // 2a. Smooth realistic character turn toward arrow aim target while drawing & releasing bow
    if (inBowAction) {
      if (this.bowLockedTarget && this.bowLockedTarget.state !== 'dead') {
        const dx = this.bowLockedTarget.position.x - this.charPos.x;
        const dz = this.bowLockedTarget.position.z - this.charPos.z;
        const horizDist = Math.max(1.2, Math.hypot(dx, dz));
        const dy = this.bowLockedTarget.position.y + 1.25 - (this.charPos.y + 1.38);
        this.bowAimYaw = Math.atan2(dx, dz);
        this.character.setBowAimPitch(Math.atan2(dy, horizDist));
      } else {
        this.character.setBowAimPitch(0);
      }
      const turnAlpha = 1 - Math.exp(-18 * dt);
      this.charYaw += shortestAngleDiff(this.charYaw, this.bowAimYaw) * turnAlpha;
    } else {
      this.character.setBowAimPitch(0);
    }

    // 2b. Combat Lunge, Backward Leap, Slide Impulse & Aerial Plunge Momentum along facing direction
    const plungeForward = this.character.isPlunging() && !this.isGrounded ? 4.4 : 0;
    const totalForwardImpulse =
      this.character.combatForwardSpeed + this.character.slideForwardSpeed + plungeForward;
    if (Math.abs(totalForwardImpulse) > 0.05) {
      this.charPos.x += Math.sin(this.charYaw) * totalForwardImpulse * dt;
      this.charPos.z += Math.cos(this.charYaw) * totalForwardImpulse * dt;
    }

    // Emit crisp turf sparks while sliding across the meadow
    if (this.character.isSliding()) {
      this.slideSparkTimer -= dt;
      if (this.slideSparkTimer <= 0) {
        this.slideSparkTimer = 0.08;
        const backDir = _moveVec.set(-Math.sin(this.charYaw), 0.3, -Math.cos(this.charYaw)).normalize();
        _scratchOrigin.set(this.charPos.x, this.charPos.y + 0.12, this.charPos.z);
        this.world.spawnPunchSparks(_scratchOrigin, backDir, 5, 0xd9f99d);
      }
    }

    // 3. Collision resolution with trees, rocks, crystals, and natural outer perimeter
    const playerRadius = 0.42;
    for (const col of this.world.colliders) {
      const dx = this.charPos.x - col.x;
      const dz = this.charPos.z - col.z;
      const dist = Math.hypot(dx, dz);
      const minDist = col.radius + playerRadius;
      if (dist < minDist && dist > 0.0001) {
        const push = minDist - dist;
        this.charPos.x += (dx / dist) * push;
        this.charPos.z += (dz / dist) * push;
      }
    }

    const radialDist = Math.hypot(this.charPos.x, this.charPos.z);
    const maxPlayable = PLAYABLE_RADIUS - 2.5;
    if (radialDist > maxPlayable) {
      const s = maxPlayable / radialDist;
      this.charPos.x *= s;
      this.charPos.z *= s;
    }

    // Check skill-triggered aerial launches (Normal Bow 3 somersault, Seraph Sword 3 dual plunge)
    const skillJumpVel = this.character.consumeSkillJumpVel();
    if (skillJumpVel !== null) {
      this.isGrounded = false;
      this.verticalVel = skillJumpVel;
      this.character.setAirborneState(false, this.verticalVel, false);
      this.sound.playJump();
    }

    // Pre-jump crouch anticipation launch check
    if (this.jumpCrouchTimer > 0 && this.isGrounded) {
      this.jumpCrouchTimer -= dt;
      if (this.jumpCrouchTimer <= 0) {
        this.launchJumpNow(1.0);
      }
    }

    // Vertical Kinematics: True Jump / Hover Volley / Front-Flip Plunge + Grounding
    const gy = this.world.surfaceHeightAt(this.charPos.x, this.charPos.z, this.charPos.y);
    if (this.isGrounded) {
      if (this.charPos.y > gy + 0.55) {
        // Stepped off a platform edge -> fall smoothly
        this.isGrounded = false;
        this.verticalVel = 0;
        this.character.setAirborneState(false, 0, false);
      } else {
        this.charPos.y = THREE.MathUtils.damp(this.charPos.y, gy, gy > this.charPos.y ? 24 : 18, dt);
        this.character.setAirborneState(true, 0, false);
      }
    } else {
      const inAirVolley = this.character.isInBowAirVolley();
      const plungingNow = this.character.isPlunging();

      if (inAirVolley) {
        // Buoyant acrobatic mid-air suspension while firing 3 downward arrows
        this.verticalVel -= this.gravity * 0.22 * dt;
        if (this.verticalVel < -1.1) {
          this.verticalVel = THREE.MathUtils.damp(this.verticalVel, -1.1, 10, dt);
        }
      } else {
        const gScale = plungingNow && this.verticalVel < 0.8 ? 1.72 : 1.0;
        this.verticalVel -= this.gravity * gScale * dt;
        if (plungingNow && this.verticalVel < 0.2) {
          this.verticalVel = Math.min(this.verticalVel, -12.4);
        }
      }

      this.charPos.y += this.verticalVel * dt;

      if (this.charPos.y <= gy) {
        const impactVy = this.verticalVel;
        this.charPos.y = gy;
        this.verticalVel = 0;
        this.isGrounded = true;
        this.lastJumpPressTime = -10;
        this.lastAttackPressTime = -10;

        if (plungingNow) {
          this.executePlungeGroundImpact(gy);
        } else if (this.character.isSkillActive()) {
          this.character.notifySkillPlungeLanded();
        } else if (impactVy < -3.0) {
          this.sound.playLand();
        }
        this.character.setAirborneState(true, impactVy, true);
      } else {
        this.character.setAirborneState(false, this.verticalVel, false);
      }
    }

    this.character.group.position.copy(this.charPos);
    this.character.group.rotation.y = this.charYaw;

    // 4. Update Character Articulated Animations & Sword/Shield or Bow Hit Detection + 16-Skill Events
    this.character.update(dt, inputMag, isRunning, (impact) => {
      if (impact.weapon === 'bow') {
        this.sound.playBowRelease();
        const isDivineBow = this.character.transformed;
        const sparkHex = isDivineBow ? 0xbae6fd : 0x7ef9ff;
        if (impact.isAerialVolley) {
          const shotIdx = impact.volleyShotIndex ?? 1;
          const spreadAngle = (shotIdx - 1) * 0.14;
          const dir = impact.forwardDir.clone();
          const cosA = Math.cos(spreadAngle);
          const sinA = Math.sin(spreadAngle);
          const rx = dir.x * cosA - dir.z * sinA;
          const rz = dir.x * sinA + dir.z * cosA;
          dir.set(rx, Math.min(dir.y, -0.42), rz).normalize();

          this.world.spawnPunchSparks(impact.worldOrigin, dir, isDivineBow ? 24 : 18, sparkHex);
          this.arrows.launchArrow(
            impact.worldOrigin,
            dir,
            this.monsters,
            this.bowLockedTarget,
            true,
            isDivineBow,
          );
        } else {
          this.world.spawnPunchSparks(impact.worldOrigin, impact.forwardDir, isDivineBow ? 20 : 14, sparkHex);
          this.arrows.launchArrow(
            impact.worldOrigin,
            impact.forwardDir,
            this.monsters,
            this.bowLockedTarget,
            false,
            isDivineBow,
          );
        }
        return;
      }

      const sparkTint = this.character.transformed
        ? 0xbae6fd
        : impact.comboStep === 3
          ? 0xfde047
          : 0x8ef9ff;
      this.world.spawnPunchSparks(impact.worldOrigin, impact.forwardDir, impact.comboStep === 3 ? 30 : 20, sparkTint);

      // Subtle camera recoil on heavy shield bash / cleave
      if (impact.isShieldBash) {
        this.smoothCamPos.y += 0.08;
      }

      const hasBlade = this.character.armorEquipped || this.character.transformed;
      const reachBonus = this.character.transformed ? 0.65 : 0;
      const dmgBonus = this.character.transformed ? 20 : 0;
      const reach =
        (hasBlade
          ? impact.comboStep === 2 ? 3.35 : impact.comboStep === 3 ? 3.25 : 2.95
          : impact.comboStep === 2 ? 2.65 : 2.35) + reachBonus;
      const baseDmg =
        (hasBlade
          ? impact.comboStep === 3 ? 58 : impact.comboStep === 2 ? 40 : 34
          : impact.comboStep === 3 ? 38 : 24) + dmgBonus;

      // Check attack hits against interactive Mana Crystals
      for (const cr of this.world.crystals) {
        const hitDist = cr.position.distanceTo(impact.worldOrigin);
        if (hitDist < reach) {
          cr.hitFlash = 1.0;
          cr.hitVelocity = (Math.random() > 0.5 ? 1 : -1) * (impact.comboStep === 3 ? 18 : 13);
          this.manaHits++;
          this.awardExp(6);
          this.sound.playCrystalHit();
          this.world.spawnPunchSparks(cr.position, impact.forwardDir, 30);
        }
      }

      // Check attack hits against Lv.3 / Lv.5 / Boss Lv.10 Monsters
      for (const m of this.monsters) {
        if (m.state === 'dead') continue;
        const mCenterY = m.position.y + m.stats.hpBarHeight * 0.48;
        const dx = m.position.x - impact.worldOrigin.x;
        const dy = (mCenterY - impact.worldOrigin.y) * 0.72;
        const dz = m.position.z - impact.worldOrigin.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < reach + m.stats.bodyRadius * 0.7) {
          this.damageMonster(m, baseDmg, impact.forwardDir, sparkTint, 22);
        }
      }
    }, (ev) => {
      this.handleSkillEvent(ev);
    });

    // 4-T. Handle Seraphic Transformation Burst (Small Leap + Fantasy Radial Shockwave & Spark Shower)
    if (this.character.consumeTransformBurstEvent()) {
      const burstOrigin = _scratchOrigin.set(this.charPos.x, this.charPos.y + 0.06, this.charPos.z);
      if (this.character.transformed) {
        if (this.isGrounded) {
          this.isGrounded = false;
          this.verticalVel = 7.1; // Small majestic fantasy leap as arms burst wide!
          this.character.setAirborneState(false, this.verticalVel, false);
        }
        this.cameraShake = 0.18;
        this.world.spawnSlamShockwave(burstOrigin, 0x7dd3fc);
        this.world.spawnPunchSparks(
          _scratchOrigin.set(this.charPos.x, this.charPos.y + 1.25, this.charPos.z),
          _scratchUp,
          36,
          0xfef08a,
        );
      } else {
        this.world.spawnPunchSparks(
          _scratchOrigin.set(this.charPos.x, this.charPos.y + 1.15, this.charPos.z),
          _scratchDir.set(0, 0.8, 0),
          18,
          0xbae6fd,
        );
      }
    }

    // 4a. Update Flying Arrows & Homing Monster Impacts
    this.arrows.update(dt, this.monsters, this.world.crystals, {
      getSurfaceHeight: this.world.surfaceHeightAt,
      spawnSparks: this.world.spawnPunchSparks,
      onMonsterHit: (m, dmg, _hitPos, dir) => {
        this.damageMonster(m, dmg, dir, 0xfde047, 24);
      },
      onCrystalHit: (cr) => {
        cr.hitFlash = 1.0;
        cr.hitVelocity = (Math.random() > 0.5 ? 1 : -1) * 15;
        this.manaHits++;
        this.awardExp(6);
        this.sound.playCrystalHit();
      },
      onVolleyGroundHit: (hitPos) => {
        this.world.spawnSlamShockwave(hitPos, 0x67e8f9);
        this.sound.playCrystalHit();
        const blastRadius = 2.45;
        for (const m of this.monsters) {
          if (m.state === 'dead') continue;
          const dist = Math.hypot(m.position.x - hitPos.x, m.position.z - hitPos.z);
          if (dist < blastRadius + m.stats.bodyRadius * 0.6) {
            this.damageMonster(m, 26, _scratchUp, 0x7dd3fc, 16);
          }
        }
        for (const cr of this.world.crystals) {
          if (Math.hypot(cr.position.x - hitPos.x, cr.position.z - hitPos.z) < blastRadius) {
            cr.hitFlash = 1.0;
            cr.hitVelocity = (Math.random() > 0.5 ? 1 : -1) * 16;
            this.manaHits++;
            this.awardExp(6);
          }
        }
      },
      onLightningArc: (from, to, isGiant) => {
        this.skills.spawnLightningBolt(from, to, {
          maxAge: 0.16,
          jag: isGiant ? 0.34 : 0.2,
          width: isGiant ? 0.048 : 0.028,
          branches: isGiant ? 2 : 1,
          glowHex: 0x38bdf8,
        });
      },
    });

    // 4a-S. Update 16-Skill 3D Lightning & Magic VFX
    this.skills.update(dt, this.charPos, this.monsters, this.world.crystals, {
      getSurfaceHeight: this.world.surfaceHeightAt,
      getLeftHandWorldPos: (out) => this.character.getLeftHandWorldPos(out),
      getRightHandWorldPos: (out) => this.character.getRightHandWorldPos(out),
      spawnSparks: this.world.spawnPunchSparks,
      spawnShockwave: this.world.spawnSlamShockwave,
      onMonsterHit: (m, dmg, _hitPos, dir) => {
        this.damageMonster(m, dmg, dir, 0x7dd3fc, 22);
      },
      onCrystalHit: (cr) => {
        cr.hitFlash = 1.0;
        cr.hitVelocity = (Math.random() > 0.5 ? 1 : -1) * 18;
        this.manaHits++;
        this.awardExp(6);
        this.sound.playCrystalHit();
      },
      onCameraShake: (amount) => {
        this.cameraShake = Math.max(this.cameraShake, amount);
      },
      onShieldReturned: () => {
        this.character.restoreShieldVisibility();
      },
      onPlaySound: (kind) => {
        if (kind === 'lightning') this.sound.playLightningBolt(1.0);
        else if (kind === 'catch') this.sound.playShieldCatch();
        else if (kind === 'magic') this.sound.playMagicCircle();
        else if (kind === 'divine') this.sound.playDivineImpact();
        else if (kind === 'compress') this.sound.playCageCompress();
        else this.sound.playSwordSlash(2);
      },
    });

    // 4b. Boss Lv.10 5-Minute Periodic Spawn Cycle
    this.bossSpawnTimer -= dt;
    if (this.bossSpawnTimer <= 0) {
      this.bossSpawnTimer = BOSS_SPAWN_INTERVAL_SEC;
      if (this.bossMonster && this.bossMonster.state === 'dead') {
        this.bossMonster.forceRespawn(0, -34);
        _scratchOrigin.set(0, this.world.surfaceHeightAt(0, -34) + 0.15, -34);
        this.world.spawnSlamShockwave(_scratchOrigin, 0xff4518);
        this.world.spawnPunchSparks(_scratchOrigin, _scratchUp, 40, 0xfbbf24);
        this.sound.playBossSpawn();
        this.cameraShake = Math.max(this.cameraShake, 0.25);
      }
    }

    // 4c. Update Monsters AI & Handle Monster Attacks Against Player
    const playerStats = this.getPlayerStats();
    const currentMaxHp = playerStats.maxHp;
    if (this.playerHp > currentMaxHp) {
      this.playerHp = currentMaxHp;
    }

    if (this.levelUpBannerTimer > 0) {
      this.levelUpBannerTimer = Math.max(0, this.levelUpBannerTimer - dt);
    }
    if (this.isPlayerDead) {
      this.playerDeathTimer += dt;
    }
    this.timeSinceLastHurt += dt;
    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.8);
    }
    if (!this.isPlayerDead && this.timeSinceLastHurt > 5.0 && this.playerHp < currentMaxHp) {
      this.playerHp = Math.min(currentMaxHp, this.playerHp + (7 + this.playerLevel * 0.8) * dt);
    }

    this.lodFrameCounter = (this.lodFrameCounter + 1) % 3;
    const onMonsterAttack = (attackEv: {
      origin: THREE.Vector3;
      atk: number;
      level: number;
      attackMult: number;
      isBossSlam?: boolean;
    }) => {
      if (attackEv.isBossSlam) {
        _scratchOrigin.set(attackEv.origin.x, attackEv.origin.y + 0.12, attackEv.origin.z);
        this.world.spawnSlamShockwave(_scratchOrigin, 0xff4518);
        this.cameraShake = Math.max(this.cameraShake, 0.34);
      }
      if (this.isPlayerDead) return;
      const dmg = calculateMonsterDamage(
        attackEv.atk,
        attackEv.level,
        attackEv.attackMult,
        this.getPlayerStats(),
      );
      this.playerHp = Math.max(0, this.playerHp - dmg);
      this.timeSinceLastHurt = 0;
      this.hurtFlash = 1.0;

      _scratchOrigin.set(this.charPos.x, this.charPos.y + 1.25, this.charPos.z);
      this.pushDamagePopup(_scratchOrigin, dmg, Boolean(attackEv.isBossSlam), true);
      _scratchDir.copy(_scratchOrigin).sub(attackEv.origin).normalize();
      this.world.spawnPunchSparks(_scratchOrigin, _scratchDir, 14, 0xff7b47);

      if (this.playerHp <= 0) {
        this.isPlayerDead = true;
        this.playerDeathTimer = 0;
        this.currentSpeed = 0;
        this.jumpCrouchTimer = 0;
        this.keys.clear();
        this.joystickVec.x = 0;
        this.joystickVec.y = 0;
        this.character.triggerDeath();
        this.sound.playPlayerDeath();
      } else {
        this.sound.playPlayerHurt();
      }
    };

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      const dxM = m.position.x - this.charPos.x;
      const dzM = m.position.z - this.charPos.z;
      const distSq = dxM * dxM + dzM * dzM;

      // Distance-LOD throttling: patrol monsters > 42m away update every 3rd frame cleanly
      let stepDt = dt;
      if (!m.isBoss && m.state === 'patrol' && distSq > 1764) {
        const acc = (this.monsterLodDt.get(m) ?? 0) + dt;
        if (i % 3 !== this.lodFrameCounter) {
          this.monsterLodDt.set(m, acc);
          continue;
        }
        this.monsterLodDt.set(m, 0);
        stepDt = Math.min(acc, 0.1);
      }

      m.update(
        stepDt,
        this.charPos,
        this.camera.position,
        this.world.colliders,
        onMonsterAttack,
        this.world.surfaceHeightAt,
        !this.isPlayerDead,
      );
    }

    // 5. Update Third-Person Follow Camera (smooth damping + terrain safety + up to 5x zoom)
    const activeCamDist = this.isPlayerDead ? Math.min(this.targetCamDist, 5.2) : this.targetCamDist;
    const activeCamPitch = this.isPlayerDead ? 0.18 : this.targetCamPitch;
    const activeLookOffsetY = this.isPlayerDead ? 0.92 : this.camLookOffsetY;
    this.camDist = THREE.MathUtils.damp(this.camDist, activeCamDist, 9, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, activeCamPitch, 9, dt);

    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;

    _camTarget.set(this.charPos.x, this.charPos.y + activeLookOffsetY, this.charPos.z);
    _desiredCamPos.set(
      this.charPos.x + Math.sin(this.camYaw) * horiz,
      this.charPos.y + activeLookOffsetY + vert,
      this.charPos.z + Math.cos(this.camYaw) * horiz,
    );

    const terrainUnderCam = this.world.surfaceHeightAt(_desiredCamPos.x, _desiredCamPos.z) + 0.9;
    if (_desiredCamPos.y < terrainUnderCam) {
      _desiredCamPos.y = terrainUnderCam;
    }

    this.smoothCamLook.x = THREE.MathUtils.damp(this.smoothCamLook.x, _camTarget.x, 12, dt);
    this.smoothCamLook.y = THREE.MathUtils.damp(this.smoothCamLook.y, _camTarget.y, 12, dt);
    this.smoothCamLook.z = THREE.MathUtils.damp(this.smoothCamLook.z, _camTarget.z, 12, dt);

    this.smoothCamPos.x = THREE.MathUtils.damp(this.smoothCamPos.x, _desiredCamPos.x, 10, dt);
    this.smoothCamPos.y = THREE.MathUtils.damp(this.smoothCamPos.y, _desiredCamPos.y, 10, dt);
    this.smoothCamPos.z = THREE.MathUtils.damp(this.smoothCamPos.z, _desiredCamPos.z, 10, dt);

    this.camera.position.copy(this.smoothCamPos);
    if (this.cameraShake > 0.002) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.45);
      const shakeAmp = this.cameraShake * this.cameraShake * 0.65;
      this.camera.position.x += Math.sin(elapsed * 58) * shakeAmp;
      this.camera.position.y += Math.cos(elapsed * 47) * shakeAmp;
    }
    this.camera.lookAt(this.smoothCamLook);

    const targetFov = isRunning && this.currentSpeed > 4.2 ? 62 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    // 6. Follow sun shadow frustum with character so shadows remain crisp across the large world
    this.sunLight.position.set(
      this.charPos.x + _sunOffset.x,
      this.charPos.y + _sunOffset.y,
      this.charPos.z + _sunOffset.z,
    );
    this.sunLight.target.position.copy(this.charPos);

    // 7. Update Interactive Grass Parting (player footsteps, sword gust & nearest monster) & World Props
    let nearestMonsterPos: THREE.Vector3 | null = null;
    let nearestDistSq = 256;
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (m.state === 'dead') continue;
      const dx = m.position.x - this.charPos.x;
      const dz = m.position.z - this.charPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < nearestDistSq) {
        nearestDistSq = dSq;
        nearestMonsterPos = m.position;
      }
    }
    this.grassField.update(
      dt,
      this.charPos,
      nearestMonsterPos,
      this.character.slashPulse,
      this.settings.freezeScenery,
    );
    this.world.update(dt, elapsed, this.settings.freezeScenery);

    // 8. Throttled HUD snapshot
    const nowMs = performance.now();
    if (this.damagePopups.length > 0) {
      this.damagePopups = this.damagePopups.filter((p) => nowMs - p.createdAt < 950);
    }

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.1) {
      this.hudThrottle = 0;
      const bossAlive = Boolean(this.bossMonster && this.bossMonster.state !== 'dead');
      const bossDist = this.bossMonster
        ? Math.round(
            Math.hypot(
              this.bossMonster.position.x - this.charPos.x,
              this.bossMonster.position.z - this.charPos.z,
            ),
          )
        : 0;

      this.onHudUpdate({
        locomotion: this.character.locomotionState,
        speedMps: this.currentSpeed,
        manaHits: this.manaHits,
        monstersSlain: this.monstersSlain,
        playerHp: Math.round(this.playerHp),
        playerMaxHp: currentMaxHp,
        playerLevel: playerStats.level,
        playerExp: playerStats.exp,
        playerExpToNext: playerStats.expToNext,
        playerAtk: playerStats.atk,
        playerDef: playerStats.def,
        levelUpFlash: this.levelUpBannerTimer > 0,
        zoomMultiplier: Number((this.targetCamDist / BASE_CAM_DIST).toFixed(1)),
        boss: {
          alive: bossAlive,
          name: this.bossMonster?.name ?? 'Abyssal Archfiend',
          level: this.bossMonster?.level ?? 10,
          hp: Math.round(this.bossMonster?.hp ?? 0),
          maxHp: this.bossMonster?.maxHp ?? 1850,
          nextSpawnSec: Math.max(0, Math.ceil(this.bossSpawnTimer)),
          distanceM: bossDist,
        },
        damagePopups: this.damagePopups.length > 0 ? [...this.damagePopups] : EMPTY_POPUPS,
        hurtFlash: this.hurtFlash,
        comboStep: this.character.currentCombo,
        weaponMode: this.character.weaponMode,
        isAirborne: !this.isGrounded,
        isSliding: this.character.isSliding(),
        isPlunging: this.character.isPlunging() || this.character.isInBowAirVolley(),
        isTransformed: this.character.transformed,
        isTransforming: this.character.isTransforming(),
        isDead: this.isPlayerDead,
        canRespawn: this.isPlayerDead && this.playerDeathTimer >= 0.95,
        coords: { x: Math.round(this.charPos.x), z: Math.round(this.charPos.z) },
        skillKit: this.character.getSkillKitId(),
        skillCooldowns: this.character.getSkillCooldowns(),
        skillMaxCooldowns: this.character.getSkillMaxCooldowns(),
        activeSkillActive: this.character.isSkillActive(),
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('wheel', this.handleWheel);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.skills.dispose();
    this.arrows.dispose();
    this.character.dispose();
    this.monsters.forEach((m) => m.dispose());
    this.world.dispose();
    this.terrain.geometry.dispose();
    (this.terrain.material as THREE.Material).dispose();
    this.grassField.mesh.geometry.dispose();
    (this.grassField.mesh.material as THREE.Material).dispose();
    this.grassField.flowersMesh.geometry.dispose();
    (this.grassField.flowersMesh.material as THREE.Material).dispose();
    this.textures.dispose();
    this.dayEnvRT.dispose();
    this.twilightEnvRT.dispose();
    this.composer?.dispose();
    this.hdrRT?.dispose();
    this.bloomPass?.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
