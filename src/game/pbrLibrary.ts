import * as THREE from 'three';

/**
 * Shared procedural hand-painted PBR texture suite (Albedos with gouache/watercolor
 * pigment variation, Tangent-space Normals, Linear Roughness, Cavity AO) tuned for
 * warm animated-film visual richness and smooth mobile performance.
 *
 * Design notes:
 * - Detail `map` textures preserve each GLB material's authored base palette while
 *   adding painterly brushstrokes, wood grain/knots, tile edges & warm grout, woven
 *   fabric crosshatch, leaf veins, directional soft fur strands, and organic mottling.
 * - `roughnessMap` textures are normalized toward 0.65–1.0 so `material.roughness`
 *   cleanly targets each material's natural band without duplicate textures.
 * - `aoMap` textures use `channel = 0` (UV0) so skinned meshes and imported GLBs
 *   gain soft cavity shading with zero extra UV2 memory cost.
 * - `applyPainterlyShading` injects a lightweight, program-cached GLSL patch into
 *   Three.js standard/physical materials for warm-sun / cool-sepia-shadow color
 *   separation and velvety backlit rims on fur & fabric (works even without post-FX!).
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
  | 'tile'
  | 'paintedWood'
  | 'fabric'
  | 'carpet'
  | 'plastic'
  | 'rubber'
  | 'stone'
  | 'fur'
  | 'furSoft'
  | 'cheese'
  | 'skin'
  | 'organic'
  | 'foliage'
  | 'marble'
  | 'paper'
  | 'wallpaper'
  | 'glass';

export type PainterlyMode = 'default' | 'fur' | 'fabric' | 'foliage' | 'metal' | 'tile';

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

/** Seamless periodic cellular (Worley F1/F2) distance */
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

/** Soft gouache brushstroke dapple helper (adds painterly warmth & eliminates flat CG fill) */
function gouacheDapple(u: number, v: number, freq: number, seed: number): number {
  const warpU = (fbmPeriodic(u, v, freq, freq, 2, seed) - 0.5) * 0.12;
  const warpV = (fbmPeriodic(u + 0.37, v + 0.19, freq, freq, 2, seed + 29) - 0.5) * 0.12;
  const strokeA = fbmPeriodic(u + warpU, v + warpV, freq * 2, freq, 3, seed + 71);
  const strokeB = fbmPeriodic(u - warpV + 0.51, v + warpU + 0.23, freq, freq * 2, 2, seed + 131);
  return lerp(strokeA, strokeB, 0.46) - 0.5;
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
  const line1 = Math.max(0, 1 - Math.abs(n1 - 0.5) * 44);
  const line2 = Math.max(0, 1 - Math.abs(n2 - 0.5) * 50) * (1 - horizontalBias * 0.7);
  return Math.max(line1, line2);
}

/**
 * Generates clean, lightweight box-projected UVs scaled in world units so flat untextured
 * meshes (or long stretched planks/floors) receive crisp, square, un-stretched textures.
 */
export function ensureBoxProjectedUVs(
  geom: THREE.BufferGeometry,
  worldScale = 3.0,
  forceOverwrite = false,
): void {
  if (!forceOverwrite && geom.attributes.uv) return;
  const pos = geom.attributes.position;
  if (!pos) return;
  if (!geom.attributes.normal) {
    geom.computeVertexNormals();
  }
  const norm = geom.attributes.normal;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  const invScale = 1 / Math.max(0.1, worldScale);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = norm ? Math.abs(norm.getX(i)) : 0;
    const ay = norm ? Math.abs(norm.getY(i)) : 1;
    const az = norm ? Math.abs(norm.getZ(i)) : 0;

    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * invScale;
      uvs[i * 2 + 1] = z * invScale;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = z * invScale;
      uvs[i * 2 + 1] = y * invScale;
    } else {
      uvs[i * 2] = x * invScale;
      uvs[i * 2 + 1] = y * invScale;
    }
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Applies a lightweight, mobile-safe hand-painted animated-film shader patch via `onBeforeCompile`.
 * Programs are deduplicated via `customProgramCacheKey` so shaders compile once and share GPU state!
 *
 * Effects (subtle, tasteful, zero plastic/CG harshness):
 * - Warm sunlit wrap lift & cool sepia-violet shadow color shift (Ghibli-inspired temperature contrast)
 * - Soft velvety backlit Fresnel rim on `fur` and `fabric`
 * - Gentle sunlit translucency glow on `foliage`
 * - Subtle gouache tonal softness on all surfaces
 */
