import * as THREE from 'three';
import { COSTUME_BY_ID } from './costumes';

/**
 * Handcrafted multi-part PBR 3D costume builder for all 30 orthodox cosmetic items.
 * All geometries are authored in HeroMouse_v2.glb rest-unit coordinates facing -Z forward:
 *  - Hat local origin = center of crown top between ears (approx y = 2.08, z = -0.32)
 *  - Uniform local origin = torso center (approx y = 0.72, z = -0.02)
 *  - Shoe local origin = foot center (approx x = ±0.32, y = 0.11, z = -0.22)
 *    Exact foot bounds in shoe local space:
 *      X ∈ [-0.290, +0.290], Y ∈ [-0.120, +0.180], Z ∈ [-0.400, +0.400]
 */

// Cached shared procedural textures (never disposed by disposeCostumeObject)
const texCache = new Map<string, THREE.CanvasTexture>();

function getCachedTex(key: string, builder: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = texCache.get(key);
  if (existing) return existing;
  const created = builder();
  created.userData.shared = true;
  texCache.set(key, created);
  return created;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getTwillBumpTex(): THREE.CanvasTexture {
  return getCachedTex('twill_bump', () => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = -128; i < 256; i += 4) {
      ctx.strokeStyle = i % 8 === 0 ? '#a8a8a8' : '#646464';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    return finalizeTex(c, 3, 3, false);
  });
}

function getKnitBumpTex(): THREE.CanvasTexture {
  return getCachedTex('knit_bump', () => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#606060';
    ctx.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) {
      const grad = ctx.createLinearGradient(x, 0, x + 8, 0);
      grad.addColorStop(0, '#404040');
      grad.addColorStop(0.5, '#d4d4d4');
      grad.addColorStop(1, '#404040');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 8, 128);
      // Subtle horizontal knit chevron stitch ticks
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.2;
      for (let y = 0; y < 128; y += 8) {
        ctx.beginPath();
        ctx.moveTo(x + 1, y + 4);
        ctx.lineTo(x + 4, y + 1);
        ctx.lineTo(x + 7, y + 4);
        ctx.stroke();
      }
    }
    return finalizeTex(c, 4, 2, false);
  });
}

function getLeatherBumpTex(): THREE.CanvasTexture {
  return getCachedTex('leather_bump', () => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    // Deterministic pseudo-random pebble grain
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 650; i++) {
      const x = rand() * 128;
      const y = rand() * 128;
      const r = 1.2 + rand() * 2.2;
      const v = Math.floor(95 + rand() * 65);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return finalizeTex(c, 3, 3, false);
  });
}

function getStrawTex(hex: string): THREE.CanvasTexture {
  return getCachedTex(`straw_${hex}`, () => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, 256, 256);
    const base = new THREE.Color(hex);
    const dark = base.clone().multiplyScalar(0.76).getStyle();
    const light = base.clone().lerp(new THREE.Color('#fff7dc'), 0.35).getStyle();
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = (y / 8) % 2 === 0 ? light : dark;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, y, 256, 4);
      ctx.globalAlpha = 0.45;
      for (let x = ((y / 8) % 2) * 8; x < 256; x += 16) {
        ctx.fillStyle = dark;
        ctx.fillRect(x, y, 2, 8);
      }
    }
    ctx.globalAlpha = 1;
    return finalizeTex(c, 3, 3, true);
  });
}

function getTweedTex(primary: string, secondary: string): THREE.CanvasTexture {
  return getCachedTex(`tweed_${primary}_${secondary}`, () => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 128, 128);
    // Herringbone weave
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2;
    for (let col = 0; col < 128; col += 16) {
      const flip = (col / 16) % 2 === 0;
      for (let y = -16; y < 144; y += 6) {
        ctx.beginPath();
        if (flip) {
          ctx.moveTo(col, y);
          ctx.lineTo(col + 16, y + 8);
        } else {
          ctx.moveTo(col + 16, y);
          ctx.lineTo(col, y + 8);
        }
        ctx.stroke();
      }
    }
    // Subtle overcheck line
    ctx.strokeStyle = 'rgba(200, 158, 100, 0.32)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 128; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
    return finalizeTex(c, 2.5, 2.5, true);
  });
}

function getSoleTreadBumpTex(): THREE.CanvasTexture {
  return getCachedTex('sole_tread', () => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#404040';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 7;
    for (let y = -16; y < 144; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 14);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    return finalizeTex(c, 1, 2, false);
  });
}

function clothMat(hex: string, roughness = 0.86, useTwill = true): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(hex);
  const mat = new THREE.MeshPhysicalMaterial({
    color: c,
    roughness,
    metalness: 0.02,
    sheen: 0.56,
    sheenRoughness: 0.72,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.32),
  });
  if (useTwill) {
    mat.bumpMap = getTwillBumpTex();
    mat.bumpScale = 0.012;
  }
  return mat;
}

function knitMat(hex: string): THREE.MeshPhysicalMaterial {
  const mat = clothMat(hex, 0.96, false);
  mat.bumpMap = getKnitBumpTex();
  mat.bumpScale = 0.032;
  mat.sheen = 0.72;
  return mat;
}

function leatherMat(hex: string, clearcoat = 0.45, roughness = 0.34, pebble = true): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness: 0.05,
    clearcoat,
    clearcoatRoughness: Math.max(0.06, roughness * 0.55),
  });
  if (pebble) {
    mat.bumpMap = getLeatherBumpTex();
    mat.bumpScale = 0.014;
  }
  return mat;
}

function metalMat(hex: string, roughness = 0.22, metalness = 0.9): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
  });
}

function rubberMat(hex: string, withTread = false): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: 0.88,
    metalness: 0.0,
  });
  if (withTread) {
    mat.bumpMap = getSoleTreadBumpTex();
    mat.bumpScale = 0.025;
  }
  return mat;
}

function gemMat(hex: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    emissive: new THREE.Color(hex),
    emissiveIntensity: 0.25,
    roughness: 0.06,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
}

