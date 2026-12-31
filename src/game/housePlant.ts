import * as THREE from 'three';
import { createTaperedTubeGeometry } from './geometryCraft';

export interface HousePlantRig {
  group: THREE.Group;
  update: (time: number) => void;
  disposables: { dispose: () => void }[];
}

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Paired botanical PBR textures for broad indoor houseplant leaves.
 * Features natural emerald-to-sunlit-green gradation, crisp central midrib,
 * symmetrical curving lateral pinnate veins, and micro-cellular bump/cuticle gloss.
 */
function createLeafTextures(anisotropy: number) {
  const size = 512;

  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return { c, ctx: c.getContext('2d')! };
  };

  const col = mkCanvas();
  const bmp = mkCanvas();
  const rgh = mkCanvas();

  // Base vertical gradient: darker lush base -> vibrant mid -> slightly fresher tip
  const gCol = col.ctx.createLinearGradient(0, size, 0, 0);
  gCol.addColorStop(0.0, '#1f4f28');
  gCol.addColorStop(0.18, '#2d6e35');
  gCol.addColorStop(0.55, '#3f8a42');
  gCol.addColorStop(0.86, '#509e4a');
  gCol.addColorStop(1.0, '#62b053');
  col.ctx.fillStyle = gCol;
  col.ctx.fillRect(0, 0, size, size);

  // Subtle horizontal shade (deeper near midrib groove, brighter across lobes)
  const gEdge = col.ctx.createLinearGradient(0, 0, size, 0);
  gEdge.addColorStop(0.0, 'rgba(20, 48, 22, 0.28)');
  gEdge.addColorStop(0.24, 'rgba(130, 200, 95, 0.14)');
  gEdge.addColorStop(0.46, 'rgba(25, 65, 28, 0.14)');
  gEdge.addColorStop(0.5, 'rgba(16, 48, 20, 0.24)');
  gEdge.addColorStop(0.54, 'rgba(25, 65, 28, 0.14)');
  gEdge.addColorStop(0.76, 'rgba(130, 200, 95, 0.14)');
  gEdge.addColorStop(1.0, 'rgba(20, 48, 22, 0.28)');
  col.ctx.fillStyle = gEdge;
  col.ctx.fillRect(0, 0, size, size);

  // Base bump & roughness canvases (mid gray bump, satin-waxy cuticle roughness)
  bmp.ctx.fillStyle = '#7e7e7e';
  bmp.ctx.fillRect(0, 0, size, size);
  rgh.ctx.fillStyle = '#6e6e6e'; // ~0.43 roughness
  rgh.ctx.fillRect(0, 0, size, size);

  // Organic chlorophyll mottling & fine cellular micro-relief
  const rand = makeSeededRand(91423);
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 2 + rand() * 14;
    const light = rand() > 0.45;
    col.ctx.fillStyle = light
      ? `rgba(128, 198, 92, ${0.02 + rand() * 0.04})`
      : `rgba(18, 52, 22, ${0.03 + rand() * 0.045})`;
    col.ctx.beginPath();
    col.ctx.ellipse(x, y, rad, rad * 0.65, rand() * Math.PI, 0, Math.PI * 2);
    col.ctx.fill();

    bmp.ctx.fillStyle = light ? 'rgba(165,165,165,0.08)' : 'rgba(95,95,95,0.08)';
    bmp.ctx.beginPath();
    bmp.ctx.arc(x, y, rad * 0.45, 0, Math.PI * 2);
    bmp.ctx.fill();

    rgh.ctx.fillStyle = light ? 'rgba(85,85,85,0.12)' : 'rgba(155,155,155,0.12)';
    rgh.ctx.beginPath();
    rgh.ctx.arc(x, y, rad * 0.6, 0, Math.PI * 2);
    rgh.ctx.fill();
  }

  // Secondary curving lateral pinnate veins (left & right pairs)
  const veinPairs = 8;
  for (let i = 0; i < veinPairs; i++) {
    const t = 0.1 + (i / (veinPairs - 1)) * 0.76;
    const startY = size * (1 - t);
    const sweepUp = size * (0.09 + (1 - t) * 0.055);
    const reach = size * (0.44 - Math.pow(Math.max(0, t - 0.35), 1.4) * 0.52);

    for (const side of [-1, 1] as const) {
      const cx1 = size * 0.5 + side * reach * 0.42;
      const cy1 = startY - sweepUp * 0.28;
      const cx2 = size * 0.5 + side * reach * 0.78;
      const cy2 = startY - sweepUp * 0.85;
      const ex = size * 0.5 + side * reach;
      const ey = startY - sweepUp * 1.18;

      const drawVein = (
        ctx: CanvasRenderingContext2D,
        stroke: string,
        width: number,
      ) => {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(size * 0.5, startY);
        ctx.bezierCurveTo(cx1, cy1, cx2, cy2, ex, ey);
        ctx.stroke();
      };

      const w = 4.6 - t * 2.2;
      // Soft dark crease flanking the vein on albedo
      drawVein(col.ctx, 'rgba(20, 56, 22, 0.34)', w + 3.2);
      // Bright yellow-green vein core
      drawVein(col.ctx, 'rgba(138, 198, 102, 0.72)', w);

      // Raised pillowed mesophyll feel along bump map
      drawVein(bmp.ctx, 'rgba(65, 65, 65, 0.45)', w + 5.0);
      drawVein(bmp.ctx, 'rgba(218, 218, 218, 0.75)', w * 0.9);

      // Veins slightly less glossy than waxy blades
      drawVein(rgh.ctx, 'rgba(155, 155, 155, 0.55)', w + 1.5);
    }
  }

  // Prominent tapered central midrib vein running from stem base to tip
  const drawMidrib = (ctx: CanvasRenderingContext2D, color: string, wBase: number, wTip: number) => {
    const steps = 28;
    for (let s = 0; s < steps; s++) {
      const f = s / steps;
      const y0 = size * (1 - f * 0.96);
      const y1 = size * (1 - ((s + 1) / steps) * 0.96);
      ctx.strokeStyle = color;
      ctx.lineWidth = wBase * (1 - f) + wTip * f;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(size * 0.5, y0);
      ctx.lineTo(size * 0.5, y1);
      ctx.stroke();
    }
  };
  drawMidrib(col.ctx, 'rgba(18, 52, 20, 0.32)', 20, 3);
  drawMidrib(col.ctx, 'rgba(156, 212, 114, 0.88)', 11, 1.8);
  drawMidrib(bmp.ctx, 'rgba(55, 55, 55, 0.42)', 22, 4);
  drawMidrib(bmp.ctx, 'rgba(245, 245, 245, 0.95)', 11, 2);
  drawMidrib(rgh.ctx, 'rgba(165, 165, 165, 0.65)', 13, 3);

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = anisotropy;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  return {
    map: mkTex(col.c, true),
    bumpMap: mkTex(bmp.c, false),
    roughnessMap: mkTex(rgh.c, false),
  };
}

