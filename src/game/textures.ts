import * as THREE from 'three';

export interface ProceduralTexturePack {
  grassColor: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  barkColor: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  stoneRockColor: THREE.CanvasTexture;
  stoneRockBump: THREE.CanvasTexture;
  stoneRockRoughness: THREE.CanvasTexture;
  treeLeafColor: THREE.CanvasTexture;
  castleStoneColor: THREE.CanvasTexture;
  castleStoneBump: THREE.CanvasTexture;
  shortsFabric: THREE.CanvasTexture;
  skinDetail: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  hairMap: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  armorSteel: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  chainmail: THREE.CanvasTexture;
  chainmailBump: THREE.CanvasTexture;
  shieldWood: THREE.CanvasTexture;
  shieldFiligree: THREE.CanvasTexture;
  capeCloth: THREE.CanvasTexture;
  demonSkin: THREE.CanvasTexture;
  demonFace: THREE.CanvasTexture;
  demonWing: THREE.CanvasTexture;
  gryphonFur: THREE.CanvasTexture;
  gryphonFace: THREE.CanvasTexture;
  gryphonWing: THREE.CanvasTexture;
  bossSkin: THREE.CanvasTexture;
  bossSkullFace: THREE.CanvasTexture;
  bossArmor: THREE.CanvasTexture;
  bossWing: THREE.CanvasTexture;
  seraphicTabard: THREE.CanvasTexture;
  featherVane: THREE.CanvasTexture;
  magicRuneRing: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const allTextures: THREE.Texture[] = [];
  const register = (tex: THREE.CanvasTexture, isColor: boolean, repeat = 1): THREE.CanvasTexture => {
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = Math.min(maxAnisotropy, 4);
    tex.needsUpdate = true;
    allTextures.push(tex);
    return tex;
  };

  // 1. 512x512 High-Detail Meadow Grass Ground + Bump + Roughness (seamless tiled, fast startup & low VRAM)
  const [gColC, gColCtx] = createCanvas(512, 512);
  const [gBmpC, gBmpCtx] = createCanvas(512, 512);
  const [gRghC, gRghCtx] = createCanvas(512, 512);
  const randGrass = seededRandom(4091);

  gColCtx.fillStyle = '#244d21';
  gColCtx.fillRect(0, 0, 512, 512);
  gBmpCtx.fillStyle = '#404040';
  gBmpCtx.fillRect(0, 0, 512, 512);
  gRghCtx.fillStyle = '#cfcfcf';
  gRghCtx.fillRect(0, 0, 512, 512);