function finalizeShadows(group: THREE.Group): THREE.Group {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

export function disposeCostumeObject(obj: THREE.Object3D | null): void {
  if (!obj) return;
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      if (Array.isArray(m.material)) m.material.forEach((mat) => mats.add(mat));
      else if (m.material) mats.add(m.material);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/** Simple canvas stripe texture helper for sports uniforms */
function makeStripeTexture(bg: string, stripe: string, vertical = true, count = 6): THREE.CanvasTexture {
  return getCachedTex(`stripe_${bg}_${stripe}_${vertical}_${count}`, () => {
    const [canvas, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = stripe;
    const step = 128 / count;
    for (let i = 0; i < count; i += 2) {
      if (vertical) ctx.fillRect(i * step, 0, step * 0.42, 128);
      else ctx.fillRect(0, i * step, 128, step * 0.42);
    }
    return finalizeTex(canvas, 1, 1, true);
  });
}

/** Realistic arched cap visor curving downward toward the tip and around the sides (-Z forward) */
function createCurvedVisorGeometry(
  innerR: number,
  length: number,
  halfArcRad: number,
  curveDrop = 0.09,
  thickness = 0.032,
  uSegs = 22,
  vSegs = 8,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sample = (u: number, v: number, top: boolean): [number, number, number] => {
    const ang = -halfArcRad + u * halfArcRad * 2;
    const edgeTaper = Math.sin(u * Math.PI);
    const r = innerR + v * length * (0.28 + 0.72 * edgeTaper);
    // Point toward -Z when ang = 0
    const x = Math.sin(ang) * r;
    const z = -Math.cos(ang) * r;
    const arch = -curveDrop * Math.pow(Math.sin(ang) / Math.max(Math.sin(halfArcRad), 0.1), 2) * (0.4 + 0.6 * v);
    const slope = -0.055 * v;
    const y = slope + arch + (top ? thickness * 0.5 : -thickness * 0.5) * (0.65 + 0.35 * (1 - v));
    return [x, y, z];
  };

  const stride = uSegs + 1;
  // Top face
  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      positions.push(...sample(u, v, true));
      uvs.push(u, v);
    }
  }
  const botOffset = (vSegs + 1) * stride;
  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      positions.push(...sample(u, v, false));
      uvs.push(u, v);
    }
  }

  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ab = botOffset + a;
      const bb = botOffset + b;
      const cb = botOffset + c;
      const db = botOffset + d;
      indices.push(ab, bb, cb, bb, db, cb);
    }
  }
  // Outer lip edge (j = vSegs)
  for (let i = 0; i < uSegs; i++) {
    const t0 = vSegs * stride + i;
    const t1 = t0 + 1;
    const b0 = botOffset + t0;
    const b1 = b0 + 1;
    indices.push(t0, b0, t1, t1, b0, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildHatMesh(costumeId: string): THREE.Group | null {
  const def = COSTUME_BY_ID[costumeId];
  if (!def || def.slot !== 'hat') return null;

  const g = new THREE.Group();
  g.name = `costume_hat_${costumeId}`;

  switch (costumeId) {
    case 'hat_cap_red': {
      // Realistic 6-panel stitched baseball cap with curved visor, eyelets, sweatband & front patch
      const mainMat = clothMat(def.primaryHex, 0.84);
      mainMat.side = THREE.DoubleSide;
      const whiteMat = clothMat(def.secondaryHex, 0.82);
      whiteMat.side = THREE.DoubleSide;
      const darkRed = clothMat(def.accentHex ?? '#991b1b', 0.86);
      const brass = metalMat('#c9a86a', 0.35, 0.82);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.47, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
        mainMat,
      );
      dome.scale.set(1.02, 0.88, 1.07);
      dome.position.set(0, -0.04, 0.02);
      g.add(dome);

      // Crisp white front panel segment (-Z)
      const frontPanel = new THREE.Mesh(
        new THREE.SphereGeometry(0.476, 18, 14, Math.PI * 0.72, Math.PI * 0.56, 0.14, Math.PI * 0.42),
        whiteMat,
      );
      frontPanel.scale.set(1.02, 0.88, 1.07);
      frontPanel.position.set(0, -0.04, 0.02);
      frontPanel.rotation.y = Math.PI * 0.5;
      g.add(frontPanel);

      // Sewn 6-panel raised ribs converging at crown button
      for (let i = 0; i < 6; i++) {
        const seam = new THREE.Mesh(
          new THREE.TorusGeometry(0.472, 0.0085, 6, 20, Math.PI * 0.52),
          darkRed,
        );
        seam.scale.set(1.02, 0.88, 1.07);
        seam.rotation.y = (i / 6) * Math.PI * 2 + Math.PI / 6;
        seam.rotation.z = Math.PI * 0.48;
        seam.position.set(0, -0.04, 0.02);
        g.add(seam);
      }

      // Metal ventilation eyelets
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        if (Math.cos(a) < -0.75) continue; // skip center front patch
        const eye = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.006, 6, 12), brass);
        eye.position.set(Math.sin(a) * 0.41, 0.21, -Math.cos(a) * 0.42 + 0.02);
        eye.lookAt(Math.sin(a) * 1.2, 0.45, -Math.cos(a) * 1.2);
        g.add(eye);
      }

      // Inner base sweatband rim
      const baseBand = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.028, 10, 32), darkRed);
      baseBand.rotation.x = Math.PI / 2;
      baseBand.scale.set(1.01, 1.06, 1);
      baseBand.position.set(0, -0.02, 0.02);
      g.add(baseBand);

      // Truly curved arched visor (-Z forward) with contrast under-brim
      const visorGeo = createCurvedVisorGeometry(0.39, 0.46, 0.92, 0.13, 0.030);
      const visor = new THREE.Mesh(visorGeo, mainMat);
      visor.position.set(0, -0.01, -0.04);
      g.add(visor);
      const underVisor = new THREE.Mesh(
        createCurvedVisorGeometry(0.39, 0.45, 0.90, 0.13, 0.016),
        clothMat('#1f2937', 0.92),
      );
      underVisor.position.set(0, -0.022, -0.04);
      g.add(underVisor);

      // Crown button wrapped in fabric
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 10), darkRed);
      btn.scale.y = 0.65;
      btn.position.set(0, 0.38, 0.02);
      g.add(btn);

      // Raised embroidered circular crest badge on front
      const patchRing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.022, 20), mainMat);
      patchRing.rotation.x = Math.PI * 0.40;
      patchRing.position.set(0, 0.18, -0.455);
      g.add(patchRing);
      const patchIn = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.026, 20), metalMat('#f5d061', 0.3, 0.72));
      patchIn.rotation.x = Math.PI * 0.40;
      patchIn.position.set(0, 0.18, -0.457);
      g.add(patchIn);

      // Back adjustable strap
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.02, 6, 16, Math.PI * 0.35), clothMat('#1f2937', 0.85));
      strap.rotation.x = Math.PI / 2;
      strap.rotation.z = -Math.PI * 0.68;
      strap.position.set(0, 0.02, 0.04);
      g.add(strap);

      g.position.set(0, 0.02, -0.02);
      g.rotation.x = -0.10;
      break;
    }

    case 'hat_beanie_navy': {
      // Textured ribbed wool knit beanie with thick folded cuff, woven label patch & fluffy pom-pom
      const primary = knitMat(def.primaryHex);
      primary.side = THREE.DoubleSide;
      const cuffMat = knitMat(def.secondaryHex);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.455, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62),
        primary,
      );
      dome.scale.set(1.02, 1.08, 1.05);
      dome.position.y = -0.05;
      g.add(dome);

      // Folded ribbed cuff built with rounded Cylinder + beveled torus lip
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.465, 0.455, 0.19, 32), cuffMat);
      cuff.position.y = 0.025;
      cuff.scale.set(1.03, 1, 1.05);
      g.add(cuff);
      const cuffTop = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 12, 32), cuffMat);
      cuffTop.rotation.x = Math.PI / 2;
      cuffTop.scale.set(1.03, 1.05, 1);
      cuffTop.position.y = 0.115;
      g.add(cuffTop);
      const cuffBot = new THREE.Mesh(new THREE.TorusGeometry(0.435, 0.05, 10, 32), cuffMat);
      cuffBot.rotation.x = Math.PI / 2;
      cuffBot.scale.set(1.03, 1.05, 1);
      cuffBot.position.y = -0.055;
      g.add(cuffBot);

      // Sewn small tan leather brand patch on front cuff
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.03), leatherMat('#c89563', 0.25, 0.62));
      tag.position.set(0.16, 0.035, -0.475);
      tag.rotation.y = 0.34;
      g.add(tag);

      // Sculpted multi-tuft yarn pom-pom
      const pomMat = knitMat(def.accentHex ?? '#f8fafc');
      const pomCore = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 14), pomMat);
      pomCore.position.set(0, 0.49, 0.04);
      g.add(pomCore);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), pomMat);
        tuft.position.set(Math.cos(a) * 0.085, 0.49 + (i % 2 === 0 ? 0.04 : -0.03), 0.04 + Math.sin(a) * 0.085);
        g.add(tuft);
      }

      g.rotation.x = -0.14;
      break;
    }

    case 'hat_straw': {
      // Woven summer straw hat with gently waved wide brim, recessed crown & tailored grosgrain ribbon
      const strawMat = clothMat('#ffffff', 0.90, false);
      strawMat.map = getStrawTex(def.primaryHex);
      strawMat.bumpMap = getStrawTex(def.primaryHex);
      strawMat.bumpScale = 0.02;
      strawMat.side = THREE.DoubleSide;

      // Gently wavy scalloped wide brim
      const brimGeo = new THREE.CylinderGeometry(0.79, 0.81, 0.034, 48, 4);
      const bPos = brimGeo.attributes.position;
      for (let i = 0; i < bPos.count; i++) {
        const x = bPos.getX(i);
        const z = bPos.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.40) {
          const edge = (r - 0.40) / 0.41;
          const a = Math.atan2(z, x);
          const wave = Math.sin(a * 2) * 0.035 * edge - edge * edge * 0.055;
          bPos.setY(i, bPos.getY(i) + wave);
        }
      }
      brimGeo.computeVertexNormals();
      const brim = new THREE.Mesh(brimGeo, strawMat);
      brim.position.y = 0.025;
      g.add(brim);

      // Bound brim edge stitch piping
      const edgeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.795, 0.015, 8, 48), clothMat(def.accentHex ?? '#e8c97a', 0.85));
      edgeTrim.rotation.x = Math.PI / 2;
      edgeTrim.position.y = -0.025;
      g.add(edgeTrim);

      // Slightly tapered crown with realistic gentle dimple on top
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.445, 0.34, 32), strawMat);
      crown.position.y = 0.19;
      g.add(crown);
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.032, 10, 32), strawMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.355;
      g.add(topRim);
      const topRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.02, 28), strawMat);
      topRecess.position.y = 0.34;
      g.add(topRecess);

      // Grosgrain silk ribbon & sculpted side bow with notched tails
      const ribMat = clothMat(def.secondaryHex, 0.56);
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.438, 0.452, 0.105, 32), ribMat);
      ribbon.position.y = 0.09;
      g.add(ribbon);

      const knot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.095, 0.065), ribMat);
      knot.position.set(0.455, 0.09, 0.04);
      g.add(knot);
      for (const s of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.028, 8, 16), ribMat);
        loop.scale.set(1.15, 0.72, 0.55);
        loop.rotation.y = Math.PI / 2;
        loop.rotation.z = s * 0.25;
        loop.position.set(0.47, 0.095, 0.04 + s * 0.095);
        g.add(loop);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.19, 0.052), ribMat);
        tail.position.set(0.48, 0.00, 0.04 + s * 0.065);
        tail.rotation.x = s * 0.28;
        tail.rotation.z = 0.28;
        g.add(tail);
      }

      g.position.set(0, 0.07, -0.02);
      g.rotation.x = -0.08;
      break;
    }

    case 'hat_beret_wine': {
      // Soft felt wool artist beret with contoured lip, angled stem & engraved brass brooch
      const felt = clothMat(def.primaryHex, 0.94, false);
      felt.sheen = 0.78;
      const dark = clothMat(def.secondaryHex, 0.90);

      // Sculpted Lathe beret profile (tucked rim flaring cleanly into soft domed top)
      const pts = [
        new THREE.Vector2(0.35, 0.00),
        new THREE.Vector2(0.42, 0.04),
        new THREE.Vector2(0.56, 0.11),
        new THREE.Vector2(0.54, 0.19),
        new THREE.Vector2(0.38, 0.26),
        new THREE.Vector2(0.14, 0.28),
        new THREE.Vector2(0.0, 0.275),
      ];
      const bodyGeo = new THREE.LatheGeometry(pts, 36);
      felt.side = THREE.DoubleSide;
      const body = new THREE.Mesh(bodyGeo, felt);
      body.position.set(0.06, 0.02, 0.0);
      g.add(body);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.375, 0.065, 32), leatherMat(def.secondaryHex, 0.3, 0.55));
      band.position.y = 0.015;
      g.add(band);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.12, 12), dark);
      stem.position.set(0.06, 0.325, 0);
      stem.rotation.z = -0.22;
      g.add(stem);

      // Brass crest brooch on front-left rim
      const gold = metalMat(def.accentHex ?? '#e8c468', 0.2, 0.92);
      const brooch = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.014, 8, 18), gold);
      brooch.position.set(-0.26, 0.12, -0.44);
      brooch.lookAt(-0.6, 0.25, -1.0);
      g.add(brooch);
      const broochGem = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), gemMat('#e11d48'));
      broochGem.position.copy(brooch.position);
      g.add(broochGem);

      g.rotation.z = -0.20;
      g.rotation.x = -0.09;
      break;
    }

    case 'hat_police': {
      // Structured navy police peaked cap with flared octagonal crown, glossy patent visor & brass shield
      const navy = clothMat(def.primaryHex, 0.78);
      const whitePipe = clothMat('#e2e8f0', 0.6);
      const patent = leatherMat('#0a0d12', 1.0, 0.08, false);
      const gold = metalMat(def.accentHex ?? '#f4c542', 0.18, 0.94);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.415, 0.23, 32), navy);
      crown.position.y = 0.185;
      crown.scale.set(1.04, 1, 1.08);
      g.add(crown);

      const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.055, 32), navy);
      topDisc.position.y = 0.305;
      topDisc.scale.set(1.04, 1, 1.08);
      g.add(topDisc);

      // Crisp crown piping trim
      const pipe = new THREE.Mesh(new THREE.TorusGeometry(0.512, 0.014, 8, 32), whitePipe);
      pipe.rotation.x = Math.PI / 2;
      pipe.scale.set(1.04, 1.08, 1);
      pipe.position.y = 0.325;
      g.add(pipe);

      // Glossy structured leather band
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.422, 0.428, 0.125, 32), leatherMat(def.secondaryHex, 0.72, 0.24));
      band.position.y = 0.062;
      band.scale.set(1.02, 1, 1.04);
      g.add(band);

      // Curved glossy patent peak visor
      const visor = new THREE.Mesh(createCurvedVisorGeometry(0.39, 0.40, 0.88, 0.11, 0.028), patent);
      visor.position.set(0, 0.018, -0.02);
      g.add(visor);

      // Braided gold chin strap cord + twin side brass buttons
      const cord = new THREE.Mesh(
        new THREE.TorusGeometry(0.438, 0.020, 8, 28, Math.PI * 0.90),
        gold,
      );
      cord.rotation.x = Math.PI / 2 + 0.06;
      cord.rotation.z = Math.PI * 0.05;
      cord.position.set(0, 0.052, -0.02);
      g.add(cord);
      for (const s of [-1, 1]) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), gold);
        stud.position.set(s * 0.435, 0.055, -0.02);
        g.add(stud);
      }

      // Layered gold police shield badge
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.065, 0.034, 6), gold);
      shield.rotation.x = Math.PI / 2;
      shield.position.set(0, 0.225, -0.49);
      g.add(shield);
      const innerShield = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.04, 6), metalMat('#1e3a8a', 0.25, 0.65));
      innerShield.rotation.x = Math.PI / 2;
      innerShield.position.set(0, 0.225, -0.492);
      g.add(innerShield);

      g.position.set(0, 0.02, -0.02);
      g.rotation.x = -0.09;
      break;
    }

    case 'hat_sailor': {
      // Crisp naval sailor hat with flared top, twin tape stripes, anchor badge & notched ribbons
      const white = clothMat(def.primaryHex, 0.80);
      const navy = clothMat(def.secondaryHex, 0.80);
      const gold = metalMat(def.accentHex ?? '#f2c14e', 0.2, 0.92);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.41, 0.21, 32), white);
      body.position.y = 0.165;
      body.scale.set(1.02, 1, 1.04);
      g.add(body);
      const crownFlat = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.03, 32), white);
      crownFlat.position.y = 0.27;
      crownFlat.scale.set(1.02, 1, 1.04);
      g.add(crownFlat);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.416, 0.418, 0.115, 32), navy);
      band.position.y = 0.048;
      band.scale.set(1.02, 1, 1.04);
      g.add(band);

      // Twin crisp tape stripes around top crown rim
      for (const yOff of [0.23, 0.26]) {
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.012, 8, 32), navy);
        stripe.rotation.x = Math.PI / 2;
        stripe.scale.set(1.02, 1.04, 1);
        stripe.position.y = yOff;
        g.add(stripe);
      }

      // Gold anchor disc front emblem
      const emblemRing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.025, 18), gold);
      emblemRing.rotation.x = Math.PI / 2;
      emblemRing.position.set(0, 0.052, -0.435);
      g.add(emblemRing);
      const anchorBar = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.072, 0.03), navy);
      anchorBar.position.set(0, 0.052, -0.44);
      g.add(anchorBar);

      // Trailing curved navy ribbons at back
      for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.06, 0.02, 0.42),
          new THREE.Vector3(s * 0.11, -0.14, 0.52),
          new THREE.Vector3(s * 0.16, -0.30, 0.58),
        ]);
        const ribbonGeo = new THREE.TubeGeometry(curve, 12, 0.036, 4, false);
        ribbonGeo.scale(1.2, 1, 0.35);
        g.add(new THREE.Mesh(ribbonGeo, navy));
      }

      g.position.y = 0.04;
      g.rotation.x = -0.07;
      break;
    }

    case 'hat_chef': {
      // Authentic fluted pleated chef toque with billowing top folds & crisp red piped band
      const white = clothMat(def.primaryHex, 0.88);
      const puffMat = clothMat(def.primaryHex, 0.92);
      const red = clothMat(def.accentHex ?? '#d43f3f', 0.65);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.425, 0.24, 32), white);
      band.position.y = 0.11;
      g.add(band);
      const redPipe = new THREE.Mesh(new THREE.TorusGeometry(0.426, 0.018, 8, 32), red);
      redPipe.rotation.x = Math.PI / 2;
      redPipe.position.y = 0.015;
      g.add(redPipe);
      const bandTop = new THREE.Mesh(new THREE.TorusGeometry(0.416, 0.02, 8, 32), white);
      bandTop.rotation.x = Math.PI / 2;
      bandTop.position.y = 0.22;
      g.add(bandTop);

      // Fluted vertical pleats radiating up into the puffy crown
      const pleatCount = 16;
      for (let i = 0; i < pleatCount; i++) {
        const a = (i / pleatCount) * Math.PI * 2;
        const pleat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.088, 0.056, 0.28, 12),
          puffMat,
        );
        pleat.position.set(Math.cos(a) * 0.37, 0.35, Math.sin(a) * 0.37);
        pleat.rotation.z = -Math.cos(a) * 0.28;
        pleat.rotation.x = Math.sin(a) * 0.28;
        g.add(pleat);
      }

      // Billowing top cloud crown
      const topDome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 26, 18), puffMat);
      topDome.scale.set(1.06, 0.56, 1.06);
      topDome.position.y = 0.49;
      g.add(topDome);

      g.position.set(0, 0.03, 0.02);
      g.rotation.x = -0.07;
      break;
    }

    case 'hat_detective': {
      // Classic herringbone tweed deerstalker with curved front & back visors and tied ear flaps
      const tweedTex = getTweedTex(def.primaryHex, def.secondaryHex);
      const tweedMat = clothMat('#ffffff', 0.92, false);
      tweedMat.map = tweedTex;
      tweedMat.side = THREE.DoubleSide;
      const trimMat = clothMat(def.accentHex ?? '#b98b52', 0.72);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
        tweedMat,
      );
      dome.scale.set(0.96, 0.92, 1.15);
      dome.position.y = -0.02;
      g.add(dome);

      // Raised center panel seam
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.452, 0.012, 6, 24, Math.PI), clothMat(def.secondaryHex, 0.9));
      seam.scale.set(1.15, 0.92, 1);
      seam.rotation.y = Math.PI / 2;
      seam.position.y = -0.02;
      g.add(seam);

      // Curved front and back visors
      const frontVisor = new THREE.Mesh(createCurvedVisorGeometry(0.35, 0.34, 0.85, 0.09, 0.028), tweedMat);
      frontVisor.position.set(0, 0.01, -0.06);
      g.add(frontVisor);
      const backVisor = new THREE.Mesh(createCurvedVisorGeometry(0.35, 0.32, 0.85, 0.09, 0.028), tweedMat);
      backVisor.rotation.y = Math.PI;
      backVisor.position.set(0, 0.01, 0.06);
      g.add(backVisor);

      // Side ear-flap bands curving up to top ribbon bow knot
      for (const s of [-1, 1]) {
        const flapCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.43, 0.03, 0),
          new THREE.Vector3(s * 0.34, 0.28, 0),
          new THREE.Vector3(s * 0.06, 0.41, 0),
        ]);
        const flapGeo = new THREE.TubeGeometry(flapCurve, 12, 0.055, 8, false);
        flapGeo.scale(0.55, 1, 1.9);
        g.add(new THREE.Mesh(flapGeo, tweedMat));
      }

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.026, 8, 30), trimMat);
      band.rotation.x = Math.PI / 2;
      band.scale.set(0.96, 1.15, 1);
      band.position.y = 0.02;
      g.add(band);

      // Crisp tied ribbon bow at apex
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), trimMat);
      knot.position.set(0, 0.425, 0);
      g.add(knot);
      for (const s of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.020, 8, 14), trimMat);
        loop.position.set(s * 0.075, 0.435, 0);
        loop.rotation.z = s * 0.35;
        g.add(loop);
      }

      g.position.y = 0.02;
      g.rotation.x = -0.07;
      break;
    }

    case 'hat_silk': {
      // Victorian curved-brim top hat with pinched waisted bell crown, satin ribbon & brass buckle
      const silk = leatherMat(def.primaryHex, 0.35, 0.46, false);
      silk.side = THREE.DoubleSide;
      const satin = leatherMat(def.secondaryHex, 0.55, 0.34, false);
      const gold = metalMat(def.accentHex ?? '#f5d061', 0.18, 0.94);

      // Gently upturned curled brim
      const brimGeo = new THREE.CylinderGeometry(0.64, 0.64, 0.042, 42, 3);
      const pos = brimGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.36) {
          const edge = (r - 0.36) / 0.28;
          const sideFactor = Math.abs(x) / Math.max(r, 0.001);
          const lift = Math.pow(edge, 1.8) * (0.075 * sideFactor * sideFactor - 0.02);
          pos.setY(i, pos.getY(i) + lift);
        }
      }
      brimGeo.computeVertexNormals();
      const brim = new THREE.Mesh(brimGeo, silk);
      brim.position.y = 0.03;
      g.add(brim);

      // Waisted classic bell-top crown using LatheGeometry
      const crownPts = [
        new THREE.Vector2(0.365, 0.03),
        new THREE.Vector2(0.348, 0.24),
        new THREE.Vector2(0.360, 0.46),
        new THREE.Vector2(0.415, 0.68),
        new THREE.Vector2(0.39, 0.70),
        new THREE.Vector2(0.0, 0.695),
      ];
      const crownGeo = new THREE.LatheGeometry(crownPts, 36);
      const crown = new THREE.Mesh(crownGeo, silk);
      g.add(crown);

      // Grosgrain satin band & antique frame buckle
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.358, 0.372, 0.145, 36), satin);
      ribbon.position.y = 0.12;
      g.add(ribbon);

      const buckleFrame = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 4), gold);
      buckleFrame.rotation.z = Math.PI / 4;
      buckleFrame.scale.set(1.15, 0.92, 0.7);
      buckleFrame.position.set(0, 0.12, -0.375);
      g.add(buckleFrame);

      g.position.set(0, 0.03, 0.02);
      g.rotation.z = -0.05;
      break;
    }

    case 'hat_crown': {
      // Sculpted royal gold crown with beaded molding rims, velvet cushion, 6 flared points & bezel-set gems
      const gold = metalMat(def.primaryHex, 0.14, 0.95);
      const pearlMat = new THREE.MeshPhysicalMaterial({
        color: '#fff9ec',
        roughness: 0.14,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.445, 0.40, 0.25, 36), gold);
      band.position.y = 0.125;
      g.add(band);

      const botRim = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.034, 12, 36), gold);
      botRim.rotation.x = Math.PI / 2;
      botRim.position.y = 0.02;
      g.add(botRim);
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.445, 0.024, 10, 36), gold);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.245;
      g.add(topRim);

      // Tufted crimson velvet inner dome
      const cushion = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        clothMat(def.secondaryHex, 0.86, false),
      );
      cushion.scale.y = 0.68;
      cushion.position.y = 0.18;
      g.add(cushion);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const cx = Math.cos(a);
        const cz = Math.sin(a);

        // Tall flared royal point + side fleur nibs
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.35, 6), gold);
        spike.position.set(cx * 0.415, 0.39, cz * 0.415);
        spike.rotation.z = -cx * 0.18;
        spike.rotation.x = cz * 0.18;
        g.add(spike);

        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), pearlMat);
        pearl.position.set(cx * 0.45, 0.56, cz * 0.45);
        g.add(pearl);

        // Bezel-set ruby / sapphire gem on band
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.04, 16), gold);
        bezel.position.set(cx * 0.432, 0.13, cz * 0.432);
        bezel.lookAt(cx * 1.4, 0.13, cz * 1.4);
        bezel.rotateX(Math.PI / 2);
        g.add(bezel);

        const gemColor = i % 2 === 0 ? def.secondaryHex : def.accentHex ?? '#38bdf8';
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), gemMat(gemColor));
        gem.position.set(cx * 0.448, 0.13, cz * 0.448);
        g.add(gem);
      }

      // Tiny cross finial atop velvet dome
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), gold);
      finial.position.set(0, 0.44, 0);
      g.add(finial);

      g.position.set(0, 0.03, -0.02);
      g.rotation.x = -0.08;
      break;
    }

    default:
      return null;
  }

  return finalizeShadows(g);
}

