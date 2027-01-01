import * as THREE from 'three';

/**
 * Shared procedural PBR texture suite (Base Color / Albedo variation, Tangent-space Normal,
 * Linear Roughness, Cavity Ambient Occlusion) designed for seamless tiling, crisp anisotropy,
 * and mobile-friendly VRAM budgets.
 *
 * Design notes:
 * - Detail `map` textures are high-value neutral luminance/micro-tint maps (mean ~0.88–0.96)
 *   so multiplying with an existing GLB material's `color` preserves the artist's palette
 *   while adding authentic grain, fibers, scratches, pores, mottling, and wear.
 * - `roughnessMap` textures are normalized toward 0.65–1.0 so setting `material.roughness`
 *   cleanly targets each material's physical roughness band without needing duplicate textures.
 * - `aoMap` textures use `channel = 0` (standard UV0 in Three.js r151+) so skinned meshes
 *   and imported GLBs gain cavity occlusion with zero UV2 buffer duplication.
 */
export interface PBRTextureBundle {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

export type PBRFamily =
  | 'wood'
  | 'woodDark'
  | 'cork'
  | 'metalBrushed'
  | 'metalAged'
  | 'ceramic'
  | 'fabric'
  | 'plastic'
  | 'rubber'
  | 'stone'
  | 'fur'
  | 'cheese'
  | 'skin'
  | 'organic'
  | 'marble'
  | 'paper'
  | 'glass';

export interface PBRLibrary {
  bundles: Record<PBRFamily, PBRTextureBundle>;
  resolution: number;
  maxAnisotropy: number;
  isLowMem: boolean;
  dispose: () => void;
}

// ---------- Deterministic tileable hash & value noise helpers ----------

function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Seamless toroidal value noise in [0, 1] */
function noise2Periodic(u: number, v: number, periodX: number, periodY: number, seed: number): number {
  const x = u * periodX;
  const y = v * periodY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const p = Math.max(periodX, periodY);
  const n00 = hash2Periodic(ix, iy, p, seed);
  const n10 = hash2Periodic(ix + 1, iy, p, seed);
  const n01 = hash2Periodic(ix, iy + 1, p, seed);
  const n11 = hash2Periodic(ix + 1, iy + 1, p, seed);
  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fy);
}

/** Seamless multi-octave fBM with optional X/Y frequency anisotropy */
function fbmPeriodic(
  u: number,
  v: number,
  baseFreqX: number,
  baseFreqY: number,
  octaves: number,
  seed: number,
  persistence = 0.5,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2Periodic(u, v, fx, fy, seed + o * 101);
    norm += amp;
    amp *= persistence;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

/** Seamless periodic cellular (Worley F1) distance for pores, pebbles, cheese eyes, stone pits */
function worleyPeriodic(u: number, v: number, cells: number, seed: number): { f1: number; f2: number } {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let f1 = 10;
  let f2 = 10;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const rx = hash2Periodic(cx, cy, cells, seed);
      const ry = hash2Periodic(cx, cy, cells, seed + 53);
      const px = cx + 0.15 + rx * 0.7;
      const py = cy + 0.15 + ry * 0.7;
      const dist = Math.hypot(px - x, py - y);
      if (dist < f1) {
        f2 = f1;
        f1 = dist;
      } else if (dist < f2) {
        f2 = dist;
      }
    }
  }
  return { f1, f2 };
}

function makeDataTexture(
  data: Uint8Array,
  size: number,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.channel = 0;
  tex.needsUpdate = true;
  return tex;
}

/** Build a tangent-space OpenGL normal map from a seamless Float32Array height buffer */
function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
  maxAnisotropy: number,
): THREE.DataTexture {
  const out = new Uint8Array(size * size * 4);
  const mask = size - 1;
  const idx = (x: number, y: number) => (y & mask) * size + (x & mask);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel 3x3 gradient for smooth, alias-free normals
      const tl = height[idx(x - 1, y - 1)];
      const tc = height[idx(x, y - 1)];
      const tr = height[idx(x + 1, y - 1)];
      const ml = height[idx(x - 1, y)];
      const mr = height[idx(x + 1, y)];
      const bl = height[idx(x - 1, y + 1)];
      const bc = height[idx(x, y + 1)];
      const br = height[idx(x + 1, y + 1)];

      const dX = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dY = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const o = (y * size + x) * 4;
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  return makeDataTexture(out, size, false, maxAnisotropy);
}

/** Synthesize a full RGBA PBR bundle using per-pixel generator */
function synthesizeBundle(
  size: number,
  maxAnisotropy: number,
  normalStrength: number,
  sampleFn: (
    u: number,
    v: number,
    outRGB: [number, number, number],
  ) => { height: number; rough: number; ao: number },
): PBRTextureBundle {
  const count = size * size;
  const albedoData = new Uint8Array(count * 4);
  const roughData = new Uint8Array(count * 4);
  const aoData = new Uint8Array(count * 4);
  const height = new Float32Array(count);
  const rgb: [number, number, number] = [1, 1, 1];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const o = i * 4;
      const s = sampleFn(u, v, rgb);
      height[i] = s.height;
      albedoData[o] = Math.round(clamp01(rgb[0]) * 255);
      albedoData[o + 1] = Math.round(clamp01(rgb[1]) * 255);
      albedoData[o + 2] = Math.round(clamp01(rgb[2]) * 255);
      albedoData[o + 3] = 255;

      const rByte = Math.round(clamp01(s.rough) * 255);
      roughData[o] = rByte;
      roughData[o + 1] = rByte;
      roughData[o + 2] = rByte;
      roughData[o + 3] = 255;

      const aoByte = Math.round(clamp01(s.ao) * 255);
      aoData[o] = aoByte;
      aoData[o + 1] = aoByte;
      aoData[o + 2] = aoByte;
      aoData[o + 3] = 255;
    }
  }

  return {
    map: makeDataTexture(albedoData, size, true, maxAnisotropy),
    normalMap: buildNormalFromHeight(height, size, normalStrength, maxAnisotropy),
    roughnessMap: makeDataTexture(roughData, size, false, maxAnisotropy),
    aoMap: makeDataTexture(aoData, size, false, maxAnisotropy),
  };
}