  // Rich soil, moss & clover patches (tiled across borders)
  for (let i = 0; i < 200; i++) {
    const x = randGrass() * 512;
    const y = randGrass() * 512;
    const r = 8 + randGrass() * 22;
    const isSoil = randGrass() < 0.24;
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        if (x + ox < -r || x + ox > 512 + r || y + oy < -r || y + oy > 512 + r) continue;
        const grad = gColCtx.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, r);
        grad.addColorStop(0, isSoil ? 'rgba(58, 46, 30, 0.34)' : 'rgba(54, 118, 44, 0.30)');
        grad.addColorStop(1, 'rgba(36, 77, 33, 0)');
        gColCtx.fillStyle = grad;
        gColCtx.beginPath();
        gColCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        gColCtx.fill();
      }
    }
  }

  // Dense criss-crossing micro grass blades
  const grassPalette = ['#2d6126', '#38762d', '#498c38', '#5ba242', '#22491e', '#6cb34b', '#7ec258'];
  for (let i = 0; i < 4200; i++) {
    const x = randGrass() * 512;
    const y = randGrass() * 512;
    const len = 5 + randGrass() * 10;
    const angle = -Math.PI / 2 + (randGrass() - 0.5) * 1.6;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    const col = grassPalette[Math.floor(randGrass() * grassPalette.length)];
    const bmpVal = Math.floor(110 + randGrass() * 140);
    const rghVal = Math.floor(145 + randGrass() * 80);
    const width = 0.8 + randGrass() * 1.1;

    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const sx = x + ox;
        const sy = y + oy;
        if (sx < -14 || sx > 526 || sy < -14 || sy > 526) continue;

        gColCtx.strokeStyle = col;
        gColCtx.lineWidth = width;
        gColCtx.lineCap = 'round';
        gColCtx.beginPath();
        gColCtx.moveTo(sx, sy);
        gColCtx.quadraticCurveTo(sx + dx * 0.4 + 1, sy + dy * 0.5, sx + dx, sy + dy);
        gColCtx.stroke();

        gBmpCtx.strokeStyle = `rgb(${bmpVal},${bmpVal},${bmpVal})`;
        gBmpCtx.lineWidth = width;
        gBmpCtx.beginPath();
        gBmpCtx.moveTo(sx, sy);
        gBmpCtx.lineTo(sx + dx, sy + dy);
        gBmpCtx.stroke();

        gRghCtx.strokeStyle = `rgb(${rghVal},${rghVal},${rghVal})`;
        gRghCtx.lineWidth = width;
        gRghCtx.beginPath();
        gRghCtx.moveTo(sx, sy);
        gRghCtx.lineTo(sx + dx, sy + dy);
        gRghCtx.stroke();
      }
    }
  }

  // Tiny wild clover leaves & dewdrops
  for (let i = 0; i < 160; i++) {
    const x = randGrass() * 512;
    const y = randGrass() * 512;
    gColCtx.fillStyle = randGrass() > 0.25 ? 'rgba(130, 198, 92, 0.58)' : 'rgba(225, 245, 200, 0.58)';
    gColCtx.beginPath();
    gColCtx.arc(x, y, 1.0 + randGrass() * 1.1, 0, Math.PI * 2);
    gColCtx.fill();
  }

  const grassColor = register(new THREE.CanvasTexture(gColC), true, 52);
  const grassBump = register(new THREE.CanvasTexture(gBmpC), false, 52);
  const grassRoughness = register(new THREE.CanvasTexture(gRghC), false, 52);

  // 2. Ancient Bark Texture (512x512)
  const [bColC, bColCtx] = createCanvas(512, 512);
  const [bBmpC, bBmpCtx] = createCanvas(512, 512);
  const randBark = seededRandom(8821);

  bColCtx.fillStyle = '#3c2b21';
  bColCtx.fillRect(0, 0, 512, 512);
  bBmpCtx.fillStyle = '#6c6c6c';
  bBmpCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1100; i++) {
    const x = randBark() * 512;
    const y = randBark() * 512;
    const h = 32 + randBark() * 110;
    const w = 1.6 + randBark() * 5.8;
    const dark = randBark() > 0.45;
    bColCtx.fillStyle = dark ? 'rgba(24, 16, 12, 0.68)' : 'rgba(98, 76, 60, 0.48)';
    bColCtx.fillRect(x, y, w, h);
    bBmpCtx.fillStyle = dark ? '#202020' : '#d2d2d2';
    bBmpCtx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 85; i++) {
    const x = randBark() * 512;
    const y = randBark() * 512;
    bColCtx.fillStyle = 'rgba(72, 152, 86, 0.36)';
    bColCtx.beginPath();
    bColCtx.ellipse(x, y, 6 + randBark() * 10, 18 + randBark() * 28, 0, 0, Math.PI * 2);
    bColCtx.fill();
  }

  const barkColor = register(new THREE.CanvasTexture(bColC), true, 2);
  const barkBump = register(new THREE.CanvasTexture(bBmpC), false, 2);

  // 2b. Realistic Stratified Natural Stone & Moss Texture (512x512 Color + Bump + Roughness)
  const [srColC, srColCtx] = createCanvas(512, 512);
  const [srBmpC, srBmpCtx] = createCanvas(512, 512);
  const [srRghC, srRghCtx] = createCanvas(512, 512);
  const randNaturalRock = seededRandom(9941);

  srColCtx.fillStyle = '#737b79';
  srColCtx.fillRect(0, 0, 512, 512);
  srBmpCtx.fillStyle = '#848484';
  srBmpCtx.fillRect(0, 0, 512, 512);
  srRghCtx.fillStyle = '#d4d4d4';
  srRghCtx.fillRect(0, 0, 512, 512);

  // Mineral strata & rock grain blotches
  for (let i = 0; i < 950; i++) {
    const x = randNaturalRock() * 512;
    const y = randNaturalRock() * 512;
    const rx = 8 + randNaturalRock() * 34;
    const ry = 4 + randNaturalRock() * 16;
    const ang = (randNaturalRock() - 0.5) * 0.45;
    const tone = Math.floor(82 + randNaturalRock() * 68);
    const warm = Math.floor((randNaturalRock() - 0.5) * 14);
    srColCtx.fillStyle = `rgba(${tone + warm}, ${tone + 3}, ${tone - warm + 2}, 0.28)`;
    srColCtx.beginPath();
    srColCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    srColCtx.fill();

    const bv = Math.floor(95 + randNaturalRock() * 120);
    srBmpCtx.fillStyle = `rgba(${bv},${bv},${bv}, 0.32)`;
    srBmpCtx.beginPath();
    srBmpCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    srBmpCtx.fill();
  }

  // Deep fractured rock cracks & jagged veins
  for (let i = 0; i < 65; i++) {
    let cx = randNaturalRock() * 512;
    let cy = randNaturalRock() * 512;
    const steps = 6 + Math.floor(randNaturalRock() * 8);
    const dir = (randNaturalRock() - 0.5) * Math.PI;
    srColCtx.strokeStyle = 'rgba(32, 36, 38, 0.72)';
    srColCtx.lineWidth = 1.2 + randNaturalRock() * 2.2;
    srColCtx.beginPath();
    srColCtx.moveTo(cx, cy);

    srBmpCtx.strokeStyle = '#181818';
    srBmpCtx.lineWidth = srColCtx.lineWidth + 1.0;
    srBmpCtx.beginPath();
    srBmpCtx.moveTo(cx, cy);

    for (let s = 0; s < steps; s++) {
      cx += Math.cos(dir + (randNaturalRock() - 0.5) * 1.1) * (10 + randNaturalRock() * 18);
      cy += Math.sin(dir + (randNaturalRock() - 0.5) * 1.1) * (10 + randNaturalRock() * 18);
      srColCtx.lineTo(cx, cy);
      srBmpCtx.lineTo(cx, cy);
    }
    srColCtx.stroke();
    srBmpCtx.stroke();
  }

  // Fine crystalline quartz speckles & weathered lichen/moss pockets
  for (let i = 0; i < 3200; i++) {
    const x = randNaturalRock() * 512;
    const y = randNaturalRock() * 512;
    const isLight = randNaturalRock() > 0.48;
    srColCtx.fillStyle = isLight ? 'rgba(218, 224, 222, 0.24)' : 'rgba(38, 42, 44, 0.28)';
    srColCtx.fillRect(x, y, 1.5, 1.5);
    srRghCtx.fillStyle = isLight ? '#aaaaaa' : '#eaeaea';
    srRghCtx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 95; i++) {
    const x = randNaturalRock() * 512;
    const y = randNaturalRock() * 512;
    const r = 6 + randNaturalRock() * 16;
    const mossGrad = srColCtx.createRadialGradient(x, y, 1, x, y, r);
    mossGrad.addColorStop(0, 'rgba(72, 118, 60, 0.52)');
    mossGrad.addColorStop(1, 'rgba(72, 118, 60, 0)');
    srColCtx.fillStyle = mossGrad;
    srColCtx.beginPath();
    srColCtx.arc(x, y, r, 0, Math.PI * 2);
    srColCtx.fill();
  }

  const stoneRockColor = register(new THREE.CanvasTexture(srColC), true, 2);
  const stoneRockBump = register(new THREE.CanvasTexture(srBmpC), false, 2);
  const stoneRockRoughness = register(new THREE.CanvasTexture(srRghC), false, 2);

  // 2c. Alpha-Cutout Botanical Tree Leaf Cluster Texture (512x512 RGBA)
  const [lfC, lfCtx] = createCanvas(512, 512);
  const randLeaf = seededRandom(5527);
  lfCtx.clearRect(0, 0, 512, 512);

  // Central wooden twigs & secondary forks radiating inside cluster
  lfCtx.strokeStyle = '#433022';
  lfCtx.lineWidth = 6.5;
  lfCtx.lineCap = 'round';
  lfCtx.beginPath();
  lfCtx.moveTo(256, 476);
  lfCtx.quadraticCurveTo(252, 290, 256, 108);
  lfCtx.moveTo(256, 352);
  lfCtx.quadraticCurveTo(162, 268, 92, 195);
  lfCtx.moveTo(256, 336);
  lfCtx.quadraticCurveTo(352, 252, 418, 182);
  lfCtx.moveTo(256, 232);
  lfCtx.quadraticCurveTo(186, 168, 134, 114);
  lfCtx.moveTo(256, 224);
  lfCtx.quadraticCurveTo(328, 160, 378, 112);
  lfCtx.stroke();

  // Draw 125 layered sculpted botanical leaves: pass 1 deep shaded interior, pass 2 sunlit outer leaves
  const totalLeaves = 125;
  for (let i = 0; i < totalLeaves; i++) {
    const isInner = i < 48;
    const angle = randLeaf() * Math.PI * 2;
    const maxR = isInner ? 128 : 188;
    const dist = Math.pow(randLeaf(), isInner ? 0.8 : 0.56) * maxR;
    const lx = 256 + Math.cos(angle) * dist * 1.06;
    const ly = 250 + Math.sin(angle) * dist * 0.98;
    const leafRot = angle + (randLeaf() - 0.5) * 0.95;
    const leafLen = (isInner ? 40 : 34) + randLeaf() * 34;
    const leafWid = (isInner ? 18 : 15) + randLeaf() * 14;
    const shade = isInner ? 0.48 + randLeaf() * 0.24 : 0.78 + randLeaf() * 0.34;
    const warmTint = randLeaf() * 20 - 6;
    const r = Math.min(255, Math.max(20, Math.floor((164 + warmTint) * shade)));
    const g = Math.min(255, Math.max(30, Math.floor(234 * shade)));
    const b = Math.min(255, Math.max(20, Math.floor((156 - warmTint * 0.4) * shade)));

    lfCtx.save();
    lfCtx.translate(lx, ly);
    lfCtx.rotate(leafRot);

    const lGrad = lfCtx.createLinearGradient(-leafLen * 0.52, 0, leafLen * 0.56, 0);
    lGrad.addColorStop(0, `rgb(${Math.floor(r * 0.62)}, ${Math.floor(g * 0.68)}, ${Math.floor(b * 0.62)})`);
    lGrad.addColorStop(0.55, `rgb(${r}, ${g}, ${b})`);
    lGrad.addColorStop(
      1,
      `rgb(${Math.min(255, Math.floor(r * 1.18))}, ${Math.min(255, Math.floor(g * 1.10))}, ${Math.min(255, Math.floor(b * 1.12))})`,
    );
    lfCtx.fillStyle = lGrad;
    lfCtx.beginPath();
    lfCtx.moveTo(-leafLen * 0.52, 0);
    lfCtx.quadraticCurveTo(-leafLen * 0.08, -leafWid, leafLen * 0.56, 0);
    lfCtx.quadraticCurveTo(-leafLen * 0.08, leafWid, -leafLen * 0.52, 0);
    lfCtx.closePath();
    lfCtx.fill();

    // Fine darker rim & central midrib vein + delicate lateral veins
    lfCtx.strokeStyle = isInner ? 'rgba(18, 46, 22, 0.55)' : 'rgba(26, 68, 30, 0.44)';
    lfCtx.lineWidth = 1.35;
    lfCtx.stroke();

    lfCtx.strokeStyle = isInner ? 'rgba(145, 195, 130, 0.25)' : 'rgba(228, 252, 198, 0.46)';
    lfCtx.lineWidth = 1.05;
    lfCtx.beginPath();
    lfCtx.moveTo(-leafLen * 0.44, 0);
    lfCtx.lineTo(leafLen * 0.38, 0);
    lfCtx.moveTo(-leafLen * 0.14, 0);
    lfCtx.lineTo(leafLen * 0.04, -leafWid * 0.55);
    lfCtx.moveTo(-leafLen * 0.14, 0);
    lfCtx.lineTo(leafLen * 0.04, leafWid * 0.55);
    lfCtx.stroke();

    lfCtx.restore();
  }

  const treeLeafColor = register(new THREE.CanvasTexture(lfC), true, 1);
  treeLeafColor.wrapS = THREE.ClampToEdgeWrapping;
  treeLeafColor.wrapT = THREE.ClampToEdgeWrapping;

  // 3. Detailed Castle Ashlar & Weathered Stone Texture (512x512)
  const [cColC, cColCtx] = createCanvas(512, 512);
  const [cBmpC, cBmpCtx] = createCanvas(512, 512);
  const randStone = seededRandom(5513);

  cColCtx.fillStyle = '#aeb7c0';
  cColCtx.fillRect(0, 0, 512, 512);
  cBmpCtx.fillStyle = '#909090';
  cBmpCtx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const cols = 5;
  const rowH = 512 / rows;
  const colW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = Math.floor(178 + (randStone() - 0.5) * 42);
      cColCtx.fillStyle = `rgb(${shade - 6}, ${shade}, ${shade + 7})`;
      cColCtx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
      cColCtx.strokeStyle = 'rgba(54, 62, 74, 0.78)';
      cColCtx.lineWidth = 3;
      cColCtx.strokeRect(bx + 1.5, by + 1.5, colW - 3, rowH - 3);

      const bShade = Math.floor(165 + (randStone() - 0.5) * 48);
      cBmpCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      cBmpCtx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
      cBmpCtx.strokeStyle = '#242424';
      cBmpCtx.lineWidth = 3.5;
      cBmpCtx.strokeRect(bx + 1.5, by + 1.5, colW - 3, rowH - 3);
    }
  }
  // Chiseled grain speckles & weathering cracks on blocks
  for (let i = 0; i < 2400; i++) {
    const x = randStone() * 512;
    const y = randStone() * 512;
    const dark = randStone() > 0.5;
    cColCtx.fillStyle = dark ? 'rgba(42, 48, 56, 0.22)' : 'rgba(240, 244, 248, 0.20)';
    cColCtx.fillRect(x, y, 2, 2);
    cBmpCtx.fillStyle = dark ? 'rgba(55,55,55,0.35)' : 'rgba(220,220,220,0.30)';
    cBmpCtx.fillRect(x, y, 2, 2);
  }

  const castleStoneColor = register(new THREE.CanvasTexture(cColC), true, 3);
  const castleStoneBump = register(new THREE.CanvasTexture(cBmpC), false, 3);

  // 4. Athletic Grey Shorts Texture (matches reference grey boxer-briefs)
  const [sC, sCtx] = createCanvas(256, 256);
  sCtx.fillStyle = '#73777e';
  sCtx.fillRect(0, 0, 256, 256);
  // Subtle heather fabric weave
  const randFab = seededRandom(1212);
  for (let i = 0; i < 2500; i++) {
    const x = randFab() * 256;
    const y = randFab() * 256;
    sCtx.fillStyle = randFab() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    sCtx.fillRect(x, y, 2, 1);
  }
  // Top waistband trim
  sCtx.fillStyle = '#53575e';
  sCtx.fillRect(0, 0, 256, 24);
  sCtx.strokeStyle = '#3c4047';
  sCtx.lineWidth = 2;
  sCtx.beginPath();
  sCtx.moveTo(0, 24);
  sCtx.lineTo(256, 24);
  sCtx.stroke();
  const shortsFabric = register(new THREE.CanvasTexture(sC), true, 1);
  shortsFabric.wrapS = THREE.ClampToEdgeWrapping;
  shortsFabric.wrapT = THREE.ClampToEdgeWrapping;

  // 5. Anatomical Skin Shading Texture
  const [skC, skCtx] = createCanvas(256, 256);
  const skGrad = skCtx.createLinearGradient(0, 0, 0, 256);
  skGrad.addColorStop(0, '#efc1a1');
  skGrad.addColorStop(0.5, '#e7b18e');
  skGrad.addColorStop(1, '#dc9f7a');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 256, 256);
  const randSkin = seededRandom(331);
  for (let i = 0; i < 1400; i++) {
    skCtx.fillStyle = randSkin() > 0.5 ? 'rgba(255,235,215,0.05)' : 'rgba(180,115,75,0.04)';
    skCtx.fillRect(randSkin() * 256, randSkin() * 256, 2, 2);
  }
  const skinDetail = register(new THREE.CanvasTexture(skC), true, 1);
  skinDetail.wrapS = THREE.ClampToEdgeWrapping;
  skinDetail.wrapT = THREE.ClampToEdgeWrapping;

  // 6. Character Face Contour & Skin Shading Map (pairs with 3D sculpted eyes, brows, nose & lips)
  const [fC, fCtx] = createCanvas(512, 512);
  fCtx.fillStyle = '#ebba98';
  fCtx.fillRect(0, 0, 512, 512);

  // Subtle forehead, cheekbone & jaw warmth gradient
  const cheekGrad = fCtx.createRadialGradient(256, 252, 24, 256, 260, 210);
  cheekGrad.addColorStop(0, 'rgba(250, 208, 178, 0.42)');
  cheekGrad.addColorStop(0.55, 'rgba(232, 175, 140, 0.22)');
  cheekGrad.addColorStop(1, 'rgba(182, 118, 84, 0.34)');
  fCtx.fillStyle = cheekGrad;
  fCtx.fillRect(0, 0, 512, 512);

  // Soft orbital socket ambient occlusion behind the 3D eyeballs
  for (const ex of [218, 294]) {
    const orbGrad = fCtx.createRadialGradient(ex, 238, 4, ex, 238, 32);
    orbGrad.addColorStop(0, 'rgba(148, 88, 64, 0.46)');
    orbGrad.addColorStop(0.6, 'rgba(176, 112, 82, 0.22)');
    orbGrad.addColorStop(1, 'rgba(176, 112, 82, 0)');
    fCtx.fillStyle = orbGrad;
    fCtx.beginPath();
    fCtx.ellipse(ex, 238, 30, 20, 0, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Soft cheek blush & temple/jaw contour shading
  for (const cx of [190, 322]) {
    const blush = fCtx.createRadialGradient(cx, 276, 4, cx, 276, 44);
    blush.addColorStop(0, 'rgba(222, 134, 112, 0.24)');
    blush.addColorStop(1, 'rgba(222, 134, 112, 0)');
    fCtx.fillStyle = blush;
    fCtx.beginPath();
    fCtx.arc(cx, 276, 44, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Nose bridge highlight + philtrum & subtle jaw contour
  const noseHi = fCtx.createLinearGradient(256, 224, 256, 294);
  noseHi.addColorStop(0, 'rgba(255, 224, 198, 0.34)');
  noseHi.addColorStop(1, 'rgba(255, 224, 198, 0.10)');
  fCtx.fillStyle = noseHi;
  fCtx.beginPath();
  fCtx.ellipse(256, 258, 9, 32, 0, 0, Math.PI * 2);
  fCtx.fill();

  fCtx.fillStyle = 'rgba(162, 98, 72, 0.26)';
  fCtx.beginPath();
  fCtx.ellipse(256, 305, 6, 11, 0, 0, Math.PI * 2);
  fCtx.fill();

  // Warm natural lip tone under sculpted 3D lips
  const lipGrad = fCtx.createRadialGradient(256, 326, 3, 256, 326, 28);
  lipGrad.addColorStop(0, 'rgba(190, 108, 92, 0.55)');
  lipGrad.addColorStop(1, 'rgba(190, 108, 92, 0)');
  fCtx.fillStyle = lipGrad;
  fCtx.beginPath();
  fCtx.ellipse(256, 326, 26, 11, 0, 0, Math.PI * 2);
  fCtx.fill();

  const faceMap = register(new THREE.CanvasTexture(fC), true, 1);
  faceMap.wrapS = THREE.ClampToEdgeWrapping;
  faceMap.wrapT = THREE.ClampToEdgeWrapping;

  // 7. Hair Texture (short brown hair with fine strand shading)
  const [hC, hCtx] = createCanvas(256, 256);
  hCtx.fillStyle = '#5b4232';
  hCtx.fillRect(0, 0, 256, 256);
  const randHair = seededRandom(773);
  for (let i = 0; i < 1800; i++) {
    const x = randHair() * 256;
    const y = randHair() * 256;
    hCtx.strokeStyle = randHair() > 0.5 ? 'rgba(115, 86, 65, 0.45)' : 'rgba(52, 36, 26, 0.5)';
    hCtx.lineWidth = 1.5;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + (randHair() - 0.5) * 6, y + 14 + randHair() * 14);
    hCtx.stroke();
  }
  const hairMap = register(new THREE.CanvasTexture(hC), true, 1);

  // 8. Soft Radial Spark / Firefly Sprite
  const [spC, spCtx] = createCanvas(128, 128);
  const spGrad = spCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  spGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  spGrad.addColorStop(0.28, 'rgba(220, 255, 245, 0.85)');
  spGrad.addColorStop(0.65, 'rgba(120, 235, 215, 0.25)');
  spGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 128, 128);
  const sparkSprite = register(new THREE.CanvasTexture(spC), true, 1);
  sparkSprite.wrapS = THREE.ClampToEdgeWrapping;
  sparkSprite.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Contact Shadow Disc
  const [csC, csCtx] = createCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(8, 14, 10, 0.65)');
  csGrad.addColorStop(0.55, 'rgba(8, 14, 10, 0.25)');
  csGrad.addColorStop(1, 'rgba(8, 14, 10, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = register(new THREE.CanvasTexture(csC), true, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Forged Brushed Steel Armor + Micro-Hammered Bump (256x256)
  const [stC, stCtx] = createCanvas(256, 256);
  const [stBC, stBCtx] = createCanvas(256, 256);
  const randSteel = seededRandom(9102);
  const stGrad = stCtx.createLinearGradient(0, 0, 256, 256);
  stGrad.addColorStop(0, '#969ea8');
  stGrad.addColorStop(0.5, '#7e8690');
  stGrad.addColorStop(1, '#68707a');
  stCtx.fillStyle = stGrad;
  stCtx.fillRect(0, 0, 256, 256);
  stBCtx.fillStyle = '#808080';
  stBCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = randSteel() * 256;
    const y = randSteel() * 256;
    const len = 8 + randSteel() * 26;
    const ang = (randSteel() - 0.5) * 0.35;
    stCtx.strokeStyle = randSteel() > 0.5 ? 'rgba(235,242,250,0.12)' : 'rgba(35,40,48,0.14)';
    stCtx.lineWidth = 1;
    stCtx.beginPath();
    stCtx.moveTo(x, y);
    stCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    stCtx.stroke();

    const bv = randSteel() > 0.5 ? 165 : 95;
    stBCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    stBCtx.lineWidth = 1;
    stBCtx.beginPath();
    stBCtx.moveTo(x, y);
    stBCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    stBCtx.stroke();
  }
  const armorSteel = register(new THREE.CanvasTexture(stC), true, 1);
  const armorBump = register(new THREE.CanvasTexture(stBC), false, 1);

  // 11. Interlocked Chainmail Texture (256x256)
  const [cmC, cmCtx] = createCanvas(256, 256);
  const [cmBC, cmBCtx] = createCanvas(256, 256);
  cmCtx.fillStyle = '#252930';
  cmCtx.fillRect(0, 0, 256, 256);
  cmBCtx.fillStyle = '#202020';
  cmBCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 24; row++) {
    const off = (row % 2) * 6;
    for (let col = -1; col < 22; col++) {
      const cx = col * 12 + off;
      const cy = row * 11;
      cmCtx.strokeStyle = '#6c737d';
      cmCtx.lineWidth = 2.2;
      cmCtx.beginPath();
      cmCtx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      cmCtx.stroke();

      cmBCtx.strokeStyle = '#d4d4d4';
      cmBCtx.lineWidth = 2.4;
      cmBCtx.beginPath();
      cmBCtx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      cmBCtx.stroke();
    }
  }
  const chainmail = register(new THREE.CanvasTexture(cmC), true, 3);
  const chainmailBump = register(new THREE.CanvasTexture(cmBC), false, 3);

  // 12. Shield Oak Wood Planks (256x256)
  const [wdC, wdCtx] = createCanvas(256, 256);
  const randWood = seededRandom(6634);
  wdCtx.fillStyle = '#6b4a31';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 5; p++) {
    const px = p * 51.2;
    wdCtx.fillStyle = p % 2 === 0 ? '#6f4c32' : '#5e3f29';
    wdCtx.fillRect(px, 0, 50, 256);
    wdCtx.fillStyle = '#2d1c11';
    wdCtx.fillRect(px + 50, 0, 1.5, 256);
    for (let g = 0; g < 60; g++) {
      const gx = px + randWood() * 48;
      wdCtx.strokeStyle = randWood() > 0.5 ? 'rgba(40,22,12,0.22)' : 'rgba(135,96,65,0.18)';
      wdCtx.lineWidth = 1.2;
      wdCtx.beginPath();
      wdCtx.moveTo(gx, 0);
      wdCtx.lineTo(gx + (randWood() - 0.5) * 4, 256);
      wdCtx.stroke();
    }
  }
  const shieldWood = register(new THREE.CanvasTexture(wdC), true, 1);

  // 13. Shield Engraved Filigree Steel Plate (256x256)
  const [flC, flCtx] = createCanvas(256, 256);
  flCtx.fillStyle = '#5e656f';
  flCtx.fillRect(0, 0, 256, 256);
  flCtx.strokeStyle = '#8b94a0';
  flCtx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const sx = i < 2 ? 70 : 186;
    const sy = i % 2 === 0 ? 78 : 172;
    flCtx.beginPath();
    flCtx.arc(sx, sy, 26, 0, Math.PI * 1.5);
    flCtx.stroke();
    flCtx.beginPath();
    flCtx.arc(sx + (i < 2 ? 10 : -10), sy + 12, 14, 0, Math.PI * 1.7);
    flCtx.stroke();
  }
  const shieldFiligree = register(new THREE.CanvasTexture(flC), true, 1);
  shieldFiligree.wrapS = THREE.ClampToEdgeWrapping;
  shieldFiligree.wrapT = THREE.ClampToEdgeWrapping;

  // 14. Taupe Woven Cloth for Cape & Tabard (256x256)
  const [cpC, cpCtx] = createCanvas(256, 256);
  const randCloth = seededRandom(519);
  cpCtx.fillStyle = '#6f6255';
  cpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    cpCtx.fillStyle = randCloth() > 0.5 ? 'rgba(255,245,230,0.05)' : 'rgba(30,24,18,0.07)';
    cpCtx.fillRect(randCloth() * 256, randCloth() * 256, 3, 1);
  }
  const capeCloth = register(new THREE.CanvasTexture(cpC), true, 2);

  // 15. Demon Crimson-Maroon Muscular Skin Texture (256x256)
  const [dmC, dmCtx] = createCanvas(256, 256);
  const randDem = seededRandom(3274);
  const dmGrad = dmCtx.createLinearGradient(0, 0, 0, 256);
  dmGrad.addColorStop(0, '#853c40');
  dmGrad.addColorStop(0.5, '#6b2e33');
  dmGrad.addColorStop(1, '#522227');
  dmCtx.fillStyle = dmGrad;
  dmCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    dmCtx.fillStyle = randDem() > 0.5 ? 'rgba(165, 88, 86, 0.14)' : 'rgba(42, 14, 18, 0.18)';
    dmCtx.beginPath();
    dmCtx.arc(randDem() * 256, randDem() * 256, 1 + randDem() * 3, 0, Math.PI * 2);
    dmCtx.fill();
  }
  const demonSkin = register(new THREE.CanvasTexture(dmC), true, 1);

  // 16. Demon Face Map (512x512, centered at u=0.5 for +Z alignment)
  const [dfC, dfCtx] = createCanvas(512, 512);
  dfCtx.fillStyle = '#78363a';
  dfCtx.fillRect(0, 0, 512, 512);

  const dfShade = dfCtx.createRadialGradient(256, 250, 20, 256, 250, 220);
  dfShade.addColorStop(0, 'rgba(150, 74, 72, 0.4)');
  dfShade.addColorStop(1, 'rgba(40, 14, 18, 0.55)');
  dfCtx.fillStyle = dfShade;
  dfCtx.fillRect(0, 0, 512, 512);

  // Fierce V-shaped brow ridges
  dfCtx.strokeStyle = '#2c0f12';
  dfCtx.lineWidth = 10;
  dfCtx.lineCap = 'round';
  dfCtx.beginPath();
  dfCtx.moveTo(175, 205);
  dfCtx.lineTo(242, 232);
  dfCtx.moveTo(337, 205);
  dfCtx.lineTo(270, 232);
  dfCtx.stroke();

  // Glowing fiery amber-orange demon eyes
  for (const ex of [214, 298]) {
    dfCtx.fillStyle = '#180608';
    dfCtx.beginPath();
    dfCtx.ellipse(ex, 238, 22, 12, ex < 256 ? 0.22 : -0.22, 0, Math.PI * 2);
    dfCtx.fill();

    const eyeGlow = dfCtx.createRadialGradient(ex, 238, 2, ex, 238, 16);
    eyeGlow.addColorStop(0, '#fff7cc');
    eyeGlow.addColorStop(0.45, '#ff9d1c');
    eyeGlow.addColorStop(1, 'rgba(255, 70, 0, 0)');
    dfCtx.fillStyle = eyeGlow;
    dfCtx.beginPath();
    dfCtx.arc(ex, 238, 16, 0, Math.PI * 2);
    dfCtx.fill();
  }

  // Skull-like nasal cavity
  dfCtx.fillStyle = '#240b0e';
  dfCtx.beginPath();
  dfCtx.moveTo(256, 256);
  dfCtx.lineTo(242, 286);
  dfCtx.lineTo(270, 286);
  dfCtx.closePath();
  dfCtx.fill();

  // Snarling dark mouth & jagged ivory fangs
  dfCtx.fillStyle = '#190609';
  dfCtx.beginPath();
  dfCtx.roundRect(204, 306, 104, 46, 14);
  dfCtx.fill();

  dfCtx.fillStyle = '#efe4cf';
  for (let t = 0; t < 7; t++) {
    const tx = 212 + t * 14.5;
    const isCanine = t === 0 || t === 6;
    const th = isCanine ? 19 : 11;
    // Upper fangs
    dfCtx.beginPath();
    dfCtx.moveTo(tx - 5, 306);
    dfCtx.lineTo(tx + 5, 306);
    dfCtx.lineTo(tx, 306 + th);
    dfCtx.closePath();
    dfCtx.fill();
    // Lower fangs
    dfCtx.beginPath();
    dfCtx.moveTo(tx - 4.5, 352);
    dfCtx.lineTo(tx + 4.5, 352);
    dfCtx.lineTo(tx, 352 - th * 0.85);
    dfCtx.closePath();
    dfCtx.fill();
  }
  const demonFace = register(new THREE.CanvasTexture(dfC), true, 1);
  demonFace.wrapS = THREE.ClampToEdgeWrapping;
  demonFace.wrapT = THREE.ClampToEdgeWrapping;

  // 17. Demon Leathery Veined Wing Membrane (256x256)
  const [dwC, dwCtx] = createCanvas(256, 256);
  const dwGrad = dwCtx.createLinearGradient(0, 0, 256, 256);
  dwGrad.addColorStop(0, '#6b3235');
  dwGrad.addColorStop(0.55, '#995852');
  dwGrad.addColorStop(1, '#753c38');
  dwCtx.fillStyle = dwGrad;
  dwCtx.fillRect(0, 0, 256, 256);
  const randWing = seededRandom(712);
  for (let i = 0; i < 40; i++) {
    dwCtx.strokeStyle = 'rgba(65, 22, 24, 0.35)';
    dwCtx.lineWidth = 1.5;
    dwCtx.beginPath();
    const sx = randWing() * 256;
    const sy = randWing() * 256;
    dwCtx.moveTo(sx, sy);
    dwCtx.quadraticCurveTo(sx + 25, sy + 20, sx + (randWing() - 0.5) * 60, sy + 45);
    dwCtx.stroke();
  }
  const demonWing = register(new THREE.CanvasTexture(dwC), true, 1);

  // 18. Royal Ivory-Gold Seraphic Tabard Cloth (256x256, matches 3284.png white-gold surcoat)
  const [tbC, tbCtx] = createCanvas(256, 256);
  const tbGrad = tbCtx.createLinearGradient(0, 0, 0, 256);
  tbGrad.addColorStop(0, '#f7f5ed');
  tbGrad.addColorStop(0.75, '#ece6d8');
  tbGrad.addColorStop(1, '#dfd7c3');
  tbCtx.fillStyle = tbGrad;
  tbCtx.fillRect(0, 0, 256, 256);

  // Subtle royal linen weave
  const randTab = seededRandom(3284);
  for (let i = 0; i < 1600; i++) {
    tbCtx.fillStyle = randTab() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(180,165,140,0.12)';
    tbCtx.fillRect(randTab() * 256, randTab() * 256, 2, 1);
  }
  // Gold embroidered border + pointed gothic fleur-de-lis crest
  tbCtx.strokeStyle = '#d4a64a';
  tbCtx.lineWidth = 10;
  tbCtx.strokeRect(10, 8, 236, 236);
  tbCtx.strokeStyle = '#f5d782';
  tbCtx.lineWidth = 2.5;
  tbCtx.strokeRect(18, 16, 220, 220);

  tbCtx.strokeStyle = '#d4a64a';
  tbCtx.lineWidth = 4;
  tbCtx.beginPath();
  tbCtx.moveTo(128, 72);
  tbCtx.lineTo(128, 212);
  tbCtx.moveTo(92, 178);
  tbCtx.quadraticCurveTo(128, 138, 164, 178);
  tbCtx.moveTo(104, 128);
  tbCtx.quadraticCurveTo(128, 152, 152, 128);
  tbCtx.stroke();
  const seraphicTabard = register(new THREE.CanvasTexture(tbC), true, 1);
  seraphicTabard.wrapS = THREE.ClampToEdgeWrapping;
  seraphicTabard.wrapT = THREE.ClampToEdgeWrapping;

  // 19. Detailed Soft White-Silver Feather Vane Texture (128x256 RGBA cutout)
  const [fvC, fvCtx] = createCanvas(128, 256);
  fvCtx.clearRect(0, 0, 128, 256);
  const fGrad = fvCtx.createLinearGradient(0, 0, 0, 256);
  fGrad.addColorStop(0, '#eef4fb');
  fGrad.addColorStop(0.45, '#f9fbff');
  fGrad.addColorStop(1, '#dce5f2');
  fvCtx.fillStyle = fGrad;
  fvCtx.beginPath();
  fvCtx.moveTo(64, 8);
  fvCtx.bezierCurveTo(104, 34, 114, 150, 82, 248);
  fvCtx.lineTo(64, 236);
  fvCtx.lineTo(46, 248);
  fvCtx.bezierCurveTo(14, 150, 24, 34, 64, 8);
  fvCtx.closePath();
  fvCtx.fill();

  // Central rachis shaft & delicate feather barbs
  fvCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  fvCtx.lineWidth = 3;
  fvCtx.beginPath();
  fvCtx.moveTo(64, 12);
  fvCtx.lineTo(64, 242);
  fvCtx.stroke();

  fvCtx.strokeStyle = 'rgba(165, 184, 210, 0.36)';
  fvCtx.lineWidth = 1.3;
  for (let y = 26; y < 235; y += 6) {
    const w = Math.sin((y / 256) * Math.PI) * 44;
    fvCtx.beginPath();
    fvCtx.moveTo(64, y);
    fvCtx.lineTo(64 - w, y + 12);
    fvCtx.moveTo(64, y);
    fvCtx.lineTo(64 + w, y + 12);
    fvCtx.stroke();
  }
  const featherVane = register(new THREE.CanvasTexture(fvC), true, 1);
  featherVane.wrapS = THREE.ClampToEdgeWrapping;
  featherVane.wrapT = THREE.ClampToEdgeWrapping;

  // 20. Sacred Radiant Gold & Arcane Blue Magic Rune Ring (512x512 RGBA)
  const [mrC, mrCtx] = createCanvas(512, 512);
  mrCtx.clearRect(0, 0, 512, 512);
  mrCtx.save();
  mrCtx.translate(256, 256);

  const glowBg = mrCtx.createRadialGradient(0, 0, 70, 0, 0, 246);
  glowBg.addColorStop(0, 'rgba(125, 211, 252, 0.08)');
  glowBg.addColorStop(0.62, 'rgba(56, 189, 248, 0.24)');
  glowBg.addColorStop(0.84, 'rgba(253, 224, 71, 0.32)');
  glowBg.addColorStop(1, 'rgba(56, 189, 248, 0)');
  mrCtx.fillStyle = glowBg;
  mrCtx.beginPath();
  mrCtx.arc(0, 0, 246, 0, Math.PI * 2);
  mrCtx.fill();

  mrCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  mrCtx.lineWidth = 3.5;
  mrCtx.beginPath();
  mrCtx.arc(0, 0, 224, 0, Math.PI * 2);
  mrCtx.stroke();

  mrCtx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
  mrCtx.lineWidth = 2.5;
  mrCtx.beginPath();
  mrCtx.arc(0, 0, 206, 0, Math.PI * 2);
  mrCtx.stroke();

  mrCtx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  mrCtx.lineWidth = 2;
  mrCtx.beginPath();
  mrCtx.arc(0, 0, 152, 0, Math.PI * 2);
  mrCtx.stroke();

  // Geometric 8-point celestial star
  mrCtx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
  mrCtx.lineWidth = 2;
  for (let sq = 0; sq < 2; sq++) {
    mrCtx.save();
    mrCtx.rotate((sq * Math.PI) / 4);
    mrCtx.strokeRect(-144, -144, 288, 288);
    mrCtx.restore();
  }
  // Radial celestial ticks
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    mrCtx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(125,211,252,0.65)';
    mrCtx.lineWidth = i % 3 === 0 ? 3 : 1.5;
    mrCtx.beginPath();
    mrCtx.moveTo(Math.cos(a) * 206, Math.sin(a) * 206);
    mrCtx.lineTo(Math.cos(a) * 224, Math.sin(a) * 224);
    mrCtx.stroke();
  }
  mrCtx.restore();
  const magicRuneRing = register(new THREE.CanvasTexture(mrC), true, 1);
  magicRuneRing.wrapS = THREE.ClampToEdgeWrapping;
  magicRuneRing.wrapT = THREE.ClampToEdgeWrapping;

  // 21. Monster Lv.3 Gryphon Golden-Tan Fur & Feathered Pelt Texture (256x256, matches 3289.png)
  const [gfC, gfCtx] = createCanvas(256, 256);
  const randGry = seededRandom(3289);
  const gfGrad = gfCtx.createLinearGradient(0, 0, 0, 256);
  gfGrad.addColorStop(0, '#c69862');
  gfGrad.addColorStop(0.55, '#ad7e49');
  gfGrad.addColorStop(1, '#8c6134');
  gfCtx.fillStyle = gfGrad;
  gfCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1900; i++) {
    const x = randGry() * 256;
    const y = randGry() * 256;
    gfCtx.strokeStyle = randGry() > 0.48 ? 'rgba(232, 198, 148, 0.24)' : 'rgba(92, 60, 28, 0.24)';
    gfCtx.lineWidth = 1.4;
    gfCtx.beginPath();
    gfCtx.moveTo(x, y);
    gfCtx.lineTo(x + (randGry() - 0.5) * 5, y + 8 + randGry() * 10);
    gfCtx.stroke();
  }
  const gryphonFur = register(new THREE.CanvasTexture(gfC), true, 1);

  // 22. Monster Lv.3 Gryphon Eagle Face Map (512x512, centered at u=0.5)
  const [gfaC, gfaCtx] = createCanvas(512, 512);
  gfaCtx.fillStyle = '#ad7e46';
  gfaCtx.fillRect(0, 0, 512, 512);
  const gfaShade = gfaCtx.createRadialGradient(256, 250, 25, 256, 250, 230);
  gfaShade.addColorStop(0, 'rgba(236, 206, 158, 0.52)');
  gfaShade.addColorStop(0.6, 'rgba(176, 128, 72, 0.24)');
  gfaShade.addColorStop(1, 'rgba(96, 64, 32, 0.55)');
  gfaCtx.fillStyle = gfaShade;
  gfaCtx.fillRect(0, 0, 512, 512);

  // White-cream eagle facial feather cheek tufts
  gfaCtx.fillStyle = '#e7d7b8';
  gfaCtx.beginPath();
  gfaCtx.ellipse(256, 306, 86, 56, 0, 0, Math.PI * 2);
  gfaCtx.fill();

  // Layered crown feather strokes
  for (let i = 0; i < 180; i++) {
    const fx = 130 + randGry() * 252;
    const fy = 110 + randGry() * 115;
    gfaCtx.strokeStyle = randGry() > 0.5 ? 'rgba(242, 220, 178, 0.35)' : 'rgba(90, 58, 28, 0.38)';
    gfaCtx.lineWidth = 2.2;
    gfaCtx.beginPath();
    gfaCtx.moveTo(fx, fy);
    gfaCtx.lineTo(fx + (fx - 256) * 0.08, fy + 16);
    gfaCtx.stroke();
  }

  // Sharp dark avian brow & glowing ice-blue eagle eyes
  gfaCtx.strokeStyle = '#3b2816';
  gfaCtx.lineWidth = 9;
  gfaCtx.lineCap = 'round';
  gfaCtx.beginPath();
  gfaCtx.moveTo(174, 214);
  gfaCtx.lineTo(238, 236);
  gfaCtx.moveTo(338, 214);
  gfaCtx.lineTo(274, 236);
  gfaCtx.stroke();

  for (const ex of [214, 298]) {
    gfaCtx.fillStyle = '#1b140e';
    gfaCtx.beginPath();
    gfaCtx.ellipse(ex, 240, 21, 11, ex < 256 ? 0.18 : -0.18, 0, Math.PI * 2);
    gfaCtx.fill();

    const eyeGlow = gfaCtx.createRadialGradient(ex, 240, 2, ex, 240, 15);
    eyeGlow.addColorStop(0, '#f0f9ff');
    eyeGlow.addColorStop(0.45, '#38bdf8');
    eyeGlow.addColorStop(1, 'rgba(14, 165, 233, 0)');
    gfaCtx.fillStyle = eyeGlow;
    gfaCtx.beginPath();
    gfaCtx.arc(ex, 240, 15, 0, Math.PI * 2);
    gfaCtx.fill();
  }
  const gryphonFace = register(new THREE.CanvasTexture(gfaC), true, 1);
  gryphonFace.wrapS = THREE.ClampToEdgeWrapping;
  gryphonFace.wrapT = THREE.ClampToEdgeWrapping;

  // 23. Monster Lv.3 Layered Golden-Brown Wing Feathers (256x256)
  const [gwC, gwCtx] = createCanvas(256, 256);
  const gwGrad = gwCtx.createLinearGradient(0, 0, 256, 256);
  gwGrad.addColorStop(0, '#c89e64');
  gwGrad.addColorStop(0.55, '#9d723f');
  gwGrad.addColorStop(1, '#583e22');
  gwCtx.fillStyle = gwGrad;
  gwCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const fx = col * 26 + (row % 2) * 12;
      const fy = row * 25;
      gwCtx.fillStyle = row > 6 ? 'rgba(62, 42, 22, 0.45)' : 'rgba(218, 180, 122, 0.32)';
      gwCtx.beginPath();
      gwCtx.ellipse(fx, fy, 11, 22, 0.18, 0, Math.PI * 2);
      gwCtx.fill();
      gwCtx.strokeStyle = 'rgba(48, 32, 16, 0.42)';
      gwCtx.lineWidth = 1.2;
      gwCtx.stroke();
    }
  }
  const gryphonWing = register(new THREE.CanvasTexture(gwC), true, 1);

  // 24. Boss Lv.10 Dark Slate-Violet Abyssal Skin (256x256, matches 3290.png)
  const [bsC, bsCtx] = createCanvas(256, 256);
  const randBoss = seededRandom(3290);
  const bsGrad = bsCtx.createLinearGradient(0, 0, 0, 256);
  bsGrad.addColorStop(0, '#464152');
  bsGrad.addColorStop(0.5, '#35303f');
  bsGrad.addColorStop(1, '#231f2b');
  bsCtx.fillStyle = bsGrad;
  bsCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    bsCtx.fillStyle = randBoss() > 0.5 ? 'rgba(130, 120, 152, 0.14)' : 'rgba(16, 14, 22, 0.24)';
    bsCtx.beginPath();
    bsCtx.arc(randBoss() * 256, randBoss() * 256, 1 + randBoss() * 2.8, 0, Math.PI * 2);
    bsCtx.fill();
  }
  const bossSkin = register(new THREE.CanvasTexture(bsC), true, 1);

  // 25. Boss Lv.10 Ivory Skull Face Map with Red Forehead Gem & Red Eyes (512x512)
  const [bfC, bfCtx] = createCanvas(512, 512);
  bfCtx.fillStyle = '#cfc2ad';
  bfCtx.fillRect(0, 0, 512, 512);
  const bfShade = bfCtx.createRadialGradient(256, 240, 24, 256, 240, 235);
  bfShade.addColorStop(0, 'rgba(244, 236, 220, 0.42)');
  bfShade.addColorStop(0.65, 'rgba(176, 162, 140, 0.28)');
  bfShade.addColorStop(1, 'rgba(68, 56, 52, 0.72)');
  bfCtx.fillStyle = bfShade;
  bfCtx.fillRect(0, 0, 512, 512);

  // Bone fissures & zygomatic arch shading
  bfCtx.strokeStyle = 'rgba(72, 58, 50, 0.52)';
  bfCtx.lineWidth = 3;
  bfCtx.beginPath();
  bfCtx.moveTo(256, 120);
  bfCtx.lineTo(248, 168);
  bfCtx.moveTo(192, 185);
  bfCtx.lineTo(222, 212);
  bfCtx.moveTo(320, 185);
  bfCtx.lineTo(290, 212);
  bfCtx.stroke();

  // Glowing Crimson Diamond Forehead Gem
  bfCtx.fillStyle = '#5f1210';
  bfCtx.beginPath();
  bfCtx.moveTo(256, 152);
  bfCtx.lineTo(272, 178);
  bfCtx.lineTo(256, 204);
  bfCtx.lineTo(240, 178);
  bfCtx.closePath();
  bfCtx.fill();
  const gemGlow = bfCtx.createRadialGradient(256, 178, 2, 256, 178, 22);
  gemGlow.addColorStop(0, '#fff2c2');
  gemGlow.addColorStop(0.45, '#ff3b24');
  gemGlow.addColorStop(1, 'rgba(220, 38, 38, 0)');
  bfCtx.fillStyle = gemGlow;
  bfCtx.beginPath();
  bfCtx.arc(256, 178, 22, 0, Math.PI * 2);
  bfCtx.fill();

  // Deep skull eye sockets & fiery crimson eyes
  for (const ex of [212, 300]) {
    bfCtx.fillStyle = '#120a0c';
    bfCtx.beginPath();
    bfCtx.ellipse(ex, 238, 26, 17, ex < 256 ? 0.2 : -0.2, 0, Math.PI * 2);
    bfCtx.fill();

    const eyeGlow = bfCtx.createRadialGradient(ex, 238, 2, ex, 238, 17);
    eyeGlow.addColorStop(0, '#fff7cc');
    eyeGlow.addColorStop(0.42, '#ff2e1a');
    eyeGlow.addColorStop(1, 'rgba(220, 20, 10, 0)');
    bfCtx.fillStyle = eyeGlow;
    bfCtx.beginPath();
    bfCtx.arc(ex, 238, 17, 0, Math.PI * 2);
    bfCtx.fill();
  }

  // Deep nasal skull cavity
  bfCtx.fillStyle = '#181014';
  bfCtx.beginPath();
  bfCtx.moveTo(256, 256);
  bfCtx.lineTo(240, 292);
  bfCtx.lineTo(256, 286);
  bfCtx.lineTo(272, 292);
  bfCtx.closePath();
  bfCtx.fill();

  // Snarling skeletal jaw & pointed bone teeth
  bfCtx.fillStyle = '#140b0e';
  bfCtx.beginPath();
  bfCtx.roundRect(198, 310, 116, 48, 10);
  bfCtx.fill();
  bfCtx.fillStyle = '#e8dec9';
  for (let t = 0; t < 8; t++) {
    const tx = 208 + t * 13.8;
    const th = t === 0 || t === 7 ? 20 : 14;
    bfCtx.beginPath();
    bfCtx.moveTo(tx - 4.5, 310);
    bfCtx.lineTo(tx + 4.5, 310);
    bfCtx.lineTo(tx, 310 + th);
    bfCtx.closePath();
    bfCtx.fill();

    bfCtx.beginPath();
    bfCtx.moveTo(tx - 4, 358);
    bfCtx.lineTo(tx + 4, 358);
    bfCtx.lineTo(tx, 358 - th * 0.85);
    bfCtx.closePath();
    bfCtx.fill();
  }
  const bossSkullFace = register(new THREE.CanvasTexture(bfC), true, 1);
  bossSkullFace.wrapS = THREE.ClampToEdgeWrapping;
  bossSkullFace.wrapT = THREE.ClampToEdgeWrapping;

  // 26. Boss Lv.10 Obsidian Dark Forged Plate Texture (256x256)
  const [baC, baCtx] = createCanvas(256, 256);
  const baGrad = baCtx.createLinearGradient(0, 0, 256, 256);
  baGrad.addColorStop(0, '#3a3b47');
  baGrad.addColorStop(0.5, '#252630');
  baGrad.addColorStop(1, '#16171f');
  baCtx.fillStyle = baGrad;
  baCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 850; i++) {
    baCtx.strokeStyle = randBoss() > 0.5 ? 'rgba(170, 180, 200, 0.14)' : 'rgba(8, 8, 12, 0.24)';
    baCtx.lineWidth = 1;
    const sx = randBoss() * 256;
    const sy = randBoss() * 256;
    baCtx.beginPath();
    baCtx.moveTo(sx, sy);
    baCtx.lineTo(sx + 10 + randBoss() * 14, sy + (randBoss() - 0.5) * 6);
    baCtx.stroke();
  }
  const bossArmor = register(new THREE.CanvasTexture(baC), true, 1);

  // 27. Boss Lv.10 Tattered Abyssal Bat Wing Texture (256x256)
  const [bwC, bwCtx] = createCanvas(256, 256);
  const bwGrad = bwCtx.createLinearGradient(0, 0, 256, 256);
  bwGrad.addColorStop(0, '#3e1a1c');
  bwGrad.addColorStop(0.55, '#7a3533');
  bwGrad.addColorStop(1, '#4c2020');
  bwCtx.fillStyle = bwGrad;
  bwCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 55; i++) {
    bwCtx.strokeStyle = 'rgba(28, 10, 12, 0.45)';
    bwCtx.lineWidth = 1.6;
    const sx = randBoss() * 256;
    const sy = randBoss() * 256;
    bwCtx.beginPath();
    bwCtx.moveTo(sx, sy);
    bwCtx.quadraticCurveTo(sx + 20, sy + 24, sx + (randBoss() - 0.5) * 65, sy + 52);
    bwCtx.stroke();
  }
  const bossWing = register(new THREE.CanvasTexture(bwC), true, 1);

  return {
    grassColor,
    grassBump,
    grassRoughness,
    barkColor,
    barkBump,
    stoneRockColor,
    stoneRockBump,
    stoneRockRoughness,
    treeLeafColor,
    castleStoneColor,
    castleStoneBump,
    shortsFabric,
    skinDetail,
    faceMap,
    hairMap,
    sparkSprite,
    contactShadow,
    armorSteel,
    armorBump,
    chainmail,
    chainmailBump,
    shieldWood,
    shieldFiligree,
    capeCloth,
    demonSkin,
    demonFace,
    demonWing,
    gryphonFur,
    gryphonFace,
    gryphonWing,
    bossSkin,
    bossSkullFace,
    bossArmor,
    bossWing,
    seraphicTabard,
    featherVane,
    magicRuneRing,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