/**
 * Paired hand-thrown glazed stoneware ceramic textures with wheel-throwing lines,
 * warm mineral speckles, and natural glaze drip shading near the rim.
 */
function createCeramicPotTextures(anisotropy: number) {
  const size = 512;
  const col = document.createElement('canvas');
  col.width = col.height = size;
  const cCtx = col.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = bmp.height = size;
  const bCtx = bmp.getContext('2d')!;

  const rgh = document.createElement('canvas');
  rgh.width = rgh.height = size;
  const rCtx = rgh.getContext('2d')!;

  // Warm cream-to-terracotta artisan ceramic gradient
  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, '#c8734d'); // warm terracotta lip glaze
  grad.addColorStop(0.14, '#e5d4be'); // dipped satin cream glaze
  grad.addColorStop(0.68, '#d9c2a5');
  grad.addColorStop(0.84, '#b86844'); // exposed warm stoneware clay band
  grad.addColorStop(1.0, '#9e5333');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Glossy glazed upper body (darker roughness = glossier), raw clay lower band (lighter = matte)
  const rGrad = rCtx.createLinearGradient(0, 0, 0, size);
  rGrad.addColorStop(0.0, '#3a3a3a');
  rGrad.addColorStop(0.75, '#464646');
  rGrad.addColorStop(0.83, '#c8c8c8');
  rGrad.addColorStop(1.0, '#d8d8d8');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, size, size);

  // Subtle horizontal wheel-throwing grooves
  const rand = makeSeededRand(55211);
  for (let y = 0; y < size; y += 3) {
    const wave = Math.sin(y * 0.14) * 0.5 + Math.sin(y * 0.37) * 0.3;
    const alpha = 0.03 + Math.abs(wave) * 0.05;
    cCtx.fillStyle = wave > 0 ? `rgba(255,248,236,${alpha})` : `rgba(80,45,25,${alpha})`;
    cCtx.fillRect(0, y, size, 2);

    const bVal = Math.round(128 + wave * 34);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 2);
  }

  // Natural stoneware mineral flecks
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.2;
    cCtx.fillStyle = `rgba(74, 48, 32, ${0.14 + rand() * 0.25})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = 'rgba(72,72,72,0.35)';
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    bCtx.fill();
  }

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = anisotropy;
    return t;
  };

  return {
    map: mkTex(col, true),
    bumpMap: mkTex(bmp, false),
    roughnessMap: mkTex(rgh, false),
  };
}

/**
 * Rich matte potting soil texture with organic loam variation, bark streaks,
 * and fine mineral/perlite granules.
 */
function createSoilTextures(anisotropy: number) {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = col.height = size;
  const cCtx = col.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = bmp.height = size;
  const bCtx = bmp.getContext('2d')!;

  cCtx.fillStyle = '#332216';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  const rand = makeSeededRand(77412);
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.8;
    const roll = rand();
    if (roll < 0.04) {
      // Tiny pale perlite mineral fleck
      cCtx.fillStyle = `rgba(218, 206, 186, ${0.45 + rand() * 0.4})`;
      bCtx.fillStyle = 'rgba(235,235,235,0.85)';
    } else if (roll < 0.35) {
      cCtx.fillStyle = `rgba(88, 60, 38, ${0.35 + rand() * 0.4})`;
      bCtx.fillStyle = 'rgba(185,185,185,0.6)';
    } else {
      cCtx.fillStyle = `rgba(28, 17, 10, ${0.4 + rand() * 0.4})`;
      bCtx.fillStyle = 'rgba(35,35,35,0.6)';
    }
    cCtx.beginPath();
    cCtx.ellipse(x, y, r, r * (0.5 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();
  }

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    return t;
  };

  return {
    map: mkTex(col, true),
    bumpMap: mkTex(bmp, false),
  };
}

/**
 * Generates a solid, volumetric, double-walled sculpted leaf BufferGeometry:
 * - Heart-broad ovate blade contour with delicate acuminate drip-tip
 * - Smooth organic curved edges with subtle margin wave unique per seed
 * - Natural longitudinal arch/droop + V-cupped cross section
 * - Real 3D blade thickness (thickest along midrib, feather-thin along rim)
 * - Raised central midrib ridge visible on both upper crease & underside
 */
function createSculptedLeafGeometry(opts: {
  length: number;
  width: number;
  arch: number;
  droop: number;
  cupDepth: number;
  waveAmp: number;
  asym: number;
  seed: number;
}): THREE.BufferGeometry {
  const segU = 16; // along length (base -> tip)
  const segV = 10; // across width (left margin -> right margin)

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalSurface = (u: number, v: number, isTop: boolean) => {
    // Broad botanical contour: rounded heart/cordate base widening quickly, curving cleanly to pointed tip
    let halfW: number;
    if (u < 0.08) {
      // Subtle rounded cordate lobe behind attachment point
      halfW = Math.sin((u / 0.08) * Math.PI * 0.5) * 0.38;
    } else {
      const t = (u - 0.08) / 0.92;
      // Full lush mid-blade, smoothly tapering to a fine pointed tip
      halfW = Math.pow(1 - t, 1.38) * (0.38 + Math.sin(Math.pow(t, 0.58) * Math.PI) * 0.68);
    }
    if (u > 0.98) halfW *= (1 - u) / 0.02;

    const absV = Math.abs(v);
    const localHalfW = halfW * opts.width;
    const x = v * localHalfW + Math.sin(u * Math.PI) * opts.asym * opts.width;

    // Cordate base dip near midrib
    const baseDip = u < 0.12 ? -Math.sin(absV * Math.PI) * (1 - u / 0.12) * 0.055 * opts.length : 0;
    const z = u * opts.length + baseDip;

    // Longitudinal graceful arch rising then drooping cleanly at the tip
    const archY = Math.sin(u * Math.PI) * opts.arch - Math.pow(u, 2.2) * opts.droop;

    // Cross-sectional natural V-cupping + subtle pillowed lobe arch
    const cupY = Math.pow(absV, 1.45) * opts.cupDepth * (0.45 + Math.sin(u * Math.PI) * 0.65);

    // Subtle organic edge ripple
    const edgeWave =
      Math.pow(absV, 1.8) *
      Math.sin(u * Math.PI * 3.4 + opts.seed) *
      opts.waveAmp *
      opts.length;

    // Midrib structural ridge (slightly recessed groove on top, pronounced spine underneath)
    const midribBand = Math.exp(-v * v * 28) * (1 - u * 0.78);
    const thickness =
      (0.004 + (1 - absV * 0.85) * 0.009) * (1 - u * 0.62) + midribBand * 0.015;

    let y = archY + cupY + edgeWave;
    if (isTop) {
      // Gentle upper central crease framing the raised midrib
      y += thickness * 0.5 - midribBand * 0.0055;
    } else {
      // Pronounced rounded midrib vein spine underneath
      y -= thickness * 0.5 + midribBand * 0.014;
    }

    return { x, y, z };
  };

  const stride = segV + 1;
  // Top surface vertices: [0 .. (segU+1)*(segV+1) - 1]
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = (iv / segV) * 2 - 1;
      const p = evalSurface(u, v, true);
      positions.push(p.x, p.y, p.z);
      uvs.push(iv / segV, u);
    }
  }
  const bottomOffset = (segU + 1) * stride;
  // Bottom surface vertices
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = (iv / segV) * 2 - 1;
      const p = evalSurface(u, v, false);
      positions.push(p.x, p.y, p.z);
      uvs.push(iv / segV, u);
    }
  }

  // Triangulate top (outward normal +Y)
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Triangulate bottom (outward normal -Y)
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = bottomOffset + iu * stride + iv;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Stitch delicate edge margin sealing top & bottom blades cleanly into one solid shell
  for (let iu = 0; iu < segU; iu++) {
    // Left edge (iv = 0)
    const tl0 = iu * stride;
    const tl1 = (iu + 1) * stride;
    const bl0 = bottomOffset + tl0;
    const bl1 = bottomOffset + tl1;
    indices.push(tl0, bl0, tl1, tl1, bl0, bl1);

    // Right edge (iv = segV)
    const tr0 = iu * stride + segV;
    const tr1 = (iu + 1) * stride + segV;
    const br0 = bottomOffset + tr0;
    const br1 = bottomOffset + tr1;
    indices.push(tr0, tr1, br0, tr1, br1, br0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface LeafSwayHandle {
  stemPivot: THREE.Group;
  leafPivot: THREE.Group;
  baseStemRotX: number;
  baseStemRotZ: number;
  baseLeafRotX: number;
  baseLeafRotZ: number;
  phase: number;
  amp: number;
  speed: number;
}

/**
 * High-craft procedural potted houseplant serving as the Mouse Home visual benchmark:
 * - Hollow hand-thrown glazed ceramic pot with thick rolled rim & inner cavity + saucer
 * - Domed matte potting soil with granular clumps & river pebbles (InstancedMesh)
 * - 12 branching tapered curved stems meeting leaf bases via sculpted collar nodes
 * - 12 volumetric sculpted curved leaves with paired vein/bump/roughness textures & wind sway
 */
export function buildHousePlant(
  contactShadowTex: THREE.Texture,
  anisotropy = 4,
): HousePlantRig {
  const disposables: { dispose: () => void }[] = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.name = 'house_plant';

  // Soft contact shadow directly beneath saucer
  const shadow = new THREE.Mesh(
    trackG(new THREE.PlaneGeometry(1.42, 1.42)),
    trackM(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    ),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  // === Textures ===
  const leafTex = createLeafTextures(anisotropy);
  const potTex = createCeramicPotTextures(anisotropy);
  const soilTex = createSoilTextures(anisotropy);
  disposables.push(
    leafTex.map,
    leafTex.bumpMap,
    leafTex.roughnessMap,
    potTex.map,
    potTex.bumpMap,
    potTex.roughnessMap,
    soilTex.map,
    soilTex.bumpMap,
  );

  // === Ceramic drip saucer (matte unglazed terracotta inner ring contrast) ===
  const saucerProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.41, 0.055),
    new THREE.Vector2(0.425, 0.088),
    new THREE.Vector2(0.39, 0.095),
    new THREE.Vector2(0.355, 0.042),
    new THREE.Vector2(0.0, 0.036),
  ];
  const saucerMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xa96243,
      roughness: 0.72,
      clearcoat: 0.14,
      clearcoatRoughness: 0.52,
    }),
  );
  const saucer = new THREE.Mesh(trackG(new THREE.LatheGeometry(saucerProfile, 32)), saucerMat);
  saucer.castShadow = true;
  saucer.receiveShadow = true;
  group.add(saucer);

  // === Hollow glazed ceramic pot (outer belly -> thick rounded lip -> recessed interior wall!) ===
  const potProfile = [
    new THREE.Vector2(0.0, 0.04),     // outer bottom center
    new THREE.Vector2(0.27, 0.04),    // foot base outer edge
    new THREE.Vector2(0.285, 0.068),  // subtle stoneware foot ring
    new THREE.Vector2(0.37, 0.18),    // lower curved belly
    new THREE.Vector2(0.455, 0.34),   // fullest belly curve
    new THREE.Vector2(0.468, 0.48),   // shoulder
    new THREE.Vector2(0.435, 0.61),   // subtle neck tuck
    new THREE.Vector2(0.455, 0.655),  // rolled rim outer flare
    new THREE.Vector2(0.458, 0.688),  // outer top edge
    new THREE.Vector2(0.428, 0.708),  // thick rounded lip crown
    new THREE.Vector2(0.39, 0.692),   // inner lip curve
    new THREE.Vector2(0.378, 0.652),  // inner rim wall drop
    new THREE.Vector2(0.37, 0.42),    // deep inner cavity wall
    new THREE.Vector2(0.0, 0.42),     // inner bottom seal
  ];
  const potMat = trackM(
    new THREE.MeshPhysicalMaterial({
      map: potTex.map,
      bumpMap: potTex.bumpMap,
      bumpScale: 0.016,
      roughnessMap: potTex.roughnessMap,
      roughness: 0.65,
      metalness: 0.02,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
    }),
  );
  const pot = new THREE.Mesh(trackG(new THREE.LatheGeometry(potProfile, 36)), potMat);
  pot.castShadow = true;
  pot.receiveShadow = true;
  group.add(pot);

  // Dark inner glaze shadow band just above soil line for convincing interior depth
  const innerRimBand = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.382, 0.374, 0.11, 28, 1, true)),
    trackM(
      new THREE.MeshStandardMaterial({
        color: 0x3b2820,
        roughness: 0.85,
        side: THREE.BackSide,
      }),
    ),
  );
  innerRimBand.position.y = 0.615;
  group.add(innerRimBand);

  // === Contoured matte potting soil mound sitting inside the hollow pot rim ===
  const soilGeo = trackG(new THREE.SphereGeometry(0.39, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.42));
  const sPos = soilGeo.attributes.position;
  const soilRand = makeSeededRand(33819);
  for (let i = 0; i < sPos.count; i++) {
    const px = sPos.getX(i);
    const py = sPos.getY(i);
    const pz = sPos.getZ(i);
    const r = Math.hypot(px, pz);
    const bump = (soilRand() - 0.5) * 0.022 * Math.min(1, r / 0.25);
    sPos.setY(i, py * 0.32 + bump);
  }
  soilGeo.computeVertexNormals();
  const soilMat = trackM(
    new THREE.MeshStandardMaterial({
      map: soilTex.map,
      bumpMap: soilTex.bumpMap,
      bumpScale: 0.036,
      roughness: 0.98,
      metalness: 0.0,
    }),
  );
  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.position.y = 0.495;
  soil.receiveShadow = true;
  group.add(soil);

  // Soil clumps & smooth natural top-dressing river pebbles via InstancedMesh
  const clumpGeo = trackG(new THREE.DodecahedronGeometry(0.032, 1));
  const clumpMat = trackM(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
  const clumpCount = 30;
  const clumps = new THREE.InstancedMesh(clumpGeo, clumpMat, clumpCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const cRand = makeSeededRand(18422);
  for (let i = 0; i < clumpCount; i++) {
    const ang = cRand() * Math.PI * 2;
    const dist = 0.08 + Math.sqrt(cRand()) * 0.265;
    const moundY = 0.618 - Math.pow(dist / 0.38, 2) * 0.048;
    dummy.position.set(Math.cos(ang) * dist, moundY, Math.sin(ang) * dist);
    dummy.rotation.set(cRand() * Math.PI, cRand() * Math.PI, cRand() * Math.PI);
    const sx = 0.65 + cRand() * 1.15;
    const sy = 0.38 + cRand() * 0.45;
    const sz = 0.65 + cRand() * 1.05;
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    clumps.setMatrixAt(i, dummy.matrix);

    if (i < 9) {
      // Smooth warm gray/tan river pebbles
      const pColors = [0x8b8175, 0x9e9487, 0x73685e, 0xb0a390];
      tint.setHex(pColors[i % pColors.length]);
    } else {
      // Dark rich soil clods
      const dColors = [0x3b2719, 0x4a3120, 0x2c1c12, 0x563925];
      tint.setHex(dColors[i % dColors.length]);
    }
    clumps.setColorAt(i, tint);
  }
  clumps.instanceMatrix.needsUpdate = true;
  if (clumps.instanceColor) clumps.instanceColor.needsUpdate = true;
  clumps.computeBoundingSphere();
  clumps.receiveShadow = true;
  clumps.castShadow = true;
  group.add(clumps);

  // === Stem & Leaf Shared Materials (slightly darker olive-green stems vs vibrant varied leaves) ===
  const stemMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0x2b5830,
      roughness: 0.68,
      clearcoat: 0.14,
      clearcoatRoughness: 0.46,
    }),
  );
  const sheathMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x356936,
      roughness: 0.62,
    }),
  );

  // Three lush chlorophyll tiers for rich botanical depth
  const leafMats = [0xd8f0d0, 0xeef9e6, 0xc4e0c0].map((tintHex, idx) =>
    trackM(
      new THREE.MeshPhysicalMaterial({
        color: tintHex,
        map: leafTex.map,
        bumpMap: leafTex.bumpMap,
        bumpScale: 0.028,
        roughnessMap: leafTex.roughnessMap,
        roughness: 0.48 + idx * 0.04,
        metalness: 0.0,
        clearcoat: 0.3,
        clearcoatRoughness: 0.34,
        sheen: 0.18,
        sheenColor: new THREE.Color(0xbce8a8),
        sheenRoughness: 0.58,
      }),
    ),
  );

  // Root collar / central crown cluster where stems branch organically from soil
  const crown = new THREE.Group();
  crown.position.y = 0.585;
  group.add(crown);

  const mainCollarGeo = trackG(new THREE.CylinderGeometry(0.052, 0.088, 0.14, 12));
  const mainCollar = new THREE.Mesh(mainCollarGeo, stemMat);
  mainCollar.position.y = 0.045;
  mainCollar.castShadow = true;
  crown.add(mainCollar);

  // Branching stems + sculpted volumetric leaves arranged in 3 natural botanical tiers
  interface LeafSpec {
    angle: number;
    tier: 0 | 1 | 2; // 0: upright inner young, 1: arching mid, 2: outer sweeping
    stemLen: number;
    stemSpread: number;
    stemBaseR: number;
    leafLen: number;
    leafWidth: number;
    leafPitch: number;
    leafRoll: number;
    arch: number;
    droop: number;
    cupDepth: number;
    asym: number;
    matIdx: number;
    seed: number;
  }

  const specs: LeafSpec[] = [
    // Inner upright young shoots (3)
    { angle: 0.35,  tier: 0, stemLen: 0.78, stemSpread: 0.16, stemBaseR: 0.022, leafLen: 0.48, leafWidth: 0.165, leafPitch: -0.78, leafRoll: 0.08, arch: 0.06, droop: 0.05, cupDepth: 0.055, asym: 0.03, matIdx: 1, seed: 1.1 },
    { angle: 2.45,  tier: 0, stemLen: 0.7,  stemSpread: 0.19, stemBaseR: 0.021, leafLen: 0.44, leafWidth: 0.155, leafPitch: -0.66, leafRoll: -0.09, arch: 0.05, droop: 0.06, cupDepth: 0.05,  asym: -0.04, matIdx: 1, seed: 2.4 },
    { angle: 4.55,  tier: 0, stemLen: 0.84, stemSpread: 0.15, stemBaseR: 0.022, leafLen: 0.5,  leafWidth: 0.175, leafPitch: -0.82, leafRoll: 0.04, arch: 0.065, droop: 0.055, cupDepth: 0.06, asym: 0.02, matIdx: 0, seed: 3.7 },
    // Mid lush canopy (5)
    { angle: 0.0,   tier: 1, stemLen: 0.58, stemSpread: 0.34, stemBaseR: 0.028, leafLen: 0.58, leafWidth: 0.215, leafPitch: -0.34, leafRoll: 0.12, arch: 0.08, droop: 0.13, cupDepth: 0.06,  asym: 0.04, matIdx: 0, seed: 4.2 },
    { angle: 1.28,  tier: 1, stemLen: 0.62, stemSpread: 0.36, stemBaseR: 0.028, leafLen: 0.6,  leafWidth: 0.225, leafPitch: -0.28, leafRoll: -0.1, arch: 0.075, droop: 0.14, cupDepth: 0.065, asym: -0.03, matIdx: 2, seed: 5.5 },
    { angle: 2.52,  tier: 1, stemLen: 0.56, stemSpread: 0.33, stemBaseR: 0.026, leafLen: 0.54, leafWidth: 0.205, leafPitch: -0.38, leafRoll: 0.09, arch: 0.07, droop: 0.12, cupDepth: 0.058, asym: 0.02, matIdx: 0, seed: 6.8 },
    { angle: 3.8,   tier: 1, stemLen: 0.64, stemSpread: 0.38, stemBaseR: 0.028, leafLen: 0.61, leafWidth: 0.22,  leafPitch: -0.3,  leafRoll: -0.11, arch: 0.082, droop: 0.135, cupDepth: 0.062, asym: -0.04, matIdx: 1, seed: 7.9 },
    { angle: 5.05,  tier: 1, stemLen: 0.59, stemSpread: 0.35, stemBaseR: 0.027, leafLen: 0.56, leafWidth: 0.21,  leafPitch: -0.35, leafRoll: 0.07, arch: 0.076, droop: 0.125, cupDepth: 0.055, asym: 0.03, matIdx: 2, seed: 8.3 },
    // Outer graceful draping tier (4)
    { angle: 0.68,  tier: 2, stemLen: 0.44, stemSpread: 0.48, stemBaseR: 0.03,  leafLen: 0.62, leafWidth: 0.23,  leafPitch: 0.08,  leafRoll: 0.1,  arch: 0.07, droop: 0.19, cupDepth: 0.062, asym: 0.05, matIdx: 2, seed: 9.1 },
    { angle: 2.08,  tier: 2, stemLen: 0.42, stemSpread: 0.46, stemBaseR: 0.029, leafLen: 0.58, leafWidth: 0.22,  leafPitch: 0.12,  leafRoll: -0.12, arch: 0.065, droop: 0.18, cupDepth: 0.058, asym: -0.04, matIdx: 2, seed: 10.6 },
    { angle: 3.38,  tier: 2, stemLen: 0.46, stemSpread: 0.5,  stemBaseR: 0.03,  leafLen: 0.64, leafWidth: 0.235, leafPitch: 0.06,  leafRoll: 0.08, arch: 0.072, droop: 0.2,  cupDepth: 0.064, asym: 0.03, matIdx: 0, seed: 11.4 },
    { angle: 5.72,  tier: 2, stemLen: 0.43, stemSpread: 0.47, stemBaseR: 0.029, leafLen: 0.6,  leafWidth: 0.225, leafPitch: 0.1,   leafRoll: -0.08, arch: 0.068, droop: 0.185, cupDepth: 0.06, asym: -0.03, matIdx: 2, seed: 12.8 },
  ];

  const swayHandles: LeafSwayHandle[] = [];
  const sheathGeo = trackG(new THREE.CylinderGeometry(0.017, 0.028, 0.075, 10));

  for (const sp of specs) {
    // Stem pivot anchored right at the crown/soil junction
    const stemPivot = new THREE.Group();
    const baseOffR = 0.02 + sp.tier * 0.016;
    stemPivot.position.set(Math.cos(sp.angle) * baseOffR, 0.02, Math.sin(sp.angle) * baseOffR);
    // Orient local +Z outward along sp.angle so stem arches cleanly forward in local ZY plane
    stemPivot.rotation.y = Math.atan2(Math.cos(sp.angle), Math.sin(sp.angle));

    // Natural graceful curved petiole stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(sp.asym * 0.05, sp.stemLen * 0.46, sp.stemSpread * 0.26),
      new THREE.Vector3(sp.asym * 0.08, sp.stemLen * 0.85, sp.stemSpread * 0.72),
      new THREE.Vector3(0, sp.stemLen, sp.stemSpread),
    ]);
    const stemGeo = trackG(
      createTaperedTubeGeometry(
        stemCurve,
        14,
        8,
        (t) => sp.stemBaseR * (1 - t * 0.48),
        true,
      ),
    );
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.castShadow = true;
    stemMesh.receiveShadow = true;
    stemPivot.add(stemMesh);

    // Leaf pivot anchored EXACTLY at stem tip for seamless petiole-to-blade attachment
    const leafPivot = new THREE.Group();
    leafPivot.position.set(0, sp.stemLen - 0.008, sp.stemSpread - 0.006);
    leafPivot.rotation.set(sp.leafPitch, 0, sp.leafRoll);

    // Sculpted collar sheath joining petiole into midrib cleanly (zero floating gap)
    const sheath = new THREE.Mesh(sheathGeo, sheathMat);
    sheath.rotation.x = Math.PI / 2 - 0.14;
    sheath.position.set(0, -0.006, 0.02);
    sheath.castShadow = true;
    leafPivot.add(sheath);

    // Volumetric 3D sculpted curved leaf blade
    const leafGeo = trackG(
      createSculptedLeafGeometry({
        length: sp.leafLen,
        width: sp.leafWidth,
        arch: sp.arch,
        droop: sp.droop,
        cupDepth: sp.cupDepth,
        waveAmp: 0.018,
        asym: sp.asym,
        seed: sp.seed,
      }),
    );
    const leafMesh = new THREE.Mesh(leafGeo, leafMats[sp.matIdx]);
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;
    leafPivot.add(leafMesh);

    stemPivot.add(leafPivot);
    crown.add(stemPivot);

    swayHandles.push({
      stemPivot,
      leafPivot,
      baseStemRotX: stemPivot.rotation.x,
      baseStemRotZ: stemPivot.rotation.z,
      baseLeafRotX: leafPivot.rotation.x,
      baseLeafRotZ: leafPivot.rotation.z,
      phase: sp.seed * 0.9,
      amp: sp.tier === 0 ? 0.024 : sp.tier === 1 ? 0.032 : 0.04,
      speed: 1.1 + (sp.tier * 0.18) + (sp.seed % 0.4),
    });
  }

  const update = (time: number) => {
    for (const h of swayHandles) {
      const breeze = Math.sin(time * h.speed + h.phase);
      const gust = Math.sin(time * 0.55 + h.phase * 0.4) * 0.5 + 0.5;
      const s = breeze * (0.65 + gust * 0.55);
      // Gentle stem bend + slightly delayed tip flutter so leaf tips visibly breathe in the breeze
      h.stemPivot.rotation.x = h.baseStemRotX + s * h.amp * 0.52;
      h.stemPivot.rotation.z = h.baseStemRotZ + Math.cos(time * h.speed * 0.8 + h.phase) * h.amp * 0.45;
      const tipWave = Math.sin(time * h.speed * 1.18 + h.phase - 0.65);
      h.leafPivot.rotation.x = h.baseLeafRotX + tipWave * h.amp * 1.25;
      h.leafPivot.rotation.z = h.baseLeafRotZ + Math.cos(time * h.speed * 0.92 + h.phase - 0.4) * h.amp * 0.95;
    }
  };

  return { group, update, disposables };
}