export function applyPainterlyShading(
  mat: THREE.Material,
  mode: PainterlyMode = 'default',
): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  if (mat.userData.painterlyMode === mode) return;
  mat.userData.painterlyMode = mode;

  const isFur = mode === 'fur';
  const isFabric = mode === 'fabric';
  const isFoliage = mode === 'foliage';
  const isMetal = mode === 'metal';
  const isTile = mode === 'tile';

  mat.customProgramCacheKey = () => `ce_theater_anime_v5_${mode}`;
  mat.onBeforeCompile = (shader) => {
    const bandBlend = isFur ? 0.78 : isMetal ? 0.68 : isFoliage ? 0.78 : isFabric ? 0.76 : 0.8;
    const shadowPlateau = isFur ? 0.56 : isFoliage ? 0.44 : isMetal ? 0.36 : isFabric ? 0.44 : 0.42;
    const rimStrength = isFur ? 0.38 : isFabric ? 0.13 : isFoliage ? 0.24 : isMetal ? 0.14 : 0.08;
    const coolShadowLift = isMetal ? 0.1 : isFur ? 0.15 : isFoliage ? 0.16 : isFabric ? 0.14 : 0.135;
    const inkEdgeStrength = isFur ? 0.3 : isFabric ? 0.16 : isFoliage ? 0.2 : isMetal ? 0.14 : 0.14;
    const wobbleAmp = isFur ? 0.022 : isMetal ? 0.022 : isTile ? 0.036 : 0.052;

    const rimColor = isFur
      ? 'vec3(1.00, 0.94, 0.84)'
      : isFoliage
        ? 'vec3(0.84, 1.00, 0.46)'
        : isFabric
          ? 'vec3(0.98, 0.92, 0.84)'
          : isMetal
            ? 'vec3(0.82, 0.94, 1.00)'
            : 'vec3(1.00, 0.93, 0.82)';

    // Rich material-specific chromatic shadow tints (blue/violet/plum/teal/warm-brown — zero black/gray mud!)
    const shadowTint = isFur
      ? 'vec3(0.50, 0.34, 0.54)'       // warm plum-rose shadow on plush characters
      : isFoliage
        ? 'vec3(0.18, 0.44, 0.58)'     // deep botanical teal-indigo leaf shadows
        : isMetal
          ? 'vec3(0.26, 0.40, 0.72)'   // crisp cerulean steel shadows
          : isFabric
            ? 'vec3(0.38, 0.36, 0.66)' // lush indigo-violet cloth shadows
            : 'vec3(0.38, 0.36, 0.62)';// grounded cool violet-umber background shadows

    // Distinct per-material sunlit highlight personality (warm/cool split, NO blanket yellow wash!)
    const litTint = isMetal
      ? 'vec3(0.92, 1.00, 1.10)'
      : isFoliage
        ? 'vec3(0.92, 1.12, 0.82)'
        : isFur
          ? 'vec3(1.06, 1.00, 0.94)'
          : 'vec3(1.06, 1.00, 0.93)';

    // Pass world position for organic hand-painted pigment fluctuation
    if (!shader.vertexShader.includes('vPainterlyWorldPos')) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vPainterlyWorldPos;
          `,
        )
        .replace(
          '#include <worldpos_vertex>',
          /* glsl */ `
          #include <worldpos_vertex>
          vPainterlyWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          `,
        );
    }

    if (!shader.fragmentShader.includes('vPainterlyWorldPos')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vPainterlyWorldPos;
        `,
      );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      /* glsl */ `
      #include <lights_fragment_end>
      {
        // --- Final Polish: Theatrical Hand-Painted Cel & Gouache Shading ---
        vec3 pViewDir = normalize(vViewPosition);
        float pViewDist = length(vViewPosition);
        float pNdotV = clamp(dot(normalize(normal), pViewDir), 0.0, 1.0);
        float pDirectLuma = dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722));

        // Lightweight world-space gouache brushstroke modulation (breaks up flat CG walls/floors!)
        float pBrushA = sin(vPainterlyWorldPos.x * 0.68 + vPainterlyWorldPos.z * 0.52 + sin(vPainterlyWorldPos.y * 0.82) * 1.45);
        float pBrushB = cos(vPainterlyWorldPos.z * 0.92 - vPainterlyWorldPos.y * 0.64 + pBrushA * 0.75);
        float pPigmentShift = (pBrushA * 0.58 + pBrushB * 0.42) * ${wobbleAmp.toFixed(3)};
        vec3 pWashColor = mix(vec3(0.94, 0.96, 1.05), vec3(1.06, 0.99, 0.93), pPigmentShift * 10.5 + 0.5);

        // Distinct 3-value anime color planes (deep chromatic shadow / clean rich midtone / crisp sunlit accent)
        float pMidEdge = 0.30 + pPigmentShift * 0.85;
        float pStepMid = smoothstep(0.14, pMidEdge, pDirectLuma);
        float pStepHi = smoothstep(0.54, 0.72, pDirectLuma);
        float pCelLuma = mix(${shadowPlateau.toFixed(2)}, 0.96, pStepMid);
        pCelLuma = mix(pCelLuma, 1.24, pStepHi);

        // Preserve directional light hue while grouping shading into clear animated color planes
        float pBaseLuma = max(pDirectLuma, 0.002);
        float pBandRatio = clamp(pCelLuma / max(pBaseLuma, 0.32), 0.36, 1.58);
        vec3 pQuantizedDiffuse = reflectedLight.directDiffuse * pBandRatio;
        reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, pQuantizedDiffuse, ${bandBlend.toFixed(2)}) * pWashColor;

        // Chromatic shadow bounce (rich blue/violet/plum/teal shadows — zero gray/black mud!)
        float pShadowZone = 1.0 - pStepMid;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * ${shadowTint} * (pShadowZone * ${coolShadowLift.toFixed(3)});

        // Material-specific luminous highlight kiss
        reflectedLight.directDiffuse *= mix(vec3(1.0), ${litTint}, pStepHi * ${(isMetal ? 0.42 : 0.52).toFixed(2)});

        // Distance-layered art direction: crisp foreground contours, airy cool-slate far depth (ZERO white haze!)
        float pNearWeight = 1.0 - smoothstep(18.0, 56.0, pViewDist);
        float pFarWeight = smoothstep(30.0, 102.0, pViewDist);

        // Tighter graphic anime rim-light band along upper silhouettes (strong figure-ground pop on mice!)
        float pRimBand = smoothstep(0.56, 0.74, 1.0 - pNdotV);
        float pUpBias = clamp(normal.y * 0.54 + 0.62, 0.22, 1.0);
        reflectedLight.indirectDiffuse += mix(diffuseColor.rgb, ${rimColor}, ${(isFur ? 0.68 : 0.52).toFixed(2)}) * (pRimBand * pUpBias * ${rimStrength.toFixed(3)} * (0.4 + 0.6 * pNearWeight));

        ${isFoliage ? `
        // Vivid sunlit botanical bounce with warm yellow-green edge glow
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.70, 1.04, 0.38) * (0.20 * (1.0 - pNdotV) * (0.6 + 0.4 * pNearWeight));
        ` : ''}

        ${isMetal ? `
        // Crisp two-step animated metallic specular sheen
        float pSpecLuma = dot(reflectedLight.directSpecular, vec3(0.2126, 0.7152, 0.0722));
        float pSpecBand = mix(0.2, 1.32, smoothstep(0.26, 0.38, pSpecLuma));
        reflectedLight.directSpecular *= mix(1.0, pSpecBand / max(pSpecLuma, 0.34), 0.64);
        ` : ''}

        ${isFur ? `
        // Plush animated-film fur: soft velvety sheen, zero plastic glare!
        reflectedLight.directSpecular *= 0.05;
        reflectedLight.indirectSpecular *= 0.08;
        // Soft sunlit hair-crown highlight wrap (gives gentle directional fluff glow!)
        float pFluffHi = smoothstep(0.32, 0.78, clamp(normal.y * 0.65 + pDirectLuma * 0.55, 0.0, 1.0));
        reflectedLight.indirectDiffuse += mix(diffuseColor.rgb, vec3(1.00, 0.96, 0.90), 0.45) * (pFluffHi * 0.11);
        // Delicate warm peach subsurface cheek/ear translucency
        float pSubsurf = smoothstep(0.14, 0.86, 1.0 - pNdotV) * (0.38 + 0.62 * clamp(pNdotV + 0.24, 0.0, 1.0));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.08, 0.70, 0.62) * (0.125 * pSubsurf);
        ` : ''}

        // Subtle warm dark-brown cel-ink contour on grazing silhouettes (crisp near, softer far!)
        float pInkEdge = smoothstep(0.73, 0.90, 1.0 - pNdotV) * ${inkEdgeStrength.toFixed(3)} * (0.32 + 0.68 * pNearWeight);
        vec3 pInkTint = vec3(0.20, 0.11, 0.09);
        reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, pInkTint * diffuseColor.rgb, pInkEdge);
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, pInkTint * diffuseColor.rgb, pInkEdge * 0.86);

        // Crisp theatrical aerial perspective: gently cools distant architecture without milky whiteout!
        if (pFarWeight > 0.005) {
          vec3 pTotalLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          float pL = dot(pTotalLight, vec3(0.2126, 0.7152, 0.0722));
          vec3 pAirTint = mix(pTotalLight, vec3(pL) * vec3(0.84, 0.91, 1.04), pFarWeight * 0.28);
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, pAirTint * 0.56, pFarWeight * 0.16);
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, pAirTint * 0.54, pFarWeight * 0.16);
        }
      }
      `,
    );
  };
  mat.needsUpdate = true;
}

/**
 * Generates the complete hand-painted procedural PBR texture library once per renderer.
 * Uses 256px on software WebGL and 512px on real GPU for crisp micro-detail and fast boot.
 */