export function buildUniformMesh(costumeId: string): THREE.Group | null {
  const def = COSTUME_BY_ID[costumeId];
  if (!def || def.slot !== 'uniform') return null;

  const g = new THREE.Group();
  g.name = `costume_uniform_${costumeId}`;

  // Exact contoured garment profile wrapping HeroMouse_v2.glb Plump Body (rx=0.67, rz=0.78)
  // AND Chest front bulge (z=-0.80 in uniformAnchor local space) with generous cloth clearance.
  const Z_SCALE = 1.22;
  const torsoRadiusAt = (y: number, extra = 0): number => {
    const t = THREE.MathUtils.clamp((y - 0.08) / 0.62, -1.2, 1.2);
    return 0.775 - 0.14 * t * t + extra;
  };
  const frontZAt = (y: number, extra = 0.025): number =>
    -(torsoRadiusAt(y) * Z_SCALE + extra);

  const makeContouredShell = (
    mat: THREE.Material,
    yMin = -0.44,
    yMax = 0.50,
    extra = 0,
    segments = 32,
    heightSteps = 14,
  ): THREE.Mesh => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= heightSteps; i++) {
      const y = THREE.MathUtils.lerp(yMin, yMax, i / heightSteps);
      pts.push(new THREE.Vector2(torsoRadiusAt(y, extra), y));
    }
    const geo = new THREE.LatheGeometry(pts, segments);
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(1.0, 1.0, Z_SCALE);
    return mesh;
  };

  const makeRingAt = (
    mat: THREE.Material,
    y: number,
    tubeRadius: number,
    extra = 0.015,
  ): THREE.Mesh => {
    const r = torsoRadiusAt(y, extra);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tubeRadius, 10, 34), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    ring.scale.set(1.0, Z_SCALE, 1.0);
    return ring;
  };

  const addCapSleeves = (mat: THREE.Material, y = 0.34, len = 0.24) => {
    for (const s of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, len, 16), mat);
      sleeve.position.set(s * 0.64, y, -0.06);
      sleeve.rotation.z = s * -0.58;
      sleeve.rotation.x = 0.22;
      g.add(sleeve);
    }
  };

  switch (costumeId) {
    case 'uni_tee_white': {
      const white = clothMat(def.primaryHex, 0.86);
      const blue = clothMat(def.accentHex ?? '#3b82f6', 0.72);
      g.add(makeContouredShell(white, -0.34, 0.50));
      addCapSleeves(white, 0.36, 0.24);
      g.add(makeRingAt(blue, 0.50, 0.06, 0.0));
      g.add(makeRingAt(clothMat(def.secondaryHex, 0.86), -0.34, 0.04, 0.008));
      // Crisp chest accent bar & emblem
      const chestMark = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.05), blue);
      chestMark.position.set(0, 0.16, frontZAt(0.16, 0.01));
      g.add(chestMark);
      break;
    }

    case 'uni_hoodie_gray': {
      const gray = clothMat(def.primaryHex, 0.94);
      const darkGray = clothMat(def.secondaryHex, 0.95);
      g.add(makeContouredShell(gray, -0.38, 0.52));
      addCapSleeves(gray, 0.34, 0.30);
      // Hem ribbing band
      g.add(makeRingAt(darkGray, -0.38, 0.06, 0.01));
      // Cozy hood resting on back shoulders
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.48, 22, 16), darkGray);
      hood.scale.set(1.22, 0.56, 0.92);
      hood.position.set(0, 0.50, 0.56);
      g.add(hood);
      // Thick neck collar wrap
      g.add(makeRingAt(darkGray, 0.50, 0.08, 0.0));
      // Front kangaroo pocket
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.10), darkGray);
      pocket.position.set(0, -0.10, frontZAt(-0.10, 0.015));
      g.add(pocket);
      // White drawstrings clearly in front
      const strMat = clothMat(def.accentHex ?? '#f3f4f6', 0.8);
      for (const s of [-1, 1]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.36, 10), strMat);
        cord.position.set(s * 0.16, 0.28, frontZAt(0.28, 0.03));
        cord.rotation.x = -0.10;
        g.add(cord);
      }
      break;
    }

    case 'uni_overalls_blue': {
      const redTee = clothMat(def.accentHex ?? '#e11d48', 0.84);
      const denim = clothMat(def.primaryHex, 0.9);
      const darkDenim = clothMat('#214578', 0.92);
      const brass = metalMat(def.secondaryHex, 0.2, 0.92);
      // Full undershirt upper half
      g.add(makeContouredShell(redTee, 0.04, 0.50));
      addCapSleeves(redTee, 0.36, 0.24);
      g.add(makeRingAt(clothMat('#b91c1c', 0.8), 0.50, 0.055, 0.0));
      // Full denim lower half slightly proud of undershirt
      g.add(makeContouredShell(denim, -0.44, 0.06, 0.025));
      // Thick denim waist rim
      g.add(makeRingAt(darkDenim, 0.05, 0.04, 0.03));
      // Prominent front bib sitting cleanly on chest
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.10), denim);
      bib.position.set(0, 0.24, frontZAt(0.24, 0.035));
      bib.rotation.x = -0.16;
      g.add(bib);
      // Front bib pocket
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.05), darkDenim);
      pocket.position.set(0, 0.20, frontZAt(0.20, 0.075));
      pocket.rotation.x = -0.16;
      g.add(pocket);
      // Shoulder straps wrapping front-to-back & brass buttons
      for (const s of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 22, Math.PI * 1.1), denim);
        strap.rotation.y = Math.PI / 2;
        strap.position.set(s * 0.25, 0.26, -0.02);
        strap.scale.set(1.54, 0.64, 1);
        g.add(strap);

        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 16), brass);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(s * 0.25, 0.39, frontZAt(0.39, 0.06));
        g.add(btn);
      }
      break;
    }

    case 'uni_apron_chef': {
      const white = clothMat(def.primaryHex, 0.84);
      const dark = clothMat(def.accentHex ?? '#1f2937', 0.82);
      const red = clothMat(def.secondaryHex, 0.62);
      // Full crisp white chef coat underneath!
      g.add(makeContouredShell(white, -0.10, 0.50));
      addCapSleeves(white, 0.36, 0.24);
      // Dark chef trousers skirt at lower waist
      g.add(makeContouredShell(dark, -0.44, -0.04, 0.015));
      // Clean apron panel over lower front
      const apronFront = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.08), white);
      apronFront.position.set(0, -0.22, frontZAt(-0.22, 0.04));
      apronFront.rotation.x = 0.10;
      g.add(apronFront);
      // Waist tie belt
      g.add(makeRingAt(white, -0.02, 0.05, 0.025));
      // Double-breasted black chef buttons
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const by = 0.10 + i * 0.12;
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), dark);
          btn.position.set(s * 0.17, by, frontZAt(by, 0.02));
          g.add(btn);
        }
      }
      // Red neckerchief collar & front knot
      g.add(makeRingAt(red, 0.50, 0.075, 0.01));
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 6), red);
      tail.rotation.x = Math.PI + 0.12;
      tail.position.set(0, 0.32, frontZAt(0.32, 0.045));
      g.add(tail);
      break;
    }

    case 'uni_soccer_blue': {
      const tex = makeStripeTexture(def.primaryHex, def.secondaryHex, true, 8);
      const jerseyMat = clothMat('#ffffff', 0.68);
      jerseyMat.map = tex;
      const blue = clothMat(def.primaryHex, 0.7);
      const yellow = clothMat(def.accentHex ?? '#facc15', 0.6);
      g.add(makeContouredShell(jerseyMat, -0.34, 0.50));
      addCapSleeves(blue, 0.36, 0.24);
      g.add(makeRingAt(yellow, 0.50, 0.06, 0.0));
      g.add(makeRingAt(clothMat(def.secondaryHex, 0.75), -0.34, 0.042, 0.008));
      // Chest crest badge
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 18), metalMat(def.accentHex ?? '#facc15', 0.25, 0.7));
      crest.rotation.x = Math.PI / 2;
      crest.position.set(-0.24, 0.22, frontZAt(0.22, 0.01));
      crest.rotation.z = 0.22;
      g.add(crest);
      break;
    }

    case 'uni_baseball_cream': {
      const tex = makeStripeTexture(def.primaryHex, def.secondaryHex, true, 12);
      const jerseyMat = clothMat('#ffffff', 0.78);
      jerseyMat.map = tex;
      const red = clothMat(def.secondaryHex, 0.68);
      const dark = clothMat(def.accentHex ?? '#1f2937', 0.55);
      g.add(makeContouredShell(jerseyMat, -0.38, 0.50));
      addCapSleeves(red, 0.36, 0.24);
      g.add(makeRingAt(red, 0.50, 0.06, 0.0));
      g.add(makeRingAt(dark, -0.32, 0.052, 0.015));
      // Bold center button placket
      for (let i = 0; i < 4; i++) {
        const py = -0.18 + i * 0.18;
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), red);
        btn.position.set(0, py, frontZAt(py, 0.025));
        g.add(btn);
      }
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.74, 0.05), red);
      strip.position.set(0, 0.10, frontZAt(0.10, 0.005));
      g.add(strip);
      break;
    }

    case 'uni_sailor_navy': {
      const white = clothMat(def.primaryHex, 0.82);
      const navy = clothMat(def.secondaryHex, 0.82);
      const red = clothMat(def.accentHex ?? '#cf2a37', 0.6);
      g.add(makeContouredShell(white, -0.36, 0.50));
      addCapSleeves(white, 0.36, 0.24);
      // Wide sailor navy collar wrap
      g.add(makeContouredShell(navy, 0.28, 0.52, 0.025));
      // Crisp white collar stripe
      g.add(makeRingAt(white, 0.32, 0.028, 0.032));
      g.add(makeRingAt(navy, -0.34, 0.055, 0.01));
      // Prominent red sailor bow at front chest
      const bz = frontZAt(0.32, 0.06);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), red);
      knot.position.set(0, 0.32, bz);
      g.add(knot);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.095, 0.05), red);
        wing.position.set(s * 0.13, 0.32, bz);
        wing.rotation.z = s * -0.22;
        g.add(wing);
      }
      break;
    }

    case 'uni_vest_tweed': {
      const tweed = clothMat(def.primaryHex, 0.9);
      const shirt = clothMat(def.secondaryHex, 0.8);
      const wine = clothMat(def.accentHex ?? '#a3242b', 0.58);
      const brass = metalMat('#e0b354', 0.22, 0.9);
      // Shirt base & sleeves
      g.add(makeContouredShell(shirt, -0.34, 0.51));
      addCapSleeves(shirt, 0.36, 0.26);
      // Tweed waistcoat wrapping tightly outside shirt
      g.add(makeContouredShell(tweed, -0.32, 0.32, 0.028));
      g.add(makeRingAt(shirt, 0.50, 0.06, 0.0));
      // Gold vest buttons
      for (let i = 0; i < 3; i++) {
        const by = -0.14 + i * 0.16;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), brass);
        b.position.set(0, by, frontZAt(by, 0.05));
        g.add(b);
      }
      // Wine bowtie clearly popping in front
      const bz = frontZAt(0.40, 0.045);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), wine);
      knot.position.set(0, 0.40, bz);
      g.add(knot);
      for (const s of [-1, 1]) {
        const flap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.20, 4), wine);
        flap.rotation.z = s * (Math.PI / 2);
        flap.position.set(s * 0.12, 0.40, bz);
        g.add(flap);
      }
      break;
    }

    case 'uni_suit_tux': {
      const black = clothMat(def.primaryHex, 0.44);
      const white = clothMat(def.secondaryHex, 0.72);
      const satin = leatherMat('#2c2c38', 0.8, 0.22);
      const red = clothMat(def.accentHex ?? '#e11d48', 0.42);
      g.add(makeContouredShell(black, -0.38, 0.50));
      addCapSleeves(black, 0.36, 0.26);
      // Crisp white dress shirt panel on front chest
      const shirtPanel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.08), white);
      shirtPanel.position.set(0, 0.18, frontZAt(0.18, 0.02));
      g.add(shirtPanel);
      // Glossy satin lapels framing the shirt
      for (const s of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, 0.08), satin);
        lapel.position.set(s * 0.22, 0.18, frontZAt(0.18, 0.03));
        lapel.rotation.z = s * 0.22;
        g.add(lapel);
      }
      // Red bowtie & pocket square
      const bz = frontZAt(0.42, 0.065);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), red);
      knot.position.set(0, 0.42, bz);
      g.add(knot);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.22, 4), red);
        wing.rotation.z = s * (Math.PI / 2);
        wing.position.set(s * 0.13, 0.42, bz);
        g.add(wing);
      }
      const sq = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.05), red);
      sq.position.set(-0.38, 0.18, frontZAt(0.18, -0.04));
      sq.rotation.y = 0.42;
      g.add(sq);
      break;
    }

    case 'uni_cape_royal': {
      const redVelvet = clothMat(def.primaryHex, 0.74);
      const ermine = clothMat(def.secondaryHex, 0.96);
      const gold = metalMat(def.accentHex ?? '#f2c14e', 0.16, 0.94);

      // Regal crimson royal tunic covering entire torso
      g.add(makeContouredShell(redVelvet, -0.40, 0.50));
      addCapSleeves(redVelvet, 0.36, 0.26);
      // Golden royal belt across waist
      g.add(makeRingAt(gold, -0.04, 0.045, 0.02));
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.07), gold);
      buckle.position.set(0, -0.04, frontZAt(-0.04, 0.04));
      g.add(buckle);

      // Flowing grand cape draped behind shoulders (+Z is back of mouse)
      const capeGeo = new THREE.CylinderGeometry(0.76, 1.10, 1.12, 24, 1, true, -Math.PI * 0.55, Math.PI * 1.1);
      const capeMat = clothMat(def.primaryHex, 0.78);
      capeMat.side = THREE.DoubleSide;
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.set(0, -0.02, 0.18);
      cape.rotation.x = -0.24;
      g.add(cape);

      // Fluffy white ermine fur shoulder mantle
      g.add(makeRingAt(ermine, 0.49, 0.13, 0.04));

      // Front golden chain & medallions clearly outside mantle
      const cz = frontZAt(0.42, 0.06);
      for (const s of [-1, 1]) {
        const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 16), gold);
        clasp.rotation.x = Math.PI / 2;
        clasp.position.set(s * 0.25, 0.42, cz);
        g.add(clasp);
      }
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.028, 8, 18, Math.PI), gold);
      chain.rotation.z = Math.PI;
      chain.position.set(0, 0.42, cz - 0.02);
      g.add(chain);

      // Hem fur trim at bottom back aligned with tilted cape bottom
      const hem = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.07, 10, 22, Math.PI * 0.95), ermine);
      hem.rotation.x = Math.PI / 2 - 0.24;
      hem.rotation.z = Math.PI * 0.025;
      hem.position.set(0, -0.56, 0.31);
      g.add(hem);
      break;
    }

    default:
      return null;
  }

  return finalizeShadows(g);
}

