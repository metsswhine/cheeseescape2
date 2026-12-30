import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * High-craft procedural geometry factory built for mobile-friendly triangle budgets
 * while replacing harsh raw primitives with beveled, lathed, organically tapered,
 * and smoothly curved silhouettes.
 */

export function createBeveledBoxGeometry(
  w: number,
  h: number,
  d: number,
  radius = 0.08,
  segments = 3,
): RoundedBoxGeometry {
  const safeR = Math.min(radius, Math.min(w, h, d) * 0.45);
  return new RoundedBoxGeometry(w, h, d, segments, safeR);
}

/**
 * Sweeps a circular cross-section along a CatmullRomCurve3 with smooth radius tapering
 * from baseRadius to tipRadius and rounded hemispherical end caps.
 * Ideal for organic tails, curved claws, recurved fangs, and drooping whiskers.
 */
export function createTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (t: number) => number,
  closedEnds = true,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.001, radiusFn(t));

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      v.x = pt.x + r * (cos * N.x + sin * B.x);
      v.y = pt.y + r * (cos * N.y + sin * B.y);
      v.z = pt.z + r * (cos * N.z + sin * B.z);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (closedEnds) {
    // Base cap (outward normal -T)
    const baseCenterIdx = positions.length / 3;
    const p0 = curve.getPointAt(0);
    positions.push(p0.x, p0.y, p0.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(baseCenterIdx, j, j + 1);
    }
    // Tip cap (outward normal +T)
    const tipCenterIdx = positions.length / 3;
    const p1 = curve.getPointAt(1);
    positions.push(p1.x, p1.y, p1.z);
    uvs.push(0.5, 1);
    const tipStart = tubularSegments * stride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(tipCenterIdx, tipStart + j + 1, tipStart + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Cupped, naturally curved feline ear shell with rounded thickness and beveled rim */
export function createSculptedEarGeometry(
  width = 0.85,
  height = 1.85,
  depth = 0.28,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.82, 0);
  shape.quadraticCurveTo(-width * 0.96, height * 0.48, -width * 0.14, height * 0.95);
  shape.quadraticCurveTo(0, height * 1.04, width * 0.14, height * 0.95);
  shape.quadraticCurveTo(width * 0.92, height * 0.46, width * 0.82, 0);
  shape.quadraticCurveTo(0, -height * 0.12, -width * 0.82, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth * 0.65,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: width * 0.08,
    bevelSegments: 4,
    curveSegments: 14,
  });

  // Gently cup the ear forward along Z and taper slightly toward the tip
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, y / height));
    const cup = -Math.pow(Math.abs(x) / Math.max(0.01, width), 1.6) * (0.28 * (1 - t * 0.5));
    const lean = Math.pow(t, 1.5) * -0.22;
    const thicknessTaper = 1 - t * 0.52;
    pos.setXYZ(i, x, y, z * thicknessTaper + cup + lean);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Gently curved feline/raptor claw swept along a hooked arc */
export function createCurvedClawGeometry(length = 0.72, baseRadius = 0.125): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.06, -length * 0.38),
    new THREE.Vector3(0, -0.02, -length * 0.74),
    new THREE.Vector3(0, -0.18, -length),
  ]);
  return createTaperedTubeGeometry(
    curve,
    12,
    10,
    (t) => baseRadius * Math.pow(1 - t, 0.85) + 0.008,
    true,
  );
}

/** Slightly recurved tapered canine fang */
export function createCurvedFangGeometry(length = 0.86, baseRadius = 0.185): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -length * 0.38, -length * 0.06),
    new THREE.Vector3(0, -length * 0.74, -length * 0.02),
    new THREE.Vector3(0, -length, 0.09 * length),
  ]);
  return createTaperedTubeGeometry(
    curve,
    10,
    12,
    (t) => baseRadius * Math.pow(1 - t, 0.78) + 0.008,
    true,
  );
}

/** Delicately drooping organic whisker */
export function createCurvedWhiskerGeometry(
  length = 2.55,
  baseR = 0.032,
  droop = 0.28,
  sweepBack = 0.45,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(length * 0.34, droop * 0.25, sweepBack * 0.18),
    new THREE.Vector3(length * 0.68, -droop * 0.22, sweepBack * 0.56),
    new THREE.Vector3(length, -droop, sweepBack),
  ]);
  return createTaperedTubeGeometry(
    curve,
    10,
    6,
    (t) => baseR * (1 - t * 0.82),
    true,
  );
}