export function createPBRLibrary(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): PBRLibrary {
  const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
  const isLowMem = isSoftwareGl || isMobile;
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const size = isSoftwareGl ? 256 : 512;

  // 1. Hand-Painted Oak / Butcher Block Wood (rich planks, curved grain, knots, scratches, worn edges)
  const wood = synthesizeBundle(size, maxAniso, 2.15, (u, v, rgb) => {
    const plankCount = 4;
    const pIdx = Math.floor(u * plankCount);
    const localU = u * plankCount - pIdx;
    const seamDist = Math.min(localU, 1 - localU);
    const seam = seamDist < 0.03 ? 1 - seamDist / 0.03 : 0;
    const edgeWear = seamDist >= 0.03 && seamDist < 0.09 ? 1 - (seamDist - 0.03) / 0.06 : 0;
    const plankTint = 0.82 + hash2Periodic(pIdx, 0, plankCount, 11) * 0.28;
    const warmShift = (hash2Periodic(pIdx, 5, plankCount, 19) - 0.5) * 0.06;
    const vOffset = hash2Periodic(pIdx, 3, plankCount, 29);

    const warp = fbmPeriodic(u + pIdx * 0.17, v + vOffset, 3, 3, 3, 101) * 0.26;
    const rings = Math.sin((localU * 6.5 + warp * 14 + pIdx * 1.9) * Math.PI * 2) * 0.5 + 0.5;
    const fibers = fbmPeriodic(u, v + vOffset, 26, 4, 4, 211);
    const brush = gouacheDapple(u, v + vOffset, 4, 257) * 0.14;
    const pores = fbmPeriodic(u, v + vOffset, 38, 8, 2, 307);
    const scratches = addScratchLayer(u, v, 409, 0.28) * 0.3;
    const scuffPatch = Math.max(0, fbmPeriodic(u + pIdx * 0.29, v + 0.11, 5, 5, 3, 433) - 0.58) * 2.1;

    // Expressive organic wood knot per plank
    const knotU = 0.24 + hash2Periodic(pIdx, 7, plankCount, 71) * 0.52;
    const knotV = 0.16 + hash2Periodic(pIdx, 9, plankCount, 83) * 0.68;
    const kd = Math.hypot((localU - knotU) * 1.75, (v - knotV) * 0.72);
    const knot = kd < 0.16 ? Math.cos((kd / 0.16) * Math.PI * 0.5) : 0;
    const knotRing = kd < 0.24 ? Math.sin(kd * 44) * 0.09 * (1 - kd / 0.24) : 0;

    // Subtle tiny nail head near plank end
    const nailD = Math.hypot((localU - 0.14) * plankCount, (v - ((pIdx * 0.27 + 0.08) % 1)) * 1.0);
    const nail = nailD < 0.016 ? 1 - nailD / 0.016 : 0;

    const grain = lerp(rings, fibers, 0.5);
    const lum =
      plankTint *
      (0.84 +
        grain * 0.22 +
        brush -
        pores * 0.08 -
        knot * 0.34 +
        knotRing -
        seam * 0.46 +
        scratches * 0.08 +
        edgeWear * 0.07 +
        scuffPatch * 0.04 -
        nail * 0.32);
    rgb[0] = lum * (1.04 + warmShift - knot * 0.05);
    rgb[1] = lum * (0.96 - knot * 0.09);
    rgb[2] = lum * (0.87 - warmShift - knot * 0.14);

    const h = 0.55 + grain * 0.22 - pores * 0.14 - knot * 0.22 - seam * 0.52 - scratches * 0.28 - edgeWear * 0.08 - nail * 0.22;
    const rough = 0.72 + (1 - grain) * 0.14 + pores * 0.08 + seam * 0.16 + scratches * 0.14 - scuffPatch * 0.08;
    const ao = 1 - seam * 0.56 - pores * 0.12 - knot * 0.26 - edgeWear * 0.08 - nail * 0.3;
    return { height: h, rough, ao };
  });

  // 2. Dark Aged Walnut / Charcoal Wood (warm hand-brushed strokes, knots, fine wear scratches)
  const woodDark = synthesizeBundle(size, maxAniso, 2.25, (u, v, rgb) => {
    const warp = fbmPeriodic(u, v, 3, 3, 3, 501) * 0.26;
    const grain = Math.sin((u * 11 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
    const fibers = fbmPeriodic(u, v, 30, 4, 4, 523);
    const brush = gouacheDapple(u, v, 4, 531) * 0.15;
    const scratches = addScratchLayer(u, v, 541, 0.32) * 0.32;
    const kd = Math.hypot((u - 0.62) * 1.9, (v - 0.34) * 0.8);
    const knot = kd < 0.13 ? Math.cos((kd / 0.13) * Math.PI * 0.5) : 0;
    const wear = Math.max(0, fbmPeriodic(u + 0.2, v + 0.4, 5, 5, 2, 557) - 0.6) * 2.0;

    const lum = 0.8 + grain * 0.22 + fibers * 0.14 + brush - 0.07 - knot * 0.28 + scratches * 0.12 + wear * 0.06;
    rgb[0] = lum * (1.03 + wear * 0.04);
    rgb[1] = lum * 0.95;
    rgb[2] = lum * 0.88;
    return {
      height: 0.5 + grain * 0.22 + fibers * 0.18 - knot * 0.2 - scratches * 0.34,
      rough: 0.68 + (1 - fibers) * 0.18 + scratches * 0.16 - wear * 0.08,
      ao: 0.83 + grain * 0.14 - knot * 0.24 - scratches * 0.14,
    };
  });

  // 3. Cork Runner (warm speckled granules with painterly richness)
  const cork = synthesizeBundle(size, maxAniso, 2.6, (u, v, rgb) => {
    const w = worleyPeriodic(u, v, 15, 601);
    const micro = fbmPeriodic(u, v, 20, 20, 3, 619);
    const brush = gouacheDapple(u, v, 5, 641) * 0.1;
    const pit = w.f1 < 0.24 ? 1 - w.f1 / 0.24 : 0;
    const cellRim = clamp01((w.f2 - w.f1) * 2.2);
    const speck = 0.85 + micro * 0.22 + brush - pit * 0.28;
    rgb[0] = speck * 1.04;
    rgb[1] = speck * 0.94;
    rgb[2] = speck * 0.82;
    return {
      height: 0.55 + cellRim * 0.2 - pit * 0.44 + micro * 0.1,
      rough: 0.86 + pit * 0.12 + micro * 0.06,
      ao: 0.94 - pit * 0.42,
    };
  });

  // 4. Painterly Brushed Stainless Steel (soft warm/cool reflection breakup, gentle anisotropic streaks)
  const metalBrushed = synthesizeBundle(size, maxAniso, 1.4, (u, v, rgb) => {
    const brush = fbmPeriodic(u, v, 2, 42, 3, 701, 0.55);
    const fineBrush = noise2Periodic(u, v, 4, 84, 733);
    const wash = gouacheDapple(u, v, 4, 751) * 0.09;
    const scratches = addScratchLayer(u, v, 769, 0.78) * 0.34;
    const smudge = fbmPeriodic(u + 0.1, v + 0.2, 3, 3, 2, 787);

    const val = 0.9 + (brush - 0.5) * 0.14 + (fineBrush - 0.5) * 0.06 - scratches * 0.08 + wash;
    rgb[0] = val * 1.0;
    rgb[1] = val * 1.0;
    rgb[2] = val * 1.03;

    const h = 0.5 + (brush - 0.5) * 0.28 + (fineBrush - 0.5) * 0.16 - scratches * 0.32;
    const rough = 0.68 + (1 - brush) * 0.16 + smudge * 0.18 + scratches * 0.2;
    const ao = 0.94 + brush * 0.06 - scratches * 0.12;
    return { height: h, rough, ao };
  });

  // 5. Aged Brass / Copper / Cast Iron (painterly patina mottling & worn warm edge sheen)
  const metalAged = synthesizeBundle(size, maxAniso, 1.85, (u, v, rgb) => {
    const brush = fbmPeriodic(u, v, 3, 32, 3, 809);
    const tarnish = fbmPeriodic(u, v, 5, 5, 4, 829);
    const wash = gouacheDapple(u, v, 4, 839) * 0.11;
    const pits = worleyPeriodic(u, v, 13, 853);
    const pit = pits.f1 < 0.2 ? 1 - pits.f1 / 0.2 : 0;
    const scratch = addScratchLayer(u, v, 877, 0.42) * 0.28;
    const patina = tarnish > 0.6 ? (tarnish - 0.6) / 0.4 : 0;

    const lum = 0.94 - patina * 0.26 - pit * 0.18 + (brush - 0.5) * 0.1 + wash + scratch * 0.07;
    rgb[0] = lum * (1.03 - patina * 0.1);
    rgb[1] = lum * (0.97 - patina * 0.01);
    rgb[2] = lum * (0.88 + patina * 0.09);
    return {
      height: 0.55 + (brush - 0.5) * 0.18 - pit * 0.36 - scratch * 0.28,
      rough: 0.64 + patina * 0.32 + pit * 0.2 + (1 - brush) * 0.1,
      ao: 0.96 - pit * 0.36 - patina * 0.18,
    };
  });

  // 6. Hand-Glazed Ceramic / Porcelain (soft kiln ripple, subtle painterly speckles, warm glaze pooling)
  const ceramic = synthesizeBundle(size, maxAniso, 1.15, (u, v, rgb) => {
    const ripple = fbmPeriodic(u, v, 4, 4, 3, 907);
    const wash = gouacheDapple(u, v, 4, 919) * 0.08;
    const fleck = noise2Periodic(u, v, 34, 34, 929) > 0.91 ? 0.11 : 0;
    const micro = fbmPeriodic(u, v, 14, 14, 2, 947);
    const lum = 0.95 + (ripple - 0.5) * 0.07 + wash - fleck + (micro - 0.5) * 0.04;
    rgb[0] = lum * 1.01;
    rgb[1] = lum * 0.99;
    rgb[2] = lum * 0.96;
    return {
      height: 0.5 + (ripple - 0.5) * 0.26 + (micro - 0.5) * 0.1,
      rough: 0.7 + (ripple - 0.5) * 0.18 + fleck * 2.0,
      ao: 0.94 + ripple * 0.06,
    };
  });

  // 7. Hand-Painted Kitchen Floor / Wall Tile (organic beveled tiles, kiln tint variety, warm recessed grout)
  const tile = synthesizeBundle(size, maxAniso, 2.2, (u, v, rgb) => {
    const grid = 2;
    const gu = u * grid;
    const gv = v * grid;
    const ix = Math.floor(gu);
    const iy = Math.floor(gv);
    const lu = gu - ix;
    const lv = gv - iy;

    // Slight hand-drawn edge wobble so tiles feel painted rather than CAD-sharp
    const wobble = (fbmPeriodic(u, v, 12, 12, 2, 967) - 0.5) * 0.022;
    const edgeDist = Math.min(lu + wobble, 1 - lu - wobble, lv + wobble, 1 - lv - wobble);
    const groutW = 0.045;
    const groutMask = edgeDist < groutW ? 1 - clamp01(edgeDist / groutW) : 0;
    const bevelMask = edgeDist >= groutW && edgeDist < groutW + 0.055 ? (edgeDist - groutW) / 0.055 : 1;

    const tileTone = 0.89 + hash2Periodic(ix, iy, grid, 977) * 0.15;
    const warmShift = (hash2Periodic(ix, iy, grid, 983) - 0.5) * 0.05;
    const wash = gouacheDapple(u, v, 3, 991) * 0.09;
    const fleck = noise2Periodic(u, v, 38, 38, 997) > 0.94 ? 0.08 : 0;

    // Subtle darker glaze rim near tile edges (classic watercolor/gouache edge pooling!)
    const rimPool = (1 - bevelMask) * 0.12;
    const tileLum = tileTone * (0.98 + wash - rimPool - fleck);
    const groutLum = 0.62 + (noise2Periodic(u, v, 32, 32, 999) - 0.5) * 0.08;

    const lum = lerp(tileLum, groutLum, groutMask);
    rgb[0] = lum * lerp(1.02 + warmShift, 0.96, groutMask);
    rgb[1] = lum * lerp(0.99, 0.90, groutMask);
    rgb[2] = lum * lerp(0.94 - warmShift, 0.81, groutMask);

    return {
      height: lerp(0.56 + bevelMask * 0.16 + wash * 0.35, 0.12, groutMask),
      rough: lerp(0.72 + wash * 0.3 + rimPool * 0.6, 0.96, groutMask),
      ao: lerp(0.96 - rimPool * 0.45, 0.52, groutMask),
    };
  });

  // 8. Illustrated Gouache Wood / Plaster (rich angled brush strokes, clear warm/cool pigment drift)
  const paintedWood = synthesizeBundle(size, maxAniso, 0.82, (u, v, rgb) => {
    const wash = gouacheDapple(u, v, 3, 1051) * 0.19;
    const brushStroke = fbmPeriodic(u + v * 0.18, v - u * 0.12, 9, 4, 2, 1069) - 0.5;
    const toneVar = fbmPeriodic(u, v, 2, 2, 2, 1087) - 0.5;
    const lum = 0.94 + wash + brushStroke * 0.11 + toneVar * 0.07;
    rgb[0] = lum * (1.03 + toneVar * 0.05);
    rgb[1] = lum * 1.0;
    rgb[2] = lum * (0.96 - toneVar * 0.06);
    return {
      height: 0.5 + brushStroke * 0.22 + wash * 0.28,
      rough: 0.88 + wash * 0.1,
      ao: 0.93 + wash * 0.14,
    };
  });

  // 9. Illustrated Hand-Painted Linen / Cushion Fabric (expressive cross-hatch threads & watercolor warmth)
  const fabric = synthesizeBundle(size, maxAniso, 1.02, (u, v, rgb) => {
    const warpJ = (fbmPeriodic(u, v, 6, 3, 2, 1007) - 0.5) * 0.035;
    const warpSlub = Math.sin((u * 18 + warpJ * 10) * Math.PI * 2) * 0.5 + 0.5;
    const weftSlub = Math.sin((v * 14 - warpJ * 9) * Math.PI * 2) * 0.5 + 0.5;
    const cross = lerp(warpSlub, weftSlub, 0.5);
    const dash = fbmPeriodic(u + v * 0.25, v, 10, 4, 2, 1019) - 0.5;
    const wash = gouacheDapple(u, v, 3, 1031) * 0.14;

    const lum = 0.92 + (cross - 0.5) * 0.1 + dash * 0.08 + wash;
    rgb[0] = lum * (1.015 + dash * 0.03);
    rgb[1] = lum * 1.0;
    rgb[2] = lum * (0.98 - dash * 0.03);
    return {
      height: 0.5 + cross * 0.22 + dash * 0.12,
      rough: 0.93 + (1 - cross) * 0.05,
      ao: 0.86 + cross * 0.14,
    };
  });

  // 9b. Illustrated Storybook Woven Carpet / Runner (hand-painted diamond motif, soft abrash dye bands, tactile ribs)
  const carpet = synthesizeBundle(size, maxAniso, 1.08, (u, v, rgb) => {
    const driftU = (fbmPeriodic(u, v, 2, 2, 2, 1039) - 0.5) * 0.035;
    const warpRib = Math.sin((u * 20 + driftU * 8) * Math.PI * 2) * 0.5 + 0.5;
    const weftRib = fbmPeriodic(u, v + driftU * 0.6, 4, 12, 2, 1063);
    const slub = lerp(warpRib, weftRib, 0.52);
    // Subtle hand-painted diamond weave accent (storybook tapestry feel!)
    const mu = Math.abs(((u * 2) % 1) - 0.5) * 2;
    const mv = Math.abs(((v * 2) % 1) - 0.5) * 2;
    const diamond = Math.abs(mu + mv - 0.72);
    const motif = diamond < 0.11 ? (1 - diamond / 0.11) * 0.14 : 0;
    const abrash = fbmPeriodic(u, v, 2, 4, 2, 1071);
    const dapple = gouacheDapple(u, v, 3, 1077) * 0.13;

    const lum = 0.91 + (slub - 0.5) * 0.1 + (abrash - 0.5) * 0.11 + dapple + motif * 0.65;
    rgb[0] = lum * (1.02 + (abrash - 0.5) * 0.05 + motif * 0.25);
    rgb[1] = lum * (1.0 - motif * 0.06);
    rgb[2] = lum * (0.96 - (abrash - 0.5) * 0.04 - motif * 0.22);
    return {
      height: 0.48 + slub * 0.22 + motif * 0.35,
      rough: 0.94 + (1 - slub) * 0.05,
      ao: 0.87 + slub * 0.13 - motif * 0.08,
    };
  });

  // 10. Soft Matte Molded Resin / Toy Painted Surface (subtle warm orange-peel + brushed wash)
  const plastic = synthesizeBundle(size, maxAniso, 0.95, (u, v, rgb) => {
    const peel = fbmPeriodic(u, v, 20, 20, 3, 1103);
    const wash = gouacheDapple(u, v, 4, 1129) * 0.09;
    const scratch = addScratchLayer(u, v, 1151, 0.15) * 0.18;
    const lum = 0.94 + (peel - 0.5) * 0.05 + wash + scratch * 0.03;
    rgb[0] = lum * 1.01;
    rgb[1] = lum;
    rgb[2] = lum * 0.98;
    return {
      height: 0.5 + (peel - 0.5) * 0.2 - scratch * 0.24,
      rough: 0.76 + (peel - 0.5) * 0.14 + scratch * 0.2,
      ao: 0.95 + peel * 0.05,
    };
  });

  // 11. Matte Vulcanized Rubber
  const rubber = synthesizeBundle(size, maxAniso, 1.55, (u, v, rgb) => {
    const grit = fbmPeriodic(u, v, 30, 30, 3, 1201);
    const wear = fbmPeriodic(u, v, 5, 5, 3, 1223);
    const lum = 0.86 + (grit - 0.5) * 0.12 + (wear - 0.5) * 0.1;
    rgb[0] = lum;
    rgb[1] = lum;
    rgb[2] = lum;
    return {
      height: 0.5 + (grit - 0.5) * 0.35 + (wear - 0.5) * 0.12,
      rough: 0.84 + grit * 0.14 - wear * 0.1,
      ao: 0.86 + grit * 0.14,
    };
  });

  // 12. Hand-Painted Stone / Terracotta / Concrete
  const stone = synthesizeBundle(size, maxAniso, 2.4, (u, v, rgb) => {
    const macro = fbmPeriodic(u, v, 4, 4, 4, 1301);
    const fine = fbmPeriodic(u, v, 22, 22, 3, 1327);
    const wash = gouacheDapple(u, v, 4, 1341) * 0.12;
    const w = worleyPeriodic(u, v, 11, 1361);
    const pit = w.f1 < 0.22 ? 1 - w.f1 / 0.22 : 0;
    const crack = Math.max(0, 1 - Math.abs(fbmPeriodic(u, v, 4, 4, 3, 1399) - 0.5) * 28);

    const lum = 0.88 + (macro - 0.5) * 0.2 + wash + (fine - 0.5) * 0.12 - pit * 0.18 - crack * 0.3;
    rgb[0] = lum * 1.03;
    rgb[1] = lum * 0.99;
    rgb[2] = lum * 0.94;
    return {
      height: 0.55 + (macro - 0.5) * 0.22 + (fine - 0.5) * 0.16 - pit * 0.3 - crack * 0.44,
      rough: 0.82 + (1 - fine) * 0.14 + pit * 0.1,
      ao: 0.92 - pit * 0.3 - crack * 0.42,
    };
  });

  // 13. Organic Hand-Painted Animated-Film Fur (irregular layered tuft strokes: short plush down + soft longer guard wisps, ZERO regular stripes!)
  const fur = synthesizeBundle(size, maxAniso, 0.62, (u, v, rgb) => {
    // Organic flow warp so strokes follow soft curving tufts instead of straight rows
    const flowA = (fbmPeriodic(u, v, 3, 3, 2, 1409) - 0.5) * 0.16;
    const flowB = (fbmPeriodic(u + 0.41, v + 0.27, 4, 4, 2, 1423) - 0.5) * 0.12;
    const wu = u + flowA;
    const wv = v + flowB;

    // Two mismatched overlapping scales break up any repetition (short plush + scattered longer soft wisps)
    const shortDown = fbmPeriodic(wu * 0.92 + 0.13, wv * 0.88 + 0.07, 14, 7, 2, 1451);
    const guardWisp = fbmPeriodic(wu + 0.37, wv * 0.72 + 0.53, 9, 3, 2, 1471);
    const crossBlend = fbmPeriodic(u + 0.61, v + 0.19, 5, 11, 2, 1483);
    const tuftPatch = fbmPeriodic(u, v, 3, 3, 2, 1493);
    const painterlyDapple = gouacheDapple(u, v, 4, 1507) * 0.075;

    // Natural organic tuft value (soft warm/cool drift, zero zebra/wood-grain regularity!)
    const furFlow = lerp(shortDown, lerp(guardWisp, crossBlend, 0.32), 0.42);
    const clump = (tuftPatch - 0.5) * 0.095;
    const lum = 0.955 + (furFlow - 0.5) * 0.11 + clump + painterlyDapple;

    // Subtle warm sunlit tip / cool shadow root hue separation
    rgb[0] = lum * (1.015 + (guardWisp - 0.5) * 0.025);
    rgb[1] = lum * 1.0;
    rgb[2] = lum * (0.985 - (guardWisp - 0.5) * 0.02);
    return {
      height: 0.5 + (furFlow - 0.5) * 0.3 + clump * 0.6,
      rough: 0.93 + (1 - guardWisp) * 0.06,
      ao: 0.91 + tuftPatch * 0.09 + (furFlow - 0.5) * 0.04,
    };
  });

  // 13b. Extra-Soft Velvety Down Fur (cheeks, muzzle, chest, belly, outer ears — delicate fine plush planes!)
  const furSoft = synthesizeBundle(size, maxAniso, 0.34, (u, v, rgb) => {
    const flow = (fbmPeriodic(u, v, 3, 3, 2, 1517) - 0.5) * 0.12;
    const down = fbmPeriodic(u + flow, v + flow * 0.6, 11, 8, 2, 1529);
    const glow = fbmPeriodic(u + 0.29, v + 0.43, 3, 3, 2, 1543);
    const lum = 0.975 + (glow - 0.5) * 0.055 + (down - 0.5) * 0.045;
    rgb[0] = lum * 1.012;
    rgb[1] = lum * 1.0;
    rgb[2] = lum * 0.992;
    return {
      height: 0.5 + (down - 0.5) * 0.18 + (glow - 0.5) * 0.1,
      rough: 0.96,
      ao: 0.95 + glow * 0.05,
    };
  });

  // 14. Gouache Golden Cheese (creamy warm mottling, appetizing honey-amber recessed eyes)
  const cheese = synthesizeBundle(size, maxAniso, 2.3, (u, v, rgb) => {
    const curd = fbmPeriodic(u, v, 8, 8, 4, 1511);
    const wash = gouacheDapple(u, v, 4, 1523) * 0.12;
    const micro = fbmPeriodic(u, v, 28, 28, 2, 1543);
    const w = worleyPeriodic(u, v, 5, 1571);
    const hole = w.f1 < 0.27 ? clamp01(1 - w.f1 / 0.27) : 0;
    const holeCurve = Math.sin(hole * Math.PI * 0.5);
    const rim = w.f1 >= 0.27 && w.f1 < 0.35 ? 1 - (w.f1 - 0.27) / 0.08 : 0;

    const lum = 0.96 + (curd - 0.5) * 0.12 + wash - holeCurve * 0.38 + rim * 0.08;
    rgb[0] = lum * 1.05;
    rgb[1] = lum * (0.94 - holeCurve * 0.14);
    rgb[2] = lum * (0.76 - holeCurve * 0.24);
    return {
      height: 0.62 + (curd - 0.5) * 0.14 + (micro - 0.5) * 0.06 + rim * 0.1 - holeCurve * 0.62,
      rough: 0.72 + holeCurve * 0.24 + (micro - 0.5) * 0.1,
      ao: 1.0 - holeCurve * 0.58,
    };
  });

  // 15. Soft Organic Nose / Paw Pad / Inner Ear Skin (pebbled velvety matte, no rubber glare)
  const skin = synthesizeBundle(size, maxAniso, 1.55, (u, v, rgb) => {
    const w = worleyPeriodic(u, v, 18, 1601);
    const bump = clamp01(1 - w.f1 * 1.65);
    const wash = gouacheDapple(u, v, 4, 1627) * 0.12;
    const lum = 0.9 + wash + bump * 0.1;
    rgb[0] = lum * 1.04;
    rgb[1] = lum * 0.95;
    rgb[2] = lum * 0.94;
    return {
      height: bump * 0.62 + (wash + 0.5) * 0.22,
      rough: 0.78 + (1 - bump) * 0.18,
      ao: 0.78 + bump * 0.22,
    };
  });

  // 16. Hand-Painted Organic Produce (tomato, lemon, carrot — painterly dimples & blush variation)
  const organic = synthesizeBundle(size, maxAniso, 1.55, (u, v, rgb) => {
    const cell = fbmPeriodic(u, v, 14, 14, 3, 1709);
    const wash = gouacheDapple(u, v, 4, 1733) * 0.16;
    const fleck = noise2Periodic(u, v, 32, 32, 1759) > 0.89 ? 0.11 : 0;
    const lum = 0.92 + wash + (cell - 0.5) * 0.1 - fleck;
    rgb[0] = lum * (1.02 + wash * 0.2);
    rgb[1] = lum * (0.99 - wash * 0.1);
    rgb[2] = lum * 0.94;
    return {
      height: 0.5 + (cell - 0.5) * 0.28 + wash * 0.35,
      rough: 0.72 + wash * 0.35 + fleck * 2.0,
      ao: 0.9 + cell * 0.1,
    };
  });

  // 17. Hand-Painted Foliage / Herbs (organic curving midrib, natural green hue, delicate branching veins)
  const foliage = synthesizeBundle(size, maxAniso, 1.85, (u, v, rgb) => {
    const midCurve = (v - 0.5) * 0.08 + Math.sin(v * Math.PI * 2) * 0.015;
    const midDist = Math.abs(u - 0.5 - midCurve);
    const midrib = Math.exp(-midDist * 42.0);
    // Slightly irregular curved lateral veins
    const veinJitter = (fbmPeriodic(u, v, 6, 6, 2, 1763) - 0.5) * 0.32;
    const veinCoord = v * 6.5 - midDist * 4.8 + veinJitter;
    const veinWave = Math.abs(Math.sin(veinCoord * Math.PI));
    const lateralVein = Math.pow(clamp01(1 - veinWave), 9.0) * Math.max(0, 1 - midDist * 1.45);
    const veins = clamp01(midrib * 0.92 + lateralVein * 0.74);

    const wash = gouacheDapple(u, v, 4, 1777) * 0.15;
    const tipFresh = clamp01(v * 0.6 + (1 - midDist * 2) * 0.4);
    const baseLum = 0.82 + tipFresh * 0.2 + wash;

    // Fresh natural botanical green (not yellowed!)
    rgb[0] = baseLum * (0.88 + veins * 0.18 + tipFresh * 0.06);
    rgb[1] = baseLum * (1.04 + veins * 0.12);
    rgb[2] = baseLum * (0.86 - veins * 0.04);
    return {
      height: 0.46 + veins * 0.36 + wash * 0.22,
      rough: 0.76 + (1 - veins) * 0.14 + wash * 0.18,
      ao: 0.8 + tipFresh * 0.12 + veins * 0.12,
    };
  });

  // 18. Veined Warm Carrara Marble
  const marble = synthesizeBundle(size, maxAniso, 0.95, (u, v, rgb) => {
    const warp = fbmPeriodic(u, v, 4, 4, 4, 1801) * 0.45;
    const veinRaw = Math.abs(Math.sin((u * 2.5 + v * 1.5 + warp * 3.8) * Math.PI * 2));
    const vein = Math.pow(clamp01(1 - veinRaw), 6.5);
    const secondary = Math.pow(clamp01(1 - Math.abs(Math.sin((u * 4 - v * 2 + warp * 2.5) * Math.PI * 2))), 10.5) * 0.55;
    const totalVein = clamp01(vein + secondary);
    const wash = gouacheDapple(u, v, 3, 1831) * 0.06;
    const lum = 0.96 - totalVein * 0.3 + wash;
    rgb[0] = lum * 1.02;
    rgb[1] = lum * (0.99 - totalVein * 0.02);
    rgb[2] = lum * (0.94 + totalVein * 0.03);
    return {
      height: 0.6 - totalVein * 0.16,
      rough: 0.7 + totalVein * 0.22,
      ao: 1.0 - totalVein * 0.22,
    };
  });

  // 19. Handmade Paper / Washi / Labels
  const paper = synthesizeBundle(size, maxAniso, 1.4, (u, v, rgb) => {
    const fibers = fbmPeriodic(u, v, 18, 18, 4, 1901);
    const longFiber = fbmPeriodic(u, v, 4, 36, 2, 1933);
    const wash = gouacheDapple(u, v, 3, 1951) * 0.09;
    const lum = 0.93 + (fibers - 0.5) * 0.08 + (longFiber - 0.5) * 0.06 + wash;
    rgb[0] = lum * 1.02;
    rgb[1] = lum * 0.99;
    rgb[2] = lum * 0.93;
    return {
      height: 0.5 + (fibers - 0.5) * 0.25 + (longFiber - 0.5) * 0.15,
      rough: 0.9 + fibers * 0.08,
      ao: 0.92 + fibers * 0.08,
    };
  });

  // 19b. Theatrical Hand-Painted Background Wallpaper (chalky plaster gouache strokes + delicate stripes & warm/cool wash)
  const wallpaper = synthesizeBundle(size, maxAniso, 0.72, (u, v, rgb) => {
    const macroWash = fbmPeriodic(u, v, 2, 2, 3, 2111) - 0.5;
    const diagBrush = fbmPeriodic(u + v * 0.35, v - u * 0.22, 6, 3, 3, 2129) - 0.5;
    const dapple = gouacheDapple(u, v, 3, 2141) * 0.18;
    // Soft hand-painted vertical damask/stripe variation (subtle like theatrical animated wallpaper)
    const wobblyU = u + Math.sin(v * Math.PI * 4 + macroWash * 3.0) * 0.012;
    const stripeWave = Math.sin(wobblyU * Math.PI * 8) * 0.5 + 0.5;
    const stripe = smoothstepSimple(0.32, 0.68, stripeWave) * 0.095;
    // Subtle aged-wall watercolor warmth near bottom, airy cool near top
    const lum = 0.91 + macroWash * 0.11 + diagBrush * 0.09 + dapple - stripe;
    rgb[0] = lum * (1.02 + macroWash * 0.05 - stripe * 0.24);
    rgb[1] = lum * (1.002 + stripe * 0.08);
    rgb[2] = lum * (0.965 - macroWash * 0.05 + stripe * 0.3);
    return {
      height: 0.5 + diagBrush * 0.2 + dapple * 0.24 + stripe * 0.34,
      rough: 0.94 + (macroWash + 0.5) * 0.05,
      ao: 0.92 + dapple * 0.16 - stripe * 0.2,
    };
  });

  function smoothstepSimple(edge0: number, edge1: number, x: number): number {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  // 20. Optical Glass / Crystal
  const glass = synthesizeBundle(size, maxAniso, 0.32, (u, v, rgb) => {
    const wave = fbmPeriodic(u, v, 6, 6, 2, 2003);
    const smudge = fbmPeriodic(u, v, 3, 3, 2, 2029);
    rgb[0] = 1;
    rgb[1] = 1;
    rgb[2] = 1;
    return {
      height: 0.5 + (wave - 0.5) * 0.12,
      rough: 0.74 + (smudge - 0.5) * 0.24,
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
    tile,
    paintedWood,
    fabric,
    carpet,
    plastic,
    rubber,
    stone,
    fur,
    furSoft,
    cheese,
    skin,
    organic,
    foliage,
    marble,
    paper,
    wallpaper,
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
  painterly?: PainterlyMode;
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

  // Preserve pure sparkles & deep dark den cavity
  if (n.includes('sparkle') || n.includes('cat den darkness')) return null;

  if (n.includes('eye amber glow')) {
    return {
      family: 'glass',
      painterly: 'metal',
      roughness: 0.16,
      metalness: 0.06,
      normalScale: 0.05,
      aoIntensity: 0,
      envMapIntensity: 1.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
    };
  }
  if (n.includes('eye') && !n.includes('shadow')) {
    return {
      family: 'glass',
      painterly: 'metal',
      roughness: 0.08,
      metalness: 0.02,
      normalScale: 0.04,
      aoIntensity: 0,
      envMapIntensity: 1.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.5,
    };
  }
  if (n.includes('tv black') || n.includes('window')) {
    return {
      family: 'glass',
      painterly: 'metal',
      roughness: 0.14,
      metalness: 0.06,
      normalScale: 0.06,
      aoIntensity: 0.1,
      envMapIntensity: 1.3,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      ior: 1.52,
    };
  }
  if (n.includes('glass')) {
    return {
      family: 'glass',
      painterly: 'metal',
      roughness: 0.1,
      metalness: 0.02,
      normalScale: 0.06,
      aoIntensity: 0.0,
      envMapIntensity: 1.45,
      clearcoat: 0.95,
      clearcoatRoughness: 0.04,
      ior: 1.52,
      transmission: 0.8,
      thickness: 0.35,
      attenuationColor: 0xe6f7ff,
      attenuationDistance: 4.5,
    };
  }
  if (n.includes('teeth') || n.includes('tooth')) {
    return {
      family: 'ceramic',
      painterly: 'default',
      roughness: 0.28,
      metalness: 0.0,
      normalScale: 0.08,
      aoIntensity: 0.25,
      envMapIntensity: 0.8,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    };
  }
  // Nose: soft slightly damp leather, NOT shiny plastic/rubber
  if (n.includes('nose')) {
    return {
      family: 'skin',
      painterly: 'fabric',
      roughness: 0.54,
      metalness: 0.0,
      normalScale: 0.16,
      aoIntensity: 0.16,
      envMapIntensity: 0.65,
      clearcoat: 0.24,
      clearcoatRoughness: 0.3,
    };
  }
  // Ears, paw pads, warm pink skin, mouth: clean soft animated-character peach-pink!
  if (n.includes('paw') || n.includes('pad') || n.includes('warm pink') || n.includes('mouth')) {
    return {
      family: 'skin',
      painterly: 'fur',
      roughness: 0.88,
      metalness: 0.0,
      normalScale: 0.1,
      aoIntensity: 0.12,
      envMapIntensity: 0.42,
      sheen: 0.42,
      sheenRoughness: 0.78,
      sheenColor: 0xffece6,
    };
  }
  // Mouse / Cat Fur: clean soft stylized character planes (zero noisy bump!)
  if (n.includes('fur') || n.includes('ear shadow') || n.includes('hair') || n.includes('coat')) {
    const isSoftCream = n.includes('cream') || n.includes('cheek') || n.includes('belly') || n.includes('chest') || n.includes('muzzle');
    return {
      family: isSoftCream ? 'furSoft' : 'fur',
      painterly: 'fur',
      roughness: 0.96,
      metalness: 0.0,
      normalScale: isSoftCream ? 0.05 : 0.085,
      aoIntensity: isSoftCream ? 0.05 : 0.09,
      envMapIntensity: 0.28,
      sheen: isSoftCream ? 0.62 : 0.54,
      sheenRoughness: 0.84,
      sheenColor: 0xfdf7ee,
    };
  }
  if (n.includes('cheese')) {
    return {
      family: 'cheese',
      painterly: 'default',
      roughness: 0.66,
      metalness: 0.0,
      normalScale: 0.42,
      aoIntensity: 0.28,
      envMapIntensity: 0.62,
      clearcoat: 0.06,
      clearcoatRoughness: 0.45,
      sheen: 0.38,
      sheenRoughness: 0.74,
      sheenColor: 0xffe485,
    };
  }
  if (n.includes('cork')) {
    return {
      family: 'cork',
      painterly: 'default',
      roughness: 0.92,
      metalness: 0.0,
      normalScale: 0.48,
      aoIntensity: 0.32,
      envMapIntensity: 0.4,
    };
  }
  if (n.includes('dark walnut') || n.includes('charcoal wood')) {
    return {
      family: 'woodDark',
      painterly: 'default',
      roughness: 0.7,
      metalness: 0.0,
      normalScale: 0.38,
      aoIntensity: 0.26,
      envMapIntensity: 0.5,
    };
  }
  if (n.includes('warm oak floor') || n.includes('floor')) {
    return {
      family: 'wood',
      painterly: 'default',
      roughness: 0.66,
      metalness: 0.0,
      normalScale: 0.42,
      aoIntensity: 0.3,
      envMapIntensity: 0.38,
      clearcoat: 0.04,
      clearcoatRoughness: 0.46,
    };
  }
  if (n.includes('honey oak')) {
    return {
      family: 'woodDark',
      painterly: 'default',
      roughness: 0.68,
      metalness: 0.0,
      normalScale: 0.44,
      aoIntensity: 0.32,
      envMapIntensity: 0.38,
    };
  }
  if (n.includes('oak') || n.includes('butcher block') || n.includes('cutting board') || n.includes('maple') || n.includes('wood')) {
    return {
      family: 'wood',
      painterly: 'default',
      roughness: n.includes('cutting') ? 0.8 : 0.72,
      metalness: 0.0,
      normalScale: 0.42,
      aoIntensity: 0.28,
      envMapIntensity: 0.36,
    };
  }
  if (n.includes('brass') || n.includes('copper') || n.includes('aged') || n.includes('dark steel') || n.includes('cookware')) {
    return {
      family: 'metalAged',
      painterly: 'metal',
      roughness: Math.min(0.46, Math.max(0.28, existingRough + 0.06)),
      metalness: Math.max(0.72, existingMetal),
      normalScale: 0.3,
      aoIntensity: 0.24,
      envMapIntensity: 1.16,
      anisotropy: 0.35,
    };
  }
  if (n.includes('stainless') || n.includes('polished steel') || n.includes('steel') || n.includes('chrome') || n.includes('metal')) {
    return {
      family: 'metalBrushed',
      painterly: 'metal',
      roughness: n.includes('polished') ? 0.24 : 0.34,
      metalness: Math.max(0.8, existingMetal),
      normalScale: 0.26,
      aoIntensity: 0.2,
      envMapIntensity: 1.24,
      anisotropy: 0.5,
    };
  }
  if (n.includes('tile') || n.includes('backsplash')) {
    return {
      family: 'tile',
      painterly: 'tile',
      roughness: 0.48,
      metalness: 0.0,
      normalScale: 0.34,
      aoIntensity: 0.26,
      envMapIntensity: 0.68,
      clearcoat: 0.22,
      clearcoatRoughness: 0.28,
    };
  }
  if (n.includes('ceramic') || n.includes('porcelain')) {
    return {
      family: 'ceramic',
      painterly: 'default',
      roughness: 0.38,
      metalness: 0.0,
      normalScale: 0.2,
      aoIntensity: 0.18,
      envMapIntensity: 0.78,
      clearcoat: 0.42,
      clearcoatRoughness: 0.2,
    };
  }
  if (n.includes('rug') || n.includes('runner') || n.includes('carpet') || n.includes('race lane')) {
    return {
      family: 'carpet',
      painterly: 'fabric',
      roughness: 0.96,
      metalness: 0.0,
      normalScale: 0.36,
      aoIntensity: 0.28,
      envMapIntensity: 0.24,
      sheen: 0.44,
      sheenRoughness: 0.88,
      sheenColor: 0xf7f0e6,
    };
  }
  if (n.includes('fabric') || n.includes('cushion') || n.includes('sack') || n.includes('piping') || n.includes('sofa')) {
    return {
      family: 'fabric',
      painterly: 'fabric',
      roughness: 0.96,
      metalness: 0.0,
      normalScale: 0.34,
      aoIntensity: 0.28,
      envMapIntensity: 0.26,
      sheen: 0.48,
      sheenRoughness: 0.85,
      sheenColor: 0xf7f0e6,
    };
  }
  if (n.includes('rubber')) {
    return {
      family: 'rubber',
      painterly: 'default',
      roughness: 0.88,
      metalness: 0.0,
      normalScale: 0.32,
      aoIntensity: 0.22,
      envMapIntensity: 0.4,
    };
  }
  if (n.includes('terracotta') || n.includes('stone') || n.includes('concrete') || n.includes('brick')) {
    return {
      family: 'stone',
      painterly: 'default',
      roughness: n.includes('terracotta') ? 0.8 : 0.88,
      metalness: 0.0,
      normalScale: 0.42,
      aoIntensity: 0.3,
      envMapIntensity: 0.44,
    };
  }
  // Herbs & plant leaves get clean illustrated botanical green
  if (n.includes('herb') || n.includes('plant') || n.includes('leaves') || n.includes('leaf')) {
    return {
      family: 'foliage',
      painterly: 'foliage',
      roughness: 0.76,
      metalness: 0.0,
      normalScale: 0.32,
      aoIntensity: 0.2,
      envMapIntensity: 0.46,
      sheen: 0.28,
      sheenRoughness: 0.78,
      sheenColor: 0xb2e87a,
    };
  }
  if (n.includes('tomato') || n.includes('carrot') || n.includes('lemon') || n.includes('fruit') || n.includes('veg')) {
    const isTomato = n.includes('tomato');
    return {
      family: 'organic',
      painterly: 'default',
      roughness: isTomato ? 0.46 : 0.58,
      metalness: 0.0,
      normalScale: 0.26,
      aoIntensity: 0.2,
      envMapIntensity: 0.62,
      clearcoat: isTomato ? 0.24 : 0.1,
      clearcoatRoughness: 0.3,
      sheen: isTomato ? 0.26 : undefined,
      sheenRoughness: isTomato ? 0.7 : undefined,
      sheenColor: isTomato ? 0xffa482 : undefined,
    };
  }
  if (n.includes('paper') || n.includes('label') || n.includes('book')) {
    return {
      family: 'paper',
      painterly: 'default',
      roughness: 0.9,
      metalness: 0.0,
      normalScale: 0.46,
      aoIntensity: 0.34,
      envMapIntensity: 0.44,
    };
  }
  // Walls, plaster & warm ivory get theatrical hand-painted wallpaper/plaster brushwork!
  if (n.includes('wall') || n.includes('plaster') || n.includes('ivory')) {
    return {
      family: 'wallpaper',
      painterly: 'default',
      roughness: 0.94,
      metalness: 0.0,
      normalScale: 0.36,
      aoIntensity: 0.32,
      envMapIntensity: 0.34,
    };
  }
  // Cabinets, trim, sage & cream wood -> matte hand-painted gouache wood!
  if (n.includes('cabinet') || n.includes('trim') || n.includes('painted') || n.includes('sage') || n.includes('cream')) {
    return {
      family: 'paintedWood',
      painterly: 'default',
      roughness: 0.82,
      metalness: 0.0,
      normalScale: 0.4,
      aoIntensity: 0.36,
      envMapIntensity: 0.38,
    };
  }
  if (n.includes('toy')) {
    return {
      family: 'plastic',
      painterly: 'default',
      roughness: 0.54,
      metalness: 0.0,
      normalScale: 0.34,
      aoIntensity: 0.3,
      envMapIntensity: 0.68,
      clearcoat: 0.18,
      clearcoatRoughness: 0.32,
    };
  }

  // Generic physical fallback
  if (existingMetal > 0.45) {
    return {
      family: 'metalBrushed',
      painterly: 'metal',
      roughness: Math.max(0.26, existingRough),
      metalness: existingMetal,
      normalScale: 0.44,
      aoIntensity: 0.28,
      envMapIntensity: 1.18,
    };
  }
  if (existingRough < 0.3) {
    return {
      family: 'ceramic',
      painterly: 'default',
      roughness: Math.max(0.28, existingRough),
      metalness: existingMetal,
      normalScale: 0.3,
      aoIntensity: 0.28,
      envMapIntensity: 0.85,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
    };
  }
  return {
    family: 'paintedWood',
    painterly: 'default',
    roughness: Math.min(0.88, Math.max(0.58, existingRough)),
    metalness: existingMetal,
    normalScale: 0.36,
    aoIntensity: 0.32,
    envMapIntensity: 0.56,
  };
}

/** Applies a PBRRecipe + hand-painted film shader patch to a MeshStandardMaterial or MeshPhysicalMaterial */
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
    applyPainterlyShading(source, 'default');
    return source;
  }

  const auto = classifyMaterial(source.name || '', source.roughness, source.metalness);
  if (!auto && !forcedRecipe) {
    return source;
  }

  const recipe: MaterialRecipe = {
    ...(auto ?? {
      family: 'paintedWood' as PBRFamily,
      painterly: 'default' as PainterlyMode,
      roughness: source.roughness,
      metalness: source.metalness,
      normalScale: 0.34,
      aoIntensity: 0.32,
      envMapIntensity: 0.62,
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

  // Apply warm animated-film shader patch (zero extra draw calls, shared compiled program!)
  applyPainterlyShading(mat, recipe.painterly ?? 'default');

  return mat;
}

/**
 * Traverses an imported GLB hierarchy and upgrades every untextured flat material
 * into a rich hand-painted PBR material with detail albedo, tangent-space normal,
 * roughness, cavity AO maps, and warm/cool animated-film shading.
 *
 * Also generates lightweight box-projected UVs for any no-UV meshes so nothing stays flat!
 * Strictly preserves geometry silhouettes, bones, names, transforms, hierarchy, and animations.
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
    if (!geom) return;

    // Ensure untextured no-UV meshes (e.g., MouseLivingCourse track/piping) receive clean UVs
    if (!geom.attributes.uv) {
      ensureBoxProjectedUVs(geom, 3.2, false);
    }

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