/** Exact ergonomic footprint half-width matched to HeroMouse_v2.glb Left/Right Foot slices (823/823 verts enclosed) */
const FOOT_Z_MIN = -0.475;
const FOOT_Z_MAX = 0.430;

function footProfilePoint(uAngle: number, pad = 0): [number, number] {
  // Smooth egg/capsule foot contour: slightly fuller forefoot, rounded heel
  const sinA = Math.sin(uAngle);
  const cosA = Math.cos(uAngle);
  // cosA = -1 -> toe (-Z), cosA = +1 -> heel (+Z)
  const t = (cosA + 1) * 0.5; // 0 = toe tip, 1 = heel back
  const z = THREE.MathUtils.lerp(FOOT_Z_MIN - pad, FOOT_Z_MAX + pad, t);

  // Vertex-verified width curve derived from exact GLB foot slices (+0.022..+0.056 clearance)
  let hw: number;
  if (t < 0.55) {
    hw = 0.320 * Math.pow(Math.max(0, Math.sin((t / 0.55) * (Math.PI / 2))), 0.36);
  } else {
    const u = (t - 0.55) / 0.45;
    hw = 0.320 * (0.88 + 0.12 * Math.cos(u * (Math.PI / 2))) * Math.pow(Math.max(0, 1 - Math.pow(u, 3.0)), 0.34);
  }
  const x = sinA * (hw + pad * Math.max(0.25, Math.abs(sinA)));
  return [x, z];
}

