import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import type { SkillKitId, SkillSlot } from './skills';

export type CharacterLocomotionState = 'idle' | 'walk' | 'run';
export type WeaponMode = 'sword' | 'bow';

export interface AttackImpactEvent {
  worldOrigin: THREE.Vector3;
  forwardDir: THREE.Vector3;
  comboStep: number;
  isShieldBash: boolean;
  weapon: WeaponMode;
  isAerialVolley?: boolean;
  volleyShotIndex?: number;
}

export interface SkillEvent {
  kit: SkillKitId;
  slot: SkillSlot;
  beat: string;
  worldOrigin: THREE.Vector3;
  forwardDir: THREE.Vector3;
  beatIndex?: number;
}

export interface CharacterRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  waist: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftWrist: THREE.Group;
  leftFingers: THREE.Group;
  leftThumb: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightWrist: THREE.Group;
  rightFingers: THREE.Group;
  rightThumb: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
  leftTasset: THREE.Group;
  rightTasset: THREE.Group;
  capeUpper: THREE.Group;
  capeMid: THREE.Group;
  capeLower: THREE.Group;
  swordGroup: THREE.Group;
  leftSwordGroup: THREE.Group;
  shieldGroup: THREE.Group;
  bowGroup: THREE.Group;
  bowGripAuraGroup: THREE.Group;
  bowGripRingMesh: THREE.Mesh;
  quiverGroup: THREE.Group;
  nockedArrow: THREE.Group;
  bowStringTop: THREE.Mesh;
  bowStringBottom: THREE.Mesh;
  slashTrailMesh: THREE.Mesh;
  leftSlashTrailMesh: THREE.Mesh;
  bashTrailMesh: THREE.Mesh;
  slashLight: THREE.PointLight;
  leftWingRoot: THREE.Group;
  leftWingMid: THREE.Group;
  leftWingTip: THREE.Group;
  rightWingRoot: THREE.Group;
  rightWingMid: THREE.Group;
  rightWingTip: THREE.Group;
  auraGroup: THREE.Group;
  auraVeilMesh: THREE.Mesh;
  auraRuneMesh: THREE.Mesh;
  transformBeamMesh: THREE.Mesh;
  auraParticles: THREE.Points;
  auraLight: THREE.PointLight;
}

const _tmpVec = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _strTop = new THREE.Vector3(0, 0.66, -0.25);
const _strBot = new THREE.Vector3(0, -0.66, -0.25);
const _strNock = new THREE.Vector3();
const _strDiff = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _ikTarget = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikU = new THREE.Vector3();
const _ikN = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikDirUpper = new THREE.Vector3();
const _ikDirFore = new THREE.Vector3();
const _ikX = new THREE.Vector3();
const _ikY = new THREE.Vector3();
const _ikZ = new THREE.Vector3();
const _ikMat = new THREE.Matrix4();
const _ikQuat = new THREE.Quaternion();
const _baseRightQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _nockWorldMat = new THREE.Matrix4();
const _nockWorldQuat = new THREE.Quaternion();