/** Classic stepped & cove-molded circular pedestal (LatheGeometry) */
export function createSculptedPedestalGeometry(
  topR = 4.6,
  botR = 5.35,
  height = 0.85,
  segments = 48,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(botR, 0),
    new THREE.Vector2(botR, height * 0.18),
    new THREE.Vector2(botR - 0.12, height * 0.24),
    new THREE.Vector2(topR + 0.34, height * 0.3),
    new THREE.Vector2(topR + 0.14, height * 0.48),
    new THREE.Vector2(topR + 0.08, height * 0.68),
    new THREE.Vector2(topR + 0.22, height * 0.8),
    new THREE.Vector2(topR + 0.16, height * 0.92),
    new THREE.Vector2(topR, height),
    new THREE.Vector2(0, height),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/** Hollow thick-walled ceramic coffee mug with recessed foot ring and rounded lip */
export function createLatheMugGeometry(
  outerTopR = 1.18,
  outerBotR = 1.04,
  height = 3.1,
  wallT = 0.12,
  segments = 32,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, 0.12),
    new THREE.Vector2(outerBotR * 0.72, 0.12),
    new THREE.Vector2(outerBotR * 0.8, 0),
    new THREE.Vector2(outerBotR * 0.96, 0),
    new THREE.Vector2(outerBotR, 0.12),
    new THREE.Vector2(outerBotR * 1.02, height * 0.32),
    new THREE.Vector2(outerTopR * 0.985, height * 0.78),
    new THREE.Vector2(outerTopR, height - 0.12),
    new THREE.Vector2(outerTopR - wallT * 0.3, height),
    new THREE.Vector2(outerTopR - wallT * 0.7, height),
    new THREE.Vector2(outerTopR - wallT, height - 0.1),
    new THREE.Vector2(outerBotR - wallT, 0.34),
    new THREE.Vector2(outerBotR * 0.75, 0.26),
    new THREE.Vector2(0, 0.26),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth ergonomic D-shaped mug handle */
export function createMugHandleGeometry(height = 1.55, reach = 0.72, tubeR = 0.155): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, height * 0.44, 0),
    new THREE.Vector3(reach * 0.78, height * 0.5, 0),
    new THREE.Vector3(reach, height * 0.2, 0),
    new THREE.Vector3(reach * 0.92, -height * 0.24, 0),
    new THREE.Vector3(reach * 0.52, -height * 0.46, 0),
    new THREE.Vector3(-0.1, -height * 0.4, 0),
  ]);
  return new THREE.TubeGeometry(curve, 24, tubeR, 12, false);
}

/** Ribbed heirloom tomato body with stem dimple and slight natural asymmetry */
export function createOrganicTomatoGeometry(radius = 1.18, segW = 32, segH = 22): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(radius, segW, segH);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const ny = y / r;
    const ang = Math.atan2(z, x);

    // Subtle 7-lobe heirloom ribbing strongest at the equator
    const eqMask = Math.pow(Math.max(0, 1 - ny * ny), 0.75);
    const ribs = 1 + (Math.sin(ang * 7) * 0.042 + Math.cos(ang * 3 + 0.6) * 0.018) * eqMask;

    // Gentle top/bottom dimple (classic tomato stem basin)
    const topDimple = ny > 0.68 ? Math.pow((ny - 0.68) / 0.32, 2) * 0.26 : 0;
    const botDimple = ny < -0.78 ? Math.pow((-ny - 0.78) / 0.22, 2) * 0.12 : 0;

    // Squashed oblate silhouette
    const sx = x * ribs * 1.07;
    const sz = z * ribs * 1.04;
    const sy = y * 0.86 - topDimple * radius + botDimple * radius;
    pos.setXYZ(i, sx, sy, sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 5-sepal curved star tomato calyx + gently arched stem */
export function createSculptedCalyxGroup(scale = 1, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + (i % 2) * 0.08;
    const sepalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.24 * scale, 0.08 * scale, 0),
      new THREE.Vector3(0.52 * scale, -0.02 * scale, 0),
      new THREE.Vector3(0.68 * scale, -0.14 * scale, 0),
    ]);
    const sepalGeo = createTaperedTubeGeometry(
      sepalCurve,
      8,
      6,
      (t) => (0.11 - t * 0.085) * scale,
      true,
    );
    const sepal = new THREE.Mesh(sepalGeo, mat);
    sepal.scale.set(1, 0.45, 1.35);
    sepal.rotation.y = ang;
    g.add(sepal);
  }
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.06 * scale, 0.22 * scale, 0.02 * scale),
    new THREE.Vector3(0.18 * scale, 0.4 * scale, -0.04 * scale),
  ]);
  const stem = new THREE.Mesh(
    createTaperedTubeGeometry(stemCurve, 8, 8, (t) => (0.095 - t * 0.03) * scale, true),
    mat,
  );
  g.add(stem);
  return g;
}