function makeShoeFootShape(pad = 0, segments = 40): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const [x, z] = footProfilePoint(a, pad);
    // RotateX(-PI/2) maps (x, y) -> (x, 0, -y), so use y = -z
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  return shape;
}

function createExtrudedSole(
  thickness: number,
  yBottom: number,
  pad = 0.012,
  bevel = 0.016,
): THREE.BufferGeometry {
  const shape = makeShoeFootShape(pad, 40);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, thickness - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.75,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom + bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Smoothly lofted organic shoe upper shell that 100% encloses HeroMouse_v2.glb foot & toe pads */
function createContouredUpperGeometry(
  yBase = -0.095,
  heightAtInstep = 0.275,
  toeHeight = 0.165,
  heelHeight = 0.285,
  pad = 0.002,
  uSegs = 40,
  vSegs = 14,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Target center slightly toward ankle/instep so arch slopes naturally forward toward toe
  const centerZ = 0.07;

  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs;
    // Superellipse vertical wall staying full width past foot widest Y before curving over top
    const rScale = Math.pow(Math.max(0, 1 - Math.pow(v, 3.6)), 0.28);
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const a = u * Math.PI * 2;
      const [bx, bz] = footProfilePoint(a, pad);
      // tZ = 0 at toe (-Z), 1 at heel (+Z)
      const tZ = THREE.MathUtils.clamp((bz - FOOT_Z_MIN) / (FOOT_Z_MAX - FOOT_Z_MIN), 0, 1);
      const localTop =
        tZ < 0.58
          ? THREE.MathUtils.lerp(toeHeight, heightAtInstep, Math.pow(tZ / 0.58, 0.72))
          : THREE.MathUtils.lerp(heightAtInstep, heelHeight, (tZ - 0.58) / 0.42);
      const x = bx * rScale;
      const z = THREE.MathUtils.lerp(centerZ, bz, rScale);
      const y = THREE.MathUtils.lerp(yBase, localTop, Math.pow(v, 0.88));
      positions.push(x, y, z);
      uvs.push(u * 2, v);
    }
  }

  const stride = uSegs + 1;
  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * stride + i;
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