function sculptHeadGeometry(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ax = Math.abs(x);

    // Subtle temple & side cranium shaping for balanced heroic head proportions
    if (ax > 0.052 && y > -0.025) {
      x *= 0.945;
    }

    // Taper lower jaw smoothly into a natural tapered chin & jawline
    if (y < 0.0) {
      const jawT = THREE.MathUtils.clamp(-y / 0.118, 0, 1);
      x *= 1 - jawT * 0.36;
      if (z > 0.01) {
        z += jawT * 0.013 * Math.exp(-Math.pow(ax / 0.044, 2));
      } else {
        z *= 1 - jawT * 0.15;
      }
    }

    // Smooth facial plane sculpting on front (+Z)
    if (z > 0.036) {
      const frontW = THREE.MathUtils.smoothstep(z, 0.036, 0.092);

      // Supraorbital brow ridge (y ~ 0.030)
      const browBump =
        Math.exp(-Math.pow((y - 0.030) / 0.015, 2)) * Math.exp(-Math.pow(ax / 0.064, 2));
      z += browBump * 0.011 * frontW;

      // Soft orbital eye sockets (centered around |x| ~ 0.032, y ~ 0.011)
      const eyeSocket =
        Math.exp(-Math.pow((ax - 0.032) / 0.018, 2)) * Math.exp(-Math.pow((y - 0.011) / 0.014, 2));
      z -= eyeSocket * 0.012 * frontW;

      // Smooth sculpted cheekbones (zygomatic arches around |x| ~ 0.050, y ~ -0.014)
      const cheekBone =
        Math.exp(-Math.pow((ax - 0.050) / 0.024, 2)) * Math.exp(-Math.pow((y + 0.014) / 0.018, 2));
      z += cheekBone * 0.009 * frontW;
      x += Math.sign(x) * cheekBone * 0.004 * frontW;

      // Seamless organic nasal bridge, tip & subtle alar wings (replaces separate box/sphere nose)
      if (y > -0.034 && y < 0.030 && ax < 0.026) {
        const bridgeW = Math.exp(-Math.pow(ax / 0.0105, 2));
        const bridgeSlope =
          THREE.MathUtils.smoothstep(y, 0.028, -0.018) * (1 - THREE.MathUtils.smoothstep(y, -0.018, -0.033));
        const tipDome =
          Math.exp(-Math.pow((y + 0.018) / 0.0095, 2)) * Math.exp(-Math.pow(ax / 0.011, 2));
        const nostrilWing =
          Math.exp(-Math.pow((ax - 0.0105) / 0.0055, 2)) *
          Math.exp(-Math.pow((y + 0.020) / 0.0065, 2));
        z += (bridgeW * bridgeSlope * 0.015 + tipDome * 0.011 + nostrilWing * 0.005) * frontW;
      }

      // Soft philtrum, upper/lower lip cushion & chin labiomental crease
      const mouthMound =
        Math.exp(-Math.pow((y + 0.048) / 0.016, 2)) * Math.exp(-Math.pow(ax / 0.028, 2));
      z += mouthMound * 0.0055 * frontW;

      const labioGroove =
        Math.exp(-Math.pow((y + 0.067) / 0.0085, 2)) * Math.exp(-Math.pow(ax / 0.024, 2));
      z -= labioGroove * 0.0048 * frontW;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

function createLatheLimb(
  profile: Array<[number, number]>,
  segments = 18,
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function smoothEnvelope(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Builds a thick, biconvex 3D sculpted feather geometry (front + rear arched shells)
 * aligned so y=0 (v=1) anchors at the wing spar and y=-length (v=0) tapers into the split tip.
 */
function createVolumetricFeatherGeo(
  width: number,
  length: number,
  halfThickness: number,
  camberArch = 0.055,
  lenSegs = 6,
  widthSegs = 4,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cols = widthSegs + 1;
  const rows = lenSegs + 1;
  const shellVertCount = cols * rows;

  // Shell 0 = Front (+Z), Shell 1 = Back (-Z)
  for (let shell = 0; shell < 2; shell++) {
    const signZ = shell === 0 ? 1 : -1;
    for (let r = 0; r <= lenSegs; r++) {
      const t = r / lenSegs;
      const y = -t * length;
      const profileY = 0.34 + 0.66 * Math.sin(t * Math.PI * 0.88);
      const zCurve = -camberArch * t * t;
      for (let c = 0; c <= widthSegs; c++) {
        const u = c / widthSegs;
        const x = (u - 0.5) * width;
        const profileX = Math.sin(u * Math.PI);
        const z = zCurve + signZ * halfThickness * profileX * profileY;
        positions.push(x, y, z);
        uvs.push(u, 1 - t);
      }
    }
  }

  // Front shell triangles
  for (let r = 0; r < lenSegs; r++) {
    for (let c = 0; c < widthSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  // Back shell triangles (reversed winding)
  for (let r = 0; r < lenSegs; r++) {
    for (let c = 0; c < widthSegs; c++) {
      const a = shellVertCount + r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a tapered aerodynamic crescent ribbon in XY centered around +Y (which maps to +Z when rotated +PI/2 around X).
 * uv.x runs 0..1 along the sweep direction; uv.y runs 0..1 from inner fade to outer razor edge.
 */
function buildCrescentRibbonGeo(
  innerR: number,
  outerR: number,
  arcSpan: number,
  arcSegs = 64,
  radSegs = 8,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= arcSegs; i++) {
    const u = i / arcSegs;
    const angle = Math.PI * 0.5 - arcSpan * 0.5 + u * arcSpan;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Smooth crescent blade taper (thin pointed ends, wide sweeping belly)
    const belly = Math.pow(Math.sin(u * Math.PI), 0.42);
    const rOut = innerR + (outerR - innerR) * (0.16 + 0.84 * belly);

    for (let j = 0; j <= radSegs; j++) {
      const v = j / radSegs;
      const r = THREE.MathUtils.lerp(innerR, rOut, v);
      const camber = Math.sin(u * Math.PI) * 0.08 * (v - 0.5);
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

function createSlashShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uTrailSpan: { value: 0.62 },
      uCoreColor: { value: new THREE.Color(1.65, 2.0, 2.25) },
      uEdgeColor: { value: new THREE.Color(0.28, 0.85, 1.25) },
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
      uniform float uTrailSpan;
      uniform vec3 uCoreColor;
      uniform vec3 uEdgeColor;
      varying vec2 vUv;

      void main() {
        if (uOpacity <= 0.002) discard;

        // Sweeping luminous head -> dissolving wispy tail along vUv.x
        float head = mix(-0.12, 1.38, uProgress);
        float behind = head - vUv.x;
        float leadMask = smoothstep(-0.04, 0.09, behind);
        float tailMask = 1.0 - smoothstep(0.05, uTrailSpan, behind);
        float sweepMask = leadMask * tailMask;

        // Smooth tip taper at geometry ends
        float endFade = pow(clamp(sin(vUv.x * 3.14159265), 0.0, 1.0), 0.34);

        // Soft feathered radial cross-section (hot blade edge at vUv.y ~ 0.78)
        float outerFeather = smoothstep(1.0, 0.70, vUv.y);
        float innerFeather = smoothstep(0.0, 0.62, vUv.y);
        float radialProfile = pow(clamp(outerFeather * innerFeather * 2.15, 0.0, 1.0), 1.35);
        float razorCore = exp(-pow((vUv.y - 0.78) * 5.4, 2.0));

        // Organic wind-stream filaments so slash feels fluid & airy
        float streak1 = 0.5 + 0.5 * sin(vUv.y * 22.0 - vUv.x * 9.0 + uTime * 20.0);
        float streak2 = 0.5 + 0.5 * sin(vUv.y * 36.0 + vUv.x * 16.0 - uTime * 28.0);
        float wisp = mix(0.62, 1.15, streak1 * 0.65 + streak2 * 0.35);
        float tailBreakup = smoothstep(0.0, 0.55, tailMask + (streak1 - 0.45) * 0.34);

        float alpha = clamp(sweepMask * endFade * radialProfile * wisp * tailBreakup * uOpacity * 1.45, 0.0, 1.0);
        vec3 col = mix(uEdgeColor, uCoreColor, clamp(razorCore * 0.85 + leadMask * (1.0 - tailMask) * 0.25, 0.0, 1.0));
        col *= (0.85 + razorCore * 0.95);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createThrustConeShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(2.05, 1.78, 0.95) },
      uEdgeColor: { value: new THREE.Color(0.38, 0.92, 1.35) },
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

        // vUv.y goes 0 (rear cone skirt) -> 1 (front piercing lance tip)
        float tipFeather = smoothstep(1.0, 0.72, vUv.y);
        float rearFeather = smoothstep(0.0, 0.48, vUv.y);
        float envelope = tipFeather * rearFeather;

        // High-speed longitudinal wind filaments & shockwave rings rushing backward
        float rays = 0.5 + 0.5 * sin(vUv.x * 37.699 + uTime * 10.0);
        float rings = 0.5 + 0.5 * sin(vUv.y * 18.0 + uProgress * 12.0 - uTime * 22.0);
        float shockBand = exp(-pow((vUv.y - mix(0.35, 0.82, uProgress)) * 5.2, 2.0));

        float intensity = envelope * mix(0.45, 1.15, rays * 0.65 + rings * 0.35) + shockBand * tipFeather * 0.75;
        float alpha = clamp(intensity * uOpacity * 1.15, 0.0, 1.0);
        vec3 col = mix(uEdgeColor, uCoreColor, clamp(shockBand * 0.85 + vUv.y * 0.35, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Creates a sculpted medieval Heater Shield geometry (extruded with beveled rim).
 */
function createHeaterShieldShape(width: number, height: number): THREE.Shape {
  const hw = width * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw, height * 0.45);
  s.quadraticCurveTo(0, height * 0.54, hw, height * 0.45);
  s.lineTo(hw * 0.96, height * 0.05);
  s.quadraticCurveTo(hw * 0.85, -height * 0.34, 0, -height * 0.52);
  s.quadraticCurveTo(-hw * 0.85, -height * 0.34, -hw * 0.96, height * 0.05);
  s.closePath();
  return s;
}

function createAuraVeilShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uBoost: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uBoost;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;

      void main() {
        if (uOpacity <= 0.002) discard;
        float ndotv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 1.65);

        float w1 = 0.5 + 0.5 * sin(vUv.x * 25.1327 - uTime * 3.4 + vUv.y * 8.0);
        float w2 = 0.5 + 0.5 * sin(vUv.x * 37.699 + uTime * 4.6 - vUv.y * 12.0);
        float rise = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.42, vUv.y);
        float wisps = mix(0.45, 1.25, w1 * 0.6 + w2 * 0.4);

        vec3 cyanCol = vec3(0.32, 0.85, 1.35);
        vec3 goldCol = vec3(1.45, 1.28, 0.72);
        vec3 whiteCol = vec3(1.65, 1.85, 2.05);
        vec3 col = mix(cyanCol, goldCol, w1 * 0.55);
        col = mix(col, whiteCol, clamp(fresnel * 0.65 + uBoost * 0.45, 0.0, 1.0));

        float alpha = clamp((fresnel * 0.78 + 0.22) * rise * wisps * uOpacity * (0.65 + uBoost * 0.85), 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createTransformBeamShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;

      void main() {
        if (uOpacity <= 0.002) discard;
        float ndotv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float edgeFade = pow(ndotv, 0.75);
        float verticalFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
        float streaks = 0.62 + 0.38 * sin(vUv.x * 43.98 + uTime * 8.0) * sin(vUv.y * 10.0 - uTime * 14.0);
        vec3 col = mix(vec3(0.45, 0.90, 1.45), vec3(1.9, 1.78, 1.35), streaks * 0.55);
        float alpha = clamp(edgeFade * verticalFade * streaks * uOpacity * 1.35, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createBladeAuraShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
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
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float pulseUp = fract(vUv.y * 1.4 - uTime * 1.65);
        float pulseDn = fract(vUv.y * 1.4 + uTime * 1.35);
        float surge = exp(-pow((pulseUp - 0.5) * 4.4, 2.0)) + exp(-pow((pulseDn - 0.5) * 4.8, 2.0));
        float edgeGlow = 1.0 - abs(vUv.x - 0.5) * 1.6;
        float ends = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        vec3 col = mix(vec3(0.28, 0.78, 1.55), vec3(1.8, 1.95, 2.15), clamp(surge * 0.52, 0.0, 1.0));
        float alpha = clamp((0.26 + surge * 0.62) * max(edgeGlow, 0.25) * ends * uIntensity, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

interface LightningRibbonSlot {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  positions: Float32Array;
  segCount: number;
  phaseOffset: number;
  speed: number;
  radius: number;
  width: number;
  isWhite: boolean;
}

function buildLightningRibbon(
  segCount: number,
  colorHex: number,
  width: number,
  phaseOffset: number,
  speed: number,
  radius: number,
  isWhite: boolean,
): { slot: LightningRibbonSlot; mat: THREE.MeshBasicMaterial } {
  const vertCount = (segCount + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const indices: number[] = [];
  for (let i = 0; i < segCount; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: isWhite ? 0.94 : 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    slot: { mesh, geo, positions, segCount, phaseOffset, speed, radius, width, isWhite },
    mat,
  };
}

function updateLightningRibbon(slot: LightningRibbonSlot, time: number): void {
  const { segCount, positions, phaseOffset, speed, radius, width } = slot;
  const yStart = 0.14;
  const yEnd = 1.02;
  // Smooth traveling surge wave sweeping up & down the blade
  const travelWave = Math.sin(time * speed + phaseOffset);
  const surgeCenter = 0.5 + 0.44 * travelWave;

  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount;
    const y = THREE.MathUtils.lerp(yStart, yEnd, u);
    const endsTaper = Math.sin(u * Math.PI);
    const surgeEnv = 0.42 + 0.85 * Math.exp(-Math.pow((u - surgeCenter) * 3.4, 2));

    // Smooth traveling jagged spline without random frame pop
    const tFlow = time * speed * 1.4 + phaseOffset;
    const spiralAng = u * 8.4 + tFlow * (slot.isWhite ? 1.4 : -1.2);
    const jagA = Math.sin(u * 21.0 - tFlow * 3.2) * 0.55 + Math.sin(u * 38.0 + tFlow * 4.5) * 0.45;
    const jagB = Math.cos(u * 17.0 + tFlow * 2.7) * 0.6 + Math.sin(u * 33.0 - tFlow * 3.9) * 0.4;

    const r = radius * endsTaper * (0.65 + 0.45 * jagA);
    const cx = Math.cos(spiralAng) * r * 0.72 + jagB * 0.016 * endsTaper;
    const cz = Math.sin(spiralAng) * r * 1.35 + jagA * 0.018 * endsTaper;

    const halfW = width * (0.45 + 0.55 * endsTaper) * surgeEnv;
    const idx = i * 6;
    positions[idx] = cx - halfW * 0.55;
    positions[idx + 1] = y;
    positions[idx + 2] = cz - halfW;

    positions[idx + 3] = cx + halfW * 0.55;
    positions[idx + 4] = y;
    positions[idx + 5] = cz + halfW;
  }
  const attr = slot.geo.attributes.position as THREE.BufferAttribute;
  attr.needsUpdate = true;
}

function createGripLightningRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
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
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 0.98) discard;

        float ang = atan(p.y, p.x);

        // Two counter-rotating electric lightning rings around the grip hand
        float jag1 = sin(ang * 14.0 - uTime * 15.0) * 0.022 + sin(ang * 29.0 + uTime * 21.0) * 0.012;
        float jag2 = cos(ang * 18.0 + uTime * 17.5) * 0.020 + sin(ang * 33.0 - uTime * 24.0) * 0.010;

        float dWhite = abs(r - (0.58 + jag1));
        float dBlue = abs(r - (0.64 + jag2));

        float coreWhite = exp(-pow(dWhite * 26.0, 2.0));
        float haloBlue = exp(-pow(dBlue * 12.5, 2.0));
        float outerHalo = exp(-pow((r - 0.61) * 5.8, 2.0)) * 0.36;

        // Traveling plasma surges orbiting smoothly around the circle
        float surgeA = 0.55 + 0.45 * sin(ang * 3.0 - uTime * 6.5);
        float surgeB = 0.55 + 0.45 * cos(ang * 5.0 + uTime * 8.2);
        float sparkArcs = exp(-pow(abs(r - (0.61 + sin(ang * 7.0 + uTime * 12.0) * 0.06)) * 30.0, 2.0)) * surgeB;

        vec3 blueCol = vec3(0.24, 0.80, 1.55);
        vec3 whiteCol = vec3(1.85, 2.05, 2.25);

        vec3 col = blueCol * (haloBlue * surgeA + outerHalo) + whiteCol * (coreWhite * (0.75 + 0.4 * surgeB) + sparkArcs * 0.85);
        float alpha = clamp((coreWhite * 0.95 + haloBlue * 0.78 + outerHalo + sparkArcs * 0.7) * uIntensity, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

interface CircleLightningSlot {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  positions: Float32Array;
  segCount: number;
  phaseOffset: number;
  speed: number;
  radius: number;
  width: number;
  isWhite: boolean;
}

function buildCircleLightningRibbon(
  segCount: number,
  colorHex: number,
  width: number,
  phaseOffset: number,
  speed: number,
  radius: number,
  isWhite: boolean,
): { slot: CircleLightningSlot; mat: THREE.MeshBasicMaterial } {
  const vertCount = (segCount + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const indices: number[] = [];
  for (let i = 0; i < segCount; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: isWhite ? 0.96 : 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    slot: { mesh, geo, positions, segCount, phaseOffset, speed, radius, width, isWhite },
    mat,
  };
}

function updateCircleLightningRibbon(slot: CircleLightningSlot, time: number, drawBoost = 0): void {
  const { segCount, positions, phaseOffset, speed, radius, width } = slot;
  const tFlow = time * speed + phaseOffset;
  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount;
    const ang = u * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    const jagR =
      Math.sin(ang * 11.0 - tFlow * 2.8) * 0.014 +
      Math.sin(ang * 23.0 + tFlow * 3.9) * 0.008;
    const waveZ =
      Math.cos(ang * 7.0 + tFlow * 2.4) * 0.018 +
      Math.sin(ang * 15.0 - tFlow * 3.3) * 0.009;

    const surge = 0.55 + 0.55 * (0.5 + 0.5 * Math.sin(ang * 3.0 - tFlow * 1.9));
    const r = radius * (1 + drawBoost * 0.08) + jagR;
    const halfW = width * surge * (1 + drawBoost * 0.35);

    const idx = i * 6;
    positions[idx] = cosA * (r - halfW);
    positions[idx + 1] = sinA * (r - halfW);
    positions[idx + 2] = waveZ - halfW * 0.35;

    positions[idx + 3] = cosA * (r + halfW);
    positions[idx + 4] = sinA * (r + halfW);
    positions[idx + 5] = waveZ + halfW * 0.35;
  }
  const attr = slot.geo.attributes.position as THREE.BufferAttribute;
  attr.needsUpdate = true;
}

export class ArticulatedCharacter {
  public readonly group: THREE.Group;
  public readonly rig: CharacterRig;

  // Gear, weapon & Seraphic transformation toggle
  public armorEquipped = true;
  public weaponMode: WeaponMode = 'sword';
  public transformed = false;
  private armorMeshes: THREE.Object3D[] = [];
  private bareMeshes: THREE.Object3D[] = [];
  private seraphicMeshes: THREE.Object3D[] = [];
  private baseSwordMeshes: THREE.Object3D[] = [];
  private seraphicSwordMeshes: THREE.Object3D[] = [];
  private baseBowMeshes: THREE.Object3D[] = [];
  private seraphicBowMeshes: THREE.Object3D[] = [];

  // Transformation sequence & aura state
  private transformAnimActive = false;
  private transformAnimElapsed = 0;
  private transformAnimDuration = 1.32;
  private transformToSeraphic = true;
  private transformBurstFired = false;
  private pendingTransformBurst = false;
  private transformBlend = 0;
  private hoverBlend = 0;
  private wingPhase = 0;
  private lightningRibbons: LightningRibbonSlot[] = [];
  private circleLightningRibbons: CircleLightningSlot[] = [];
  private bladeAuraMat!: THREE.ShaderMaterial;
  private gripRingMat!: THREE.ShaderMaterial;
  private bowStringMat!: THREE.MeshStandardMaterial;
  private featherWindUniforms = {
    uTime: { value: 0 },
    uWingFlow: { value: 1 },
  };
  private auraParticlePhases!: Float32Array;
  private auraParticleRadii!: Float32Array;
  private auraParticleSpeeds!: Float32Array;
  private auraParticlePositions!: Float32Array;

  // Smooth locomotion state
  private gaitPhase = 0;
  private idleTime = 0;
  private moveBlend = 0; // 0 = idle, 1 = walk, 2 = run
  private leftFistCurl = 0;
  private rightFistCurl = 0;
  private smoothedYawRate = 0;
  private prevCharYaw = Math.PI;

  // Combat state
  private attackActive = false;
  private attackProgress = 0;
  private attackDuration = 0.48;
  private comboStep = 0;
  private attackImpactFired = false;
  private queuedAttack = false;
  private attackCooldown = 0;
  private combatStanceWeight = 0;
  private pelvisGaitYaw = 0;
  private bowDrawAmount = 0;
  private bowAimPitch = 0;
  private bowIkWeight = 0;

  // Exposed HUD & world-interaction state
  public locomotionState: CharacterLocomotionState = 'idle';
  public currentCombo = 0;
  public slashPulse = 0;
  public combatForwardSpeed = 0;
  public slideForwardSpeed = 0;

  // Jump, Slide, Plunge Flip-Stab & Bow Air Volley state
  private isGrounded = true;
  private verticalVel = 0;
  private airWeight = 0;
  private landingImpact = 0;
  private jumpCrouchActive = false;
  private jumpCrouchProgress = 0;
  private readonly jumpCrouchDuration = 0.11;
  private slideActive = false;
  private slideProgress = 0;
  private slideDuration = 0.48;
  private slideCooldown = 0;
  private plungeActive = false;
  private plungeElapsed = 0;
  private plungeSlamTimer = 0;
  private airVolleyActive = false;
  private airVolleyElapsed = 0;
  private readonly airVolleyDuration = 0.94;
  private airVolleyShotsFired = 0;
  private volleyHideArrowTimer = 0;
  private bowAirVolleyUsedInAir = false;

  // Player defeat / kneeling death state
  public dead = false;
  private deathElapsed = 0;

  // 16-Skill Combat System State (4 kits × 4 slots)
  private skillActive = false;
  private skillKit: SkillKitId = 'normal_sword';
  private skillSlot: SkillSlot = 1;
  private skillElapsed = 0;
  private skillDuration = 0.8;
  private skillBeatsFired = 0;
  private skillCooldowns: [number, number, number, number] = [0, 0, 0, 0];
  private readonly skillMaxCooldowns: [number, number, number, number] = [3.5, 5.0, 6.5, 9.0];
  private shieldHiddenForThrow = false;
  private skillSlamHoldTimer = 0;
  private pendingSkillJumpVel: number | null = null;

  private slashCrescentGeo!: THREE.BufferGeometry;
  private spinCrescentGeo!: THREE.BufferGeometry;
  private slashLightIntensity = 0;
  private auraLightIntensity = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(textures: ProceduralTexturePack) {
    this.group = new THREE.Group();
    this.group.name = 'HeroKnightCharacter';

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({
      map: textures.skinDetail,
      color: 0xf4ccb0,
      roughness: 0.62,
      metalness: 0.02,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0xdca583,
      roughness: 0.66,
      metalness: 0.03,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: textures.faceMap,
      roughness: 0.58,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      map: textures.hairMap,
      color: 0x5c4230,
      roughness: 0.84,
      metalness: 0.04,
    });
    const shortsMat = new THREE.MeshStandardMaterial({
      map: textures.shortsFabric,
      color: 0x80858c,
      roughness: 0.82,
      metalness: 0.05,
    });

    // Knight Armor & Weapon PBR Materials
    const steelMat = new THREE.MeshStandardMaterial({
      map: textures.armorSteel,
      bumpMap: textures.armorBump,
      bumpScale: 0.08,
      color: 0xc2cbd4,
      roughness: 0.28,
      metalness: 0.82,
    });
    const helmTrimMat = steelMat.clone();
    helmTrimMat.side = THREE.DoubleSide;
    const darkSteelMat = new THREE.MeshStandardMaterial({
      map: textures.armorSteel,
      color: 0x6f7782,
      roughness: 0.36,
      metalness: 0.78,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xb88b4a,
      roughness: 0.32,
      metalness: 0.84,
    });
    const chainmailMat = new THREE.MeshStandardMaterial({
      map: textures.chainmail,
      bumpMap: textures.chainmailBump,
      bumpScale: 0.14,
      color: 0x9aa2ad,
      roughness: 0.45,
      metalness: 0.72,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x633e26,
      roughness: 0.76,
      metalness: 0.06,
    });
    const capeMat = new THREE.MeshStandardMaterial({
      map: textures.capeCloth,
      color: 0x827364,
      roughness: 0.88,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const shieldWoodMat = new THREE.MeshStandardMaterial({
      map: textures.shieldWood,
      color: 0x9e714c,
      roughness: 0.78,
      metalness: 0.05,
    });
    const shieldFaceMat = new THREE.MeshStandardMaterial({
      map: textures.shieldFiligree,
      color: 0x9099a4,
      roughness: 0.34,
      metalness: 0.76,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3eb,
      roughness: 0.16,
      metalness: 0.94,
    });

    const slashTrailMat = createSlashShaderMaterial();
    const bashTrailMat = createThrustConeShaderMaterial();

    this.disposables.push(
      skinMat,
      jointMat,
      faceMat,
      hairMat,
      shortsMat,
      steelMat,
      helmTrimMat,
      darkSteelMat,
      bronzeMat,
      chainmailMat,
      leatherMat,
      capeMat,
      shieldWoodMat,
      shieldFaceMat,
      bladeMat,
      slashTrailMat,
      bashTrailMat,
    );

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const asArmor = <T extends THREE.Object3D>(obj: T): T => {
      this.armorMeshes.push(obj);
      return obj;
    };
    const asBare = <T extends THREE.Object3D>(obj: T): T => {
      this.bareMeshes.push(obj);
      return obj;
    };

    // Contact shadow grounding disc at feet
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.3, 1.3));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    });
    this.disposables.push(shadowMat);
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.03;
    this.group.add(contactShadow);

    // =========================================================================
    // PELVIS & WAIST BELT / TASSETS / TABARD
    // =========================================================================
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.95, 0);
    this.group.add(pelvis);

    const pelvisGeo = trackGeo(
      createLatheLimb([
        [0.01, -0.09],
        [0.145, -0.05],
        [0.162, 0.02],
        [0.155, 0.11],
        [0.142, 0.15],
        [0.01, 0.15],
      ], 20),
    );
    pelvisGeo.scale(1.1, 1, 0.78);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, shortsMat);
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    pelvis.add(pelvisMesh);

    // Armored Waist Belt, Chainmail Skirt, Pouch, Dagger & Tabard
    const beltGroup = asArmor(new THREE.Group());
    pelvis.add(beltGroup);

    const mailSkirtGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.214, 0.24, 20, 1, true));
    mailSkirtGeo.scale(1.14, 1, 0.84);
    const mailSkirt = new THREE.Mesh(mailSkirtGeo, chainmailMat);
    mailSkirt.position.y = 0.02;
    mailSkirt.castShadow = true;
    beltGroup.add(mailSkirt);

    const beltGeo = trackGeo(new THREE.CylinderGeometry(0.162, 0.166, 0.072, 20));
    beltGeo.scale(1.11, 1, 0.81);
    const beltMesh = new THREE.Mesh(beltGeo, leatherMat);
    beltMesh.position.y = 0.115;
    beltMesh.castShadow = true;
    beltGroup.add(beltMesh);

    // Front steel belt buckle
    const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.068, 0.028)), steelMat);
    buckle.position.set(0, 0.115, 0.132);
    beltGroup.add(buckle);

    // Leather hip pouch on right waist
    const pouch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.085, 0.075)), leatherMat);
    pouch.position.set(0.185, 0.07, 0.04);
    pouch.rotation.z = -0.18;
    beltGroup.add(pouch);

    // Sheathed side dagger on left-rear hip
    const daggerGroup = new THREE.Group();
    daggerGroup.position.set(-0.18, 0.05, -0.05);
    daggerGroup.rotation.set(0.35, 0.15, 0.28);
    const scabbard = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.022, 0.24, 6)), leatherMat);
    scabbard.rotation.x = Math.PI;
    scabbard.position.y = -0.1;
    const daggerGuard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.014, 0.02)), bronzeMat);
    daggerGuard.position.y = 0.02;
    const daggerGrip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.07, 8)), leatherMat);
    daggerGrip.position.y = 0.06;
    daggerGroup.add(scabbard, daggerGuard, daggerGrip);
    beltGroup.add(daggerGroup);

    // Taupe cloth front & rear tabard drape
    const tabardGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.34, 0.018));
    const frontTabard = new THREE.Mesh(tabardGeo, capeMat);
    frontTabard.position.set(0, -0.05, 0.142);
    frontTabard.rotation.x = -0.08;
    frontTabard.castShadow = true;
    beltGroup.add(frontTabard);

    const backTabard = new THREE.Mesh(tabardGeo, capeMat);
    backTabard.position.set(0, -0.05, -0.142);
    backTabard.rotation.x = 0.08;
    beltGroup.add(backTabard);

    // Articulated Left & Right 3-Tier Hip Tassets
    const buildTasset = (side: -1 | 1) => {
      const tGroup = asArmor(new THREE.Group());
      tGroup.position.set(side * 0.188, 0.095, 0.01);
      pelvis.add(tGroup);
      for (let tier = 0; tier < 3; tier++) {
        const plateGeo = trackGeo(new THREE.CylinderGeometry(0.095 + tier * 0.008, 0.105 + tier * 0.008, 0.078, 8, 1, false, -0.65, 1.3));
        const plate = new THREE.Mesh(plateGeo, steelMat);
        plate.rotation.y = side * Math.PI * 0.5;
        plate.position.set(side * 0.005 * tier, -0.045 - tier * 0.068, 0);
        plate.rotation.z = side * -0.12;
        plate.castShadow = true;
        tGroup.add(plate);
      }
      return tGroup;
    };
    const leftTasset = buildTasset(-1);
    const rightTasset = buildTasset(1);

    // =========================================================================
    // WAIST & CHEST (ABDOMEN + SCULPTED STEEL BREASTPLATE + FLOWING CAPE)
    // =========================================================================
    const waist = new THREE.Group();
    waist.position.set(0, 0.14, 0);
    pelvis.add(waist);

    const abdomenGeo = trackGeo(
      createLatheLimb([
        [0.138, 0.0],
        [0.135, 0.07],
        [0.146, 0.15],
        [0.158, 0.21],
      ], 20),
    );
    abdomenGeo.scale(1.08, 1, 0.76);
    const abdomenMesh = new THREE.Mesh(abdomenGeo, skinMat);
    abdomenMesh.castShadow = true;
    waist.add(abdomenMesh);

    const abPadGeo = trackGeo(new THREE.SphereGeometry(0.034, 10, 8));
    abPadGeo.scale(1.1, 1.35, 0.45);
    for (let row = 0; row < 3; row++) {
      for (const side of [-1, 1]) {
        const pad = asBare(new THREE.Mesh(abPadGeo, skinMat));
        pad.position.set(side * 0.038, 0.055 + row * 0.058, 0.095 + row * 0.004);
        waist.add(pad);
      }
    }

    // Lower armored fauld / midriff plate on waist
    const fauldGeo = trackGeo(
      createLatheLimb([
        [0.152, -0.01],
        [0.154, 0.08],
        [0.164, 0.19],
      ], 18),
    );
    fauldGeo.scale(1.12, 1, 0.82);
    const fauldMesh = asArmor(new THREE.Mesh(fauldGeo, darkSteelMat));
    fauldMesh.castShadow = true;
    waist.add(fauldMesh);

    // Chest
    const chest = new THREE.Group();
    chest.position.set(0, 0.2, 0);
    waist.add(chest);

    const chestGeo = trackGeo(
      createLatheLimb([
        [0.154, 0.0],
        [0.175, 0.09],
        [0.194, 0.18],
        [0.178, 0.25],
        [0.088, 0.29],
        [0.058, 0.30],
      ], 22),
    );
    chestGeo.scale(1.14, 1, 0.74);
    const chestMesh = new THREE.Mesh(chestGeo, skinMat);
    chestMesh.castShadow = true;
    chest.add(chestMesh);

    const pecGeo = trackGeo(new THREE.SphereGeometry(0.085, 14, 10));
    pecGeo.scale(1.05, 0.85, 0.58);
    for (const side of [-1, 1]) {
      const pec = asBare(new THREE.Mesh(pecGeo, skinMat));
      pec.position.set(side * 0.082, 0.145, 0.098);
      pec.rotation.y = side * -0.18;
      chest.add(pec);
    }

    const trapGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.135, 0.09, 14));
    trapGeo.scale(1.25, 1, 0.78);
    const trapMesh = new THREE.Mesh(trapGeo, skinMat);
    trapMesh.position.set(0, 0.285, -0.01);
    chest.add(trapMesh);

    // Sculpted Steel Breastplate + Chainmail Gorget + Shoulder Straps
    const cuirassGroup = asArmor(new THREE.Group());
    chest.add(cuirassGroup);

    const chainTorsoGeo = trackGeo(
      createLatheLimb([
        [0.16, -0.01],
        [0.184, 0.10],
        [0.201, 0.19],
        [0.182, 0.26],
        [0.082, 0.315],
      ], 20),
    );
    chainTorsoGeo.scale(1.16, 1, 0.78);
    const chainTorso = new THREE.Mesh(chainTorsoGeo, chainmailMat);
    cuirassGroup.add(chainTorso);

    const plateChestGeo = trackGeo(
      createLatheLimb([
        [0.168, -0.015],
        [0.192, 0.085],
        [0.212, 0.185],
        [0.19, 0.245],
        [0.092, 0.285],
      ], 20),
    );
    plateChestGeo.scale(1.15, 1, 0.84);
    const plateChest = new THREE.Mesh(plateChestGeo, steelMat);
    plateChest.castShadow = true;
    plateChest.receiveShadow = true;
    cuirassGroup.add(plateChest);

    // Pectoral armor ridge & central V-keel
    const keelGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.23, 0.04));
    const keel = new THREE.Mesh(keelGeo, steelMat);
    keel.position.set(0, 0.12, 0.162);
    keel.rotation.x = -0.15;
    cuirassGroup.add(keel);

    // Gorget neck ring
    const gorget = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.086, 0.105, 0.055, 16)), steelMat);
    gorget.position.set(0, 0.295, 0.005);
    cuirassGroup.add(gorget);

    // Twin brown leather shoulder straps + bronze buckles
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.09, 0.18)), leatherMat);
      strap.position.set(side * 0.118, 0.255, 0.01);
      strap.rotation.z = side * -0.18;
      cuirassGroup.add(strap);

      const sBuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.032, 0.018)), bronzeMat);
      sBuckle.position.set(side * 0.118, 0.225, 0.105);
      cuirassGroup.add(sBuckle);
    }

    // Flowing 3-Segment Taupe Cape attached cleanly behind steel cuirass
    const capeCowl = asArmor(
      new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.122, 0.036, 10, 20, Math.PI * 1.48)), capeMat),
    );
    capeCowl.position.set(0, 0.278, -0.032);
    capeCowl.rotation.set(Math.PI * 0.44, 0, Math.PI * 0.76);
    chest.add(capeCowl);

    const capeUpper = asArmor(new THREE.Group());
    capeUpper.position.set(0, 0.272, -0.184);
    chest.add(capeUpper);
    const capeUpMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.34, 4, 2)), capeMat);
    capeUpMesh.position.set(0, -0.17, -0.01);
    capeUpMesh.castShadow = true;
    capeUpper.add(capeUpMesh);

    const capeMid = new THREE.Group();
    capeMid.position.set(0, -0.34, -0.01);
    capeUpper.add(capeMid);
    const capeMidMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.50, 0.36, 4, 2)), capeMat);
    capeMidMesh.position.set(0, -0.18, 0);
    capeMidMesh.castShadow = true;
    capeMid.add(capeMidMesh);

    const capeLower = new THREE.Group();
    capeLower.position.set(0, -0.36, 0);
    capeMid.add(capeLower);
    const capeLowMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.58, 0.34, 4, 2)), capeMat);
    capeLowMesh.position.set(0, -0.17, 0);
    capeLowMesh.castShadow = true;
    capeLower.add(capeLowMesh);

    // =========================================================================
    // NECK, SCULPTED HEAD / FACIAL CONTOURS & OPEN-FACE KNIGHT HELMET
    // =========================================================================
    const neck = new THREE.Group();
    neck.position.set(0, 0.305, 0.005);
    chest.add(neck);

    const neckMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.068, 0.11, 16)), skinMat);
    neckMesh.position.y = 0.045;
    neckMesh.castShadow = true;
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.set(0, 0.092, 0.01);
    neck.add(head);

    const craniumGeo = trackGeo(new THREE.SphereGeometry(0.112, 44, 34));
    craniumGeo.rotateY(-Math.PI / 2);
    craniumGeo.scale(0.88, 1.08, 0.96);
    sculptHeadGeometry(craniumGeo);
    const craniumMesh = new THREE.Mesh(craniumGeo, faceMat);
    craniumMesh.position.y = 0.105;
    craniumMesh.castShadow = true;
    head.add(craniumMesh);

    // Sculpted 3D Eyes (sclera, warm hazel-brown iris, dark pupil, HDR specular catchlight, fitted upper eyelid & brow)
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.26, metalness: 0.0 });
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x4b3321, roughness: 0.22, metalness: 0.05 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: 0.12, metalness: 0.08 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const browMat = new THREE.MeshStandardMaterial({ color: 0x442f21, roughness: 0.78 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0xc8806a, roughness: 0.54 });
    this.disposables.push(scleraMat, irisMat, pupilMat, glintMat, browMat, lipMat);

    const scleraGeo = trackGeo(new THREE.SphereGeometry(0.0155, 16, 12));
    scleraGeo.scale(1.22, 0.72, 0.65);
    const irisGeo = trackGeo(new THREE.SphereGeometry(0.0086, 14, 10));
    irisGeo.scale(1.0, 1.0, 0.45);
    const pupilGeo = trackGeo(new THREE.SphereGeometry(0.0046, 10, 8));
    pupilGeo.scale(1.0, 1.0, 0.45);
    const glintGeo = trackGeo(new THREE.SphereGeometry(0.0021, 6, 6));
    const lidGeo = trackGeo(new THREE.TorusGeometry(0.0155, 0.0024, 6, 14, Math.PI * 0.92));
    lidGeo.scale(1.24, 0.74, 0.70);
    const browGeo = trackGeo(new THREE.CapsuleGeometry(0.0034, 0.025, 4, 8));
    browGeo.rotateZ(Math.PI * 0.5);

    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.031, 0.116, 0.089);
      eyeGroup.rotation.y = side * 0.16;
      head.add(eyeGroup);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(0, 0, 0.0072);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(0, 0, 0.0094);
      const glint = new THREE.Mesh(glintGeo, glintMat);
      glint.position.set(-0.0026, 0.0028, 0.0112);

      const upperLid = new THREE.Mesh(lidGeo, browMat);
      upperLid.position.set(0, 0.0012, 0.0016);
      upperLid.rotation.set(-0.14, 0, 0.06);
      eyeGroup.add(sclera, iris, pupil, glint, upperLid);

      // Expressive heroic brow arch hugging sculpted brow ridge
      const brow = new THREE.Mesh(browGeo, browMat);
      brow.position.set(side * 0.032, 0.135, 0.095);
      brow.rotation.set(0.08, side * 0.18, side * -0.13);
      head.add(brow);
    }

    // Flush contoured upper & lower lips sitting cleanly on the sculpted mouth mound
    const upperLipGeo = trackGeo(new THREE.CapsuleGeometry(0.0038, 0.020, 4, 10));
    upperLipGeo.rotateZ(Math.PI * 0.5);
    upperLipGeo.scale(1.0, 0.78, 0.72);
    const upperLip = new THREE.Mesh(upperLipGeo, lipMat);
    upperLip.position.set(0, 0.0595, 0.1005);
    head.add(upperLip);

    const lowerLipGeo = trackGeo(new THREE.CapsuleGeometry(0.0042, 0.015, 4, 10));
    lowerLipGeo.rotateZ(Math.PI * 0.5);
    lowerLipGeo.scale(1.0, 0.82, 0.75);
    const lowerLip = new THREE.Mesh(lowerLipGeo, lipMat);
    lowerLip.position.set(0, 0.0515, 0.0992);
    head.add(lowerLip);

    const earGeo = trackGeo(new THREE.SphereGeometry(0.021, 12, 10));
    earGeo.scale(0.42, 1.12, 0.68);
    for (const side of [-1, 1]) {
      const ear = asBare(new THREE.Mesh(earGeo, skinMat));
      ear.position.set(side * 0.092, 0.098, -0.006);
      head.add(ear);
    }

    // Smooth Hair Cap + Windswept Curved Forehead Locks & Tapered Sideburns
    const hairCapGeo = trackGeo(new THREE.SphereGeometry(0.116, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56));
    hairCapGeo.scale(0.9, 1.07, 0.99);
    const hairCap = asBare(new THREE.Mesh(hairCapGeo, hairMat));
    hairCap.position.set(0, 0.112, -0.008);
    hairCap.rotation.x = -0.22;
    head.add(hairCap);

    const tuftGeo = trackGeo(new THREE.CapsuleGeometry(0.020, 0.088, 6, 10));
    tuftGeo.rotateZ(Math.PI * 0.5);
    tuftGeo.scale(1.0, 0.78, 1.15);
    const tuft = asBare(new THREE.Mesh(tuftGeo, hairMat));
    tuft.position.set(0.004, 0.194, 0.058);
    tuft.rotation.set(0.26, 0.08, -0.06);
    head.add(tuft);

    // Smooth curved hair locks framing the forehead cleanly beneath the visor brow arch
    const lockGeo = trackGeo(new THREE.CapsuleGeometry(0.0095, 0.036, 4, 8));
    for (let li = 0; li < 5; li++) {
      const lock = new THREE.Mesh(lockGeo, hairMat);
      const lx = -0.044 + li * 0.022;
      const archY = 0.156 - Math.abs(lx) * 0.14;
      const archZ = 0.092 - Math.abs(lx) * 0.28;
      lock.position.set(lx, archY, archZ);
      lock.rotation.set(0.32, lx * 1.4, (li - 2) * -0.14);
      head.add(lock);
    }
    const sideburnGeo = trackGeo(new THREE.CapsuleGeometry(0.0095, 0.044, 4, 8));
    sideburnGeo.scale(0.75, 1.0, 1.25);
    for (const side of [-1, 1]) {
      const sb = new THREE.Mesh(sideburnGeo, hairMat);
      sb.position.set(side * 0.079, 0.106, 0.036);
      sb.rotation.set(0.12, side * 0.26, side * 0.08);
      head.add(sb);
    }

    // Open-Face Knight Crest Helmet (frames the sculpted face & forehead bangs cleanly)
    const helmetGroup = asArmor(new THREE.Group());
    head.add(helmetGroup);

    const helmDomeGeo = trackGeo(
      new THREE.SphereGeometry(0.126, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.62),
    );
    helmDomeGeo.scale(0.92, 1.12, 1.04);
    const helmDome = new THREE.Mesh(helmDomeGeo, helmTrimMat);
    helmDome.position.set(0, 0.116, -0.005);
    helmDome.rotation.x = -0.20;
    helmDome.castShadow = true;
    helmetGroup.add(helmDome);

    // Raised dorsal helmet crest ridge
    const crestGeo = trackGeo(new THREE.TorusGeometry(0.118, 0.018, 8, 22, Math.PI * 0.92));
    const crest = new THREE.Mesh(crestGeo, steelMat);
    crest.rotation.y = Math.PI * 0.5;
    crest.rotation.z = -0.08;
    crest.position.set(0, 0.135, -0.008);
    crest.castShadow = true;
    helmetGroup.add(crest);

    // Front visor brow arch cleanly clearing helmDome & forehead bangs
    const browArch = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.129, 0.132, 0.026, 22, 1, true, -0.92, 1.84)),
      helmTrimMat,
    );
    browArch.scale.set(0.93, 1.0, 1.04);
    browArch.position.set(0, 0.160, 0.004);
    browArch.rotation.x = 0.14;
    helmetGroup.add(browArch);

    // Contoured curved cheek guards + neck skirt wrapping smoothly along the jawline
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.114, 0.100, 0.096, 14, 1, true, side > 0 ? 0.84 : -1.69, 0.85)),
        helmTrimMat,
      );
      cheek.scale.set(0.94, 1.0, 1.02);
      cheek.position.set(side * 0.004, 0.072, 0.002);
      cheek.rotation.x = -0.10;
      cheek.castShadow = true;
      helmetGroup.add(cheek);
    }
    const helmNeckGuard = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.114, 0.130, 0.105, 18, 1, true, Math.PI * 0.54, Math.PI * 0.92)),
      helmTrimMat,
    );
    helmNeckGuard.position.set(0, 0.055, -0.016);
    helmetGroup.add(helmNeckGuard);

    // =========================================================================
    // ARTICULATED ARMS + PAULDRONS + VAMBRACES + GAUNTLETS + SWORD & SHIELD
    // =========================================================================
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.232, 0.238, 0);
      chest.add(shoulder);

      // Smooth anatomical/chainmail shoulder ball bridge (eliminates joint gaps!)
      const deltoidGeo = trackGeo(new THREE.SphereGeometry(0.068, 16, 14));
      deltoidGeo.scale(1.0, 1.12, 0.98);
      const deltoid = new THREE.Mesh(deltoidGeo, skinMat);
      deltoid.castShadow = true;
      shoulder.add(deltoid);

      // Layered 3-tier Pauldron + Rerebrace
      const pauldronGroup = asArmor(new THREE.Group());
      shoulder.add(pauldronGroup);

      const mailShoulder = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.074, 14, 12)), chainmailMat);
      pauldronGroup.add(mailShoulder);

      for (let tier = 0; tier < 3; tier++) {
        const pRadius = 0.092 - tier * 0.008;
        const pGeo = trackGeo(
          new THREE.SphereGeometry(pRadius, 14, 10, 0, Math.PI, 0, Math.PI * 0.58),
        );
        const pPlate = new THREE.Mesh(pGeo, steelMat);
        pPlate.rotation.z = side * (-0.35 - tier * 0.18);
        pPlate.rotation.y = side === 1 ? 0 : Math.PI;
        pPlate.position.set(side * (0.012 + tier * 0.005), 0.015 - tier * 0.042, 0);
        pPlate.castShadow = true;
        pauldronGroup.add(pPlate);
      }

      // Upper arm
      const upperArmGeo = trackGeo(
        createLatheLimb([
          [0.046, -0.275],
          [0.053, -0.18],
          [0.058, -0.10],
          [0.056, 0.0],
        ], 16),
      );
      const upperArm = new THREE.Mesh(upperArmGeo, skinMat);
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      // Upper arm armor guard + leather strap
      const rerebrace = asArmor(
        new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.054, 0.14, 14)), darkSteelMat),
      );
      rerebrace.position.y = -0.165;
      rerebrace.castShadow = true;
      shoulder.add(rerebrace);

      const upperStrap = asArmor(
        new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.022, 14)), leatherMat),
      );
      upperStrap.position.y = -0.205;
      shoulder.add(upperStrap);

      // Elbow joint (oversized smooth sphere bridge + steel couter)
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.275, 0);
      shoulder.add(elbow);

      const elbowBridge = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.048, 14, 12)), jointMat);
      elbow.add(elbowBridge);

      const mailElbow = asArmor(
        new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 12, 10)), chainmailMat),
      );
      elbow.add(mailElbow);

      const couter = asArmor(
        new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6)), steelMat),
      );
      couter.rotation.x = -Math.PI * 0.55;
      couter.position.z = -0.018;
      couter.castShadow = true;
      elbow.add(couter);

      // Forearm
      const forearmGeo = trackGeo(
        createLatheLimb([
          [0.034, -0.25],
          [0.040, -0.16],
          [0.048, -0.07],
          [0.045, 0.0],
        ], 16),
      );
      const forearm = new THREE.Mesh(forearmGeo, skinMat);
      forearm.castShadow = true;
      elbow.add(forearm);

      // Steel Vambrace + twin leather straps
      const vambrace = asArmor(
        new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.053, 0.042, 0.21, 14)), steelMat),
      );
      vambrace.position.y = -0.135;
      vambrace.castShadow = true;
      elbow.add(vambrace);

      for (const sy of [-0.075, -0.185]) {
        const vStrap = asArmor(
          new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.053, 0.02, 14)), leatherMat),
        );
        vStrap.position.y = sy;
        elbow.add(vStrap);
      }

      // Wrist + Articulated Gauntlet Hand
      const wrist = new THREE.Group();
      wrist.position.set(0, -0.255, 0);
      elbow.add(wrist);

      const wristBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.033, 12, 10)), jointMat);
      wrist.add(wristBall);

      const palm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.082, 0.076)), skinMat);
      palm.position.set(0, -0.045, 0.004);
      palm.castShadow = true;
      wrist.add(palm);

      const gauntletCuff = asArmor(
        new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.086, 0.084)), leatherMat),
      );
      gauntletCuff.position.set(0, -0.044, 0.004);
      wrist.add(gauntletCuff);

      const knucklePlate = asArmor(
        new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.068, 0.084)), steelMat),
      );
      knucklePlate.position.set(side * 0.018, -0.044, 0.004);
      wrist.add(knucklePlate);

      const fingers = new THREE.Group();
      fingers.position.set(0, -0.082, 0.004);
      wrist.add(fingers);

      const fingerGeo = trackGeo(new THREE.CapsuleGeometry(0.009, 0.052, 4, 6));
      for (let f = 0; f < 4; f++) {
        const lenScale = f === 1 ? 1.08 : f === 3 ? 0.85 : 1.0;
        const zOff = (f - 1.5) * 0.0175;
        const finger = new THREE.Mesh(fingerGeo, skinMat);
        finger.scale.set(1, lenScale, 1);
        finger.position.set(0, -0.03 * lenScale, zOff);
        fingers.add(finger);

        const armorFinger = asArmor(new THREE.Mesh(fingerGeo, darkSteelMat));
        armorFinger.scale.set(1.18, lenScale * 0.95, 1.18);
        armorFinger.position.set(side * 0.003, -0.028 * lenScale, zOff);
        fingers.add(armorFinger);
      }

      const thumb = new THREE.Group();
      thumb.position.set(side * -0.012, -0.032, 0.038);
      wrist.add(thumb);
      const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.01, 0.038, 4, 6));
      const thumbMesh = new THREE.Mesh(thumbGeo, skinMat);
      thumbMesh.position.set(0, -0.022, 0.012);
      thumbMesh.rotation.x = 0.35;
      thumb.add(thumbMesh);

      const armorThumb = asArmor(new THREE.Mesh(thumbGeo, leatherMat));
      armorThumb.scale.setScalar(1.15);
      armorThumb.position.copy(thumbMesh.position);
      armorThumb.rotation.copy(thumbMesh.rotation);
      thumb.add(armorThumb);

      return { shoulder, elbow, wrist, fingers, thumb };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // =========================================================================
    // WEAPONS: BROADSWORD (Right Hand) & HEATER SHIELD (Left Forearm/Hand)
    // =========================================================================
    const swordGroup = asArmor(new THREE.Group());
    // Held naturally in right hand palm pointing forward-outward along grip axis
    swordGroup.position.set(-0.006, -0.058, 0.012);
    swordGroup.rotation.set(Math.PI * 0.46, 0, 0);
    rightArm.wrist.add(swordGroup);

    // Leather grip
    const swordGrip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.018, 0.21, 10)), leatherMat);
    swordGroup.add(swordGrip);

    // Bronze pommel
    const pommel = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.028, 0)), bronzeMat);
    pommel.position.y = -0.118;
    swordGroup.add(pommel);

    // Bronze flared crossguard
    const crossguard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.026, 0.21)), bronzeMat);
    crossguard.position.y = 0.11;
    swordGroup.add(crossguard);
    for (const qz of [-0.105, 0.105]) {
      const quillon = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.016, 0.045, 6)), bronzeMat);
      quillon.position.set(0, 0.12, qz);
      quillon.rotation.x = qz > 0 ? 0.65 : -0.65;
      swordGroup.add(quillon);
    }

    // Steel blade + central fuller ridge + tip
    const bladeMain = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.011, 0.72, 0.056)), bladeMat);
    bladeMain.position.y = 0.485;
    bladeMain.castShadow = true;
    swordGroup.add(bladeMain);

    const fuller = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.015, 0.56, 0.014)), darkSteelMat);
    fuller.position.y = 0.42;
    swordGroup.add(fuller);

    const bladeTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.032, 0.16, 4)), bladeMat);
    bladeTip.scale.set(0.32, 1, 1.0);
    bladeTip.position.y = 0.92;
    bladeTip.castShadow = true;
    swordGroup.add(bladeTip);

    // Dynamic Fluid Sword Slash Crescent Ribbons attached in front of hero (Right & Left Dual-Blade)
    this.slashCrescentGeo = trackGeo(buildCrescentRibbonGeo(0.56, 1.44, Math.PI * 1.18, 64, 8));
    this.spinCrescentGeo = trackGeo(buildCrescentRibbonGeo(0.68, 1.62, Math.PI * 1.88, 84, 8));
    const slashTrailMesh = new THREE.Mesh(this.slashCrescentGeo, slashTrailMat);
    slashTrailMesh.position.set(0, 1.28, 0.35);
    slashTrailMesh.rotation.x = Math.PI * 0.5;
    slashTrailMesh.frustumCulled = false;
    this.group.add(slashTrailMesh);

    const leftSlashTrailMat = createSlashShaderMaterial();
    this.disposables.push(leftSlashTrailMat);
    const leftSlashTrailMesh = new THREE.Mesh(this.slashCrescentGeo, leftSlashTrailMat);
    leftSlashTrailMesh.position.set(0, 1.28, 0.35);
    leftSlashTrailMesh.rotation.x = Math.PI * 0.5;
    leftSlashTrailMesh.visible = false;
    leftSlashTrailMesh.frustumCulled = false;
    this.group.add(leftSlashTrailMesh);

    // Dynamic Combat PointLight casting crisp highlights onto steel, grass, trees & enemies
    const slashLight = new THREE.PointLight(0x74f2ff, 0, 10.5, 2);
    slashLight.castShadow = false;
    slashLight.position.set(0, 1.35, 0.9);
    this.group.add(slashLight);

    // HEATER SHIELD mounted naturally along outer Left Forearm & Hand
    const shieldGroup = asArmor(new THREE.Group());
    // Positioned outside left forearm, angled slightly forward for natural guard posture
    shieldGroup.position.set(-0.072, -0.175, 0.025);
    shieldGroup.rotation.set(0.12, -Math.PI * 0.48, 0.08);
    leftArm.elbow.add(shieldGroup);

    const shieldShape = createHeaterShieldShape(0.50, 0.74);
    const shieldBackGeo = trackGeo(
      new THREE.ExtrudeGeometry(shieldShape, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      }),
    );
    const shieldWoodBody = new THREE.Mesh(shieldBackGeo, shieldWoodMat);
    shieldWoodBody.castShadow = true;
    shieldWoodBody.receiveShadow = true;
    shieldGroup.add(shieldWoodBody);

    // Front engraved steel face plate
    const shieldFrontGeo = trackGeo(
      new THREE.ExtrudeGeometry(createHeaterShieldShape(0.45, 0.68), {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
      }),
    );
    const shieldFrontFace = new THREE.Mesh(shieldFrontGeo, shieldFaceMat);
    shieldFrontFace.position.z = 0.022;
    shieldFrontFace.castShadow = true;
    shieldGroup.add(shieldFrontFace);

    // Bronze outer rim frame + central raised cross emblem (matches 3272.png!)
    const bronzeRimGeo = trackGeo(
      new THREE.ExtrudeGeometry(shieldShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.009,
        bevelSize: 0.012,
        bevelSegments: 2,
      }),
    );
    const shieldRim = new THREE.Mesh(bronzeRimGeo, bronzeMat);
    shieldRim.position.z = 0.012;
    shieldRim.scale.set(1.03, 1.02, 1);
    // Keep front face visible ahead of rim center by placing rim slightly behind front face and cross ahead
    shieldRim.position.z = 0.01;
    shieldGroup.add(shieldRim);

    const crossVert = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.56, 0.024)), bronzeMat);
    crossVert.position.set(0, -0.02, 0.042);
    const crossHoriz = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.068, 0.024)), bronzeMat);
    crossHoriz.position.set(0, 0.14, 0.042);
    const bossCenter = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 12, 10)), bronzeMat);
    bossCenter.scale.set(1, 1, 0.55);
    bossCenter.position.set(0, 0.14, 0.052);
    shieldGroup.add(crossVert, crossHoriz, bossCenter);

    // Inner steel & leather forearm straps on the back of the shield
    for (const sy of [-0.08, 0.12]) {
      const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.038, 0.014)), darkSteelMat);
      band.position.set(0, sy, -0.012);
      const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.044, 0.036)), leatherMat);
      strap.position.set(0, sy, -0.024);
      shieldGroup.add(band, strap);
    }

    // Tapered Piercing Thrust / Shockwave Cone (Hit 3 Lunge)
    const bashGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.72, 1.68, 36, 8, true));
    bashGeo.rotateX(Math.PI * 0.5);
    const bashTrailMesh = new THREE.Mesh(bashGeo, bashTrailMat);
    bashTrailMesh.position.set(0.14, 1.24, 1.15);
    bashTrailMesh.frustumCulled = false;
    this.group.add(bashTrailMesh);

    // =========================================================================
    // KNIGHTLY RECURVE BOW (Left Hand Grip Centered at Fist) + DYNAMIC STRING + NOCKED ARROW + QUIVER
    // =========================================================================
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0.012, -0.048, 0.004);
    bowGroup.rotation.set(Math.PI * 0.5, 0, 0);
    leftArm.wrist.add(bowGroup);

    // Shifted so bowGrip sits at (0,0,0) squarely inside left fist!
    const asBaseBow = <T extends THREE.Object3D>(obj: T): T => {
      this.baseBowMeshes.push(obj);
      return obj;
    };

    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.68, -0.25),
      new THREE.Vector3(0, -0.52, -0.105),
      new THREE.Vector3(0, -0.25, -0.01),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.25, -0.01),
      new THREE.Vector3(0, 0.52, -0.105),
      new THREE.Vector3(0, 0.68, -0.25),
    ]);
    const bowStaveGeo = trackGeo(new THREE.TubeGeometry(bowCurve, 32, 0.018, 10, false));
    const bowStave = asBaseBow(new THREE.Mesh(bowStaveGeo, shieldWoodMat));
    bowStave.castShadow = true;
    bowGroup.add(bowStave);

    // Leather ergonomic bow riser grip centered right in the left fist (0,0,0)
    const bowGrip = asBaseBow(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 12)), leatherMat));
    bowGrip.position.set(0, 0, 0);
    bowGroup.add(bowGrip);

    for (const dir of [-1, 1]) {
      const collar = asBaseBow(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.023, 0.024, 0.06, 10)), bronzeMat));
      collar.position.set(0, dir * 0.24, -0.01);
      collar.rotation.x = dir * 0.24;
      const tipCap = asBaseBow(new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.022, 0.075, 8)), bronzeMat));
      tipCap.position.set(0, dir * 0.70, -0.265);
      tipCap.rotation.x = dir > 0 ? -0.45 : Math.PI + 0.45;
      const tipGem = asBaseBow(
        new THREE.Mesh(
          trackGeo(new THREE.OctahedronGeometry(0.016, 0)),
          new THREE.MeshStandardMaterial({
            color: 0x7ef9ff,
            emissive: 0x0ea5e9,
            emissiveIntensity: 1.5,
            roughness: 0.18,
          }),
        ),
      );
      this.disposables.push(tipGem.material);
      tipGem.position.set(0, dir * 0.64, -0.215);
      bowGroup.add(collar, tipCap, tipGem);
    }

    // Dynamic 2-segment glowing silver-cyan bowstring (brightens in Divine Seraphic mode)
    const strMat = new THREE.MeshStandardMaterial({
      color: 0xe2f8ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    this.bowStringMat = strMat;
    this.disposables.push(strMat);
    const strSegGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 1.0, 6));
    const bowStringTop = new THREE.Mesh(strSegGeo, strMat);
    const bowStringBottom = new THREE.Mesh(strSegGeo, strMat);
    bowGroup.add(bowStringTop, bowStringBottom);

    // Nocked Arrow inside bowGroup (rests on bow shelf at z = 0; pulls back along -Z as string draws)
    const nockedArrow = new THREE.Group();
    nockedArrow.position.set(0.024, 0.02, -0.25);
    const nShaft = asBaseBow(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.01, 0.76, 8)), shieldWoodMat));
    nShaft.rotation.x = Math.PI * 0.5;
    nShaft.position.z = 0.38;
    const nHeadMat = new THREE.MeshStandardMaterial({
      color: 0xe0f7ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15,
      metalness: 0.85,
      roughness: 0.2,
    });
    this.disposables.push(nHeadMat);
    const nHead = asBaseBow(new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.028, 0.11, 4)), nHeadMat));
    nHead.scale.set(1.1, 1, 0.45);
    nHead.rotation.x = Math.PI * 0.5;
    nHead.position.z = 0.78;
    nockedArrow.add(nShaft, nHead);
    bowGroup.add(nockedArrow);

    // Back Leather & Bronze Quiver with 5 visible fletched arrows (clears breastplate & cape)
    const quiverGroup = new THREE.Group();
    quiverGroup.position.set(-0.115, 0.17, -0.205);
    quiverGroup.rotation.set(0.18, 0, -0.36);
    chest.add(quiverGroup);

    const quiverBody = asBaseBow(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.044, 0.44, 12)), leatherMat));
    quiverBody.castShadow = true;
    const quiverRim = asBaseBow(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.058, 0.045, 12)), bronzeMat));
    quiverRim.position.y = 0.20;
    quiverGroup.add(quiverBody, quiverRim);

    const featherMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 });
    this.disposables.push(featherMat);
    for (let qa = 0; qa < 5; qa++) {
      const ang = (qa / 5) * Math.PI * 2;
      const rOff = qa === 0 ? 0 : 0.024;
      const qShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.22, 6)), shieldWoodMat);
      qShaft.position.set(Math.cos(ang) * rOff, 0.27 + (qa % 2) * 0.025, Math.sin(ang) * rOff);
      const qFletch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.075, 0.004)), featherMat);
      qFletch.position.copy(qShaft.position);
      qFletch.position.y += 0.08;
      qFletch.rotation.y = ang;
      quiverGroup.add(qShaft, qFletch);
    }

    // =========================================================================
    // ARTICULATED LEGS + CUISSES + POLEYN KNEE GUARDS + GREAVES + SABATONS
    // =========================================================================
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.104, -0.04, 0);
      pelvis.add(hip);

      // Smooth spherical hip bridge (prevents gaps at high knee lift)
      const hipBridge = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.078, 14, 12)), shortsMat);
      hip.add(hipBridge);

      const cuffGeo = trackGeo(
        createLatheLimb([
          [0.078, -0.145],
          [0.082, -0.08],
          [0.085, 0.0],
          [0.075, 0.04],
        ], 16),
      );
      cuffGeo.scale(0.95, 1, 1.05);
      const cuff = new THREE.Mesh(cuffGeo, shortsMat);
      cuff.castShadow = true;
      hip.add(cuff);

      const thighGeo = trackGeo(
        createLatheLimb([
          [0.058, -0.415],
          [0.068, -0.30],
          [0.078, -0.16],
          [0.077, -0.10],
        ], 16),
      );
      thighGeo.scale(0.94, 1, 1.06);
      const thigh = new THREE.Mesh(thighGeo, skinMat);
      thigh.castShadow = true;
      hip.add(thigh);

      // Steel Cuisse (curved thigh armor)
      const cuisse = asArmor(
        new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.084, 0.066, 0.30, 14)), steelMat),
      );
      cuisse.scale.set(0.96, 1, 1.08);
      cuisse.position.y = -0.225;
      cuisse.castShadow = true;
      hip.add(cuisse);

      // Knee joint (smooth bridge + Poleyn knee guard)
      const knee = new THREE.Group();
      knee.position.set(0, -0.42, 0);
      hip.add(knee);

      const kneeCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.058, 14, 12)), jointMat);
      kneeCap.scale.set(0.95, 1.04, 1.05);
      knee.add(kneeCap);

      const poleyn = asArmor(new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.072, 1)), steelMat));
      poleyn.scale.set(0.95, 1.15, 0.85);
      poleyn.position.set(0, 0, 0.024);
      poleyn.castShadow = true;
      knee.add(poleyn);

      // Shin & Calf
      const shinGeo = trackGeo(
        createLatheLimb([
          [0.038, -0.405],
          [0.045, -0.29],
          [0.060, -0.16],
          [0.056, -0.05],
          [0.052, 0.0],
        ], 16),
      );
      shinGeo.scale(0.92, 1, 1.08);
      const shin = new THREE.Mesh(shinGeo, skinMat);
      shin.castShadow = true;
      knee.add(shin);

      // Steel Shin Greave + leather straps
      const greave = asArmor(
        new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.064, 0.044, 0.35, 14)), steelMat),
      );
      greave.scale.set(0.94, 1, 1.12);
      greave.position.y = -0.205;
      greave.castShadow = true;
      knee.add(greave);

      // Ankle & Foot / Sabaton Boot
      const ankle = new THREE.Group();
      ankle.position.set(0, -0.405, 0);
      knee.add(ankle);

      const ankleBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 12, 10)), jointMat);
      ankle.add(ankleBall);

      // Barefoot meshes (shown if armor toggled off)
      const footBare = asBare(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.084, 0.046, 0.195)), skinMat));
      footBare.position.set(0, -0.045, 0.052);
      footBare.castShadow = true;
      ankle.add(footBare);

      // Articulated Steel Sabaton Boot (matches 3272.png segmented steel boots!)
      const sabatonGroup = asArmor(new THREE.Group());
      ankle.add(sabatonGroup);

      const ankleCuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.052, 0.095, 12)), darkSteelMat);
      ankleCuff.position.y = -0.005;
      sabatonGroup.add(ankleCuff);

      const bootBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.098, 0.058, 0.21)), steelMat);
      bootBody.position.set(0, -0.044, 0.056);
      bootBody.castShadow = true;
      sabatonGroup.add(bootBody);

      const bootToe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.049, 10, 8)), steelMat);
      bootToe.scale.set(1.0, 0.58, 1.25);
      bootToe.position.set(0, -0.05, 0.155);
      sabatonGroup.add(bootToe);

      return { hip, knee, ankle };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    // =========================================================================
    // SERAPHIC WINGED KNIGHT ARMOR (3284.png) + ARTICULATED WINGS + LIGHTNING SWORD + AURA
    // =========================================================================
    const seraphSilverMat = new THREE.MeshPhysicalMaterial({
      map: textures.armorSteel,
      bumpMap: textures.armorBump,
      bumpScale: 0.05,
      color: 0xe6edf6,
      roughness: 0.2,
      metalness: 0.88,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
    });
    const seraphHelmMat = seraphSilverMat.clone();
    seraphHelmMat.side = THREE.DoubleSide;
    const seraphDarkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x5c6675,
      roughness: 0.36,
      metalness: 0.78,
    });
    const seraphGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xe9bf5e,
      roughness: 0.22,
      metalness: 0.9,
      clearcoat: 0.36,
    });
    const seraphGemMat = new THREE.MeshStandardMaterial({
      color: 0x93e5ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.9,
      roughness: 0.14,
      metalness: 0.2,
    });
    const seraphFeatherMat = new THREE.MeshStandardMaterial({
      map: textures.featherVane,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      color: 0xf8fbff,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.18,
      roughness: 0.5,
      metalness: 0.06,
    });
    seraphFeatherMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.featherWindUniforms.uTime;
      shader.uniforms.uWingFlow = this.featherWindUniforms.uWingFlow;
      shader.vertexShader =
        `uniform float uTime;\nuniform float uWingFlow;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float fTip = pow(clamp(1.0 - uv.y, 0.0, 1.0), 1.6);
           float fPhase = uTime * 3.9 + position.y * 5.0 + position.x * 13.0;
           transformed.z += sin(fPhase) * 0.032 * fTip * uWingFlow;
           transformed.x += cos(fPhase * 0.75) * 0.011 * fTip * uWingFlow;`,
        );
    };
    const seraphTabardMat = new THREE.MeshStandardMaterial({
      map: textures.seraphicTabard,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const seraphStrapMat = new THREE.MeshStandardMaterial({
      color: 0x5a3822,
      roughness: 0.74,
      metalness: 0.06,
    });
    this.disposables.push(
      seraphSilverMat,
      seraphHelmMat,
      seraphDarkSteelMat,
      seraphGoldMat,
      seraphGemMat,
      seraphFeatherMat,
      seraphTabardMat,
      seraphStrapMat,
    );

    const asSeraph = <T extends THREE.Object3D>(obj: T): T => {
      this.seraphicMeshes.push(obj);
      return obj;
    };

    // 1. Pelvis: Crossed Leather Waist Belts, Royal Ivory-Gold Tabard, Chainmail Skirt & 4-Tier Tassets
    const sPelvisGroup = asSeraph(new THREE.Group());
    pelvis.add(sPelvisGroup);

    const sMailSkirt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.162, 0.218, 0.26, 20, 1, true)),
      chainmailMat,
    );
    sMailSkirt.scale.set(1.14, 1, 0.84);
    sMailSkirt.position.y = 0.02;
    sPelvisGroup.add(sMailSkirt);

    const sBeltUpper = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.166, 0.17, 0.052, 20)),
      seraphStrapMat,
    );
    sBeltUpper.scale.set(1.12, 1, 0.82);
    sBeltUpper.position.y = 0.125;
    sPelvisGroup.add(sBeltUpper);

    const sBeltCross = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.172, 0.176, 0.044, 20)),
      seraphStrapMat,
    );
    sBeltCross.scale.set(1.13, 1, 0.83);
    sBeltCross.position.y = 0.088;
    sBeltCross.rotation.z = -0.14;
    sPelvisGroup.add(sBeltCross);

    const sBuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.066, 0.028)), seraphGoldMat);
    sBuckle.position.set(0, 0.115, 0.138);
    sPelvisGroup.add(sBuckle);

    const sTabardGeo = trackGeo(new THREE.PlaneGeometry(0.18, 0.42, 2, 3));
    const sFrontTabard = new THREE.Mesh(sTabardGeo, seraphTabardMat);
    sFrontTabard.position.set(0, -0.075, 0.148);
    sFrontTabard.rotation.x = -0.09;
    sFrontTabard.castShadow = true;
    sPelvisGroup.add(sFrontTabard);

    const sBackTabard = new THREE.Mesh(sTabardGeo, seraphTabardMat);
    sBackTabard.position.set(0, -0.075, -0.148);
    sBackTabard.rotation.x = 0.09;
    sPelvisGroup.add(sBackTabard);

    const buildSeraphTasset = (targetParent: THREE.Group, side: -1 | 1) => {
      const tg = asSeraph(new THREE.Group());
      targetParent.add(tg);
      for (let tier = 0; tier < 4; tier++) {
        const rTop = 0.096 + tier * 0.009;
        const rBot = 0.106 + tier * 0.009;
        const plate = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(rTop, rBot, 0.066, 10, 1, false, -0.68, 1.36)),
          seraphSilverMat,
        );
        plate.rotation.y = side * Math.PI * 0.5;
        plate.position.set(side * 0.005 * tier, -0.036 - tier * 0.058, 0);
        plate.rotation.z = side * -0.12;
        plate.castShadow = true;
        tg.add(plate);

        const goldEdge = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(rBot - 0.001, rBot + 0.002, 0.012, 10, 1, false, -0.68, 1.36)),
          seraphGoldMat,
        );
        goldEdge.rotation.y = plate.rotation.y;
        goldEdge.position.set(side * 0.005 * tier, -0.064 - tier * 0.058, 0);
        goldEdge.rotation.z = plate.rotation.z;
        tg.add(goldEdge);
      }
    };
    buildSeraphTasset(leftTasset, -1);
    buildSeraphTasset(rightTasset, 1);

    // 2. Waist: Segmented Abdominal Silver V-Chevrons + Gold Trim
    const sWaistGroup = asSeraph(new THREE.Group());
    waist.add(sWaistGroup);
    for (let row = 0; row < 3; row++) {
      const wPlate = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.154 + row * 0.005, 0.15 + row * 0.004, 0.064, 18)),
        seraphSilverMat,
      );
      wPlate.scale.set(1.12, 1, 0.84);
      wPlate.position.y = 0.03 + row * 0.06;
      wPlate.castShadow = true;
      sWaistGroup.add(wPlate);

      const wTrim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.156 + row * 0.005, 0.156 + row * 0.005, 0.012, 18)),
        seraphGoldMat,
      );
      wTrim.scale.set(1.13, 1, 0.85);
      wTrim.position.y = 0.005 + row * 0.06;
      sWaistGroup.add(wTrim);
    }

    // 3. Chest: Radiant Silver-Gold Breastplate, Winged Lion Medallion & X-Wing Harness
    const sChestGroup = asSeraph(new THREE.Group());
    chest.add(sChestGroup);

    const sBreastplate = new THREE.Mesh(
      trackGeo(
        createLatheLimb([
          [0.168, -0.015],
          [0.194, 0.085],
          [0.214, 0.185],
          [0.192, 0.248],
          [0.094, 0.29],
        ], 22),
      ),
      seraphSilverMat,
    );
    sBreastplate.scale.set(1.16, 1, 0.85);
    sBreastplate.castShadow = true;
    sChestGroup.add(sBreastplate);

    const sGoldCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.092, 0.114, 0.058, 18)),
      seraphSilverMat,
    );
    sGoldCollar.position.set(0, 0.298, 0.005);
    sChestGroup.add(sGoldCollar);

    const sCollarRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.104, 0.01, 8, 22)),
      seraphGoldMat,
    );
    sCollarRim.rotation.x = Math.PI * 0.45;
    sCollarRim.position.set(0, 0.275, 0.02);
    sChestGroup.add(sCollarRim);

    const sChestKeel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.21, 0.036)), seraphGoldMat);
    sChestKeel.position.set(0, 0.105, 0.166);
    sChestKeel.rotation.x = -0.16;
    sChestGroup.add(sChestKeel);

    // Winged Golden Lion Crest on Sternum (exact match to 3284.png!)
    const lionGroup = new THREE.Group();
    lionGroup.position.set(0, 0.165, 0.182);
    sChestGroup.add(lionGroup);

    const lionHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 12, 10)), seraphGoldMat);
    lionHead.scale.set(1.0, 1.08, 0.65);
    lionGroup.add(lionHead);
    for (let m = 0; m < 8; m++) {
      const a = (m / 8) * Math.PI * 2;
      const tuft = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.012, 0.026, 5)), seraphGoldMat);
      tuft.position.set(Math.cos(a) * 0.03, Math.sin(a) * 0.03, -0.004);
      tuft.rotation.z = a - Math.PI * 0.5;
      lionGroup.add(tuft);
    }
    for (const side of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        const chestWing = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.072 - f * 0.012, 0.016, 0.012)),
          seraphGoldMat,
        );
        chestWing.position.set(side * (0.058 + f * 0.004), 0.014 - f * 0.018, -0.008);
        chestWing.rotation.z = side * (0.34 - f * 0.18);
        chestWing.rotation.y = side * -0.22;
        lionGroup.add(chestWing);
      }
      // Gold shoulder strap + back X-harness
      const fStrap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.088, 0.18)), seraphStrapMat);
      fStrap.position.set(side * 0.122, 0.256, 0.01);
      fStrap.rotation.z = side * -0.18;
      sChestGroup.add(fStrap);

      const sGoldBuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.03, 0.016)), seraphGoldMat);
      sGoldBuckle.position.set(side * 0.122, 0.226, 0.106);
      sChestGroup.add(sGoldBuckle);

      const xCross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.24, 0.016)), seraphStrapMat);
      xCross.position.set(side * 0.06, 0.15, -0.175);
      xCross.rotation.z = side * 0.62;
      sChestGroup.add(xCross);
    }

    const backPlateOct = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.026, 8)),
      seraphSilverMat,
    );
    backPlateOct.rotation.x = Math.PI * 0.5;
    backPlateOct.position.set(0, 0.16, -0.178);
    sChestGroup.add(backPlateOct);

    // 4. Thick Multi-Layered Sculpted Seraph Wings (Root -> Mid -> Tip) mounted to Chest Harness
    const featherGeoInner = trackGeo(createVolumetricFeatherGeo(0.145, 0.45, 0.016, 0.055));
    const featherGeoInnerCovert = trackGeo(createVolumetricFeatherGeo(0.135, 0.27, 0.020, 0.035));
    const featherGeoMid = trackGeo(createVolumetricFeatherGeo(0.16, 0.65, 0.017, 0.075));
    const featherGeoMidCovert = trackGeo(createVolumetricFeatherGeo(0.145, 0.36, 0.021, 0.045));
    const featherGeoTip = trackGeo(createVolumetricFeatherGeo(0.16, 0.84, 0.016, 0.095));
    const featherGeoTipCovert = trackGeo(createVolumetricFeatherGeo(0.14, 0.46, 0.019, 0.055));

    const buildSeraphWing = (side: -1 | 1) => {
      const wingRoot = asSeraph(new THREE.Group());
      wingRoot.position.set(side * 0.125, 0.215, -0.184);
      chest.add(wingRoot);

      // Golden shoulder mount + glowing sapphire inlay + sculpted wing-arm bolster
      const hingeMount = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.032, 0.13, 6, 10)),
        seraphGoldMat,
      );
      hingeMount.rotation.z = side * -0.25;
      hingeMount.position.set(side * 0.024, -0.02, -0.012);
      wingRoot.add(hingeMount);

      const hingeGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.020, 0)), seraphGemMat);
      hingeGem.scale.set(0.85, 1.3, 0.72);
      hingeGem.position.set(side * 0.026, -0.01, -0.042);
      wingRoot.add(hingeGem);

      // Thick golden leading-edge wing spar + downy ivory covert cushion
      const innerSpar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.022, 0.030, 0.38, 10)),
        seraphGoldMat,
      );
      innerSpar.rotation.z = side * -1.18;
      innerSpar.position.set(side * 0.18, 0.10, -0.015);
      wingRoot.add(innerSpar);

      const innerBolster = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.036, 0.28, 6, 10)),
        seraphSilverMat,
      );
      innerBolster.rotation.z = side * -1.18;
      innerBolster.scale.set(1.0, 1.0, 1.35);
      innerBolster.position.set(side * 0.17, 0.092, -0.028);
      wingRoot.add(innerBolster);

      // Inner Root: 3 staggered volumetric plumage layers (rear pinions, front & back thick coverts)
      for (let i = 0; i < 7; i++) {
        const u = i / 6;
        const px = side * (0.045 + u * 0.28);
        const py = 0.018 + u * 0.145;
        const rotZ = side * (0.26 + u * 0.46);

        const primary = new THREE.Mesh(featherGeoInner, seraphFeatherMat);
        primary.position.set(px, py, -0.028 - (i % 2) * 0.012);
        primary.rotation.z = rotZ;
        primary.rotation.y = side * -0.15;
        primary.scale.setScalar(0.92 + u * 0.24);
        primary.castShadow = true;
        wingRoot.add(primary);

        // Front & rear plush coverts adding deep front-to-back fullness
        for (const zLayer of [0.022, -0.048]) {
          const covert = new THREE.Mesh(featherGeoInnerCovert, seraphFeatherMat);
          covert.position.set(px, py + 0.018, zLayer - (i % 2) * 0.008);
          covert.rotation.z = rotZ * 0.94;
          covert.rotation.y = side * (zLayer > 0 ? -0.22 : -0.08);
          covert.rotation.x = zLayer > 0 ? 0.14 : -0.14;
          covert.scale.setScalar(0.95 + u * 0.18);
          wingRoot.add(covert);
        }
      }

      // Mid Wing Joint (secondary flight feathers + thick sculpted elbow mantle)
      const wingMid = new THREE.Group();
      wingMid.position.set(side * 0.34, 0.165, -0.025);
      wingRoot.add(wingMid);

      const midSpar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.018, 0.024, 0.39, 10)),
        seraphSilverMat,
      );
      midSpar.rotation.z = side * -1.26;
      midSpar.position.set(side * 0.18, 0.095, 0);
      wingMid.add(midSpar);

      const midBolster = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.032, 0.30, 6, 10)),
        seraphSilverMat,
      );
      midBolster.rotation.z = side * -1.26;
      midBolster.scale.set(1.0, 1.0, 1.32);
      midBolster.position.set(side * 0.18, 0.088, -0.014);
      wingMid.add(midBolster);

      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const px = side * (0.025 + u * 0.32);
        const py = 0.012 + u * 0.15;
        const rotZ = side * (0.46 + u * 0.44);

        const primary = new THREE.Mesh(featherGeoMid, seraphFeatherMat);
        primary.position.set(px, py, -0.012 - (i % 2) * 0.010);
        primary.rotation.z = rotZ;
        primary.rotation.y = side * -0.12;
        primary.scale.set(0.96 + u * 0.22, 0.88 + u * 0.32, 1.12);
        primary.castShadow = true;
        wingMid.add(primary);

        for (const zLayer of [0.026, -0.044]) {
          const covert = new THREE.Mesh(featherGeoMidCovert, seraphFeatherMat);
          covert.position.set(px, py + 0.02, zLayer - (i % 2) * 0.008);
          covert.rotation.z = rotZ * 0.92;
          covert.rotation.y = side * (zLayer > 0 ? -0.18 : -0.06);
          covert.rotation.x = zLayer > 0 ? 0.12 : -0.12;
          covert.scale.set(0.98 + u * 0.16, 0.92 + u * 0.22, 1.15);
          wingMid.add(covert);
        }
      }

      // Tip Wing Joint (long sweeping primary pinion feathers + thick layered coverts)
      const wingTip = new THREE.Group();
      wingTip.position.set(side * 0.35, 0.165, -0.015);
      wingMid.add(wingTip);

      const tipSpar = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.018, 0.32, 8)),
        seraphGoldMat,
      );
      tipSpar.rotation.z = side * -1.38;
      tipSpar.position.set(side * 0.14, 0.055, 0);
      wingTip.add(tipSpar);

      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const px = side * (0.035 + u * 0.25);
        const py = 0.018 + u * 0.12;
        const rotZ = side * (0.70 + u * 0.82);

        const primary = new THREE.Mesh(featherGeoTip, seraphFeatherMat);
        primary.position.set(px, py, -0.010 - (i % 2) * 0.010);
        primary.rotation.z = rotZ;
        primary.rotation.y = side * -0.08;
        primary.scale.set(0.98, 0.94 + (1 - Math.abs(u - 0.45)) * 0.28, 1.12);
        primary.castShadow = true;
        wingTip.add(primary);

        if (i < 7) {
          for (const zLayer of [0.022, -0.038]) {
            const covert = new THREE.Mesh(featherGeoTipCovert, seraphFeatherMat);
            covert.position.set(px, py + 0.014, zLayer);
            covert.rotation.z = rotZ * 0.92;
            covert.rotation.y = side * (zLayer > 0 ? -0.14 : -0.04);
            covert.rotation.x = zLayer > 0 ? 0.10 : -0.10;
            covert.scale.set(0.98, 0.94 + u * 0.14, 1.15);
            wingTip.add(covert);
          }
        }
      }

      return { wingRoot, wingMid, wingTip };
    };
    const leftWing = buildSeraphWing(-1);
    const rightWing = buildSeraphWing(1);

    // 5. Head: Winged Paladin Closed Helmet with Diamond Sapphire Brow Gem & Ear-Wings (3284.png)
    const sHelmGroup = asSeraph(new THREE.Group());
    head.add(sHelmGroup);

    const sHelmDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.13, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.64)),
      seraphHelmMat,
    );
    sHelmDome.scale.set(0.94, 1.14, 1.05);
    sHelmDome.position.set(0, 0.118, -0.005);
    sHelmDome.rotation.x = -0.18;
    sHelmDome.castShadow = true;
    sHelmGroup.add(sHelmDome);

    // Closed visor cheek & chin faceplates framing a dark T-slit visor
    const sVisorBack = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.112, 0.104, 0.115, 16, 1, false, -0.82, 1.64)),
      seraphDarkSteelMat,
    );
    sVisorBack.position.set(0, 0.082, 0.006);
    sHelmGroup.add(sVisorBack);

    for (const side of [-1, 1]) {
      const faceGuard = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.122, 0.108, 0.112, 14, 1, true, side > 0 ? 0.22 : -1.48, 1.26)),
        seraphHelmMat,
      );
      faceGuard.scale.set(0.95, 1, 1.04);
      faceGuard.position.set(side * 0.006, 0.072, 0.01);
      faceGuard.castShadow = true;
      sHelmGroup.add(faceGuard);
    }

    const sVisorBrow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.133, 0.135, 0.026, 20, 1, true, -0.92, 1.84)),
      seraphGoldMat,
    );
    sVisorBrow.scale.set(0.94, 1, 1.06);
    sVisorBrow.position.set(0, 0.145, 0.01);
    sVisorBrow.rotation.x = 0.22;
    sHelmGroup.add(sVisorBrow);

    const sHelmCrest = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.124, 0.019, 8, 22, Math.PI * 0.94)),
      seraphGoldMat,
    );
    sHelmCrest.rotation.y = Math.PI * 0.5;
    sHelmCrest.rotation.z = -0.06;
    sHelmCrest.position.set(0, 0.14, -0.006);
    sHelmGroup.add(sHelmCrest);

    const sHelmGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.022, 0)), seraphGemMat);
    sHelmGem.scale.set(0.85, 1.35, 0.6);
    sHelmGem.position.set(0, 0.152, 0.132);
    sHelmGroup.add(sHelmGem);

    const sHelmNeck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.116, 0.136, 0.105, 18, 1, true, Math.PI * 0.5, Math.PI)),
      seraphHelmMat,
    );
    sHelmNeck.position.set(0, 0.048, -0.018);
    sHelmGroup.add(sHelmNeck);

    // Sculpted Silver Ear-Wings on Helmet (4 feathers per side)
    for (const side of [-1, 1]) {
      const helmEarWing = new THREE.Group();
      helmEarWing.position.set(side * 0.112, 0.145, -0.01);
      helmEarWing.rotation.set(-0.22, side * -0.22, side * -0.26);
      sHelmGroup.add(helmEarWing);

      const earGoldBase = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.018, 0.055, 6)), seraphGoldMat);
      earGoldBase.rotation.z = side * -0.35;
      helmEarWing.add(earGoldBase);

      for (let f = 0; f < 4; f++) {
        const wFeather = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.01, 0.16 - f * 0.024, 0.032)),
          seraphSilverMat,
        );
        wFeather.position.set(side * (0.014 + f * 0.006), 0.068 - f * 0.014, -0.022 - f * 0.022);
        wFeather.rotation.x = -0.36 - f * 0.16;
        wFeather.rotation.z = side * -0.22;
        helmEarWing.add(wFeather);
      }
    }

    // 6. Arms: Winged Gold-Sapphire Pauldrons, Pointed Couters, Winged Vambraces & Gauntlets
    const attachSeraphArm = (
      arm: { shoulder: THREE.Group; elbow: THREE.Group; wrist: THREE.Group; fingers: THREE.Group },
      side: -1 | 1,
    ) => {
      const sPauldron = asSeraph(new THREE.Group());
      arm.shoulder.add(sPauldron);

      const mailS = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.076, 14, 12)), chainmailMat);
      sPauldron.add(mailS);

      for (let tier = 0; tier < 3; tier++) {
        const pr = 0.098 - tier * 0.009;
        const pPlate = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(pr, 14, 10, 0, Math.PI, 0, Math.PI * 0.58)),
          seraphSilverMat,
        );
        pPlate.rotation.z = side * (-0.34 - tier * 0.18);
        pPlate.rotation.y = side === 1 ? 0 : Math.PI;
        pPlate.position.set(side * (0.014 + tier * 0.005), 0.018 - tier * 0.042, 0);
        pPlate.castShadow = true;
        sPauldron.add(pPlate);

        const pGoldRim = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(pr * 0.98, 0.007, 6, 16, Math.PI)),
          seraphGoldMat,
        );
        pGoldRim.rotation.copy(pPlate.rotation);
        pGoldRim.position.set(side * (0.016 + tier * 0.005), -0.002 - tier * 0.042, 0);
        sPauldron.add(pGoldRim);
      }

      // Side Sapphire Medallion + 4-Feather Pauldron Wing Crest (matches 3284.png!)
      const sideGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.022, 0)), seraphGemMat);
      sideGem.position.set(side * 0.098, -0.028, 0.018);
      sPauldron.add(sideGem);
      const sideGemRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.024, 0.006, 6, 14)), seraphGoldMat);
      sideGemRing.rotation.y = Math.PI * 0.5;
      sideGemRing.position.copy(sideGem.position);
      sPauldron.add(sideGemRing);

      for (let f = 0; f < 4; f++) {
        const pwFeather = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.014, 0.14 - f * 0.018, 0.036)),
          seraphSilverMat,
        );
        pwFeather.position.set(side * (0.04 + f * 0.018), 0.092 - f * 0.016, -0.01 - f * 0.014);
        pwFeather.rotation.z = side * (-0.36 - f * 0.18);
        pwFeather.rotation.x = -0.18 - f * 0.1;
        pwFeather.castShadow = true;
        sPauldron.add(pwFeather);
      }

      const sRerebrace = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.064, 0.056, 0.14, 14)),
        seraphSilverMat,
      );
      sRerebrace.position.y = -0.165;
      sPauldron.add(sRerebrace);

      const sRereGold = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.014, 14)),
        seraphGoldMat,
      );
      sRereGold.position.y = -0.105;
      sPauldron.add(sRereGold);

      // Elbow Couter + Winged Silver Vambrace
      const sElbowGroup = asSeraph(new THREE.Group());
      arm.elbow.add(sElbowGroup);

      const sCouter = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.056, 1)), seraphSilverMat);
      sCouter.scale.set(0.85, 1.15, 0.9);
      sCouter.position.z = -0.022;
      sElbowGroup.add(sCouter);

      const sVambrace = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.056, 0.044, 0.21, 14)),
        seraphSilverMat,
      );
      sVambrace.position.y = -0.135;
      sVambrace.castShadow = true;
      sElbowGroup.add(sVambrace);

      const sVamWing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.12, 0.042)), seraphGoldMat);
      sVamWing.position.set(side * 0.048, -0.135, 0.005);
      sElbowGroup.add(sVamWing);

      const sWristGroup = asSeraph(new THREE.Group());
      arm.wrist.add(sWristGroup);
      const sCuff = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.086, 0.086)), seraphStrapMat);
      sCuff.position.set(0, -0.044, 0.004);
      const sKnuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.068, 0.086)), seraphSilverMat);
      sKnuckle.position.set(side * 0.02, -0.044, 0.004);
      const sCuffGold = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.016, 0.09)), seraphGoldMat);
      sCuffGold.position.set(0, -0.008, 0.004);
      sWristGroup.add(sCuff, sKnuckle, sCuffGold);

      const fingerGeoS = trackGeo(new THREE.CapsuleGeometry(0.009, 0.05, 4, 6));
      for (let f = 0; f < 4; f++) {
        const sFinger = asSeraph(new THREE.Mesh(fingerGeoS, seraphSilverMat));
        const lenScale = f === 1 ? 1.08 : f === 3 ? 0.85 : 1.0;
        sFinger.scale.set(1.2, lenScale * 0.95, 1.2);
        sFinger.position.set(side * 0.003, -0.028 * lenScale, (f - 1.5) * 0.0175);
        arm.fingers.add(sFinger);
      }
    };
    attachSeraphArm(leftArm, -1);
    attachSeraphArm(rightArm, 1);

    // 7. Legs: Silver & Gold Cuisses, Pointed Poleyns, Winged Greaves & Sabatons
    const attachSeraphLeg = (leg: { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group }) => {
      const sCuisseGroup = asSeraph(new THREE.Group());
      leg.hip.add(sCuisseGroup);

      const sCuisse = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.086, 0.068, 0.30, 14)),
        seraphSilverMat,
      );
      sCuisse.scale.set(0.97, 1, 1.09);
      sCuisse.position.y = -0.225;
      sCuisse.castShadow = true;
      sCuisseGroup.add(sCuisse);

      for (const ty of [-0.10, -0.35]) {
        const cTrim = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(ty > -0.2 ? 0.087 : 0.071, ty > -0.2 ? 0.087 : 0.071, 0.016, 14)),
          seraphGoldMat,
        );
        cTrim.scale.set(0.98, 1, 1.1);
        cTrim.position.y = ty;
        sCuisseGroup.add(cTrim);
      }

      const sKneeGroup = asSeraph(new THREE.Group());
      leg.knee.add(sKneeGroup);

      const sPoleyn = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.076, 1)), seraphSilverMat);
      sPoleyn.scale.set(0.95, 1.18, 0.88);
      sPoleyn.position.set(0, 0, 0.026);
      sPoleyn.castShadow = true;
      sKneeGroup.add(sPoleyn);

      const sPoleynRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.056, 0.008, 6, 14)), seraphGoldMat);
      sPoleynRim.position.set(0, 0.004, 0.042);
      sKneeGroup.add(sPoleynRim);

      const sGreave = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.067, 0.046, 0.35, 14)),
        seraphSilverMat,
      );
      sGreave.scale.set(0.95, 1, 1.13);
      sGreave.position.y = -0.205;
      sGreave.castShadow = true;
      sKneeGroup.add(sGreave);

      const sShinWing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.14, 0.018)), seraphGoldMat);
      sShinWing.position.set(0, -0.14, 0.068);
      sKneeGroup.add(sShinWing);

      for (const sy of [-0.14, -0.29]) {
        const strap = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.063, 0.058, 0.018, 14)),
          seraphStrapMat,
        );
        strap.scale.set(0.96, 1, 1.14);
        strap.position.y = sy;
        sKneeGroup.add(strap);
      }

      const sAnkleGroup = asSeraph(new THREE.Group());
      leg.ankle.add(sAnkleGroup);

      const sBootBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.102, 0.06, 0.216)), seraphSilverMat);
      sBootBody.position.set(0, -0.044, 0.056);
      sBootBody.castShadow = true;
      const sBootToe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.051, 10, 8)), seraphSilverMat);
      sBootToe.scale.set(1.0, 0.58, 1.28);
      sBootToe.position.set(0, -0.05, 0.158);
      const sBootTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.106, 0.014, 0.11)), seraphGoldMat);
      sBootTrim.position.set(0, -0.018, 0.04);
      sAnkleGroup.add(sBootBody, sBootToe, sBootTrim);
    };
    attachSeraphLeg(leftLeg);
    attachSeraphLeg(rightLeg);

    // 8. Dual-Wielded Radiant Gold-Winged Greatswords + White & Blue Running Lightning Arcs!
    // Tag existing normal sword parts so swordGroup itself swaps body seamlessly
    for (const child of swordGroup.children) {
      this.baseSwordMeshes.push(child);
    }

    this.bladeAuraMat = createBladeAuraShaderMaterial();
    this.disposables.push(this.bladeAuraMat);

    const seraphSwordGripGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.019, 0.22, 10));
    const seraphSwordPomGeo = trackGeo(new THREE.OctahedronGeometry(0.03, 0));
    const seraphSwordPomGemGeo = trackGeo(new THREE.OctahedronGeometry(0.016, 0));
    const seraphSwordGuardCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.036, 0));
    const seraphSwordGuardGemGeo = trackGeo(new THREE.OctahedronGeometry(0.022, 0));
    const seraphSwordWingGeo = trackGeo(new THREE.BoxGeometry(0.026, 0.034, 0.145));
    const seraphSwordTipWingGeo = trackGeo(new THREE.ConeGeometry(0.02, 0.082, 6));
    const seraphSwordBladeGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.78, 0.068));
    const seraphSwordRuneGeo = trackGeo(new THREE.BoxGeometry(0.017, 0.62, 0.018));
    const seraphSwordPointGeo = trackGeo(new THREE.ConeGeometry(0.039, 0.19, 4));
    const seraphBladeAuraPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.16, 0.94, 1, 8));

    const buildSeraphLightningSword = (phaseShift: number): THREE.Group => {
      const grp = new THREE.Group();

      const ssGrip = new THREE.Mesh(seraphSwordGripGeo, seraphStrapMat);
      const ssPommel = new THREE.Mesh(seraphSwordPomGeo, seraphGoldMat);
      ssPommel.position.y = -0.125;
      const ssPomGem = new THREE.Mesh(seraphSwordPomGemGeo, seraphGemMat);
      ssPomGem.position.set(0, -0.125, 0.018);

      // Sweeping golden winged crossguard with glowing sapphire gems on both faces
      const ssGuardCore = new THREE.Mesh(seraphSwordGuardCoreGeo, seraphGoldMat);
      ssGuardCore.scale.set(0.95, 0.9, 1.35);
      ssGuardCore.position.y = 0.115;
      for (const gx of [-0.022, 0.022]) {
        const ssGuardGem = new THREE.Mesh(seraphSwordGuardGemGeo, seraphGemMat);
        ssGuardGem.position.set(gx, 0.115, 0);
        grp.add(ssGuardGem);
      }

      for (const qz of [-1, 1]) {
        const wingGuard = new THREE.Mesh(seraphSwordWingGeo, seraphGoldMat);
        wingGuard.position.set(0, 0.132, qz * 0.088);
        wingGuard.rotation.x = qz * -0.34;
        const wingTip = new THREE.Mesh(seraphSwordTipWingGeo, seraphGoldMat);
        wingTip.position.set(0, 0.165, qz * 0.162);
        wingTip.rotation.x = qz * 0.72;
        grp.add(wingGuard, wingTip);
      }

      const ssBlade = new THREE.Mesh(seraphSwordBladeGeo, seraphSilverMat);
      ssBlade.position.y = 0.515;
      ssBlade.castShadow = true;
      const ssGoldRune = new THREE.Mesh(seraphSwordRuneGeo, seraphGoldMat);
      ssGoldRune.position.y = 0.455;
      const ssTip = new THREE.Mesh(seraphSwordPointGeo, seraphSilverMat);
      ssTip.scale.set(0.32, 1, 1.0);
      ssTip.position.y = 0.99;
      ssTip.castShadow = true;
      grp.add(ssGrip, ssPommel, ssPomGem, ssGuardCore, ssBlade, ssGoldRune, ssTip);

      // Translucent Blade Electric Aura Sheath (smooth traveling plasma glow)
      const bladeAuraMesh = new THREE.Mesh(seraphBladeAuraPlaneGeo, this.bladeAuraMat);
      bladeAuraMesh.position.y = 0.58;
      bladeAuraMesh.rotation.y = Math.PI * 0.5;
      const bladeAuraMesh2 = new THREE.Mesh(seraphBladeAuraPlaneGeo, this.bladeAuraMat);
      bladeAuraMesh2.position.y = 0.58;
      grp.add(bladeAuraMesh, bladeAuraMesh2);

      // 3 Smooth Continuous White & Electric Blue Lightning Arcs Running Along the Blade!
      const ribbonConfigs: Array<{ color: number; width: number; phase: number; speed: number; radius: number; isWhite: boolean }> = [
        { color: 0xffffff, width: 0.014, phase: 0.0 + phaseShift, speed: 4.8, radius: 0.048, isWhite: true },
        { color: 0x38bdf8, width: 0.020, phase: 2.1 + phaseShift, speed: -5.4, radius: 0.062, isWhite: false },
        { color: 0x7dd3fc, width: 0.016, phase: 4.2 + phaseShift, speed: 6.2, radius: 0.056, isWhite: false },
      ];
      for (const cfg of ribbonConfigs) {
        const { slot, mat } = buildLightningRibbon(
          26,
          cfg.color,
          cfg.width,
          cfg.phase,
          cfg.speed,
          cfg.radius,
          cfg.isWhite,
        );
        this.disposables.push(slot.geo, mat);
        this.lightningRibbons.push(slot);
        grp.add(slot.mesh);
      }

      return grp;
    };

    const sSwordGroup = buildSeraphLightningSword(0);
    swordGroup.add(sSwordGroup);
    this.seraphicSwordMeshes.push(sSwordGroup);

    // Matching Left-Hand Seraphic Lightning Greatsword for Dual-Wield Transformation
    const leftSwordGroup = new THREE.Group();
    leftSwordGroup.position.set(0.006, -0.058, 0.012);
    leftSwordGroup.rotation.set(Math.PI * 0.46, 0, 0);
    leftArm.wrist.add(leftSwordGroup);
    const leftSeraphSword = buildSeraphLightningSword(1.75);
    leftSwordGroup.add(leftSeraphSword);

    // 8B. DIVINE GOD BOW (ธนูเทพเจ้า) + CIRCULAR WHITE & BLUE LIGHTNING GRIP AURA
    const seraphBowGroup = new THREE.Group();
    bowGroup.add(seraphBowGroup);
    this.seraphicBowMeshes.push(seraphBowGroup);

    // Grand S-curved celestial gold bow core aligned to string hooks (0, ±0.66, -0.25) with sweeping divine wing horns
    const divineBowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.86, -0.24),
      new THREE.Vector3(0, -0.78, -0.34),
      new THREE.Vector3(0, -0.66, -0.25),
      new THREE.Vector3(0, -0.45, -0.04),
      new THREE.Vector3(0, -0.22, 0.045),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.22, 0.045),
      new THREE.Vector3(0, 0.45, -0.04),
      new THREE.Vector3(0, 0.66, -0.25),
      new THREE.Vector3(0, 0.78, -0.34),
      new THREE.Vector3(0, 0.86, -0.24),
    ]);
    const divineStave = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(divineBowCurve, 48, 0.021, 12, false)),
      seraphGoldMat,
    );
    divineStave.castShadow = true;
    seraphBowGroup.add(divineStave);

    // Platinum-Gold Angelic Riser Grip + Front Shielded Wing-Crest Guard around the hand (0,0,0)
    const divineGrip = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.027, 0.027, 0.20, 14)),
      seraphSilverMat,
    );
    seraphBowGroup.add(divineGrip);

    for (const gy of [-0.095, 0.095]) {
      const gripCollar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 14)),
        seraphGoldMat,
      );
      gripCollar.position.y = gy;
      seraphBowGroup.add(gripCollar);
    }

    // Sweeping front crescent guard arch (+Z ahead of grip hand) + sapphire crest gem
    const bowGuardArch = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.145, 0.014, 10, 24, Math.PI * 1.08)),
      seraphGoldMat,
    );
    bowGuardArch.rotation.y = Math.PI * 0.5;
    bowGuardArch.rotation.x = Math.PI * 0.5 - Math.PI * 0.54;
    bowGuardArch.position.set(0, 0, 0.025);
    seraphBowGroup.add(bowGuardArch);

    const bowGuardPlate = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.128, 0.011, 8, 22, Math.PI * 0.96)),
      seraphSilverMat,
    );
    bowGuardPlate.rotation.y = Math.PI * 0.5;
    bowGuardPlate.rotation.x = Math.PI * 0.5 - Math.PI * 0.48;
    bowGuardPlate.position.set(0, 0, 0.02);
    seraphBowGroup.add(bowGuardPlate);

    const bowCenterGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.028, 0)), seraphGemMat);
    bowCenterGem.scale.set(0.75, 1.35, 0.85);
    bowCenterGem.position.set(0, 0, 0.168);
    seraphBowGroup.add(bowCenterGem);

    for (const sideX of [-0.03, 0.03]) {
      const sideGripGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.016, 0)), seraphGemMat);
      sideGripGem.scale.set(0.55, 1.15, 0.95);
      sideGripGem.position.set(sideX, 0, 0.02);
      seraphBowGroup.add(sideGripGem);
    }

    // Sculpted Winged Limb Blades + Layered Angelic Feather Vanes (Upper & Lower Limbs)
    const divineWingBladeShape = new THREE.Shape();
    divineWingBladeShape.moveTo(0, 0);
    divineWingBladeShape.quadraticCurveTo(0.065, 0.16, 0.048, 0.36);
    divineWingBladeShape.quadraticCurveTo(0.025, 0.54, -0.055, 0.68);
    divineWingBladeShape.lineTo(-0.022, 0.46);
    divineWingBladeShape.quadraticCurveTo(0.005, 0.24, -0.018, 0.04);
    divineWingBladeShape.closePath();

    const divineWingBladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(divineWingBladeShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
      }),
    );
    divineWingBladeGeo.rotateY(-Math.PI * 0.5);
    divineWingBladeGeo.translate(0.009, 0, 0);

    const dFeatherGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.22, 0.042));
    for (const dir of [-1, 1]) {
      // Sculpted silver wing-limb shroud
      const wingBlade = new THREE.Mesh(divineWingBladeGeo, seraphSilverMat);
      wingBlade.position.set(0, dir * 0.12, 0.032);
      wingBlade.scale.set(1, dir, 1);
      wingBlade.rotation.x = dir * 0.34;
      wingBlade.castShadow = true;
      seraphBowGroup.add(wingBlade);

      // Ornate golden wing-crown & sapphire jewel near mid-limb and nock horn
      const crownRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.036, 0.008, 8, 16)), seraphGoldMat);
      crownRing.rotation.y = Math.PI * 0.5;
      crownRing.position.set(0, dir * 0.26, 0.042);
      seraphBowGroup.add(crownRing);

      const midJewel = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.022, 0)), seraphGemMat);
      midJewel.scale.set(0.65, 1.25, 0.85);
      midJewel.position.set(0, dir * 0.26, 0.052);
      seraphBowGroup.add(midJewel);

      const tipHornGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.02, 0)), seraphGemMat);
      tipHornGem.position.set(0, dir * 0.72, -0.295);
      seraphBowGroup.add(tipHornGem);

      const nockRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.026, 0.006, 6, 14)), seraphGoldMat);
      nockRing.rotation.y = Math.PI * 0.5;
      nockRing.position.set(0, dir * 0.66, -0.25);
      seraphBowGroup.add(nockRing);

      // 4 layered golden & platinum wing feathers sweeping along each bow limb
      for (let f = 0; f < 4; f++) {
        const featherMesh = new THREE.Mesh(dFeatherGeo, f % 2 === 0 ? seraphGoldMat : seraphSilverMat);
        const fy = dir * (0.24 + f * 0.13);
        const fz = 0.015 - f * 0.068;
        featherMesh.position.set(0, fy, fz);
        featherMesh.rotation.x = dir * (0.62 + f * 0.14);
        featherMesh.scale.set(1, 0.82 + f * 0.14, 1);
        featherMesh.castShadow = true;
        seraphBowGroup.add(featherMesh);
      }
    }

    // Divine Light-Arrow inside nockedArrow (replaces wooden arrow when transformed!)
    const divineArrowGroup = new THREE.Group();
    nockedArrow.add(divineArrowGroup);
    this.seraphicBowMeshes.push(divineArrowGroup);

    const dArrowMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.45,
      metalness: 0.78,
      roughness: 0.16,
    });
    this.disposables.push(dArrowMat);

    const dShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.011, 0.82, 10)), dArrowMat);
    dShaft.rotation.x = Math.PI * 0.5;
    dShaft.position.z = 0.41;
    const dHead = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.036, 0.15, 4)), seraphGemMat);
    dHead.scale.set(1.18, 1, 0.42);
    dHead.rotation.x = Math.PI * 0.5;
    dHead.position.z = 0.84;
    const dHeadGuard = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.022, 0)), seraphGoldMat);
    dHeadGuard.scale.set(1.25, 0.65, 1.15);
    dHeadGuard.position.z = 0.75;
    divineArrowGroup.add(dShaft, dHead, dHeadGuard);

    for (let af = 0; af < 3; af++) {
      const ang = (af / 3) * Math.PI * 2;
      const dFletch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.004, 0.042, 0.14)), dArrowMat);
      dFletch.rotation.z = ang;
      dFletch.position.set(Math.sin(-ang) * 0.02, Math.cos(ang) * 0.02, 0.08);
      divineArrowGroup.add(dFletch);
    }

    // Seraphic Winged Platinum-Gold Quiver Overlay on Back
    const seraphQuiverGroup = new THREE.Group();
    quiverGroup.add(seraphQuiverGroup);
    this.seraphicBowMeshes.push(seraphQuiverGroup);

    const sQuiverBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.046, 0.45, 12)), seraphSilverMat);
    sQuiverBody.castShadow = true;
    const sQuiverRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.062, 0.052, 12)), seraphGoldMat);
    sQuiverRim.position.y = 0.20;
    const sQuiverGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.022, 0)), seraphGemMat);
    sQuiverGem.position.set(0, 0.06, -0.056);
    seraphQuiverGroup.add(sQuiverBody, sQuiverRim, sQuiverGem);

    // Circular White & Electric Blue Lightning Aura Centered Right on the Weapon Grip Hand!
    const bowGripAuraGroup = new THREE.Group();
    bowGripAuraGroup.position.set(0, 0, 0);
    bowGroup.add(bowGripAuraGroup);

    this.gripRingMat = createGripLightningRingMaterial();
    this.disposables.push(this.gripRingMat);
    const bowGripRingMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.68, 0.68)), this.gripRingMat);
    bowGripRingMesh.position.set(0, 0, 0.018);
    bowGripRingMesh.frustumCulled = false;
    bowGripAuraGroup.add(bowGripRingMesh);

    const gripCircleConfigs: Array<{
      color: number;
      width: number;
      phase: number;
      speed: number;
      radius: number;
      isWhite: boolean;
      rotX: number;
      rotY: number;
    }> = [
      { color: 0xffffff, width: 0.014, phase: 0.0, speed: 5.4, radius: 0.195, isWhite: true, rotX: 0.04, rotY: 0.0 },
      { color: 0x38bdf8, width: 0.022, phase: 1.9, speed: -4.8, radius: 0.215, isWhite: false, rotX: 0.28, rotY: 0.24 },
      { color: 0x7dd3fc, width: 0.017, phase: 3.8, speed: 6.2, radius: 0.205, isWhite: false, rotX: -0.24, rotY: -0.22 },
    ];
    for (const gcfg of gripCircleConfigs) {
      const { slot, mat } = buildCircleLightningRibbon(
        48,
        gcfg.color,
        gcfg.width,
        gcfg.phase,
        gcfg.speed,
        gcfg.radius,
        gcfg.isWhite,
      );
      slot.mesh.rotation.set(gcfg.rotX, gcfg.rotY, 0);
      this.disposables.push(slot.geo, mat);
      this.circleLightningRibbons.push(slot);
      bowGripAuraGroup.add(slot.mesh);
    }

    // 9. Fantasy Aura & Transformation Light Effects (Veil + Rune Circle + Pillar Beam + Motes + PointLight)
    const auraGroup = new THREE.Group();
    this.group.add(auraGroup);

    const auraVeilMat = createAuraVeilShaderMaterial();
    this.disposables.push(auraVeilMat);
    const auraVeilGeo = trackGeo(new THREE.CylinderGeometry(0.72, 0.94, 2.25, 28, 6, true));
    const auraVeilMesh = new THREE.Mesh(auraVeilGeo, auraVeilMat);
    auraVeilMesh.position.y = 1.25;
    auraVeilMesh.frustumCulled = false;
    auraGroup.add(auraVeilMesh);

    const auraRuneMat = new THREE.MeshBasicMaterial({
      map: textures.magicRuneRing,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(auraRuneMat);
    const auraRuneGeo = trackGeo(new THREE.PlaneGeometry(2.8, 2.8));
    auraRuneGeo.rotateX(-Math.PI / 2);
    const auraRuneMesh = new THREE.Mesh(auraRuneGeo, auraRuneMat);
    auraRuneMesh.position.y = 0.08;
    auraRuneMesh.frustumCulled = false;
    auraGroup.add(auraRuneMesh);

    const beamMat = createTransformBeamShaderMaterial();
    this.disposables.push(beamMat);
    const transformBeamMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.95, 1.35, 9.5, 24, 1, true)),
      beamMat,
    );
    transformBeamMesh.position.y = 4.5;
    transformBeamMesh.visible = false;
    transformBeamMesh.frustumCulled = false;
    auraGroup.add(transformBeamMesh);

    const moteCount = 44;
    this.auraParticlePositions = new Float32Array(moteCount * 3);
    this.auraParticlePhases = new Float32Array(moteCount);
    this.auraParticleRadii = new Float32Array(moteCount);
    this.auraParticleSpeeds = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      this.auraParticlePhases[i] = (i / moteCount) * Math.PI * 2 + Math.random() * 0.5;
      this.auraParticleRadii[i] = 0.55 + (i % 5) * 0.16;
      this.auraParticleSpeeds[i] = 0.55 + (i % 4) * 0.22;
    }
    const moteGeo = trackGeo(new THREE.BufferGeometry());
    moteGeo.setAttribute('position', new THREE.BufferAttribute(this.auraParticlePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      map: textures.sparkSprite,
      color: 0xbae6fd,
      size: 0.24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.disposables.push(moteMat);
    const auraParticles = new THREE.Points(moteGeo, moteMat);
    auraParticles.frustumCulled = false;
    auraGroup.add(auraParticles);

    const auraLight = new THREE.PointLight(0x7dd3fc, 0, 7.5, 2);
    auraLight.castShadow = false;
    auraLight.position.set(0, 1.45, 0.25);
    auraGroup.add(auraLight);

    this.rig = {
      root: this.group,
      pelvis,
      waist,
      chest,
      neck,
      head,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      leftWrist: leftArm.wrist,
      leftFingers: leftArm.fingers,
      leftThumb: leftArm.thumb,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      rightWrist: rightArm.wrist,
      rightFingers: rightArm.fingers,
      rightThumb: rightArm.thumb,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      leftAnkle: leftLeg.ankle,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee,
      rightAnkle: rightLeg.ankle,
      leftTasset,
      rightTasset,
      capeUpper,
      capeMid,
      capeLower,
      swordGroup,
      leftSwordGroup,
      shieldGroup,
      bowGroup,
      bowGripAuraGroup,
      bowGripRingMesh,
      quiverGroup,
      nockedArrow,
      bowStringTop,
      bowStringBottom,
      slashTrailMesh,
      leftSlashTrailMesh,
      bashTrailMesh,
      slashLight,
      leftWingRoot: leftWing.wingRoot,
      leftWingMid: leftWing.wingMid,
      leftWingTip: leftWing.wingTip,
      rightWingRoot: rightWing.wingRoot,
      rightWingMid: rightWing.wingMid,
      rightWingTip: rightWing.wingTip,
      auraGroup,
      auraVeilMesh,
      auraRuneMesh,
      transformBeamMesh,
      auraParticles,
      auraLight,
    };

    this.setArmorEquipped(true);
    this.setWeaponMode('sword');
  }

  public setArmorEquipped(equipped: boolean): void {
    this.armorEquipped = equipped;
    this.refreshAppearanceVisibility();
  }

  public setWeaponMode(mode: WeaponMode): void {
    this.weaponMode = mode;
    this.attackActive = false;
    this.queuedAttack = false;
    this.airVolleyActive = false;
    this.skillActive = false;
    this.skillSlamHoldTimer = 0;
    this.shieldHiddenForThrow = false;
    this.bowDrawAmount = 0;
    this.bowAimPitch = 0;
    this.bowIkWeight = 0;
    this.refreshAppearanceVisibility();
  }

  public triggerTransform(): { started: boolean; toSeraphic: boolean } {
    if (this.dead || this.transformAnimActive || this.plungeActive || this.airVolleyActive || this.skillActive) {
      return { started: false, toSeraphic: this.transformed };
    }
    this.jumpCrouchActive = false;
    this.attackActive = false;
    this.queuedAttack = false;
    this.slideActive = false;
    this.plungeSlamTimer = 0;
    this.shieldHiddenForThrow = false;

    const toSeraphic = !this.transformed;
    this.transformToSeraphic = toSeraphic;
    this.transformAnimActive = true;
    this.transformAnimElapsed = 0;
    this.transformAnimDuration = toSeraphic ? 1.32 : 0.44;
    this.transformBurstFired = false;
    this.pendingTransformBurst = false;
    return { started: true, toSeraphic };
  }

  public isTransforming(): boolean {
    return this.transformAnimActive;
  }

  public getSkillKitId(): SkillKitId {
    const prefix = this.transformed ? 'seraph_' : 'normal_';
    return `${prefix}${this.weaponMode}` as SkillKitId;
  }

  public getSkillCooldowns(): [number, number, number, number] {
    return [
      Number(this.skillCooldowns[0].toFixed(2)),
      Number(this.skillCooldowns[1].toFixed(2)),
      Number(this.skillCooldowns[2].toFixed(2)),
      Number(this.skillCooldowns[3].toFixed(2)),
    ];
  }

  public getSkillMaxCooldowns(): [number, number, number, number] {
    return [...this.skillMaxCooldowns];
  }

  public isSkillActive(): boolean {
    return this.skillActive || this.skillSlamHoldTimer > 0.05;
  }

  public consumeSkillJumpVel(): number | null {
    const v = this.pendingSkillJumpVel;
    this.pendingSkillJumpVel = null;
    return v;
  }

  public restoreShieldVisibility(): void {
    if (this.shieldHiddenForThrow) {
      this.shieldHiddenForThrow = false;
      this.refreshAppearanceVisibility();
    }
  }

  public getLeftHandWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    out.set(0, -0.05, 0.01).applyMatrix4(this.rig.leftWrist.matrixWorld);
    return out;
  }

  public getRightHandWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    out.set(0, -0.05, 0.01).applyMatrix4(this.rig.rightWrist.matrixWorld);
    return out;
  }

  public triggerSkill(slot: SkillSlot): { started: boolean; kit: SkillKitId; slot: SkillSlot } {
    const kit = this.getSkillKitId();
    if (
      this.dead ||
      this.transformAnimActive ||
      this.plungeActive ||
      this.airVolleyActive ||
      this.skillActive ||
      this.skillCooldowns[slot - 1] > 0.01
    ) {
      return { started: false, kit, slot };
    }

    this.jumpCrouchActive = false;
    this.attackActive = false;
    this.queuedAttack = false;
    this.slideActive = false;
    this.plungeSlamTimer = 0;
    this.skillSlamHoldTimer = 0;

    this.skillActive = true;
    this.skillKit = kit;
    this.skillSlot = slot;
    this.skillElapsed = 0;
    this.skillBeatsFired = 0;
    this.skillCooldowns[slot - 1] = this.skillMaxCooldowns[slot - 1];

    if (kit === 'normal_sword') {
      this.skillDuration = slot === 1 ? 0.80 : slot === 2 ? 0.94 : slot === 3 ? 1.04 : 1.12;
      // Ensure sword/shield are visible if user casts skill while unarmored
      if (!this.armorEquipped) {
        this.setArmorEquipped(true);
      }
    } else if (kit === 'normal_bow') {
      this.skillDuration = slot === 1 ? 0.78 : slot === 2 ? 1.14 : slot === 3 ? 1.02 : 1.04;
      if (slot === 3) {
        this.pendingSkillJumpVel = 9.6;
      }
    } else if (kit === 'seraph_sword') {
      this.skillDuration = slot === 1 ? 1.08 : slot === 2 ? 0.90 : slot === 3 ? 1.24 : 1.52;
      if (slot === 3) {
        // Initial left cleave happens first, jump triggers at 0.28s inside update
      }
    } else {
      // seraph_bow
      this.skillDuration = slot === 1 ? 0.92 : slot === 2 ? 1.14 : slot === 3 ? 1.38 : 2.12;
    }

    return { started: true, kit, slot };
  }

  public notifySkillPlungeLanded(): void {
    if (this.skillActive && this.skillKit === 'seraph_sword' && this.skillSlot === 3) {
      this.skillSlamHoldTimer = 0.36;
      this.landingImpact = 1.0;
    }
  }

  public consumeTransformBurstEvent(): boolean {
    if (this.pendingTransformBurst) {
      this.pendingTransformBurst = false;
      return true;
    }
    return false;
  }

  public isBowDrawing(): boolean {
    return (
      this.weaponMode === 'bow' &&
      ((this.attackActive && !this.attackImpactFired) || this.airVolleyActive)
    );
  }

  public isInBowAction(): boolean {
    if (this.skillActive && (this.skillKit === 'normal_bow' || this.skillKit === 'seraph_bow')) {
      return !(this.skillKit === 'normal_bow' && this.skillSlot === 4) && !(this.skillKit === 'seraph_bow' && this.skillSlot === 4);
    }
    return (
      this.weaponMode === 'bow' &&
      ((this.attackActive && this.attackProgress < 0.82) || this.airVolleyActive)
    );
  }

  public setBowAimPitch(pitch: number): void {
    this.bowAimPitch = THREE.MathUtils.clamp(pitch, -0.78, 0.55);
  }

  private refreshAppearanceVisibility(): void {
    const showSeraph = this.transformed;
    const showNormalArmor = !showSeraph && this.armorEquipped;
    const showBare = !showSeraph && !this.armorEquipped;
    const useBow = this.weaponMode === 'bow';

    for (const m of this.armorMeshes) {
      m.visible = showNormalArmor;
    }
    for (const m of this.bareMeshes) {
      m.visible = showBare;
    }
    for (const m of this.seraphicMeshes) {
      m.visible = showSeraph;
    }
    for (const m of this.baseSwordMeshes) {
      m.visible = !showSeraph;
    }
    for (const m of this.seraphicSwordMeshes) {
      m.visible = showSeraph;
    }
    for (const m of this.baseBowMeshes) {
      m.visible = !showSeraph;
    }
    for (const m of this.seraphicBowMeshes) {
      m.visible = showSeraph;
    }

    if (this.bowStringMat) {
      this.bowStringMat.emissive.setHex(showSeraph ? 0xbae6fd : 0x38bdf8);
      this.bowStringMat.emissiveIntensity = showSeraph ? 1.55 : 0.75;
    }

    if (this.rig) {
      this.rig.swordGroup.visible = (showSeraph || showNormalArmor) && !useBow;
      this.rig.leftSwordGroup.visible = showSeraph && !useBow;
      this.rig.shieldGroup.visible = showNormalArmor && !useBow && !this.shieldHiddenForThrow;
      this.rig.bowGroup.visible = useBow;
      this.rig.bowGripAuraGroup.visible = showSeraph && useBow;
      this.rig.quiverGroup.visible = useBow;
    }
  }

  public triggerAttack(): boolean {
    if (
      this.dead ||
      this.transformAnimActive ||
      this.plungeActive ||
      this.airVolleyActive ||
      this.plungeSlamTimer > 0.12 ||
      (!this.isGrounded && this.weaponMode === 'bow')
    ) {
      return false;
    }
    if (this.slideActive) {
      this.slideActive = false;
    }
    if (this.attackActive) {
      if (this.weaponMode !== 'bow' && this.attackProgress > 0.44) {
        this.queuedAttack = true;
      }
      return false;
    }
    if (this.attackCooldown > 0) return false;

    this.startAttack();
    return true;
  }

  public startJumpCrouch(): void {
    if (this.dead) return;
    this.jumpCrouchActive = true;
    this.jumpCrouchProgress = 0;
    this.slideActive = false;
  }

  public clearJumpCrouch(): void {
    this.jumpCrouchActive = false;
    this.jumpCrouchProgress = 0;
  }

  public triggerSlide(): boolean {
    if (
      this.dead ||
      !this.isGrounded ||
      this.slideActive ||
      this.slideCooldown > 0 ||
      this.plungeActive ||
      this.airVolleyActive
    ) {
      return false;
    }
    this.jumpCrouchActive = false;
    this.attackActive = false;
    this.queuedAttack = false;
    this.plungeSlamTimer = 0;
    this.slideActive = true;
    this.slideProgress = 0;
    this.slideCooldown = 0.68;
    return true;
  }

  public isSliding(): boolean {
    return this.slideActive;
  }

  public triggerPlungeSlash(): boolean {
    if (this.dead || this.plungeActive || this.airVolleyActive) return false;
    this.jumpCrouchActive = false;
    this.attackActive = false;
    this.queuedAttack = false;
    this.slideActive = false;
    this.plungeActive = true;
    this.plungeElapsed = 0;
    this.plungeSlamTimer = 0;
    this.comboStep = 3;
    this.currentCombo = 3;
    return true;
  }

  public canTriggerBowAirVolley(): boolean {
    return (
      !this.dead &&
      this.weaponMode === 'bow' &&
      !this.airVolleyActive &&
      !this.bowAirVolleyUsedInAir &&
      !this.plungeActive &&
      !this.transformAnimActive
    );
  }

  public triggerBowAirVolley(): boolean {
    if (!this.canTriggerBowAirVolley()) return false;
    this.bowAirVolleyUsedInAir = true;
    this.jumpCrouchActive = false;
    this.attackActive = false;
    this.queuedAttack = false;
    this.slideActive = false;
    this.plungeSlamTimer = 0;
    this.airVolleyActive = true;
    this.airVolleyElapsed = 0;
    this.airVolleyShotsFired = 0;
    this.volleyHideArrowTimer = 0;
    this.comboStep = 3;
    this.currentCombo = 3;
    return true;
  }

  public isInBowAirVolley(): boolean {
    return this.airVolleyActive;
  }

  public isPlunging(): boolean {
    return this.plungeActive || this.plungeSlamTimer > 0.04;
  }

  public notifyPlungeLanded(): void {
    this.plungeActive = false;
    this.plungeSlamTimer = 0.44;
    this.landingImpact = 1.0;
    this.attackCooldown = 0.14;
  }

  public triggerDeath(): void {
    if (this.dead) return;
    this.dead = true;
    this.deathElapsed = 0;
    this.attackActive = false;
    this.queuedAttack = false;
    this.jumpCrouchActive = false;
    this.slideActive = false;
    this.plungeActive = false;
    this.plungeSlamTimer = 0;
    this.airVolleyActive = false;
    this.transformAnimActive = false;
    this.skillActive = false;
    this.skillSlamHoldTimer = 0;
    this.shieldHiddenForThrow = false;
    this.bowDrawAmount = 0;
    this.bowIkWeight = 0;
    this.combatForwardSpeed = 0;
    this.slideForwardSpeed = 0;
    this.refreshAppearanceVisibility();
  }

  public revive(): void {
    this.dead = false;
    this.deathElapsed = 0;
    this.attackActive = false;
    this.queuedAttack = false;
    this.jumpCrouchActive = false;
    this.slideActive = false;
    this.plungeActive = false;
    this.plungeSlamTimer = 0;
    this.airVolleyActive = false;
    this.bowAirVolleyUsedInAir = false;
    this.transformAnimActive = false;
    this.skillActive = false;
    this.skillSlamHoldTimer = 0;
    this.shieldHiddenForThrow = false;
    this.skillCooldowns = [0, 0, 0, 0];
    this.bowDrawAmount = 0;
    this.bowIkWeight = 0;
    this.combatForwardSpeed = 0;
    this.slideForwardSpeed = 0;
    this.landingImpact = 0;
    this.isGrounded = true;
    this.airWeight = 0;
    this.refreshAppearanceVisibility();
  }

  public setAirborneState(grounded: boolean, verticalVel: number, landedJustNow: boolean): void {
    this.isGrounded = grounded;
    this.verticalVel = verticalVel;
    if (grounded) {
      this.bowAirVolleyUsedInAir = false;
    } else {
      this.jumpCrouchActive = false;
    }
    if (landedJustNow && !this.plungeActive) {
      const impact = THREE.MathUtils.clamp(-verticalVel / 13.5, 0.35, 1.0);
      this.landingImpact = Math.max(this.landingImpact, impact);
    }
  }

  private startAttack(): void {
    this.attackActive = true;
    this.attackProgress = 0;
    this.attackImpactFired = false;
    this.queuedAttack = false;
    if (this.weaponMode === 'bow') {
      this.comboStep = 1;
      this.currentCombo = 1;
      this.attackDuration = 0.72;
    } else {
      this.comboStep = (this.comboStep % 3) + 1;
      this.currentCombo = this.comboStep;
      this.attackDuration = this.comboStep === 1 ? 0.50 : this.comboStep === 2 ? 0.62 : 0.66;
    }
  }

  public update(
    dt: number,
    moveIntensity: number,
    isRunning: boolean,
    onAttackImpact?: (ev: AttackImpactEvent) => void,
    onSkillEvent?: (ev: SkillEvent) => void,
  ): void {
    this.idleTime += dt;
    for (let i = 0; i < 4; i++) {
      if (this.skillCooldowns[i] > 0) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
      }
    }
    if (this.skillSlamHoldTimer > 0) {
      this.skillSlamHoldTimer = Math.max(0, this.skillSlamHoldTimer - dt);
    }
    if (this.attackCooldown > 0) {
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    }
    if (this.slideCooldown > 0) {
      this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    }
    if (this.landingImpact > 0) {
      this.landingImpact = Math.max(0, this.landingImpact - dt * 3.4);
    }
    if (this.plungeSlamTimer > 0) {
      this.plungeSlamTimer = Math.max(0, this.plungeSlamTimer - dt);
    }
    if (this.volleyHideArrowTimer > 0) {
      this.volleyHideArrowTimer = Math.max(0, this.volleyHideArrowTimer - dt);
    }
    this.airWeight = THREE.MathUtils.damp(this.airWeight, this.isGrounded ? 0 : 1, this.isGrounded ? 18 : 16, dt);
    this.transformBlend = THREE.MathUtils.damp(this.transformBlend, this.transformed ? 1 : 0, 8.5, dt);
    this.hoverBlend = THREE.MathUtils.damp(
      this.hoverBlend,
      this.transformed && !this.dead && !this.slideActive && !this.plungeActive && !this.skillActive ? 1 : 0,
      6.5,
      dt,
    );

    // Track angular turn velocity for natural lean & cape sway
    let yawDiff = this.group.rotation.y - this.prevCharYaw;
    if (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.prevCharYaw = this.group.rotation.y;
    const rawYawRate = dt > 0.001 ? yawDiff / dt : 0;
    this.smoothedYawRate = THREE.MathUtils.damp(this.smoothedYawRate, THREE.MathUtils.clamp(rawYawRate, -6, 6), 8, dt);

    // Smooth locomotion state blend: 0 = idle, 1 = walk, 2 = run
    let targetBlend = 0;
    if (moveIntensity > 0.04) {
      targetBlend = isRunning
        ? 1 + THREE.MathUtils.clamp((moveIntensity - 0.52) / 0.48, 0, 1)
        : THREE.MathUtils.clamp(moveIntensity / 0.55, 0.3, 1);
      this.locomotionState = isRunning ? 'run' : 'walk';
    } else {
      this.locomotionState = 'idle';
    }

    // Smoother easing on blend transition
    this.moveBlend = THREE.MathUtils.damp(this.moveBlend, targetBlend, 8.5, dt);

    if (this.moveBlend > 0.02) {
      const walkFreq = 5.8;
      const runFreq = 10.2;
      const freq =
        this.moveBlend <= 1
          ? THREE.MathUtils.lerp(3.8, walkFreq, this.moveBlend)
          : THREE.MathUtils.lerp(walkFreq, runFreq, this.moveBlend - 1);
      this.gaitPhase += dt * freq;
    }

    const walkW = THREE.MathUtils.clamp(this.moveBlend, 0, 1) * (1 - THREE.MathUtils.clamp(this.moveBlend - 1, 0, 1));
    const runW = THREE.MathUtils.clamp(this.moveBlend - 1, 0, 1);
    const idleW = 1 - THREE.MathUtils.clamp(this.moveBlend, 0, 1);

    const isBow = this.weaponMode === 'bow';
    const hasWeaponGear = this.armorEquipped || this.transformed || isBow;

    // =========================================================================
    // 1. NATURAL WIDE-STANCE CROUCH & BIOMECHANICAL LOWER-BODY GAIT
    // =========================================================================
    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const activeGait = walkW + runW;

    const hipAmp = walkW * 0.44 + runW * 0.84;
    const kneeMax = walkW * 0.82 + runW * 1.42;

    // Athletic warrior/archer crouch in idle (knees bent, thighs angled forward slightly, wide stance!)
    const idleHipLeftX = hasWeaponGear ? -0.22 : -0.09;
    const idleHipRightX = hasWeaponGear ? -0.18 : -0.07;
    const idleKneeLeft = hasWeaponGear ? 0.42 : 0.18;
    const idleKneeRight = hasWeaponGear ? 0.38 : 0.16;
    const idleSpread = hasWeaponGear ? 0.155 : 0.095;

    // Asymmetric natural stride + wide outward hip abduction (leftHipZ < 0, rightHipZ > 0!)
    let leftHipX = (-s * hipAmp - Math.max(0, -s) * 0.08 * activeGait) + idleW * idleHipLeftX;
    let rightHipX = (s * hipAmp - Math.max(0, s) * 0.08 * activeGait) + idleW * idleHipRightX;
    let leftHipZ = -(idleSpread * idleW + 0.06 * activeGait);
    let rightHipZ = idleSpread * idleW + 0.06 * activeGait;
    let leftHipY = -(0.12 * idleW + 0.05 * activeGait);
    let rightHipY = 0.15 * idleW + 0.05 * activeGait;

    // Knee bends on swing recovery (+c), absorbs heel-strike (-s), and holds athletic bend in idle
    let leftKneeSwing =
      Math.max(0, c) * kneeMax +
      Math.max(0, -s) * 0.22 * activeGait +
      idleW * idleKneeLeft;
    let rightKneeSwing =
      Math.max(0, -c) * kneeMax +
      Math.max(0, s) * 0.22 * activeGait +
      idleW * idleKneeRight;

    // Natural ankle roll: flat grounded crouch in idle, smooth dorsiflex/toe-off during walk/run
    const leftPushOff = Math.max(0, s) * (walkW * 0.34 + runW * 0.58);
    const rightPushOff = Math.max(0, -s) * (walkW * 0.34 + runW * 0.58);
    const gaitAnkleLeft = leftPushOff - Math.max(0, -s) * 0.15 * activeGait - leftKneeSwing * 0.18;
    const gaitAnkleRight = rightPushOff - Math.max(0, s) * 0.15 * activeGait - rightKneeSwing * 0.18;
    let leftAnkleX = idleW * -(idleHipLeftX + idleKneeLeft) + activeGait * gaitAnkleLeft;
    let rightAnkleX = idleW * -(idleHipRightX + idleKneeRight) + activeGait * gaitAnkleRight;

    const bounce = Math.abs(Math.sin(this.gaitPhase)) * (walkW * 0.032 + runW * 0.078);
    const breathBob = Math.sin(this.idleTime * 2.0) * 0.006 * idleW;
    let targetPelvisX = c * 0.020 * walkW + c * 0.012 * runW;

    let pelvisYaw = s * (walkW * 0.08 + runW * 0.13) + idleW * (this.armorEquipped ? -0.10 : 0);
    let pelvisRoll = c * (walkW * 0.032 + runW * 0.044) - this.smoothedYawRate * 0.026 * activeGait;

    // =========================================================================
    // 2. UPPER BODY & NATURAL SWORD-AND-SHIELD / ARCHER READY POSTURE
    // =========================================================================
    let spineLeanX = walkW * 0.06 + runW * 0.22 + idleW * (hasWeaponGear ? 0.08 : 0.03);
    let spineTwistY = -s * (walkW * 0.095 + runW * 0.19) + idleW * (hasWeaponGear ? 0.12 : 0);
    let spineSideZ = 0;

    const armAmp = walkW * 0.36 + runW * 0.78;
    let leftShoulderX = isBow
      ? -0.45 * idleW + (s * armAmp * 0.4 - 0.38 * activeGait)
      : this.armorEquipped
        ? -0.34 * idleW + (s * armAmp * 0.45 - 0.25 * activeGait)
        : s * armAmp + idleW * (Math.sin(this.idleTime * 1.7) * 0.02);
    let leftShoulderZ = isBow ? -0.18 : this.armorEquipped ? -0.16 : -(0.12 * idleW + 0.14 * walkW + 0.18 * runW);
    let leftShoulderY = isBow ? 0.12 : this.armorEquipped ? 0.28 : 0;
    let leftElbowX = isBow
      ? -(0.45 * idleW + 0.58 * walkW + 0.78 * runW)
      : this.armorEquipped
        ? -(0.62 * idleW + 0.74 * walkW + 1.05 * runW)
        : -(idleW * 0.14 + walkW * 0.36 + runW * 1.38);

    let rightShoulderX = isBow
      ? -0.18 * idleW + (-s * armAmp * 0.55 - 0.16 * activeGait)
      : this.armorEquipped
        ? -0.12 * idleW + (-s * armAmp * 0.75 - 0.12 * activeGait)
        : -s * armAmp + idleW * (-Math.sin(this.idleTime * 1.7) * 0.02);
    let rightShoulderZ = hasWeaponGear ? 0.18 : 0.12 * idleW + 0.14 * walkW + 0.18 * runW;
    let rightShoulderY = isBow ? 0.08 : this.armorEquipped ? -0.1 : 0;
    let rightElbowX = isBow
      ? -(0.52 * idleW + 0.65 * walkW + 0.92 * runW)
      : this.armorEquipped
        ? -(0.48 * idleW + 0.56 * walkW + 1.02 * runW)
        : -(idleW * 0.14 + walkW * 0.36 + runW * 1.38);

    let rightWristX = this.armorEquipped && !isBow ? -0.22 : 0;
    let rightWristY = 0;
    let rightWristZ = 0;
    let leftWristX = 0;
    let leftWristY = 0;
    let leftWristZ = 0;

    let targetLeftFist = hasWeaponGear ? 0.94 : runW * 0.85 + walkW * 0.25;
    let targetRightFist = hasWeaponGear ? 0.96 : runW * 0.85 + walkW * 0.25;

    // =========================================================================
    // 3. FLUID ARCHERY DRAW & STYLIZED 3-HIT COMBO
    // =========================================================================
    let slashOpacity = 0;
    let slashScale = 1;
    let slashProgress = 0;
    let leftSlashOpacity = 0;
    let leftSlashScale = 1;
    let leftSlashProgress = 0;
    let bashOpacity = 0;
    let bashScale = 1;
    let bashProgress = 0;
    let targetSlashLight = 0;
    let targetSlashPulse = 0;
    let targetCombatForwardSpeed = 0;
    let targetSlideForwardSpeed = 0;
    let spinYawAdditive = 0;
    let pelvisPitchFlip = 0;
    let customPelvisYOverride: number | null = null;

    // -------------------------------------------------------------------------
    // 2A. SERAPHIC FLOATING HOVER POSTURE (One Knee Bent Forward + Airy Glide)
    // -------------------------------------------------------------------------
    const hoverLift =
      this.hoverBlend *
      (1 - this.airWeight) *
      (0.34 + Math.sin(this.idleTime * 2.15) * 0.055);
    if (this.hoverBlend > 0.01 && !this.attackActive && !this.slideActive && !this.plungeActive && !this.airVolleyActive && !this.transformAnimActive) {
      const hw = this.hoverBlend * (1 - this.airWeight);
      const floatBob = Math.sin(this.idleTime * 2.15) * 0.04;

      // Floating pose: Left leg bent gracefully forward (ย่อเข่าไปข้างหน้าข้างนึง), right leg poised softly back
      const hoverLeftHipX = THREE.MathUtils.lerp(-0.62 + floatBob, -0.34 + s * 0.12, activeGait);
      const hoverRightHipX = THREE.MathUtils.lerp(0.18 - floatBob * 0.5, 0.30 - s * 0.12, activeGait);
      const hoverLeftKnee = THREE.MathUtils.lerp(1.20, 0.86, activeGait);
      const hoverRightKnee = THREE.MathUtils.lerp(0.32, 0.42, activeGait);

      leftHipX = THREE.MathUtils.lerp(leftHipX, hoverLeftHipX, hw);
      rightHipX = THREE.MathUtils.lerp(rightHipX, hoverRightHipX, hw);
      leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.15, hw);
      rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.14, hw);
      leftHipY = THREE.MathUtils.lerp(leftHipY, -0.10, hw);
      rightHipY = THREE.MathUtils.lerp(rightHipY, 0.12, hw);
      leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, hoverLeftKnee, hw);
      rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, hoverRightKnee, hw);
      leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, 0.42, hw);
      rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, 0.46, hw);

      pelvisYaw = THREE.MathUtils.lerp(pelvisYaw, -0.14 * idleW, hw);
      pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, -this.smoothedYawRate * 0.045 * activeGait, hw);
      spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.06 * idleW + 0.24 * walkW + 0.38 * runW, hw);
      spineTwistY = THREE.MathUtils.lerp(spineTwistY, 0.14 * idleW, hw);

      leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, -0.20 + 0.18 * activeGait + floatBob, hw);
      leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, this.transformed && !isBow ? -0.44 : -0.34, hw);
      leftShoulderY = THREE.MathUtils.lerp(leftShoulderY, this.transformed && !isBow ? 0.20 : 0.12, hw);
      leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.44, hw);
      if (this.transformed && !isBow) {
        leftWristX = THREE.MathUtils.lerp(leftWristX, -0.24, hw);
        leftWristZ = THREE.MathUtils.lerp(leftWristZ, -0.16, hw);
      }

      rightShoulderX = THREE.MathUtils.lerp(rightShoulderX, -0.18 + 0.22 * activeGait - floatBob, hw);
      rightShoulderZ = THREE.MathUtils.lerp(rightShoulderZ, this.transformed && !isBow ? 0.44 : 0.34, hw);
      rightShoulderY = THREE.MathUtils.lerp(rightShoulderY, this.transformed && !isBow ? -0.20 : -0.14, hw);
      rightElbowX = THREE.MathUtils.lerp(rightElbowX, -0.42, hw);
      if (this.transformed && !isBow) {
        rightWristX = THREE.MathUtils.lerp(rightWristX, -0.24, hw);
        rightWristZ = THREE.MathUtils.lerp(rightWristZ, 0.16, hw);
      }
    }

    // -------------------------------------------------------------------------
    // 2B. PRE-JUMP CROUCH COIL, NATURAL AIRBORNE LEAP & LANDING ABSORPTION
    // -------------------------------------------------------------------------
    if (this.jumpCrouchActive && this.isGrounded) {
      this.jumpCrouchProgress = Math.min(1, this.jumpCrouchProgress + dt / this.jumpCrouchDuration);
      const cw = smoothEnvelope(this.jumpCrouchProgress);
      leftHipX = THREE.MathUtils.lerp(leftHipX, -0.78, cw);
      rightHipX = THREE.MathUtils.lerp(rightHipX, -0.72, cw);
      leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.22, cw);
      rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.22, cw);
      leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, 1.46, cw);
      rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, 1.38, cw);
      leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, -0.68, cw);
      rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, -0.66, cw);

      spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.42, cw);
      leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, 0.44, cw);
      rightShoulderX = THREE.MathUtils.lerp(rightShoulderX, 0.48, cw);
      leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.58, cw);
      rightElbowX = THREE.MathUtils.lerp(rightElbowX, -0.52, cw);
      customPelvisYOverride = THREE.MathUtils.lerp(0.90, 0.56, cw);
    }

    if (this.airWeight > 0.01 && !this.plungeActive && !this.airVolleyActive && !this.transformAnimActive && !this.skillActive) {
      const aw = this.airWeight;
      const launchStretch = THREE.MathUtils.clamp((this.verticalVel - 5.2) / 5.8, 0, 1);
      const apexTuck = THREE.MathUtils.clamp(1 - Math.abs(this.verticalVel) / 7.5, 0, 1);

      const airLeftHip = THREE.MathUtils.lerp(-0.34, -0.66, apexTuck) + launchStretch * 0.26;
      const airRightHip = THREE.MathUtils.lerp(0.14, -0.24, apexTuck) + launchStretch * 0.34;
      const airLeftKnee = THREE.MathUtils.lerp(0.58, 1.18, apexTuck) * (1 - launchStretch * 0.48);
      const airRightKnee = THREE.MathUtils.lerp(0.46, 0.72, apexTuck) * (1 - launchStretch * 0.42);
      const airLeftAnkle = 0.28 + launchStretch * 0.16;
      const airRightAnkle = 0.34 + launchStretch * 0.18;

      leftHipX = THREE.MathUtils.lerp(leftHipX, airLeftHip, aw);
      rightHipX = THREE.MathUtils.lerp(rightHipX, airRightHip, aw);
      leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.18, aw);
      rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.18, aw);
      leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, airLeftKnee, aw);
      rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, airRightKnee, aw);
      leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, airLeftAnkle, aw);
      rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, airRightAnkle, aw);

      spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.14 - launchStretch * 0.12, aw);
      if (!this.attackActive) {
        leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, -0.68 - launchStretch * 0.56, aw);
        leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, -0.34, aw);
        leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.82 + launchStretch * 0.34, aw);
        rightShoulderX = THREE.MathUtils.lerp(rightShoulderX, -0.58 - launchStretch * 0.48, aw);
        rightShoulderZ = THREE.MathUtils.lerp(rightShoulderZ, 0.36, aw);
        rightElbowX = THREE.MathUtils.lerp(rightElbowX, -0.74 + launchStretch * 0.30, aw);
      }
    }

    if (
      this.landingImpact > 0.01 &&
      this.isGrounded &&
      !this.slideActive &&
      !this.jumpCrouchActive &&
      !this.transformed &&
      !this.transformAnimActive &&
      this.plungeSlamTimer <= 0
    ) {
      const lw = Math.sin(this.landingImpact * Math.PI * 0.5);
      leftHipX -= 0.46 * lw;
      rightHipX -= 0.42 * lw;
      leftKneeSwing += 0.74 * lw;
      rightKneeSwing += 0.68 * lw;
      leftAnkleX -= 0.28 * lw;
      rightAnkleX -= 0.25 * lw;
      spineLeanX += 0.26 * lw;
      leftShoulderX -= 0.18 * lw;
      rightShoulderX -= 0.16 * lw;
      targetSlashPulse = Math.max(targetSlashPulse, lw * 0.52);
    }

    this.combatStanceWeight = THREE.MathUtils.damp(
      this.combatStanceWeight,
      this.attackActive || this.plungeActive || this.airVolleyActive || this.plungeSlamTimer > 0 || this.skillActive ? 1 : 0,
      this.attackActive || this.plungeActive || this.airVolleyActive || this.skillActive ? 14 : 8,
      dt,
    );

    let bowIkTarget = 0;
    let bowRecoilFollow = 0;
    let bowHeadYawOverride: number | null = null;
    let bowHeadPitchOverride: number | null = null;
    let nockArrowScale = 1;

    if (this.attackActive) {
      this.attackProgress += dt / this.attackDuration;
      const p = Math.min(this.attackProgress, 1);
      targetLeftFist = 1.0;
      targetRightFist = 1.0;

      const wind = p < 0.26 ? smoothEnvelope(p / 0.26) : 1 - smoothEnvelope((p - 0.26) / 0.22);
      const hipDrive =
        p < 0.14
          ? 0
          : p < 0.46
            ? smoothEnvelope((p - 0.14) / 0.32)
            : 1 - smoothEnvelope((p - 0.46) / 0.54);
      const strike =
        p < 0.20
          ? 0
          : p < 0.52
            ? smoothEnvelope((p - 0.20) / 0.32)
            : 1 - smoothEnvelope((p - 0.52) / 0.48);
      const elbowSnap =
        p < 0.24
          ? 0
          : p < 0.54
            ? smoothEnvelope((p - 0.24) / 0.30)
            : 1 - smoothEnvelope((p - 0.54) / 0.46);

      if (isBow) {
        // ---------------------------------------------------------------------
        // NATURAL ARCHER STANCE: Wide Knee-Bent Crouch, Jawline Anchor, Smooth Follow-Through
        // ---------------------------------------------------------------------
        const stanceW = this.combatStanceWeight;
        const holdAim = p < 0.78 ? smoothEnvelope(p / 0.24) : 1 - smoothEnvelope((p - 0.78) / 0.22);
        const drawCurve =
          p < 0.10
            ? 0.06 * smoothEnvelope(p / 0.10)
            : p < 0.46
              ? 0.06 + 0.94 * smoothEnvelope((p - 0.10) / 0.36)
              : p < 0.54
                ? 1.0
                : Math.max(0, 1 - smoothEnvelope((p - 0.54) / 0.07));
        bowRecoilFollow = p > 0.54 && p < 0.80 ? Math.sin(((p - 0.54) / 0.26) * Math.PI) : 0;

        this.bowDrawAmount = drawCurve;
        bowIkTarget = holdAim;
        targetCombatForwardSpeed = 0;
        if (p > 0.84) {
          nockArrowScale = smoothEnvelope((p - 0.84) / 0.16);
        }

        // Wide, grounded knee-bent archer footwork (left leg leads toward target, rear foot braces out)
        const archerLeftHipX = -0.32 * holdAim;
        const archerRightHipX = 0.18 * holdAim;
        const archerLeftKnee = 0.54 * holdAim;
        const archerRightKnee = 0.44 * holdAim;

        leftHipX = THREE.MathUtils.lerp(leftHipX, archerLeftHipX, stanceW);
        rightHipX = THREE.MathUtils.lerp(rightHipX, archerRightHipX, stanceW);
        leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.21 * holdAim, stanceW);
        rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.21 * holdAim, stanceW);
        leftHipY = THREE.MathUtils.lerp(leftHipY, -0.20 * holdAim, stanceW);
        rightHipY = THREE.MathUtils.lerp(rightHipY, 0.34 * holdAim, stanceW);
        leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, archerLeftKnee, stanceW);
        rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, archerRightKnee, stanceW);
        leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, -(archerLeftHipX + archerLeftKnee), stanceW);
        rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, -(archerRightHipX + archerRightKnee), stanceW);

        // Positive yaw turns LEFT bow shoulder forward (+Z) and RIGHT drawing shoulder back (-Z)
        pelvisYaw = 0.34 * holdAim;
        spineTwistY = 0.70 * holdAim;
        spineLeanX = 0.06 * holdAim - 0.04 * bowRecoilFollow;
        bowHeadYawOverride = -(pelvisYaw * 0.40 + spineTwistY * 0.88);
        bowHeadPitchOverride = -this.bowAimPitch * 0.85;

        // Left bow arm aims down +Z with natural slight elbow micro-bend (never locked straight)
        leftShoulderX = -1.50 * holdAim - this.bowAimPitch * holdAim;
        leftShoulderZ = -0.95 * holdAim;
        leftShoulderY = 0.14 * holdAim;
        leftElbowX = -0.14 * holdAim;
        leftWristY = 0;

        if (p > 0.50 && p < 0.80) {
          const rWave = Math.sin(((p - 0.50) / 0.30) * Math.PI);
          targetSlashPulse = rWave * 0.65;
          targetSlashLight = rWave * 7.2;
          this.rig.slashLight.color.setHex(0x7ef9ff);
          this.rig.slashLight.position.set(0.0, 1.42, 0.95);
        }
      } else if (this.armorEquipped || this.transformed) {
        if (this.comboStep === 1) {
          // -------------------------------------------------------------------
          // HIT 1: Wide-Stance Step-In Diagonal Forehand Slash (High-Right -> Low-Left)
          // -------------------------------------------------------------------
          const stanceW = this.combatStanceWeight * (0.58 + 0.42 * hipDrive);
          const stepPulse = p > 0.12 && p < 0.42 ? Math.sin(((p - 0.12) / 0.30) * Math.PI) : 0;
          targetCombatForwardSpeed = 2.2 * stepPulse;

          const lungeLeftHip = -0.50 * stanceW;
          const lungeRightHip = 0.30 * stanceW;
          const lungeLeftKnee = 0.68 * stanceW;
          const lungeRightKnee = 0.34 * stanceW;
          leftHipX = THREE.MathUtils.lerp(leftHipX, lungeLeftHip, stanceW);
          rightHipX = THREE.MathUtils.lerp(rightHipX, lungeRightHip, stanceW);
          leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.19, stanceW);
          rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.19, stanceW);
          leftHipY = THREE.MathUtils.lerp(leftHipY, -0.14, stanceW);
          rightHipY = THREE.MathUtils.lerp(rightHipY, 0.24, stanceW);
          leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, lungeLeftKnee, stanceW);
          rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, lungeRightKnee, stanceW);
          leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, -(lungeLeftHip + lungeLeftKnee), stanceW);
          rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, 0.26 * stanceW, stanceW);

          pelvisYaw = -0.22 * wind + 0.34 * hipDrive;
          pelvisRoll = -0.05 * wind + 0.07 * strike;

          spineTwistY = -0.44 * wind + 0.68 * strike;
          spineLeanX += -0.06 * wind + 0.22 * strike;
          spineSideZ = 0.12 * wind - 0.15 * strike;

          rightShoulderX = -1.24 * wind - 1.16 * strike;
          rightShoulderZ = 0.80 * wind - 0.32 * strike + 0.18;
          rightShoulderY = -0.66 * wind + 0.76 * strike;
          rightElbowX = -1.28 * wind - 0.24 * elbowSnap - 0.24 * (1 - wind) * (1 - elbowSnap);
          rightWristX = 0.20 * wind - 0.58 * elbowSnap;
          rightWristY = -0.26 * wind + 0.40 * strike;
          rightWristZ = 0.22 * wind + 0.44 * strike;

          if (this.transformed) {
            // Dual-Sword Cross Cleave: Left lightning blade sweeps opposite diagonal!
            const leftStrike =
              p < 0.24
                ? 0
                : p < 0.58
                  ? smoothEnvelope((p - 0.24) / 0.34)
                  : 1 - smoothEnvelope((p - 0.58) / 0.42);
            leftShoulderX = -1.18 * wind - 1.16 * leftStrike;
            leftShoulderZ = -0.80 * wind + 0.32 * leftStrike - 0.18;
            leftShoulderY = 0.64 * wind - 0.74 * leftStrike;
            leftElbowX = -1.24 * wind - 0.24 * leftStrike - 0.22 * (1 - wind) * (1 - leftStrike);
            leftWristX = 0.18 * wind - 0.56 * leftStrike;
            leftWristY = 0.24 * wind - 0.38 * leftStrike;
            leftWristZ = -0.20 * wind - 0.42 * leftStrike;
          } else {
            leftShoulderX = -0.52 - 0.14 * strike;
            leftShoulderY = 0.38 - 0.16 * strike;
            leftShoulderZ = -0.34 * strike - 0.18;
            leftElbowX = -1.28;
            leftWristY = 0.18;
          }

          if (p > 0.18 && p < 0.80) {
            const localT = (p - 0.18) / 0.62;
            const arc = Math.sin(localT * Math.PI);
            slashOpacity = arc * 0.92;
            slashScale = 1.0 + arc * 0.24;
            slashProgress = smoothEnvelope(localT);
            targetSlashPulse = arc;
            targetSlashLight = arc * 7.2;
            if (this.rig.slashTrailMesh.geometry !== this.slashCrescentGeo) {
              this.rig.slashTrailMesh.geometry = this.slashCrescentGeo;
            }
            this.rig.slashTrailMesh.position.set(0, 1.28, 0.34);
            this.rig.slashTrailMesh.rotation.set(Math.PI * 0.48, -0.34, 0.12);
            this.rig.slashLight.color.setHex(0x6ee7ff);
            this.rig.slashLight.position.set(Math.cos(slashProgress * Math.PI) * 0.8, 1.34, 0.92);

            if (this.transformed && p > 0.22) {
              const lLocalT = THREE.MathUtils.clamp((p - 0.22) / 0.58, 0, 1);
              const lArc = Math.sin(lLocalT * Math.PI);
              leftSlashOpacity = lArc * 0.92;
              leftSlashScale = 1.02 + lArc * 0.26;
              leftSlashProgress = smoothEnvelope(lLocalT);
              if (this.rig.leftSlashTrailMesh.geometry !== this.slashCrescentGeo) {
                this.rig.leftSlashTrailMesh.geometry = this.slashCrescentGeo;
              }
              this.rig.leftSlashTrailMesh.position.set(0, 1.32, 0.36);
              this.rig.leftSlashTrailMesh.rotation.set(Math.PI * 0.48, 0.36, -0.14);
            }
          }
        } else if (this.comboStep === 2) {
          // -------------------------------------------------------------------
          // HIT 2: Fluid 360° Spinning Whirlwind Slash (หมุนตัวฟัน!)
          // -------------------------------------------------------------------
          const coil = p < 0.20 ? smoothEnvelope(p / 0.20) : 1 - smoothEnvelope((p - 0.20) / 0.15);
          const spinT = THREE.MathUtils.clamp((p - 0.15) / 0.58, 0, 1);
          const spinProg = smoothEnvelope(spinT);
          const spinActive = p > 0.15 && p < 0.76 ? Math.sin(((p - 0.15) / 0.61) * Math.PI) : 0;
          const settle = p > 0.68 ? smoothEnvelope((p - 0.68) / 0.32) : 0;

          targetCombatForwardSpeed = 1.85 * spinActive;

          spinYawAdditive = -Math.PI * 2 * spinProg;
          pelvisYaw = 0.30 * coil * (1 - spinProg);
          pelvisRoll = -0.09 * spinActive;

          const stanceW = this.combatStanceWeight;
          const pivotLeftHip = -0.26 * (1 - spinActive * 0.15) - 0.18 * settle;
          const pivotRightHip = 0.14 * coil - 0.20 * spinActive - 0.30 * settle;
          const pivotLeftKnee = 0.48 + 0.14 * spinActive;
          const pivotRightKnee = 0.58 * spinActive + 0.44 * settle + 0.28 * coil;

          leftHipX = THREE.MathUtils.lerp(leftHipX, pivotLeftHip, stanceW);
          rightHipX = THREE.MathUtils.lerp(rightHipX, pivotRightHip, stanceW);
          leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.20 * stanceW, stanceW);
          rightHipZ = THREE.MathUtils.lerp(rightHipZ, (0.28 * spinActive + 0.16) * stanceW, stanceW);
          leftHipY = THREE.MathUtils.lerp(leftHipY, -0.14, stanceW);
          rightHipY = THREE.MathUtils.lerp(rightHipY, 0.20, stanceW);
          leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, pivotLeftKnee, stanceW);
          rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, pivotRightKnee, stanceW);
          leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, -(pivotLeftHip + pivotLeftKnee), stanceW);
          rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, 0.28 * spinActive - 0.14 * settle, stanceW);

          spineLeanX += 0.20 * spinActive + 0.08 * settle;
          spineTwistY = 0.36 * coil - 0.44 * spinActive;
          spineSideZ = -0.14 * spinActive;

          rightShoulderX = -1.40 * spinActive - 0.62 * coil - 0.36 * settle;
          rightShoulderZ = 1.22 * spinActive - 0.20 * coil + 0.34;
          rightShoulderY = -0.34 * spinActive + 0.42 * coil;
          rightElbowX = -0.22 * spinActive - 1.20 * coil - 0.48 * settle;
          rightWristX = -0.44 * spinActive;
          rightWristY = -0.50 * spinActive;
          rightWristZ = -0.46 * spinActive;

          if (this.transformed) {
            // Dual-Sword 360° Heavenly Cyclone: Both arms extend twin lightning blades wide!
            leftShoulderX = -1.36 * spinActive - 0.58 * coil - 0.34 * settle;
            leftShoulderZ = -1.22 * spinActive + 0.20 * coil - 0.34;
            leftShoulderY = 0.34 * spinActive - 0.42 * coil;
            leftElbowX = -0.22 * spinActive - 1.18 * coil - 0.46 * settle;
            leftWristX = -0.44 * spinActive;
            leftWristY = 0.50 * spinActive;
            leftWristZ = 0.46 * spinActive;
          } else {
            leftShoulderX = -0.78;
            leftShoulderY = 0.42;
            leftShoulderZ = -0.16;
            leftElbowX = -1.34;
          }

          if (p > 0.14 && p < 0.82) {
            const localT = (p - 0.14) / 0.68;
            const arc = Math.sin(localT * Math.PI);
            slashOpacity = arc * 0.96;
            slashScale = 1.06 + arc * 0.22;
            slashProgress = smoothEnvelope(localT);
            targetSlashPulse = arc * 1.15;
            targetSlashLight = arc * 8.4;
            if (this.rig.slashTrailMesh.geometry !== this.spinCrescentGeo) {
              this.rig.slashTrailMesh.geometry = this.spinCrescentGeo;
            }
            this.rig.slashTrailMesh.position.set(0, 1.22, 0.1);
            this.rig.slashTrailMesh.rotation.set(Math.PI * 0.5, 0.06, -spinProg * Math.PI * 0.55);
            this.rig.slashLight.color.setHex(0x67e8f9);
            const orbitAng = spinProg * Math.PI * 2;
            this.rig.slashLight.position.set(Math.sin(orbitAng) * 1.15, 1.3, Math.cos(orbitAng) * 1.15);

            if (this.transformed) {
              leftSlashOpacity = arc * 0.92;
              leftSlashScale = 1.12 + arc * 0.24;
              leftSlashProgress = smoothEnvelope(localT);
              if (this.rig.leftSlashTrailMesh.geometry !== this.spinCrescentGeo) {
                this.rig.leftSlashTrailMesh.geometry = this.spinCrescentGeo;
              }
              this.rig.leftSlashTrailMesh.position.set(0, 1.38, 0.1);
              this.rig.leftSlashTrailMesh.rotation.set(Math.PI * 0.5, -0.12, -spinProg * Math.PI * 0.55 + Math.PI);
            }
          }
        } else {
          // -------------------------------------------------------------------
          // HIT 3: Deep Wide-Stance Lunge Thrust (แทง!)
          // -------------------------------------------------------------------
          const coil = p < 0.28 ? smoothEnvelope(p / 0.26) : 1 - smoothEnvelope((p - 0.26) / 0.16);
          const thrust =
            p < 0.24
              ? 0
              : p < 0.55
                ? smoothEnvelope((p - 0.24) / 0.24)
                : 1 - smoothEnvelope((p - 0.55) / 0.45);
          const armExtend =
            p < 0.27
              ? 0
              : p < 0.55
                ? smoothEnvelope((p - 0.27) / 0.21)
                : 1 - smoothEnvelope((p - 0.55) / 0.45);

          const dashBurst = p > 0.24 && p < 0.52 ? Math.sin(((p - 0.24) / 0.28) * Math.PI) : 0;
          targetCombatForwardSpeed = 5.8 * dashBurst;

          const stanceW = this.combatStanceWeight;
          const lungeRightHip = -0.20 * coil - 0.68 * thrust;
          const lungeLeftHip = -0.18 * coil + 0.50 * thrust;
          const lungeRightKnee = 0.58 * coil + 0.90 * thrust;
          const lungeLeftKnee = 0.52 * coil + 0.24 * thrust;

          leftHipX = THREE.MathUtils.lerp(leftHipX, lungeLeftHip, stanceW);
          rightHipX = THREE.MathUtils.lerp(rightHipX, lungeRightHip, stanceW);
          leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.19, stanceW);
          rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.19, stanceW);
          leftHipY = THREE.MathUtils.lerp(leftHipY, -0.26, stanceW);
          rightHipY = THREE.MathUtils.lerp(rightHipY, 0.12, stanceW);
          leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, lungeLeftKnee, stanceW);
          rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, lungeRightKnee, stanceW);
          rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, -(lungeRightHip + lungeRightKnee), stanceW);
          leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, 0.42 * thrust - 0.22 * coil, stanceW);

          pelvisYaw = -0.26 * coil - 0.34 * thrust;
          pelvisRoll = 0.04 * thrust;

          spineTwistY = -0.34 * coil - 0.36 * thrust;
          spineLeanX += 0.08 * coil + 0.32 * thrust;
          spineSideZ = 0.07 * thrust;

          if (this.transformed) {
            // Dual-Sword Twin-Fang Lunge: Both lightning greatswords coil & pierce ahead simultaneously!
            leftShoulderX = 0.42 * coil - 1.50 * thrust;
            leftShoulderZ = -0.26 * coil - 0.08 * thrust;
            leftShoulderY = 0.20 * coil - 0.14 * thrust;
            leftElbowX = -1.62 * coil - 0.08 * armExtend;
            leftWristX = 0.18 * coil + 0.22 * armExtend;
            leftWristY = -0.12 * armExtend;
            leftWristZ = 0;
          } else {
            leftShoulderX = -1.14 * coil - 0.44 * thrust;
            leftShoulderY = 0.44 * coil + 0.20 * thrust;
            leftShoulderZ = -0.14 - 0.34 * thrust;
            leftElbowX = -1.12 * coil - 1.05 * thrust;
            leftWristX = 0.22 * coil;
          }

          rightShoulderX = 0.42 * coil - 1.52 * thrust;
          rightShoulderZ = 0.26 * coil + 0.08 * thrust;
          rightShoulderY = -0.20 * coil + 0.14 * thrust;
          rightElbowX = -1.64 * coil - 0.08 * armExtend;
          rightWristX = 0.18 * coil + 0.22 * armExtend;
          rightWristY = 0.12 * armExtend;
          rightWristZ = 0;

          if (p > 0.24 && p < 0.72) {
            const localT = (p - 0.24) / 0.48;
            const pWave = Math.sin(localT * Math.PI);
            bashOpacity = pWave * (this.transformed ? 1.0 : 0.94);
            bashScale = (this.transformed ? 0.98 : 0.88) + pWave * 0.36;
            bashProgress = localT;
            targetSlashPulse = pWave * 1.05;
            targetSlashLight = pWave * (this.transformed ? 11.2 : 9.6);
            this.rig.bashTrailMesh.position.set(this.transformed ? 0 : 0.14, 1.24, 1.12 + thrust * 0.42);
            this.rig.bashTrailMesh.rotation.set(0, 0, localT * 1.6);
            this.rig.slashLight.color.setHex(this.transformed ? 0xbae6fd : 0xfde68a);
            this.rig.slashLight.position.set(this.transformed ? 0 : 0.14, 1.28, 1.35 + thrust * 0.45);
          }
        }
      } else {
        // Unarmored bare-handed 3-hit martial combo
        const isSpin = this.comboStep === 2;
        const isThrust = this.comboStep === 3;
        const stanceW = this.combatStanceWeight * (0.5 + 0.5 * hipDrive);

        if (isSpin) {
          const spinT = THREE.MathUtils.clamp((p - 0.16) / 0.56, 0, 1);
          const spinProg = smoothEnvelope(spinT);
          const spinActive = p > 0.16 && p < 0.74 ? Math.sin(((p - 0.16) / 0.58) * Math.PI) : 0;
          spinYawAdditive = -Math.PI * 2 * spinProg;
          targetCombatForwardSpeed = 1.8 * spinActive;
          leftHipX = THREE.MathUtils.lerp(leftHipX, -0.25, stanceW);
          leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.18, stanceW);
          rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.25 * spinActive + 0.14, stanceW);
          leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, 0.46, stanceW);
          rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, 0.55 * spinActive + 0.28, stanceW);
          rightShoulderX = -1.42 * spinActive;
          rightShoulderZ = 1.18 * spinActive + 0.25;
          rightElbowX = -0.22 * spinActive;
          leftShoulderX = -0.85;
          leftElbowX = -1.65;
          if (p > 0.16 && p < 0.78) {
            const localT = (p - 0.16) / 0.62;
            const wave = Math.sin(localT * Math.PI);
            slashOpacity = wave * 0.82;
            slashScale = 0.98 + wave * 0.2;
            slashProgress = smoothEnvelope(localT);
            targetSlashPulse = wave * 0.65;
            targetSlashLight = wave * 6.5;
            if (this.rig.slashTrailMesh.geometry !== this.spinCrescentGeo) {
              this.rig.slashTrailMesh.geometry = this.spinCrescentGeo;
            }
            this.rig.slashTrailMesh.position.set(0, 1.24, 0.1);
            this.rig.slashTrailMesh.rotation.set(Math.PI * 0.5, 0, -spinProg * Math.PI * 0.5);
            this.rig.slashLight.color.setHex(0x67e8f9);
            this.rig.slashLight.position.set(0, 1.32, 0.9);
          }
        } else if (isThrust) {
          const lungeWave = p > 0.22 && p < 0.52 ? Math.sin(((p - 0.22) / 0.30) * Math.PI) : 0;
          targetCombatForwardSpeed = 5.0 * lungeWave;
          rightHipX = THREE.MathUtils.lerp(rightHipX, -0.62 * strike, stanceW);
          rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, 0.82 * strike, stanceW);
          leftHipX = THREE.MathUtils.lerp(leftHipX, 0.46 * strike, stanceW);
          leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.17, stanceW);
          rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.17, stanceW);
          leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, 0.42 * strike, stanceW);
          spineTwistY = -0.45 * strike;
          spineLeanX += 0.32 * strike;
          rightShoulderX = 0.35 * wind - 1.56 * strike;
          rightElbowX = -1.55 * wind - 0.08 * elbowSnap;
          leftShoulderX = -0.75;
          leftElbowX = -1.65;
          if (p > 0.24 && p < 0.72) {
            const localT = (p - 0.24) / 0.48;
            const wave = Math.sin(localT * Math.PI);
            bashOpacity = wave * 0.84;
            bashScale = 0.85 + wave * 0.32;
            bashProgress = localT;
            targetSlashLight = wave * 7.5;
            this.rig.bashTrailMesh.position.set(0.14, 1.24, 1.15 + wave * 0.25);
            this.rig.slashLight.color.setHex(0xfde68a);
            this.rig.slashLight.position.set(0.14, 1.28, 1.35);
          }
        } else {
          targetCombatForwardSpeed = 2.0 * (p > 0.14 && p < 0.42 ? Math.sin(((p - 0.14) / 0.28) * Math.PI) : 0);
          leftHipX = THREE.MathUtils.lerp(leftHipX, -0.40 * stanceW, stanceW);
          leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, 0.56 * stanceW, stanceW);
          rightHipX = THREE.MathUtils.lerp(rightHipX, 0.28 * stanceW, stanceW);
          leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.16, stanceW);
          rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.16, stanceW);
          pelvisYaw = -0.18 * wind + 0.26 * hipDrive;
          spineTwistY = -0.30 * wind + 0.52 * strike;
          spineLeanX += 0.24 * strike;
          rightShoulderX = 0.35 * wind - 1.58 * strike;
          rightShoulderZ = 0.14 * strike + 0.18 * wind;
          rightElbowX = -1.35 * wind - 0.08 * elbowSnap;
          leftShoulderX = -0.85 * Math.max(strike, wind);
          leftShoulderZ = -0.25;
          leftElbowX = -1.75;
          if (p > 0.20 && p < 0.76) {
            const localT = (p - 0.20) / 0.56;
            const wave = Math.sin(localT * Math.PI);
            slashOpacity = wave * 0.78;
            slashScale = 0.86 + wave * 0.24;
            slashProgress = smoothEnvelope(localT);
            targetSlashPulse = wave * 0.55;
            targetSlashLight = wave * 5.8;
            if (this.rig.slashTrailMesh.geometry !== this.slashCrescentGeo) {
              this.rig.slashTrailMesh.geometry = this.slashCrescentGeo;
            }
            this.rig.slashTrailMesh.position.set(0, 1.28, 0.36);
            this.rig.slashTrailMesh.rotation.set(Math.PI * 0.5, 0, 0.24);
            this.rig.slashLight.color.setHex(0x6ee7ff);
            this.rig.slashLight.position.set(0, 1.32, 0.9);
          }
        }
      }
    } else {
      this.rig.bashTrailMesh.position.set(-0.22, 1.24, 0.72);
    }

    // -------------------------------------------------------------------------
    // 3B. EXPLOSIVE FORWARD-SPRING DASH SLIDE (ดีดตัวสไลด์ไปข้างหน้า)
    // -------------------------------------------------------------------------
    if (this.slideActive) {
      this.slideProgress += dt / this.slideDuration;
      const sp = Math.min(this.slideProgress, 1);
      const slideIn = sp < 0.08 ? smoothEnvelope(sp / 0.08) : 1;
      const slideOut = sp > 0.72 ? 1 - smoothEnvelope((sp - 0.72) / 0.28) : 1;
      const sw = slideIn * slideOut;

      // Explosive forward launch burst right off the rear foot
      const burstCurve =
        sp < 0.06 ? smoothEnvelope(sp / 0.06) : Math.pow(Math.max(0, 1 - (sp - 0.06) / 0.94), 1.25);
      targetSlideForwardSpeed = 16.8 * burstCurve;
      targetSlashPulse = Math.max(targetSlashPulse, sw * 1.18);
      targetLeftFist = 0.94;
      targetRightFist = 0.96;

      // Rear left leg thrusts straight back pushing off turf; lead right leg drives low forward
      leftHipX = THREE.MathUtils.lerp(leftHipX, 0.76, sw);
      rightHipX = THREE.MathUtils.lerp(rightHipX, -1.04, sw);
      leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.18, sw);
      rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.16, sw);
      leftHipY = THREE.MathUtils.lerp(leftHipY, -0.10, sw);
      rightHipY = THREE.MathUtils.lerp(rightHipY, 0.08, sw);
      leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, 0.26, sw);
      rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, 0.88, sw);
      leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, 0.50, sw);
      rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, 0.16, sw);

      // Aerodynamic forward-leaning dash torso: shield punches ahead, sword sweeps sharply back
      pelvisYaw = THREE.MathUtils.lerp(pelvisYaw, -0.24, sw);
      pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, -0.08, sw);
      spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.48, sw);
      spineTwistY = THREE.MathUtils.lerp(spineTwistY, 0.24, sw);
      spineSideZ = THREE.MathUtils.lerp(spineSideZ, 0.06, sw);

      if (this.transformed && !isBow) {
        leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, 0.84, sw);
        leftShoulderY = THREE.MathUtils.lerp(leftShoulderY, 0.16, sw);
        leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, -0.28, sw);
        leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.28, sw);
        leftWristX = THREE.MathUtils.lerp(leftWristX, -0.18, sw);
      } else {
        leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, -1.18, sw);
        leftShoulderY = THREE.MathUtils.lerp(leftShoulderY, 0.36, sw);
        leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, -0.20, sw);
        leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.74, sw);
      }

      rightShoulderX = THREE.MathUtils.lerp(rightShoulderX, 0.86, sw);
      rightShoulderZ = THREE.MathUtils.lerp(rightShoulderZ, 0.28, sw);
      rightShoulderY = THREE.MathUtils.lerp(rightShoulderY, -0.16, sw);
      rightElbowX = THREE.MathUtils.lerp(rightElbowX, -0.28, sw);
      rightWristX = THREE.MathUtils.lerp(rightWristX, -0.18, sw);

      customPelvisYOverride = THREE.MathUtils.lerp(0.92, 0.58, sw);

      // Sleek wind-rush dash cone around torso
      if (sp > 0.04 && sp < 0.68) {
        const dashWave = Math.sin(((sp - 0.04) / 0.64) * Math.PI);
        bashOpacity = Math.max(bashOpacity, dashWave * 0.48);
        bashScale = 0.86 + dashWave * 0.24;
        bashProgress = (sp - 0.04) / 0.64;
        this.rig.bashTrailMesh.position.set(0, 0.82, 0.95);
        this.rig.bashTrailMesh.rotation.set(0, 0, sp * 2.2);
      }

      if (sp >= 1) {
        this.slideActive = false;
      }
    }

    // -------------------------------------------------------------------------
    // 3C. SWORD JUMP + ATTACK: 1 FULL FORWARD FLIP -> STRAIGHT-DOWN SWORD STAB
    // -------------------------------------------------------------------------
    if (this.plungeActive) {
      this.plungeElapsed += dt;
      const flipDuration = 0.42;
      const flipT = THREE.MathUtils.clamp(this.plungeElapsed / flipDuration, 0, 1);
      const flipEase = smoothEnvelope(flipT);
      const diveT = THREE.MathUtils.clamp((this.plungeElapsed - 0.30) / 0.16, 0, 1);
      const diveEase = smoothEnvelope(diveT);

      targetLeftFist = 1.0;
      targetRightFist = 1.0;

      // Exact 1 forward somersault (+2*PI around local X) then straight upright for downward stab
      pelvisPitchFlip = Math.PI * 2 * flipEase;
      pelvisYaw = 0;
      pelvisRoll = 0;

      // Tight tuck ball during the forward flip -> open athletic plunge stance for stab
      leftHipX = THREE.MathUtils.lerp(-1.24, -0.58, diveEase);
      rightHipX = THREE.MathUtils.lerp(-1.16, 0.22, diveEase);
      leftHipZ = -0.20;
      rightHipZ = 0.20;
      leftKneeSwing = THREE.MathUtils.lerp(1.94, 1.04, diveEase);
      rightKneeSwing = THREE.MathUtils.lerp(1.88, 0.64, diveEase);
      leftAnkleX = THREE.MathUtils.lerp(0.36, 0.22, diveEase);
      rightAnkleX = THREE.MathUtils.lerp(0.36, 0.28, diveEase);

      spineLeanX = THREE.MathUtils.lerp(0.54, 0.38, diveEase);
      spineTwistY = THREE.MathUtils.lerp(0.08, 0.18, diveEase);
      spineSideZ = 0;

      // Both swords coil overhead during somersault -> plunge straight down tip-first into earth!
      rightShoulderX = THREE.MathUtils.lerp(-1.88, -1.08, diveEase);
      rightShoulderZ = THREE.MathUtils.lerp(0.38, 0.12, diveEase);
      rightShoulderY = 0.04;
      rightElbowX = THREE.MathUtils.lerp(-1.22, -0.14, diveEase);
      rightWristX = THREE.MathUtils.lerp(-0.22, 1.28, diveEase);
      rightWristY = 0;
      rightWristZ = 0;

      if (this.transformed) {
        leftShoulderX = THREE.MathUtils.lerp(-1.88, -1.08, diveEase);
        leftShoulderZ = THREE.MathUtils.lerp(-0.38, -0.12, diveEase);
        leftShoulderY = -0.04;
        leftElbowX = THREE.MathUtils.lerp(-1.22, -0.14, diveEase);
        leftWristX = THREE.MathUtils.lerp(-0.22, 1.28, diveEase);
        leftWristY = 0;
        leftWristZ = 0;
      } else {
        leftShoulderX = THREE.MathUtils.lerp(-1.15, -0.54, diveEase);
        leftShoulderY = 0.32;
        leftShoulderZ = THREE.MathUtils.lerp(-0.22, -0.46, diveEase);
        leftElbowX = THREE.MathUtils.lerp(-1.62, -1.12, diveEase);
      }

      // Vertical front-flip glowing ribbon wheel
      const airArc = Math.min(1, this.plungeElapsed * 5.0);
      slashOpacity = airArc * (1 - diveEase * 0.45) * 0.95;
      slashScale = 1.08 + Math.sin(flipT * Math.PI) * 0.22;
      slashProgress = flipT;
      targetSlashLight = airArc * 9.5;
      if (this.rig.slashTrailMesh.geometry !== this.spinCrescentGeo) {
        this.rig.slashTrailMesh.geometry = this.spinCrescentGeo;
      }
      this.rig.slashTrailMesh.position.set(0, 1.15, 0.12);
      this.rig.slashTrailMesh.rotation.set(0, Math.PI * 0.5, -flipEase * Math.PI * 0.85);
      this.rig.slashLight.color.setHex(0x7ef9ff);
      this.rig.slashLight.position.set(0, 1.0 + (1 - diveEase) * 0.4, 0.85);

      if (this.transformed) {
        leftSlashOpacity = slashOpacity * 0.85;
        leftSlashScale = slashScale * 1.05;
        leftSlashProgress = slashProgress;
        if (this.rig.leftSlashTrailMesh.geometry !== this.spinCrescentGeo) {
          this.rig.leftSlashTrailMesh.geometry = this.spinCrescentGeo;
        }
        this.rig.leftSlashTrailMesh.position.set(-0.2, 1.15, 0.12);
        this.rig.leftSlashTrailMesh.rotation.set(0, Math.PI * 0.5, -flipEase * Math.PI * 0.85 + 0.4);
      }

      if (diveEase > 0.35) {
        const beamW = (diveEase - 0.35) / 0.65;
        bashOpacity = beamW * 0.72;
        bashScale = 0.92 + beamW * 0.25;
        bashProgress = (this.plungeElapsed * 2.5) % 1;
        this.rig.bashTrailMesh.position.set(this.transformed ? 0 : 0.14, 0.65, 0.65);
        this.rig.bashTrailMesh.rotation.set(Math.PI * 0.5, 0, this.plungeElapsed * 6.0);
      }
    } else if (this.plungeSlamTimer > 0) {
      // Heroic Ground-Stab Kneel: Sword Blade(s) Piercing Straight Down Into Impact Center!
      const slamNorm = this.plungeSlamTimer / 0.44;
      const slamW = smoothEnvelope(Math.min(1, slamNorm * 1.45));

      targetLeftFist = 1.0;
      targetRightFist = 1.0;

      leftHipX = THREE.MathUtils.lerp(leftHipX, -0.88, slamW);
      rightHipX = THREE.MathUtils.lerp(rightHipX, 0.36, slamW);
      leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.22, slamW);
      rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.22, slamW);
      leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, 1.50, slamW);
      rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, 1.56, slamW);
      leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, -0.62, slamW);
      rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, 0.42, slamW);

      spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.48, slamW);
      spineTwistY = THREE.MathUtils.lerp(spineTwistY, this.transformed ? 0 : 0.22, slamW);

      rightShoulderX = THREE.MathUtils.lerp(rightShoulderX, -1.04, slamW);
      rightShoulderZ = THREE.MathUtils.lerp(rightShoulderZ, 0.12, slamW);
      rightElbowX = THREE.MathUtils.lerp(rightElbowX, -0.12, slamW);
      rightWristX = THREE.MathUtils.lerp(rightWristX, 1.34, slamW);
      rightWristY = 0;
      rightWristZ = 0;

      if (this.transformed) {
        leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, -1.04, slamW);
        leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, -0.14, slamW);
        leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.12, slamW);
        leftWristX = THREE.MathUtils.lerp(leftWristX, 1.34, slamW);
        leftWristY = 0;
        leftWristZ = 0;
      } else {
        leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, -0.48, slamW);
        leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, -0.46, slamW);
        leftElbowX = THREE.MathUtils.lerp(leftElbowX, -1.12, slamW);
      }

      customPelvisYOverride = THREE.MathUtils.lerp(0.92, 0.54, slamW);
      targetSlashPulse = Math.max(targetSlashPulse, slamW * 1.85);
      targetSlashLight = Math.max(targetSlashLight, slamW * 11.5);
      this.rig.slashLight.color.setHex(0x9ef9ff);
      this.rig.slashLight.position.set(this.transformed ? 0 : 0.14, 0.42, 0.85);
    }

    // -------------------------------------------------------------------------
    // 3D. BOW JUMP + ATTACK: SMOOTH MID-AIR HOVER DRAW & 3-ARROW DOWNWARD VOLLEY
    // -------------------------------------------------------------------------
    if (this.airVolleyActive && isBow) {
      this.airVolleyElapsed += dt;
      const t = this.airVolleyElapsed;
      const vt = Math.min(t / this.airVolleyDuration, 1);
      const holdAim = vt < 0.84 ? smoothEnvelope(vt / 0.16) : 1 - smoothEnvelope((vt - 0.84) / 0.16);

      // 3 crisp continuous draw -> release cycles inside 0.94s
      let volleyDraw = 0;
      if (t < 0.26) {
        volleyDraw = 0.15 + 0.85 * smoothEnvelope(t / 0.22);
      } else if (t < 0.30) {
        volleyDraw = 1.0 - smoothEnvelope((t - 0.26) / 0.04);
      } else if (t < 0.50) {
        volleyDraw = 0.12 + 0.88 * smoothEnvelope((t - 0.30) / 0.17);
      } else if (t < 0.54) {
        volleyDraw = 1.0 - smoothEnvelope((t - 0.50) / 0.04);
      } else if (t < 0.74) {
        volleyDraw = 0.12 + 0.88 * smoothEnvelope((t - 0.54) / 0.17);
      } else {
        volleyDraw = Math.max(0, 1.0 - smoothEnvelope((t - 0.74) / 0.06));
      }

      const recoil1 = t >= 0.26 && t < 0.35 ? Math.sin(((t - 0.26) / 0.09) * Math.PI) : 0;
      const recoil2 = t >= 0.50 && t < 0.59 ? Math.sin(((t - 0.50) / 0.09) * Math.PI) : 0;
      const recoil3 = t >= 0.74 && t < 0.85 ? Math.sin(((t - 0.74) / 0.11) * Math.PI) : 0;
      bowRecoilFollow = Math.max(recoil1, recoil2, recoil3);

      this.bowDrawAmount = volleyDraw;
      bowIkTarget = holdAim;
      targetLeftFist = 1.0;
      targetRightFist = 1.0;

      // Floating mid-air archer silhouette: left knee tucked gracefully, rear leg balanced back
      leftHipX = -0.64 * holdAim;
      rightHipX = 0.28 * holdAim;
      leftHipZ = -0.20 * holdAim;
      rightHipZ = 0.20 * holdAim;
      leftHipY = -0.14 * holdAim;
      rightHipY = 0.24 * holdAim;
      leftKneeSwing = 1.22 * holdAim;
      rightKneeSwing = 0.62 * holdAim;
      leftAnkleX = 0.32 * holdAim;
      rightAnkleX = 0.38 * holdAim;

      const downwardPitch = Math.min(-0.56, this.bowAimPitch - 0.25);
      pelvisYaw = 0.34 * holdAim;
      spineTwistY = 0.70 * holdAim;
      spineLeanX = 0.24 * holdAim - 0.05 * bowRecoilFollow;
      bowHeadYawOverride = -(pelvisYaw * 0.40 + spineTwistY * 0.88);
      bowHeadPitchOverride = -downwardPitch * 0.78;

      // Bow arm pitches smoothly downward toward ground target
      leftShoulderX = -1.50 * holdAim - downwardPitch * holdAim;
      leftShoulderZ = -0.95 * holdAim;
      leftShoulderY = 0.14 * holdAim;
      leftElbowX = -0.14 * holdAim;
      leftWristY = 0;

      targetSlashLight = Math.max(targetSlashLight, (0.4 + bowRecoilFollow * 1.4) * 5.2 * holdAim);
      this.rig.slashLight.color.setHex(0x7ef9ff);
      this.rig.slashLight.position.set(0, 1.38, 0.95);

      if (vt >= 1) {
        this.airVolleyActive = false;
        this.attackCooldown = 0.12;
      }
    }

    // -------------------------------------------------------------------------
    // 3E. TRANSFORMATION CHOREOGRAPHY (Cross Arms -> Small Leap & Spread Wide!)
    // -------------------------------------------------------------------------
    let transformAuraBoost = 0;
    let transformBeamOpacity = 0;
    let wingBurstSpread = 0;
    if (this.transformAnimActive) {
      this.transformAnimElapsed += dt;
      const tp = Math.min(this.transformAnimElapsed / this.transformAnimDuration, 1);

      if (this.transformToSeraphic) {
        if (tp < 0.40) {
          // Phase 1: Crossed arms in front of chest (เอาแขนไขว้กัน) + crouched power gather
          const cw = smoothEnvelope(tp / 0.24);
          transformAuraBoost = cw * 0.9;

          leftHipX = THREE.MathUtils.lerp(leftHipX, -0.44, cw);
          rightHipX = THREE.MathUtils.lerp(rightHipX, -0.40, cw);
          leftHipZ = THREE.MathUtils.lerp(leftHipZ, -0.18, cw);
          rightHipZ = THREE.MathUtils.lerp(rightHipZ, 0.18, cw);
          leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, 0.84, cw);
          rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, 0.78, cw);
          leftAnkleX = THREE.MathUtils.lerp(leftAnkleX, -0.38, cw);
          rightAnkleX = THREE.MathUtils.lerp(rightAnkleX, -0.36, cw);

          spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.24, cw);
          spineTwistY = 0;
          // Cross arms tightly in an X over the chest
          leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, -0.96, cw);
          leftShoulderY = THREE.MathUtils.lerp(leftShoulderY, 0.72, cw);
          leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, 0.36, cw);
          leftElbowX = THREE.MathUtils.lerp(leftElbowX, -1.52, cw);

          rightShoulderX = THREE.MathUtils.lerp(rightShoulderX, -1.06, cw);
          rightShoulderY = THREE.MathUtils.lerp(rightShoulderY, -0.74, cw);
          rightShoulderZ = THREE.MathUtils.lerp(rightShoulderZ, -0.36, cw);
          rightElbowX = THREE.MathUtils.lerp(rightElbowX, -1.54, cw);

          targetLeftFist = 1.0;
          targetRightFist = 1.0;
          customPelvisYOverride = THREE.MathUtils.lerp(0.92, 0.74, cw);
        } else {
          // Phase 2: Small upward leap + arms flung dramatically wide open (กระโดดเล็กน้อยแบบผ่ายออก)
          if (!this.transformBurstFired) {
            this.transformBurstFired = true;
            this.pendingTransformBurst = true;
            this.transformed = true;
            this.refreshAppearanceVisibility();
          }

          const spreadT = THREE.MathUtils.clamp((tp - 0.40) / 0.24, 0, 1);
          const settleT = THREE.MathUtils.clamp((tp - 0.74) / 0.26, 0, 1);
          const spreadW = smoothEnvelope(spreadT) * (1 - smoothEnvelope(settleT));
          const beamEnv = tp < 0.78 ? Math.sin(((tp - 0.40) / 0.38) * Math.PI) : 0;

          transformAuraBoost = 1.0 + Math.max(0, beamEnv) * 1.4;
          transformBeamOpacity = Math.max(0, beamEnv);
          wingBurstSpread = smoothEnvelope(spreadT) * (1 - smoothEnvelope(settleT) * 0.75);
          targetSlashLight = Math.max(targetSlashLight, Math.max(0, beamEnv) * 12.0);
          this.rig.slashLight.color.setHex(0xe0f2fe);
          this.rig.slashLight.position.set(0, 1.5, 0.4);

          // Heroic aerial poise: left knee lifted & bent forward, right leg extended down
          leftHipX = THREE.MathUtils.lerp(-0.44, -0.66, spreadW);
          rightHipX = THREE.MathUtils.lerp(-0.40, 0.24, spreadW);
          leftKneeSwing = THREE.MathUtils.lerp(0.84, 1.24, spreadW);
          rightKneeSwing = THREE.MathUtils.lerp(0.78, 0.32, spreadW);
          leftAnkleX = 0.42;
          rightAnkleX = 0.48;

          // Chest lifts & arches proudly while arms burst wide open!
          spineLeanX = THREE.MathUtils.lerp(0.24, -0.22, spreadW);
          spineTwistY = 0;

          leftShoulderX = THREE.MathUtils.lerp(-0.96, -0.26, smoothEnvelope(spreadT));
          leftShoulderY = THREE.MathUtils.lerp(0.72, -0.44, smoothEnvelope(spreadT));
          leftShoulderZ = THREE.MathUtils.lerp(0.36, -1.32, smoothEnvelope(spreadT));
          leftElbowX = THREE.MathUtils.lerp(-1.52, -0.18, smoothEnvelope(spreadT));

          rightShoulderX = THREE.MathUtils.lerp(-1.06, -0.26, smoothEnvelope(spreadT));
          rightShoulderY = THREE.MathUtils.lerp(-0.74, 0.44, smoothEnvelope(spreadT));
          rightShoulderZ = THREE.MathUtils.lerp(-0.36, 1.32, smoothEnvelope(spreadT));
          rightElbowX = THREE.MathUtils.lerp(-1.54, -0.18, smoothEnvelope(spreadT));

          // Smoothly blend into dual-sword hover pose at end of Phase 3
          if (settleT > 0) {
            const se = smoothEnvelope(settleT);
            leftShoulderZ = THREE.MathUtils.lerp(leftShoulderZ, -0.44, se);
            leftShoulderY = THREE.MathUtils.lerp(leftShoulderY, 0.20, se);
            leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.44, se);
            rightShoulderZ = THREE.MathUtils.lerp(rightShoulderZ, 0.44, se);
            rightShoulderY = THREE.MathUtils.lerp(rightShoulderY, -0.20, se);
            rightElbowX = THREE.MathUtils.lerp(rightElbowX, -0.42, se);
            spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.06, se);
          }

          targetLeftFist = isBow ? 0.35 : 0.96;
          targetRightFist = 0.96;
        }
      } else {
        // De-transform dispel sweep
        if (!this.transformBurstFired && tp >= 0.38) {
          this.transformBurstFired = true;
          this.pendingTransformBurst = true;
          this.transformed = false;
          this.refreshAppearanceVisibility();
        }
        transformAuraBoost = (1 - tp) * 0.85;
      }

      if (tp >= 1) {
        this.transformAnimActive = false;
      }
    }

    // -------------------------------------------------------------------------
    // 3F. KNIGHT DEFEAT: SLOWLY SINK ONTO BOTH KNEES ON THE GROUND (นั่งคุกเข่า)
    // -------------------------------------------------------------------------
    if (this.dead) {
      this.deathElapsed += dt;
      const tDrop = smoothEnvelope(this.deathElapsed / 0.52);
      const tKneel = smoothEnvelope((this.deathElapsed - 0.42) / 0.88);
      const breathFaint = Math.sin(this.idleTime * 1.4) * 0.012 * (1 - tKneel * 0.6);

      // Phase 1: Right knee drops first while staggering -> Phase 2: Both knees settle gently onto the ground
      leftHipX = THREE.MathUtils.lerp(-0.74 * tDrop, -0.32, tKneel);
      rightHipX = THREE.MathUtils.lerp(0.24 * tDrop, -0.28, tKneel);
      leftHipZ = THREE.MathUtils.lerp(-0.18, -0.14, tKneel);
      rightHipZ = THREE.MathUtils.lerp(0.18, 0.14, tKneel);
      leftHipY = THREE.MathUtils.lerp(-0.10, -0.06, tKneel);
      rightHipY = THREE.MathUtils.lerp(0.12, 0.06, tKneel);
      leftKneeSwing = THREE.MathUtils.lerp(1.26 * tDrop, 1.84, tKneel);
      rightKneeSwing = THREE.MathUtils.lerp(1.52 * tDrop, 1.88, tKneel);
      leftAnkleX = THREE.MathUtils.lerp(-0.48 * tDrop, 0.34, tKneel);
      rightAnkleX = THREE.MathUtils.lerp(0.42 * tDrop, 0.34, tKneel);

      pelvisYaw = THREE.MathUtils.lerp(-0.14 * tDrop, 0, tKneel);
      pelvisRoll = THREE.MathUtils.lerp(0.06 * tDrop, 0, tKneel);
      spineLeanX = THREE.MathUtils.lerp(0.28 * tDrop, 0.62, tKneel) + breathFaint;
      spineTwistY = THREE.MathUtils.lerp(-0.18 * tDrop, 0, tKneel);
      spineSideZ = 0;

      // Arms weaken and droop gently beside knees / sword rests downward
      leftShoulderX = THREE.MathUtils.lerp(-0.62 * tDrop, -0.18, tKneel);
      leftShoulderZ = THREE.MathUtils.lerp(-0.24, -0.16, tKneel);
      leftShoulderY = THREE.MathUtils.lerp(0.28 * tDrop, 0.08, tKneel);
      leftElbowX = THREE.MathUtils.lerp(-1.24 * tDrop, -0.44, tKneel);
      leftWristX = THREE.MathUtils.lerp(0, 0.24, tKneel);
      leftWristY = 0;
      leftWristZ = 0;

      rightShoulderX = THREE.MathUtils.lerp(-0.68 * tDrop, -0.14, tKneel);
      rightShoulderZ = THREE.MathUtils.lerp(0.24, 0.18, tKneel);
      rightShoulderY = THREE.MathUtils.lerp(-0.22 * tDrop, -0.06, tKneel);
      rightElbowX = THREE.MathUtils.lerp(-1.32 * tDrop, -0.36, tKneel);
      rightWristX = THREE.MathUtils.lerp(0, 0.42, tKneel);
      rightWristY = 0;
      rightWristZ = 0;

      bowHeadPitchOverride = THREE.MathUtils.lerp(-0.18 * tDrop, 0.56, tKneel);
      bowHeadYawOverride = THREE.MathUtils.lerp(0.12 * tDrop, 0, tKneel);
      bowIkTarget = 0;
      this.bowDrawAmount = 0;
      targetLeftFist = 0.45;
      targetRightFist = hasWeaponGear ? 0.72 : 0.45;
      targetCombatForwardSpeed = 0;
      targetSlideForwardSpeed = 0;
      targetSlashLight = 0;
      slashOpacity = 0;
      leftSlashOpacity = 0;
      bashOpacity = 0;

      // Smoothly lower pelvis so knees touch the ground gently
      customPelvisYOverride = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(0.92, 0.62, tDrop),
        0.45,
        tKneel,
      );
    }

    // -------------------------------------------------------------------------
    // 3G. 16-SKILL CHOREOGRAPHY (4 Weapons/Forms × 4 Distinct Skills)
    // -------------------------------------------------------------------------
    if (this.skillActive && !this.dead) {
      this.skillElapsed += dt;
      const p = Math.min(1, this.skillElapsed / this.skillDuration);
      targetLeftFist = isBow ? 0.94 : 1.0;
      targetRightFist = 1.0;

      const emitBeat = (beat: string, beatIndex = 0, customOrigin?: THREE.Vector3, customDir?: THREE.Vector3) => {
        if (!onSkillEvent) return;
        this.group.updateMatrixWorld(true);
        _tmpDir.set(0, 0, 1).applyQuaternion(this.group.quaternion).normalize();
        if (customDir) _tmpDir.copy(customDir).normalize();
        if (customOrigin) {
          _tmpVec.copy(customOrigin);
        } else {
          _tmpVec.copy(this.group.position).addScaledVector(_tmpDir, 1.5);
          _tmpVec.y += 1.25;
        }
        onSkillEvent({
          kit: this.skillKit,
          slot: this.skillSlot,
          beat,
          worldOrigin: _tmpVec.clone(),
          forwardDir: _tmpDir.clone(),
          beatIndex,
        });
      };

      if (this.skillKit === 'normal_sword') {
        if (this.skillSlot === 1) {
          // Skill 1: Thrust Forward -> Majestic Upward Uppercut Lift with Electric Lightning
          const thrustPhase = p < 0.44 ? smoothEnvelope(Math.max(0, (p - 0.12) / 0.24)) * (1 - smoothEnvelope(Math.max(0, (p - 0.36) / 0.12))) : 0;
          const liftPhase = p >= 0.40 ? smoothEnvelope((p - 0.40) / 0.24) * (1 - smoothEnvelope(Math.max(0, (p - 0.72) / 0.28))) : 0;
          const lungePulse = p > 0.16 && p < 0.40 ? Math.sin(((p - 0.16) / 0.24) * Math.PI) : 0;
          targetCombatForwardSpeed = 6.2 * lungePulse;

          leftHipX = -0.45 * (thrustPhase + liftPhase * 0.7);
          rightHipX = 0.25 * thrustPhase - 0.35 * liftPhase;
          leftKneeSwing = 0.72 * (thrustPhase + liftPhase * 0.6);
          rightKneeSwing = 0.42;
          spineLeanX = 0.34 * thrustPhase - 0.18 * liftPhase;
          spineTwistY = -0.42 * thrustPhase + 0.56 * liftPhase;

          // Thrust forward -> sweep low-to-high overhead uppercut!
          rightShoulderX = -1.52 * thrustPhase - (2.35 * liftPhase);
          rightShoulderZ = 0.12 + 0.38 * liftPhase;
          rightShoulderY = 0.15 * thrustPhase - 0.42 * liftPhase;
          rightElbowX = -0.14 * thrustPhase - 0.28 * liftPhase;
          rightWristX = 0.35 * thrustPhase - 0.45 * liftPhase;

          leftShoulderX = -0.62;
          leftShoulderZ = -0.28;
          leftElbowX = -1.18;

          if (p >= 0.22 && p <= 0.48) {
            const w = Math.sin(((p - 0.22) / 0.26) * Math.PI);
            bashOpacity = w * 0.92;
            bashScale = 0.92 + w * 0.34;
            bashProgress = (p - 0.22) / 0.26;
            targetSlashLight = w * 9;
            this.rig.bashTrailMesh.position.set(0.14, 1.24, 1.35);
            this.rig.slashLight.color.setHex(0x38bdf8);
          } else if (p > 0.48 && p < 0.88) {
            const w = Math.sin(((p - 0.48) / 0.40) * Math.PI);
            slashOpacity = w * 0.96;
            slashScale = 1.25 + w * 0.28;
            slashProgress = smoothEnvelope((p - 0.48) / 0.40);
            targetSlashLight = w * 11;
            if (this.rig.slashTrailMesh.geometry !== this.slashCrescentGeo) {
              this.rig.slashTrailMesh.geometry = this.slashCrescentGeo;
            }
            this.rig.slashTrailMesh.position.set(0.18, 1.38, 0.52);
            this.rig.slashTrailMesh.rotation.set(0, Math.PI * 0.5, -0.32);
            this.rig.slashLight.color.setHex(0x7dd3fc);
          }

          if (this.skillBeatsFired === 0 && p >= 0.26) {
            this.skillBeatsFired = 1;
            emitBeat('thrust');
          }
          if (this.skillBeatsFired === 1 && p >= 0.52) {
            this.skillBeatsFired = 2;
            emitBeat('uppercut');
          }
        } else if (this.skillSlot === 2) {
          // Skill 2: Throw Shield from Left Hand + Lightning Tether Pull Back
          const throwEase = p < 0.28 ? smoothEnvelope(p / 0.28) : 1 - smoothEnvelope(Math.max(0, (p - 0.28) / 0.18));
          const holdReach = p >= 0.22 && p < 0.84 ? smoothEnvelope((p - 0.22) / 0.14) * (1 - smoothEnvelope(Math.max(0, (p - 0.72) / 0.14))) : 0;
          const yankPull = p >= 0.62 && p < 0.88 ? Math.sin(((p - 0.62) / 0.26) * Math.PI) : 0;

          pelvisYaw = -0.35 * throwEase + 0.22 * holdReach;
          spineTwistY = -0.48 * throwEase + 0.36 * holdReach - 0.26 * yankPull;
          spineLeanX = 0.14 * holdReach - 0.18 * yankPull;

          leftHipX = -0.36;
          leftKneeSwing = 0.62;
          rightHipX = 0.22;
          rightKneeSwing = 0.38;

          // Left arm whips across -> extends straight forward controlling lightning tether -> yanks back!
          leftShoulderX = -1.42 * (throwEase + holdReach) + 0.32 * yankPull;
          leftShoulderZ = -0.78 * (1 - holdReach) - 0.12 * holdReach;
          leftShoulderY = 0.52 * throwEase + 0.12 * holdReach;
          leftElbowX = -0.18 * holdReach - 0.65 * yankPull;
          leftWristX = 0.12 * holdReach;

          rightShoulderX = -0.32;
          rightShoulderZ = 0.38;
          rightElbowX = -0.78;
          targetSlashLight = holdReach * 6.5;
          this.rig.slashLight.color.setHex(0x38bdf8);

          if (this.skillBeatsFired === 0 && p >= 0.22) {
            this.skillBeatsFired = 1;
            this.shieldHiddenForThrow = true;
            this.refreshAppearanceVisibility();
            this.getLeftHandWorldPos(_tmpVec);
            emitBeat('shield_throw', 0, _tmpVec);
          }
          if (p >= 0.94 && this.shieldHiddenForThrow) {
            this.shieldHiddenForThrow = false;
            this.refreshAppearanceVisibility();
          }
        } else if (this.skillSlot === 3) {
          // Skill 3: Raise Shield Skyward -> Slam Down Calling Natural Lightning Bolts onto Monsters
          const raiseW = p < 0.45 ? smoothEnvelope(p / 0.24) : 1 - smoothEnvelope(Math.max(0, (p - 0.45) / 0.14));
          const slamW = p >= 0.44 ? smoothEnvelope((p - 0.44) / 0.16) * (1 - smoothEnvelope(Math.max(0, (p - 0.78) / 0.22))) : 0;

          leftHipX = -0.36 * (raiseW + slamW * 1.4);
          rightHipX = 0.22 * slamW;
          leftKneeSwing = 0.46 + 0.56 * slamW;
          rightKneeSwing = 0.38 + 0.38 * slamW;
          spineLeanX = -0.22 * raiseW + 0.38 * slamW;
          spineTwistY = 0.22 * raiseW - 0.28 * slamW;

          leftShoulderX = -2.42 * raiseW - 0.42 * slamW;
          leftShoulderZ = -0.35 * raiseW - 0.18 * slamW;
          leftShoulderY = 0.25 * raiseW;
          leftElbowX = -0.32 * raiseW - 0.82 * slamW;

          rightShoulderX = 0.25 * slamW - 0.22;
          rightShoulderZ = 0.42;
          rightElbowX = -0.68;

          targetSlashLight = Math.max(raiseW * 4.5, slamW * 12);
          this.rig.slashLight.color.setHex(0x7dd3fc);

          if (this.skillBeatsFired === 0 && p >= 0.08) {
            this.skillBeatsFired = 1;
            this.getLeftHandWorldPos(_tmpVec);
            emitBeat('shield_raise', 0, _tmpVec);
          }
          if (this.skillBeatsFired === 1 && p >= 0.48) {
            this.skillBeatsFired = 2;
            emitBeat('shield_slam');
          }
        } else {
          // Skill 4: Double Giant Slashes (Right -> Left) + Forward Thrust Launching Giant Energy Wave
          const s1 = p < 0.32 ? Math.sin((p / 0.32) * Math.PI) : 0;
          const s2 = p >= 0.30 && p < 0.62 ? Math.sin(((p - 0.30) / 0.32) * Math.PI) : 0;
          const thrustW = p >= 0.60 ? smoothEnvelope((p - 0.60) / 0.16) * (1 - smoothEnvelope(Math.max(0, (p - 0.84) / 0.16))) : 0;
          targetCombatForwardSpeed = 2.6 * (s1 + s2) + 5.8 * thrustW;

          leftHipX = -0.45 * (s1 + s2 + thrustW);
          rightHipX = 0.28 * (s1 + s2 + thrustW);
          leftKneeSwing = 0.72;
          rightKneeSwing = 0.42;
          spineTwistY = 0.65 * s1 - 0.68 * s2 - 0.28 * thrustW;
          spineLeanX = 0.22 * (s1 + s2) + 0.36 * thrustW;

          if (p < 0.32) {
            rightShoulderX = -1.35 * s1 - 0.45;
            rightShoulderZ = 0.88 * (1 - s1) - 0.35 * s1;
            rightShoulderY = -0.68 + 1.32 * s1;
            rightElbowX = -0.32;
          } else if (p < 0.62) {
            rightShoulderX = -1.32 * s2 - 0.45;
            rightShoulderZ = -0.42 + 1.25 * s2;
            rightShoulderY = 0.68 - 1.32 * s2;
            rightElbowX = -0.28;
          } else {
            rightShoulderX = -1.52 * thrustW;
            rightShoulderZ = 0.12;
            rightElbowX = -0.08;
            rightWristX = 0.28 * thrustW;
          }
          leftShoulderX = -0.58;
          leftShoulderZ = -0.32;
          leftElbowX = -1.16;

          if (p > 0.08 && p < 0.58) {
            const wave = s1 > 0 ? s1 : s2;
            slashOpacity = wave * 0.98;
            slashScale = 1.65 + wave * 0.45;
            slashProgress = s1 > 0 ? p / 0.32 : (p - 0.30) / 0.32;
            targetSlashLight = wave * 11;
            if (this.rig.slashTrailMesh.geometry !== this.slashCrescentGeo) {
              this.rig.slashTrailMesh.geometry = this.slashCrescentGeo;
            }
            this.rig.slashTrailMesh.position.set(0, 1.3, 0.45);
            this.rig.slashTrailMesh.rotation.set(Math.PI * 0.48, s1 > 0 ? -0.32 : 0.34, s1 > 0 ? 0.16 : -0.16);
            this.rig.slashLight.color.setHex(0xbae6fd);
          } else if (p >= 0.62 && p <= 0.94) {
            const bw = Math.sin(((p - 0.62) / 0.32) * Math.PI);
            bashOpacity = bw * 0.96;
            bashScale = 1.15 + bw * 0.4;
            bashProgress = (p - 0.62) / 0.32;
            targetSlashLight = bw * 11;
            this.rig.bashTrailMesh.position.set(0.14, 1.26, 1.4);
            this.rig.slashLight.color.setHex(0x38bdf8);
          }

          if (this.skillBeatsFired === 0 && p >= 0.16) {
            this.skillBeatsFired = 1;
            emitBeat('slash1', 1);
          }
          if (this.skillBeatsFired === 1 && p >= 0.44) {
            this.skillBeatsFired = 2;
            emitBeat('slash2', 2);
          }
          if (this.skillBeatsFired === 2 && p >= 0.72) {
            this.skillBeatsFired = 3;
            emitBeat('thrust_wave', 3);
          }
        }
      } else if (this.skillKit === 'normal_bow') {
        if (this.skillSlot === 1) {
          // Skill 1: Fire 3 Lightning Arrows Together Toward Target
          const holdAim = p < 0.76 ? smoothEnvelope(p / 0.2) : 1 - smoothEnvelope((p - 0.76) / 0.24);
          this.bowDrawAmount = p < 0.44 ? smoothEnvelope(p / 0.38) : Math.max(0, 1 - (p - 0.44) / 0.12);
          bowIkTarget = holdAim;
          bowRecoilFollow = p >= 0.44 && p < 0.74 ? Math.sin(((p - 0.44) / 0.3) * Math.PI) : 0;

          leftHipX = -0.34 * holdAim;
          rightHipX = 0.2 * holdAim;
          leftKneeSwing = 0.56 * holdAim;
          rightKneeSwing = 0.44 * holdAim;
          pelvisYaw = 0.34 * holdAim;
          spineTwistY = 0.70 * holdAim;
          bowHeadYawOverride = -(pelvisYaw * 0.4 + spineTwistY * 0.88);
          leftShoulderX = -1.50 * holdAim - this.bowAimPitch * holdAim;
          leftShoulderZ = -0.95 * holdAim;
          leftShoulderY = 0.14 * holdAim;
          leftElbowX = -0.14 * holdAim;
          targetSlashLight = holdAim * 6.5;
          this.rig.slashLight.color.setHex(0x38bdf8);

          if (this.skillBeatsFired === 0 && p >= 0.44) {
            this.skillBeatsFired = 1;
            this.group.updateMatrixWorld(true);
            this.rig.nockedArrow.updateMatrixWorld(true);
            _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
            emitBeat('triple_shot', 0, _tmpVec);
          }
        } else if (this.skillSlot === 2) {
          // Skill 2: Shoot 3 Arrows Straight Into Sky + Magic Rune Circle Above Enemy
          const holdAim = p < 0.86 ? smoothEnvelope(p / 0.16) : 1 - smoothEnvelope((p - 0.86) / 0.14);
          const localCycle = ((p * 3) % 1);
          this.bowDrawAmount = p < 0.78 ? (localCycle < 0.58 ? smoothEnvelope(localCycle / 0.58) : Math.max(0, 1 - (localCycle - 0.58) / 0.18)) : 0;
          bowIkTarget = holdAim;
          pelvisYaw = 0.34 * holdAim;
          spineTwistY = 0.70 * holdAim;
          spineLeanX = -0.26 * holdAim;
          bowHeadYawOverride = -(pelvisYaw * 0.4 + spineTwistY * 0.88);
          bowHeadPitchOverride = -0.75 * holdAim;
          // Aim bow steeply skyward (+65 deg)
          leftShoulderX = -2.28 * holdAim;
          leftShoulderZ = -0.82 * holdAim;
          leftShoulderY = 0.14 * holdAim;
          leftElbowX = -0.14 * holdAim;
          targetSlashLight = holdAim * 6.8;
          this.rig.slashLight.color.setHex(0x38bdf8);

          const shotMarks = [0.22, 0.48, 0.74];
          if (this.skillBeatsFired < shotMarks.length && p >= shotMarks[this.skillBeatsFired]) {
            const idx = this.skillBeatsFired;
            this.skillBeatsFired++;
            this.group.updateMatrixWorld(true);
            this.rig.nockedArrow.updateMatrixWorld(true);
            _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
            emitBeat('sky_shot', idx, _tmpVec, new THREE.Vector3(0, 1, 0.15));
          }
        } else if (this.skillSlot === 3) {
          // Skill 3: Leap Somersault Flip Shooting Bow Into Ground -> Ground Lightning Arrows Erupt
          const flipT = Math.min(1, p / 0.54);
          const flipEase = smoothEnvelope(flipT);
          pelvisPitchFlip = Math.PI * 2 * flipEase;
          const aimDown = p >= 0.32 && p < 0.82 ? smoothEnvelope((p - 0.32) / 0.16) : 0;
          this.bowDrawAmount = p >= 0.25 && p < 0.54 ? smoothEnvelope((p - 0.25) / 0.22) : 0;
          bowIkTarget = aimDown;

          leftHipX = -0.88 * (1 - flipT * 0.4);
          rightHipX = -0.62 * (1 - flipT * 0.4);
          leftKneeSwing = 1.48 * (1 - flipT * 0.5);
          rightKneeSwing = 1.24 * (1 - flipT * 0.5);
          pelvisYaw = 0.32 * aimDown;
          spineTwistY = 0.65 * aimDown;
          leftShoulderX = -0.62 * aimDown - 0.85 * (1 - aimDown);
          leftShoulderZ = -0.92 * aimDown;
          leftElbowX = -0.18;
          targetSlashLight = 7.5;
          this.rig.slashLight.color.setHex(0x38bdf8);

          if (this.skillBeatsFired === 0 && p >= 0.48) {
            this.skillBeatsFired = 1;
            emitBeat('somersault_ground_shot');
          }
        } else {
          // Skill 4: 720° Spinning Bow Shot Firing Arrows All Around + Radial Lightning
          const spinT = smoothEnvelope(THREE.MathUtils.clamp((p - 0.08) / 0.78, 0, 1));
          spinYawAdditive = -Math.PI * 4 * spinT;
          const holdAim = p < 0.86 ? smoothEnvelope(p / 0.14) : 1 - smoothEnvelope((p - 0.86) / 0.14);
          this.bowDrawAmount = 0.72 * holdAim;
          bowIkTarget = holdAim;

          leftHipX = -0.28 * holdAim;
          rightHipX = 0.22 * holdAim;
          leftKneeSwing = 0.52 * holdAim;
          rightKneeSwing = 0.48 * holdAim;
          pelvisYaw = 0.34 * holdAim;
          spineTwistY = 0.72 * holdAim;
          leftShoulderX = -1.48 * holdAim;
          leftShoulderZ = -0.95 * holdAim;
          leftElbowX = -0.14 * holdAim;
          targetSlashLight = holdAim * 9.5;
          this.rig.slashLight.color.setHex(0x38bdf8);

          if (this.skillBeatsFired === 0 && p >= 0.28) {
            this.skillBeatsFired = 1;
            emitBeat('spin_radial', 0);
          }
          if (this.skillBeatsFired === 1 && p >= 0.62) {
            this.skillBeatsFired = 2;
            emitBeat('spin_radial', 1);
          }
        }
      } else if (this.skillKit === 'seraph_sword') {
        if (this.skillSlot === 1) {
          // Skill 1: Twirl Both Swords Skyward (Blue+White Lightning) -> Fling Arms Wide Open Burst
          const gatherW = p < 0.48 ? smoothEnvelope(p / 0.24) : 1 - smoothEnvelope(Math.max(0, (p - 0.48) / 0.16));
          const spreadW = p >= 0.46 ? smoothEnvelope((p - 0.46) / 0.18) * (1 - smoothEnvelope(Math.max(0, (p - 0.82) / 0.18))) : 0;
          wingBurstSpread = spreadW * 1.25;
          transformAuraBoost = 0.85 * gatherW + 1.35 * spreadW;

          leftHipX = -0.42 * gatherW - 0.62 * spreadW;
          rightHipX = -0.32 * gatherW + 0.26 * spreadW;
          leftKneeSwing = 0.78 * gatherW + 1.18 * spreadW;
          rightKneeSwing = 0.68 * gatherW + 0.34 * spreadW;
          spineLeanX = 0.18 * gatherW - 0.26 * spreadW;

          const twirlAng = p * Math.PI * 6;
          leftShoulderX = -2.25 * gatherW - 0.25 * spreadW;
          leftShoulderZ = -0.22 * gatherW - 1.42 * spreadW;
          leftShoulderY = 0.2 * gatherW - 0.35 * spreadW;
          leftElbowX = -0.35 * gatherW - 0.14 * spreadW;
          leftWristY = gatherW > 0.1 ? twirlAng : 0;

          rightShoulderX = -2.25 * gatherW - 0.25 * spreadW;
          rightShoulderZ = 0.22 * gatherW + 1.42 * spreadW;
          rightShoulderY = -0.2 * gatherW + 0.35 * spreadW;
          rightElbowX = -0.35 * gatherW - 0.14 * spreadW;
          rightWristY = gatherW > 0.1 ? -twirlAng : 0;

          targetSlashLight = gatherW * 6 + spreadW * 13;
          this.rig.slashLight.color.setHex(0xe0f2fe);

          if (this.skillBeatsFired === 0 && p >= 0.14) {
            this.skillBeatsFired = 1;
            this.getLeftHandWorldPos(_tmpVec);
            emitBeat('twirl_charge', 0, _tmpVec);
          }
          if (this.skillBeatsFired === 1 && p >= 0.52) {
            this.skillBeatsFired = 2;
            emitBeat('spread_burst');
          }
        } else if (this.skillSlot === 2) {
          // Skill 2: Grand Left Slash -> Grand Right Slash with Spectacular Lightning
          const ls = p < 0.46 ? Math.sin((p / 0.46) * Math.PI) : 0;
          const rs = p >= 0.44 ? Math.sin(((p - 0.44) / 0.56) * Math.PI) : 0;
          targetCombatForwardSpeed = 3.8 * (ls + rs);

          leftHipX = -0.45 * (ls + rs);
          rightHipX = 0.3 * (ls + rs);
          leftKneeSwing = 0.72;
          rightKneeSwing = 0.45;
          spineTwistY = -0.72 * ls + 0.74 * rs;
          spineLeanX = 0.28 * (ls + rs);

          leftShoulderX = -1.38 * ls - 0.32;
          leftShoulderZ = -0.95 * (1 - ls) + 0.42 * ls;
          leftShoulderY = -0.65 + 1.45 * ls;
          leftElbowX = -0.25;

          rightShoulderX = -1.42 * rs - 0.32;
          rightShoulderZ = 0.95 * (1 - rs) - 0.42 * rs;
          rightShoulderY = 0.65 - 1.45 * rs;
          rightElbowX = -0.25;

          if (ls > 0.08) {
            leftSlashOpacity = ls * 0.98;
            leftSlashScale = 1.55 + ls * 0.35;
            leftSlashProgress = p / 0.46;
            if (this.rig.leftSlashTrailMesh.geometry !== this.slashCrescentGeo) {
              this.rig.leftSlashTrailMesh.geometry = this.slashCrescentGeo;
            }
            this.rig.leftSlashTrailMesh.position.set(0, 1.32, 0.42);
            this.rig.leftSlashTrailMesh.rotation.set(Math.PI * 0.48, 0.36, -0.18);
          }
          if (rs > 0.08) {
            slashOpacity = rs * 0.98;
            slashScale = 1.62 + rs * 0.38;
            slashProgress = (p - 0.44) / 0.56;
            if (this.rig.slashTrailMesh.geometry !== this.slashCrescentGeo) {
              this.rig.slashTrailMesh.geometry = this.slashCrescentGeo;
            }
            this.rig.slashTrailMesh.position.set(0, 1.32, 0.42);
            this.rig.slashTrailMesh.rotation.set(Math.PI * 0.48, -0.36, 0.18);
          }
          targetSlashLight = Math.max(ls, rs) * 11.5;
          this.rig.slashLight.color.setHex(0x7dd3fc);

          if (this.skillBeatsFired === 0 && p >= 0.22) {
            this.skillBeatsFired = 1;
            emitBeat('left_slash');
          }
          if (this.skillBeatsFired === 1 && p >= 0.66) {
            this.skillBeatsFired = 2;
            emitBeat('right_slash');
          }
        } else if (this.skillSlot === 3) {
          // Skill 3: Left Slash -> Leap Up & Flip -> Plunge Both Swords Straight Into Earth
          if (p < 0.28) {
            const ls = Math.sin((p / 0.28) * Math.PI);
            targetCombatForwardSpeed = 3.2 * ls;
            spineTwistY = -0.68 * ls;
            leftShoulderX = -1.38 * ls;
            leftShoulderZ = -0.78 + 1.15 * ls;
            leftElbowX = -0.25;
            leftSlashOpacity = ls * 0.95;
            leftSlashScale = 1.45;
            leftSlashProgress = p / 0.28;
            if (this.skillBeatsFired === 0 && p >= 0.14) {
              this.skillBeatsFired = 1;
              emitBeat('left_cleave');
            }
          } else {
            if (this.skillBeatsFired === 1) {
              this.skillBeatsFired = 2;
              this.pendingSkillJumpVel = 11.2;
              emitBeat('dual_plunge_jump');
            }
            const airT = THREE.MathUtils.clamp((p - 0.28) / 0.46, 0, 1);
            const flipEase = smoothEnvelope(airT);
            const diveEase = smoothEnvelope(THREE.MathUtils.clamp((p - 0.56) / 0.22, 0, 1));
            pelvisPitchFlip = Math.PI * 2 * flipEase;
            targetCombatForwardSpeed = 4.2 * (1 - diveEase * 0.5);

            leftHipX = THREE.MathUtils.lerp(-1.2, -0.78, diveEase);
            rightHipX = THREE.MathUtils.lerp(-1.1, 0.32, diveEase);
            leftKneeSwing = THREE.MathUtils.lerp(1.88, 1.45, diveEase);
            rightKneeSwing = THREE.MathUtils.lerp(1.82, 1.45, diveEase);
            spineLeanX = 0.45;

            leftShoulderX = THREE.MathUtils.lerp(-1.85, -1.04, diveEase);
            leftShoulderZ = -0.14;
            leftElbowX = THREE.MathUtils.lerp(-1.2, -0.12, diveEase);
            leftWristX = THREE.MathUtils.lerp(-0.2, 1.34, diveEase);

            rightShoulderX = THREE.MathUtils.lerp(-1.85, -1.04, diveEase);
            rightShoulderZ = 0.14;
            rightElbowX = THREE.MathUtils.lerp(-1.2, -0.12, diveEase);
            rightWristX = THREE.MathUtils.lerp(-0.2, 1.34, diveEase);
            if (p >= 0.78) {
              customPelvisYOverride = 0.56;
            }
            targetSlashLight = 11.5;
            this.rig.slashLight.color.setHex(0x7dd3fc);

            if (this.skillBeatsFired === 2 && p >= 0.80) {
              this.skillBeatsFired = 3;
              emitBeat('dual_plunge_slam');
            }
          }
        } else {
          // Skill 4: 5 Light-Speed Alternating Flashes + Beat 5 Colossal Divine God-Sword Drop!
          if (p < 0.66) {
            const sub = (p / 0.66) * 5;
            const idx = Math.min(4, Math.floor(sub));
            const lt = sub - idx;
            const wave = Math.sin(lt * Math.PI);
            const isLeft = idx % 2 === 1;
            targetCombatForwardSpeed = 4.5 * wave;
            spineTwistY = (isLeft ? -0.78 : 0.78) * wave;
            spineLeanX = 0.34 * wave;
            leftShoulderX = isLeft ? -1.45 * wave - 0.3 : -0.45;
            leftShoulderZ = isLeft ? -0.9 + 1.35 * wave : -0.45;
            rightShoulderX = !isLeft ? -1.45 * wave - 0.3 : -0.45;
            rightShoulderZ = !isLeft ? 0.9 - 1.35 * wave : 0.45;
            leftElbowX = -0.22;
            rightElbowX = -0.22;

            if (isLeft) {
              leftSlashOpacity = wave * 0.96;
              leftSlashScale = 1.48;
              leftSlashProgress = lt;
            } else {
              slashOpacity = wave * 0.96;
              slashScale = 1.48;
              slashProgress = lt;
            }
            targetSlashLight = wave * 11;
            this.rig.slashLight.color.setHex(0xe0f2fe);

            const beatTimes = [0.08, 0.21, 0.34, 0.47, 0.60];
            while (this.skillBeatsFired < beatTimes.length && p >= beatTimes[this.skillBeatsFired]) {
              const bIdx = this.skillBeatsFired;
              this.skillBeatsFired++;
              emitBeat(bIdx === 4 ? 'god_sword' : 'light_slash', bIdx);
            }
          } else {
            // Heroic Finishing Command Pose as Colossal God-Sword Falls!
            const finW = smoothEnvelope((p - 0.66) / 0.16) * (1 - smoothEnvelope(Math.max(0, (p - 0.88) / 0.12)));
            wingBurstSpread = finW * 1.15;
            transformAuraBoost = finW * 1.4;
            leftShoulderX = -1.65 * finW;
            leftShoulderZ = -0.82 * finW;
            rightShoulderX = -1.65 * finW;
            rightShoulderZ = 0.82 * finW;
            spineLeanX = -0.18 * finW;
            targetSlashLight = finW * 12;
          }
        }
      } else {
        // seraph_bow
        if (this.skillSlot === 1) {
          // Skill 1: Giant Forward Lightning Arrow + Giant Avian Wing Energy Projection
          const holdAim = p < 0.78 ? smoothEnvelope(p / 0.22) : 1 - smoothEnvelope((p - 0.78) / 0.22);
          this.bowDrawAmount = p < 0.46 ? smoothEnvelope(p / 0.40) : Math.max(0, 1 - (p - 0.46) / 0.1);
          bowIkTarget = holdAim;
          wingBurstSpread = p >= 0.42 ? Math.sin(((p - 0.42) / 0.58) * Math.PI) * 1.35 : 0;
          bowRecoilFollow = p >= 0.46 && p < 0.76 ? Math.sin(((p - 0.46) / 0.3) * Math.PI) : 0;

          pelvisYaw = 0.34 * holdAim;
          spineTwistY = 0.70 * holdAim;
          bowHeadYawOverride = -(pelvisYaw * 0.4 + spineTwistY * 0.88);
          leftShoulderX = -1.50 * holdAim - this.bowAimPitch * holdAim;
          leftShoulderZ = -0.95 * holdAim;
          leftElbowX = -0.14 * holdAim;
          targetSlashLight = holdAim * 9.5;
          this.rig.slashLight.color.setHex(0x7dd3fc);

          if (this.skillBeatsFired === 0 && p >= 0.46) {
            this.skillBeatsFired = 1;
            this.group.updateMatrixWorld(true);
            this.rig.nockedArrow.updateMatrixWorld(true);
            _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
            emitBeat('wing_shot', 0, _tmpVec);
          }
        } else if (this.skillSlot === 2) {
          // Skill 2: Shoot 1 Sky Arrow -> Colossal Celestial Arrow Drops From Heaven
          const holdAim = p < 0.74 ? smoothEnvelope(p / 0.18) : 1 - smoothEnvelope((p - 0.74) / 0.26);
          this.bowDrawAmount = p < 0.34 ? smoothEnvelope(p / 0.28) : 0;
          bowIkTarget = p < 0.56 ? holdAim : 0;
          pelvisYaw = 0.34 * holdAim;
          spineTwistY = 0.70 * holdAim;
          spineLeanX = -0.28 * holdAim;
          bowHeadYawOverride = -(pelvisYaw * 0.4 + spineTwistY * 0.88);
          bowHeadPitchOverride = -0.78 * holdAim;
          leftShoulderX = -2.35 * holdAim;
          leftShoulderZ = -0.82 * holdAim;
          leftElbowX = -0.14 * holdAim;
          targetSlashLight = holdAim * 9;
          this.rig.slashLight.color.setHex(0x38bdf8);

          if (this.skillBeatsFired === 0 && p >= 0.34) {
            this.skillBeatsFired = 1;
            this.group.updateMatrixWorld(true);
            this.rig.nockedArrow.updateMatrixWorld(true);
            _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
            emitBeat('sky_giant_shot', 0, _tmpVec, new THREE.Vector3(0, 1, 0.12));
          }
        } else if (this.skillSlot === 3) {
          // Skill 3: 3-Shot Sequence -> 1: Normal Shot, 2: 360° Spin Shot, 3: Leap-Backward Shot
          bowIkTarget = 1.0;
          pelvisYaw = 0.34;
          spineTwistY = 0.70;
          bowHeadYawOverride = -(pelvisYaw * 0.4 + spineTwistY * 0.88);
          leftShoulderX = -1.50 - this.bowAimPitch;
          leftShoulderZ = -0.95;
          leftElbowX = -0.14;
          targetSlashLight = 9.0;
          this.rig.slashLight.color.setHex(0x7dd3fc);

          if (p < 0.30) {
            // Shot 1: Crisp Normal
            this.bowDrawAmount = p < 0.18 ? smoothEnvelope(p / 0.18) : 0;
            if (this.skillBeatsFired === 0 && p >= 0.18) {
              this.skillBeatsFired = 1;
              this.group.updateMatrixWorld(true);
              this.rig.nockedArrow.updateMatrixWorld(true);
              _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
              emitBeat('step_shot', 1, _tmpVec);
            }
          } else if (p < 0.64) {
            // Shot 2: 360° Spin Shot
            const st = (p - 0.30) / 0.34;
            spinYawAdditive = -Math.PI * 2 * smoothEnvelope(st);
            this.bowDrawAmount = st < 0.58 ? smoothEnvelope(st / 0.58) : 0;
            if (this.skillBeatsFired === 1 && st >= 0.58) {
              this.skillBeatsFired = 2;
              this.group.updateMatrixWorld(true);
              this.rig.nockedArrow.updateMatrixWorld(true);
              _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
              emitBeat('step_shot', 2, _tmpVec);
            }
          } else {
            // Shot 3: Leap Backward & Fire!
            const bt = (p - 0.64) / 0.36;
            const hop = Math.sin(bt * Math.PI);
            targetCombatForwardSpeed = -8.4 * hop; // Negative = backward acrobatic leap!
            spineLeanX = -0.22 * hop;
            leftHipX = -0.58 * hop;
            leftKneeSwing = 1.05 * hop;
            this.bowDrawAmount = bt < 0.55 ? smoothEnvelope(bt / 0.55) : 0;
            if (this.skillBeatsFired === 2 && bt >= 0.55) {
              this.skillBeatsFired = 3;
              this.group.updateMatrixWorld(true);
              this.rig.nockedArrow.updateMatrixWorld(true);
              _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
              emitBeat('step_shot', 3, _tmpVec);
            }
          }
        } else {
          // Skill 4: Stand & Raise Bow/Hands Skyward (with Hand Lightning Effect) -> Ground+Sky Rune Lightning Cage Compress
          const raiseW = p < 0.14 ? smoothEnvelope(p / 0.14) : p > 0.88 ? 1 - smoothEnvelope((p - 0.88) / 0.12) : 1;
          bowIkTarget = 0;
          this.bowDrawAmount = 0;
          wingBurstSpread = raiseW * 0.95;
          transformAuraBoost = raiseW * 1.45;
          targetSlashLight = raiseW * 11.5;
          this.rig.slashLight.color.setHex(0x7dd3fc);

          // Stand upright proudly on the ground/hover
          leftHipX = -0.18 * raiseW;
          rightHipX = 0.12 * raiseW;
          leftKneeSwing = 0.28 * raiseW;
          rightKneeSwing = 0.24 * raiseW;
          spineLeanX = -0.16 * raiseW;
          bowHeadPitchOverride = -0.35 * raiseW;

          // Raise both arms & divine bow triumphantly high skyward!
          leftShoulderX = -2.68 * raiseW;
          leftShoulderZ = -0.34 * raiseW;
          leftElbowX = -0.18 * raiseW;
          rightShoulderX = -2.58 * raiseW;
          rightShoulderZ = 0.36 * raiseW;
          rightElbowX = -0.24 * raiseW;

          if (this.skillBeatsFired === 0 && p >= 0.06) {
            this.skillBeatsFired = 1;
            emitBeat('cage_cast');
          }
        }
      }

      if (p >= 1) {
        this.skillActive = false;
        this.shieldHiddenForThrow = false;
        this.refreshAppearanceVisibility();
      }
    } else if (this.skillSlamHoldTimer > 0) {
      // Brief heroic dual-sword ground kneel hold after Seraph Sword Skill 3 lands
      const w = smoothEnvelope(Math.min(1, (this.skillSlamHoldTimer / 0.36) * 1.4));
      leftHipX = THREE.MathUtils.lerp(leftHipX, -0.88, w);
      rightHipX = THREE.MathUtils.lerp(rightHipX, 0.36, w);
      leftKneeSwing = THREE.MathUtils.lerp(leftKneeSwing, 1.5, w);
      rightKneeSwing = THREE.MathUtils.lerp(rightKneeSwing, 1.54, w);
      spineLeanX = THREE.MathUtils.lerp(spineLeanX, 0.46, w);
      leftShoulderX = THREE.MathUtils.lerp(leftShoulderX, -1.04, w);
      rightShoulderX = THREE.MathUtils.lerp(rightShoulderX, -1.04, w);
      leftElbowX = THREE.MathUtils.lerp(leftElbowX, -0.12, w);
      rightElbowX = THREE.MathUtils.lerp(rightElbowX, -0.12, w);
      leftWristX = THREE.MathUtils.lerp(leftWristX, 1.34, w);
      rightWristX = THREE.MathUtils.lerp(rightWristX, 1.34, w);
      customPelvisYOverride = THREE.MathUtils.lerp(0.92, 0.54, w);
    }

    // Compute grounded crouch height in idle/combat while preserving tall athletic stride height in walk/run & air
    const hLeft = (0.42 * Math.cos(leftHipX) + 0.405 * Math.cos(leftHipX + leftKneeSwing)) * Math.cos(leftHipZ);
    const hRight = (0.42 * Math.cos(rightHipX) + 0.405 * Math.cos(rightHipX + rightKneeSwing)) * Math.cos(rightHipZ);
    const stancePelvisY = 0.114 + (0.72 * Math.min(hLeft, hRight) + 0.28 * Math.max(hLeft, hRight)) + breathBob;
    const locoPelvisY = 0.935 - runW * 0.045 + bounce * (1 - this.airWeight);
    const stanceWeight = Math.max(idleW, this.combatStanceWeight);
    let targetPelvisY = THREE.MathUtils.lerp(locoPelvisY, stancePelvisY, stanceWeight);
    if (this.airWeight > 0.02 && !this.plungeActive) {
      targetPelvisY = THREE.MathUtils.lerp(targetPelvisY, 0.95, this.airWeight);
    }
    if (customPelvisYOverride !== null) {
      targetPelvisY = customPelvisYOverride;
    }
    targetPelvisY += hoverLift;

    this.slashPulse = THREE.MathUtils.damp(this.slashPulse, targetSlashPulse, 15, dt);
    this.combatForwardSpeed = THREE.MathUtils.damp(this.combatForwardSpeed, targetCombatForwardSpeed, 17, dt);
    this.slideForwardSpeed = THREE.MathUtils.damp(this.slideForwardSpeed, targetSlideForwardSpeed, 22, dt);

    // Apply Smooth Lower-Body, Grounded Ankle Roll & Pelvis Damping
    this.rig.leftHip.rotation.x = THREE.MathUtils.damp(this.rig.leftHip.rotation.x, leftHipX, 15, dt);
    this.rig.rightHip.rotation.x = THREE.MathUtils.damp(this.rig.rightHip.rotation.x, rightHipX, 15, dt);
    this.rig.leftHip.rotation.z = THREE.MathUtils.damp(this.rig.leftHip.rotation.z, leftHipZ, 14, dt);
    this.rig.rightHip.rotation.z = THREE.MathUtils.damp(this.rig.rightHip.rotation.z, rightHipZ, 14, dt);
    this.rig.leftHip.rotation.y = THREE.MathUtils.damp(this.rig.leftHip.rotation.y, leftHipY, 14, dt);
    this.rig.rightHip.rotation.y = THREE.MathUtils.damp(this.rig.rightHip.rotation.y, rightHipY, 14, dt);

    this.rig.leftKnee.rotation.x = THREE.MathUtils.damp(this.rig.leftKnee.rotation.x, leftKneeSwing, 15, dt);
    this.rig.rightKnee.rotation.x = THREE.MathUtils.damp(this.rig.rightKnee.rotation.x, rightKneeSwing, 15, dt);

    this.rig.leftAnkle.rotation.x = THREE.MathUtils.damp(this.rig.leftAnkle.rotation.x, leftAnkleX, 14, dt);
    this.rig.rightAnkle.rotation.x = THREE.MathUtils.damp(this.rig.rightAnkle.rotation.x, rightAnkleX, 14, dt);
    this.rig.leftAnkle.rotation.z = THREE.MathUtils.damp(this.rig.leftAnkle.rotation.z, -leftHipZ * 0.94, 14, dt);
    this.rig.rightAnkle.rotation.z = THREE.MathUtils.damp(this.rig.rightAnkle.rotation.z, -rightHipZ * 0.94, 14, dt);

    this.rig.leftTasset.rotation.z = THREE.MathUtils.damp(
      this.rig.leftTasset.rotation.z,
      -0.06 + leftHipZ * 0.85 - Math.max(0, -leftHipX) * 0.35,
      12,
      dt,
    );
    this.rig.rightTasset.rotation.z = THREE.MathUtils.damp(
      this.rig.rightTasset.rotation.z,
      0.06 + rightHipZ * 0.85 + Math.max(0, -rightHipX) * 0.35,
      12,
      dt,
    );

    this.rig.pelvis.position.x = THREE.MathUtils.damp(this.rig.pelvis.position.x, targetPelvisX, 12, dt);
    this.rig.pelvis.position.y = THREE.MathUtils.damp(this.rig.pelvis.position.y, targetPelvisY, 15, dt);
    this.pelvisGaitYaw = THREE.MathUtils.damp(this.pelvisGaitYaw, pelvisYaw, 13, dt);
    this.rig.pelvis.rotation.x = pelvisPitchFlip;
    this.rig.pelvis.rotation.y = this.pelvisGaitYaw + spinYawAdditive;
    this.rig.pelvis.rotation.z = THREE.MathUtils.damp(this.rig.pelvis.rotation.z, pelvisRoll, 12, dt);

    // Apply Smooth Exponential Damping to Spine, Neck, Head, Arms & Wrists
    this.rig.waist.rotation.x = THREE.MathUtils.damp(this.rig.waist.rotation.x, spineLeanX * 0.48, 14, dt);
    this.rig.waist.rotation.y = THREE.MathUtils.damp(this.rig.waist.rotation.y, spineTwistY * 0.45, 15, dt);
    this.rig.waist.rotation.z = THREE.MathUtils.damp(this.rig.waist.rotation.z, spineSideZ * 0.45, 13, dt);

    this.rig.chest.rotation.x = THREE.MathUtils.damp(this.rig.chest.rotation.x, spineLeanX * 0.52, 14, dt);
    this.rig.chest.rotation.y = THREE.MathUtils.damp(this.rig.chest.rotation.y, spineTwistY * 0.55, 15, dt);
    this.rig.chest.rotation.z = THREE.MathUtils.damp(this.rig.chest.rotation.z, spineSideZ * 0.55, 13, dt);

    const breathScale = 1 + Math.sin(this.idleTime * 2.0) * 0.012;
    this.rig.chest.scale.set(breathScale, 1, breathScale);

    // Split neck + head turn smoothly so head looks straight along sightline without neck kinks
    const totalLookPitch =
      bowHeadPitchOverride !== null
        ? bowHeadPitchOverride
        : -spineLeanX * 0.68 + Math.sin(this.idleTime * 1.35) * 0.02 * idleW;
    const totalLookYaw = bowHeadYawOverride !== null ? bowHeadYawOverride : -spineTwistY * 0.62;
    this.rig.neck.rotation.x = THREE.MathUtils.damp(this.rig.neck.rotation.x, totalLookPitch * 0.35, 14, dt);
    this.rig.neck.rotation.y = THREE.MathUtils.damp(this.rig.neck.rotation.y, totalLookYaw * 0.38, 15, dt);
    this.rig.head.rotation.x = THREE.MathUtils.damp(this.rig.head.rotation.x, totalLookPitch * 0.65, 14, dt);
    this.rig.head.rotation.y = THREE.MathUtils.damp(this.rig.head.rotation.y, totalLookYaw * 0.62, 15, dt);

    this.rig.leftShoulder.rotation.x = THREE.MathUtils.damp(this.rig.leftShoulder.rotation.x, leftShoulderX, 16, dt);
    this.rig.leftShoulder.rotation.z = THREE.MathUtils.damp(this.rig.leftShoulder.rotation.z, leftShoulderZ, 16, dt);
    this.rig.leftShoulder.rotation.y = THREE.MathUtils.damp(this.rig.leftShoulder.rotation.y, leftShoulderY, 16, dt);
    this.rig.leftElbow.rotation.x = THREE.MathUtils.damp(this.rig.leftElbow.rotation.x, leftElbowX, 17, dt);
    this.rig.leftWrist.rotation.x = THREE.MathUtils.damp(this.rig.leftWrist.rotation.x, leftWristX, 16, dt);
    this.rig.leftWrist.rotation.y = THREE.MathUtils.damp(this.rig.leftWrist.rotation.y, leftWristY, 16, dt);
    this.rig.leftWrist.rotation.z = THREE.MathUtils.damp(this.rig.leftWrist.rotation.z, leftWristZ, 16, dt);

    // Update dynamic Bowstring vertices & Nocked Arrow position BEFORE right-hand IK & release transform
    if (!this.attackActive && !this.airVolleyActive && !this.skillActive) {
      this.bowDrawAmount = THREE.MathUtils.damp(this.bowDrawAmount, 0, 20, dt);
    }
    this.bowIkWeight = THREE.MathUtils.damp(this.bowIkWeight, bowIkTarget, 15, dt);

    if (isBow) {
      const pullZ = -0.25 - this.bowDrawAmount * 0.36;
      _strNock.set(0, 0, pullZ);
      const arrowVisible =
        this.skillActive
          ? bowIkTarget > 0.1 && this.bowDrawAmount > 0.05
          : this.airVolleyActive
            ? this.volleyHideArrowTimer <= 0 && this.airVolleyElapsed < 0.80
            : !this.attackActive || !this.attackImpactFired || this.attackProgress > 0.84;
      this.rig.nockedArrow.visible = arrowVisible;
      this.rig.nockedArrow.scale.setScalar(nockArrowScale);
      this.rig.nockedArrow.position.set(0.024, 0.02, pullZ);

      const updateStringHalf = (seg: THREE.Mesh, endPt: THREE.Vector3) => {
        _strDiff.subVectors(endPt, _strNock);
        const len = Math.max(0.05, _strDiff.length());
        seg.position.copy(_strNock).addScaledVector(_strDiff, 0.5);
        seg.scale.set(1, len, 1);
        _strDiff.divideScalar(len);
        seg.quaternion.setFromUnitVectors(_yAxis, _strDiff);
      };
      updateStringHalf(this.rig.bowStringTop, _strTop);
      updateStringHalf(this.rig.bowStringBottom, _strBot);
    }

    // Solve 2-Bone Right Arm IK so drawing hand anchors cleanly at cheek/jawline & recoils naturally
    if (isBow && this.bowIkWeight > 0.01) {
      this.rig.chest.updateMatrixWorld(true);
      _ikTarget.copy(_strNock);
      this.rig.bowGroup.localToWorld(_ikTarget);
      this.rig.chest.worldToLocal(_ikTarget);
      _ikTarget.x += 0.014;
      _ikTarget.y -= 0.008;

      if (bowRecoilFollow > 0.005) {
        _ikTarget.x += 0.065 * bowRecoilFollow;
        _ikTarget.y += 0.035 * bowRecoilFollow;
        _ikTarget.z -= 0.12 * bowRecoilFollow;
      }

      const S = this.rig.rightShoulder.position;
      _ikU.subVectors(_ikTarget, S);
      const rawDist = _ikU.length();
      const L1 = 0.275;
      const L2 = 0.285;
      const dist = THREE.MathUtils.clamp(rawDist, 0.14, L1 + L2 - 0.02);
      if (rawDist > 0.0001) {
        _ikU.divideScalar(rawDist);
      } else {
        _ikU.set(0, 0, 1);
      }

      // Elevated outward-back elbow pole vector for natural archer draw posture
      _ikPole.set(0.82, 0.38, -0.44).normalize();
      _ikN.copy(_ikPole).addScaledVector(_ikU, -_ikPole.dot(_ikU));
      if (_ikN.lengthSq() < 0.0001) {
        _ikN.set(0, 1, 0);
      } else {
        _ikN.normalize();
      }

      const a = THREE.MathUtils.clamp((L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), -L1 * 0.96, L1 * 0.96);
      const h = Math.sqrt(Math.max(0.0001, L1 * L1 - a * a));
      _ikElbow.copy(S).addScaledVector(_ikU, a).addScaledVector(_ikN, h);

      _ikDirUpper.subVectors(_ikElbow, S).normalize();
      _ikDirFore.subVectors(_ikElbow, S).negate().addScaledVector(_ikU, dist).normalize();

      _ikX.crossVectors(_ikDirFore, _ikDirUpper);
      if (_ikX.lengthSq() < 0.0001) {
        _ikX.set(0, 1, 0);
      } else {
        _ikX.normalize();
      }
      _ikY.copy(_ikDirUpper).negate();
      _ikZ.crossVectors(_ikX, _ikY).normalize();
      _ikMat.makeBasis(_ikX, _ikY, _ikZ);
      _ikQuat.setFromRotationMatrix(_ikMat);

      const elbowBend = Math.acos(THREE.MathUtils.clamp(_ikDirUpper.dot(_ikDirFore), -1, 1));
      _tmpEuler.set(rightShoulderX, rightShoulderY, rightShoulderZ, 'XYZ');
      _baseRightQuat.setFromEuler(_tmpEuler);
      _baseRightQuat.slerp(_ikQuat, this.bowIkWeight);

      const slerpAlpha = 1 - Math.exp(-22 * dt);
      this.rig.rightShoulder.quaternion.slerp(_baseRightQuat, slerpAlpha);
      const targetElbow = THREE.MathUtils.lerp(rightElbowX, -elbowBend, this.bowIkWeight);
      this.rig.rightElbow.rotation.x = THREE.MathUtils.damp(this.rig.rightElbow.rotation.x, targetElbow, 22, dt);
      this.rig.rightWrist.rotation.x = THREE.MathUtils.damp(this.rig.rightWrist.rotation.x, 0, 18, dt);
      this.rig.rightWrist.rotation.y = THREE.MathUtils.damp(this.rig.rightWrist.rotation.y, -0.32 * this.bowIkWeight, 18, dt);
      this.rig.rightWrist.rotation.z = THREE.MathUtils.damp(this.rig.rightWrist.rotation.z, -0.18 * this.bowIkWeight, 18, dt);
    } else {
      this.rig.rightShoulder.rotation.x = THREE.MathUtils.damp(this.rig.rightShoulder.rotation.x, rightShoulderX, 17, dt);
      this.rig.rightShoulder.rotation.z = THREE.MathUtils.damp(this.rig.rightShoulder.rotation.z, rightShoulderZ, 16, dt);
      this.rig.rightShoulder.rotation.y = THREE.MathUtils.damp(this.rig.rightShoulder.rotation.y, rightShoulderY, 16, dt);
      this.rig.rightElbow.rotation.x = THREE.MathUtils.damp(this.rig.rightElbow.rotation.x, rightElbowX, 18, dt);
      this.rig.rightWrist.rotation.x = THREE.MathUtils.damp(this.rig.rightWrist.rotation.x, rightWristX, 17, dt);
      this.rig.rightWrist.rotation.y = THREE.MathUtils.damp(this.rig.rightWrist.rotation.y, rightWristY, 17, dt);
      this.rig.rightWrist.rotation.z = THREE.MathUtils.damp(this.rig.rightWrist.rotation.z, rightWristZ, 17, dt);
    }

    // Trigger attack impact / arrow release AFTER updated bow & hand poses are applied!
    if (this.attackActive) {
      const p = Math.min(this.attackProgress, 1);
      const impactTime = isBow ? 0.54 : this.comboStep === 2 ? 0.40 : this.comboStep === 3 ? 0.39 : 0.36;
      if (p >= impactTime && !this.attackImpactFired) {
        this.attackImpactFired = true;
        if (onAttackImpact) {
          this.group.updateMatrixWorld(true);
          if (isBow) {
            this.rig.nockedArrow.updateMatrixWorld(true);
            _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
            _nockWorldMat.copy(this.rig.nockedArrow.matrixWorld);
            _nockWorldQuat.setFromRotationMatrix(_nockWorldMat);
            _tmpDir.set(0, 0, 1).applyQuaternion(_nockWorldQuat).normalize();
            this.rig.nockedArrow.visible = false;
          } else {
            _tmpDir.set(0, 0, 1).applyQuaternion(this.group.quaternion).normalize();
            const reachForward = this.comboStep === 3 ? 1.85 : this.comboStep === 2 ? 0.55 : 1.48;
            _tmpVec.copy(this.group.position).addScaledVector(_tmpDir, this.armorEquipped || this.transformed ? reachForward : 1.08);
            _tmpVec.y += 1.25;
          }
          onAttackImpact({
            worldOrigin: _tmpVec.clone(),
            forwardDir: _tmpDir.clone(),
            comboStep: this.comboStep,
            isShieldBash: !isBow && (this.armorEquipped || this.transformed) && this.comboStep === 3,
            weapon: this.weaponMode,
          });
        }
      }

      if (p >= 1) {
        this.attackActive = false;
        this.attackCooldown = 0.04;
        if (this.queuedAttack) {
          this.startAttack();
        }
      }
    }

    // Trigger 3 downward arrows during Bow Mid-Air Hover Volley
    if (this.airVolleyActive && isBow && onAttackImpact) {
      const shotTimes = [0.26, 0.50, 0.74];
      if (
        this.airVolleyShotsFired < shotTimes.length &&
        this.airVolleyElapsed >= shotTimes[this.airVolleyShotsFired]
      ) {
        const shotIdx = this.airVolleyShotsFired;
        this.airVolleyShotsFired += 1;
        this.volleyHideArrowTimer = 0.06;

        this.group.updateMatrixWorld(true);
        this.rig.nockedArrow.updateMatrixWorld(true);
        _tmpVec.set(0, 0, 0.38).applyMatrix4(this.rig.nockedArrow.matrixWorld);
        _nockWorldMat.copy(this.rig.nockedArrow.matrixWorld);
        _nockWorldQuat.setFromRotationMatrix(_nockWorldMat);
        _tmpDir.set(0, 0, 1).applyQuaternion(_nockWorldQuat).normalize();
        this.rig.nockedArrow.visible = false;

        onAttackImpact({
          worldOrigin: _tmpVec.clone(),
          forwardDir: _tmpDir.clone(),
          comboStep: shotIdx + 1,
          isShieldBash: false,
          weapon: 'bow',
          isAerialVolley: true,
          volleyShotIndex: shotIdx,
        });
      }
    }

    // Finger grip curl
    this.leftFistCurl = THREE.MathUtils.damp(this.leftFistCurl, targetLeftFist, 15, dt);
    this.rightFistCurl = THREE.MathUtils.damp(this.rightFistCurl, targetRightFist, 15, dt);
    this.rig.leftFingers.rotation.z = this.leftFistCurl * 1.45;
    this.rig.rightFingers.rotation.z = -this.rightFistCurl * 1.45;
    this.rig.leftThumb.rotation.z = this.leftFistCurl * 0.78;
    this.rig.rightThumb.rotation.z = -this.rightFistCurl * 0.78;

    // =========================================================================
    // 4. DYNAMIC FLOWING CAPE CLOTH SIMULATION
    // =========================================================================
    const airCapeLift = this.airWeight * 0.48 + (this.slideActive ? 0.36 : 0) + (this.plungeActive ? 0.42 : 0);
    const speedLift =
      walkW * 0.18 +
      runW * 0.46 +
      targetSlashPulse * 0.28 +
      airCapeLift +
      Math.min((targetCombatForwardSpeed + targetSlideForwardSpeed) * 0.06, 0.45);
    const flutter = Math.sin(this.idleTime * (2.6 + runW * 6.5 + this.airWeight * 5.0)) * (0.04 + runW * 0.08 + this.airWeight * 0.06);
    const flutter2 = Math.cos(this.idleTime * (3.1 + runW * 7.2 + this.airWeight * 5.5) - 0.8) * (0.05 + runW * 0.11 + this.airWeight * 0.08);

    this.rig.capeUpper.rotation.x = THREE.MathUtils.damp(
      this.rig.capeUpper.rotation.x,
      0.08 + speedLift + flutter * 0.5,
      9,
      dt,
    );
    this.rig.capeUpper.rotation.z = THREE.MathUtils.damp(
      this.rig.capeUpper.rotation.z,
      this.smoothedYawRate * 0.09 + ((this.comboStep === 2 && this.attackActive) || this.plungeActive ? 0.35 : 0),
      8,
      dt,
    );
    this.rig.capeMid.rotation.x = THREE.MathUtils.damp(
      this.rig.capeMid.rotation.x,
      0.06 + speedLift * 0.55 + flutter,
      8,
      dt,
    );
    this.rig.capeLower.rotation.x = THREE.MathUtils.damp(
      this.rig.capeLower.rotation.x,
      0.04 + speedLift * 0.35 + flutter2,
      7,
      dt,
    );

    // Fluid Combat Slash, Left Dual-Slash, Thrust Shockwave Cone & Dynamic Lighting Uniforms
    const slashMat = this.rig.slashTrailMesh.material as THREE.ShaderMaterial;
    slashMat.uniforms.uOpacity.value = slashOpacity;
    slashMat.uniforms.uProgress.value = slashProgress;
    slashMat.uniforms.uTime.value = this.idleTime;
    this.rig.slashTrailMesh.visible = slashOpacity > 0.004;
    this.rig.slashTrailMesh.scale.setScalar(slashScale);

    const leftSlashMat = this.rig.leftSlashTrailMesh.material as THREE.ShaderMaterial;
    leftSlashMat.uniforms.uOpacity.value = leftSlashOpacity;
    leftSlashMat.uniforms.uProgress.value = leftSlashProgress;
    leftSlashMat.uniforms.uTime.value = this.idleTime;
    this.rig.leftSlashTrailMesh.visible = leftSlashOpacity > 0.004;
    this.rig.leftSlashTrailMesh.scale.setScalar(leftSlashScale);

    const bashMat = this.rig.bashTrailMesh.material as THREE.ShaderMaterial;
    bashMat.uniforms.uOpacity.value = bashOpacity;
    bashMat.uniforms.uProgress.value = bashProgress;
    bashMat.uniforms.uTime.value = this.idleTime;
    this.rig.bashTrailMesh.visible = bashOpacity > 0.004;
    this.rig.bashTrailMesh.scale.setScalar(bashScale);

    this.slashLightIntensity = THREE.MathUtils.damp(
      this.slashLightIntensity,
      targetSlashLight,
      targetSlashLight > this.slashLightIntensity ? 28 : 14,
      dt,
    );
    this.rig.slashLight.intensity = this.slashLightIntensity;

    // =========================================================================
    // 5. SILKY MULTI-AXIS SERAPHIC WING WAVES, FANTASY AURA & LIGHTNING BLADES
    // =========================================================================
    const wingBeatFreq = 2.05 + runW * 2.15 + this.airWeight * 1.2 + wingBurstSpread * 1.9;
    this.wingPhase += dt * wingBeatFreq;
    this.featherWindUniforms.uTime.value = this.idleTime;
    this.featherWindUniforms.uWingFlow.value =
      0.88 + runW * 0.72 + (this.slideActive ? 0.65 : 0) + wingBurstSpread * 0.9 + (this.attackActive ? 0.35 : 0);

    if (this.transformed || this.transformBlend > 0.02) {
      const wScale = THREE.MathUtils.clamp(this.transformBlend + wingBurstSpread * 0.25, 0.01, 1.18);
      this.rig.leftWingRoot.scale.setScalar(wScale);
      this.rig.rightWingRoot.scale.setScalar(wScale);

      // Graceful staggered traveling wave along root -> mid -> pinion tip
      const flapRoot = Math.sin(this.wingPhase);
      const flapMid = Math.sin(this.wingPhase - 0.56);
      const flapTip = Math.sin(this.wingPhase - 1.16);
      const pitchRoot = Math.cos(this.wingPhase);
      const pitchMid = Math.cos(this.wingPhase - 0.56);
      const pitchTip = Math.cos(this.wingPhase - 1.16);

      const tuckFold = this.plungeActive ? 0.52 : 0;
      const deathWingDroop = this.dead ? smoothEnvelope(this.deathElapsed / 1.1) : 0;
      const sweepBack =
        0.20 +
        runW * 0.36 +
        (this.slideActive ? 0.42 : 0) -
        wingBurstSpread * 0.28 +
        tuckFold +
        deathWingDroop * 0.42;

      // Left Wing (side = -1): 3-axis flowing avian wave + progressive spring damping
      this.rig.leftWingRoot.rotation.x = THREE.MathUtils.damp(
        this.rig.leftWingRoot.rotation.x,
        0.07 + pitchRoot * 0.12 - runW * 0.12,
        9.5,
        dt,
      );
      this.rig.leftWingRoot.rotation.y = THREE.MathUtils.damp(
        this.rig.leftWingRoot.rotation.y,
        sweepBack + flapRoot * (0.24 + wingBurstSpread * 0.12),
        10.0,
        dt,
      );
      this.rig.leftWingRoot.rotation.z = THREE.MathUtils.damp(
        this.rig.leftWingRoot.rotation.z,
        -0.04 - flapRoot * (1 - deathWingDroop * 0.75) * 0.16 - wingBurstSpread * 0.24 + tuckFold * 0.38 + deathWingDroop * 0.55,
        10.0,
        dt,
      );

      this.rig.leftWingMid.rotation.x = THREE.MathUtils.damp(
        this.rig.leftWingMid.rotation.x,
        pitchMid * 0.11,
        8.0,
        dt,
      );
      this.rig.leftWingMid.rotation.y = THREE.MathUtils.damp(
        this.rig.leftWingMid.rotation.y,
        0.16 + flapMid * 0.22,
        8.2,
        dt,
      );
      this.rig.leftWingMid.rotation.z = THREE.MathUtils.damp(
        this.rig.leftWingMid.rotation.z,
        -0.04 - flapMid * 0.10,
        8.2,
        dt,
      );

      this.rig.leftWingTip.rotation.x = THREE.MathUtils.damp(
        this.rig.leftWingTip.rotation.x,
        pitchTip * 0.14,
        6.2,
        dt,
      );
      this.rig.leftWingTip.rotation.y = THREE.MathUtils.damp(
        this.rig.leftWingTip.rotation.y,
        0.12 + flapTip * 0.30,
        6.4,
        dt,
      );
      this.rig.leftWingTip.rotation.z = THREE.MathUtils.damp(
        this.rig.leftWingTip.rotation.z,
        -0.03 - flapTip * 0.14,
        6.4,
        dt,
      );

      // Right Wing (side = +1, mirrored smoothly)
      this.rig.rightWingRoot.rotation.x = THREE.MathUtils.damp(
        this.rig.rightWingRoot.rotation.x,
        0.07 + pitchRoot * 0.12 - runW * 0.12,
        9.5,
        dt,
      );
      this.rig.rightWingRoot.rotation.y = THREE.MathUtils.damp(
        this.rig.rightWingRoot.rotation.y,
        -(sweepBack + flapRoot * (0.24 + wingBurstSpread * 0.12)),
        10.0,
        dt,
      );
      this.rig.rightWingRoot.rotation.z = THREE.MathUtils.damp(
        this.rig.rightWingRoot.rotation.z,
        0.04 + flapRoot * (1 - deathWingDroop * 0.75) * 0.16 + wingBurstSpread * 0.24 - tuckFold * 0.38 - deathWingDroop * 0.55,
        10.0,
        dt,
      );

      this.rig.rightWingMid.rotation.x = THREE.MathUtils.damp(
        this.rig.rightWingMid.rotation.x,
        pitchMid * 0.11,
        8.0,
        dt,
      );
      this.rig.rightWingMid.rotation.y = THREE.MathUtils.damp(
        this.rig.rightWingMid.rotation.y,
        -(0.16 + flapMid * 0.22),
        8.2,
        dt,
      );
      this.rig.rightWingMid.rotation.z = THREE.MathUtils.damp(
        this.rig.rightWingMid.rotation.z,
        0.04 + flapMid * 0.10,
        8.2,
        dt,
      );

      this.rig.rightWingTip.rotation.x = THREE.MathUtils.damp(
        this.rig.rightWingTip.rotation.x,
        pitchTip * 0.14,
        6.2,
        dt,
      );
      this.rig.rightWingTip.rotation.y = THREE.MathUtils.damp(
        this.rig.rightWingTip.rotation.y,
        -(0.12 + flapTip * 0.30),
        6.4,
        dt,
      );
      this.rig.rightWingTip.rotation.z = THREE.MathUtils.damp(
        this.rig.rightWingTip.rotation.z,
        0.03 + flapTip * 0.14,
        6.4,
        dt,
      );
    }

    // Smooth Running White & Electric Blue Lightning Along Transformed Greatsword or Divine Bow Grip
    if (this.transformed && this.weaponMode === 'sword') {
      for (let i = 0; i < this.lightningRibbons.length; i++) {
        updateLightningRibbon(this.lightningRibbons[i], this.idleTime);
      }
      this.bladeAuraMat.uniforms.uTime.value = this.idleTime;
      this.bladeAuraMat.uniforms.uIntensity.value = 0.85 + Math.sin(this.idleTime * 7.5) * 0.15 + (this.attackActive || this.skillActive ? 0.65 : 0);
    } else if (this.transformed && this.weaponMode === 'bow') {
      const drawBoost = this.bowDrawAmount + (this.skillActive ? 0.45 : 0);
      for (let i = 0; i < this.circleLightningRibbons.length; i++) {
        updateCircleLightningRibbon(this.circleLightningRibbons[i], this.idleTime, drawBoost);
      }
      this.gripRingMat.uniforms.uTime.value = this.idleTime;
      this.gripRingMat.uniforms.uIntensity.value = 0.88 + Math.sin(this.idleTime * 6.5) * 0.12 + drawBoost * 0.45;
      this.rig.bowGripAuraGroup.scale.setScalar(1 + drawBoost * 0.14);
    }

    // Fantasy Aura Veil, Rune Ring, Transformation Beam & Rising Motes
    const auraVis = Math.max(this.transformBlend, transformAuraBoost * 0.72);
    this.rig.auraGroup.visible = auraVis > 0.015;
    if (this.rig.auraGroup.visible) {
      const veilMat = this.rig.auraVeilMesh.material as THREE.ShaderMaterial;
      veilMat.uniforms.uTime.value = this.idleTime;
      veilMat.uniforms.uOpacity.value = THREE.MathUtils.clamp(auraVis * 0.68, 0, 1);
      veilMat.uniforms.uBoost.value = transformAuraBoost;
      this.rig.auraVeilMesh.position.y = 1.15 + hoverLift;
      const veilScale = 0.92 + Math.sin(this.idleTime * 2.8) * 0.04 + transformAuraBoost * 0.12;
      this.rig.auraVeilMesh.scale.set(veilScale, 1 + transformAuraBoost * 0.15, veilScale);

      const runeMat = this.rig.auraRuneMesh.material as THREE.MeshBasicMaterial;
      runeMat.opacity = THREE.MathUtils.clamp(auraVis * 0.72 + transformBeamOpacity * 0.35, 0, 0.95);
      this.rig.auraRuneMesh.rotation.y = this.idleTime * 0.85;
      const runeScale = 0.86 + transformAuraBoost * 0.28 + Math.sin(this.idleTime * 2.2) * 0.03;
      this.rig.auraRuneMesh.scale.setScalar(runeScale);

      const beamMat = this.rig.transformBeamMesh.material as THREE.ShaderMaterial;
      beamMat.uniforms.uTime.value = this.idleTime;
      beamMat.uniforms.uOpacity.value = transformBeamOpacity;
      this.rig.transformBeamMesh.visible = transformBeamOpacity > 0.005;

      const moteMat = this.rig.auraParticles.material as THREE.PointsMaterial;
      moteMat.opacity = THREE.MathUtils.clamp(auraVis * 0.86, 0, 0.95);
      const moteCount = this.auraParticlePhases.length;
      for (let i = 0; i < moteCount; i++) {
        const yCycle = ((this.idleTime * this.auraParticleSpeeds[i] + i * 0.17) % 1);
        const ang = this.auraParticlePhases[i] + this.idleTime * (1.2 + (i % 3) * 0.35);
        const rad = this.auraParticleRadii[i] * (0.88 + yCycle * 0.25 + transformAuraBoost * 0.15);
        this.auraParticlePositions[i * 3] = Math.cos(ang) * rad;
        this.auraParticlePositions[i * 3 + 1] = 0.18 + hoverLift * 0.5 + yCycle * 2.35;
        this.auraParticlePositions[i * 3 + 2] = Math.sin(ang) * rad;
      }
      (this.rig.auraParticles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      const targetAuraLight = auraVis * 3.8 + transformBeamOpacity * 6.5;
      this.auraLightIntensity = THREE.MathUtils.damp(this.auraLightIntensity, targetAuraLight, 10, dt);
      this.rig.auraLight.intensity = this.auraLightIntensity;
      this.rig.auraLight.position.y = 1.45 + hoverLift;
    } else {
      this.auraLightIntensity = 0;
      this.rig.auraLight.intensity = 0;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