/** Concave hollow spoon bowl shell with smooth thickness */
export function createHollowSpoonBowlGeometry(
  length = 1.48,
  width = 1.05,
  depth = 0.28,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Egg-shaped spoon bowl taper (slightly narrower toward front tip)
    const taper = 1 - Math.max(0, z) * 0.2;
    pos.setXYZ(i, x * width * taper, y * depth, z * length);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Contoured beveled spoon handle with flared teardrop grip */
export function createSpoonHandleGeometry(length = 5.0): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.18, -length * 0.5);
  s.quadraticCurveTo(-0.22, -length * 0.12, -0.14, length * 0.16);
  s.quadraticCurveTo(-0.26, length * 0.4, 0, length * 0.5);
  s.quadraticCurveTo(0.26, length * 0.4, 0.14, length * 0.16);
  s.quadraticCurveTo(0.22, -length * 0.12, 0.18, -length * 0.5);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  return geo;
}

/** Turned rolling-pin barrel with chamfered edges */
export function createChamferedCylinderGeometry(
  radius = 0.82,
  length = 3.6,
  chamfer = 0.08,
  segments = 36,
): THREE.LatheGeometry {
  const h = length * 0.5;
  const c = Math.min(chamfer, radius * 0.3, h * 0.3);
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -h),
    new THREE.Vector2(radius - c, -h),
    new THREE.Vector2(radius - c * 0.35, -h + c * 0.25),
    new THREE.Vector2(radius, -h + c),
    new THREE.Vector2(radius, h - c),
    new THREE.Vector2(radius - c * 0.35, h - c * 0.25),
    new THREE.Vector2(radius - c, h),
    new THREE.Vector2(0, h),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/** Turned lathe rolling-pin wooden grip handle with soft ergonomic bulge */
export function createTurnedHandleGeometry(length = 0.96, radius = 0.26, segments = 20): THREE.LatheGeometry {
  const h = length * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -h),
    new THREE.Vector2(radius * 0.72, -h),
    new THREE.Vector2(radius * 0.85, -h * 0.65),
    new THREE.Vector2(radius * 1.06, -h * 0.1),
    new THREE.Vector2(radius * 0.98, h * 0.45),
    new THREE.Vector2(radius * 0.72, h * 0.82),
    new THREE.Vector2(radius * 0.42, h),
    new THREE.Vector2(0, h),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/** Raised-rim beveled coin (LatheGeometry rotated upright) */
export function createSculptedCoinGeometry(
  radius = 0.64,
  thickness = 0.16,
  segments = 40,
): THREE.LatheGeometry {
  const h = thickness * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -h * 0.68),
    new THREE.Vector2(radius * 0.78, -h * 0.68),
    new THREE.Vector2(radius * 0.84, -h),
    new THREE.Vector2(radius * 0.95, -h),
    new THREE.Vector2(radius, -h * 0.65),
    new THREE.Vector2(radius, h * 0.65),
    new THREE.Vector2(radius * 0.95, h),
    new THREE.Vector2(radius * 0.84, h),
    new THREE.Vector2(radius * 0.78, h * 0.68),
    new THREE.Vector2(0, h * 0.68),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth classic Swiss cheese wedge with curved rind and generous chamfered bevels */
export function createCheeseWedgeGeometry(
  depth = 0.46,
  bevelSegments = 5,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.58, -0.36);
  shape.quadraticCurveTo(0.06, -0.32, 0.58, -0.02);
  shape.quadraticCurveTo(0.62, 0.04, 0.56, 0.12);
  shape.quadraticCurveTo(0.26, 0.4, -0.54, 0.36);
  shape.quadraticCurveTo(-0.6, 0.35, -0.6, 0.28);
  shape.lineTo(-0.6, -0.28);
  shape.quadraticCurveTo(-0.6, -0.35, -0.58, -0.36);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.048,
    bevelSegments,
    curveSegments: 22,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Real coiled helical spring geometry */
export function createHelixSpringGeometry(
  radius = 0.85,
  height = 0.75,
  turns = 3.5,
  tubeRadius = 0.085,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = Math.round(turns * 14);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, t * height, Math.sin(a) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, tubeRadius, 8, false);
}

/** Classic brass cat collar bell with equatorial crimp bead */
export function createCatBellGeometry(radius = 0.38, segments = 24): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const phi = -Math.PI * 0.5 + t * Math.PI;
    let r = Math.cos(phi) * radius;
    const y = Math.sin(phi) * radius;
    // Slight raised equatorial crimp rim
    if (Math.abs(t - 0.5) < 0.08) {
      r += radius * 0.1;
    }
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}