/** Realistic crossed 3D tubular shoelace spanning the instep vamp */
function addCrossedLaces(
  group: THREE.Group,
  laceMat: THREE.Material,
  eyeletMat: THREE.Material,
  rows = 3,
  zStart = -0.18,
  zStep = 0.088,
  yStart = 0.215,
  yStep = 0.028,
  halfSpan = 0.145,
) {
  for (let i = 0; i < rows; i++) {
    const z0 = zStart + i * zStep;
    const y0 = yStart + i * yStep;
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.007, 6, 12), eyeletMat);
      eye.rotation.x = Math.PI / 2 - 0.3;
      eye.rotation.y = s * 0.22;
      eye.position.set(s * halfSpan, y0 - 0.012, z0);
      group.add(eye);
    }
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-halfSpan, y0, z0),
      new THREE.Vector3(0, y0 + 0.028, z0 + 0.008),
      new THREE.Vector3(halfSpan, y0, z0),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(barCurve, 10, 0.014, 7, false), laceMat));
    if (i < rows - 1) {
      const z1 = z0 + zStep;
      const y1 = y0 + yStep;
      const crossCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-halfSpan, y0, z0),
        new THREE.Vector3(0, (y0 + y1) * 0.5 + 0.032, (z0 + z1) * 0.5),
        new THREE.Vector3(halfSpan, y1, z1),
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(crossCurve, 10, 0.012, 6, false), laceMat));
    }
  }
}