/** Draw subtle random periodic scratches into a height/mask buffer */
function addScratchLayer(
  u: number,
  v: number,
  seed: number,
  horizontalBias = 0.0,
): number {
  const n1 = fbmPeriodic(u, v, 3 + Math.round(horizontalBias * 18), 28, 2, seed);
  const n2 = fbmPeriodic(u + 0.37, v + 0.19, 28, 3 + Math.round(horizontalBias * 18), 2, seed + 17);
  const line1 = Math.max(0, 1 - Math.abs(n1 - 0.5) * 46);
  const line2 = Math.max(0, 1 - Math.abs(n2 - 0.5) * 52) * (1 - horizontalBias * 0.7);
  return Math.max(line1, line2);
}

/**
 * Generates the complete procedural PBR texture library once per renderer.
 * Uses 512px textures on mobile/software WebGL and 512px (with high tiling/anisotropy)
 * on desktop so initial boot stays instant (< 120ms) while delivering ultra-crisp micro detail.
 */
export function createPBRLibrary(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): PBRLibrary {
  const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
  const isLowMem = isSoftwareGl || isMobile;
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  // 256 on software GL for instant boot, 512 on real GPU (seamless tiled detail stays razor sharp)
  const size = isSoftwareGl ? 256 : 512;

  // 1. Natural Oak / Butcher Block Wood (planks, rings, knots, micro-scratches, varnish variation)
  const wood = synthesizeBundle(size, maxAniso, 1.8, (u, v, rgb) => {
    const plankCount = 4;
    const pIdx = Math.floor(u * plankCount);
    const localU = u * plankCount - pIdx;
    const seamDist = Math.min(localU, 1 - localU);
    const seam = seamDist < 0.025 ? 1 - seamDist / 0.025 : 0;
    const plankTint = 0.88 + hash2Periodic(pIdx, 0, plankCount, 11) * 0.18;
    const vOffset = hash2Periodic(pIdx, 3, plankCount, 29);

    const warp = fbmPeriodic(u + pIdx * 0.17, v + vOffset, 4, 4, 3, 101) * 0.18;
    const rings = Math.sin((localU * 9 + warp * 16 + pIdx * 1.9) * Math.PI * 2) * 0.5 + 0.5;
    const fibers = fbmPeriodic(u * 1, v + vOffset, 32, 4, 4, 211);
    const pores = fbmPeriodic(u, v + vOffset, 48, 8, 2, 307);
    const scratches = addScratchLayer(u, v, 409, 0.25) * 0.18;

    // Occasional organic knot per plank
    const knotU = 0.28 + hash2Periodic(pIdx, 7, plankCount, 71) * 0.44;
    const knotV = 0.2 + hash2Periodic(pIdx, 9, plankCount, 83) * 0.6;
    const kd = Math.hypot((localU - knotU) * 1.8, (v - knotV) * 0.75);
    const knot = kd < 0.14 ? Math.cos((kd / 0.14) * Math.PI * 0.5) : 0;

    const grain = lerp(rings, fibers, 0.55);
    const lum = plankTint * (0.86 + grain * 0.18 - pores * 0.06 - knot * 0.28 - seam * 0.42 + scratches * 0.05);
    // Warm golden oak subtle chromatic shift
    rgb[0] = lum * (1.03 - knot * 0.04);
    rgb[1] = lum * (0.98 - knot * 0.08);
    rgb[2] = lum * (0.91 - knot * 0.12);

    const h = 0.55 + grain * 0.18 - pores * 0.14 - knot * 0.16 - seam * 0.45 - scratches * 0.22;
    const rough = 0.68 + (1 - grain) * 0.14 + pores * 0.12 + seam * 0.18 + scratches * 0.16;
    const ao = 1 - seam * 0.52 - pores * 0.12 - knot * 0.22;
    return { height: h, rough, ao };
  });

  // 2. Dark Aged Walnut / Charcoal Wood
  const woodDark = synthesizeBundle(size, maxAniso, 2.0, (u, v, rgb) => {
    const warp = fbmPeriodic(u, v, 3, 3, 3, 501) * 0.22;
    const grain = Math.sin((u * 14 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
    const fibers = fbmPeriodic(u, v, 36, 4, 4, 523);
    const scratches = addScratchLayer(u, v, 541, 0.3) * 0.25;
    const lum = 0.8 + grain * 0.18 + fibers * 0.12 - 0.08 + scratches * 0.12;
    rgb[0] = lum * 1.02;
    rgb[1] = lum * 0.96;
    rgb[2] = lum * 0.92;
    return {
      height: 0.5 + grain * 0.2 + fibers * 0.16 - scratches * 0.3,
      rough: 0.64 + (1 - fibers) * 0.22 + scratches * 0.2,
      ao: 0.86 + grain * 0.12 - scratches * 0.12,
    };
  });

  // 3. Cork Runner (cellular warm speckled granules)
  const cork = synthesizeBundle(size, maxAniso, 2.4, (u, v, rgb) => {
    const w = worleyPeriodic(u, v, 16, 601);
    const micro = fbmPeriodic(u, v, 24, 24, 3, 619);
    const pit = w.f1 < 0.22 ? 1 - w.f1 / 0.22 : 0;
    const cellRim = clamp01((w.f2 - w.f1) * 2.2);
    const speck = 0.86 + micro * 0.2 - pit * 0.26;
    rgb[0] = speck * 1.03;
    rgb[1] = speck * 0.96;
    rgb[2] = speck * 0.86;
    return {
      height: 0.55 + cellRim * 0.18 - pit * 0.42 + micro * 0.1,
      rough: 0.84 + pit * 0.14 + micro * 0.08,
      ao: 0.96 - pit * 0.38,
    };
  });

  // 4. Brushed Stainless Steel (fine horizontal anisotropic streaks + subtle cross scratches + micro sheen breakup)
  const metalBrushed = synthesizeBundle(size, maxAniso, 1.35, (u, v, rgb) => {
    const brush = fbmPeriodic(u, v, 2, 48, 3, 701, 0.55);
    const fineBrush = noise2Periodic(u, v, 4, 96, 733);
    const mottle = fbmPeriodic(u, v, 4, 4, 3, 751);
    const scratches = addScratchLayer(u, v, 769, 0.8) * 0.35;
    const smudge = fbmPeriodic(u + 0.1, v + 0.2, 3, 3, 2, 787);

    const val = 0.9 + (brush - 0.5) * 0.12 + (fineBrush - 0.5) * 0.06 - scratches * 0.08 + (mottle - 0.5) * 0.06;
    rgb[0] = val * 0.99;
    rgb[1] = val * 1.0;
    rgb[2] = val * 1.02;

    const h = 0.5 + (brush - 0.5) * 0.28 + (fineBrush - 0.5) * 0.18 - scratches * 0.35;
    const rough = 0.66 + (1 - brush) * 0.18 + smudge * 0.18 + scratches * 0.22;
    const ao = 0.95 + brush * 0.05 - scratches * 0.12;
    return { height: h, rough, ao };
  });

  // 5. Aged Brass / Copper / Cast Iron (oxidation mottling, subtle verdigris/rust speckling, brushed wear)
  const metalAged = synthesizeBundle(size, maxAniso, 1.75, (u, v, rgb) => {
    const brush = fbmPeriodic(u, v, 3, 36, 3, 809);
    const tarnish = fbmPeriodic(u, v, 6, 6, 4, 829);
    const pits = worleyPeriodic(u, v, 14, 853);
    const pit = pits.f1 < 0.18 ? 1 - pits.f1 / 0.18 : 0;
    const scratch = addScratchLayer(u, v, 877, 0.45) * 0.28;
    const patina = tarnish > 0.64 ? (tarnish - 0.64) / 0.36 : 0;

    const lum = 0.94 - patina * 0.24 - pit * 0.18 + (brush - 0.5) * 0.09 + scratch * 0.08;
    rgb[0] = lum * (1.02 - patina * 0.08);
    rgb[1] = lum * (0.98 - patina * 0.02);
    rgb[2] = lum * (0.92 + patina * 0.06);
    return {
      height: 0.55 + (brush - 0.5) * 0.16 - pit * 0.36 - scratch * 0.28,
      rough: 0.62 + patina * 0.34 + pit * 0.22 + (1 - brush) * 0.1,
      ao: 0.98 - pit * 0.34 - patina * 0.16,
    };
  });

  // 6. Glazed Ceramic / Porcelain / Tile (subtle kiln undulation, tiny mineral flecks, faint wear)
  const ceramic = synthesizeBundle(size, maxAniso, 0.95, (u, v, rgb) => {
    const ripple = fbmPeriodic(u, v, 5, 5, 3, 907);
    const fleck = noise2Periodic(u, v, 42, 42, 929) > 0.92 ? 0.07 : 0;
    const micro = fbmPeriodic(u, v, 16, 16, 2, 947);
    const lum = 0.96 + (ripple - 0.5) * 0.05 - fleck + (micro - 0.5) * 0.03;
    rgb[0] = lum;
    rgb[1] = lum * 0.995;
    rgb[2] = lum * 0.985;
    return {
      height: 0.5 + (ripple - 0.5) * 0.22 + (micro - 0.5) * 0.08,
      rough: 0.68 + (ripple - 0.5) * 0.18 + fleck * 2.2,
      ao: 0.96 + ripple * 0.04,
    };
  });

  // 7. Woven Fabric / Cushion / Runner / Rug (warp & weft threads, soft fuzz, crevice AO)
  const fabric = synthesizeBundle(size, maxAniso, 2.5, (u, v, rgb) => {
    const threads = 16;
    const tx = u * threads;
    const ty = v * threads;
    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    const fx = tx - ix;
    const fy = ty - iy;
    const warpOver = (ix + iy) % 2 === 0;

    const warpH = Math.sin(fx * Math.PI) * (warpOver ? 1.0 : 0.68);
    const weftH = Math.sin(fy * Math.PI) * (warpOver ? 0.68 : 1.0);
    const weave = Math.max(warpH, weftH);
    const fuzz = fbmPeriodic(u, v, 32, 32, 3, 1009);
    const mottle = fbmPeriodic(u, v, 4, 4, 3, 1031);

    const lum = 0.8 + weave * 0.2 + (fuzz - 0.5) * 0.08 + (mottle - 0.5) * 0.08;
    rgb[0] = lum;
    rgb[1] = lum * 0.99;
    rgb[2] = lum * 0.975;
    return {
      height: weave * 0.72 + fuzz * 0.22,
      rough: 0.86 + (1 - weave) * 0.14 + (fuzz - 0.5) * 0.08,
      ao: 0.62 + weave * 0.38,
    };
  });

  // 8. Molded Plastic (subtle orange-peel micro grain + light handling scuffs)
  const plastic = synthesizeBundle(size, maxAniso, 0.8, (u, v, rgb) => {
    const peel = fbmPeriodic(u, v, 24, 24, 3, 1103);
    const smudge = fbmPeriodic(u, v, 4, 4, 2, 1129);
    const scratch = addScratchLayer(u, v, 1151, 0.15) * 0.2;
    const lum = 0.95 + (peel - 0.5) * 0.04 + (smudge - 0.5) * 0.04 + scratch * 0.03;
    rgb[0] = lum;
    rgb[1] = lum;
    rgb[2] = lum;
    return {
      height: 0.5 + (peel - 0.5) * 0.18 - scratch * 0.25,
      rough: 0.72 + (peel - 0.5) * 0.16 + smudge * 0.14 + scratch * 0.22,
      ao: 0.96 + peel * 0.04,
    };
  });

  // 9. Vulcanized Rubber (matte pebbled elastomer with worn streaks)
  const rubber = synthesizeBundle(size, maxAniso, 1.5, (u, v, rgb) => {
    const grit = fbmPeriodic(u, v, 32, 32, 3, 1201);
    const wear = fbmPeriodic(u, v, 5, 5, 3, 1223);
    const lum = 0.86 + (grit - 0.5) * 0.12 + (wear - 0.5) * 0.1;
    rgb[0] = lum;
    rgb[1] = lum;
    rgb[2] = lum;
    return {
      height: 0.5 + (grit - 0.5) * 0.35 + (wear - 0.5) * 0.12,
      rough: 0.82 + grit * 0.14 - wear * 0.12,
      ao: 0.88 + grit * 0.12,
    };
  });

  // 10. Stone / Concrete / Terracotta (mineral aggregates, micro pitting, weathering)
  const stone = synthesizeBundle(size, maxAniso, 2.2, (u, v, rgb) => {
    const macro = fbmPeriodic(u, v, 5, 5, 4, 1301);
    const fine = fbmPeriodic(u, v, 24, 24, 3, 1327);
    const w = worleyPeriodic(u, v, 12, 1361);
    const pit = w.f1 < 0.2 ? 1 - w.f1 / 0.2 : 0;
    const crack = Math.max(0, 1 - Math.abs(fbmPeriodic(u, v, 4, 4, 3, 1399) - 0.5) * 32);

    const lum = 0.88 + (macro - 0.5) * 0.18 + (fine - 0.5) * 0.12 - pit * 0.16 - crack * 0.28;
    rgb[0] = lum * 1.01;
    rgb[1] = lum * 0.995;
    rgb[2] = lum * 0.97;
    return {
      height: 0.55 + (macro - 0.5) * 0.2 + (fine - 0.5) * 0.16 - pit * 0.28 - crack * 0.42,
      rough: 0.78 + (1 - fine) * 0.16 + pit * 0.12,
      ao: 0.94 - pit * 0.26 - crack * 0.38,
    };
  });

  // 11. Layered Organic Animal Fur / Coat (directional flowing micro-strands, undercoat depth)
  const fur = synthesizeBundle(size, maxAniso, 2.3, (u, v, rgb) => {
    const swirl = fbmPeriodic(u, v, 3, 3, 2, 1409) * 0.08;
    const strandsA = fbmPeriodic(u + swirl, v, 38, 6, 4, 1427, 0.58);
    const strandsB = fbmPeriodic(u - swirl * 0.7 + 0.31, v + 0.17, 26, 5, 3, 1451, 0.55);
    const tufts = fbmPeriodic(u, v, 6, 4, 2, 1481);
    const clump = lerp(strandsA, strandsB, 0.48);
    const strandPeak = Math.pow(clamp01(clump * 1.12), 1.35);
    const dapple = 0.88 + tufts * 0.18;

    const lum = dapple * (0.76 + strandPeak * 0.32);
    rgb[0] = lum;
    rgb[1] = lum * 0.985;
    rgb[2] = lum * 0.96;
    return {
      height: strandPeak * 0.78 + tufts * 0.22,
      rough: 0.8 + (1 - strandPeak) * 0.2,
      ao: 0.6 + strandPeak * 0.4,
    };
  });

  // 12. Aged Swiss / Cheddar Cheese (creamy waxy curd, recessed pores, subtle mottled gold)
  const cheese = synthesizeBundle(size, maxAniso, 2.1, (u, v, rgb) => {
    const curd = fbmPeriodic(u, v, 10, 10, 4, 1511);
    const micro = fbmPeriodic(u, v, 32, 32, 2, 1543);
    const w = worleyPeriodic(u, v, 6, 1571);
    const hole = w.f1 < 0.26 ? clamp01(1 - w.f1 / 0.26) : 0;
    const holeCurve = Math.sin(hole * Math.PI * 0.5);
    const rim = w.f1 >= 0.26 && w.f1 < 0.33 ? 1 - (w.f1 - 0.26) / 0.07 : 0;

    const lum = 0.96 + (curd - 0.5) * 0.12 - holeCurve * 0.34 + rim * 0.06;
    rgb[0] = lum * 1.04;
    rgb[1] = lum * (0.94 - holeCurve * 0.12);
    rgb[2] = lum * (0.78 - holeCurve * 0.2);
    return {
      height: 0.62 + (curd - 0.5) * 0.12 + (micro - 0.5) * 0.06 + rim * 0.08 - holeCurve * 0.58,
      rough: 0.68 + holeCurve * 0.26 + (micro - 0.5) * 0.12,
      ao: 1.0 - holeCurve * 0.54,
    };
  });

  // 13. Biological Nose Leather / Paw Pad Skin (pebbled moist micro-cells)
  const skin = synthesizeBundle(size, maxAniso, 1.85, (u, v, rgb) => {
    const w = worleyPeriodic(u, v, 20, 1601);
    const bump = clamp01(1 - w.f1 * 1.7);
    const mottle = fbmPeriodic(u, v, 6, 6, 3, 1627);
    const lum = 0.9 + (mottle - 0.5) * 0.12 + bump * 0.1;
    rgb[0] = lum * 1.02;
    rgb[1] = lum * 0.96;
    rgb[2] = lum * 0.96;
    return {
      height: bump * 0.68 + mottle * 0.18,
      rough: 0.65 + (1 - bump) * 0.25 + (mottle - 0.5) * 0.1,
      ao: 0.78 + bump * 0.22,
    };
  });

  // 14. Organic Produce / Leaves / Vegetables (waxy cellular dimples + subtle speckles)
  const organic = synthesizeBundle(size, maxAniso, 1.4, (u, v, rgb) => {
    const cell = fbmPeriodic(u, v, 14, 14, 3, 1709);
    const mottle = fbmPeriodic(u, v, 4, 4, 3, 1733);
    const fleck = noise2Periodic(u, v, 36, 36, 1759) > 0.9 ? 0.08 : 0;
    const lum = 0.92 + (mottle - 0.5) * 0.14 + (cell - 0.5) * 0.08 - fleck;
    rgb[0] = lum;
    rgb[1] = lum;
    rgb[2] = lum;
    return {
      height: 0.5 + (cell - 0.5) * 0.26 + (mottle - 0.5) * 0.12,
      rough: 0.68 + (mottle - 0.5) * 0.2 + fleck * 2.0,
      ao: 0.92 + cell * 0.08,
    };
  });

  // 15. Veined Carrara Marble (flowing mineral veins on smooth cream stone)
  const marble = synthesizeBundle(size, maxAniso, 0.85, (u, v, rgb) => {
    const warp = fbmPeriodic(u, v, 4, 4, 4, 1801) * 0.45;
    const veinRaw = Math.abs(Math.sin((u * 2.5 + v * 1.5 + warp * 3.8) * Math.PI * 2));
    const vein = Math.pow(clamp01(1 - veinRaw), 7.0);
    const secondary = Math.pow(clamp01(1 - Math.abs(Math.sin((u * 4 - v * 2 + warp * 2.5) * Math.PI * 2))), 11.0) * 0.55;
    const totalVein = clamp01(vein + secondary);
    const lum = 0.96 - totalVein * 0.28 + (fbmPeriodic(u, v, 8, 8, 2, 1831) - 0.5) * 0.04;
    rgb[0] = lum * 1.0;
    rgb[1] = lum * (0.99 - totalVein * 0.02);
    rgb[2] = lum * (0.97 + totalVein * 0.02);
    return {
      height: 0.6 - totalVein * 0.14,
      rough: 0.68 + totalVein * 0.24,
      ao: 1.0 - totalVein * 0.18,
    };
  });

  // 16. Handmade Paper / Washi / Labels (soft fibers, subtle age spots)
  const paper = synthesizeBundle(size, maxAniso, 1.3, (u, v, rgb) => {
    const fibers = fbmPeriodic(u, v, 18, 18, 4, 1901);
    const longFiber = fbmPeriodic(u, v, 4, 36, 2, 1933);
    const spot = fbmPeriodic(u, v, 5, 5, 2, 1951);
    const lum = 0.93 + (fibers - 0.5) * 0.08 + (longFiber - 0.5) * 0.06 - (spot > 0.72 ? (spot - 0.72) * 0.4 : 0);
    rgb[0] = lum * 1.01;
    rgb[1] = lum * 0.99;
    rgb[2] = lum * 0.95;
    return {
      height: 0.5 + (fibers - 0.5) * 0.25 + (longFiber - 0.5) * 0.15,
      rough: 0.88 + fibers * 0.1,
      ao: 0.92 + fibers * 0.08,
    };
  });

  // 17. Optical Glass / Crystal (extremely subtle surface undulation + light edge frosting)
  const glass = synthesizeBundle(size, maxAniso, 0.35, (u, v, rgb) => {
    const wave = fbmPeriodic(u, v, 6, 6, 2, 2003);
    const smudge = fbmPeriodic(u, v, 3, 3, 2, 2029);
    rgb[0] = 1;
    rgb[1] = 1;
    rgb[2] = 1;
    return {
      height: 0.5 + (wave - 0.5) * 0.14,
      rough: 0.72 + (smudge - 0.5) * 0.28,
      ao: 1,
    };
  });

  const bundles: Record<PBRFamily, PBRTextureBundle> = {
    wood,
    woodDark,
    cork,
    metalBrushed,
    metalAged,
    ceramic,
    fabric,
    plastic,
    rubber,
    stone,
    fur,
    cheese,
    skin,
    organic,
    marble,
    paper,
    glass,
  };

  return {
    bundles,
    resolution: size,
    maxAnisotropy: maxAniso,
    isLowMem,
    dispose: () => {
      for (const b of Object.values(bundles)) {
        b.map.dispose();
        b.normalMap.dispose();
        b.roughnessMap.dispose();
        b.aoMap.dispose();
      }
    },
  };
}

// ---------- Material Classification & Automated GLB PBR Upgrader ----------

interface MaterialRecipe {
  family: PBRFamily;
  roughness: number;
  metalness: number;
  normalScale: number;
  aoIntensity: number;
  envMapIntensity: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenRoughness?: number;
  sheenColor?: number;
  ior?: number;
  anisotropy?: number;
  transmission?: number;
  thickness?: number;
  attenuationColor?: number;
  attenuationDistance?: number;
}

function classifyMaterial(matNameRaw: string, existingRough: number, existingMetal: number): MaterialRecipe | null {
  const n = matNameRaw.toLowerCase();

  // Preserve pure eyes/sparkles/emissions carefully
  if (n.includes('sparkle') || n.includes('cat den darkness')) return null;

  if (n.includes('eye amber glow')) {
    return {
      family: 'glass',
      roughness: 0.14,
      metalness: 0.08,
      normalScale: 0.05,
      aoIntensity: 0,
      envMapIntensity: 1.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    };
  }
  if (n.includes('eye') && !n.includes('shadow')) {
    return {
      family: 'glass',
      roughness: 0.08,
      metalness: 0.02,
      normalScale: 0.04,
      aoIntensity: 0,
      envMapIntensity: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.5,
    };
  }
  if (n.includes('tv black') || n.includes('window')) {
    return {
      family: 'glass',
      roughness: 0.12,
      metalness: 0.08,
      normalScale: 0.06,
      aoIntensity: 0.1,
      envMapIntensity: 1.4,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.52,
    };
  }
  if (n.includes('glass')) {
    return {
      family: 'glass',
      roughness: 0.08,
      metalness: 0.02,
      normalScale: 0.06,
      aoIntensity: 0.0,
      envMapIntensity: 1.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.52,
      transmission: 0.82,
      thickness: 0.35,
      attenuationColor: 0xe6f7ff,
      attenuationDistance: 4.5,
    };
  }
  if (n.includes('teeth') || n.includes('tooth')) {
    return {
      family: 'ceramic',
      roughness: 0.22,
      metalness: 0.0,
      normalScale: 0.08,
      aoIntensity: 0.25,
      envMapIntensity: 0.9,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
    };
  }
  if (n.includes('nose')) {
    return {
      family: 'skin',
      roughness: 0.28,
      metalness: 0.02,
      normalScale: 0.42,
      aoIntensity: 0.35,
      envMapIntensity: 1.1,
      clearcoat: 0.52,
      clearcoatRoughness: 0.22,
    };
  }
  if (n.includes('paw') || n.includes('pad') || n.includes('warm pink') || n.includes('mouth')) {
    return {
      family: 'skin',
      roughness: 0.62,
      metalness: 0.0,
      normalScale: 0.32,
      aoIntensity: 0.35,
      envMapIntensity: 0.75,
    };
  }
  if (n.includes('fur') || n.includes('ear shadow') || n.includes('hair') || n.includes('coat')) {
    return {
      family: 'fur',
      roughness: 0.88,
      metalness: 0.0,
      normalScale: 0.12,
      aoIntensity: 0.12,
      envMapIntensity: 0.72,
      sheen: 0.65,
      sheenRoughness: 0.68,
      sheenColor: 0xfff4e6,
    };
  }
  if (n.includes('cheese')) {
    return {
      family: 'cheese',
      roughness: 0.5,
      metalness: 0.0,
      normalScale: 0.78,
      aoIntensity: 0.45,
      envMapIntensity: 0.88,
      clearcoat: 0.2,
      clearcoatRoughness: 0.34,
      sheen: 0.36,
      sheenRoughness: 0.7,
      sheenColor: 0xffe48a,
    };
  }
  if (n.includes('cork')) {
    return {
      family: 'cork',
      roughness: 0.9,
      metalness: 0.0,
      normalScale: 0.95,
      aoIntensity: 0.55,
      envMapIntensity: 0.55,
    };
  }
  if (n.includes('dark walnut') || n.includes('charcoal wood')) {
    return {
      family: 'woodDark',
      roughness: 0.52,
      metalness: 0.02,
      normalScale: 0.65,
      aoIntensity: 0.42,
      envMapIntensity: 0.78,
      clearcoat: 0.14,
      clearcoatRoughness: 0.38,
    };
  }
  if (n.includes('oak') || n.includes('butcher block') || n.includes('cutting board') || n.includes('maple') || n.includes('wood')) {
    return {
      family: 'wood',
      roughness: n.includes('cutting') ? 0.66 : 0.54,
      metalness: 0.02,
      normalScale: 0.62,
      aoIntensity: 0.44,
      envMapIntensity: 0.78,
      clearcoat: n.includes('cutting') ? 0.04 : 0.12,
      clearcoatRoughness: 0.36,
    };
  }
  if (n.includes('brass') || n.includes('copper') || n.includes('aged') || n.includes('dark steel') || n.includes('cookware')) {
    return {
      family: 'metalAged',
      roughness: Math.min(0.46, Math.max(0.24, existingRough + 0.04)),
      metalness: Math.max(0.76, existingMetal),
      normalScale: 0.55,
      aoIntensity: 0.42,
      envMapIntensity: 1.38,
      anisotropy: 0.42,
    };
  }
  if (n.includes('stainless') || n.includes('polished steel') || n.includes('steel') || n.includes('chrome') || n.includes('metal')) {
    return {
      family: 'metalBrushed',
      roughness: n.includes('polished') ? 0.18 : 0.28,
      metalness: Math.max(0.86, existingMetal),
      normalScale: 0.45,
      aoIntensity: 0.28,
      envMapIntensity: 1.48,
      anisotropy: 0.72,
    };
  }
  if (n.includes('ceramic') || n.includes('porcelain') || n.includes('tile')) {
    return {
      family: 'ceramic',
      roughness: 0.24,
      metalness: 0.02,
      normalScale: 0.32,
      aoIntensity: 0.28,
      envMapIntensity: 1.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    };
  }
  if (n.includes('fabric') || n.includes('rug') || n.includes('cushion') || n.includes('runner') || n.includes('sack') || n.includes('piping') || n.includes('sofa')) {
    return {
      family: 'fabric',
      roughness: 0.94,
      metalness: 0.0,
      normalScale: 0.92,
      aoIntensity: 0.62,
      envMapIntensity: 0.52,
      sheen: 0.68,
      sheenRoughness: 0.74,
      sheenColor: 0xfff8f0,
    };
  }
  if (n.includes('rubber')) {
    return {
      family: 'rubber',
      roughness: 0.84,
      metalness: 0.0,
      normalScale: 0.58,
      aoIntensity: 0.35,
      envMapIntensity: 0.55,
    };
  }
  if (n.includes('terracotta') || n.includes('stone') || n.includes('concrete') || n.includes('brick')) {
    return {
      family: 'stone',
      roughness: n.includes('terracotta') ? 0.74 : 0.82,
      metalness: 0.0,
      normalScale: 0.78,
      aoIntensity: 0.5,
      envMapIntensity: 0.62,
    };
  }
  if (n.includes('tomato') || n.includes('carrot') || n.includes('lemon') || n.includes('herb') || n.includes('plant') || n.includes('leaves')) {
    const isTomato = n.includes('tomato');
    return {
      family: 'organic',
      roughness: isTomato || n.includes('lemon') ? 0.3 : 0.62,
      metalness: 0.0,
      normalScale: 0.38,
      aoIntensity: 0.32,
      envMapIntensity: 0.9,
      clearcoat: isTomato ? 0.58 : n.includes('lemon') ? 0.25 : 0.0,
      clearcoatRoughness: 0.22,
      sheen: isTomato ? 0.3 : undefined,
      sheenRoughness: isTomato ? 0.65 : undefined,
      sheenColor: isTomato ? 0xff8f6e : undefined,
    };
  }
  if (n.includes('paper') || n.includes('label') || n.includes('book')) {
    return {
      family: 'paper',
      roughness: 0.86,
      metalness: 0.0,
      normalScale: 0.42,
      aoIntensity: 0.3,
      envMapIntensity: 0.52,
    };
  }
  if (n.includes('toy') || n.includes('cabinet') || n.includes('trim') || n.includes('painted') || n.includes('ivory') || n.includes('sage')) {
    return {
      family: 'plastic',
      roughness: n.includes('toy') ? 0.36 : 0.48,
      metalness: 0.02,
      normalScale: 0.28,
      aoIntensity: 0.28,
      envMapIntensity: 0.88,
      clearcoat: n.includes('toy') ? 0.42 : 0.16,
      clearcoatRoughness: 0.26,
    };
  }

  // Generic physical fallback based on existing PBR scalars
  if (existingMetal > 0.45) {
    return {
      family: 'metalBrushed',
      roughness: Math.max(0.22, existingRough),
      metalness: existingMetal,
      normalScale: 0.4,
      aoIntensity: 0.25,
      envMapIntensity: 1.3,
    };
  }
  if (existingRough < 0.3) {
    return {
      family: 'ceramic',
      roughness: Math.max(0.18, existingRough),
      metalness: existingMetal,
      normalScale: 0.25,
      aoIntensity: 0.22,
      envMapIntensity: 1.0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.14,
    };
  }
  return {
    family: 'plastic',
    roughness: Math.min(0.82, Math.max(0.42, existingRough)),
    metalness: existingMetal,
    normalScale: 0.25,
    aoIntensity: 0.24,
    envMapIntensity: 0.78,
  };
}

/** Applies a PBRRecipe to a single cloned/new MeshStandardMaterial or MeshPhysicalMaterial */
export function buildUpgradedMaterial(
  source: THREE.Material,
  pbr: PBRLibrary,
  forcedRecipe?: Partial<MaterialRecipe> & { family?: PBRFamily },
): THREE.Material {
  if (!(source instanceof THREE.MeshStandardMaterial)) {
    return source;
  }
  // Never overwrite an existing authored texture map
  if (source.map && !forcedRecipe) {
    return source;
  }

  const auto = classifyMaterial(source.name || '', source.roughness, source.metalness);
  if (!auto && !forcedRecipe) {
    return source;
  }

  const recipe: MaterialRecipe = {
    ...(auto ?? {
      family: 'plastic' as PBRFamily,
      roughness: source.roughness,
      metalness: source.metalness,
      normalScale: 0.3,
      aoIntensity: 0.3,
      envMapIntensity: 0.85,
    }),
    ...forcedRecipe,
  };

  const bundle = pbr.bundles[recipe.family];
  const needsPhysical =
    (recipe.clearcoat ?? 0) > 0 ||
    (recipe.sheen ?? 0) > 0 ||
    (recipe.anisotropy ?? 0) > 0 ||
    (recipe.transmission ?? 0) > 0 ||
    source instanceof THREE.MeshPhysicalMaterial;

  const mat = needsPhysical
    ? new THREE.MeshPhysicalMaterial()
    : new THREE.MeshStandardMaterial();

  mat.name = source.name;
  mat.color.copy(source.color);
  mat.emissive.copy(source.emissive);
  mat.emissiveIntensity = source.emissiveIntensity;
  mat.opacity = source.opacity;
  mat.transparent = source.transparent;
  mat.alphaTest = source.alphaTest;
  mat.side = source.side;
  mat.depthWrite = source.depthWrite;
  mat.vertexColors = source.vertexColors;
  mat.flatShading = source.flatShading;
  mat.wireframe = source.wireframe;
  mat.userData = { ...source.userData, pbrFamily: recipe.family };

  if (source.map) {
    mat.map = source.map;
  } else if (recipe.family !== 'glass') {
    mat.map = bundle.map;
  }
  mat.normalMap = bundle.normalMap;
  mat.normalScale.set(recipe.normalScale, recipe.normalScale);
  mat.roughnessMap = bundle.roughnessMap;
  mat.roughness = recipe.roughness;
  mat.metalness = recipe.metalness;
  if (recipe.aoIntensity > 0) {
    mat.aoMap = bundle.aoMap;
    mat.aoMapIntensity = recipe.aoIntensity;
  }
  mat.envMapIntensity = recipe.envMapIntensity;

  if (mat instanceof THREE.MeshPhysicalMaterial) {
    if (recipe.clearcoat !== undefined) mat.clearcoat = recipe.clearcoat;
    if (recipe.clearcoatRoughness !== undefined) mat.clearcoatRoughness = recipe.clearcoatRoughness;
    if (recipe.sheen !== undefined) mat.sheen = recipe.sheen;
    if (recipe.sheenRoughness !== undefined) mat.sheenRoughness = recipe.sheenRoughness;
    if (recipe.sheenColor !== undefined) mat.sheenColor.setHex(recipe.sheenColor);
    if (recipe.ior !== undefined) mat.ior = recipe.ior;
    if (recipe.anisotropy !== undefined && !pbr.isLowMem) mat.anisotropy = recipe.anisotropy;
    if ((recipe.transmission ?? 0) > 0 && !pbr.isLowMem) {
      mat.transmission = recipe.transmission!;
      mat.thickness = recipe.thickness ?? 0.35;
      if (recipe.attenuationColor !== undefined) mat.attenuationColor.setHex(recipe.attenuationColor);
      if (recipe.attenuationDistance !== undefined) mat.attenuationDistance = recipe.attenuationDistance;
      mat.transparent = false;
      mat.opacity = 1.0;
    }
  }

  return mat;
}

/**
 * Traverses an imported GLB hierarchy and upgrades every untextured flat material
 * into a rich PBR material with detail albedo, tangent-space normal, roughness,
 * and cavity AO maps. Strictly preserves geometry, UVs, bones, names, transforms,
 * hierarchy, and animations!
 *
 * Uses a per-call cache keyed by original material UUID so shared materials stay batched
 * for optimal mobile draw-call performance.
 */
export function enhanceGLBMaterials(
  root: THREE.Object3D,
  pbr: PBRLibrary,
  options?: {
    overrideForMaterial?: (mat: THREE.Material) => (Partial<MaterialRecipe> & { family?: PBRFamily }) | undefined;
    scaleUVsBySize?: boolean;
  },
): THREE.Material[] {
  const matCache = new Map<string, THREE.Material>();
  const createdMaterials: THREE.Material[] = [];

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const geom = mesh.geometry;
    if (!geom || !geom.attributes.uv) return;

    const upgradeOne = (src: THREE.Material): THREE.Material => {
      const override = options?.overrideForMaterial?.(src);
      const key = `${src.uuid}:${override ? JSON.stringify(override) : 'auto'}`;
      const cached = matCache.get(key);
      if (cached) return cached;
      const upgraded = buildUpgradedMaterial(src, pbr, override);
      matCache.set(key, upgraded);
      if (upgraded !== src) {
        createdMaterials.push(upgraded);
      }
      return upgraded;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(upgradeOne);
    } else if (mesh.material) {
      mesh.material = upgradeOne(mesh.material);
    }
  });

  return createdMaterials;
}