function addPaddedCollar(
  group: THREE.Group,
  mat: THREE.Material,
  y = 0.25,
  z = 0.20,
  rx = 0.265,
  rz = 0.22,
  tube = 0.048,
) {
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1, tube / rx, 12, 28), mat);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(rx, rz, 1);
  collar.position.set(0, y, z);
  group.add(collar);
}

function addBootShaft(
  group: THREE.Group,
  upperMat: THREE.Material,
  shaftHeight: number,
  yStart = 0.21,
  z = 0.19,
  topRx = 0.278,
  botRx = 0.268,
) {
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(topRx, botRx, shaftHeight, 28, 1, false),
    upperMat,
  );
  shaft.scale.set(1.0, 1.0, 1.12);
  shaft.position.set(0, yStart + shaftHeight * 0.5, z);
  group.add(shaft);
}

function addStackedHeel(group: THREE.Group, mat: THREE.Material, height = 0.06, yBottom = -0.175) {
  const heel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.235, height, 24),
    mat,
  );
  heel.scale.set(0.95, 1, 0.85);
  heel.position.set(0, yBottom + height * 0.5, 0.20);
  group.add(heel);
}

export function buildShoeMesh(costumeId: string): THREE.Group | null {
  const def = COSTUME_BY_ID[costumeId];
  if (!def || def.slot !== 'shoes') return null;

  const g = new THREE.Group();
  g.name = `costume_shoe_${costumeId}`;

  const addBaseShellAndSole = (
    upperMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
    soleMat: THREE.Material,
    foxingMat?: THREE.Material,
    opts?: {
      soleThick?: number;
      instepY?: number;
      toeY?: number;
      heelY?: number;
      pad?: number;
    },
  ) => {
    upperMat.side = THREE.DoubleSide;
    const soleThick = opts?.soleThick ?? 0.088;
    const soleGeo = createExtrudedSole(soleThick, -0.158, 0.015, 0.014);
    g.add(new THREE.Mesh(soleGeo, soleMat));

    if (foxingMat) {
      const foxGeo = createExtrudedSole(0.032, -0.095, 0.012, 0.004);
      g.add(new THREE.Mesh(foxGeo, foxingMat));
    }

    const upperGeo = createContouredUpperGeometry(
      -0.095,
      opts?.instepY ?? 0.265,
      opts?.toeY ?? 0.170,
      opts?.heelY ?? 0.275,
      opts?.pad ?? 0.002,
    );
    g.add(new THREE.Mesh(upperGeo, upperMat));
  };

  switch (costumeId) {
    case 'shoe_sneaker_red':
    case 'shoe_sneaker_blue': {
      const isBlue = costumeId === 'shoe_sneaker_blue';
      const canvasMat = clothMat(def.primaryHex, 0.80);
      const soleWhite = rubberMat(def.secondaryHex, true);
      const stripeMat = clothMat(def.accentHex ?? '#f8fafc', 0.65);
      const brass = metalMat('#d8dde6', 0.28, 0.85);

      addBaseShellAndSole(canvasMat, soleWhite, rubberMat('#1f2937'), {
        soleThick: 0.092,
        instepY: 0.27,
        toeY: 0.172,
        heelY: 0.28,
      });

      // Molded rubber toe cap wrapping smoothly over the front tip
      const toeCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.245, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        soleWhite,
      );
      toeCap.scale.set(1.06, 0.72, 0.92);
      toeCap.position.set(0, -0.06, -0.265);
      toeCap.rotation.x = -0.10;
      g.add(toeCap);

      // Padded collar + heel pull tab
      addPaddedCollar(g, stripeMat, 0.255, 0.195, 0.265, 0.215, 0.044);
      const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), stripeMat);
      heelTab.position.set(0, 0.21, 0.375);
      heelTab.rotation.x = -0.22;
      g.add(heelTab);

      // Crisp side racing stripes contoured to outer & inner flanks
      for (const s of [-1, 1]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.062, 0.42), stripeMat);
        stripe.position.set(s * 0.305, 0.06, 0.02);
        stripe.rotation.x = isBlue ? -0.14 : 0.06;
        stripe.rotation.y = s * 0.05;
        g.add(stripe);
        if (isBlue) {
          const accent = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.032, 0.34), metalMat('#38bdf8', 0.35, 0.25));
          accent.position.set(s * 0.308, 0.005, 0.02);
          accent.rotation.x = -0.14;
          g.add(accent);
        }
      }

      // Crossed 3D tubular shoelaces & metal eyelets
      addCrossedLaces(g, stripeMat, brass, 3, -0.17, 0.088, 0.215, 0.026, 0.142);
      break;
    }

    case 'shoe_slippers_plush': {
      const fuzz = knitMat(def.primaryHex);
      const sherpa = knitMat(def.secondaryHex);
      const suedeSole = rubberMat(def.accentHex ?? '#a4764e', true);

      addBaseShellAndSole(fuzz, suedeSole, undefined, {
        soleThick: 0.072,
        instepY: 0.255,
        toeY: 0.172,
        heelY: 0.245,
        pad: 0.012,
      });

      // Thick fluffy sherpa collar wrapping opening
      addPaddedCollar(g, sherpa, 0.235, 0.17, 0.28, 0.24, 0.082);

      // Moccasin whipstitch ridge over toe box
      const seamCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.20, 0.10, -0.16),
        new THREE.Vector3(-0.17, 0.17, -0.28),
        new THREE.Vector3(0, 0.185, -0.34),
        new THREE.Vector3(0.17, 0.17, -0.28),
        new THREE.Vector3(0.20, 0.10, -0.16),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 20, 0.018, 8, false), sherpa));
      break;
    }

    case 'shoe_leather_brown': {
      const leather = leatherMat(def.primaryHex, 0.58, 0.28);
      const darkSole = rubberMat(def.secondaryHex, true);
      const brass = metalMat(def.accentHex ?? '#d4a353', 0.2, 0.92);

      addBaseShellAndSole(leather, darkSole, leatherMat('#3a2315', 0.3, 0.55), {
        soleThick: 0.072,
        instepY: 0.255,
        toeY: 0.158,
        heelY: 0.258,
      });
      addStackedHeel(g, darkSole, 0.055, -0.175);

      // Moc-toe apron stitched ridge
      const apron = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.21, 0.13, -0.06),
        new THREE.Vector3(-0.18, 0.175, -0.27),
        new THREE.Vector3(0, 0.182, -0.34),
        new THREE.Vector3(0.18, 0.175, -0.27),
        new THREE.Vector3(0.21, 0.13, -0.06),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(apron, 20, 0.015, 8, false), leatherMat('#452715', 0.3, 0.5)));

      // Loafer leather saddle strap & brass horsebit buckle
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.028, 8, 22, Math.PI), leatherMat('#4f2c17', 0.5, 0.3));
      strap.scale.set(1.02, 0.65, 1.3);
      strap.position.set(0, 0.13, -0.05);
      g.add(strap);
      const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.013, 8, 4), brass);
      buckle.rotation.z = Math.PI / 4;
      buckle.scale.set(1.5, 0.9, 0.8);
      buckle.position.set(0, 0.265, -0.05);
      g.add(buckle);
      break;
    }

    case 'shoe_boots_yellow': {
      const rubberBoot = leatherMat(def.primaryHex, 0.82, 0.18, false);
      const lugSole = rubberMat(def.secondaryHex, true);
      const trimMat = rubberMat(def.accentHex ?? '#fef08a');

      addBaseShellAndSole(rubberBoot, lugSole, lugSole, {
        soleThick: 0.105,
        instepY: 0.28,
        toeY: 0.18,
        heelY: 0.29,
      });
      addStackedHeel(g, lugSole, 0.048, -0.175);
      addBootShaft(g, rubberBoot, 0.42, 0.21, 0.19, 0.292, 0.272);

      // Thick waterproof top collar rim & side buckle gusset
      addPaddedCollar(g, trimMat, 0.625, 0.19, 0.292, 0.325, 0.036);
      const buckleStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.052, 0.045), lugSole);
      buckleStrap.position.set(0.285, 0.56, 0.19);
      buckleStrap.rotation.y = Math.PI / 2;
      g.add(buckleStrap);
      const buckleRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 4), metalMat('#e5e7eb', 0.22, 0.88));
      buckleRing.rotation.y = Math.PI / 2;
      buckleRing.position.set(0.31, 0.56, 0.19);
      g.add(buckleRing);
      break;
    }

    case 'shoe_boots_work': {
      const workLeather = leatherMat(def.primaryHex, 0.22, 0.56);
      const darkLug = rubberMat(def.secondaryHex, true);
      const welt = leatherMat('#c49659', 0.15, 0.72);
      const brass = metalMat('#d8a848', 0.26, 0.88);
      const laceMat = clothMat('#e5d2a4', 0.9);

      addBaseShellAndSole(workLeather, darkLug, welt, {
        soleThick: 0.105,
        instepY: 0.28,
        toeY: 0.195,
        heelY: 0.29,
      });
      addStackedHeel(g, darkLug, 0.058, -0.18);
      addBootShaft(g, workLeather, 0.28, 0.20, 0.19, 0.278, 0.268);

      // Padded espresso leather ankle collar
      addPaddedCollar(g, leatherMat('#452c1b', 0.25, 0.65), 0.48, 0.19, 0.278, 0.305, 0.054);
      // Heavy laces & brass speed hooks
      addCrossedLaces(g, laceMat, brass, 4, -0.16, 0.088, 0.225, 0.042, 0.148);
      break;
    }

    case 'shoe_cleats_green': {
      const cleatMat = leatherMat(def.primaryHex, 0.52, 0.30);
      const plateMat = rubberMat(def.secondaryHex, false);
      const accent = clothMat(def.accentHex ?? '#facc15', 0.55);
      const studMat = metalMat('#cbd5e1', 0.25, 0.86);

      addBaseShellAndSole(cleatMat, plateMat, undefined, {
        soleThick: 0.068,
        instepY: 0.255,
        toeY: 0.155,
        heelY: 0.26,
      });

      // Sleek tapered speed stripes along both sides
      for (const s of [-1, 1]) {
        const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.44), clothMat(def.secondaryHex, 0.45));
        stripe1.position.set(s * 0.306, 0.05, 0.00);
        stripe1.rotation.x = -0.12;
        g.add(stripe1);
        const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.028, 0.36), accent);
        stripe2.position.set(s * 0.309, 0.095, -0.02);
        stripe2.rotation.x = -0.12;
        g.add(stripe2);
      }

      // 8 metallic conical soccer studs beneath forefoot & heel
      const studPts: [number, number][] = [
        [-0.17, -0.27], [0.17, -0.27],
        [-0.21, -0.11], [0.21, -0.11],
        [-0.19, 0.06], [0.19, 0.06],
        [-0.15, 0.25], [0.15, 0.25],
      ];
      for (const [sx, sz] of studPts) {
        const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.055, 10), studMat);
        stud.position.set(sx, -0.18, sz);
        g.add(stud);
      }
      addCrossedLaces(g, accent, studMat, 3, -0.18, 0.088, 0.21, 0.026, 0.135);
      break;
    }

    case 'shoe_high_top_gold': {
      const white = leatherMat(def.primaryHex, 0.48, 0.32);
      const gold = metalMat(def.secondaryHex, 0.22, 0.78);
      const dark = leatherMat(def.accentHex ?? '#1f2937', 0.42, 0.42);

      addBaseShellAndSole(white, rubberMat(def.secondaryHex, true), dark, {
        soleThick: 0.096,
        instepY: 0.275,
        toeY: 0.178,
        heelY: 0.285,
      });
      addBootShaft(g, white, 0.28, 0.20, 0.19, 0.278, 0.268);
      addPaddedCollar(g, gold, 0.475, 0.19, 0.278, 0.305, 0.044);

      // Court ankle strap + dark heel stabilizer & side chevron trims
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.032, 8, 28), gold);
      strap.rotation.x = Math.PI / 2;
      strap.scale.set(1.0, 1.12, 1);
      strap.position.set(0, 0.36, 0.19);
      g.add(strap);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, 0.04), dark);
      clasp.position.set(0, 0.36, -0.12);
      g.add(clasp);

      for (const s of [-1, 1]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.38), dark);
        trim.position.set(s * 0.306, 0.05, 0.02);
        trim.rotation.x = -0.12;
        g.add(trim);
      }
      addCrossedLaces(g, dark, gold, 4, -0.17, 0.082, 0.22, 0.034, 0.142);
      break;
    }

    case 'shoe_dress_black': {
      const patent = leatherMat(def.primaryHex, 1.0, 0.08, false);
      const sole = rubberMat(def.secondaryHex, true);
      const gold = metalMat(def.accentHex ?? '#d4af37', 0.18, 0.94);

      addBaseShellAndSole(patent, sole, leatherMat('#18181b', 0.8, 0.2, false), {
        soleThick: 0.068,
        instepY: 0.248,
        toeY: 0.155,
        heelY: 0.255,
      });
      addStackedHeel(g, sole, 0.056, -0.175);

      // Subtle Oxford cap-toe seam & waxed laces + gold bar
      const capSeam = new THREE.Mesh(new THREE.TorusGeometry(0.248, 0.011, 8, 22, Math.PI), leatherMat('#27272a', 0.9, 0.15, false));
      capSeam.scale.set(1.06, 0.68, 1);
      capSeam.position.set(0, 0.05, -0.22);
      g.add(capSeam);

      addCrossedLaces(g, clothMat('#111827', 0.6), gold, 3, -0.15, 0.08, 0.215, 0.022, 0.13);
      const goldBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.034, 0.05), gold);
      goldBar.position.set(0, 0.24, -0.09);
      g.add(goldBar);
      break;
    }

    case 'shoe_royal_boots': {
      const velvet = leatherMat(def.primaryHex, 0.62, 0.26);
      const gold = metalMat(def.secondaryHex, 0.16, 0.95);
      const darkSole = rubberMat('#24140e', true);

      addBaseShellAndSole(velvet, darkSole, gold, {
        soleThick: 0.082,
        instepY: 0.275,
        toeY: 0.175,
        heelY: 0.285,
      });
      addStackedHeel(g, darkSole, 0.062, -0.18);
      addBootShaft(g, velvet, 0.42, 0.21, 0.19, 0.295, 0.272);

      // Ornate gold filigree cuff & vertical center crest piping
      addPaddedCollar(g, gold, 0.62, 0.19, 0.296, 0.328, 0.044);
      const centerPiping = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.40, 0.045), gold);
      centerPiping.position.set(0, 0.41, -0.125);
      g.add(centerPiping);

      // Bezel-set jewel on front cuff
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.04, 16), gold);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(0, 0.59, -0.145);
      g.add(bezel);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), gemMat(def.accentHex ?? '#fff3c4'));
      gem.position.set(0, 0.59, -0.165);
      g.add(gem);
      break;
    }

    default:
      return null;
  }

  return finalizeShadows(g);
}
