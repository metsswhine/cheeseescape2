import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { COURSE_CONFIG } from './config';
import type { CourseObstacle } from './obstacles';
import {
  createBeveledBoxGeometry,
  createChamferedCylinderGeometry,
  createCheeseWedgeGeometry,
  createHelixSpringGeometry,
  createHollowSpoonBowlGeometry,
  createLatheMugGeometry,
  createMugHandleGeometry,
  createOrganicTomatoGeometry,
  createSculptedCalyxGroup,
  createSpoonHandleGeometry,
  createTurnedHandleGeometry,
} from './geometryCraft';
import {
  applyPainterlyShading,
  buildUpgradedMaterial,
  enhanceGLBMaterials,
  ensureBoxProjectedUVs,
} from './pbrLibrary';
import type { ProceduralTextureSet } from './textures';
import type { ObstacleKind, StageId } from './types';

export interface BuiltCourse {
  group: THREE.Group;
  obstacles: CourseObstacle[];
  isUsingGLB: boolean;
  stageId: StageId;
  courseLength: number;
  laneX: readonly [number, number, number];
  wallHalfWidth: number;
  /** Returns world X center of the track at a given world Z (0 for straight Kitchen, S-curve for Living Room!) */
  getCenterX: (z: number) => number;
  startArch: THREE.Group;
  dustParticles: THREE.InstancedMesh;
  /** Real Grand Golden Cheese node inside the GLB (hidden on return!) */
  glbGrandCheese?: THREE.Group;
  /** Extracted clone of Grand Golden Cheese for temporary use when Cheese_v1.glb is empty */
  extractedCheeseTemplate?: THREE.Group;
  /** Optional per-frame stage effects (e.g., Stage 8 finale fireworks, Stage 9 rising bubbles) */
  updateStageEffects?: (
    dt: number,
    isReturn: boolean,
    playerDistRatio: number,
    playerZ: number,
    isClear: boolean,
    onBurst?: () => void,
  ) => void;
  dispose: () => void;
}

const GLB_OBSTACLE_MAP: { kind: ObstacleKind; keys: string[]; solid: boolean }[] = [
  { kind: 'spoon', keys: ['spoon', 'スプーン'], solid: true },
  { kind: 'cup', keys: ['cup', 'mug', 'カップ', 'マグ'], solid: true },
  { kind: 'tomato', keys: ['tomato', 'トマト'], solid: true },
  { kind: 'conveyor', keys: ['conveyor belt', 'conveyor_belt', 'belt', 'コンベア'], solid: false },
  { kind: 'cheeseRoller', keys: ['cheese roller', 'roller', 'rollingpin', 'ローラー'], solid: true },
  { kind: 'hammer', keys: ['padded hammer', 'hammer', 'mallet', 'ハンマー'], solid: true },
  { kind: 'cheeseRiver', keys: ['cheese river', 'river', 'fondue', 'チーズの川', '川'], solid: false },
  { kind: 'platform', keys: ['stepping stone', 'platform', 'cookie', '足場', 'まな板'], solid: false },
  { kind: 'spring', keys: ['spring pad', 'spring', 'bounce', 'バネ'], solid: false },
  { kind: 'fan', keys: ['fan housing', 'fan', 'vent', 'blower', 'ファン'], solid: false },
];

/**
 * Builds the giant kitchen course either from the attached MouseKitchenCourse_v2.glb
 * (preserving its exact 1:1 proportions, materials, lanes, and real obstacle nodes!)
 * OR a high-craft procedural Pixar-style kitchen preview.
 */
export function buildKitchenCourse(
  courseGLTF: GLTF | null,
  textures: ProceduralTextureSet,
  stageId: StageId = 'kitchen',
): BuiltCourse {
  const group = new THREE.Group();
  group.name =
    stageId === 'living'
      ? 'living_course_root'
      : stageId === 'kitchen2'
        ? 'kitchen2_course_root'
        : stageId === 'attic'
          ? 'attic_course_root'
          : stageId === 'kids'
            ? 'kids_course_root'
            : stageId === 'storage'
              ? 'storage_course_root'
              : stageId === 'matsuri'
                ? 'matsuri_course_root'
                : stageId === 'bathroom'
                  ? 'bathroom_course_root'
                  : stageId === 'graveyard'
                    ? 'graveyard_course_root'
                    : stageId === 'supermarket'
                      ? 'supermarket_course_root'
                      : stageId === 'amusement'
                        ? 'amusement_course_root'
                        : stageId === 'f1'
                          ? 'f1_course_root'
                          : stageId === 'ice'
                            ? 'ice_course_root'
                            : stageId === 'jungle'
                              ? 'jungle_course_root'
                              : stageId === 'oldhouse'
                                ? 'oldhouse_course_root'
                                : stageId === 'ofuro'
                                  ? 'ofuro_course_root'
                                  : stageId === 'closet'
                                    ? 'closet_course_root'
                                    : stageId === 'toyroom'
                                      ? 'toyroom_course_root'
                                      : stageId === 'bookshelf'
                                        ? 'bookshelf_course_root'
                                        : stageId === 'walkincloset'
                                          ? 'walkincloset_course_root'
                                          : stageId === 'garden'
                                            ? 'garden_course_root'
                                            : stageId === 'aquarium'
                                              ? 'aquarium_course_root'
                                              : stageId === 'fireworks'
                                                ? 'fireworks_course_root'
                                                : 'kitchen_course_root';
  const obstacles: CourseObstacle[] = [];

  const finalize = (built: BuiltCourse): BuiltCourse => {
    if (stageId !== 'kitchen') {
      applyStageEdgeObstacles(built, textures);
    }
    return built;
  };

  if (stageId === 'classic') {
    return finalize(buildProceduralKitchen(group, obstacles, textures));
  }
  if (stageId === 'attic') {
    return finalize(buildProceduralAttic(group, obstacles, textures));
  }
  if (stageId === 'kids') {
    return finalize(buildProceduralKids(group, obstacles, textures));
  }
  if (stageId === 'storage') {
    return finalize(buildProceduralStorage(group, obstacles, textures));
  }
  if (stageId === 'matsuri') {
    return finalize(buildProceduralMatsuri(group, obstacles, textures));
  }
  if (stageId === 'bathroom') {
    return finalize(buildProceduralBathroom(group, obstacles, textures));
  }
  if (stageId === 'graveyard') {
    return finalize(buildProceduralGraveyard(group, obstacles, textures));
  }
  if (stageId === 'supermarket') {
    return finalize(buildProceduralSupermarket(group, obstacles, textures));
  }
  if (stageId === 'amusement') {
    return finalize(buildProceduralAmusement(group, obstacles, textures));
  }
  if (stageId === 'f1') {
    return finalize(buildProceduralF1(group, obstacles, textures));
  }
  if (stageId === 'ice') {
    return finalize(buildProceduralIce(group, obstacles, textures));
  }
  if (stageId === 'jungle') {
    return finalize(buildProceduralJungle(group, obstacles, textures));
  }
  if (stageId === 'oldhouse') {
    return finalize(buildProceduralOldHouse(group, obstacles, textures));
  }
  if (stageId === 'ofuro') {
    return finalize(buildProceduralOfuro(group, obstacles, textures));
  }
  if (stageId === 'closet') {
    return finalize(buildProceduralCloset(group, obstacles, textures));
  }
  if (stageId === 'toyroom') {
    return finalize(buildProceduralToyRoom(group, obstacles, textures));
  }
  if (stageId === 'bookshelf') {
    return finalize(buildProceduralBookshelf(group, obstacles, textures));
  }
  if (stageId === 'walkincloset') {
    return finalize(buildProceduralWalkInCloset(group, obstacles, textures));
  }
  if (stageId === 'garden') {
    return finalize(buildProceduralGarden(group, obstacles, textures));
  }
  if (stageId === 'aquarium') {
    return finalize(buildProceduralAquarium(group, obstacles, textures));
  }
  if (stageId === 'fireworks') {
    return finalize(buildProceduralFireworks(group, obstacles, textures));
  }

  if (courseGLTF) {
    if (stageId === 'living') {
      return finalize(buildLivingRoomFromGLB(group, courseGLTF, obstacles, textures));
    }
    if (stageId === 'kitchen2') {
      return finalize(buildDetailedKitchenFromGLB(group, courseGLTF, obstacles, textures));
    }
    return buildFromGLB(group, courseGLTF, obstacles, textures);
  }

  return finalize(buildProceduralKitchen(group, obstacles, textures));
}

/** Crisp procedural glowing chevron texture: golden forward (boost) or crimson reverse (slow trap!) */
function createBoostPadTexture(isReturn = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isReturn ? '#2b0d0d' : '#24180c';
  ctx.fillRect(0, 0, 256, 512);

  // Side rails
  ctx.fillStyle = isReturn ? '#e03131' : '#f5a60a';
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(238, 0, 18, 512);

  // Bold stacked chevrons pointing forward (-Z -> -Y on UV)
  for (let i = 0; i < 4; i++) {
    const cy = 64 + i * 128;
    ctx.strokeStyle = isReturn
      ? (i % 2 === 0 ? '#ff4d4d' : '#ff922b')
      : (i % 2 === 0 ? '#ffe047' : '#ff8c2b');
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(46, cy + 36);
    ctx.lineTo(128, cy - 32);
    ctx.lineTo(210, cy + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function addSpeedBoostPad(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  boostMat: THREE.MeshStandardMaterial,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  id: string,
): void {
  const padGroup = new THREE.Group();
  padGroup.position.set(x, 0.032, z);
  const surface = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2, 0.055, halfD * 2),
    boostMat,
  );
  surface.receiveShadow = true;
  padGroup.add(surface);

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xffd043,
    emissive: 0xff9800,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.65,
  });
  padGroup.userData.rimMat = rimMat;
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, halfD * 2 + 0.12), rimMat);
    rail.position.set(side * (halfW + 0.04), 0.02, 0);
    padGroup.add(rail);
  }
  group.add(padGroup);

  obstacles.push({
    id,
    kind: 'speedBoost',
    mesh: padGroup,
    baseX: x,
    baseY: 0.05,
    baseZ: z,
    currentX: x,
    currentY: 0.05,
    currentZ: z,
    halfW,
    halfH: 0.25,
    halfD,
    phaseOffset: 0,
    speed: 1,
    amplitude: 0,
    direction: 1,
    isSolid: false,
    scrollMat: boostMat,
  });
}

function addTurboCheesePickup(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  cheeseMat: THREE.MeshStandardMaterial,
  x: number,
  z: number,
  id: string,
  phaseOffset: number,
): void {
  const holder = new THREE.Group();
  holder.position.set(x, 0.92, z);
  const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 6, 1, false, 0, Math.PI * 1.45), cheeseMat);
  wedge.rotation.z = Math.PI * 0.16;
  wedge.castShadow = true;
  holder.add(wedge);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.045, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0.72 }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = -0.35;
  holder.add(halo);
  group.add(holder);

  obstacles.push({
    id,
    kind: 'turboCheese',
    mesh: holder,
    baseX: x,
    baseY: 0.92,
    baseZ: z,
    currentX: x,
    currentY: 0.92,
    currentZ: z,
    halfW: 0.72,
    halfH: 0.65,
    halfD: 0.72,
    phaseOffset,
    speed: 1,
    amplitude: 0,
    direction: 1,
    isSolid: false,
    collectedOutbound: false,
    collectedReturn: false,
  });
}

/**
 * Builds Stage 2 from MouseLivingCourse.glb!
 * - Scales uniformly 1.75x for true miniature mouse-in-a-giant-living-room feel
 *   (coffee table underside becomes ~2.47m high and woven runner becomes ~6.12m wide!).
 * - Grounds the woven runner top surface at Y = 0.000 and START at Z = 0.000.
 * - Extracts the exact 169-point centerline ribbon from "CONTINUOUS RACE COURSE"
 *   so runners naturally hug the winding S-curve across the living room!
 * - Populates speed boost pads, turbo cheeses, spring pads, toy balls, toy blocks, and fan!
 */
/** Hand-painted theatrical Japanese animated sky view (cumulus clouds, cerulean zenith, distant hills) */
function createPaintedSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Luminous cerulean-to-warm-horizon sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0.0, '#3f86d6');
  sky.addColorStop(0.38, '#6bb1ea');
  sky.addColorStop(0.7, '#b2e0f6');
  sky.addColorStop(0.86, '#fff0d6');
  sky.addColorStop(1.0, '#99c98c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 512);

  // Soft sunlit glow upper-left
  const sun = ctx.createRadialGradient(130, 140, 8, 130, 140, 190);
  sun.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
  sun.addColorStop(0.32, 'rgba(255, 238, 188, 0.42)');
  sun.addColorStop(1, 'rgba(255, 238, 188, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted painterly cumulus clouds (warm cream sunlit tops + soft periwinkle undersides)
  const drawCloud = (cx: number, cy: number, s: number) => {
    const puffs = [
      [-65, 16, 44], [-25, -4, 58], [26, -16, 66], [76, 8, 48], [112, 22, 34],
      [-32, 26, 46], [28, 28, 52],
    ];
    // Cool lavender-blue cloud shadow base
    ctx.fillStyle = 'rgba(136, 174, 218, 0.88)';
    for (const [ox, oy, r] of puffs) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + (oy + 10) * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bright warm ivory cloud sunlit crowns
    ctx.fillStyle = 'rgba(255, 252, 242, 0.96)';
    for (const [ox, oy, r] of puffs) {
      ctx.beginPath();
      ctx.arc(cx + ox * s - 4 * s, cy + oy * s - 5 * s, r * s * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawCloud(310, 255, 0.95);
  drawCloud(110, 320, 0.72);
  drawCloud(430, 170, 0.56);

  // Soft distant layered green hills at the window sill horizon
  ctx.fillStyle = '#5e9678';
  ctx.beginPath();
  ctx.moveTo(0, 442);
  ctx.quadraticCurveTo(130, 385, 275, 424);
  ctx.quadraticCurveTo(405, 456, 512, 396);
  ctx.lineTo(512, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#4e8a4e';
  ctx.beginPath();
  ctx.moveTo(0, 466);
  ctx.quadraticCurveTo(175, 412, 330, 454);
  ctx.quadraticCurveTo(445, 480, 512, 434);
  ctx.lineTo(512, 512);
  ctx.lineTo(0, 512);
  ctx.closePath();
  ctx.fill();

  // Warm sunlit tree canopy dabs
  const trees = [[42, 458, 28], [86, 464, 22], [385, 462, 32], [442, 454, 26], [486, 448, 30]];
  for (const [tx, ty, tr] of trees) {
    ctx.fillStyle = '#3d6f3d';
    ctx.beginPath();
    ctx.arc(tx, ty + 6, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7bb44e';
    ctx.beginPath();
    ctx.arc(tx - 4, ty - 4, tr * 0.76, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Hand-painted pastoral gouache wall painting (multiple original motifs) */
function createStorybookPaintingTexture(variant: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  if (variant % 3 === 0) {
    // Pastoral hillside meadow with golden cottage
    const g = ctx.createLinearGradient(0, 0, 0, 192);
    g.addColorStop(0, '#5aa2dd');
    g.addColorStop(0.55, '#cde8f4');
    g.addColorStop(1, '#fff0cc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#fff9ec';
    ctx.beginPath();
    ctx.arc(178, 52, 22, 0, Math.PI * 2);
    ctx.arc(204, 48, 28, 0, Math.PI * 2);
    ctx.arc(154, 58, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c9466';
    ctx.beginPath();
    ctx.moveTo(0, 132);
    ctx.quadraticCurveTo(90, 92, 256, 138);
    ctx.lineTo(256, 192);
    ctx.lineTo(0, 192);
    ctx.fill();
    ctx.fillStyle = '#7bb04c';
    ctx.beginPath();
    ctx.moveTo(0, 152);
    ctx.quadraticCurveTo(160, 118, 256, 160);
    ctx.lineTo(256, 192);
    ctx.lineTo(0, 192);
    ctx.fill();
    // Little terracotta-roof cottage
    ctx.fillStyle = '#f5e8cf';
    ctx.fillRect(108, 122, 34, 24);
    ctx.fillStyle = '#c84b36';
    ctx.beginPath();
    ctx.moveTo(100, 124);
    ctx.lineTo(125, 102);
    ctx.lineTo(150, 124);
    ctx.fill();
    ctx.fillStyle = '#e0a938';
    ctx.fillRect(122, 130, 8, 10);
  } else if (variant % 3 === 1) {
    // Sunlit Mediterranean sea & red-sailed boat
    const g = ctx.createLinearGradient(0, 0, 0, 192);
    g.addColorStop(0, '#4482c8');
    g.addColorStop(0.55, '#9ed4ef');
    g.addColorStop(0.56, '#2b74a6');
    g.addColorStop(1, '#1d5682');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = 'rgba(255,244,205,0.45)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(92 + i * 6, 116 + i * 11, 56 - i * 4, 4);
    }
    ctx.fillStyle = '#e8dfc9';
    ctx.beginPath();
    ctx.moveTo(128, 122);
    ctx.lineTo(132, 74);
    ctx.lineTo(164, 118);
    ctx.fill();
    ctx.fillStyle = '#b94132';
    ctx.beginPath();
    ctx.moveTo(106, 122);
    ctx.lineTo(168, 122);
    ctx.lineTo(156, 136);
    ctx.lineTo(118, 136);
    ctx.fill();
  } else {
    // Warm still-life bouquet in sage vase
    ctx.fillStyle = '#efe0c4';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(0, 148, 256, 44);
    ctx.fillStyle = '#4f7f78';
    ctx.beginPath();
    ctx.ellipse(128, 134, 34, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(114, 96, 28, 20);
    const blooms = [
      [104, 80, '#d94d3f'], [134, 66, '#e8b63a'], [158, 86, '#e07a5f'],
      [118, 92, '#f5ebd8'], [144, 96, '#d94d3f'],
    ] as const;
    for (const [bx, by, col] of blooms) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, by, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#4f8540';
    ctx.beginPath();
    ctx.ellipse(88, 98, 18, 8, -0.5, 0, Math.PI * 2);
    ctx.ellipse(166, 106, 18, 8, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft watercolor frame vignette inside canvas mat
  ctx.strokeStyle = 'rgba(248, 240, 224, 0.85)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 182);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft warm sunlight window patch projected delicately onto floors/counters */
function createWindowLightPatchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const panes = [
    [22, 22, 98, 98],
    [136, 22, 98, 98],
    [22, 136, 98, 98],
    [136, 136, 98, 98],
  ];
  ctx.filter = 'blur(8px)';
  ctx.fillStyle = 'rgba(255, 236, 182, 0.65)';
  for (const [x, y, w, h] of panes) {
    ctx.fillRect(x, y, w, h);
  }
  ctx.filter = 'none';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Cozy hand-painted red & cream checkered kitchen dish towel texture */
function createCheckeredTowelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5ebd8';
  ctx.fillRect(0, 0, 128, 128);
  const step = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = 'rgba(196, 62, 52, 0.72)';
        ctx.fillRect(x * step, y * step, step, step);
      } else if (x % 2 === 0) {
        ctx.fillStyle = 'rgba(196, 62, 52, 0.28)';
        ctx.fillRect(x * step, y * step, step, step);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildLivingRoomFromGLB(
  group: THREE.Group,
  courseGLTF: GLTF,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const model = courseGLTF.scene.clone(true);
  const LIVING_SCALE = 1.75;
  model.scale.setScalar(LIVING_SCALE);
  model.updateMatrixWorld(true);

  const norm = (s: string) => s.replace(/[_\s-]+/g, ' ').trim().toLowerCase();
  let trackMesh: THREE.Mesh | undefined;
  let finishPostL: THREE.Object3D | undefined;
  let finishPostR: THREE.Object3D | undefined;

  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if ((o as THREE.Mesh).isMesh && nm.includes('continuous race course')) {
      trackMesh = o as THREE.Mesh;
    } else if (nm === 'finish marker post') {
      finishPostL = o;
    } else if (nm === 'finish marker post.001') {
      finishPostR = o;
    }
  });

  // Extract raw centerline points from the woven runner ribbon vertex pairs!
  const rawCenterPts: { x: number; z: number }[] = [];
  let surfaceTopY = 0.05 * LIVING_SCALE;
  if (trackMesh) {
    const tb = new THREE.Box3().setFromObject(trackMesh);
    surfaceTopY = tb.max.y;
    const posAttr = trackMesh.geometry.getAttribute('position');
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    for (let i = 0; i + 1 < posAttr.count; i += 2) {
      vA.fromBufferAttribute(posAttr, i).applyMatrix4(trackMesh.matrixWorld);
      vB.fromBufferAttribute(posAttr, i + 1).applyMatrix4(trackMesh.matrixWorld);
      rawCenterPts.push({ x: (vA.x + vB.x) * 0.5, z: (vA.z + vB.z) * 0.5 });
    }
  }

  // Sort by Z descending (START is positive Z ~ +64.8 -> FINISH is negative Z ~ -64.8)
  rawCenterPts.sort((a, b) => b.z - a.z);
  const startZ = rawCenterPts.length > 0 ? rawCenterPts[0].z : 37 * LIVING_SCALE;
  let endZ = rawCenterPts.length > 0 ? rawCenterPts[rawCenterPts.length - 1].z : -37 * LIVING_SCALE;
  if (finishPostL && finishPostR) {
    const fCenter = new THREE.Box3().setFromObject(finishPostL).getCenter(new THREE.Vector3());
    endZ = fCenter.z;
  }

  // Ground woven runner top at Y = 0 and START at Z = 0
  model.position.set(0, -surfaceTopY, -startZ);
  model.updateMatrixWorld(true);
  group.add(model);

  // Shift centerline into aligned world coordinates (Z: 0 -> -courseLength)
  const centerPts = rawCenterPts.map((p) => ({ x: p.x, z: p.z - startZ }));
  const courseLength = Math.max(40, Math.abs(startZ - endZ));

  // Smooth interpolated centerline lookup function
  const getCenterX = (z: number): number => {
    if (centerPts.length === 0) return 0;
    if (z >= centerPts[0].z) return centerPts[0].x;
    const last = centerPts[centerPts.length - 1];
    if (z <= last.z) return last.x;
    let lo = 0;
    let hi = centerPts.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (centerPts[mid].z >= z) lo = mid;
      else hi = mid;
    }
    const a = centerPts[lo];
    const b = centerPts[hi];
    const t = Math.abs(b.z - a.z) < 0.0001 ? 0 : (a.z - z) / (a.z - b.z);
    return a.x + (b.x - a.x) * t;
  };

  console.info('[CHEESE ESCAPE] Stage 2 Living GLB aligned:', {
    scale: LIVING_SCALE,
    surfaceTopY: Number(surfaceTopY.toFixed(3)),
    startZ: Number(startZ.toFixed(2)),
    endZ: Number(endZ.toFixed(2)),
    courseLength: Number(courseLength.toFixed(2)),
    centerSamples: centerPts.length,
  });

  // Upgrade flat untextured GLB materials with seamless PBR normal/roughness/AO/sheen maps
  // while preserving exact geometry, names, hierarchy, transforms, and artist palette!
  enhanceGLBMaterials(model, textures.pbr);

  // World-space un-stretched UVs on carpet runner, area rug, oak floor & walls so weaves/planks never tile rigidly
  const livingArtTextures: THREE.Texture[] = [];
  const livingSkyTex = createPaintedSkyTexture();
  const livingLightPatchTex = createWindowLightPatchTexture();
  const livingPaintTex0 = createStorybookPaintingTexture(0);
  const livingPaintTex1 = createStorybookPaintingTexture(1);
  const livingPaintTex2 = createStorybookPaintingTexture(2);
  livingArtTextures.push(livingSkyTex, livingLightPatchTex, livingPaintTex0, livingPaintTex1, livingPaintTex2);

  const livingSkyMat = new THREE.MeshBasicMaterial({
    map: livingSkyTex,
    color: 0xffffff,
    fog: false,
  });
  const livingCurtainMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff5e4,
    map: textures.pbr.bundles.fabric.map,
    normalMap: textures.pbr.bundles.fabric.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.94,
    sheen: 0.55,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xfff8ec),
    emissive: 0xffdcae,
    emissiveIntensity: 0.08,
    side: THREE.DoubleSide,
  });
  applyPainterlyShading(livingCurtainMat, 'fabric');

  let wallPicIdx = 0;
  let windowGlassMesh: THREE.Mesh | null = null;
  let windowFrameMesh: THREE.Mesh | null = null;
  const sideWallMeshes: THREE.Mesh[] = [];

  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.receiveShadow = true;
    const nm = norm(mesh.name || '');
    if (nm.includes('continuous race course')) {
      ensureBoxProjectedUVs(mesh.geometry, 4.6, true);
    } else if (nm.includes('oversized living room rug')) {
      ensureBoxProjectedUVs(mesh.geometry, 5.8, true);
    } else if (nm.includes('entire living room floor')) {
      ensureBoxProjectedUVs(mesh.geometry, 6.2, true);
    } else if (nm.includes('side wall') || nm.includes('far end wall')) {
      ensureBoxProjectedUVs(mesh.geometry, 6.8, true);
      sideWallMeshes.push(mesh);
      // Enrich walls with hand-painted wallpaper brush texture & subtle warm plaster variation
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        const wMat = mesh.material.clone();
        wMat.map = textures.pbr.bundles.wallpaper.map;
        wMat.normalMap = textures.pbr.bundles.wallpaper.normalMap;
        wMat.normalScale.set(0.32, 0.32);
        wMat.roughness = 0.94;
        if (nm.includes('left side wall')) wMat.color.lerp(new THREE.Color(0xdad0b8), 0.44);
        else if (nm.includes('right side wall')) wMat.color.lerp(new THREE.Color(0xc4d5ca), 0.44);
        else wMat.color.lerp(new THREE.Color(0xd0c6dc), 0.4);
        applyPainterlyShading(wMat, 'default');
        mesh.material = wMat;
      }
    } else if (nm.includes('large window glass')) {
      windowGlassMesh = mesh;
      mesh.material = livingSkyMat;
    } else if (nm.includes('large window frame')) {
      windowFrameMesh = mesh;
    } else if (nm.includes('wall picture') && !nm.includes('frame')) {
      const pTex = [livingPaintTex0, livingPaintTex1, livingPaintTex2][wallPicIdx % 3];
      wallPicIdx++;
      const pMat = new THREE.MeshStandardMaterial({
        map: pTex,
        roughness: 0.86,
        metalness: 0.0,
      });
      applyPainterlyShading(pMat, 'default');
      mesh.material = pMat;
    } else if (mesh.material instanceof THREE.MeshStandardMaterial) {
      // Deepen theatrical color harmony on hero living-room soft furnishings (richer sage, mustard, terracotta, rug)
      const mn = (mesh.material.name || '').toLowerCase();
      if (mn.includes('sofa sage')) {
        mesh.material.color.setHex(0x3f7564);
      } else if (mn.includes('mustard')) {
        mesh.material.color.setHex(0xd99220);
      } else if (mn.includes('terracotta')) {
        mesh.material.color.setHex(0xbd4c2e);
      } else if (mn.includes('area rug')) {
        mesh.material.color.lerp(new THREE.Color(0x386378), 0.42);
      }
    }
  });

  // ---- Stage 2 Feature-Film Background Art Pass (zero track/collision/layout changes!) ----
  const b = textures.pbr.bundles;
  const bookPalette = [
    0x6e2d2d, 0x2f523b, 0x2f4863, 0xb88936, 0x3b696d, 0x61425d,
    0xc8bca3, 0x573b2c, 0x8f4c36, 0x4b5c43, 0x49546a, 0x8d7249,
  ];
  const leafPalette = [0x4c7c3e, 0x5c8c44, 0x3f6b35, 0x699449, 0x487440, 0x558442];
  const woodTintByRole: Record<string, number> = {
    'coffee table': 0x9c6e46,
    'dining table': 0xa87c52,
    'dining chair': 0x976944,
    bookshelf: 0x8f6644,
    'tv cabinet': 0x7d583d,
    'toy chest': 0xae7f52,
  };
  const sharedContactMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    color: 0x1f1517,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const sharedBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc89a4a,
    map: b.metalAged.map,
    normalMap: b.metalAged.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: b.metalAged.roughnessMap,
    roughness: 0.34,
    metalness: 0.82,
    envMapIntensity: 1.25,
  });
  applyPainterlyShading(sharedBrassMat, 'metal');
  const sharedBandMat = new THREE.MeshStandardMaterial({
    color: 0xdcc084,
    map: b.paper.map,
    roughness: 0.62,
    metalness: 0.25,
  });
  const sharedCeramicVaseMat = new THREE.MeshPhysicalMaterial({
    color: 0x567782,
    map: b.ceramic.map,
    normalMap: b.ceramic.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: b.ceramic.roughnessMap,
    roughness: 0.36,
    clearcoat: 0.42,
    clearcoatRoughness: 0.2,
  });
  applyPainterlyShading(sharedCeramicVaseMat, 'default');
  const sharedCreamBowlMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6dcc9,
    map: b.ceramic.map,
    normalMap: b.ceramic.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.4,
    clearcoat: 0.35,
  });
  applyPainterlyShading(sharedCreamBowlMat, 'default');
  const sharedExtraLeafMat = new THREE.MeshPhysicalMaterial({
    color: 0x4f7f40,
    map: b.foliage.map,
    normalMap: b.foliage.normalMap,
    normalScale: new THREE.Vector2(0.54, 0.54),
    roughnessMap: b.foliage.roughnessMap,
    roughness: 0.72,
    sheen: 0.28,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xaad97a),
    side: THREE.DoubleSide,
  });
  applyPainterlyShading(sharedExtraLeafMat, 'foliage');

  const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
  shadowPlaneGeo.rotateX(-Math.PI / 2);

  const hashIndex = (s: string): number => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  };

  let bookIdx = 0;
  let leafIdx = 0;
  let coffeeTableTop: THREE.Mesh | null = null;
  let diningTableTop: THREE.Mesh | null = null;
  let tvCabinetBody: THREE.Mesh | null = null;
  let areaRugMesh: THREE.Mesh | null = null;
  const shadowTargets: { box: THREE.Box3; opacity: number; pad: number }[] = [];
  const potMeshes: THREE.Mesh[] = [];

  const furnitureMatCache = new Map<string, THREE.Material>();
  model.updateMatrixWorld(true);
  const floorY = -surfaceTopY * 0 + 0.015; // track top is Y=0; living floor sits just beneath runner

  // Measure actual living-room floor Y once from Entire living room floor mesh
  let livingFloorY = -0.05 * LIVING_SCALE;
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && norm(obj.name || '').includes('entire living room floor')) {
      livingFloorY = new THREE.Box3().setFromObject(obj).max.y + 0.012;
    }
  });

  const bookMeshes: THREE.Mesh[] = [];
  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const nm = norm(mesh.name || '');

    if (nm.includes('giant upright book')) {
      bookMeshes.push(mesh);
      return;
    }

    // Individual natural green variation per plant leaf (prevents flat single-green foliage!)
    if (nm.includes('plant leaf') && mesh.material instanceof THREE.MeshStandardMaterial) {
      const colHex = leafPalette[leafIdx % leafPalette.length];
      const mat = mesh.material.clone();
      mat.color.setHex(colHex);
      mat.side = THREE.DoubleSide;
      mesh.material = mat;
      // Subtle organic size/pitch variation keeping stem attachment intact
      const jitter = ((leafIdx * 37) % 11) / 11 - 0.5;
      mesh.scale.multiplyScalar(0.92 + ((leafIdx * 19) % 7) * 0.03);
      mesh.rotation.z += jitter * 0.09;
      leafIdx++;
      return;
    }

    // Distinct aged wood tone per furniture piece
    if (mesh.material instanceof THREE.MeshStandardMaterial) {
      const matName = (mesh.material.name || '').toLowerCase();
      if (matName.includes('oak') || matName.includes('wood')) {
        for (const [role, tint] of Object.entries(woodTintByRole)) {
          if (nm.includes(role)) {
            const key = `${mesh.material.uuid}:${role}`;
            let custom = furnitureMatCache.get(key);
            if (!custom) {
              const cloned = mesh.material.clone();
              cloned.color.lerp(new THREE.Color(tint), 0.36);
              custom = cloned;
              furnitureMatCache.set(key, custom);
            }
            mesh.material = custom;
            break;
          }
        }
      }
    }

    if (nm.includes('huge coffee table top')) coffeeTableTop = mesh;
    else if (nm.includes('dining table top')) diningTableTop = mesh;
    else if (nm === 'tv cabinet') tvCabinetBody = mesh;
    else if (nm.includes('oversized living room rug')) areaRugMesh = mesh;
    else if (nm.includes('indoor plant pot')) potMeshes.push(mesh);

    if (
      nm === 'giant sofa base' ||
      nm === 'tv cabinet' ||
      nm === 'large toy chest' ||
      nm === 'large footstool'
    ) {
      shadowTargets.push({ box: new THREE.Box3().setFromObject(mesh), opacity: 0.4, pad: 1.18 });
    } else if (nm === 'huge coffee table top' || nm === 'dining table top') {
      shadowTargets.push({ box: new THREE.Box3().setFromObject(mesh), opacity: 0.3, pad: 1.08 });
    } else if (nm.includes('bookshelf upright')) {
      shadowTargets.push({ box: new THREE.Box3().setFromObject(mesh), opacity: 0.34, pad: 1.25 });
    } else if (nm.includes('indoor plant pot')) {
      shadowTargets.push({ box: new THREE.Box3().setFromObject(mesh), opacity: 0.36, pad: 1.4 });
    }
  });

  // Apply individual colors, height/depth variation & subtle spine bands to all 24 bookshelf books!
  for (const mesh of bookMeshes) {
    const hVal = hashIndex(mesh.name || String(bookIdx));
    const colHex = bookPalette[bookIdx % bookPalette.length];
    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (srcMat instanceof THREE.MeshStandardMaterial) {
      const bMat = srcMat.clone();
      bMat.color.setHex(colHex);
      bMat.roughness = 0.86 + ((hVal % 7) * 0.015);
      mesh.material = bMat;
    }

    // Measure pre-scale box so bottom stays firmly seated on shelf after height variation
    mesh.updateMatrixWorld(true);
    const beforeBox = new THREE.Box3().setFromObject(mesh);
    const beforeMinY = beforeBox.min.y;
    const hScale = 0.84 + ((hVal % 13) / 12) * 0.28;
    const dScale = 0.9 + (((hVal >> 4) % 7) / 6) * 0.16;
    mesh.scale.y *= hScale;
    mesh.scale.z *= dScale;
    mesh.updateMatrixWorld(true);
    const afterBox = new THREE.Box3().setFromObject(mesh);
    const deltaY = (beforeMinY - afterBox.min.y) / LIVING_SCALE;
    mesh.position.y += deltaY;

    // Add thin decorative cloth/foil spine band on each upright book (local geometry space!)
    mesh.geometry.computeBoundingBox();
    const lb = mesh.geometry.boundingBox;
    if (lb) {
      const bw = lb.max.x - lb.min.x;
      const bh = lb.max.y - lb.min.y;
      const bd = lb.max.z - lb.min.z;
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 1.03, Math.max(0.025, bh * 0.085), bd * 1.03),
        sharedBandMat,
      );
      band.position.set(
        (lb.min.x + lb.max.x) * 0.5,
        (lb.min.y + lb.max.y) * 0.5 + bh * (((hVal % 5) - 2) * 0.1),
        (lb.min.z + lb.max.z) * 0.5,
      );
      mesh.add(band);
    }
    bookIdx++;
  }

  // Soft grounded contact shadows beneath furniture, pots & rug
  for (const t of shadowTargets) {
    const size = t.box.getSize(new THREE.Vector3());
    const center = t.box.getCenter(new THREE.Vector3());
    const sMat = t.opacity === 0.4 ? sharedContactMat : sharedContactMat.clone();
    sMat.opacity = t.opacity;
    const plane = new THREE.Mesh(shadowPlaneGeo, sMat);
    plane.position.set(center.x, livingFloorY + 0.004, center.z);
    plane.scale.set(size.x * t.pad, 1, size.z * t.pad);
    group.add(plane);
  }

  // Soft contact shadow + delicate stitched edge fringe on Oversized living room rug
  if (areaRugMesh) {
    const rb = new THREE.Box3().setFromObject(areaRugMesh);
    const rs = rb.getSize(new THREE.Vector3());
    const rc = rb.getCenter(new THREE.Vector3());
    const rugShadowMat = sharedContactMat.clone();
    rugShadowMat.opacity = 0.22;
    const rugShadow = new THREE.Mesh(shadowPlaneGeo, rugShadowMat);
    rugShadow.position.set(rc.x, livingFloorY + 0.002, rc.z);
    rugShadow.scale.set(rs.x * 1.05, 1, rs.z * 1.05);
    group.add(rugShadow);

    // Subtle woven fringe tassels along the rug ends
    const fringeMat = new THREE.MeshStandardMaterial({
      color: 0xdccbb0,
      map: b.fabric.map,
      roughness: 0.96,
    });
    applyPainterlyShading(fringeMat, 'fabric');
    const tasselGeo = new THREE.BoxGeometry(0.14, 0.04, 0.42);
    const count = Math.min(28, Math.max(10, Math.floor(rs.x / 0.95)));
    for (const edgeZ of [rb.min.z - 0.16, rb.max.z + 0.16]) {
      for (let i = 0; i < count; i++) {
        const u = count <= 1 ? 0.5 : i / (count - 1);
        const tassel = new THREE.Mesh(tasselGeo, fringeMat);
        tassel.position.set(rb.min.x + 0.4 + u * (rs.x - 0.8), rb.min.y + 0.03, edgeZ);
        tassel.rotation.y = ((i % 3) - 1) * 0.06;
        group.add(tassel);
      }
    }
  }

  // Aged brass knobs on the TV cabinet front
  if (tvCabinetBody) {
    const tb = new THREE.Box3().setFromObject(tvCabinetBody);
    const ts = tb.getSize(new THREE.Vector3());
    const tc = tb.getCenter(new THREE.Vector3());
    const knobGeo = new THREE.SphereGeometry(0.14, 12, 10);
    const faceSign = tc.x > 0 ? -1 : 1;
    const faceX = faceSign < 0 ? tb.min.x - 0.08 : tb.max.x + 0.08;
    for (const zFrac of [-0.28, -0.06, 0.06, 0.28]) {
      const knob = new THREE.Mesh(knobGeo, sharedBrassMat);
      knob.position.set(faceX, tc.y + ts.y * 0.06, tc.z + ts.z * zFrac);
      group.add(knob);
    }
  }

  // Lived-in tabletop props: ceramic vase + stacked mini books on Coffee table
  if (coffeeTableTop) {
    const cb = new THREE.Box3().setFromObject(coffeeTableTop);
    const cc = cb.getCenter(new THREE.Vector3());
    const cs = cb.getSize(new THREE.Vector3());
    const topY = cb.max.y;

    const stackGroup = new THREE.Group();
    stackGroup.position.set(cc.x + cs.x * 0.2, topY, cc.z + cs.z * 0.12);
    const sBook1 = new THREE.Mesh(createBeveledBoxGeometry(1.7, 0.26, 1.25, 0.04, 2), new THREE.MeshStandardMaterial({ color: 0x355346, map: b.paper.map, roughness: 0.88 }));
    sBook1.position.y = 0.13;
    sBook1.rotation.y = 0.16;
    const sBook2 = new THREE.Mesh(createBeveledBoxGeometry(1.42, 0.22, 1.05, 0.04, 2), new THREE.MeshStandardMaterial({ color: 0xa66b43, map: b.paper.map, roughness: 0.88 }));
    sBook2.position.y = 0.37;
    sBook2.rotation.y = -0.1;
    sBook1.castShadow = true;
    sBook2.castShadow = true;
    stackGroup.add(sBook1, sBook2);
    group.add(stackGroup);

    const vaseGroup = new THREE.Group();
    vaseGroup.position.set(cc.x - cs.x * 0.16, topY, cc.z - cs.z * 0.14);
    const vasePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.36, 0.0),
      new THREE.Vector2(0.54, 0.42),
      new THREE.Vector2(0.46, 0.92),
      new THREE.Vector2(0.24, 1.32),
      new THREE.Vector2(0.28, 1.48),
      new THREE.Vector2(0.22, 1.48),
    ];
    const vase = new THREE.Mesh(new THREE.LatheGeometry(vasePts, 20), sharedCeramicVaseMat);
    vase.castShadow = true;
    vaseGroup.add(vase);
    const sprigGeo = new THREE.ConeGeometry(0.16, 0.85, 6);
    sprigGeo.scale(1.0, 1.0, 0.18);
    for (let s = 0; s < 3; s++) {
      const leaf = new THREE.Mesh(sprigGeo, sharedExtraLeafMat);
      leaf.position.set((s - 1) * 0.16, 1.82 + (s % 2) * 0.14, (s - 1) * 0.06);
      leaf.rotation.z = (s - 1) * 0.32;
      leaf.rotation.y = s * 0.9;
      vaseGroup.add(leaf);
    }
    group.add(vaseGroup);
  }

  // Ceramic fruit bowl on Dining table
  if (diningTableTop) {
    const db = new THREE.Box3().setFromObject(diningTableTop);
    const dc = db.getCenter(new THREE.Vector3());
    const bowlPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.48, 0.0),
      new THREE.Vector2(0.95, 0.32),
      new THREE.Vector2(1.06, 0.62),
      new THREE.Vector2(0.96, 0.62),
      new THREE.Vector2(0.42, 0.12),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 20), sharedCreamBowlMat);
    bowl.position.set(dc.x, db.max.y, dc.z);
    bowl.castShadow = true;
    group.add(bowl);
    const appleMat = new THREE.MeshPhysicalMaterial({ color: 0xb94032, map: b.organic.map, normalMap: b.organic.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.48, clearcoat: 0.22 });
    const lemonMat = new THREE.MeshPhysicalMaterial({ color: 0xd9b343, map: b.organic.map, normalMap: b.organic.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.54 });
    applyPainterlyShading(appleMat, 'default');
    applyPainterlyShading(lemonMat, 'default');
    const a1 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), appleMat);
    a1.position.set(dc.x - 0.22, db.max.y + 0.36, dc.z + 0.1);
    const a2 = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), lemonMat);
    a2.position.set(dc.x + 0.24, db.max.y + 0.32, dc.z - 0.12);
    group.add(a1, a2);
  }

  // Extra soft drooping foliage fronds tucked around each plant pot rim for fuller organic silhouettes
  const extraFrondGeo = new THREE.PlaneGeometry(0.9, 1.55, 1, 4);
  const fPos = extraFrondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const py = fPos.getY(i);
    const t = (py + 0.775) / 1.55; // 0 base -> 1 tip
    fPos.setX(i, fPos.getX(i) * Math.sin(Math.min(1, t) * Math.PI));
    fPos.setZ(i, -t * t * 0.65);
  }
  extraFrondGeo.computeVertexNormals();
  for (const pot of potMeshes) {
    const pb = new THREE.Box3().setFromObject(pot);
    const pc = pb.getCenter(new THREE.Vector3());
    const ps = pb.getSize(new THREE.Vector3());
    const rad = Math.min(ps.x, ps.z) * 0.28;
    for (let f = 0; f < 5; f++) {
      const ang = (f / 5) * Math.PI * 2 + 0.4;
      const frond = new THREE.Mesh(extraFrondGeo, sharedExtraLeafMat);
      frond.position.set(pc.x + Math.cos(ang) * rad, pb.max.y + 0.35, pc.z + Math.sin(ang) * rad);
      frond.rotation.y = -ang + Math.PI / 2;
      frond.rotation.x = 0.75 + (f % 2) * 0.22;
      frond.scale.setScalar(0.9 + (f % 3) * 0.16);
      group.add(frond);
    }
  }
  void floorY;

  // Sheer sunlit linen curtains flanking the giant living room window + warm window sunlight pools on floor!
  if (windowFrameMesh || windowGlassMesh) {
    const wb = new THREE.Box3().setFromObject((windowFrameMesh ?? windowGlassMesh)!);
    const ws = wb.getSize(new THREE.Vector3());
    const wc = wb.getCenter(new THREE.Vector3());
    const curtainH = Math.max(8, ws.y * 1.06);
    const curtainW = Math.max(2.4, Math.max(ws.x, ws.z) * 0.22);
    const alongZ = ws.z > ws.x;
    const cGeo = new THREE.PlaneGeometry(curtainW, curtainH, 6, 4);
    const cPos = cGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const px = cPos.getX(i);
      const py = cPos.getY(i);
      // Soft theatrical cloth folds & gentle breeze flare
      const wave = Math.sin((px / curtainW) * Math.PI * 5) * 0.28 + Math.sin((py / curtainH) * Math.PI) * 0.14;
      cPos.setZ(i, wave);
    }
    cGeo.computeVertexNormals();
    const inwardSign = wc.x < 0 ? 1 : -1;
    for (const end of [-1, 1] as const) {
      const curtain = new THREE.Mesh(cGeo, livingCurtainMat);
      if (alongZ) {
        curtain.position.set(wc.x + inwardSign * 0.65, wc.y, wc.z + end * (ws.z * 0.44));
        curtain.rotation.y = inwardSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        curtain.position.set(wc.x + end * (ws.x * 0.44), wc.y, wc.z + 0.65);
      }
      group.add(curtain);
    }

    // Soft warm sunlight mullion patches cast diagonally onto the living room floor from the window
    const patchMat = new THREE.MeshBasicMaterial({
      map: livingLightPatchTex,
      color: 0xffe49e,
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const patchGeo = new THREE.PlaneGeometry(14, 18);
    patchGeo.rotateX(-Math.PI / 2);
    for (let p = 0; p < 3; p++) {
      const pz = -courseLength * (0.18 + p * 0.26);
      const patch = new THREE.Mesh(patchGeo, patchMat);
      patch.position.set(getCenterX(pz) + (wc.x < 0 ? -2.2 : 2.2), 0.024, pz);
      patch.rotation.y = wc.x < 0 ? 0.28 : -0.28;
      group.add(patch);
    }
  }

  // Hand-painted wooden wainscoting dado rail along side walls for rich animated interior architecture
  if (sideWallMeshes.length > 0) {
    const dadoMat = new THREE.MeshStandardMaterial({
      color: 0x6b452c,
      map: b.woodDark.map,
      normalMap: b.woodDark.normalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughness: 0.78,
    });
    applyPainterlyShading(dadoMat, 'default');
    for (const sw of sideWallMeshes) {
      const nm = norm(sw.name || '');
      if (nm.includes('far end wall')) continue;
      const sb = new THREE.Box3().setFromObject(sw);
      const ss = sb.getSize(new THREE.Vector3());
      const sc = sb.getCenter(new THREE.Vector3());
      const inward = sc.x < 0 ? 1 : -1;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, ss.z), dadoMat);
      rail.position.set(sc.x + inward * (ss.x * 0.5 + 0.12), livingFloorY + 6.2, sc.z);
      group.add(rail);
    }
  }

  // Add shared Speed Boost Pads, Turbo Mini-Cheeses, and living-room themed obstacles along the curve!
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: 0xffa014,
    emissiveMap: boostTex,
    emissiveIntensity: 0.48,
    roughness: 0.38,
    metalness: 0.16,
  });
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSkin,
    color: 0xffd540,
    emissive: 0xd98a00,
    emissiveIntensity: 0.18,
    roughness: 0.56,
  });
  applyPainterlyShading(turboCheeseMat, 'default');

  // 1. Speed Boost Pads (ダッシュパネル)
  const boostFractions = [0.10, 0.28, 0.47, 0.67, 0.85];
  boostFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i % 2 === 0 ? -0.9 : 0.9;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(z) + ox, z, 1.05, 2.35, `living_boost_${i}`);
  });

  // 2. Turbo Mini-Cheeses (ミニチーズ) hovering along playful lines
  const cheeseFractions = [0.06, 0.16, 0.24, 0.36, 0.52, 0.62, 0.76, 0.90];
  cheeseFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = ((i % 3) - 1) * 1.45;
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(z) + ox, z, `living_tcheese_${i}`, i * 0.9);
  });

  // 3. Sculpted Spring Pads (バネクッション — helical brushed coil + cushioned fabric cap)
  const springFractions = [0.20, 0.56, 0.80];
  const springCoilMat = new THREE.MeshStandardMaterial({
    color: 0xaab6c2,
    map: b.metalBrushed.map,
    normalMap: b.metalBrushed.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: b.metalBrushed.roughnessMap,
    roughness: 0.32,
    metalness: 0.86,
  });
  const springTopMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b9d72,
    map: b.fabric.map,
    normalMap: b.fabric.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: b.fabric.roughnessMap,
    emissive: 0x0e4f33,
    emissiveIntensity: 0.2,
    roughness: 0.84,
    sheen: 0.48,
    sheenRoughness: 0.78,
  });
  applyPainterlyShading(springCoilMat, 'metal');
  applyPainterlyShading(springTopMat, 'fabric');
  const springCoilGeo = createHelixSpringGeometry(0.68, 0.34, 3.2, 0.08);
  const springTopGeo = createChamferedCylinderGeometry(1.06, 0.22, 0.06, 24);
  springFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i === 1 ? 1.15 : -1.15;
    const x = getCenterX(z) + ox;
    const padGroup = new THREE.Group();
    padGroup.position.set(x, 0, z);
    const coil = new THREE.Mesh(springCoilGeo, springCoilMat);
    coil.position.y = 0.04;
    padGroup.add(coil);
    const topPlate = new THREE.Mesh(springTopGeo, springTopMat);
    topPlate.position.y = 0.35;
    topPlate.castShadow = true;
    padGroup.add(topPlate);
    group.add(padGroup);

    obstacles.push({
      id: `living_spring_${i}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0,
      baseZ: z,
      currentX: x,
      currentY: 0,
      currentZ: z,
      halfW: 1.05,
      halfH: 0.45,
      halfD: 1.05,
      phaseOffset: i * 1.1,
      speed: 1,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [topPlate],
    });
  });

  // 4. Tactile stitched/painted Toy Balls (おもちゃボール) crossing the runner
  const ballColors = [0xc24c3e, 0x3b6fa6, 0xd49f35, 0x4b8f5c];
  const ballFractions = [0.14, 0.39, 0.64, 0.87];
  const ballGeo = new THREE.SphereGeometry(0.76, 22, 16);
  const ballStripeGeo = new THREE.TorusGeometry(0.755, 0.035, 8, 28);
  const ballStripeMat = new THREE.MeshStandardMaterial({ color: 0xefe5d4, map: b.fabric.map, roughness: 0.9 });
  applyPainterlyShading(ballStripeMat, 'fabric');
  ballFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const cx = getCenterX(z);
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: ballColors[i % ballColors.length],
      map: b.paintedWood.map,
      normalMap: b.paintedWood.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: b.paintedWood.roughnessMap,
      roughness: 0.52,
      clearcoat: 0.16,
      clearcoatRoughness: 0.36,
    });
    applyPainterlyShading(ballMat, 'default');
    const ball = new THREE.Mesh(ballGeo, ballMat);
    const seam = new THREE.Mesh(ballStripeGeo, ballStripeMat);
    ball.add(seam);
    ball.position.set(cx, 0.76, z);
    ball.castShadow = true;
    group.add(ball);

    obstacles.push({
      id: `living_ball_${i}`,
      kind: 'tomato',
      mesh: ball,
      baseX: cx,
      baseY: 0.76,
      baseZ: z,
      currentX: cx,
      currentY: 0.76,
      currentZ: z,
      halfW: 0.72,
      halfH: 0.72,
      halfD: 0.72,
      phaseOffset: i * 1.7,
      speed: 1.25 + (i % 2) * 0.25,
      amplitude: 1.85,
      direction: i % 2 === 0 ? 1 : -1,
      isSolid: true,
    });
  });

  // 5. Rounded Hand-Painted Wooden Toy Block hurdles (ジャンプできるおもちゃブロック!)
  const blockColors = [0xc24f3c, 0x3f6fa3, 0xcc9633];
  const blockFractions = [0.32, 0.59, 0.73];
  const blockGeo = createBeveledBoxGeometry(1.9, 0.86, 0.9, 0.08, 3);
  const blockTrimGeo = createBeveledBoxGeometry(1.56, 0.56, 0.94, 0.04, 2);
  const blockTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe8d9bf,
    map: b.wood.map,
    normalMap: b.wood.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.76,
  });
  applyPainterlyShading(blockTrimMat, 'default');
  blockFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = (i % 2 === 0 ? 1 : -1) * 0.85;
    const x = getCenterX(z) + ox;
    const blockMat = new THREE.MeshStandardMaterial({
      color: blockColors[i % blockColors.length],
      map: b.paintedWood.map,
      normalMap: b.paintedWood.normalMap,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: b.paintedWood.roughnessMap,
      roughness: 0.72,
    });
    applyPainterlyShading(blockMat, 'default');
    const block = new THREE.Mesh(blockGeo, blockMat);
    const inset = new THREE.Mesh(blockTrimGeo, blockTrimMat);
    block.add(inset);
    block.position.set(x, 0.43, z);
    block.castShadow = true;
    group.add(block);

    obstacles.push({
      id: `living_block_${i}`,
      kind: 'toyBlock',
      mesh: block,
      baseX: x,
      baseY: 0.43,
      baseZ: z,
      currentX: x,
      currentY: 0.43,
      currentZ: z,
      halfW: 0.92,
      halfH: 0.43,
      halfD: 0.45,
      phaseOffset: i * 1.3,
      speed: 1.0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  });

  // 6. Vintage Enamel Cross-Breeze Fan midway down the living room
  const fanZ = -courseLength * 0.45;
  const fanCx = getCenterX(fanZ);
  const fanGroup = new THREE.Group();
  fanGroup.position.set(fanCx - 4.2, 0, fanZ);
  const fanBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce4e6,
    map: b.ceramic.map,
    normalMap: b.ceramic.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.42,
    clearcoat: 0.28,
  });
  applyPainterlyShading(fanBodyMat, 'default');
  const fanBody = new THREE.Mesh(createBeveledBoxGeometry(1.4, 3.0, 2.4, 0.2, 3), fanBodyMat);
  fanBody.position.y = 1.5;
  fanBody.castShadow = true;
  fanGroup.add(fanBody);
  const fanRim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.08, 10, 28), sharedBrassMat);
  fanRim.rotation.y = Math.PI / 2;
  fanRim.position.set(0.76, 1.55, 0);
  fanGroup.add(fanRim);
  const rotor = new THREE.Group();
  rotor.position.set(0.85, 1.55, 0);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x3b7699,
    map: b.metalBrushed.map,
    normalMap: b.metalBrushed.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.34,
    metalness: 0.65,
  });
  applyPainterlyShading(bladeMat, 'metal');
  for (let bIdx = 0; bIdx < 4; bIdx++) {
    const blade = new THREE.Mesh(createBeveledBoxGeometry(0.08, 1.0, 0.28, 0.03, 2), bladeMat);
    blade.rotation.x = (bIdx * Math.PI) / 2;
    rotor.add(blade);
  }
  fanGroup.add(rotor);
  const streaks: THREE.Object3D[] = [];
  const windMat = new THREE.MeshBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.34 });
  for (let w = 0; w < 3; w++) {
    const streak = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.07, 0.09), windMat);
    streak.position.set(2.0 + w * 1.8, 0.9 + w * 0.4, (w - 1) * 0.6);
    fanGroup.add(streak);
    streaks.push(streak);
  }
  group.add(fanGroup);

  obstacles.push({
    id: 'living_fan_0',
    kind: 'fan',
    mesh: fanGroup,
    baseX: fanCx,
    baseY: 1.5,
    baseZ: fanZ,
    currentX: fanCx,
    currentY: 1.5,
    currentZ: fanZ,
    halfW: 5.0,
    halfH: 2.2,
    halfD: 2.8,
    phaseOffset: 0,
    speed: 1.0,
    amplitude: 0,
    direction: 1,
    isSolid: false,
    rotor,
    extraParts: streaks,
  });

  // Grand Cheese Monument placed neatly at the Living Room finish marker!
  const endCenterX = getCenterX(-courseLength);
  const cheeseGroup = new THREE.Group();
  cheeseGroup.name = 'living_grand_cheese_group';
  cheeseGroup.position.set(endCenterX, 1.65, -courseLength);
  const cheeseMat = new THREE.MeshStandardMaterial({
    map: b.cheese.map,
    normalMap: b.cheese.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: b.cheese.roughnessMap,
    aoMap: b.cheese.aoMap,
    aoMapIntensity: 0.45,
    color: 0xffd23f,
    emissive: 0xc97e00,
    emissiveIntensity: 0.16,
    roughness: 0.56,
  });
  applyPainterlyShading(cheeseMat, 'default');
  const gWedgeGeo = new THREE.CylinderGeometry(1.9, 1.9, 1.25, 28, 1, false, 0, Math.PI * 1.48);
  ensureBoxProjectedUVs(gWedgeGeo, 2.4, true);
  const gWedge = new THREE.Mesh(gWedgeGeo, cheeseMat);
  gWedge.castShadow = true;
  cheeseGroup.add(gWedge);
  group.add(cheeseGroup);

  const startArch = new THREE.Group();
  startArch.visible = false;
  const dustParticles = createDustMotes(120, courseLength + 12, 22);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: true,
    stageId: 'living',
    courseLength,
    laneX: [-1.85, 0, 1.85] as const,
    wallHalfWidth: 2.65,
    getCenterX,
    startArch,
    dustParticles,
    glbGrandCheese: cheeseGroup,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      boostMat.dispose();
      livingArtTextures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Builds Stage 4 from CheeseEscape_Kitchen_Race_Detailed.glb!
 * - Scales uniformly 1.65x so the 3.8m cork race ribbon becomes ~6.27m wide and ~140m long
 *   with dramatic sweeping S-curves across the giant kitchen floor (±14.8m swing!).
 * - Grounds the ribbon top at Y = 0 and START at Z = 0.
 * - Extracts the 197-point centerline ribbon into getCenterX(z) so runners, AI, and the cat
 *   naturally hug the winding kitchen track.
 * - Adds Speed Boost Pads (flipping to red reverse slow traps on return), Turbo Mini-Cheeses,
 *   Spring Pads, Rolling Tomatoes, Cutting-Board Hurdles, a Cross-breeze Fan, and Grand Cheese.
 */
function buildDetailedKitchenFromGLB(
  group: THREE.Group,
  courseGLTF: GLTF,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const model = courseGLTF.scene.clone(true);
  const K2_SCALE = 1.65;
  model.scale.setScalar(K2_SCALE);
  model.updateMatrixWorld(true);

  const norm = (s: string) => s.replace(/[_\s-]+/g, ' ').trim().toLowerCase();
  let trackMesh: THREE.Mesh | undefined;
  let finishHeader: THREE.Object3D | undefined;
  const finishArchParts: THREE.Object3D[] = [];

  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if (
      (o as THREE.Mesh).isMesh &&
      (nm.includes('continuous kitchen race course') || nm.includes('continuous kitchen race ribbon'))
    ) {
      trackMesh = o as THREE.Mesh;
    } else if (nm === 'kitchen finish header') {
      finishHeader = o;
      finishArchParts.push(o);
    } else if (nm.startsWith('kitchen finish post')) {
      finishArchParts.push(o);
    }
  });

  const rawCenterPts: { x: number; z: number }[] = [];
  let surfaceTopY = 0.075 * K2_SCALE;
  if (trackMesh) {
    const tb = new THREE.Box3().setFromObject(trackMesh);
    surfaceTopY = tb.max.y;
    const posAttr = trackMesh.geometry.getAttribute('position');
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    for (let i = 0; i + 1 < posAttr.count; i += 2) {
      vA.fromBufferAttribute(posAttr, i).applyMatrix4(trackMesh.matrixWorld);
      vB.fromBufferAttribute(posAttr, i + 1).applyMatrix4(trackMesh.matrixWorld);
      rawCenterPts.push({ x: (vA.x + vB.x) * 0.5, z: (vA.z + vB.z) * 0.5 });
    }
  }

  // Sort by Z descending (START is +Z ~ +70.95 -> FINISH is -Z ~ -69.30)
  rawCenterPts.sort((a, b) => b.z - a.z);
  const startZ = rawCenterPts.length > 0 ? rawCenterPts[0].z : 43 * K2_SCALE;
  let endZ = rawCenterPts.length > 0 ? rawCenterPts[rawCenterPts.length - 1].z : -42 * K2_SCALE;
  if (finishHeader) {
    const fc = new THREE.Box3().setFromObject(finishHeader).getCenter(new THREE.Vector3());
    endZ = fc.z;
    // Align finish arch horizontally onto the actual curved road center at the end
    const endRoadX = rawCenterPts.length > 0 ? rawCenterPts[rawCenterPts.length - 1].x : 0;
    const localShiftX = (endRoadX - fc.x) / K2_SCALE;
    if (Math.abs(localShiftX) > 0.05) {
      for (const part of finishArchParts) {
        part.position.x += localShiftX;
      }
    }
  }

  // Ground cork ribbon top at Y = 0 and START at Z = 0
  model.position.set(0, -surfaceTopY, -startZ);
  model.updateMatrixWorld(true);
  group.add(model);

  const centerPts = rawCenterPts.map((p) => ({ x: p.x, z: p.z - startZ }));
  const courseLength = Math.max(40, Math.abs(startZ - endZ));

  const getCenterX = (z: number): number => {
    if (centerPts.length === 0) return 0;
    if (z >= centerPts[0].z) return centerPts[0].x;
    const last = centerPts[centerPts.length - 1];
    if (z <= last.z) return last.x;
    let lo = 0;
    let hi = centerPts.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (centerPts[mid].z >= z) lo = mid;
      else hi = mid;
    }
    const a = centerPts[lo];
    const b = centerPts[hi];
    const t = Math.abs(b.z - a.z) < 0.0001 ? 0 : (a.z - z) / (a.z - b.z);
    return a.x + (b.x - a.x) * t;
  };

  console.info('[CHEESE ESCAPE] Stage 4 Kitchen2 GLB aligned:', {
    scale: K2_SCALE,
    surfaceTopY: Number(surfaceTopY.toFixed(3)),
    startZ: Number(startZ.toFixed(2)),
    endZ: Number(endZ.toFixed(2)),
    courseLength: Number(courseLength.toFixed(2)),
    centerSamples: centerPts.length,
  });

  // Upgrade flat untextured GLB materials with seamless PBR normal/roughness/AO/clearcoat maps
  enhanceGLBMaterials(model, textures.pbr);

  const k2ArtTextures: THREE.Texture[] = [];
  const k2SkyTex = createPaintedSkyTexture();
  const k2LightPatchTex = createWindowLightPatchTexture();
  const k2TowelTex = createCheckeredTowelTexture();
  k2ArtTextures.push(k2SkyTex, k2LightPatchTex, k2TowelTex);

  const k2TilePalette = [0xf0e4ca, 0xd3e5d7, 0xf2dfb8, 0xd4e0eb];
  let k2TileIdx = 0;
  let k2BackWallMesh: THREE.Mesh | null = null;
  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.receiveShadow = true;
    const nm = norm(mesh.name || '');
    if (nm.includes('back kitchen wall')) {
      k2BackWallMesh = mesh;
      ensureBoxProjectedUVs(mesh.geometry, 6.6, true);
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        const wMat = mesh.material.clone();
        wMat.map = textures.pbr.bundles.wallpaper.map;
        wMat.normalMap = textures.pbr.bundles.wallpaper.normalMap;
        wMat.normalScale.set(0.32, 0.32);
        wMat.color.lerp(new THREE.Color(0xded1b8), 0.46);
        applyPainterlyShading(wMat, 'default');
        mesh.material = wMat;
      }
    } else if (nm.includes('backsplash') && mesh.material instanceof THREE.MeshStandardMaterial) {
      if ((mesh.material.name || '').toLowerCase().includes('cream')) {
        const tMat = mesh.material.clone();
        tMat.color.setHex(k2TilePalette[k2TileIdx % k2TilePalette.length]);
        applyPainterlyShading(tMat, 'tile');
        mesh.material = tMat;
        k2TileIdx++;
      }
    }
  });

  // Sunlit painted window, draped checkered towel & soft floor light pools in Detailed Kitchen
  if (k2BackWallMesh) {
    const kb = new THREE.Box3().setFromObject(k2BackWallMesh);
    const kc = kb.getCenter(new THREE.Vector3());
    const winW = 14;
    const winH = 9.5;
    const winGroup = new THREE.Group();
    winGroup.position.set(kc.x, kb.max.y - winH * 0.72, kb.max.z + 0.25);
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(winW, winH),
      new THREE.MeshBasicMaterial({ map: k2SkyTex, fog: false }),
    );
    winGroup.add(skyPlane);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xf4ecdc, roughness: 0.78 });
    applyPainterlyShading(frameMat, 'default');
    const barH = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.8, 0.45, 0.45), frameMat);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.45, winH + 0.8, 0.45), frameMat);
    barH.position.z = 0.16;
    barV.position.z = 0.16;
    winGroup.add(barH, barV);
    const k2TowelMat = new THREE.MeshPhysicalMaterial({
      map: k2TowelTex,
      roughness: 0.94,
      sheen: 0.42,
      side: THREE.DoubleSide,
    });
    applyPainterlyShading(k2TowelMat, 'fabric');
    const k2Towel = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.0), k2TowelMat);
    k2Towel.position.set(winW * 0.56, -winH * 0.25, 0.45);
    winGroup.add(k2Towel);
    group.add(winGroup);
  }
  const k2PatchMat = new THREE.MeshBasicMaterial({
    map: k2LightPatchTex,
    color: 0xffe092,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const k2PatchGeo = new THREE.PlaneGeometry(13, 16);
  k2PatchGeo.rotateX(-Math.PI / 2);
  for (let p = 0; p < 3; p++) {
    const pz = -courseLength * (0.2 + p * 0.28);
    const patch = new THREE.Mesh(k2PatchGeo, k2PatchMat);
    patch.position.set(getCenterX(pz) - 1.5, 0.025, pz);
    patch.rotation.y = 0.24;
    group.add(patch);
  }

  // Shared Speed Boost Pads (turn into red reverse slow traps on return!)
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: 0xffa014,
    emissiveMap: boostTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSkin,
    color: 0xffd540,
    emissive: 0xff9800,
    emissiveIntensity: 0.22,
    roughness: 0.42,
  });

  // 1. Speed Boost Pads (ダッシュパネル → 復路は減速トラップ!)
  const boostFractions = [0.10, 0.27, 0.46, 0.65, 0.84];
  boostFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i % 2 === 0 ? -0.9 : 0.9;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(z) + ox, z, 1.05, 2.35, `k2_boost_${i}`);
  });

  // 2. Turbo Mini-Cheeses
  const cheeseFractions = [0.06, 0.16, 0.24, 0.36, 0.52, 0.61, 0.75, 0.90];
  cheeseFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = ((i % 3) - 1) * 1.4;
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(z) + ox, z, `k2_tcheese_${i}`, i * 0.9);
  });

  // 3. Spring Pads (real helical coil + chamfered top plate with hand-painted PBR finish)
  const springFractions = [0.19, 0.55, 0.79];
  const pbrK2 = textures.pbr.bundles;
  const springCoilMat = new THREE.MeshStandardMaterial({
    color: 0xbec8d0,
    map: pbrK2.metalBrushed.map,
    normalMap: pbrK2.metalBrushed.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: pbrK2.metalBrushed.roughnessMap,
    aoMap: pbrK2.metalBrushed.aoMap,
    aoMapIntensity: 0.36,
    roughness: 0.32,
    metalness: 0.84,
    envMapIntensity: 1.28,
  });
  const springTopMat = new THREE.MeshStandardMaterial({
    color: 0x3ec280,
    map: pbrK2.paintedWood.map,
    normalMap: pbrK2.paintedWood.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: pbrK2.paintedWood.roughnessMap,
    aoMap: pbrK2.paintedWood.aoMap,
    aoMapIntensity: 0.38,
    emissive: 0x10683c,
    emissiveIntensity: 0.16,
    roughness: 0.58,
  });
  applyPainterlyShading(springCoilMat, 'metal');
  applyPainterlyShading(springTopMat, 'default');
  const k2HelixGeo = createHelixSpringGeometry(0.76, 0.34, 3.0, 0.09);
  const k2PlateGeo = createChamferedCylinderGeometry(1.06, 0.2, 0.055, 24);
  springFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i === 1 ? 1.1 : -1.1;
    const x = getCenterX(z) + ox;
    const padGroup = new THREE.Group();
    padGroup.position.set(x, 0, z);
    const coil = new THREE.Mesh(k2HelixGeo, springCoilMat);
    coil.position.y = 0.04;
    padGroup.add(coil);
    const topPlate = new THREE.Mesh(k2PlateGeo, springTopMat);
    topPlate.position.y = 0.36;
    topPlate.castShadow = true;
    topPlate.receiveShadow = true;
    padGroup.add(topPlate);
    group.add(padGroup);

    obstacles.push({
      id: `k2_spring_${i}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0,
      baseZ: z,
      currentX: x,
      currentY: 0,
      currentZ: z,
      halfW: 1.05,
      halfH: 0.45,
      halfD: 1.05,
      phaseOffset: i * 1.1,
      speed: 1,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [topPlate],
    });
  });

  // 4. Rolling Giant Heirloom Tomatoes crossing the cork track
  const tomatoMat = new THREE.MeshPhysicalMaterial({
    color: 0xd43726,
    map: pbrK2.organic.map,
    normalMap: pbrK2.organic.normalMap,
    normalScale: new THREE.Vector2(0.46, 0.46),
    roughnessMap: pbrK2.organic.roughnessMap,
    aoMap: pbrK2.organic.aoMap,
    aoMapIntensity: 0.36,
    roughness: 0.44,
    clearcoat: 0.28,
    clearcoatRoughness: 0.28,
    sheen: 0.26,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xff9872),
    envMapIntensity: 0.72,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x3b7630,
    map: pbrK2.foliage.map,
    normalMap: pbrK2.foliage.normalMap,
    normalScale: new THREE.Vector2(0.58, 0.58),
    roughnessMap: pbrK2.foliage.roughnessMap,
    aoMap: pbrK2.foliage.aoMap,
    aoMapIntensity: 0.42,
    roughness: 0.78,
  });
  applyPainterlyShading(tomatoMat, 'default');
  applyPainterlyShading(stemMat, 'foliage');
  const k2TomatoGeo = createOrganicTomatoGeometry(0.74, 24, 16);
  const tomatoFractions = [0.14, 0.39, 0.63, 0.87];
  tomatoFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const cx = getCenterX(z);
    const tGroup = new THREE.Group();
    const body = new THREE.Mesh(k2TomatoGeo, tomatoMat);
    body.castShadow = true;
    body.receiveShadow = true;
    tGroup.add(body);
    const calyx = createSculptedCalyxGroup(0.62, stemMat);
    calyx.position.y = 0.56;
    tGroup.add(calyx);
    tGroup.position.set(cx, 0.68, z);
    group.add(tGroup);

    obstacles.push({
      id: `k2_tomato_${i}`,
      kind: 'tomato',
      mesh: tGroup,
      baseX: cx,
      baseY: 0.68,
      baseZ: z,
      currentX: cx,
      currentY: 0.68,
      currentZ: z,
      halfW: 0.72,
      halfH: 0.68,
      halfD: 0.72,
      phaseOffset: i * 1.6,
      speed: 1.25 + (i % 2) * 0.25,
      amplitude: 1.85,
      direction: i % 2 === 0 ? 1 : -1,
      isSolid: true,
    });
  });

  // 5. Jumpable Beveled Cutting-Board Hurdles
  const hurdleMat = new THREE.MeshStandardMaterial({
    map: textures.cuttingBoard,
    normalMap: pbrK2.wood.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: pbrK2.wood.roughnessMap,
    aoMap: pbrK2.wood.aoMap,
    aoMapIntensity: 0.42,
    color: 0xe8be86,
    roughness: 0.68,
  });
  applyPainterlyShading(hurdleMat, 'default');
  const k2HurdleGeo = createBeveledBoxGeometry(1.9, 0.84, 0.78, 0.08, 3);
  const hurdleFractions = [0.32, 0.58, 0.73];
  hurdleFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = (i % 2 === 0 ? 1 : -1) * 0.85;
    const x = getCenterX(z) + ox;
    const hurdle = new THREE.Mesh(k2HurdleGeo, hurdleMat);
    hurdle.position.set(x, 0.42, z);
    hurdle.castShadow = true;
    hurdle.receiveShadow = true;
    group.add(hurdle);

    obstacles.push({
      id: `k2_hurdle_${i}`,
      kind: 'toyBlock',
      mesh: hurdle,
      baseX: x,
      baseY: 0.42,
      baseZ: z,
      currentX: x,
      currentY: 0.42,
      currentZ: z,
      halfW: 0.92,
      halfH: 0.42,
      halfD: 0.42,
      phaseOffset: i * 1.3,
      speed: 1.0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  });

  // 6. Gentle cross-breeze Kitchen Fan midway
  const fanZ = -courseLength * 0.44;
  const fanCx = getCenterX(fanZ);
  const fanGroup = new THREE.Group();
  fanGroup.position.set(fanCx - 4.2, 0, fanZ);
  const fanBodyMat = new THREE.MeshStandardMaterial({
    color: 0xe5dfd1,
    map: pbrK2.paintedWood.map,
    normalMap: pbrK2.paintedWood.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: pbrK2.paintedWood.roughnessMap,
    aoMap: pbrK2.paintedWood.aoMap,
    aoMapIntensity: 0.36,
    roughness: 0.72,
  });
  applyPainterlyShading(fanBodyMat, 'default');
  const fanBody = new THREE.Mesh(createBeveledBoxGeometry(1.4, 3.0, 2.4, 0.18, 3), fanBodyMat);
  fanBody.position.y = 1.5;
  fanBody.castShadow = true;
  fanBody.receiveShadow = true;
  fanGroup.add(fanBody);
  const rotor = new THREE.Group();
  rotor.position.set(0.85, 1.55, 0);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x327c74,
    map: pbrK2.metalAged.map,
    normalMap: pbrK2.metalAged.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: pbrK2.metalAged.roughnessMap,
    roughness: 0.42,
    metalness: 0.42,
  });
  applyPainterlyShading(bladeMat, 'metal');
  const bladeGeo = createBeveledBoxGeometry(0.08, 1.0, 0.28, 0.03, 2);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.rotation.x = (b * Math.PI) / 2;
    rotor.add(blade);
  }
  const hub = new THREE.Mesh(createChamferedCylinderGeometry(0.2, 0.18, 0.04, 16), springCoilMat);
  hub.rotation.z = Math.PI / 2;
  rotor.add(hub);
  fanGroup.add(rotor);
  const streaks: THREE.Object3D[] = [];
  const windMat = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.45 });
  for (let w = 0; w < 3; w++) {
    const streak = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.07, 0.09), windMat);
    streak.position.set(2.0 + w * 1.8, 0.9 + w * 0.4, (w - 1) * 0.6);
    fanGroup.add(streak);
    streaks.push(streak);
  }
  group.add(fanGroup);

  obstacles.push({
    id: 'k2_fan_0',
    kind: 'fan',
    mesh: fanGroup,
    baseX: fanCx,
    baseY: 1.5,
    baseZ: fanZ,
    currentX: fanCx,
    currentY: 1.5,
    currentZ: fanZ,
    halfW: 5.0,
    halfH: 2.2,
    halfD: 2.8,
    phaseOffset: 0,
    speed: 1.0,
    amplitude: 0,
    direction: 1,
    isSolid: false,
    rotor,
    extraParts: streaks,
  });

  // Grand Cheese Monument placed cleanly at the finish header!
  const endCenterX = getCenterX(-courseLength);
  const cheeseGroup = new THREE.Group();
  cheeseGroup.name = 'k2_grand_cheese_group';
  cheeseGroup.position.set(endCenterX, 1.65, -courseLength);
  const k2CheeseMat = new THREE.MeshPhysicalMaterial({
    map: textures.cheeseSkin,
    normalMap: pbrK2.cheese.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: pbrK2.cheese.roughnessMap,
    aoMap: pbrK2.cheese.aoMap,
    aoMapIntensity: 0.48,
    color: 0xffcf38,
    emissive: 0x452400,
    emissiveIntensity: 0.1,
    roughness: 0.62,
    sheen: 0.38,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xffe17a),
  });
  applyPainterlyShading(k2CheeseMat, 'default');
  const gWedge = new THREE.Mesh(createCheeseWedgeGeometry(0.55, 5), k2CheeseMat);
  gWedge.scale.setScalar(2.6);
  gWedge.castShadow = true;
  gWedge.receiveShadow = true;
  cheeseGroup.add(gWedge);
  group.add(cheeseGroup);

  const startArch = new THREE.Group();
  startArch.visible = false;
  const dustParticles = createDustMotes(120, courseLength + 12, 24);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: true,
    stageId: 'kitchen2',
    courseLength,
    laneX: [-1.75, 0, 1.75] as const,
    wallHalfWidth: 2.55,
    getCenterX,
    startArch,
    dustParticles,
    glbGrandCheese: cheeseGroup,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      boostMat.dispose();
      turboCheeseMat.dispose();
      springCoilMat.dispose();
      springTopMat.dispose();
      tomatoMat.dispose();
      stemMat.dispose();
      hurdleMat.dispose();
      bladeMat.dispose();
      windMat.dispose();
      k2ArtTextures.forEach((t) => t.dispose());
    },
  };
}

function createStartArch(textures: ProceduralTextureSet): THREE.Group {
  const arch = new THREE.Group();
  arch.name = 'start_burrow_arch';

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c361f,
    roughness: 0.72,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf4c442,
    roughness: 0.35,
    metalness: 0.45,
  });

  for (const side of [-1, 1] as const) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 6.2, 16), woodMat);
    post.position.set(side * 5.2, 3.1, 0);
    post.castShadow = true;
    arch.add(post);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.0, 0.8), woodMat);
  beam.position.set(0, 6.1, 0);
  beam.castShadow = true;
  arch.add(beam);

  const sign = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 0.9), trimMat);
  sign.position.set(0, 6.1, 0);
  arch.add(sign);

  // Subtle floor mat marking Start / Escape Hole
  const matGeo = new THREE.PlaneGeometry(10.6, 3.6);
  matGeo.rotateX(-Math.PI / 2);
  const mat = new THREE.Mesh(
    matGeo,
    new THREE.MeshStandardMaterial({
      map: textures.cuttingBoard,
      color: 0xe6f7d9,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  mat.position.y = 0.025;
  mat.receiveShadow = true;
  arch.add(mat);

  return arch;
}

function createDustMotes(count = 160, length = COURSE_CONFIG.length, spreadX = 28): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(0.08, 6, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff5cf,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    dummy.position.set(
      (Math.random() - 0.5) * spreadX,
      0.8 + Math.random() * 8.5,
      -Math.random() * length,
    );
    const s = 0.4 + Math.random() * 1.1;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function buildFromGLB(
  group: THREE.Group,
  courseGLTF: GLTF,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const model = courseGLTF.scene.clone(true);
  model.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  // Only rotate if the GLB actually uses +Y or X as its length axis!
  // MouseKitchenCourse_v2.glb already uses -Z forward, +Y up (size 27 x 15.25 x 73.6)!
  if (rawSize.y > rawSize.z * 1.2 && rawSize.y >= rawSize.x) {
    model.rotation.x = -Math.PI / 2;
  } else if (rawSize.x > rawSize.z * 1.2) {
    model.rotation.y = Math.PI / 2;
  }
  model.updateMatrixWorld(true);

  // Three.js GLTFLoader converts spaces in Blender node names to underscores ("_").
  // Normalize both spaces & underscores so every node matches reliably!
  const norm = (s: string) => s.replace(/[_\s]+/g, ' ').trim().toLowerCase();

  const findByNormIncludes = (needle: string): THREE.Object3D | undefined => {
    const n = norm(needle);
    let found: THREE.Object3D | undefined;
    model.traverse((o) => {
      if (!found && o.name && norm(o.name).includes(n)) {
        found = o;
      }
    });
    return found;
  };

  const findByNormExact = (exact: string): THREE.Object3D | undefined => {
    const n = norm(exact);
    let found: THREE.Object3D | undefined;
    model.traverse((o) => {
      if (!found && o.name && norm(o.name) === n) {
        found = o;
      }
    });
    return found;
  };

  const raceSurface = findByNormIncludes('Continuous Ivory Race Surface');
  const startMarker = findByNormIncludes('START Floor Marker');
  const cheeseMarker = findByNormIncludes('CHEESE ZONE Floor Marker');
  const cheesePedestal = findByNormIncludes('Cheese Pedestal');

  // Determine exact vertical offset so top of Continuous Ivory Race Surface sits at Y = 0
  let surfaceTopY = 0;
  if (raceSurface) {
    const sb = new THREE.Box3().setFromObject(raceSurface);
    surfaceTopY = sb.max.y;
  } else {
    // Safety fallback: pick top surface near Y = 0 rather than rawBox.min.y (-2.95)
    surfaceTopY = 0.11;
  }

  // Determine exact start Z and cheese Z so Start sits at Z = 0 and runs toward -Z
  const startZ = startMarker
    ? new THREE.Box3().setFromObject(startMarker).getCenter(new THREE.Vector3()).z
    : rawBox.max.z - 4;
  const endZ = cheeseMarker
    ? new THREE.Box3().setFromObject(cheeseMarker).getCenter(new THREE.Vector3()).z
    : cheesePedestal
      ? new THREE.Box3().setFromObject(cheesePedestal).getCenter(new THREE.Vector3()).z
      : rawBox.min.z + 9;
  const courseLength = Math.max(20, Math.abs(startZ - endZ));

  // Shift model at 1:1 authentic uniform scale so race floor top = Y:0 and START = Z:0
  model.position.set(0, -surfaceTopY, -startZ);
  model.updateMatrixWorld(true);
  group.add(model);

  console.info('[CHEESE ESCAPE] GLB Course aligned:', {
    foundRaceSurface: !!raceSurface,
    surfaceTopY: Number(surfaceTopY.toFixed(3)),
    startZ: Number(startZ.toFixed(2)),
    endZ: Number(endZ.toFixed(2)),
    courseLength: Number(courseLength.toFixed(2)),
  });

  // Upgrade flat untextured GLB materials into warm hand-painted PBR surfaces
  enhanceGLBMaterials(model, textures.pbr);

  // Give main race floor crisp world-space square tiles, hand-painted wallpaper on back wall & kiln-varied backsplash tiles
  const kitchenArtTextures: THREE.Texture[] = [];
  const kSkyTex = createPaintedSkyTexture();
  const kPatchTex = createWindowLightPatchTexture();
  const kTowelTex = createCheckeredTowelTexture();
  kitchenArtTextures.push(kSkyTex, kPatchTex, kTowelTex);

  const backsplashPalette = [0xf0e4ca, 0xd4e5d6, 0xf2dfb8, 0xd6e0ec];
  let bsIdx = 0;
  let farKitchenWall: THREE.Mesh | null = null;
  const catRoofs: THREE.Mesh[] = [];

  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.receiveShadow = true;
    const nm = norm(mesh.name || '');
    if (nm.includes('continuous ivory race surface') && mesh.geometry) {
      ensureBoxProjectedUVs(mesh.geometry, 3.4, true);
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material = buildUpgradedMaterial(mesh.material, textures.pbr, {
          family: 'tile',
          painterly: 'tile',
          roughness: 0.5,
          metalness: 0.0,
          normalScale: 0.4,
          aoIntensity: 0.34,
          envMapIntensity: 0.44,
          clearcoat: 0.14,
          clearcoatRoughness: 0.34,
        });
      }
    } else if (nm.includes('far kitchen wall') && mesh.geometry) {
      farKitchenWall = mesh;
      ensureBoxProjectedUVs(mesh.geometry, 6.2, true);
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        const wMat = mesh.material.clone();
        wMat.map = textures.pbr.bundles.wallpaper.map;
        wMat.normalMap = textures.pbr.bundles.wallpaper.normalMap;
        wMat.normalScale.set(0.32, 0.32);
        wMat.color.lerp(new THREE.Color(0xded0b8), 0.46);
        applyPainterlyShading(wMat, 'default');
        mesh.material = wMat;
      }
    } else if (nm.includes('cat den raised platform') && mesh.geometry) {
      ensureBoxProjectedUVs(mesh.geometry, 4.2, true);
    } else if (nm.includes('kitchen backsplash tile') && mesh.material instanceof THREE.MeshStandardMaterial) {
      const tMat = mesh.material.clone();
      tMat.color.setHex(backsplashPalette[bsIdx % backsplashPalette.length]);
      applyPainterlyShading(tMat, 'tile');
      mesh.material = tMat;
      bsIdx++;
    } else if (nm.includes('cat den roof left') || nm.includes('cat den roof right')) {
      catRoofs.push(mesh);
    }
    if (!nm.includes('surface') && !nm.includes('platform') && !nm.includes('wall') && !nm.includes('floor') && !nm.includes('tile')) {
      mesh.castShadow = true;
    }
  });

  // Rich painted terracotta-cedar roof accents on the Cat Den for warm red-green-blue theatrical harmony
  for (const r of catRoofs) {
    if (r.material instanceof THREE.MeshStandardMaterial) {
      const rm = r.material.clone();
      rm.color.setHex(0x943726);
      applyPainterlyShading(rm, 'default');
      r.material = rm;
    }
  }

  // Sunlit painted kitchen window with cumulus sky & fluttering cream linen curtains on the far kitchen wall
  if (farKitchenWall) {
    const fb = new THREE.Box3().setFromObject(farKitchenWall);
    const fc = fb.getCenter(new THREE.Vector3());
    const winW = 13.5;
    const winH = 8.4;
    const winGroup = new THREE.Group();
    winGroup.position.set(fc.x, fb.min.y + 11.2, fb.max.z + 0.25);
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(winW, winH),
      new THREE.MeshBasicMaterial({ map: kSkyTex, fog: false }),
    );
    winGroup.add(skyPlane);
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf4ecdc, roughness: 0.78 });
    applyPainterlyShading(trimMat, 'default');
    const barH = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.8, 0.42, 0.45), trimMat);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.42, winH + 0.8, 0.45), trimMat);
    barH.position.z = 0.16;
    barV.position.z = 0.16;
    winGroup.add(barH, barV);
    const curMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff5e4,
      map: textures.pbr.bundles.fabric.map,
      roughness: 0.94,
      sheen: 0.5,
      emissive: 0xffdcae,
      emissiveIntensity: 0.08,
      side: THREE.DoubleSide,
    });
    applyPainterlyShading(curMat, 'fabric');
    for (const s of [-1, 1] as const) {
      const cur = new THREE.Mesh(new THREE.PlaneGeometry(2.6, winH + 1.0), curMat);
      cur.position.set(s * (winW * 0.46), 0, 0.42);
      winGroup.add(cur);
    }
    group.add(winGroup);
  }

  // Lived-in storybook side vignettes (outside track walls — spice jars, draped checkered dish towel, soft floor sunlight!)
  const bK = textures.pbr.bundles;
  const jarColors = [0xc94d3a, 0x3b7268, 0xdca437, 0x4b6e94];
  const shelfWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d603c, map: bK.wood.map, roughness: 0.78 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xc2934c, map: bK.metalAged.map, roughness: 0.36, metalness: 0.78 });
  const towelMat = new THREE.MeshPhysicalMaterial({ map: kTowelTex, roughness: 0.94, sheen: 0.45, side: THREE.DoubleSide });
  applyPainterlyShading(shelfWoodMat, 'default');
  applyPainterlyShading(lidMat, 'metal');
  applyPainterlyShading(towelMat, 'fabric');

  const jarShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    color: 0x1f1414,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const jarShadowGeo = new THREE.PlaneGeometry(1.35, 1.35);
  jarShadowGeo.rotateX(-Math.PI / 2);

  for (let s = 0; s < 3; s++) {
    const z = -12 - s * 20;
    const side = s % 2 === 0 ? -1 : 1;
    const shelf = new THREE.Mesh(createBeveledBoxGeometry(1.6, 0.28, 5.4, 0.04, 2), shelfWoodMat);
    shelf.position.set(side * 9.8, 5.2, z);
    group.add(shelf);
    for (let j = 0; j < 3; j++) {
      const jMat = new THREE.MeshPhysicalMaterial({ color: jarColors[(s + j) % jarColors.length], map: bK.ceramic.map, roughness: 0.34, clearcoat: 0.4 });
      applyPainterlyShading(jMat, 'default');
      const jarZ = z + (j - 1) * 1.45;
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.15 + (j % 2) * 0.28, 12), jMat);
      jar.position.set(side * 9.8, 5.95 + (j % 2) * 0.14, jarZ);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.16, 12), lidMat);
      lid.position.y = (1.15 + (j % 2) * 0.28) * 0.5 + 0.08;
      jar.add(lid);
      group.add(jar);
      const jSh = new THREE.Mesh(jarShadowGeo, jarShadowMat);
      jSh.position.set(side * 9.8, 5.36, jarZ);
      group.add(jSh);
    }
    // Draped red-and-cream checkered dish towel hanging cleanly beside the shelf
    const towel = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 2.2), towelMat);
    towel.position.set(side * 9.2, 3.9, z - 2.3);
    towel.rotation.y = side * -Math.PI * 0.35;
    group.add(towel);
  }

  // Soft warm sunlight mullion patches across the kitchen race runway
  const kPatchMat = new THREE.MeshBasicMaterial({
    map: kPatchTex,
    color: 0xffe092,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const kPatchGeo = new THREE.PlaneGeometry(11.5, 13.5);
  kPatchGeo.rotateX(-Math.PI / 2);
  for (let p = 0; p < 3; p++) {
    const patch = new THREE.Mesh(kPatchGeo, kPatchMat);
    patch.position.set(-1.2 + (p % 2) * 1.8, 0.025, -14 - p * 20);
    patch.rotation.y = 0.26;
    group.add(patch);
  }

  // 1. Extract & group Grand Golden Cheese + Cheese Hole Details so it bobs nicely & hides on return
  let glbGrandCheese: THREE.Group | undefined;
  let extractedCheeseTemplate: THREE.Group | undefined;
  const grandCheeseObj = findByNormExact('Grand Golden Cheese');
  if (grandCheeseObj) {
    const cheeseGroup = new THREE.Group();
    cheeseGroup.name = 'glb_grand_cheese_group';
    const cb = new THREE.Box3().setFromObject(grandCheeseObj);
    const localCheesePos = new THREE.Vector3();
    cb.getCenter(localCheesePos);
    cheeseGroup.position.copy(localCheesePos);
    group.add(cheeseGroup);
    group.updateMatrixWorld(true);

    const cheeseParts: THREE.Object3D[] = [grandCheeseObj];
    model.traverse((o) => {
      if (o.name && norm(o.name).startsWith('cheese hole detail')) {
        cheeseParts.push(o);
      }
    });
    for (const part of cheeseParts) {
      cheeseGroup.attach(part);
    }
    glbGrandCheese = cheeseGroup;

    // Store a clean origin-centered clone so if Cheese_v1.glb is empty/missing,
    // carried cheese matches the exact Blender art style of the course!
    extractedCheeseTemplate = cheeseGroup.clone(true);
    extractedCheeseTemplate.position.set(0, 0, 0);
    extractedCheeseTemplate.updateMatrixWorld(true);
    const tb = new THREE.Box3().setFromObject(extractedCheeseTemplate);
    const tCenter = new THREE.Vector3();
    tb.getCenter(tCenter);
    extractedCheeseTemplate.children.forEach((child) => {
      child.position.sub(new THREE.Vector3(tCenter.x, tb.min.y, tCenter.z));
    });
  }

  // 2. Wire animated Fan Rotor from real Fan Blade* + Fan Hub nodes
  const fanBlades: THREE.Object3D[] = [];
  let fanHub: THREE.Object3D | undefined;
  let fanHousing: THREE.Object3D | undefined;
  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if (nm.startsWith('fan blade')) fanBlades.push(o);
    if (nm === 'fan hub') fanHub = o;
    if (nm === 'fan housing') fanHousing = o;
  });
  if (fanBlades.length > 0 && fanHub) {
    const hubBox = new THREE.Box3().setFromObject(fanHub);
    const hubCenter = new THREE.Vector3();
    hubBox.getCenter(hubCenter);
    const rotor = new THREE.Group();
    rotor.name = 'glb_fan_rotor';
    rotor.position.copy(hubCenter);
    group.add(rotor);
    group.updateMatrixWorld(true);
    rotor.attach(fanHub);
    for (const b of fanBlades) rotor.attach(b);

    const fBox = fanHousing ? new THREE.Box3().setFromObject(fanHousing) : new THREE.Box3().setFromObject(rotor);
    const fCenter = new THREE.Vector3();
    fBox.getCenter(fCenter);

    // Subtle translucent air-gust streaks showing lateral push direction
    const streaks: THREE.Object3D[] = [];
    const windMat = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.48 });
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.08), windMat);
      streak.position.set(0, 0.7 + w * 0.45, fCenter.z + (w - 1) * 0.9);
      group.add(streak);
      streaks.push(streak);
    }

    obstacles.push({
      id: 'glb_fan_main',
      kind: 'fan',
      mesh: fanHousing ?? rotor,
      baseX: fCenter.x,
      baseY: fCenter.y,
      baseZ: fCenter.z,
      currentX: fCenter.x,
      currentY: fCenter.y,
      currentZ: fCenter.z,
      halfW: 6.2,
      halfH: 2.8,
      halfD: 2.6,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      rotor,
      extraParts: streaks,
    });
  }

  // 3. Wire swinging Hammer Arms + Padded Hammer Heads
  const hammerArms: THREE.Object3D[] = [];
  const hammerHeads: THREE.Object3D[] = [];
  const hammerSupports: THREE.Object3D[] = [];
  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if (nm.startsWith('hammer arm')) hammerArms.push(o);
    else if (nm.startsWith('padded hammer head')) hammerHeads.push(o);
    else if (nm.startsWith('hammer support')) hammerSupports.push(o);
  });
  const hammerHandled: THREE.Object3D[] = [];
  hammerArms.forEach((arm, hi) => {
    const aPos = new THREE.Box3().setFromObject(arm).getCenter(new THREE.Vector3());
    // Pair closest hammer head and support by Z coordinate
    const head = hammerHeads.find((h) => Math.abs(new THREE.Box3().setFromObject(h).getCenter(new THREE.Vector3()).z - aPos.z) < 1.2);
    const sup = hammerSupports.find((s) => Math.abs(new THREE.Box3().setFromObject(s).getCenter(new THREE.Vector3()).z - aPos.z) < 1.2);
    if (!head) return;
    const supPos = sup ? new THREE.Box3().setFromObject(sup).getCenter(new THREE.Vector3()) : aPos;
    const pivot = new THREE.Group();
    pivot.name = `glb_hammer_pivot_${hi}`;
    pivot.position.set(0, Math.min(3.5, supPos.y - 1.1), supPos.z);
    group.add(pivot);
    group.updateMatrixWorld(true);
    pivot.attach(arm);
    pivot.attach(head);
    hammerHandled.push(arm, head);
    if (sup) hammerHandled.push(sup);

    obstacles.push({
      id: `glb_hammer_${hi}`,
      kind: 'hammer',
      mesh: pivot,
      baseX: 0,
      baseY: 0.75,
      baseZ: supPos.z,
      currentX: 0,
      currentY: 0.9,
      currentZ: supPos.z,
      halfW: 1.1,
      halfH: 1.0,
      halfD: 0.85,
      phaseOffset: hi * 1.9,
      speed: 1.85,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  });

  // 4. Wire remaining real GLB obstacles (Rollers, Cheese River, Stepping Stones, Spring Pads, Conveyor Belt)
  let idx = 0;
  const handledSet = new Set<THREE.Object3D>([
    ...fanBlades,
    ...(fanHub ? [fanHub] : []),
    ...(fanHousing ? [fanHousing] : []),
    ...hammerHandled,
  ]);

  const pendingObstacles: { obj: THREE.Object3D; kind: ObstacleKind; isSolid: boolean }[] = [];
  model.traverse((obj) => {
    if (handledSet.has(obj) || !obj.name) return;
    if (!(obj as THREE.Mesh).isMesh) return;
    const nm = norm(obj.name);

    let kind: ObstacleKind | null = null;
    let isSolid = false;

    if (nm.startsWith('giant cheese roller')) {
      kind = 'cheeseRoller';
      isSolid = true;
    } else if (nm === 'cheese river') {
      kind = 'cheeseRiver';
      isSolid = false;
    } else if (nm.startsWith('stepping stone')) {
      kind = 'platform';
      isSolid = false;
    } else if (nm.startsWith('spring pad base')) {
      kind = 'spring';
      isSolid = false;
    } else if (nm === 'conveyor belt') {
      kind = 'conveyor';
      isSolid = false;
    } else {
      for (const def of GLB_OBSTACLE_MAP) {
        if (['fan', 'hammer', 'cheeseRoller', 'cheeseRiver', 'platform', 'spring', 'conveyor'].includes(def.kind)) continue;
        if (def.keys.some((k) => nm.includes(norm(k)))) {
          const checkBox = new THREE.Box3().setFromObject(obj);
          const checkCenter = new THREE.Vector3();
          checkBox.getCenter(checkCenter);
          if (Math.abs(checkCenter.x) < 6.0) {
            kind = def.kind;
            isSolid = def.solid;
          }
          break;
        }
      }
    }

    if (kind) {
      pendingObstacles.push({ obj, kind, isSolid });
    }
  });

  // Process & reparent AFTER traverse finishes so parent.children is never mutated mid-loop
  for (const { obj, kind, isSolid } of pendingObstacles) {
    const b = new THREE.Box3().setFromObject(obj);
    const s = new THREE.Vector3();
    const c = new THREE.Vector3();
    b.getSize(s);
    b.getCenter(c);
    if (s.lengthSq() < 0.05) continue;

    // For Cheese Rollers, wrap in a rotor group so spinning happens around its exact center!
    let rotor: THREE.Object3D | undefined;
    if (kind === 'cheeseRoller') {
      rotor = new THREE.Group();
      rotor.position.copy(c);
      group.add(rotor);
      group.updateMatrixWorld(true);
      rotor.attach(obj);
    }

    obstacles.push({
      id: `glb_${kind}_${idx++}`,
      kind,
      mesh: rotor ?? obj,
      baseX: c.x,
      baseY: c.y,
      baseZ: c.z,
      currentX: c.x,
      currentY: c.y,
      currentZ: c.z,
      halfW: kind === 'cheeseRoller' ? 4.4 : Math.max(0.5, s.x * 0.48),
      halfH: Math.max(0.2, s.y * 0.5),
      halfD: Math.max(0.5, s.z * 0.48),
      phaseOffset: idx * 1.4,
      speed: kind === 'cheeseRoller' ? 1.25 : 1.0,
      amplitude: 0,
      direction: idx % 2 === 0 ? 1 : -1,
      isSolid,
      rotor,
    });
  }

  // 5. Add exciting Speed Boost Pads & Turbo Mini-Cheeses cleanly along open Kitchen lanes!
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: 0xffa014,
    emissiveMap: boostTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSkin,
    color: 0xffd540,
    emissive: 0xff9800,
    emissiveIntensity: 0.22,
    roughness: 0.42,
  });
  [
    { x: -2.4, z: -5.5 },
    { x: 2.3, z: -16.0 },
    { x: -1.8, z: -34.0 },
    { x: 1.9, z: -47.0 },
  ].forEach((p, i) => {
    addSpeedBoostPad(group, obstacles, boostMat, p.x, p.z, 1.0, 1.85, `kitchen_boost_${i}`);
  });
  [
    { x: 2.2, z: -8.0 },
    { x: -2.5, z: -14.5 },
    { x: 0.0, z: -25.0 },
    { x: 2.6, z: -38.5 },
    { x: -2.4, z: -44.5 },
    { x: 0.0, z: -52.5 },
  ].forEach((p, i) => {
    addTurboCheesePickup(group, obstacles, turboCheeseMat, p.x, p.z, `kitchen_tcheese_${i}`, i * 0.9);
  });

  // Empty placeholder startArch (the real GLB already has START Floor Marker!)
  const startArch = new THREE.Group();
  startArch.visible = false;

  const dustParticles = createDustMotes(110, courseLength + 12, 16);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: true,
    stageId: 'kitchen',
    courseLength,
    laneX: [-3.4, 0, 3.4] as const,
    wallHalfWidth: 5.2,
    getCenterX: () => 0,
    startArch,
    dustParticles,
    glbGrandCheese,
    extractedCheeseTemplate,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      boostMat.dispose();
      kitchenArtTextures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Rich, sunlit Pixar-style procedural Giant Kitchen Counter preview course.
 * Includes all 10 interactive gimmicks requested in the design spec.
 */
function buildProceduralKitchen(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;

  const pbrB = textures.pbr.bundles;
  const tileClone = (src: THREE.DataTexture, rx: number, ry: number): THREE.DataTexture => {
    const c = src.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };

  // Main butcher-block kitchen countertop surface (top at Y = 0)
  const counterMat = new THREE.MeshPhysicalMaterial({
    map: textures.woodCounter,
    normalMap: tileClone(pbrB.wood.normalMap, 3, 42),
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: tileClone(pbrB.wood.roughnessMap, 3, 42),
    aoMap: tileClone(pbrB.wood.aoMap, 3, 42),
    aoMapIntensity: 0.35,
    roughness: 0.56,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.8,
  });
  const counterTop = new THREE.Mesh(
    createBeveledBoxGeometry(W + 2.4, 2.2, L + 52, 0.22, 3),
    counterMat,
  );
  counterTop.position.set(0, -1.1, -L / 2 - 4);
  counterTop.receiveShadow = true;
  group.add(counterTop);

  // Subtle aged brass edge rails along counter sides to frame lanes
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xc29248,
    map: tileClone(pbrB.metalAged.map, 1, 24),
    normalMap: tileClone(pbrB.metalAged.normalMap, 1, 24),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: tileClone(pbrB.metalAged.roughnessMap, 1, 24),
    aoMap: tileClone(pbrB.metalAged.aoMap, 1, 24),
    aoMapIntensity: 0.32,
    roughness: 0.32,
    metalness: 0.82,
    envMapIntensity: 1.35,
  });
  const laneGuideMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    roughness: 0.85,
    transparent: true,
    opacity: 0.18,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const railGeo = createBeveledBoxGeometry(0.45, 0.55, L + 40, 0.09, 3);
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(railGeo, trimMat);
    rail.position.set(side * (COURSE_CONFIG.wallHalfWidth + 0.85), 0.25, -L / 2);
    rail.receiveShadow = true;
    group.add(rail);
  }
  for (const lx of [-1.6, 1.6]) {
    const guide = new THREE.Mesh(new THREE.PlaneGeometry(0.08, L), laneGuideMat);
    guide.rotation.x = -Math.PI / 2;
    guide.position.set(lx, 0.02, -L / 2);
    group.add(guide);
  }

  // Far-below checkered kitchen floor for grand miniature scale!
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.cafeFloor,
    normalMap: tileClone(pbrB.stone.normalMap, 18, 64),
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: tileClone(pbrB.stone.roughnessMap, 18, 64),
    roughness: 0.62,
    metalness: 0.04,
    envMapIntensity: 0.72,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, L + 220), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -16, -L / 2);
  group.add(floor);

  // Cream subway tile backsplash wall behind right side + airy sunlit left side
  const tileMat = new THREE.MeshPhysicalMaterial({
    map: textures.subwayTile,
    normalMap: tileClone(pbrB.ceramic.normalMap, 16, 4),
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: tileClone(pbrB.ceramic.roughnessMap, 16, 4),
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.0,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(3, 52, L + 180), tileMat);
  backWall.position.set(22, 12, -L / 2);
  group.add(backWall);

  // Giant background kitchen silhouette props (toasters, jars, milk cartons, mugs, shelves)
  buildKitchenScenery(group, L, textures);

  // Shared obstacle materials with distinct physical PBR surface responses
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe2ea,
    map: pbrB.metalBrushed.map,
    normalMap: pbrB.metalBrushed.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: pbrB.metalBrushed.roughnessMap,
    aoMap: pbrB.metalBrushed.aoMap,
    aoMapIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.92,
    envMapIntensity: 1.45,
  });
  const ceramicRedMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6453a,
    map: pbrB.ceramic.map,
    normalMap: pbrB.ceramic.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: pbrB.ceramic.roughnessMap,
    roughness: 0.2,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.08,
  });
  const ceramicBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b78a8,
    map: pbrB.ceramic.map,
    normalMap: pbrB.ceramic.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: pbrB.ceramic.roughnessMap,
    roughness: 0.2,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.08,
  });
  const ceramicCreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7eedc,
    map: pbrB.ceramic.map,
    normalMap: pbrB.ceramic.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    roughnessMap: pbrB.ceramic.roughnessMap,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.05,
  });
  const tomatoMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc3226,
    map: pbrB.organic.map,
    normalMap: pbrB.organic.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: pbrB.organic.roughnessMap,
    roughness: 0.26,
    metalness: 0.02,
    clearcoat: 0.62,
    clearcoatRoughness: 0.22,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x3f8f34,
    map: pbrB.organic.map,
    normalMap: pbrB.organic.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: pbrB.organic.roughnessMap,
    roughness: 0.72,
  });
  const cheeseRollerMat = new THREE.MeshPhysicalMaterial({
    color: 0xf9c333,
    map: textures.cheeseSkin,
    normalMap: pbrB.cheese.normalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughnessMap: pbrB.cheese.roughnessMap,
    aoMap: pbrB.cheese.aoMap,
    aoMapIntensity: 0.42,
    roughness: 0.5,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x6b3f20,
    map: pbrB.woodDark.map,
    normalMap: pbrB.woodDark.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: pbrB.woodDark.roughnessMap,
    aoMap: pbrB.woodDark.aoMap,
    aoMapIntensity: 0.42,
    roughness: 0.58,
  });
  const woodLightMat = new THREE.MeshStandardMaterial({
    color: 0xd8a86a,
    map: pbrB.wood.map,
    normalMap: pbrB.wood.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: pbrB.wood.roughnessMap,
    aoMap: pbrB.wood.aoMap,
    aoMapIntensity: 0.38,
    roughness: 0.58,
  });
  const springCoilMat = new THREE.MeshStandardMaterial({
    color: 0x45c48c,
    map: pbrB.metalBrushed.map,
    normalMap: pbrB.metalBrushed.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: pbrB.metalBrushed.roughnessMap,
    roughness: 0.3,
    metalness: 0.72,
    envMapIntensity: 1.25,
  });
  const springTopMat = new THREE.MeshStandardMaterial({
    color: 0xffd02e,
    roughness: 0.3,
    metalness: 0.25,
    emissive: 0x5c3e00,
    emissiveIntensity: 0.25,
  });

  // Shared DoubleSide steel material for concave hollow spoon bowls
  const spoonBowlMat = steelMat.clone();
  spoonBowlMat.side = THREE.DoubleSide;

  // Shared coffee liquid surface material
  const coffeeSurfaceMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2011,
    roughness: 0.08,
    metalness: 0.02,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
  });

  // Helper factories for all 10 kitchen gimmicks
  const addCup = (lane: number, z: number, colorIdx: number) => {
    const cupGroup = new THREE.Group();
    const mat = colorIdx % 2 === 0 ? ceramicRedMat : ceramicBlueMat;
    const body = new THREE.Mesh(createLatheMugGeometry(1.18, 1.04, 3.1, 0.12, 32), mat);
    body.castShadow = true;
    body.receiveShadow = true;
    cupGroup.add(body);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.045, 10, 32), ceramicCreamMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 3.07;
    cupGroup.add(rim);

    const coffee = new THREE.Mesh(new THREE.CircleGeometry(1.04, 28), coffeeSurfaceMat);
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 2.82;
    cupGroup.add(coffee);

    const handle = new THREE.Mesh(createMugHandleGeometry(1.55, 0.74, 0.155), mat);
    handle.position.set(1.02, 1.55, 0);
    handle.castShadow = true;
    cupGroup.add(handle);

    const x = COURSE_CONFIG.laneX[lane];
    cupGroup.position.set(x, 0, z);
    group.add(cupGroup);

    obstacles.push({
      id: `cup_${z}_${lane}`,
      kind: 'cup',
      mesh: cupGroup,
      baseX: x,
      baseY: 1.55,
      baseZ: z,
      currentX: x,
      currentY: 1.55,
      currentZ: z,
      halfW: 1.15,
      halfH: 1.55,
      halfD: 1.15,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addSpoon = (lane: number, z: number) => {
    const spoonGroup = new THREE.Group();
    const handle = new THREE.Mesh(createSpoonHandleGeometry(5.1), steelMat);
    handle.position.set(0, 0.85, 0);
    handle.rotation.x = 0.25;
    handle.castShadow = true;
    spoonGroup.add(handle);

    const bowl = new THREE.Mesh(createHollowSpoonBowlGeometry(1.48, 1.05, 0.28), spoonBowlMat);
    bowl.position.set(0, 0.44, 2.3);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    spoonGroup.add(bowl);

    // Side stand blocks with chamfered collars so the spoon reads clearly as a jumpable barrier
    const blockGeo = createChamferedCylinderGeometry(0.22, 1.1, 0.04, 18);
    const blockL = new THREE.Mesh(blockGeo, woodDarkMat);
    blockL.position.set(-1.3, 0.55, 0);
    blockL.castShadow = true;
    const blockR = blockL.clone();
    blockR.position.x = 1.3;
    spoonGroup.add(blockL, blockR);

    const baseFootGeo = createChamferedCylinderGeometry(0.32, 0.12, 0.03, 18);
    const footL = new THREE.Mesh(baseFootGeo, woodDarkMat);
    footL.position.set(-1.3, 0.06, 0);
    const footR = footL.clone();
    footR.position.x = 1.3;
    spoonGroup.add(footL, footR);

    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.8, 18), steelMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, 0.88, 0);
    crossBar.castShadow = true;
    spoonGroup.add(crossBar);

    const collarGeo = createChamferedCylinderGeometry(0.23, 0.14, 0.03, 18);
    const collarL = new THREE.Mesh(collarGeo, trimMat);
    collarL.rotation.z = Math.PI / 2;
    collarL.position.set(-1.12, 0.88, 0);
    const collarR = collarL.clone();
    collarR.position.x = 1.12;
    spoonGroup.add(collarL, collarR);

    const x = COURSE_CONFIG.laneX[lane];
    spoonGroup.position.set(x, 0, z);
    group.add(spoonGroup);

    obstacles.push({
      id: `spoon_${z}_${lane}`,
      kind: 'spoon',
      mesh: spoonGroup,
      baseX: x,
      baseY: 0.55,
      baseZ: z,
      currentX: x,
      currentY: 0.55,
      currentZ: z,
      halfW: 1.35,
      halfH: 0.62,
      halfD: 0.65,
      phaseOffset: z * 0.1,
      speed: 1.5,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addTomato = (z: number, phaseOffset: number, speed = 1.45) => {
    const tomGroup = new THREE.Group();
    const body = new THREE.Mesh(createOrganicTomatoGeometry(1.18, 32, 22), tomatoMat);
    body.castShadow = true;
    body.receiveShadow = true;
    tomGroup.add(body);

    const calyx = createSculptedCalyxGroup(1.05, stemMat);
    calyx.position.y = 0.92;
    calyx.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    tomGroup.add(calyx);

    tomGroup.position.set(0, 1.04, z);
    group.add(tomGroup);

    obstacles.push({
      id: `tomato_${z}`,
      kind: 'tomato',
      mesh: tomGroup,
      baseX: 0,
      baseY: 1.04,
      baseZ: z,
      currentX: 0,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.08,
      halfH: 1.02,
      halfD: 1.05,
      phaseOffset,
      speed,
      amplitude: 3.4,
      direction: 1,
      isSolid: true,
    });
  };

  const addCheeseRoller = (z: number, phaseOffset: number) => {
    const rollerGroup = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.82;
    rollerGroup.add(rotor);

    const wheel = new THREE.Mesh(
      createChamferedCylinderGeometry(0.82, 3.6, 0.09, 36),
      cheeseRollerMat,
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.castShadow = true;
    wheel.receiveShadow = true;
    rotor.add(wheel);

    const ferruleGeo = createChamferedCylinderGeometry(0.32, 0.14, 0.025, 20);
    const gripGeo = createTurnedHandleGeometry(0.95, 0.28, 20);
    for (const side of [-1, 1] as const) {
      const ferrule = new THREE.Mesh(ferruleGeo, trimMat);
      ferrule.rotation.z = Math.PI / 2;
      ferrule.position.x = side * 1.82;
      rotor.add(ferrule);

      const grip = new THREE.Mesh(gripGeo, woodDarkMat);
      grip.rotation.z = side * (-Math.PI / 2);
      grip.position.x = side * 2.24;
      grip.castShadow = true;
      rotor.add(grip);
    }

    rollerGroup.position.set(0, 0, z);
    group.add(rollerGroup);

    obstacles.push({
      id: `roller_${z}`,
      kind: 'cheeseRoller',
      mesh: rollerGroup,
      baseX: 0,
      baseY: 0.82,
      baseZ: z,
      currentX: 0,
      currentY: 0.82,
      currentZ: z,
      halfW: 1.9,
      halfH: 0.82,
      halfD: 0.78,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addHammer = (z: number, phaseOffset: number) => {
    const frame = new THREE.Group();
    frame.position.set(0, 0, z);

    // Overhead kitchen gantry bar with chamfered flanges and beveled mallet
    const postGeo = new THREE.CylinderGeometry(0.24, 0.28, 6.2, 18);
    const postL = new THREE.Mesh(postGeo, steelMat);
    postL.position.set(-5.3, 3.1, 0);
    postL.castShadow = true;
    const postR = postL.clone();
    postR.position.x = 5.3;
    const flangeGeo = createChamferedCylinderGeometry(0.46, 0.16, 0.04, 20);
    const flangeL = new THREE.Mesh(flangeGeo, steelMat);
    flangeL.position.set(-5.3, 0.08, 0);
    const flangeR = flangeL.clone();
    flangeR.position.x = 5.3;
    const beam = new THREE.Mesh(createBeveledBoxGeometry(11.4, 0.45, 0.55, 0.09, 3), steelMat);
    beam.position.set(0, 6.0, 0);
    beam.castShadow = true;
    frame.add(postL, postR, flangeL, flangeR, beam);

    // Swinging mallet pivot with steel clevis axle
    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 20), trimMat);
    axle.rotation.x = Math.PI / 2;
    pivot.add(axle);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 16), woodLightMat);
    shaft.position.set(0, -2.2, 0);
    shaft.castShadow = true;
    pivot.add(shaft);

    const malletHead = new THREE.Mesh(
      createBeveledBoxGeometry(2.15, 1.35, 1.35, 0.14, 3),
      woodDarkMat,
    );
    malletHead.position.set(0, -4.45, 0);
    malletHead.castShadow = true;
    pivot.add(malletHead);

    const capGeo = createBeveledBoxGeometry(0.18, 1.42, 1.42, 0.05, 2);
    const metalCapL = new THREE.Mesh(capGeo, steelMat);
    metalCapL.position.set(-1.08, -4.45, 0);
    metalCapL.castShadow = true;
    const metalCapR = metalCapL.clone();
    metalCapR.position.x = 1.08;
    pivot.add(metalCapL, metalCapR);

    group.add(frame);

    obstacles.push({
      id: `hammer_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: 0,
      baseY: 0,
      baseZ: z,
      currentX: 0,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.2,
      halfH: 1.1,
      halfD: 0.9,
      phaseOffset,
      speed: 1.75,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addConveyor = (lane: number, z: number, length = 18) => {
    const beltMat = new THREE.MeshStandardMaterial({
      map: textures.conveyorOutbound,
      roughness: 0.52,
      metalness: 0.12,
    });
    const belt = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, length), beltMat);
    const x = COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `conveyor_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.48,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addCheeseRiverAndPlatforms = (z: number, length = 22) => {
    const riverMat = new THREE.MeshStandardMaterial({
      map: textures.cheeseRiver.clone(),
      roughness: 0.25,
      metalness: 0.04,
      emissive: 0x7d4400,
      emissiveIntensity: 0.28,
    });
    if (riverMat.map) riverMat.map.needsUpdate = true;
    const river = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.18, length), riverMat);
    river.position.set(0, 0.06, z);
    river.receiveShadow = true;
    group.add(river);

    obstacles.push({
      id: `cheeseRiver_${z}`,
      kind: 'cheeseRiver',
      mesh: river,
      baseX: 0,
      baseY: 0.06,
      baseZ: z,
      currentX: 0,
      currentY: 0.06,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: riverMat,
    });

    // Safe elevated cutting-board stepping platforms across the molten cheese!
    const boardMat = new THREE.MeshStandardMaterial({
      map: textures.cuttingBoard,
      roughness: 0.65,
    });
    const lanePattern = [0, 2, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = COURSE_CONFIG.laneX[pLane];
      const plat = new THREE.Mesh(createBeveledBoxGeometry(2.85, 0.38, 5.2, 0.12, 3), boardMat);
      plat.position.set(px, 0.68, pz);
      plat.castShadow = true;
      plat.receiveShadow = true;
      group.add(plat);

      obstacles.push({
        id: `platform_${z}_${i}`,
        kind: 'platform',
        mesh: plat,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addSpringPad = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const baseRing = new THREE.Mesh(
      createChamferedCylinderGeometry(1.06, 0.08, 0.025, 28),
      steelMat,
    );
    baseRing.position.y = 0.04;
    padGroup.add(baseRing);

    const coil = new THREE.Mesh(createHelixSpringGeometry(0.76, 0.36, 3.2, 0.08), springCoilMat);
    coil.position.y = 0.04;
    coil.castShadow = true;
    padGroup.add(coil);

    const topPlate = new THREE.Mesh(
      createChamferedCylinderGeometry(1.18, 0.16, 0.05, 32),
      springTopMat,
    );
    topPlate.position.y = 0.38;
    topPlate.castShadow = true;
    padGroup.add(topPlate);

    const x = COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.25,
      halfH: 0.4,
      halfD: 1.25,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [topPlate],
    });
  };

  const addFan = (z: number, side: -1 | 1) => {
    const fanGroup = new THREE.Group();
    const housingRim = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.28, 14, 32), steelMat);
    housingRim.rotation.y = Math.PI / 2;
    housingRim.position.set(side * 6.0, 2.0, 0);
    housingRim.castShadow = true;
    fanGroup.add(housingRim);

    const housingBack = new THREE.Mesh(
      createChamferedCylinderGeometry(1.9, 0.55, 0.06, 28),
      steelMat,
    );
    housingBack.rotation.z = Math.PI / 2;
    housingBack.position.set(side * 6.42, 2.0, 0);
    housingBack.castShadow = true;
    fanGroup.add(housingBack);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.75, 2.0, 0);
    fanGroup.add(rotor);

    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), trimMat);
    hub.scale.set(0.75, 1, 1);
    rotor.add(hub);

    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.28, metalness: 0.35 });
    const bladeGeo = createBeveledBoxGeometry(0.11, 1.55, 0.48, 0.04, 2);
    for (let b = 0; b < 4; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.x = (b * Math.PI) / 2;
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.y = 0.82;
      blade.rotation.y = 0.24;
      blade.castShadow = true;
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }

    // Wind streak indicators blowing across the track
    const streaks: THREE.Object3D[] = [];
    const windMat = new THREE.MeshBasicMaterial({
      color: 0xe6f8ff,
      transparent: true,
      opacity: 0.55,
    });
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.14), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(0, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: 0,
      baseY: 1.5,
      baseZ: z,
      currentX: 0,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1, // Blows inward from the side wall
      isSolid: false,
      rotor,
      extraParts: streaks,
    });
  };

  // Curated pacing along ~960 units (approx. 60 seconds outbound & 60 seconds return!)
  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 44)) {
    const pattern = segment % 7;
    switch (pattern) {
      case 0:
        // Friendly opening: single cup + spoon jump + conveyor boost
        addCup(segment % 3, zCursor, segment);
        addSpoon((segment + 1) % 3, zCursor - 18);
        addConveyor((segment + 2) % 3, zCursor - 38, 18);
        zCursor -= 62;
        break;
      case 1:
        // Rolling Tomato crossing + Spring joy pad
        addTomato(zCursor, segment * 1.3, 1.45);
        addSpringPad(segment % 3, zCursor - 22);
        addCup((segment + 1) % 3, zCursor - 40, segment + 1);
        zCursor -= 60;
        break;
      case 2:
        // Cheese River with Cutting-Board stepping platforms
        addCheeseRiverAndPlatforms(zCursor - 10, 24);
        addSpringPad(1, zCursor + 4);
        zCursor -= 54;
        break;
      case 3:
        // Giant Kitchen Hammer gauntlet + double cups
        addHammer(zCursor, segment * 0.8);
        addCup(0, zCursor - 24, segment);
        addCup(2, zCursor - 24, segment + 1);
        addSpoon(1, zCursor - 40);
        zCursor -= 60;
        break;
      case 4:
        // Exhaust Fan crosswind + rolling cheese pin
        addFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addCheeseRoller(zCursor - 28, segment * 1.1);
        zCursor -= 56;
        break;
      case 5:
        // Speed Conveyor + Tomato + Spring combo
        addConveyor(1, zCursor, 20);
        addTomato(zCursor - 24, segment * 0.9, 1.65);
        addSpringPad(2, zCursor - 40);
        zCursor -= 58;
        break;
      default:
        // Climax combo: Hammer + Cheese River + Cup slalom
        addCheeseRoller(zCursor, segment * 0.7);
        addHammer(zCursor - 22, segment * 1.5);
        addCup((segment + 2) % 3, zCursor - 42, segment);
        addSpoon(segment % 3, zCursor - 42);
        zCursor -= 64;
        break;
    }
    segment += 1;
  }

  // Add Speed Boost Pads (reverse into slow traps on return!) & Mini Turbo Cheeses to Stage 3!
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: 0xffa014,
    emissiveMap: boostTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSkin,
    color: 0xffd540,
    emissive: 0xff9800,
    emissiveIntensity: 0.22,
    roughness: 0.42,
  });
  for (let bz = -85; bz > -(L - 60); bz -= 110) {
    const lane = Math.abs(Math.floor(bz / 110)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(
      group,
      obstacles,
      boostMat,
      COURSE_CONFIG.laneX[lane],
      bz,
      1.15,
      2.6,
      `classic_boost_${bz}`,
    );
    addTurboCheesePickup(
      group,
      obstacles,
      turboCheeseMat,
      COURSE_CONFIG.laneX[otherLane],
      bz - 36,
      `classic_tcheese_${bz}`,
      Math.abs(bz) * 0.05,
    );
  }

  const startArch = createStartArch(textures);
  startArch.position.set(0, 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(180);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'classic',
    courseLength: COURSE_CONFIG.length,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth: COURSE_CONFIG.wallHalfWidth,
    getCenterX: () => 0,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      boostMat.dispose();
    },
  };
}

/**
 * Builds Stage 5: 屋根裏 (Attic) — a richly atmospheric procedural winding timber attic course!
 * Features:
 * - Sweeping S-curved aged plank runway over dark subfloor joists
 * - Giant A-frame cedar rafters, sloped roof panels, golden dormer sunbeams & Edison bulbs
 * - Huge lacy translucent cobwebs draped in rafter corners & swirling golden dust motes
 * - Attic-themed gimmicks: sticky floor spiderwebs (slow zone + plank stepping stones),
 *   rolling dust bunnies, spinning wooden thread spools, swinging brass lantern pendulums,
 *   dusty cardboard boxes, antique book hurdles, mattress spring coils, gable exhaust vents,
 *   conveyor strips (same arrow orientation on return!), speed boost pads & turbo mini-cheeses!
 */
function buildProceduralAttic(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 14.0 + Math.sin(t * Math.PI * 6.0) * 2.8;
  };

  const trackDisposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    trackDisposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackDisposables.push(m);
    return m;
  };

  // Helper to build a smooth curved horizontal ribbon along getCenterX(z)
  const buildCurvedRibbon = (
    zStart: number,
    zEnd: number,
    steps: number,
    halfWidth: number,
    yTop: number,
    offsetX: number,
    uTile: number,
    vTile: number,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const z = zStart + (zEnd - zStart) * f;
      const cx = getCenterX(z) + offsetX;
      positions.push(cx - halfWidth, yTop, z, cx + halfWidth, yTop, z);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, f * vTile, uTile, f * vTile);
      if (i < steps) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return trackGeom(geo);
  };

  // Helper to build a raised curved timber curb along one side of the runway
  const buildCurvedRail = (side: -1 | 1): THREE.Mesh => {
    const pts: THREE.Vector3[] = [];
    const railXOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railXOff, 0.28, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = trackGeom(new THREE.TubeGeometry(curve, 120, 0.36, 8, false));
    const mesh = new THREE.Mesh(tube, beamDarkMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Materials
  const floorPlankMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.atticWood,
      bumpMap: textures.woodBump,
      bumpScale: 0.06,
      roughness: 0.84,
      metalness: 0.03,
    }),
  );
  const beamDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const roofPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b3626,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const laneChalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xefe2c6,
      roughness: 0.95,
      transparent: true,
      opacity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const cobwebMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.cobweb,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const sunbeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe09c,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const boxMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa47b50, roughness: 0.86 }));
  const tapeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9c293, roughness: 0.65 }));
  const suitcaseRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c3329, roughness: 0.68 }));
  const suitcaseTanMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f6236, roughness: 0.72 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc99c47, roughness: 0.28, metalness: 0.82 }));
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.42, metalness: 0.78 }));
  const twineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdac8a6, roughness: 0.9 }));
  const woodSpoolMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7d512f, roughness: 0.76 }));
  const bookBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f536f, roughness: 0.72 }));
  const bookBurgundyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f2d36, roughness: 0.74 }));
  const pageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.88 }));
  const velvetRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb63532, roughness: 0.78 }));
  const bulbGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe29a }));
  const bulbHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd175,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustBunnyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b8279, roughness: 0.96 }));
  const dustTuftMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa69d92, roughness: 0.98 }));
  const jarGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd8e8e0,
      roughness: 0.14,
      transparent: true,
      opacity: 0.48,
      clearcoat: 0.7,
    }),
  );
  const cobwebFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.atticWebMat,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );

  // 1. Curved Attic Plank Runway + solid underside deck + timber side curbs
  const runway = new THREE.Mesh(buildCurvedRibbon(18, -(L + 28), 140, halfTrackW, 0, 0, 1, 2.2), floorPlankMat);
  runway.receiveShadow = true;
  group.add(runway);

  // Solid underside shadow skirts along edges
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b1b11, roughness: 0.92, side: THREE.DoubleSide }),
  );
  for (const side of [-1, 1] as const) {
    const pos: number[] = [];
    const idx: number[] = [];
    const steps = 90;
    const xOff = side * halfTrackW;
    for (let i = 0; i <= steps; i++) {
      const z = 18 - (i / steps) * (L + 46);
      const cx = getCenterX(z) + xOff;
      pos.push(cx, 0, z, cx, -2.4, z);
      if (i < steps) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const skGeo = trackGeom(new THREE.BufferGeometry());
    skGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    skGeo.setIndex(idx);
    skGeo.computeVertexNormals();
    const sk = new THREE.Mesh(skGeo, skirtMat);
    group.add(sk);
  }

  // Subtle dusty lane guides
  for (const lx of [-1.7, 1.7]) {
    const guide = new THREE.Mesh(buildCurvedRibbon(0, -L, 120, 0.06, 0.025, lx, 1, 1), laneChalkMat);
    group.add(guide);
  }

  group.add(buildCurvedRail(-1), buildCurvedRail(1));

  // Subfloor void far below with exposed timber joists (InstancedMesh)
  const subfloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(180, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x241911, roughness: 0.96 })),
  );
  subfloor.rotation.x = -Math.PI / 2;
  subfloor.position.set(0, -12.5, -L / 2);
  group.add(subfloor);

  const joistGeo = trackGeom(new THREE.BoxGeometry(72, 1.6, 1.8));
  const joistCount = 46;
  const joists = new THREE.InstancedMesh(joistGeo, beamDarkMat, joistCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < joistCount; i++) {
    const z = 12 - i * 16.5;
    dummy.position.set(getCenterX(z), -11.4, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    joists.setMatrixAt(i, dummy.matrix);
  }
  joists.instanceMatrix.needsUpdate = true;
  joists.computeBoundingSphere();
  group.add(joists);

  // 2. Giant A-Frame Rafters, Sloped Roof Enclosure, Draped Cobwebs, Sunbeams & Edison Bulbs
  const rafterLegGeo = trackGeom(new THREE.BoxGeometry(1.5, 29.0, 1.5));
  const tieBeamGeo = trackGeom(new THREE.BoxGeometry(24.0, 1.25, 1.3));
  const ridgeGeo = trackGeom(new THREE.BoxGeometry(1.8, 1.8, 36));
  const roofSlopeGeo = trackGeom(new THREE.BoxGeometry(0.6, 29.5, 36));
  const cobwebGeo = trackGeom(new THREE.PlaneGeometry(10.5, 10.5));
  const sunbeamGeo = trackGeom(new THREE.PlaneGeometry(9.0, 34));
  const cordGeo = trackGeom(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 6));
  const bulbGeo = trackGeom(new THREE.SphereGeometry(0.55, 10, 10));
  const haloGeo = trackGeom(new THREE.SphereGeometry(1.9, 10, 10));

  for (let z = 6; z > -(L + 24); z -= 34) {
    const idx = Math.abs(Math.floor(z / 34));
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    // Exact A-frame rafters meeting cleanly at ridge (0, 20.6) from eaves (±17.5, -1.0)
    const slopeAngle = Math.atan2(17.5, 21.6); // ~0.681 rad
    for (const side of [-1, 1] as const) {
      const leg = new THREE.Mesh(rafterLegGeo, beamDarkMat);
      leg.position.set(side * 8.75, 9.8, 0);
      leg.rotation.z = side * slopeAngle;
      frame.add(leg);

      // Sloped attic roof sheathing flush outside the rafters
      const roof = new THREE.Mesh(roofSlopeGeo, roofPanelMat);
      roof.position.set(side * 9.55, 10.35, 0);
      roof.rotation.z = side * slopeAngle;
      frame.add(roof);
    }

    // High cross-beam & ridge beam
    const tie = new THREE.Mesh(tieBeamGeo, beamDarkMat);
    tie.position.set(0, 14.4, 0);
    frame.add(tie);

    const ridge = new THREE.Mesh(ridgeGeo, beamDarkMat);
    ridge.position.set(0, 20.6, 0);
    frame.add(ridge);

    // Draped translucent corner cobwebs hanging cleanly out of center sightline
    for (const side of [-1, 1] as const) {
      if ((idx + (side === 1 ? 1 : 0)) % 2 === 0 || idx % 3 === 0) {
        const web = new THREE.Mesh(cobwebGeo, cobwebMat);
        web.position.set(side * 7.8, 10.6, 0.8);
        web.scale.set(side === 1 ? -1 : 1, 1, 1);
        web.rotation.z = side * 0.14;
        frame.add(web);
      }
    }

    // Warm diagonal dormer sunbeam shafts every 2nd bay
    if (idx % 2 === 1) {
      const shaft = new THREE.Mesh(sunbeamGeo, sunbeamMat);
      shaft.position.set(idx % 4 === 1 ? -5.0 : 5.0, 9.5, 0);
      shaft.rotation.z = idx % 4 === 1 ? -0.45 : 0.45;
      shaft.rotation.y = 0.25;
      frame.add(shaft);
    }

    // Hanging glowing Edison lightbulb every 3rd bay
    if (idx % 3 === 1) {
      const bulbX = idx % 2 === 0 ? -4.2 : 4.2;
      const cord = new THREE.Mesh(cordGeo, ironMat);
      cord.position.set(bulbX, 11.8, 0);
      const bulb = new THREE.Mesh(bulbGeo, bulbGlowMat);
      bulb.position.set(bulbX, 8.4, 0);
      const halo = new THREE.Mesh(haloGeo, bulbHaloMat);
      halo.position.set(bulbX, 8.4, 0);
      frame.add(cord, bulb, halo);
    }

    group.add(frame);
  }

  // 3. Attic Flank Scenery (Cardboard boxes, vintage suitcases, crates, antique books)
  for (let z = -22; z > -L + 10; z -= 44) {
    const idx = Math.abs(Math.floor(z / 44));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 4.2 + (idx % 2) * 1.4);
      const prop = new THREE.Group();
      prop.position.set(sx, -0.4, z + (side * 8));
      prop.rotation.y = side * (0.18 + (idx % 3) * 0.12);

      if ((idx + (side === 1 ? 1 : 0)) % 3 === 0) {
        // Stacked dusty cardboard boxes with packing tape
        const b1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.4, 3.6, 4.4)), boxMat);
        b1.position.y = 1.8;
        const t1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.46, 0.35, 0.7)), tapeMat);
        t1.position.y = 3.45;
        const b2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.2, 2.5, 3.2)), boxMat);
        b2.position.set(0.3, 4.85, -0.2);
        b2.rotation.y = 0.28;
        prop.add(b1, t1, b2);
      } else if ((idx + (side === 1 ? 1 : 0)) % 3 === 1) {
        // Vintage leather suitcase stack with brass clasps
        const c1 = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(4.2, 1.8, 5.8)),
          idx % 2 === 0 ? suitcaseRedMat : suitcaseTanMat,
        );
        c1.position.y = 0.9;
        const strapL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.32, 1.88, 0.42)), brassMat);
        strapL.position.set(0, 0.9, -1.6);
        const strapR = strapL.clone();
        strapR.position.z = 1.6;
        const c2 = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(3.4, 1.4, 4.4)),
          idx % 2 === 0 ? suitcaseTanMat : suitcaseRedMat,
        );
        c2.position.set(0.2, 2.5, 0.2);
        c2.rotation.y = -0.22;
        prop.add(c1, strapL, strapR, c2);
      } else {
        // Giant antique book pile + cobweb accent
        const bk1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.0, 1.1, 5.2)), bookBlueMat);
        bk1.position.y = 0.55;
        const pg1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.75, 0.88, 4.9)), pageMat);
        pg1.position.set(0.16, 0.55, 0);
        const bk2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.4, 0.95, 4.6)), bookBurgundyMat);
        bk2.position.set(-0.2, 1.58, 0.15);
        bk2.rotation.y = 0.35;
        prop.add(bk1, pg1, bk2);
      }
      group.add(prop);
    }
  }

  // 4. Attic-Themed Interactive Gimmicks (hugging getCenterX(z)!)
  const addBoxOrJar = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Dusty taped cardboard box
      const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.2, 2.2, 2.2)), boxMat);
      body.position.y = 1.1;
      body.castShadow = true;
      body.receiveShadow = true;
      const tape = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.24, 0.25, 0.55)), tapeMat);
      tape.position.y = 2.15;
      const label = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.9, 0.65, 0.08)), pageMat);
      label.position.set(0, 1.2, 1.12);
      g.add(body, tape, label);
    } else {
      // Vintage dusty mason jar
      const jar = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 1.06, 2.75, 16)), jarGlassMat);
      jar.position.y = 1.38;
      jar.castShadow = true;
      const inner = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 1.4, 12)), twineMat);
      inner.position.y = 0.85;
      const lid = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.02, 1.02, 0.42, 16)), brassMat);
      lid.position.y = 2.86;
      lid.castShadow = true;
      g.add(jar, inner, lid);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `attic_box_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.2,
      baseZ: z,
      currentX: x,
      currentY: 1.2,
      currentZ: z,
      halfW: 1.12,
      halfH: 1.3,
      halfD: 1.12,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBookHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const coverMat = colorIdx % 2 === 0 ? bookBlueMat : bookBurgundyMat;
    const book = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.72, 1.15)), coverMat);
    book.position.y = 0.48;
    book.castShadow = true;
    const pages = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.58, 0.56, 1.0)), pageMat);
    pages.position.set(0, 0.48, 0.12);
    const propL = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.18, 0.2, 0.32, 8)), brassMat);
    propL.position.set(-1.1, 0.16, 0);
    const propR = propL.clone();
    propR.position.x = 1.1;
    g.add(book, pages, propL, propR);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `attic_book_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.45,
      baseZ: z,
      currentX: x,
      currentY: 0.45,
      currentZ: z,
      halfW: 1.34,
      halfH: 0.52,
      halfD: 0.58,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addDustBunny = (z: number, phaseOffset: number, speed = 1.4) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(1.06, 1)), dustBunnyMat);
    core.castShadow = true;
    g.add(core);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tuft = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(0.46, 0)), dustTuftMat);
      tuft.position.set(Math.cos(a) * 0.78, Math.sin(i * 1.9) * 0.42, Math.sin(a) * 0.78);
      g.add(tuft);
    }
    const cx = getCenterX(z);
    g.position.set(cx, 1.0, z);
    group.add(g);

    obstacles.push({
      id: `attic_dust_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.0,
      baseZ: z,
      currentX: cx,
      currentY: 1.0,
      currentZ: z,
      halfW: 1.02,
      halfH: 0.96,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.3,
      direction: 1,
      isSolid: true,
    });
  };

  const addThreadSpool = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.88;
    holder.add(rotor);

    const thread = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.76, 0.76, 3.1, 18)), twineMat);
    thread.rotation.z = Math.PI / 2;
    thread.castShadow = true;
    rotor.add(thread);
    for (const side of [-1, 1] as const) {
      const flange = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.96, 0.96, 0.34, 18)), woodSpoolMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = side * 1.65;
      flange.castShadow = true;
      rotor.add(flange);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `attic_spool_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.88,
      baseZ: z,
      currentX: cx,
      currentY: 0.88,
      currentZ: z,
      halfW: 1.82,
      halfH: 0.88,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addLanternPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.55, 0.65)), beamDarkMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const chain = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 4.3, 8)), ironMat);
    chain.position.set(0, -2.15, 0);
    pivot.add(chain);

    const lanternBody = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 0.96, 1.45, 10)), brassMat);
    lanternBody.position.set(0, -4.45, 0);
    lanternBody.castShadow = true;
    pivot.add(lanternBody);

    const lanternGlow = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.72, 0.72, 0.85, 10)), bulbGlowMat);
    lanternGlow.position.set(0, -4.45, 0);
    pivot.add(lanternGlow);

    group.add(frame);

    obstacles.push({
      id: `attic_lantern_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addStickySpiderweb = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const webSlab = new THREE.Mesh(buildCurvedRibbon(z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1), cobwebFloorMat);
    webSlab.receiveShadow = true;
    group.add(webSlab);

    obstacles.push({
      id: `attic_web_${z}`,
      kind: 'cheeseRiver',
      mesh: webSlab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'クモの巣！',
    });

    // Safe elevated wooden plank stepping stones to hop over the sticky web!
    const lanePattern = [0, 2, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const plat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), woodSpoolMat);
      plat.position.set(px, 0.68, pz);
      plat.castShadow = true;
      plat.receiveShadow = true;
      group.add(plat);

      obstacles.push({
        id: `attic_plank_${z}_${i}`,
        kind: 'platform',
        mesh: plat,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addAtticConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.conveyorOutbound,
        roughness: 0.56,
        metalness: 0.12,
      }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `attic_conveyor_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addMattressSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const coil = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 1.04, 0.36, 14)), brassMat);
    coil.position.y = 0.18;
    padGroup.add(coil);

    const cushion = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.14, 0.2, 18)), velvetRedMat);
    cushion.position.y = 0.38;
    cushion.castShadow = true;
    padGroup.add(cushion);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `attic_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.22,
      halfH: 0.4,
      halfD: 1.22,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cushion],
    });
  };

  const addVentFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.85, 1.85, 0.88, 16)), ironMat);
    housing.rotation.z = Math.PI / 2;
    housing.position.set(side * 6.4, 2.0, 0);
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.0, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.6, 0.42)), brassMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.78;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.78;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf0e6d2, transparent: true, opacity: 0.42 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `attic_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '換気扇の風！',
    });
  };

  // Curated attic pacing along 720 units
  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addBoxOrJar(segment % 3, zCursor, segment);
        addBookHurdle((segment + 1) % 3, zCursor - 16, segment);
        addAtticConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addStickySpiderweb(zCursor - 10, 22);
        addMattressSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addDustBunny(zCursor, segment * 1.3, 1.45);
        addBoxOrJar((segment + 1) % 3, zCursor - 22, segment + 1);
        addMattressSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addLanternPendulum(zCursor, segment * 0.85);
        addBookHurdle(0, zCursor - 22, segment);
        addBookHurdle(2, zCursor - 22, segment + 1);
        zCursor -= 50;
        break;
      case 4:
        addVentFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addThreadSpool(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addThreadSpool(zCursor, segment * 0.7);
        addStickySpiderweb(zCursor - 24, 20);
        addBoxOrJar((segment + 2) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  // Speed Boost Pads (gold outbound → red slow trap return, same -Z direction!) & Turbo Cheeses
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 102) {
    const lane = Math.abs(Math.floor(bz / 102)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(
      group,
      obstacles,
      boostMat,
      getCenterX(bz) + COURSE_CONFIG.laneX[lane],
      bz,
      1.12,
      2.55,
      `attic_boost_${bz}`,
    );
    addTurboCheesePickup(
      group,
      obstacles,
      turboCheeseMat,
      getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane],
      bz - 34,
      `attic_tcheese_${bz}`,
      Math.abs(bz) * 0.05,
    );
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(260, L + 20, 44);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'attic',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of trackDisposables) d.dispose();
    },
  };
}

/** Shared curved horizontal ribbon geometry with upward (+Y) face winding */
function createCurvedRibbonGeometry(
  getCenterX: (z: number) => number,
  zStart: number,
  zEnd: number,
  steps: number,
  halfWidth: number,
  yTop: number,
  offsetX: number,
  uTile: number,
  vTile: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const z = zStart + (zEnd - zStart) * f;
    const cx = getCenterX(z) + offsetX;
    positions.push(cx - halfWidth, yTop, z, cx + halfWidth, yTop, z);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, f * vTile, uTile, f * vTile);
    if (i < steps) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds Stage 6: 子ども部屋 (Kids' Room)
 * Bright, joyful pastel bedroom filled with giant wooden blocks, crayon boxes,
 * bunting flags, bouncy balls, spilled slime puddles, pinwheel fans & plush toy scenery!
 */
function buildProceduralKids(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 700;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.5) * 11.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const playmatMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kidsMat,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  const railBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5caae8, roughness: 0.48 }));
  const wallCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfff3df, roughness: 0.85 }));
  const wallSkyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8fd0f5, roughness: 0.82 }));
  const carpetMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xead4ba, roughness: 0.94 }));
  const cloudMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
  const slimeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kidsSlime,
      roughness: 0.16,
      metalness: 0.04,
      emissive: 0x388e99,
      emissiveIntensity: 0.2,
    }),
  );
  const woodBlockMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xef5a5a, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4ca6e8, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x55c47f, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb07ee8, roughness: 0.46 })),
  ];
  const naturalWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6c391, roughness: 0.56 }));
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 }));
  const stringMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4e3d0, roughness: 0.8 }));
  const starGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd54a,
      emissive: 0xd98a00,
      emissiveIntensity: 0.24,
      roughness: 0.3,
      metalness: 0.35,
    }),
  );
  const bounceTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3fd0c9,
      emissive: 0x16807c,
      emissiveIntensity: 0.25,
      roughness: 0.32,
    }),
  );
  const teddyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb97b4c, roughness: 0.92 }));
  const snoutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeed4b5, roughness: 0.88 }));
  const darkEyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x261d19, roughness: 0.3 }));

  // 1. Curved Pastel Playmat Track & Blue Foam Side Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    playmatMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.28, z));
    }
    const tube = trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.36, 8, false));
    const rail = new THREE.Mesh(tube, side === -1 ? railBlueMat : woodBlockMats[0]);
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
  }

  // Bedroom carpet below + sunlit pastel side walls with floating cloud decals
  const carpet = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(180, L + 180)), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, -10.5, -L / 2);
  group.add(carpet);

  for (const side of [-1, 1] as const) {
    const wallLower = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.5, 16, L + 140)), wallCreamMat);
    wallLower.position.set(side * 34, 4, -L / 2);
    group.add(wallLower);
    const wallUpper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.4, 24, L + 140)), wallSkyMat);
    wallUpper.position.set(side * 34, 24, -L / 2);
    group.add(wallUpper);
  }

  // 2. Overhead Colorful Pennant Bunting Strings + Cloud Wall Decals
  const flagGeo = trackGeom(new THREE.ConeGeometry(0.95, 1.8, 3));
  const cloudPuffGeo = trackGeom(new THREE.SphereGeometry(2.2, 10, 8));
  for (let z = -10; z > -L; z -= 42) {
    const idx = Math.abs(Math.floor(z / 42));
    const cx = getCenterX(z);
    const arch = new THREE.Group();
    arch.position.set(cx, 0, z);

    // Gently drooping garland string across the track high overhead
    const ropePts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const f = s / 10;
      const x = -18 + f * 36;
      const sag = Math.sin(f * Math.PI) * 3.2;
      ropePts.push(new THREE.Vector3(x, 14.5 - sag, 0));
    }
    const ropeCurve = new THREE.CatmullRomCurve3(ropePts);
    const rope = new THREE.Mesh(trackGeom(new THREE.TubeGeometry(ropeCurve, 16, 0.08, 6, false)), stringMat);
    arch.add(rope);

    for (let k = 1; k <= 9; k++) {
      const p = ropeCurve.getPoint(k / 10);
      const flag = new THREE.Mesh(flagGeo, woodBlockMats[(idx + k) % woodBlockMats.length]);
      flag.position.set(p.x, p.y - 0.85, p.z);
      flag.rotation.z = Math.PI;
      arch.add(flag);
    }
    group.add(arch);

    // Soft puffy cloud cutouts on the pastel walls
    for (const side of [-1, 1] as const) {
      if ((idx + (side === 1 ? 1 : 0)) % 2 === 0) {
        const cloud = new THREE.Group();
        cloud.position.set(side * 32.3, 18 + (idx % 3) * 2.5, z + side * 6);
        const p1 = new THREE.Mesh(cloudPuffGeo, cloudMat);
        const p2 = new THREE.Mesh(cloudPuffGeo, cloudMat);
        p2.position.set(0, -0.6, 2.2);
        p2.scale.setScalar(0.8);
        const p3 = new THREE.Mesh(cloudPuffGeo, cloudMat);
        p3.position.set(0, -0.4, -2.1);
        p3.scale.setScalar(0.85);
        cloud.add(p1, p2, p3);
        group.add(cloud);
      }
    }
  }

  // 3. Giant Flanking Bedroom Toy Scenery (Blocks, Crayon Boxes, Teddy Bear, Picture Books)
  for (let z = -26; z > -L + 16; z -= 48) {
    const idx = Math.abs(Math.floor(z / 48));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 4.4 + (idx % 2) * 1.4);
      const prop = new THREE.Group();
      prop.position.set(sx, -0.2, z + side * 6);
      prop.rotation.y = side * (0.2 + (idx % 3) * 0.14);

      if ((idx + (side === 1 ? 1 : 0)) % 3 === 0) {
        // Giant wooden alphabet block pyramid
        const b1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.8, 3.8, 3.8)), woodBlockMats[idx % 5]);
        b1.position.y = 1.9;
        const b2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.0, 3.0, 3.0)), woodBlockMats[(idx + 2) % 5]);
        b2.position.set(0.3, 5.3, -0.2);
        b2.rotation.y = 0.42;
        const b3 = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(2.1, 3.0, 4)), woodBlockMats[(idx + 4) % 5]);
        b3.position.set(0.3, 8.3, -0.2);
        prop.add(b1, b2, b3);
      } else if ((idx + (side === 1 ? 1 : 0)) % 3 === 1) {
        // Giant open crayon box with colorful tips sticking out
        const holder = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.4, 3.8, 3.2)), woodBlockMats[2]);
        holder.position.y = 1.9;
        prop.add(holder);
        for (let c = 0; c < 4; c++) {
          const cray = new THREE.Group();
          cray.position.set(-1.35 + c * 0.9, 4.4 + (c % 2) * 0.5, (c % 2 - 0.5) * 0.6);
          const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.38, 0.38, 3.6, 10)), woodBlockMats[(c + idx) % 5]);
          const tip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.38, 1.1, 10)), woodBlockMats[(c + idx) % 5]);
          tip.position.y = 2.35;
          cray.add(shaft, tip);
          prop.add(cray);
        }
      } else {
        // Cute giant sitting plush teddy bear silhouette
        const body = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(2.4, 14, 12)), teddyMat);
        body.scale.set(1.0, 1.15, 0.95);
        body.position.y = 2.5;
        const head = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.7, 14, 12)), teddyMat);
        head.position.y = 5.4;
        const snout = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.65, 10, 8)), snoutMat);
        snout.position.set(0, 5.1, side === -1 ? 1.4 : -1.4);
        const earL = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.6, 10, 8)), teddyMat);
        earL.position.set(-1.3, 6.7, 0);
        const earR = earL.clone();
        earR.position.x = 1.3;
        const nose = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.22, 8, 8)), darkEyeMat);
        nose.position.set(0, 5.2, side === -1 ? 1.98 : -1.98);
        prop.add(body, head, snout, earL, earR, nose);
      }
      group.add(prop);
    }
  }

  // 4. Kids' Room Gimmicks
  const addToyTower = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const b1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.15, 1.5, 2.15)), woodBlockMats[colorIdx % 5]);
    b1.position.y = 0.75;
    b1.castShadow = true;
    const b2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.75, 1.35, 1.75)), woodBlockMats[(colorIdx + 2) % 5]);
    b2.position.y = 2.17;
    b2.rotation.y = 0.28;
    b2.castShadow = true;
    const cap = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(1.15, 1.1, 4)), whiteTrimMat);
    cap.position.y = 3.4;
    cap.rotation.y = Math.PI / 4;
    g.add(b1, b2, cap);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `kids_tower_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.1,
      halfH: 1.5,
      halfD: 1.1,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addCrayonHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const mat = woodBlockMats[colorIdx % 5];
    const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.36, 0.36, 2.2, 10)), mat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.y = 0.56;
    shaft.castShadow = true;
    const tip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.36, 0.72, 10)), mat);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(1.46, 0.56, 0);
    const band = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.39, 0.39, 0.32, 10)), darkEyeMat);
    band.rotation.z = Math.PI / 2;
    band.position.set(-0.7, 0.56, 0);
    const baseL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.35, 0.42, 0.85)), naturalWoodMat);
    baseL.position.set(-0.85, 0.21, 0);
    const baseR = baseL.clone();
    baseR.position.x = 0.85;
    g.add(shaft, tip, band, baseL, baseR);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `kids_crayon_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.48,
      baseZ: z,
      currentX: x,
      currentY: 0.48,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.52,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBouncyBall = (z: number, phaseOffset: number, speed = 1.45, colorIdx = 0) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.06, 18, 14)),
      woodBlockMats[colorIdx % 5],
    );
    ball.castShadow = true;
    const stripe = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.95, 0.16, 8, 22)), whiteTrimMat);
    g.add(ball, stripe);

    const cx = getCenterX(z);
    g.position.set(cx, 1.02, z);
    group.add(g);

    obstacles.push({
      id: `kids_ball_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.02,
      baseZ: z,
      currentX: cx,
      currentY: 1.02,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.4,
      direction: 1,
      isSolid: true,
    });
  };

  const addToyRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const drum = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.8, 0.8, 3.2, 18)), woodBlockMats[0]);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    rotor.add(drum);
    for (const side of [-1, 1] as const) {
      const hub = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 16)), woodBlockMats[2]);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = side * 1.68;
      rotor.add(hub);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `kids_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.8,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addMobileStarPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.55, 0.6)), railBlueMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const cord = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.1, 0.1, 4.3, 8)), whiteTrimMat);
    cord.position.set(0, -2.15, 0);
    pivot.add(cord);

    const starA = new THREE.Mesh(trackGeom(new THREE.OctahedronGeometry(1.12, 0)), starGoldMat);
    starA.position.set(0, -4.45, 0);
    starA.castShadow = true;
    pivot.add(starA);

    group.add(frame);

    obstacles.push({
      id: `kids_star_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addSlimePuddle = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      slimeMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `kids_slime_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'ペタペタスライム！',
    });

    const lanePattern = [1, 0, 2];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const domino = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.4, 5.2)), whiteTrimMat);
      domino.position.set(px, 0.68, pz);
      domino.castShadow = true;
      domino.receiveShadow = true;
      group.add(domino);

      obstacles.push({
        id: `kids_domino_${z}_${i}`,
        kind: 'platform',
        mesh: domino,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.2,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addKidsConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.5, metalness: 0.12 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `kids_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addTrampoline = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), woodBlockMats[2]);
    base.position.y = 0.17;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.18, 0.2, 20)), bounceTopMat);
    top.position.y = 0.38;
    top.castShadow = true;
    padGroup.add(base, top);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `kids_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addPinwheelFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const post = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.28, 0.32, 3.6, 10)), naturalWoodMat);
    post.position.set(side * 6.3, 1.8, 0);
    fanGroup.add(post);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.2, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.75, 0.65)), woodBlockMats[b % 4]);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.85;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.85;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `kids_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '風車の風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addToyTower(segment % 3, zCursor, segment);
        addCrayonHurdle((segment + 1) % 3, zCursor - 16, segment + 1);
        addKidsConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addSlimePuddle(zCursor - 10, 22);
        addTrampoline(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addBouncyBall(zCursor, segment * 1.3, 1.48, segment);
        addToyTower((segment + 2) % 3, zCursor - 22, segment + 3);
        addTrampoline(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addMobileStarPendulum(zCursor, segment * 0.85);
        addCrayonHurdle(0, zCursor - 22, segment);
        addCrayonHurdle(2, zCursor - 22, segment + 2);
        zCursor -= 50;
        break;
      case 4:
        addPinwheelFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addToyRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addToyRoller(zCursor, segment * 0.7);
        addSlimePuddle(zCursor - 24, 20);
        addToyTower((segment + 1) % 3, zCursor - 44, segment + 4);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `kids_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `kids_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(140, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'kids',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 7: 物置 (Storage Room / Shed)
 * Industrial concrete aisle flanked by towering steel racks packed with plastic totes,
 * red toolboxes, paint cans, spare rubber tires, oil slick puddles & caged overhead tube lights!
 */
function buildProceduralStorage(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 740;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.5) * 9.5 + Math.sin(t * Math.PI * 5.0) * 2.2;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.storageConcrete,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.42, metalness: 0.78 }));
  const steelDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x353b40, roughness: 0.55, metalness: 0.68 }));
  const shedWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c545c, roughness: 0.72, metalness: 0.35 }));
  const hazardYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe3b124, roughness: 0.46, metalness: 0.14 }));
  const coneOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe86420, roughness: 0.42 }));
  const toteBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d6491, roughness: 0.48 }));
  const toteGrayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f777f, roughness: 0.55 }));
  const toolboxRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.36, metalness: 0.38 }));
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.88 }));
  const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbac3cc, roughness: 0.25, metalness: 0.88 }));
  const palletMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x99744d, roughness: 0.82 }));
  const tubeLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xeaf6ff }));
  const lampGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd570 }));
  const oilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.storageOil,
      roughness: 0.12,
      metalness: 0.42,
    }),
  );

  // 1. Curved Concrete Aisle + Steel Hazard Curbs
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    concreteMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.24, z));
    }
    const tube = trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.32, 8, false));
    const curb = new THREE.Mesh(tube, side === -1 ? hazardYellowMat : steelDarkMat);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Corrugated steel shed walls & dark subfloor
  const subfloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(160, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.92 })),
  );
  subfloor.rotation.x = -Math.PI / 2;
  subfloor.position.set(0, -1.6, -L / 2);
  group.add(subfloor);

  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.5, 30, L + 140)), shedWallMat);
    wall.position.set(side * 30, 13, -L / 2);
    group.add(wall);
  }

  // 2. Overhead Steel Roof Trusses + Industrial Fluorescent Tube Lights
  const trussGeo = trackGeom(new THREE.BoxGeometry(46, 1.35, 1.1));
  const postGeo = trackGeom(new THREE.BoxGeometry(1.1, 22, 1.1));
  const lightBarGeo = trackGeom(new THREE.BoxGeometry(9.5, 0.38, 0.95));
  for (let z = 4; z > -(L + 24); z -= 38) {
    const cx = getCenterX(z);
    const gantry = new THREE.Group();
    gantry.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trussGeo, steelDarkMat);
    beam.position.set(0, 16.5, 0);
    gantry.add(beam);
    for (const side of [-1, 1] as const) {
      const col = new THREE.Mesh(postGeo, steelMat);
      col.position.set(side * 19.5, 7, 0);
      gantry.add(col);
    }
    const fixture = new THREE.Mesh(lightBarGeo, tubeLightMat);
    fixture.position.set(0, 15.65, 0);
    gantry.add(fixture);
    group.add(gantry);
  }

  // 3. Towering Heavy-Duty Steel Shelving Racks packed with totes, toolboxes & tires!
  for (let z = -22; z > -L + 16; z -= 44) {
    const idx = Math.abs(Math.floor(z / 44));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const rx = cx + side * (wallHalfWidth + 5.6);
      const rack = new THREE.Group();
      rack.position.set(rx, 0, z);

      // Rack frame (4 steel uprights + 3 shelf decks)
      for (const px of [-2.4, 2.4]) {
        for (const pz of [-5.2, 5.2]) {
          const post = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.45, 13.5, 0.45)), steelDarkMat);
          post.position.set(px, 6.75, pz);
          rack.add(post);
        }
      }
      for (const sy of [1.2, 5.8, 10.4]) {
        const shelf = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.2, 0.35, 11.0)), steelMat);
        shelf.position.y = sy;
        rack.add(shelf);
      }

      // Shelf clutter: blue/gray storage totes, red toolboxes, spare tires
      const tote1 = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(3.8, 2.5, 4.4)),
        (idx + (side === 1 ? 1 : 0)) % 2 === 0 ? toteBlueMat : toteGrayMat,
      );
      tote1.position.set(0, 2.65, -2.4);
      const tb1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.4, 1.9, 4.2)), toolboxRedMat);
      tb1.position.set(0, 2.35, 2.6);
      const tote2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.6, 2.4, 4.2)), toteGrayMat);
      tote2.position.set(0, 7.2, 2.2);
      const spare = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.45, 0.55, 8, 18)), tireMat);
      spare.rotation.y = Math.PI / 2;
      spare.position.set(0, 7.6, -2.5);
      const topBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.8, 2.2, 5.6)), toteBlueMat);
      topBox.position.set(0, 11.7, 0);
      rack.add(tote1, tb1, tote2, spare, topBox);

      group.add(rack);
    }
  }

  // 4. Storage Room Gimmicks
  const addStorageBlocker = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Giant paint can with steel lid rim
      const can = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 1.12, 2.55, 16)), rimMat);
      can.position.y = 1.28;
      can.castShadow = true;
      const band = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(1.14, 1.14, 1.3, 16)),
        styleIdx % 4 === 0 ? toteBlueMat : toolboxRedMat,
      );
      band.position.y = 1.28;
      const rim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.12, 0.08, 8, 18)), steelDarkMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 2.54;
      g.add(can, band, rim);
    } else {
      // Orange traffic/safety cone on black rubber base
      const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.28, 2.0)), tireMat);
      base.position.y = 0.14;
      const cone = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.95, 2.55, 14)), coneOrangeMat);
      cone.position.y = 1.52;
      cone.castShadow = true;
      const stripe = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.46, 0.62, 0.45, 14)), tubeLightMat);
      stripe.position.y = 1.55;
      g.add(base, cone, stripe);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `stor_blk_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.25,
      baseZ: z,
      currentX: x,
      currentY: 1.25,
      currentZ: z,
      halfW: 1.08,
      halfH: 1.3,
      halfD: 1.08,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addToolboxHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.65, 0.72, 1.05)), toolboxRedMat);
    box.position.y = 0.36;
    box.castShadow = true;
    const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.1, 0.16, 0.16)), rimMat);
    handle.position.y = 0.82;
    const latchL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.24, 0.24, 0.08)), rimMat);
    latchL.position.set(-0.7, 0.48, 0.54);
    const latchR = latchL.clone();
    latchR.position.x = 0.7;
    g.add(box, handle, latchL, latchR);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `stor_tb_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.45,
      baseZ: z,
      currentX: x,
      currentY: 0.45,
      currentZ: z,
      halfW: 1.3,
      halfH: 0.52,
      halfD: 0.55,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingTire = (z: number, phaseOffset: number, speed = 1.5) => {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.86, 0.38, 12, 20)), tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.55, 0.52, 12)), rimMat);
    hub.rotation.x = Math.PI / 2;
    g.add(tire, hub);

    const cx = getCenterX(z);
    g.position.set(cx, 1.15, z);
    group.add(g);

    obstacles.push({
      id: `stor_tire_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.15,
      baseZ: z,
      currentX: cx,
      currentY: 1.15,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.72,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addPipeRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const drum = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.78, 0.78, 3.25, 18)), hazardYellowMat);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    rotor.add(drum);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.9, 0.9, 0.34, 16)), steelDarkMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.68;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `stor_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.8,
      phaseOffset,
      speed: 1.18,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addWorkLampPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.55, 0.6)), steelDarkMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const chain = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 4.3, 8)), steelMat);
    chain.position.set(0, -2.15, 0);
    pivot.add(chain);

    const cage = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.88, 0.68, 1.35, 10)), hazardYellowMat);
    cage.position.set(0, -4.45, 0);
    cage.castShadow = true;
    const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.55, 10, 10)), lampGlowMat);
    bulb.position.set(0, -4.65, 0);
    pivot.add(cage, bulb);

    group.add(frame);

    obstacles.push({
      id: `stor_lamp_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.78,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addOilSlick = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      oilMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `stor_oil_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'オイルだまり！',
    });

    const lanePattern = [2, 0, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const pallet = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), palletMat);
      pallet.position.set(px, 0.68, pz);
      pallet.castShadow = true;
      pallet.receiveShadow = true;
      group.add(pallet);

      obstacles.push({
        id: `stor_pallet_${z}_${i}`,
        kind: 'platform',
        mesh: pallet,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addWarehouseConveyor = (lane: number, z: number, length = 18) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.5, metalness: 0.2 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `stor_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addShockSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const coil = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 1.04, 0.36, 14)), steelMat);
    coil.position.y = 0.18;
    const plate = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.14, 0.2, 18)), hazardYellowMat);
    plate.position.y = 0.38;
    plate.castShadow = true;
    padGroup.add(coil, plate);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `stor_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.22,
      halfH: 0.4,
      halfD: 1.22,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [plate],
    });
  };

  const addBlowerFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.85, 1.85, 0.9, 16)), steelDarkMat);
    housing.rotation.z = Math.PI / 2;
    housing.position.set(side * 6.4, 2.0, 0);
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.0, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.6, 0.42)), hazardYellowMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.78;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.78;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xdcebf5, transparent: true, opacity: 0.42 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `stor_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '送風機の風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addStorageBlocker(segment % 3, zCursor, segment);
        addToolboxHurdle((segment + 1) % 3, zCursor - 16);
        addWarehouseConveyor((segment + 2) % 3, zCursor - 34, 18);
        zCursor -= 54;
        break;
      case 1:
        addOilSlick(zCursor - 10, 22);
        addShockSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingTire(zCursor, segment * 1.3, 1.5);
        addStorageBlocker((segment + 1) % 3, zCursor - 22, segment + 1);
        addShockSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addWorkLampPendulum(zCursor, segment * 0.85);
        addToolboxHurdle(0, zCursor - 22);
        addToolboxHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addBlowerFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addPipeRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addPipeRoller(zCursor, segment * 0.7);
        addOilSlick(zCursor - 24, 20);
        addStorageBlocker((segment + 2) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 104) {
    const lane = Math.abs(Math.floor(bz / 104)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `stor_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `stor_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(190, L + 20, 38);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'storage',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 8: 夏祭り (Japanese Shrine Summer Festival)
 * Mouse-scale towering vermilion torii gates, glowing paper lanterns strung overhead,
 * giant colorful yatai stalls flanking BOTH sides, goldfish-scooping water basins,
 * taiko rollers, water-balloon yo-yos & booming dual-side finale fireworks near the goal!
 */
function buildProceduralMatsuri(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.8) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.8) * 9.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.matsuriStone,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const vermilionMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc93524, roughness: 0.42, metalness: 0.08 }));
  const darkLacquerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1b1d, roughness: 0.32, metalness: 0.25 }));
  const woodBoothMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7e4d29, roughness: 0.72 }));
  const woodLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc49562, roughness: 0.62 }));
  const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4c442, roughness: 0.28, metalness: 0.8 }));
  const lanternRedMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff5a3c }),
  );
  const lanternWarmMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe49c }),
  );
  const boothGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffd27a }),
  );
  const norenColors = [0xc9322c, 0x2462a8, 0x1d8a7a, 0xd47d1e];
  const norenMats = norenColors.map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78 })),
  );
  const roofDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b2933, roughness: 0.68 }));
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.62 }));
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.matsuriWater,
      roughness: 0.16,
      metalness: 0.18,
      emissive: 0x0b3a54,
      emissiveIntensity: 0.35,
    }),
  );
  const cableMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x241d1c }));
  const treeDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3828, roughness: 0.92 }));

  // 1. Curved Shrine Cobblestone Path + Vermilion Edge Curbs
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    stoneMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.95);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.28, z));
    }
    const curb = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.34, 8, false)),
      vermilionMat,
    );
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Dark night shrine grounds extending outward
  const ground = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(240, L + 220)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x232024, roughness: 0.94 })),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -1.2, -L / 2);
  group.add(ground);

  // Twinkling night sky stars above the shrine!
  const starGeo = trackGeom(new THREE.SphereGeometry(0.45, 5, 4));
  const starMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  const stars = new THREE.InstancedMesh(starGeo, starMat, 140);
  const sDummy = new THREE.Object3D();
  for (let i = 0; i < 140; i++) {
    sDummy.position.set((Math.random() - 0.5) * 190, 42 + Math.random() * 55, -Math.random() * (L + 160) + 40);
    sDummy.scale.setScalar(0.6 + Math.random() * 1.4);
    sDummy.updateMatrix();
    stars.setMatrixAt(i, sDummy.matrix);
  }
  stars.instanceMatrix.needsUpdate = true;
  stars.computeBoundingSphere();
  group.add(stars);

  // 2. Towering Mouse-Scale Vermilion Torii Gates + Overhead Chochin Lantern Garlands
  const lanternGeo = trackGeom(new THREE.SphereGeometry(0.75, 10, 8));
  const lanternCapGeo = trackGeom(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 8));
  for (let z = -12; z > -L; z -= 88) {
    const cx = getCenterX(z);
    const torii = new THREE.Group();
    torii.position.set(cx, 0, z);
    for (const side of [-1, 1] as const) {
      const pillar = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.15, 21.5, 14)), vermilionMat);
      pillar.position.set(side * 10.6, 10.75, 0);
      pillar.castShadow = true;
      const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.45, 1.65, 2.2, 12)), darkLacquerMat);
      base.position.set(side * 10.6, 1.1, 0);
      torii.add(pillar, base);
    }
    const nuki = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(25.5, 1.4, 1.2)), vermilionMat);
    nuki.position.set(0, 17.5, 0);
    const kasagiRed = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(28.5, 1.35, 1.8)), vermilionMat);
    kasagiRed.position.set(0, 21.2, 0);
    const kasagiTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(30.2, 0.9, 2.2)), darkLacquerMat);
    kasagiTop.position.set(0, 22.15, 0);
    const plaque = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.6, 3.3, 0.55)), darkLacquerMat);
    plaque.position.set(0, 19.4, 0.4);
    const plaqueFrame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 3.6, 0.35)), goldMat);
    plaqueFrame.position.set(0, 19.4, 0.2);
    torii.add(nuki, kasagiRed, kasagiTop, plaqueFrame, plaque);
    group.add(torii);
  }

  // Overhead festival lantern strings every 36m!
  for (let z = -26; z > -L; z -= 36) {
    const cx = getCenterX(z);
    const idx = Math.abs(Math.floor(z / 36));
    const strand = new THREE.Group();
    strand.position.set(cx, 0, z);
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const f = s / 10;
      pts.push(new THREE.Vector3(-12.5 + f * 25, 12.6 - Math.sin(f * Math.PI) * 2.2, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    strand.add(new THREE.Mesh(trackGeom(new THREE.TubeGeometry(curve, 14, 0.08, 6, false)), cableMat));
    for (let k = 1; k <= 7; k++) {
      const p = curve.getPoint(k / 8);
      const l = new THREE.Mesh(lanternGeo, (k + idx) % 2 === 0 ? lanternRedMat : lanternWarmMat);
      l.scale.set(0.9, 1.25, 0.9);
      l.position.set(p.x, p.y - 0.95, p.z);
      const cap = new THREE.Mesh(lanternCapGeo, darkLacquerMat);
      cap.position.set(p.x, p.y - 0.12, p.z);
      strand.add(l, cap);
    }
    group.add(strand);
  }

  // 3. Giant Left & Right Festival Yatai Stalls (屋台) + Shrine Trees behind them!
  for (let z = -18; z > -L + 10; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const yx = cx + side * (wallHalfWidth + 6.8);
      const stall = new THREE.Group();
      stall.position.set(yx, 0, z);
      stall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;

      const theme = (idx + (side === 1 ? 2 : 0)) % norenMats.length;

      // Oversized wooden stall body + warm glowing interior wall
      const back = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(10.8, 7.6, 4.6)), woodBoothMat);
      back.position.set(0, 3.8, -1.6);
      const glowBack = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(9.6, 4.4)), boothGlowMat);
      glowBack.position.set(0, 4.6, 0.72);
      const counter = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.0, 2.7, 2.4)), woodLightMat);
      counter.position.set(0, 1.35, 1.4);

      // Sloped awning roof + hanging noren curtains
      const roof = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.7, 7.8)), roofDarkMat);
      roof.position.set(0, 8.6, 0.2);
      roof.rotation.x = 0.22;
      const noren = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(10.8, 2.1, 0.25)), norenMats[theme]);
      noren.position.set(0, 6.75, 2.55);

      // Side corner pillars + twin glowing hanging lanterns on each stall!
      for (const px of [-5.1, 5.1]) {
        const post = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.45, 7.8, 0.45)), woodLightMat);
        post.position.set(px, 3.9, 2.35);
        const lamp = new THREE.Mesh(lanternGeo, theme % 2 === 0 ? lanternRedMat : lanternWarmMat);
        lamp.scale.set(0.85, 1.25, 0.85);
        lamp.position.set(px * 0.82, 5.6, 2.9);
        stall.add(post, lamp);
      }

      stall.add(back, glowBack, counter, roof, noren);
      group.add(stall);

      // Towering dark cedar shrine tree behind every 2nd stall
      if (idx % 2 === 0) {
        const tree = new THREE.Group();
        tree.position.set(cx + side * (wallHalfWidth + 16.5), 0, z - 6);
        const trunk = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.1, 1.6, 12, 8)), woodBoothMat);
        trunk.position.y = 6;
        const crown = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(6.8, 17, 9)), treeDarkMat);
        crown.position.y = 16.5;
        tree.add(trunk, crown);
        group.add(tree);
      }
    }
  }

  // 4. Festival Gimmicks (all giant mouse-eye scale!)
  const addTaikoOrBarrel = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Giant festival Taiko drum upright
      const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.22, 2.15, 18)), vermilionMat);
      body.position.y = 1.08;
      body.castShadow = true;
      const head = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 1.12, 0.14, 18)), whiteMat);
      head.position.y = 2.18;
      const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.22, 0.1, 8, 20)), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 1.08;
      g.add(body, head, band);
    } else {
      // Giant glowing floor chochin lantern obstacle
      const lamp = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.22, 14, 12)), lanternRedMat);
      lamp.scale.set(0.95, 1.28, 0.95);
      lamp.position.y = 1.52;
      const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.55, 0.28, 12)), darkLacquerMat);
      top.position.y = 3.0;
      const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.65, 0.72, 0.28, 12)), darkLacquerMat);
      base.position.y = 0.14;
      g.add(lamp, top, base);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mat_blk_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.25,
      baseZ: z,
      currentX: x,
      currentY: 1.25,
      currentZ: z,
      halfW: 1.12,
      halfH: 1.32,
      halfD: 1.12,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addDangoHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const skewer = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 8)), woodLightMat);
    skewer.rotation.z = Math.PI / 2;
    skewer.position.y = 0.62;
    const dColors = [0xffa6b8, 0xfff8eb, 0x67b868];
    for (let i = 0; i < 3; i++) {
      const ball = new THREE.Mesh(
        trackGeom(new THREE.SphereGeometry(0.46, 12, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: dColors[i], roughness: 0.42 })),
      );
      ball.position.set(-0.82 + i * 0.82, 0.62, 0);
      ball.castShadow = true;
      g.add(ball);
    }
    g.add(skewer);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mat_dango_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.5,
      baseZ: z,
      currentX: x,
      currentY: 0.5,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.52,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addWaterYoyo = (z: number, phaseOffset: number, speed = 1.48, colorIdx = 0) => {
    const g = new THREE.Group();
    const mat = norenMats[colorIdx % norenMats.length];
    const ball = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 18, 14)), mat);
    ball.castShadow = true;
    const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.95, 0.14, 8, 22)), whiteMat);
    const knot = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.24, 8, 8)), goldMat);
    knot.position.y = 1.05;
    g.add(ball, band, knot);

    const cx = getCenterX(z);
    g.position.set(cx, 1.05, z);
    group.add(g);

    obstacles.push({
      id: `mat_yoyo_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.05,
      baseZ: z,
      currentX: cx,
      currentY: 1.05,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addTaikoRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.88;
    holder.add(rotor);
    const drum = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 0.86, 3.3, 18)), vermilionMat);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    rotor.add(drum);
    for (const side of [-1, 1] as const) {
      const skin = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.88, 0.88, 0.22, 18)), whiteMat);
      skin.rotation.z = Math.PI / 2;
      skin.position.x = side * 1.66;
      rotor.add(skin);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `mat_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.88,
      baseZ: z,
      currentX: cx,
      currentY: 0.88,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.88,
      halfD: 0.84,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addLanternPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.65, 0.7)), vermilionMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rope = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 4.2, 8)), goldMat);
    rope.position.set(0, -2.1, 0);
    const chochin = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.05, 14, 12)), lanternRedMat);
    chochin.scale.set(0.95, 1.32, 0.95);
    chochin.position.set(0, -4.45, 0);
    pivot.add(rope, chochin);
    group.add(frame);

    obstacles.push({
      id: `mat_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.08,
      halfD: 0.92,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addGoldfishPool = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      waterMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `mat_pool_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '金魚すくい！',
    });

    const lanePattern = [0, 2, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const geta = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), woodLightMat);
      geta.position.set(px, 0.68, pz);
      geta.castShadow = true;
      geta.receiveShadow = true;
      group.add(geta);

      obstacles.push({
        id: `mat_geta_${z}_${i}`,
        kind: 'platform',
        mesh: geta,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addFestivalConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.5, metalness: 0.12 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `mat_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addTaikoSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), vermilionMat);
    base.position.y = 0.17;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.18, 0.2, 20)), goldMat);
    top.position.y = 0.38;
    top.castShadow = true;
    padGroup.add(base, top);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `mat_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addUchiwaFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const post = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.26, 0.32, 3.6, 10)), woodLightMat);
    post.position.set(side * 6.3, 1.8, 0);
    fanGroup.add(post);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.2, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.75, 0.65)), b % 2 === 0 ? vermilionMat : goldMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.85;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.85;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffeec8, transparent: true, opacity: 0.45 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `mat_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '団扇の風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addTaikoOrBarrel(segment % 3, zCursor, segment);
        addDangoHurdle((segment + 1) % 3, zCursor - 16);
        addFestivalConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addGoldfishPool(zCursor - 10, 22);
        addTaikoSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addWaterYoyo(zCursor, segment * 1.3, 1.48, segment);
        addTaikoOrBarrel((segment + 2) % 3, zCursor - 22, segment + 1);
        addTaikoSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addLanternPendulum(zCursor, segment * 0.85);
        addDangoHurdle(0, zCursor - 22);
        addDangoHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addUchiwaFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addTaikoRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addTaikoRoller(zCursor, segment * 0.7);
        addGoldfishPool(zCursor - 24, 20);
        addTaikoOrBarrel((segment + 1) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 102) {
    const lane = Math.abs(Math.floor(bz / 102)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `mat_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `mat_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // 5. GRAND FINALE FIREWORKS (両サイドからバンバン打ち上がる花火!)
  interface FireworkShell {
    group: THREE.Group;
    rocket: THREE.Mesh;
    sparks: THREE.Mesh[];
    dirs: THREE.Vector3[];
    mat: THREE.MeshBasicMaterial;
    phase: 'idle' | 'rise' | 'burst';
    timer: number;
    originX: number;
    originZ: number;
    targetY: number;
    cooldown: number;
    side: -1 | 1;
  }
  const fwPalette = [0xffd94a, 0xff62a4, 0x4ee6ff, 0xff5242, 0x56f59e, 0xc082ff, 0xffad3b];
  const sparkGeo = trackGeom(new THREE.SphereGeometry(0.46, 6, 5));
  const rocketGeo = trackGeom(new THREE.SphereGeometry(0.42, 6, 5));
  const shells: FireworkShell[] = [];
  for (let i = 0; i < 10; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: fwPalette[i % fwPalette.length],
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const fg = new THREE.Group();
    const rocket = new THREE.Mesh(rocketGeo, mat);
    rocket.visible = false;
    fg.add(rocket);
    const sparks: THREE.Mesh[] = [];
    const dirs: THREE.Vector3[] = [];
    const sparkCount = 26;
    for (let s = 0; s < sparkCount; s++) {
      // Spherical burst ring with slight inner layer for rich chrysanthemum look
      const phi = Math.acos(1 - (2 * (s + 0.5)) / sparkCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * s;
      const spd = 8.5 + (s % 3) * 3.8;
      dirs.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd,
          Math.sin(phi) * Math.sin(theta) * spd,
        ),
      );
      const sp = new THREE.Mesh(sparkGeo, mat);
      sp.visible = false;
      fg.add(sp);
      sparks.push(sp);
    }
    group.add(fg);
    shells.push({
      group: fg,
      rocket,
      sparks,
      dirs,
      mat,
      phase: 'idle',
      timer: 0,
      originX: side * 18,
      originZ: -40,
      targetY: 22,
      cooldown: i * 0.28,
      side,
    });
  }

  let burstSoundCooldown = 0;
  const updateStageEffects = (
    dt: number,
    isReturn: boolean,
    playerDistRatio: number,
    playerZ: number,
    isClear: boolean,
    onBurst?: () => void,
  ): void => {
    const finaleActive = (isReturn && playerDistRatio <= 0.44) || isClear;
    burstSoundCooldown = Math.max(0, burstSoundCooldown - dt);

    for (const sh of shells) {
      if (sh.phase === 'idle') {
        if (!finaleActive) continue;
        sh.cooldown -= dt;
        if (sh.cooldown <= 0) {
          sh.phase = 'rise';
          sh.timer = 0;
          const aheadZ = playerZ - (24 + Math.random() * 34);
          sh.originZ = aheadZ;
          sh.originX = getCenterX(aheadZ) + sh.side * (13 + Math.random() * 10);
          sh.targetY = 16 + Math.random() * 14;
          sh.mat.opacity = 1;
          sh.mat.color.setHex(fwPalette[Math.floor(Math.random() * fwPalette.length)]);
          sh.rocket.visible = true;
          sh.rocket.position.set(sh.originX, 2, sh.originZ);
          for (const sp of sh.sparks) sp.visible = false;
        }
      } else if (sh.phase === 'rise') {
        sh.timer += dt;
        const riseDur = 0.58;
        const p = Math.min(1, sh.timer / riseDur);
        const y = 2 + (sh.targetY - 2) * (1 - Math.pow(1 - p, 2));
        sh.rocket.position.set(sh.originX, y, sh.originZ);
        if (p >= 1) {
          sh.phase = 'burst';
          sh.timer = 0;
          sh.rocket.visible = false;
          for (const sp of sh.sparks) {
            sp.visible = true;
            sp.position.set(sh.originX, sh.targetY, sh.originZ);
            sp.scale.setScalar(1.35);
          }
          if (burstSoundCooldown <= 0 && onBurst) {
            onBurst();
            burstSoundCooldown = 0.22;
          }
        }
      } else {
        sh.timer += dt;
        const burstDur = 1.45;
        const p = Math.min(1, sh.timer / burstDur);
        const ease = 1 - Math.pow(1 - p, 2.2);
        sh.mat.opacity = Math.max(0, 1 - p * 1.05);
        for (let i = 0; i < sh.sparks.length; i++) {
          const sp = sh.sparks[i];
          const d = sh.dirs[i];
          sp.position.set(
            sh.originX + d.x * ease * 1.15,
            sh.targetY + d.y * ease * 1.15 - p * p * 5.2,
            sh.originZ + d.z * ease * 1.15,
          );
          sp.scale.setScalar(Math.max(0.2, (1.4 - p * 1.05)));
        }
        if (p >= 1) {
          sh.phase = 'idle';
          sh.cooldown = 0.15 + Math.random() * 0.55;
          for (const sp of sh.sparks) sp.visible = false;
        }
      }
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(160, L + 20, 38);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'matsuri',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 9: 巨大バスルーム (Giant Bathroom)
 * Sparkling mint-white tiled ledge with colossal shampoo pump bottles, stacked fluffy towels,
 * ceramic cups with giant toothbrushes, rubber ducks, foamy bath puddles, soap-bar stepping stones,
 * hairdryer crosswinds, spinning paper-towel rollers & gently rising translucent soap bubbles!
 */
function buildProceduralBathroom(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.2) * 11.0;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const tileMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bathroomTile,
      roughness: 0.24,
      metalness: 0.08,
    }),
  );
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2eaf0, roughness: 0.14, metalness: 0.92 }));
  const wallMintMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbeae8, roughness: 0.48 }));
  const porcelainMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xf9fcfc, roughness: 0.12, clearcoat: 0.9 }),
  );
  const bottleMats = [
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0x3ec6c0, roughness: 0.22, clearcoat: 0.75 })),
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0xff8598, roughness: 0.22, clearcoat: 0.75 })),
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0x8ea8f5, roughness: 0.22, clearcoat: 0.75 })),
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0xffd05c, roughness: 0.22, clearcoat: 0.75 })),
  ];
  const towelMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfff5e8, roughness: 0.92 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x8fd6d1, roughness: 0.92 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf9c0cc, roughness: 0.92 })),
  ];
  const duckYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffd426, roughness: 0.28 }));
  const duckBeakMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf07a24, roughness: 0.35 }));
  const spongeYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffdf5c, roughness: 0.88 }));
  const soapPinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffb3c8, roughness: 0.32 }));
  const foamMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bathroomFoam,
      roughness: 0.2,
      metalness: 0.05,
      emissive: 0x5caac0,
      emissiveIntensity: 0.18,
    }),
  );
  const bubbleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6faff,
      transparent: true,
      opacity: 0.44,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      depthWrite: false,
    }),
  );

  // 1. Glossy Tiled Bath Runway + Chrome Towel-Bar Side Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    tileMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.3, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.3, 8, false)),
      chromeMat,
    );
    bar.castShadow = true;
    bar.receiveShadow = true;
    group.add(bar);
  }

  // Lower sparkling tiled floor + tall mint walls + overhead white frosted skylights
  const floor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(180, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x99cfd1, roughness: 0.32 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -10.5, -L / 2);
  group.add(floor);

  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.5, 42, L + 140)), wallMintMat);
    wall.position.set(side * 34, 15, -L / 2);
    group.add(wall);
  }

  // 2. Giant Mouse-Scale Flanking Bathroom Props (Shampoo Bottles, Towels, Rubber Ducks, Toothbrush Cups)
  for (let z = -22; z > -L + 12; z -= 42) {
    const idx = Math.abs(Math.floor(z / 42));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 5.6 + (idx % 2) * 1.4);
      const prop = new THREE.Group();
      prop.position.set(sx, -0.2, z + side * 5);
      prop.rotation.y = side * 0.25;

      const kind = (idx + (side === 1 ? 1 : 0)) % 4;
      if (kind === 0) {
        // Towering shampoo pump bottle
        const bMat = bottleMats[idx % bottleMats.length];
        const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(2.6, 2.8, 9.2, 16)), bMat);
        body.position.y = 4.6;
        const neck = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.75, 0.9, 1.8, 12)), porcelainMat);
        neck.position.y = 9.9;
        const spout = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.6, 0.65, 0.95)), porcelainMat);
        spout.position.set(side === -1 ? 0.9 : -0.9, 10.9, 0);
        prop.add(body, neck, spout);
      } else if (kind === 1) {
        // Stack of giant fluffy bath towels
        for (let t = 0; t < 3; t++) {
          const towel = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(5.6, 1.65, 7.2)),
            towelMats[(idx + t) % towelMats.length],
          );
          towel.position.set((t % 2) * 0.35, 0.82 + t * 1.68, 0);
          towel.rotation.y = (t - 1) * 0.08;
          prop.add(towel);
        }
      } else if (kind === 2) {
        // Giant yellow rubber duck!
        const dBody = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(2.8, 16, 12)), duckYellowMat);
        dBody.scale.set(1.0, 0.78, 1.32);
        dBody.position.y = 2.0;
        const dHead = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.75, 14, 12)), duckYellowMat);
        dHead.position.set(0, 4.4, 1.8);
        const beak = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.75, 1.4, 10)), duckBeakMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 4.15, 3.55);
        prop.add(dBody, dHead, beak);
      } else {
        // Giant ceramic tumbler holding towering toothbrushes
        const cup = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(2.3, 1.95, 5.4, 16)), porcelainMat);
        cup.position.y = 2.7;
        prop.add(cup);
        for (let b = 0; b < 2; b++) {
          const brush = new THREE.Group();
          brush.position.set((b - 0.5) * 1.4, 6.8, 0);
          brush.rotation.z = (b - 0.5) * 0.24;
          const handle = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.32, 0.36, 9.0, 10)), bottleMats[(idx + b) % bottleMats.length]);
          const bristles = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.65, 1.9, 1.05)), porcelainMat);
          bristles.position.set(0.35, 3.5, 0);
          brush.add(handle, bristles);
          prop.add(brush);
        }
      }
      group.add(prop);
    }

    // Overhead chrome ceiling shower pipe frame high above
    if (idx % 2 === 0) {
      const pipe = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 42, 10)), chromeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(cx, 17.5, z);
      group.add(pipe);
    }
  }

  // 3. Bathroom Interactive Gimmicks
  const addBottleOrTPRoll = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Giant upright toilet paper roll
      const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.16, 1.16, 2.35, 18)), porcelainMat);
      roll.position.y = 1.18;
      roll.castShadow = true;
      const core = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.42, 0.42, 2.4, 12)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xa6896b, roughness: 0.85 })),
      );
      core.position.y = 1.18;
      g.add(roll, core);
    } else {
      // Mini soap pump dispenser bottle
      const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.08, 1.16, 2.45, 14)), bottleMats[styleIdx % 4]);
      body.position.y = 1.22;
      body.castShadow = true;
      const pump = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.28, 0.35, 0.65, 10)), chromeMat);
      pump.position.y = 2.75;
      g.add(body, pump);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `bath_blk_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.25,
      baseZ: z,
      currentX: x,
      currentY: 1.25,
      currentZ: z,
      halfW: 1.12,
      halfH: 1.3,
      halfD: 1.12,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addToothbrushHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.36, 0.56)), bottleMats[colorIdx % 4]);
    handle.position.y = 0.44;
    handle.castShadow = true;
    const bristles = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.95, 0.48, 0.52)), porcelainMat);
    bristles.position.set(0.8, 0.82, 0);
    g.add(handle, bristles);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `bath_tb_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.48,
      baseZ: z,
      currentX: x,
      currentY: 0.48,
      currentZ: z,
      halfW: 1.34,
      halfH: 0.54,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBathBomb = (z: number, phaseOffset: number, speed = 1.48, colorIdx = 0) => {
    const g = new THREE.Group();
    const sphere = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.04, 18, 14)),
      bottleMats[colorIdx % bottleMats.length],
    );
    sphere.castShadow = true;
    const fizzRing = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.12, 8, 20)), porcelainMat);
    g.add(sphere, fizzRing);
    const cx = getCenterX(z);
    g.position.set(cx, 1.04, z);
    group.add(g);

    obstacles.push({
      id: `bath_bomb_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.04,
      baseZ: z,
      currentX: cx,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addTowelRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 18)), porcelainMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 0.36, 12)), chromeMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.72;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `bath_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addShowerheadPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.52, 0.56)), chromeMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const hose = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 4.3, 8)), chromeMat);
    hose.position.set(0, -2.15, 0);
    const head = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 0.62, 1.05, 14)), bottleMats[1]);
    head.position.set(0, -4.45, 0);
    pivot.add(hose, head);
    group.add(frame);

    obstacles.push({
      id: `bath_shower_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addFoamPuddle = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      foamMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `bath_foam_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '泡のおふろ！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const soap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), soapPinkMat);
      soap.position.set(px, 0.68, pz);
      soap.castShadow = true;
      soap.receiveShadow = true;
      group.add(soap);

      obstacles.push({
        id: `bath_soap_${z}_${i}`,
        kind: 'platform',
        mesh: soap,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addBathConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.42, metalness: 0.12 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `bath_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addSpongeSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), bottleMats[0]);
    base.position.y = 0.17;
    const sponge = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.18, 0.24, 20)), spongeYellowMat);
    sponge.position.y = 0.4;
    sponge.castShadow = true;
    padGroup.add(base, sponge);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `bath_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [sponge],
    });
  };

  const addDryerFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const barrel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.75, 1.45, 2.2, 16)), bottleMats[1]);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(barrel);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), chromeMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `bath_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'ドライヤーの風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addBottleOrTPRoll(segment % 3, zCursor, segment);
        addToothbrushHurdle((segment + 1) % 3, zCursor - 16, segment + 1);
        addBathConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addFoamPuddle(zCursor - 10, 22);
        addSpongeSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addBathBomb(zCursor, segment * 1.3, 1.48, segment);
        addBottleOrTPRoll((segment + 2) % 3, zCursor - 22, segment + 1);
        addSpongeSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addShowerheadPendulum(zCursor, segment * 0.85);
        addToothbrushHurdle(0, zCursor - 22, segment);
        addToothbrushHurdle(2, zCursor - 22, segment + 2);
        zCursor -= 50;
        break;
      case 4:
        addDryerFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addTowelRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addTowelRoller(zCursor, segment * 0.7);
        addFoamPuddle(zCursor - 24, 20);
        addBottleOrTPRoll((segment + 1) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `bath_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `bath_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Gently rising iridescent soap bubbles!
  const bubbleGeo = trackGeom(new THREE.SphereGeometry(0.95, 12, 10));
  const bubbleCount = 52;
  const bubbles: { mesh: THREE.Mesh; speedY: number; sway: number; phase: number; baseX: number }[] = [];
  for (let i = 0; i < bubbleCount; i++) {
    const bz = -Math.random() * L;
    const side = i % 2 === 0 ? 1 : -1;
    const bx = getCenterX(bz) + side * (3.5 + Math.random() * 14.5);
    const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    const s = 0.55 + Math.random() * 1.45;
    mesh.scale.setScalar(s);
    mesh.position.set(bx, 1 + Math.random() * 18, bz);
    group.add(mesh);
    bubbles.push({
      mesh,
      speedY: 1.1 + Math.random() * 1.6,
      sway: 0.6 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      baseX: bx,
    });
  }

  let bubbleClock = 0;
  const updateStageEffects = (dt: number): void => {
    bubbleClock += dt;
    for (const b of bubbles) {
      b.mesh.position.y += dt * b.speedY;
      b.mesh.position.x = b.baseX + Math.sin(bubbleClock * 0.9 + b.phase) * b.sway;
      if (b.mesh.position.y > 22) b.mesh.position.y = 0.8;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'bathroom',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 10: ネズミの墓場 (Mouse Graveyard)
 * Eerie violet-midnight cemetery lined on BOTH sides with unmistakable giant mouse-shaped white skeletons
 * (round bone ear rings, snout with incisors, hollow eye sockets, ribcage, curling spine & tail bones),
 * crooked mossy tombstones, wrought-iron fences, gnarled dead trees, a glowing moon & floating hitodama wisps!
 */
function buildProceduralGraveyard(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 11.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.graveStone,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeae2cd,
      roughness: 0.62,
      metalness: 0.04,
      emissive: 0x3b384a,
      emissiveIntensity: 0.22,
    }),
  );
  const socketMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0b0812 }));
  const mossTombMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c626a, roughness: 0.94 }));
  const darkTombMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x42494d, roughness: 0.96 }));
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26242d, roughness: 0.55, metalness: 0.72 }));
  const deadBarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c2426, roughness: 0.96 }));
  const coffinWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a2f27, roughness: 0.82 }));
  const soilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1d24, roughness: 0.98 }));
  const mireMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.graveMire,
      roughness: 0.22,
      metalness: 0.12,
      emissive: 0x3b8f50,
      emissiveIntensity: 0.42,
    }),
  );
  const lanternGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x9bffa8 }),
  );
  const wispGreenMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x7eff9a, transparent: true, opacity: 0.78 }),
  );
  const wispVioletMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xc58aff, transparent: true, opacity: 0.72 }),
  );

  // Shared geometries for mouse-shaped skeletons so dozens along both sides stay super fast!
  const skullCraniumGeo = trackGeom(new THREE.SphereGeometry(1.15, 12, 10));
  const snoutGeo = trackGeom(new THREE.ConeGeometry(0.66, 1.45, 10));
  const eyeSocketGeo = trackGeom(new THREE.SphereGeometry(0.32, 8, 8));
  const earRingGeo = trackGeom(new THREE.TorusGeometry(0.56, 0.11, 8, 16));
  const toothGeo = trackGeom(new THREE.BoxGeometry(0.14, 0.42, 0.14));
  const vertebraGeo = trackGeom(new THREE.CylinderGeometry(0.28, 0.24, 0.42, 8));
  const ribGeo = trackGeom(new THREE.TorusGeometry(0.95, 0.11, 6, 14, Math.PI * 1.15));
  const pelvisGeo = trackGeom(new THREE.BoxGeometry(1.25, 0.52, 0.65));
  const pawBoneGeo = trackGeom(new THREE.CylinderGeometry(0.11, 0.09, 1.35, 6));
  const tailSegGeo = trackGeom(new THREE.CylinderGeometry(0.11, 0.08, 0.68, 6));
  const moundGeo = trackGeom(new THREE.SphereGeometry(3.2, 10, 8));

  /** Constructs an unmistakable giant mouse-shaped white skeleton facing inward/angled eerily */
  const buildMouseSkeleton = (scale: number): THREE.Group => {
    const skel = new THREE.Group();
    skel.scale.setScalar(scale);

    // Skull
    const skull = new THREE.Group();
    skull.position.set(0, 1.35, 1.85);
    skull.rotation.x = 0.22;

    const cranium = new THREE.Mesh(skullCraniumGeo, boneMat);
    cranium.scale.set(0.96, 0.88, 1.12);
    cranium.castShadow = true;
    skull.add(cranium);

    const snout = new THREE.Mesh(snoutGeo, boneMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.18, 1.25);
    skull.add(snout);

    // Dark hollow eye sockets
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(eyeSocketGeo, socketMat);
      eye.position.set(side * 0.56, 0.1, 0.72);
      skull.add(eye);

      // Iconic round mouse bone ear rings!
      const ear = new THREE.Mesh(earRingGeo, boneMat);
      ear.position.set(side * 0.92, 0.98, -0.12);
      ear.rotation.y = side * 0.35;
      ear.rotation.z = side * -0.15;
      skull.add(ear);

      // Twin prominent front incisor teeth
      const tooth = new THREE.Mesh(toothGeo, boneMat);
      tooth.position.set(side * 0.12, -0.45, 1.82);
      skull.add(tooth);
    }
    skel.add(skull);

    // Curved spine vertebrae
    for (let i = 0; i < 6; i++) {
      const v = new THREE.Mesh(vertebraGeo, boneMat);
      v.rotation.x = Math.PI / 2;
      v.position.set(0, 1.05 + Math.sin(i * 0.55) * 0.32, 0.65 - i * 0.62);
      skel.add(v);
    }

    // Arching ribcage pairs wrapping torso
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(ribGeo, boneMat);
      const s = 0.82 + Math.sin((r / 4) * Math.PI) * 0.32;
      rib.scale.set(s, s, 1);
      rib.rotation.z = -Math.PI * 0.08;
      rib.position.set(0, 0.75, 0.35 - r * 0.56);
      skel.add(rib);
    }

    // Pelvis + splayed bone limbs
    const pelvis = new THREE.Mesh(pelvisGeo, boneMat);
    pelvis.position.set(0, 0.85, -2.55);
    skel.add(pelvis);

    for (const side of [-1, 1] as const) {
      const frontLeg = new THREE.Mesh(pawBoneGeo, boneMat);
      frontLeg.position.set(side * 0.88, 0.45, 0.6);
      frontLeg.rotation.z = side * 0.55;
      frontLeg.rotation.x = 0.25;
      skel.add(frontLeg);

      const backLeg = new THREE.Mesh(pawBoneGeo, boneMat);
      backLeg.position.set(side * 0.96, 0.45, -2.35);
      backLeg.rotation.z = side * 0.62;
      backLeg.rotation.x = -0.35;
      skel.add(backLeg);
    }

    // Long curling segmented tail bones
    let tx = 0;
    let tz = -3.05;
    for (let t = 0; t < 6; t++) {
      const seg = new THREE.Mesh(tailSegGeo, boneMat);
      const angle = t * 0.28;
      seg.rotation.x = Math.PI / 2;
      seg.rotation.z = -angle;
      tx += Math.sin(angle) * 0.52;
      tz -= Math.cos(angle) * 0.56;
      seg.position.set(tx, 0.26, tz);
      skel.add(seg);
    }

    return skel;
  };

  // 1. Cracked Mossy Graveyard Cobblestone Path + Iron Curb Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    stoneMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.36, z));
    }
    const rail = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.26, 8, false)),
      ironMat,
    );
    group.add(rail);
  }

  // Dark earthy cemetery ground stretching out below
  const ground = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(240, L + 220)), soilMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -1.8, -L / 2);
  group.add(ground);

  // Huge eerie pale moon hanging high in the misty sky ahead (-Z)
  const moon = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(24, 24, 20)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe6e8ff })),
  );
  moon.position.set(16, 62, -L - 120);
  group.add(moon);

  // 2. Flanking Mouse-Shaped White Skeletons, Mossy Tombstones, Iron Fences & Gnarled Trees
  for (let z = -18; z > -L + 10; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      // Dirt grave mound
      const mound = new THREE.Mesh(moundGeo, soilMat);
      mound.scale.set(1.3, 0.32, 1.85);
      mound.position.set(cx + side * (wallHalfWidth + 5.2), -0.45, z);
      group.add(mound);

      // Giant Mouse-Shaped White Skeleton prominently framing BOTH sides!
      const skel = buildMouseSkeleton(1.18 + (idx % 3) * 0.26);
      skel.position.set(
        cx + side * (wallHalfWidth + 4.9 + (idx % 2) * 1.15),
        -0.1,
        z + side * ((idx % 2) * 1.8 - 0.9),
      );
      // Angle skulls ominously inward toward the running mice
      skel.rotation.y = side === -1 ? Math.PI * 0.36 : -Math.PI * 0.36;
      skel.rotation.z = side * (idx % 2 === 0 ? 0.08 : -0.06);
      group.add(skel);

      // Crooked mossy tombstone behind each skeleton
      const tomb = new THREE.Group();
      const slab = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(3.4, 5.8 + (idx % 3) * 1.4, 1.0)),
        idx % 2 === 0 ? mossTombMat : darkTombMat,
      );
      slab.position.y = 2.9 + (idx % 3) * 0.7;
      const cap = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(1.7, 1.7, 1.0, 12, 1, false, 0, Math.PI)),
        idx % 2 === 0 ? mossTombMat : darkTombMat,
      );
      cap.rotation.z = Math.PI / 2;
      cap.rotation.y = Math.PI / 2;
      cap.position.y = 5.8 + (idx % 3) * 1.4;
      tomb.add(slab, cap);
      tomb.position.set(cx + side * (wallHalfWidth + 9.8), -0.5, z - 2.2);
      tomb.rotation.z = side * (0.06 + (idx % 3) * 0.05);
      tomb.rotation.y = -side * 0.28;
      group.add(tomb);

      // Wrought-iron cemetery fence posts & eerie lanterns every other bay
      if (idx % 2 === 0) {
        const post = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.65, 8.8, 0.65)), ironMat);
        post.position.set(cx + side * (wallHalfWidth + 1.85), 4.0, z - 6);
        group.add(post);

        const lamp = new THREE.Mesh(trackGeom(new THREE.OctahedronGeometry(0.58, 0)), lanternGlowMat);
        lamp.position.set(cx + side * (wallHalfWidth + 1.85), 8.9, z - 6);
        group.add(lamp);
      }

      // Towering gnarled dead trees looming further out
      if (idx % 3 === 1) {
        const tree = new THREE.Group();
        tree.position.set(cx + side * (wallHalfWidth + 15.0), -1.0, z);
        const trunk = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.75, 1.55, 18, 7)), deadBarkMat);
        trunk.position.y = 8.5;
        trunk.rotation.z = -side * 0.14;
        tree.add(trunk);
        for (let b = 0; b < 3; b++) {
          const branch = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.18, 0.48, 8.5, 6)), deadBarkMat);
          branch.position.set(-side * (2.2 + b * 0.8), 11.5 + b * 2.2, (b - 1) * 1.4);
          branch.rotation.z = side * (0.72 + b * 0.18);
          branch.rotation.y = b * 0.6;
          tree.add(branch);
        }
        group.add(tree);
      }
    }

    // Occasional dramatic towering giant bone ribcage arch over the course!
    if (idx > 0 && idx % 5 === 0) {
      const arch = new THREE.Group();
      arch.position.set(cx, 0, z);
      for (const side of [-1, 1] as const) {
        const giantRib = new THREE.Mesh(
          trackGeom(new THREE.TorusGeometry(9.6, 0.62, 8, 22, Math.PI * 0.56)),
          boneMat,
        );
        giantRib.position.set(side * 1.6, 0.8, 0);
        giantRib.rotation.z = side === -1 ? Math.PI * 0.46 : -Math.PI * 0.02;
        giantRib.scale.set(1.0, 1.25, 1.0);
        arch.add(giantRib);
      }
      group.add(arch);
    }
  }

  // 3. Spooky Graveyard Obstacles
  const addGraveUrn = (lane: number, z: number) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.1, 0.55, 1.8)), mossTombMat);
    base.position.y = 0.27;
    const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.75, 2.3, 0.95)), darkTombMat);
    body.position.y = 1.6;
    body.castShadow = true;
    const crossV = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 1.2, 0.26)), mossTombMat);
    crossV.position.y = 3.15;
    const crossH = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.92, 0.28, 0.26)), mossTombMat);
    crossH.position.y = 3.35;
    g.add(base, body, crossV, crossH);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `grave_tomb_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.08,
      halfH: 1.4,
      halfD: 0.95,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBoneHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.24, 0.24, 2.5, 10)), boneMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.y = 0.56;
    shaft.castShadow = true;
    g.add(shaft);
    for (const side of [-1, 1] as const) {
      for (const zOff of [-0.18, 0.18]) {
        const knob = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.32, 8, 8)), boneMat);
        knob.position.set(side * 1.28, 0.56, zOff);
        g.add(knob);
      }
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `grave_bone_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.58,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingSkull = (z: number, phaseOffset: number, speed = 1.5) => {
    const g = new THREE.Group();
    const head = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.95, 14, 12)), boneMat);
    head.castShadow = true;
    g.add(head);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earRingGeo, boneMat);
      ear.scale.setScalar(0.85);
      ear.position.set(side * 0.72, 0.85, 0);
      g.add(ear);
      const eye = new THREE.Mesh(eyeSocketGeo, socketMat);
      eye.scale.setScalar(0.9);
      eye.position.set(side * 0.38, 0.12, 0.78);
      g.add(eye);
    }
    const cx = getCenterX(z);
    g.position.set(cx, 1.0, z);
    group.add(g);

    obstacles.push({
      id: `grave_skull_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.0,
      baseZ: z,
      currentX: cx,
      currentY: 1.0,
      currentZ: z,
      halfW: 1.0,
      halfH: 1.0,
      halfD: 1.0,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addBoneRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.76, 0.76, 3.2, 14)), boneMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.92, 10, 8)), boneMat);
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `grave_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.18,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addLanternPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(12.2, 0.56, 0.56)), ironMat);
    beam.position.set(0, 6.2, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.4, 0);
    frame.add(pivot);
    const chain = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 6)), ironMat);
    chain.position.set(0, -2.2, 0);
    const lantern = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.35, 1.55, 1.35)), ironMat);
    lantern.position.set(0, -4.5, 0);
    const core = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.54, 10, 8)), lanternGlowMat);
    core.position.set(0, -4.5, 0);
    pivot.add(chain, lantern, core);
    group.add(frame);

    obstacles.push({
      id: `grave_lamp_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addMirePuddle = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      mireMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `grave_mire_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '呪いのぬかるみ！',
    });

    const lanePattern = [1, 0, 2];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const coffinLid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.38, 5.2)), coffinWoodMat);
      coffinLid.position.set(px, 0.68, pz);
      coffinLid.castShadow = true;
      coffinLid.receiveShadow = true;
      group.add(coffinLid);

      obstacles.push({
        id: `grave_coffin_${z}_${i}`,
        kind: 'platform',
        mesh: coffinLid,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addGraveConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.48, metalness: 0.18 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `grave_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addBoneSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.1, 0.34, 14)), ironMat);
    base.position.y = 0.17;
    const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.12, 0.22, 16)), lanternGlowMat);
    cap.position.y = 0.38;
    padGroup.add(base, cap);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `grave_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cap],
    });
  };

  const addCryptGust = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const vent = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.8, 3.0, 3.0)), mossTombMat);
    vent.position.set(side * 6.5, 1.8, 0);
    fanGroup.add(vent);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 1.8, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), ironMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const mistMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa2ffbf, transparent: true, opacity: 0.48 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.1, 0.08, 0.16)), mistMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `grave_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '墓場の突風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addGraveUrn(segment % 3, zCursor);
        addBoneHurdle((segment + 1) % 3, zCursor - 16);
        addGraveConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addMirePuddle(zCursor - 10, 22);
        addBoneSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingSkull(zCursor, segment * 1.3, 1.5);
        addGraveUrn((segment + 2) % 3, zCursor - 22);
        addBoneSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addLanternPendulum(zCursor, segment * 0.85);
        addBoneHurdle(0, zCursor - 22);
        addBoneHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addCryptGust(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addBoneRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addBoneRoller(zCursor, segment * 0.7);
        addMirePuddle(zCursor - 24, 20);
        addGraveUrn((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.28,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `grave_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `grave_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Eerie floating hitodama (ghost wisps) gently rising on both sides!
  const wispGeo = trackGeom(new THREE.SphereGeometry(0.48, 10, 8));
  const wisps: { mesh: THREE.Mesh; speedY: number; sway: number; phase: number; baseX: number }[] = [];
  for (let i = 0; i < 44; i++) {
    const wz = -Math.random() * L;
    const side = i % 2 === 0 ? 1 : -1;
    const wx = getCenterX(wz) + side * (5.2 + Math.random() * 11.5);
    const mesh = new THREE.Mesh(wispGeo, i % 3 === 0 ? wispVioletMat : wispGreenMat);
    mesh.scale.set(0.85, 1.25, 0.85);
    mesh.position.set(wx, 1.0 + Math.random() * 12, wz);
    group.add(mesh);
    wisps.push({
      mesh,
      speedY: 0.6 + Math.random() * 1.1,
      sway: 0.45 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      baseX: wx,
    });
  }

  let wispClock = 0;
  const updateStageEffects = (dt: number): void => {
    wispClock += dt;
    for (const w of wisps) {
      w.mesh.position.y += dt * w.speedY;
      w.mesh.position.x = w.baseX + Math.sin(wispClock * 1.25 + w.phase) * w.sway;
      if (w.mesh.position.y > 14) w.mesh.position.y = 0.8;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'graveyard',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 11: スーパーマーケット (Giant Supermarket)
 * Towering 5-tier product display shelves flanking BOTH sides packed with giant colorful boxes, cans,
 * milk cartons, cheese blocks & bottles, bright red/yellow SALE price strips, overhead Japanese aisle signs,
 * fluorescent ceiling strips, giant shopping carts & spilled-juice/cracker-raft/checkout-belt gimmicks!
 */
function buildProceduralSupermarket(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.6) * 10.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.marketFloor,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const shelfSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ebef, roughness: 0.42, metalness: 0.25 }));
  const shelfBackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.65 }));
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.16, metalness: 0.88 }));
  const priceRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 }));
  const priceYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffca3a, roughness: 0.4 }));
  const lightStripMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const spillMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.marketSpill,
      roughness: 0.15,
      metalness: 0.08,
      emissive: 0xd95f18,
      emissiveIntensity: 0.14,
    }),
  );
  const crackerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdca560, roughness: 0.72 }));
  const productMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.38 })), // tomato red
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.38 })), // cereal gold
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3a86ff, roughness: 0.38 })), // milk blue
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.38 })), // mint soda
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfb8500, roughness: 0.38 })), // orange juice
    trackMat(new THREE.MeshStandardMaterial({ color: 0x8338ec, roughness: 0.38 })), // grape snack
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf7ede2, roughness: 0.45 })), // cream carton
  ];
  const aisleNames = ['チーズ売り場', 'スナック菓子', 'ベーカリー', 'ミルク＆飲料', '特売セール！'];
  const aisleTextures: THREE.CanvasTexture[] = aisleNames.map((label, idx) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 140;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = idx % 2 === 0 ? '#1d4e89' : '#d62828';
    ctx.fillRect(0, 0, 512, 140);
    ctx.strokeStyle = '#ffca3a';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 124);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 72);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(tex);
    return tex;
  });

  // Shared shelf product geometries
  const shelfBoardGeo = trackGeom(new THREE.BoxGeometry(4.4, 0.36, 18.0));
  const shelfBackGeo = trackGeom(new THREE.BoxGeometry(0.45, 21.5, 18.4));
  const shelfPostGeo = trackGeom(new THREE.BoxGeometry(0.48, 21.8, 0.48));
  const priceStripGeo = trackGeom(new THREE.BoxGeometry(0.16, 0.46, 18.0));
  const prodBoxGeo = trackGeom(new THREE.BoxGeometry(2.1, 3.0, 2.35));
  const prodTallGeo = trackGeom(new THREE.BoxGeometry(1.75, 3.35, 1.75));
  const prodCanGeo = trackGeom(new THREE.CylinderGeometry(1.0, 1.0, 2.65, 12));
  const prodBottleGeo = trackGeom(new THREE.CylinderGeometry(0.55, 0.92, 3.2, 10));

  // 1. Glossy Supermarket Linoleum Runway + Metallic Kick-Plates
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    floorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.95);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bumper = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.28, 8, false)),
      chromeMat,
    );
    group.add(bumper);
  }

  // Wide bright lower floor & high ceiling backdrop
  const subFloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(220, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ecee, roughness: 0.35 })),
  );
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -0.35, -L / 2);
  group.add(subFloor);

  // 2. Towering Product Display Shelves Flanking BOTH Sides (Giant Mouse-Eye Scale!)
  const shelfTiers = [0.6, 4.6, 8.6, 12.6, 16.6];
  for (let z = -14; z > -L + 6; z -= 22) {
    const idx = Math.abs(Math.floor(z / 22));
    const cx = getCenterX(z);
    const nextCx = getCenterX(z - 22);
    const yaw = Math.atan2(nextCx - cx, -22);

    for (const side of [-1, 1] as const) {
      const bay = new THREE.Group();
      const shelfX = cx + side * (wallHalfWidth + 4.4);
      bay.position.set(shelfX, 0, z);
      bay.rotation.y = yaw;

      // Back panel & steel upright posts
      const back = new THREE.Mesh(shelfBackGeo, shelfBackMat);
      back.position.set(side * 2.1, 10.6, 0);
      bay.add(back);
      for (const pz of [-8.8, 0, 8.8]) {
        const post = new THREE.Mesh(shelfPostGeo, shelfSteelMat);
        post.position.set(-side * 1.9, 10.8, pz);
        bay.add(post);
      }

      // 5 towering tiers packed with colorful giant grocery products!
      for (let tierIdx = 0; tierIdx < shelfTiers.length; tierIdx++) {
        const ty = shelfTiers[tierIdx];
        const board = new THREE.Mesh(shelfBoardGeo, shelfSteelMat);
        board.position.set(0, ty, 0);
        bay.add(board);

        // Crisp SALE price tag strip along the aisle-facing edge
        const strip = new THREE.Mesh(
          priceStripGeo,
          (tierIdx + idx) % 2 === 0 ? priceRedMat : priceYellowMat,
        );
        strip.position.set(-side * 2.22, ty + 0.02, 0);
        bay.add(strip);

        // Populate 5 giant products along each shelf tier (skip top tier on half bays for silhouette variety)
        if (tierIdx === 4 && (idx + (side === 1 ? 1 : 0)) % 3 === 0) continue;
        for (let p = 0; p < 5; p++) {
          const mat = productMats[(idx * 3 + tierIdx * 2 + p + (side === 1 ? 2 : 0)) % productMats.length];
          const prodKind = (tierIdx + idx + p) % 4;
          const pz = -6.8 + p * 3.4;
          let mesh: THREE.Mesh;
          if (prodKind === 0) {
            mesh = new THREE.Mesh(prodBoxGeo, mat);
            mesh.position.set(0, ty + 1.68, pz);
          } else if (prodKind === 1) {
            mesh = new THREE.Mesh(prodCanGeo, mat);
            mesh.position.set(0, ty + 1.5, pz);
          } else if (prodKind === 2) {
            mesh = new THREE.Mesh(prodTallGeo, mat);
            mesh.position.set(0, ty + 1.85, pz);
          } else {
            mesh = new THREE.Mesh(prodBottleGeo, mat);
            mesh.position.set(0, ty + 1.78, pz);
          }
          bay.add(mesh);
        }
      }
      group.add(bay);
    }

    // Overhead bright fluorescent ceiling strip lights & hanging Japanese aisle banners!
    if (idx % 2 === 0) {
      const tube = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.5, 0.45, 1.3)), lightStripMat);
      tube.position.set(cx, 23.0, z);
      group.add(tube);
    }
    if (idx % 4 === 1) {
      const bannerMat = trackMat(
        new THREE.MeshBasicMaterial({ map: aisleTextures[idx % aisleTextures.length], side: THREE.DoubleSide }),
      );
      const sign = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(13.5, 3.6)), bannerMat);
      sign.position.set(cx, 18.8, z);
      group.add(sign);
      for (const sx of [-5.2, 5.2]) {
        const cable = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.08, 0.08, 5.2, 6)), chromeMat);
        cable.position.set(cx + sx, 22.8, z);
        group.add(cable);
      }
    }
  }

  // 3. Supermarket-Themed Obstacles
  const addSoupCan = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(1.12, 1.12, 2.75, 16)),
      productMats[colorIdx % productMats.length],
    );
    body.position.y = 1.38;
    body.castShadow = true;
    const lid = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.16, 1.16, 0.16, 16)), chromeMat);
    lid.position.y = 2.76;
    const band = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.14, 1.14, 0.85, 16)), priceYellowMat);
    band.position.y = 1.4;
    g.add(body, lid, band);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mkt_can_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.35,
      baseZ: z,
      currentX: x,
      currentY: 1.35,
      currentZ: z,
      halfW: 1.14,
      halfH: 1.35,
      halfD: 1.14,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addCerealHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(2.65, 0.92, 0.72)),
      productMats[colorIdx % productMats.length],
    );
    box.position.y = 0.46;
    box.castShadow = true;
    const badge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.1, 0.44, 0.78)), priceYellowMat);
    badge.position.y = 0.48;
    g.add(box, badge);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mkt_box_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.46,
      baseZ: z,
      currentX: x,
      currentY: 0.46,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.54,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingMelon = (z: number, phaseOffset: number, speed = 1.5, colorIdx = 3) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.04, 16, 14)),
      productMats[colorIdx % productMats.length],
    );
    ball.castShadow = true;
    const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.11, 8, 18)), priceYellowMat);
    g.add(ball, band);
    const cx = getCenterX(z);
    g.position.set(cx, 1.04, z);
    group.add(g);

    obstacles.push({
      id: `mkt_roll_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.04,
      baseZ: z,
      currentX: cx,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addPaperRoll = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 18)), shelfBackMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 0.36, 12)), priceRedMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.72;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `mkt_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addSaleTagPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.52, 0.56)), chromeMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.3, 8)), chromeMat);
    rod.position.set(0, -2.15, 0);
    const sign = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.1, 1.45, 0.36)), priceRedMat);
    sign.position.set(0, -4.45, 0);
    const trim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.65, 0.9, 0.4)), priceYellowMat);
    trim.position.set(0, -4.45, 0);
    pivot.add(rod, sign, trim);
    group.add(frame);

    obstacles.push({
      id: `mkt_sale_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addJuiceSpill = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      spillMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `mkt_spill_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'こぼれたジュース！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const cracker = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), crackerMat);
      cracker.position.set(px, 0.68, pz);
      cracker.castShadow = true;
      cracker.receiveShadow = true;
      group.add(cracker);

      obstacles.push({
        id: `mkt_cracker_${z}_${i}`,
        kind: 'platform',
        mesh: cracker,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addCheckoutConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.42, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `mkt_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addBreadSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.98, 1.08, 0.34, 16)), priceRedMat);
    base.position.y = 0.17;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.24, 1.18, 0.26, 20)), priceYellowMat);
    top.position.y = 0.42;
    top.castShadow = true;
    padGroup.add(base, top);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `mkt_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addFreezerFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.9, 3.0, 3.2)), productMats[2]);
    housing.position.set(side * 6.5, 1.8, 0);
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.5, 1.8, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), chromeMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const coldMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.6 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), coldMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `mkt_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '冷凍庫の冷気！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addSoupCan(segment % 3, zCursor, segment);
        addCerealHurdle((segment + 1) % 3, zCursor - 16, segment + 2);
        addCheckoutConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addJuiceSpill(zCursor - 10, 22);
        addBreadSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingMelon(zCursor, segment * 1.3, 1.5, segment + 3);
        addSoupCan((segment + 2) % 3, zCursor - 22, segment + 1);
        addBreadSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addSaleTagPendulum(zCursor, segment * 0.85);
        addCerealHurdle(0, zCursor - 22, segment);
        addCerealHurdle(2, zCursor - 22, segment + 4);
        zCursor -= 50;
        break;
      case 4:
        addFreezerFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addPaperRoll(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addPaperRoll(zCursor, segment * 0.7);
        addJuiceSpill(zCursor - 24, 20);
        addSoupCan((segment + 1) % 3, zCursor - 44, segment + 2);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `mkt_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `mkt_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'supermarket',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 12: 遊園地 (Giant Amusement Park)
 * Giant mouse-eye scale festive promenade flanked by rotating Ferris wheels, striped carousel tents,
 * towering roller coaster steel arches, glowing carnival string lights, floating pastel balloons,
 * giant popcorn buckets, lollipop hurdles, cotton-candy syrup puddles & waffle stepping platforms!
 */
function buildProceduralAmusement(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 11.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const brickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.amusementBrick,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );
  const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffc83b, roughness: 0.25, metalness: 0.72 }));
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfff8ef, roughness: 0.45 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9e1e8, roughness: 0.3, metalness: 0.65 }));
  const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff1a8 }));
  const carnivalMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xff4f7b, roughness: 0.38 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3ec6ff, roughness: 0.38 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffca28, roughness: 0.38 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x9b5de5, roughness: 0.38 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.38 })),
  ];
  const syrupMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.amusementSyrup,
      roughness: 0.16,
      metalness: 0.08,
      emissive: 0xd93a7b,
      emissiveIntensity: 0.18,
    }),
  );
  const waffleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe3a857, roughness: 0.76 }));
  const grassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f6b58, roughness: 0.94 }));

  // 1. Festive Brick Promenade + Gold Carnival Side Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    brickMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const rail = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.28, 8, false)),
      goldMat,
    );
    group.add(rail);
  }

  const parkGround = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(280, L + 240)), grassMat);
  parkGround.rotation.x = -Math.PI / 2;
  parkGround.position.set(0, -1.8, -L / 2);
  group.add(parkGround);

  // Track spinning Ferris wheel rims so updateStageEffects animates them live!
  const ferrisWheels: THREE.Group[] = [];
  const wheelRimGeo = trackGeom(new THREE.TorusGeometry(13.5, 0.45, 8, 28));
  const wheelInnerGeo = trackGeom(new THREE.TorusGeometry(9.2, 0.28, 6, 24));
  const spokeGeo = trackGeom(new THREE.CylinderGeometry(0.18, 0.18, 27, 6));
  const gondolaGeo = trackGeom(new THREE.BoxGeometry(2.2, 2.0, 2.0));

  for (let z = -26; z > -L + 16; z -= 44) {
    const idx = Math.abs(Math.floor(z / 44));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const bx = cx + side * (wallHalfWidth + 9.2 + (idx % 2) * 2.2);
      const kind = (idx + (side === 1 ? 1 : 0)) % 3;

      if (kind === 0) {
        // Towering Giant Rotating Ferris Wheel!
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(bx + side * 4.5, 0, z);
        wheelGroup.rotation.y = side * 0.22;

        // A-frame support legs
        for (const s of [-1, 1] as const) {
          const leg = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.85, 22, 8)), whiteTrimMat);
          leg.position.set(0, 9.5, s * 4.8);
          leg.rotation.x = -s * 0.22;
          wheelGroup.add(leg);
        }

        const rotor = new THREE.Group();
        rotor.position.set(0, 18.2, 0);
        const rim = new THREE.Mesh(wheelRimGeo, goldMat);
        rim.rotation.y = Math.PI / 2;
        const inner = new THREE.Mesh(wheelInnerGeo, whiteTrimMat);
        inner.rotation.y = Math.PI / 2;
        rotor.add(rim, inner);

        for (let i = 0; i < 6; i++) {
          const spoke = new THREE.Mesh(spokeGeo, whiteTrimMat);
          spoke.rotation.x = (i * Math.PI) / 6;
          rotor.add(spoke);
        }
        for (let g = 0; g < 10; g++) {
          const ang = (g / 10) * Math.PI * 2;
          const gondola = new THREE.Mesh(gondolaGeo, carnivalMats[g % carnivalMats.length]);
          gondola.position.set(0, Math.sin(ang) * 13.5, Math.cos(ang) * 13.5);
          rotor.add(gondola);
        }
        wheelGroup.add(rotor);
        ferrisWheels.push(rotor);
        group.add(wheelGroup);
      } else if (kind === 1) {
        // Giant Colorful Carousel / Merry-Go-Round Pavilion
        const carousel = new THREE.Group();
        carousel.position.set(bx, -0.5, z);
        const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(7.2, 7.6, 1.4, 18)), goldMat);
        base.position.y = 0.7;
        const core = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(2.2, 2.4, 7.2, 14)), whiteTrimMat);
        core.position.y = 4.6;
        const tent = new THREE.Mesh(
          trackGeom(new THREE.ConeGeometry(8.2, 5.4, 12)),
          carnivalMats[idx % carnivalMats.length],
        );
        tent.position.y = 10.6;
        const finial = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.95, 10, 8)), goldMat);
        finial.position.y = 13.6;
        carousel.add(base, core, tent, finial);
        for (let p = 0; p < 6; p++) {
          const ang = (p / 6) * Math.PI * 2;
          const pole = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.16, 0.16, 6.8, 6)), goldMat);
          pole.position.set(Math.cos(ang) * 5.6, 4.6, Math.sin(ang) * 5.6);
          const horse = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(1.1, 1.1, 2.2)),
            carnivalMats[(p + idx) % carnivalMats.length],
          );
          horse.position.set(Math.cos(ang) * 5.6, 3.2 + (p % 2) * 1.1, Math.sin(ang) * 5.6);
          horse.rotation.y = -ang;
          carousel.add(pole, horse);
        }
        group.add(carousel);
      } else {
        // Giant Striped Carnival Ticket / Popcorn Booth
        const booth = new THREE.Group();
        booth.position.set(bx - side * 2.2, -0.3, z);
        booth.rotation.y = -side * Math.PI * 0.5;
        const body = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(9.0, 6.6, 5.6)),
          carnivalMats[(idx + 1) % carnivalMats.length],
        );
        body.position.y = 3.3;
        const win = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(6.8, 2.8, 0.3)), bulbMat);
        win.position.set(0, 3.9, 2.82);
        const roof = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(6.8, 3.8, 4)), carnivalMats[idx % carnivalMats.length]);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 8.4;
        booth.add(body, win, roof);
        group.add(booth);
      }

      // Tall lamp posts lining the midway
      const post = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.28, 0.36, 10.5, 8)), whiteTrimMat);
      post.position.set(cx + side * (wallHalfWidth + 2.0), 5.0, z + 10);
      const lamp = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.75, 10, 8)), bulbMat);
      lamp.position.set(cx + side * (wallHalfWidth + 2.0), 10.5, z + 10);
      group.add(post, lamp);
    }

    // Overhead glowing string-light festoons & roller-coaster arches!
    if (idx % 2 === 0) {
      const arch = new THREE.Mesh(
        trackGeom(new THREE.TorusGeometry(10.8, 0.52, 8, 22, Math.PI)),
        carnivalMats[idx % carnivalMats.length],
      );
      arch.position.set(cx, 8.8, z);
      group.add(arch);
    }
    const wire = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.06, 0.06, 18.0, 6)), whiteTrimMat);
    wire.rotation.z = Math.PI / 2;
    wire.position.set(cx, 10.2, z + 10);
    group.add(wire);
    for (let b = -3; b <= 3; b++) {
      const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.32, 8, 8)), b % 2 === 0 ? bulbMat : carnivalMats[(b + 6) % carnivalMats.length]);
      bulb.position.set(cx + b * 2.1, 10.0 - Math.abs(b) * 0.18, z + 10);
      group.add(bulb);
    }
  }

  // 3. Amusement Park Obstacles
  const addPopcornBucket = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const bucket = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(1.22, 0.92, 2.75, 14)),
      carnivalMats[colorIdx % carnivalMats.length],
    );
    bucket.position.y = 1.38;
    bucket.castShadow = true;
    const fluff = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(1.08, 0)), bulbMat);
    fluff.position.y = 2.85;
    g.add(bucket, fluff);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `am_pop_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.16,
      halfH: 1.4,
      halfD: 1.16,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addLollipopHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.18, 0.18, 2.6, 8)), whiteTrimMat);
    stick.rotation.z = Math.PI / 2;
    stick.position.y = 0.56;
    const candy = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.68, 0.68, 0.36, 16)),
      carnivalMats[colorIdx % carnivalMats.length],
    );
    candy.rotation.x = Math.PI / 2;
    candy.position.set(0.92, 0.62, 0);
    g.add(stick, candy);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `am_lolli_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.56,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBeachBall = (z: number, phaseOffset: number, speed = 1.5, colorIdx = 0) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.04, 16, 14)),
      carnivalMats[colorIdx % carnivalMats.length],
    );
    ball.castShadow = true;
    const stripe = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.14, 8, 18)), goldMat);
    g.add(ball, stripe);
    const cx = getCenterX(z);
    g.position.set(cx, 1.04, z);
    group.add(g);

    obstacles.push({
      id: `am_ball_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.04,
      baseZ: z,
      currentX: cx,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addCircusRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 18)), carnivalMats[0]);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), goldMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `am_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addCarnivalHammer = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.54, 0.56)), goldMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 4.3, 8)), whiteTrimMat);
    rod.position.set(0, -2.15, 0);
    const bell = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.15, 1.45, 14)), carnivalMats[2]);
    bell.position.set(0, -4.45, 0);
    pivot.add(rod, bell);
    group.add(frame);

    obstacles.push({
      id: `am_hammer_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addSyrupPuddle = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      syrupMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `am_syrup_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'あま〜いシロップ！',
    });

    const lanePattern = [1, 0, 2];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const waffle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), waffleMat);
      waffle.position.set(px, 0.68, pz);
      waffle.castShadow = true;
      waffle.receiveShadow = true;
      group.add(waffle);

      obstacles.push({
        id: `am_waffle_${z}_${i}`,
        kind: 'platform',
        mesh: waffle,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addAmusementConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.42, metalness: 0.12 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `am_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addBalloonSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), goldMat);
    base.position.y = 0.17;
    const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.24, 1.18, 0.24, 20)), carnivalMats[1]);
    cap.position.y = 0.4;
    padGroup.add(base, cap);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `am_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cap],
    });
  };

  const addCoasterWind = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const barrel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.75, 1.45, 2.2, 16)), carnivalMats[0]);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(barrel);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), goldMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `am_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'コースターの風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addPopcornBucket(segment % 3, zCursor, segment);
        addLollipopHurdle((segment + 1) % 3, zCursor - 16, segment + 1);
        addAmusementConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addSyrupPuddle(zCursor - 10, 22);
        addBalloonSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addBeachBall(zCursor, segment * 1.3, 1.5, segment);
        addPopcornBucket((segment + 2) % 3, zCursor - 22, segment + 2);
        addBalloonSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addCarnivalHammer(zCursor, segment * 0.85);
        addLollipopHurdle(0, zCursor - 22, segment);
        addLollipopHurdle(2, zCursor - 22, segment + 3);
        zCursor -= 50;
        break;
      case 4:
        addCoasterWind(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addCircusRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addCircusRoller(zCursor, segment * 0.7);
        addSyrupPuddle(zCursor - 24, 20);
        addPopcornBucket((segment + 1) % 3, zCursor - 44, segment + 1);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `am_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `am_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Floating pastel carnival balloons gently drifting on both sides!
  const balloonGeo = trackGeom(new THREE.SphereGeometry(1.15, 12, 10));
  const balloons: { mesh: THREE.Mesh; speedY: number; sway: number; phase: number; baseX: number }[] = [];
  for (let i = 0; i < 42; i++) {
    const bz = -Math.random() * L;
    const side = i % 2 === 0 ? 1 : -1;
    const bx = getCenterX(bz) + side * (5.8 + Math.random() * 14.0);
    const mesh = new THREE.Mesh(balloonGeo, carnivalMats[i % carnivalMats.length]);
    mesh.scale.set(0.95, 1.18, 0.95);
    mesh.position.set(bx, 3.0 + Math.random() * 16.0, bz);
    group.add(mesh);
    balloons.push({
      mesh,
      speedY: 0.55 + Math.random() * 0.95,
      sway: 0.55 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      baseX: bx,
    });
  }

  let animClock = 0;
  const updateStageEffects = (dt: number): void => {
    animClock += dt;
    for (const fw of ferrisWheels) {
      fw.rotation.x += dt * 0.28;
    }
    for (const bl of balloons) {
      bl.mesh.position.y += dt * bl.speedY;
      bl.mesh.position.x = bl.baseX + Math.sin(animClock * 0.9 + bl.phase) * bl.sway;
      if (bl.mesh.position.y > 24) bl.mesh.position.y = 2.0;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'amusement',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 13: F1サーキット (Giant F1 Grand Prix Circuit)
 * Winding asphalt circuit with alternating red-white rumble curbs, giant red/white tire barriers,
 * towering spectator grandstands, parked giant F1 cars, overhead starting-gantry light bridges,
 * stadium floodlight towers & dual-side bursting chrysanthemum FIREWORKS throughout the return leg!
 */
function buildProceduralF1(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.8) * 12.2;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.f1Asphalt,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.88 }));
  const curbRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe62e2e, roughness: 0.42 }));
  const curbWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.42 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.25, metalness: 0.78 }));
  const turfMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26543a, roughness: 0.96 }));
  const standConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.85 }));
  const floodGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8df }));
  const redLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  const oilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.storageOil,
      roughness: 0.14,
      metalness: 0.35,
    }),
  );
  const f1BodyMats = [
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0xe62e2e, roughness: 0.2, metalness: 0.35, clearcoat: 0.9 })), // Ferrari red
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0x1488e8, roughness: 0.2, metalness: 0.35, clearcoat: 0.9 })), // racing blue
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0xff8c1a, roughness: 0.2, metalness: 0.35, clearcoat: 0.9 })), // papaya orange
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0x26c6b8, roughness: 0.2, metalness: 0.35, clearcoat: 0.9 })), // teal GP
  ];
  const crowdMats = [
    trackMat(new THREE.MeshBasicMaterial({ color: 0xff4d4f })),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffd043 })),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x4ecdc4 })),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x6ea8fe })),
  ];

  // Crisp sponsor banner textures
  const sponsorLabels = ['CHEESE GP', 'MOUSE F1', 'TURBO RUN'];
  const sponsorTextures = sponsorLabels.map((txt, idx) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = idx === 0 ? '#e62e2e' : idx === 1 ? '#111827' : '#ff9800';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillRect(0, 118, 512, 10);
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(tex);
    return tex;
  });

  // 1. Dark Racing Asphalt Ribbon with Red-White Rumble Curbs
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    asphaltMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  // Guardrails / catch-rail edge tubing
  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.96);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.28, 8, false)),
      steelMat,
    );
    group.add(bar);
  }

  const infield = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(280, L + 220)), turfMat);
  infield.rotation.x = -Math.PI / 2;
  infield.position.set(0, -0.9, -L / 2);
  group.add(infield);

  // Helper: Giant mouse-eye scale sleek F1 race car parked beside the track!
  const buildGiantF1Car = (mat: THREE.Material): THREE.Group => {
    const car = new THREE.Group();
    const chassis = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.2, 1.35, 11.4)), mat);
    chassis.position.set(0, 1.45, 0);
    const nose = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.7, 0.85, 4.2)), mat);
    nose.position.set(0, 1.15, 7.2);
    const fWing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.6, 0.32, 1.8)), curbWhiteMat);
    fWing.position.set(0, 0.65, 8.6);
    const rWing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.8, 0.38, 1.6)), curbWhiteMat);
    rWing.position.set(0, 3.6, -5.0);
    const rPost = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.55, 2.2, 1.2)), mat);
    rPost.position.set(0, 2.4, -4.9);
    const airbox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.3, 1.5, 2.8)), mat);
    airbox.position.set(0, 2.6, -0.9);
    const helmet = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.75, 10, 8)), floodGlowMat);
    helmet.position.set(0, 2.55, 0.9);
    car.add(chassis, nose, fWing, rWing, rPost, airbox, helmet);

    // 4 massive slick F1 wheels dwarfing the mouse runner
    const wheelGeo = trackGeom(new THREE.CylinderGeometry(1.32, 1.32, 1.35, 14));
    for (const wx of [-2.2, 2.2]) {
      for (const wz of [4.8, -4.2]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 1.32, wz);
        car.add(w);
      }
    }
    return car;
  };

  // 2. Flanking Red-White Tire Barriers, Towering Grandstands, Parked F1 Cars & Gantry Light Bridges
  const barrierTireGeo = trackGeom(new THREE.CylinderGeometry(1.18, 1.18, 1.0, 12));
  const spectatorGeo = trackGeom(new THREE.BoxGeometry(1.1, 1.3, 1.1));

  for (let z = -18; z > -L + 10; z -= 24) {
    const idx = Math.abs(Math.floor(z / 24));
    const cx = getCenterX(z);
    const nextCx = getCenterX(z - 24);
    const yaw = Math.atan2(nextCx - cx, -24);

    for (const side of [-1, 1] as const) {
      // Stacked Red & White Tire Barrier Walls framing BOTH edges
      for (let t = 0; t < 2; t++) {
        const tire = new THREE.Mesh(barrierTireGeo, (idx + t) % 2 === 0 ? curbRedMat : curbWhiteMat);
        tire.position.set(cx + side * (wallHalfWidth + 2.3), 0.5 + t * 1.02, z - 4);
        group.add(tire);
        const tire2 = new THREE.Mesh(barrierTireGeo, (idx + t + 1) % 2 === 0 ? curbRedMat : curbWhiteMat);
        tire2.position.set(cx + side * (wallHalfWidth + 2.3), 0.5 + t * 1.02, z + 4);
        group.add(tire2);
      }

      // Towering packed grandstand bleachers soaring high behind tire barriers!
      if (idx % 2 === 0) {
        const stand = new THREE.Group();
        stand.position.set(cx + side * (wallHalfWidth + 14.5), 0, z);
        stand.rotation.y = yaw;
        for (let row = 0; row < 4; row++) {
          const step = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.2, 2.4, 24)), standConcreteMat);
          step.position.set(side * row * 3.6, 1.6 + row * 2.8, 0);
          stand.add(step);
          // Vibrant tiny spectator crowd dots filling each grandstand tier
          for (let sp = -4; sp <= 4; sp++) {
            const dot = new THREE.Mesh(spectatorGeo, crowdMats[(idx + row + sp + 12) % crowdMats.length]);
            dot.position.set(side * row * 3.6 - side * 0.8, 3.2 + row * 2.8, sp * 2.4);
            stand.add(dot);
          }
        }
        // Grandstand awning roof overhead
        const roof = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(16.5, 0.7, 25)), curbWhiteMat);
        roof.position.set(side * 5.2, 16.5, 0);
        stand.add(roof);
        group.add(stand);
      } else if (idx % 4 === 1) {
        // Giant parked F1 car right alongside the track for jaw-dropping mouse-eye scale!
        const f1Car = buildGiantF1Car(f1BodyMats[idx % f1BodyMats.length]);
        f1Car.position.set(cx + side * (wallHalfWidth + 7.2), -0.1, z);
        f1Car.rotation.y = yaw + (side === 1 ? Math.PI : 0);
        group.add(f1Car);
      }

      // Tall Stadium Floodlight Towers lighting up the twilight circuit!
      if (idx % 3 === 0) {
        const pole = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.38, 0.55, 22, 8)), steelMat);
        pole.position.set(cx + side * (wallHalfWidth + 10.2), 11.0, z + 6);
        const lampBar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.2, 1.6, 1.2)), floodGlowMat);
        lampBar.position.set(cx + side * (wallHalfWidth + 9.2), 22.0, z + 6);
        group.add(pole, lampBar);
      }
    }

    // Overhead F1 Starting Gantry & Sponsor Bridge every ~96m
    if (idx > 0 && idx % 4 === 0) {
      const gantry = new THREE.Group();
      gantry.position.set(cx, 0, z);
      for (const side of [-1, 1] as const) {
        const leg = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.1, 15.0, 1.1)), steelMat);
        leg.position.set(side * 8.6, 7.5, 0);
        gantry.add(leg);
      }
      const spanMat = trackMat(
        new THREE.MeshBasicMaterial({ map: sponsorTextures[(idx / 4) % sponsorTextures.length], side: THREE.DoubleSide }),
      );
      const board = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(18.6, 3.6, 1.4)), spanMat);
      board.position.set(0, 13.8, 0);
      gantry.add(board);
      // Iconic 5 red starting gantry lights
      for (let l = -2; l <= 2; l++) {
        const light = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.45, 8, 8)), redLightMat);
        light.position.set(l * 2.2, 11.4, 0.85);
        gantry.add(light);
      }
      group.add(gantry);
    }
  }

  // 3. F1 Circuit Obstacles
  const addTireStack = (lane: number, z: number) => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(1.12, 1.12, 0.88, 16)),
        i === 1 ? curbRedMat : tireMat,
      );
      t.position.y = 0.44 + i * 0.9;
      t.castShadow = true;
      g.add(t);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `f1_tire_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.35,
      baseZ: z,
      currentX: x,
      currentY: 1.35,
      currentZ: z,
      halfW: 1.14,
      halfH: 1.35,
      halfD: 1.14,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addFrontWingHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const wing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.42, 0.82)), curbRedMat);
    wing.position.y = 0.48;
    wing.castShadow = true;
    for (const side of [-1, 1] as const) {
      const end = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.9, 0.95)), curbWhiteMat);
      end.position.set(side * 1.34, 0.56, 0);
      g.add(end);
    }
    g.add(wing);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `f1_wing_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.48,
      baseZ: z,
      currentX: x,
      currentY: 0.48,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.54,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingWheel = (z: number, phaseOffset: number, speed = 1.58) => {
    const g = new THREE.Group();
    const wheel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.04, 1.04, 0.95, 16)), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.castShadow = true;
    const rim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.68, 0.14, 8, 16)), curbRedMat);
    rim.rotation.y = Math.PI / 2;
    g.add(wheel, rim);
    const cx = getCenterX(z);
    g.position.set(cx, 1.04, z);
    group.add(g);

    obstacles.push({
      id: `f1_wheel_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.04,
      baseZ: z,
      currentX: cx,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addAxleRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.76, 0.76, 3.25, 16)), steelMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 0.95, 0.42, 14)), tireMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.68;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `f1_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.2,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addPitSignPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.52, 0.56)), steelMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.3, 8)), steelMat);
    rod.position.set(0, -2.15, 0);
    const sign = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.1, 1.45, 0.36)), curbRedMat);
    sign.position.set(0, -4.45, 0);
    const trim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.5, 0.85, 0.4)), curbWhiteMat);
    trim.position.set(0, -4.45, 0);
    pivot.add(rod, sign, trim);
    group.add(frame);

    obstacles.push({
      id: `f1_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.78,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addOilSlick = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      oilMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `f1_oil_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'オイルだまり！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const ramp = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), curbWhiteMat);
      ramp.position.set(px, 0.68, pz);
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      group.add(ramp);

      obstacles.push({
        id: `f1_ramp_${z}_${i}`,
        kind: 'platform',
        mesh: ramp,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addPitConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.42, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `f1_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addTurboSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.98, 1.08, 0.34, 16)), curbRedMat);
    base.position.y = 0.17;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.24, 1.18, 0.24, 20)), floodGlowMat);
    top.position.y = 0.4;
    padGroup.add(base, top);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `f1_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addDownforceFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const jet = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.75, 1.35, 2.4, 16)), f1BodyMats[0]);
    jet.rotation.z = Math.PI / 2;
    jet.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(jet);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.5, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), steelMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `f1_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'ダウンフォース風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addTireStack(segment % 3, zCursor);
        addFrontWingHurdle((segment + 1) % 3, zCursor - 16);
        addPitConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addOilSlick(zCursor - 10, 22);
        addTurboSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingWheel(zCursor, segment * 1.3, 1.58);
        addTireStack((segment + 2) % 3, zCursor - 22);
        addTurboSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addPitSignPendulum(zCursor, segment * 0.85);
        addFrontWingHurdle(0, zCursor - 22);
        addFrontWingHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addDownforceFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addAxleRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addAxleRoller(zCursor, segment * 0.7);
        addOilSlick(zCursor - 24, 20);
        addTireStack((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `f1_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `f1_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Dual-side Grand Prix FIREWORKS launching throughout the RETURN leg (isReturn || isClear)!
  const fwPalette = [0xffd23f, 0xff4d6d, 0x3ec6ff, 0xffffff, 0x56f09f, 0xff8c1a];
  const sparkCountPerShell = 18;
  const sparkGeo = trackGeom(new THREE.SphereGeometry(0.42, 6, 6));
  const rocketGeo = trackGeom(new THREE.CylinderGeometry(0.18, 0.26, 1.6, 6));
  const shells: {
    side: -1 | 1;
    phase: 'idle' | 'rise' | 'burst';
    timer: number;
    cooldown: number;
    originX: number;
    originZ: number;
    targetY: number;
    rocket: THREE.Mesh;
    sparks: THREE.Mesh[];
    dirs: THREE.Vector3[];
    mat: THREE.MeshBasicMaterial;
  }[] = [];

  for (let i = 0; i < 10; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: fwPalette[i % fwPalette.length],
        transparent: true,
        opacity: 0,
      }),
    );
    const rocket = new THREE.Mesh(rocketGeo, mat);
    rocket.visible = false;
    group.add(rocket);
    const sparks: THREE.Mesh[] = [];
    const dirs: THREE.Vector3[] = [];
    for (let s = 0; s < sparkCountPerShell; s++) {
      const sp = new THREE.Mesh(sparkGeo, mat);
      sp.visible = false;
      group.add(sp);
      sparks.push(sp);
      const phi = Math.acos(1 - (2 * (s + 0.5)) / sparkCountPerShell);
      const theta = Math.PI * (1 + Math.sqrt(5)) * s;
      dirs.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)));
    }
    shells.push({
      side,
      phase: 'idle',
      timer: 0,
      cooldown: i * 0.28,
      originX: 0,
      originZ: 0,
      targetY: 22,
      rocket,
      sparks,
      dirs,
      mat,
    });
  }

  let burstSoundCooldown = 0;
  const updateStageEffects = (
    dt: number,
    isReturn: boolean,
    _playerDistRatio: number,
    playerZ: number,
    isClear: boolean,
    onBurst?: () => void,
  ): void => {
    const fireworksActive = isReturn || isClear;
    burstSoundCooldown = Math.max(0, burstSoundCooldown - dt);

    for (const sh of shells) {
      if (sh.phase === 'idle') {
        if (!fireworksActive) continue;
        sh.cooldown -= dt;
        if (sh.cooldown <= 0) {
          sh.phase = 'rise';
          sh.timer = 0;
          const aheadZ = playerZ - (24 + Math.random() * 34);
          sh.originZ = aheadZ;
          sh.originX = getCenterX(aheadZ) + sh.side * (13 + Math.random() * 11);
          sh.targetY = 17 + Math.random() * 13;
          sh.mat.opacity = 1;
          sh.mat.color.setHex(fwPalette[Math.floor(Math.random() * fwPalette.length)]);
          sh.rocket.visible = true;
          sh.rocket.position.set(sh.originX, 2, sh.originZ);
          for (const sp of sh.sparks) sp.visible = false;
        }
      } else if (sh.phase === 'rise') {
        sh.timer += dt;
        const p = Math.min(1, sh.timer / 0.56);
        const y = 2 + (sh.targetY - 2) * (1 - Math.pow(1 - p, 2));
        sh.rocket.position.set(sh.originX, y, sh.originZ);
        if (p >= 1) {
          sh.phase = 'burst';
          sh.timer = 0;
          sh.rocket.visible = false;
          for (const sp of sh.sparks) {
            sp.visible = true;
            sp.position.set(sh.originX, sh.targetY, sh.originZ);
            sp.scale.setScalar(1.38);
          }
          if (burstSoundCooldown <= 0 && onBurst) {
            onBurst();
            burstSoundCooldown = 0.25;
          }
        }
      } else {
        sh.timer += dt;
        const p = Math.min(1, sh.timer / 1.45);
        const ease = 1 - Math.pow(1 - p, 2.2);
        sh.mat.opacity = Math.max(0, 1 - p * 1.05);
        for (let s = 0; s < sh.sparks.length; s++) {
          const d = sh.dirs[s];
          const sp = sh.sparks[s];
          sp.position.set(
            sh.originX + d.x * ease * 10.5,
            sh.targetY + d.y * ease * 10.5 - p * p * 3.8,
            sh.originZ + d.z * ease * 10.5,
          );
          sp.scale.setScalar(Math.max(0.25, 1.38 * (1 - p * 0.65)));
        }
        if (p >= 1) {
          sh.phase = 'idle';
          sh.cooldown = 0.25 + Math.random() * 0.65;
          for (const sp of sh.sparks) sp.visible = false;
        }
      }
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'f1',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 14: 氷の世界 (Giant Frozen Ice World)
 * Glossy crystalline blue-white ice runway with slippery drift physics for BOTH mice AND the black cat,
 * towering translucent icebergs & spires, snow-capped pine trees, igloos, giant snowmen, icicle arches,
 * falling snowflakes, freezing water crevices & floating ice-floe stepping stones!
 */
function buildProceduralIce(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 11.8;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const iceFloorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.iceSurface,
      roughness: 0.12,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );
  const iceCrystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8be0ff,
      roughness: 0.15,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
      clearcoat: 0.9,
    }),
  );
  const iceSolidMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbef0ff, roughness: 0.22, metalness: 0.12 }),
  );
  const snowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.88 }));
  const pineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c6e68, roughness: 0.86 }));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94 }));
  const carrotMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xff7b1c, roughness: 0.55 }));
  const scarfRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.75 }));
  const coalMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1a1e24 }));
  const slushMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.iceSlush,
      roughness: 0.18,
      metalness: 0.18,
      emissive: 0x1d70a3,
      emissiveIntensity: 0.2,
    }),
  );
  const flakeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 }),
  );

  // 1. Glossy Crystalline Glacier Ice Runway + Frost Crystal Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    iceFloorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.94);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.3, 8, false)),
      iceCrystalMat,
    );
    group.add(bar);
  }

  // Deep snowy arctic plain below the ice runway
  const snowField = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(280, L + 240)), snowMat);
  snowField.rotation.x = -Math.PI / 2;
  snowField.position.set(0, -1.6, -L / 2);
  group.add(snowField);

  // 2. Giant Mouse-Eye Scale Icebergs, Snow-Capped Pines, Igloos, Snowmen & Icicle Arches
  for (let z = -20; z > -L + 12; z -= 28) {
    const idx = Math.abs(Math.floor(z / 28));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 6.4 + (idx % 2) * 2.2);
      const kind = (idx + (side === 1 ? 1 : 0)) % 4;

      if (kind === 0) {
        // Towering jagged translucent crystal ice spires!
        const spire = new THREE.Group();
        spire.position.set(sx, -1.0, z);
        const h1 = 14 + (idx % 3) * 5;
        const c1 = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(4.2, h1, 6)), iceCrystalMat);
        c1.position.y = h1 * 0.5;
        c1.rotation.z = side * -0.14;
        const c2 = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(2.8, h1 * 0.68, 6)), iceSolidMat);
        c2.position.set(-side * 2.4, h1 * 0.32, 2.2);
        c2.rotation.z = side * 0.18;
        spire.add(c1, c2);
        group.add(spire);
      } else if (kind === 1) {
        // Giant snow-capped pine tree!
        const tree = new THREE.Group();
        tree.position.set(sx, -1.0, z);
        const trunk = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.85, 1.15, 6.2, 8)), trunkMat);
        trunk.position.y = 3.1;
        tree.add(trunk);
        for (let t = 0; t < 3; t++) {
          const r = 4.6 - t * 1.1;
          const cone = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(r, 6.2, 9)), pineMat);
          cone.position.y = 7.4 + t * 4.2;
          const cap = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(r * 0.86, 2.8, 9)), snowMat);
          cap.position.y = 9.2 + t * 4.2;
          tree.add(cone, cap);
        }
        group.add(tree);
      } else if (kind === 2) {
        // Giant cozy snow igloo!
        const igloo = new THREE.Group();
        igloo.position.set(sx + side * 1.4, -0.8, z);
        igloo.rotation.y = -side * Math.PI * 0.5;
        const dome = new THREE.Mesh(
          trackGeom(new THREE.SphereGeometry(5.6, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
          snowMat,
        );
        const tunnel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(2.0, 2.2, 3.8, 12)), iceSolidMat);
        tunnel.rotation.x = Math.PI / 2;
        tunnel.position.set(0, 1.2, 5.2);
        const doorHole = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.45, 1.45, 0.5, 12)), coalMat);
        doorHole.rotation.x = Math.PI / 2;
        doorHole.position.set(0, 1.0, 7.0);
        igloo.add(dome, tunnel, doorHole);
        group.add(igloo);
      } else {
        // Giant friendly Snowman looking over the track!
        const man = new THREE.Group();
        man.position.set(sx, -0.6, z);
        man.rotation.y = -side * Math.PI * 0.42;
        const b1 = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(3.4, 14, 12)), snowMat);
        b1.position.y = 2.8;
        const b2 = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(2.5, 14, 12)), snowMat);
        b2.position.y = 7.4;
        const scarf = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.85, 0.48, 8, 16)), scarfRedMat);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 9.5;
        const head = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.85, 14, 12)), snowMat);
        head.position.y = 11.2;
        const nose = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.42, 2.2, 8)), carrotMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(0, 11.2, 2.4);
        for (const es of [-0.6, 0.6]) {
          const eye = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.24, 8, 8)), coalMat);
          eye.position.set(es, 11.75, 1.65);
          man.add(eye);
        }
        man.add(b1, b2, scarf, head, nose);
        group.add(man);
      }
    }

    // Sparkling overhead frozen crystal arch!
    if (idx > 0 && idx % 5 === 0) {
      const arch = new THREE.Mesh(
        trackGeom(new THREE.TorusGeometry(10.8, 0.85, 8, 20, Math.PI)),
        iceCrystalMat,
      );
      arch.position.set(cx, 7.6, z);
      group.add(arch);
    }
  }

  // 3. Ice Course Obstacles
  const addIceCube = (lane: number, z: number) => {
    const g = new THREE.Group();
    const cube = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.25, 2.4, 2.25)), iceCrystalMat);
    cube.position.y = 1.2;
    cube.castShadow = true;
    const cap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.3, 0.36, 2.3)), snowMat);
    cap.position.y = 2.48;
    g.add(cube, cap);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `ice_cube_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.3,
      baseZ: z,
      currentX: x,
      currentY: 1.3,
      currentZ: z,
      halfW: 1.15,
      halfH: 1.35,
      halfD: 1.15,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addIcicleHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const log = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.32, 0.42, 2.65, 8)), iceSolidMat);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.56;
    log.castShadow = true;
    g.add(log);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `ice_hurdle_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.56,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingSnowball = (z: number, phaseOffset: number, speed = 1.5) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 16, 14)), snowMat);
    ball.castShadow = true;
    const belt = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.1, 8, 16)), iceCrystalMat);
    g.add(ball, belt);
    const cx = getCenterX(z);
    g.position.set(cx, 1.06, z);
    group.add(g);

    obstacles.push({
      id: `ice_snow_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.06,
      baseZ: z,
      currentX: cx,
      currentY: 1.06,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addIceRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 16)), iceSolidMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), iceCrystalMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `ice_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addIciclePendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.54, 0.56)), iceSolidMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 4.1, 8)), iceSolidMat);
    rod.position.set(0, -2.05, 0);
    const spike = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.92, 2.0, 10)), iceCrystalMat);
    spike.rotation.x = Math.PI;
    spike.position.set(0, -4.45, 0);
    pivot.add(rod, spike);
    group.add(frame);

    obstacles.push({
      id: `ice_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addIceCrevice = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      slushMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `ice_pool_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'こおりの割れ目！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const floe = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), snowMat);
      floe.position.set(px, 0.68, pz);
      floe.castShadow = true;
      floe.receiveShadow = true;
      group.add(floe);

      obstacles.push({
        id: `ice_floe_${z}_${i}`,
        kind: 'platform',
        mesh: floe,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addIceConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.32, metalness: 0.16 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `ice_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addSnowSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), iceCrystalMat);
    base.position.y = 0.17;
    const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.24, 1.18, 0.24, 20)), snowMat);
    cap.position.y = 0.4;
    padGroup.add(base, cap);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `ice_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cap],
    });
  };

  const addBlizzardFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const tunnel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.8, 1.5, 2.2, 16)), iceSolidMat);
    tunnel.rotation.z = Math.PI / 2;
    tunnel.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(tunnel);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), iceCrystalMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `ice_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '吹雪の強風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addIceCube(segment % 3, zCursor);
        addIcicleHurdle((segment + 1) % 3, zCursor - 16);
        addIceConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addIceCrevice(zCursor - 10, 22);
        addSnowSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingSnowball(zCursor, segment * 1.3, 1.5);
        addIceCube((segment + 2) % 3, zCursor - 22);
        addSnowSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addIciclePendulum(zCursor, segment * 0.85);
        addIcicleHurdle(0, zCursor - 22);
        addIcicleHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addBlizzardFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addIceRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addIceRoller(zCursor, segment * 0.7);
        addIceCrevice(zCursor - 24, 20);
        addIceCube((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `ice_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `ice_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Gently falling fluffy snowflakes across the entire arctic sky!
  const flakeGeo = trackGeom(new THREE.OctahedronGeometry(0.28, 0));
  const flakes: { mesh: THREE.Mesh; speedY: number; sway: number; phase: number; baseX: number }[] = [];
  for (let i = 0; i < 95; i++) {
    const fz = -Math.random() * L;
    const fx = getCenterX(fz) + (Math.random() - 0.5) * 44;
    const mesh = new THREE.Mesh(flakeGeo, flakeMat);
    mesh.scale.setScalar(0.55 + Math.random() * 0.9);
    mesh.position.set(fx, Math.random() * 22, fz);
    group.add(mesh);
    flakes.push({
      mesh,
      speedY: 1.8 + Math.random() * 2.4,
      sway: 0.9 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      baseX: fx,
    });
  }

  let snowClock = 0;
  const updateStageEffects = (dt: number): void => {
    snowClock += dt;
    for (const f of flakes) {
      f.mesh.position.y -= dt * f.speedY;
      f.mesh.position.x = f.baseX + Math.sin(snowClock * 0.85 + f.phase) * f.sway;
      if (f.mesh.position.y < 0.2) f.mesh.position.y = 22;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'ice',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

function buildProceduralJungle(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 11.2;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Rich tropical rainforest materials
  const dirtMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.jungleDirt, roughness: 0.9, metalness: 0.04 }),
  );
  const forestFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x264b21, roughness: 0.95 }),
  );
  const barkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d3420, roughness: 0.94 }));
  const mossBarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x445932, roughness: 0.92 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22662a, roughness: 0.78 }));
  const leafBrightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4aa336, roughness: 0.72 }));
  const vineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7a2c, roughness: 0.85 }));
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x707466, roughness: 0.9 }));
  const bambooMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f8c3a, roughness: 0.56 }));
  const coconutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c381c, roughness: 0.88 }));
  const flowerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xff623b, emissive: 0x521808, emissiveIntensity: 0.28, roughness: 0.6 }),
  );
  const flowerCoreMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffd54a, roughness: 0.5 }));
  const mudMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.jungleMud,
      roughness: 0.24,
      metalness: 0.14,
    }),
  );
  const sporeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xe6ff7a, transparent: true, opacity: 0.82 }),
  );

  // 1. Winding mossy jungle dirt trail + bamboo & vine side rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    dirtMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.95);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.36, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.32, 8, false)),
      mossBarkMat,
    );
    group.add(bar);
  }

  // Vast jungle floor underneath
  const groundPlane = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(300, L + 240)), forestFloorMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.set(0, -1.5, -L / 2);
  group.add(groundPlane);

  // 2. Giant mouse-eye scale rainforest trees, hanging vines, giant ferns, ancient ruins & jungle flowers
  for (let z = -18; z > -L + 12; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 6.6 + (idx % 3) * 1.9);
      const kind = (idx + (side === 1 ? 1 : 0)) % 4;

      if (kind === 0) {
        // Towering giant jungle tree with lush canopy & drooping vines
        const tree = new THREE.Group();
        tree.position.set(sx, -1.4, z);
        const h = 24 + (idx % 3) * 6;
        const trunk = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.5, 2.7, h, 10)), barkMat);
        trunk.position.y = h * 0.5;
        trunk.castShadow = true;
        tree.add(trunk);

        // Thick mossy buttress roots gripping the earth
        for (let r = 0; r < 3; r++) {
          const root = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(1.4, 5.2, 6)), mossBarkMat);
          const ang = (r * Math.PI * 2) / 3 + side * 0.5;
          root.position.set(Math.cos(ang) * 2.2, 2.2, Math.sin(ang) * 2.2);
          root.rotation.z = -Math.cos(ang) * 0.45;
          root.rotation.x = Math.sin(ang) * 0.45;
          tree.add(root);
        }

        // Broad canopy layers framing the sky
        const cap1 = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(7.2, 12, 10)), leafDarkMat);
        cap1.scale.set(1.25, 0.58, 1.15);
        cap1.position.set(-side * 2.4, h - 1.5, 0);
        const cap2 = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(5.6, 10, 8)), leafBrightMat);
        cap2.scale.set(1.15, 0.62, 1.1);
        cap2.position.set(side * 1.6, h + 1.8, 1.5);
        tree.add(cap1, cap2);

        // Hanging liana vine from branch
        const vine = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.18, 0.14, 14, 6)), vineMat);
        vine.position.set(-side * 5.2, h - 9.0, 0.6);
        vine.rotation.z = side * 0.14;
        tree.add(vine);
        group.add(tree);
      } else if (kind === 1) {
        // Giant tropical fern cluster towering over the mouse!
        const fern = new THREE.Group();
        fern.position.set(sx - side * 1.4, -0.4, z);
        for (let f = 0; f < 5; f++) {
          const ang = (f * Math.PI * 2) / 5 + 0.3;
          const frond = new THREE.Mesh(
            trackGeom(new THREE.ConeGeometry(1.6, 8.8, 5)),
            f % 2 === 0 ? leafBrightMat : leafDarkMat,
          );
          frond.scale.set(0.32, 1.0, 1.2);
          frond.position.set(Math.cos(ang) * 2.5, 3.2, Math.sin(ang) * 2.5);
          frond.rotation.z = -Math.cos(ang) * 0.85;
          frond.rotation.x = Math.sin(ang) * 0.85;
          fern.add(frond);
        }
        group.add(fern);
      } else if (kind === 2) {
        // Mossy ancient stone temple ruin pillar / idol
        const ruin = new THREE.Group();
        ruin.position.set(sx, -1.2, z);
        const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.4, 2.2, 4.4)), stoneMat);
        base.position.y = 1.1;
        const col = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.6, 13.5, 2.6)), stoneMat);
        col.position.y = 8.4;
        col.rotation.z = side * 0.05;
        const cap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.8, 1.4, 3.8)), mossBarkMat);
        cap.position.y = 15.2;
        ruin.add(base, col, cap);
        group.add(ruin);
      } else {
        // Giant vibrant tropical rafflesia/hibiscus flower bush
        const bush = new THREE.Group();
        bush.position.set(sx - side * 1.0, -0.3, z);
        const mound = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(3.8, 10, 8)), leafDarkMat);
        mound.scale.set(1.2, 0.72, 1.2);
        mound.position.y = 1.6;
        bush.add(mound);
        const core = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.1, 10, 8)), flowerCoreMat);
        core.position.set(-side * 1.1, 3.8, 0.5);
        bush.add(core);
        for (let p = 0; p < 5; p++) {
          const ang = (p * Math.PI * 2) / 5;
          const petal = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.2, 8, 6)), flowerMat);
          petal.scale.set(1.3, 0.35, 0.9);
          petal.position.set(
            -side * 1.1 + Math.cos(ang) * 1.65,
            3.7,
            0.5 + Math.sin(ang) * 1.65,
          );
          petal.rotation.y = -ang;
          bush.add(petal);
        }
        group.add(bush);
      }
    }

    // Occasional overhead canopy arch with draping vines
    if (idx % 4 === 2) {
      const archPts = [
        new THREE.Vector3(cx - 10.5, 0, z),
        new THREE.Vector3(cx - 8.2, 11.5, z),
        new THREE.Vector3(cx, 13.8, z),
        new THREE.Vector3(cx + 8.2, 11.5, z),
        new THREE.Vector3(cx + 10.5, 0, z),
      ];
      const bough = new THREE.Mesh(
        trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 22, 0.85, 8, false)),
        barkMat,
      );
      group.add(bough);
      for (const vx of [-5.2, 0, 5.2]) {
        const drape = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.1, 5.8, 6)), vineMat);
        drape.position.set(cx + vx, 10.2, z);
        group.add(drape);
      }
    }
  }

  // 3. Jungle Obstacles & Gimmicks
  const addMossBoulder = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const rock = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(1.5, 1)), stoneMat);
    rock.scale.set(1.05, 1.12, 0.96);
    rock.position.y = 1.38;
    rock.castShadow = true;
    const mossCap = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.28, 10, 8)), leafBrightMat);
    mossCap.scale.set(1.05, 0.34, 1.0);
    mossCap.position.y = 2.48;
    g.add(rock, mossCap);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `jg_rock_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.35,
      halfH: 1.5,
      halfD: 1.25,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBambooHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const log = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.46, 0.46, 2.75, 12)), bambooMat);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.46;
    log.castShadow = true;
    g.add(log);
    for (const side of [-1, 1] as const) {
      const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.48, 0.08, 6, 14)), vineMat);
      band.rotation.y = Math.PI / 2;
      band.position.set(side * 0.9, 0.46, 0);
      g.add(band);
    }
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `jg_hurdle_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.56,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingCoconut = (z: number, phaseOffset: number, speed = 1.48) => {
    const g = new THREE.Group();
    const nut = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 16, 14)), coconutMat);
    nut.castShadow = true;
    const stripe = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.0, 0.11, 8, 16)), mossBarkMat);
    g.add(nut, stripe);
    const cx = getCenterX(z);
    g.position.set(cx, 1.06, z);
    group.add(g);

    obstacles.push({
      id: `jg_nut_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.06,
      baseZ: z,
      currentX: cx,
      currentY: 1.06,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addLogRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const log = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 16)), barkMat);
    log.rotation.z = Math.PI / 2;
    log.castShadow = true;
    rotor.add(log);
    for (const side of [-1, 1] as const) {
      const moss = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), leafBrightMat);
      moss.rotation.z = Math.PI / 2;
      moss.position.x = side * 1.65;
      rotor.add(moss);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `jg_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addVinePendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.56, 0.58)), barkMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const vine = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 4.1, 8)), vineMat);
    vine.position.set(0, -2.05, 0);
    const stone = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(1.05, 0)), stoneMat);
    stone.position.set(0, -4.45, 0);
    pivot.add(vine, stone);
    group.add(frame);

    obstacles.push({
      id: `jg_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.68,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addMudSwamp = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      mudMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `jg_mud_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '泥ぬま！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const raft = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), barkMat);
      raft.position.set(px, 0.68, pz);
      raft.castShadow = true;
      raft.receiveShadow = true;
      group.add(raft);

      obstacles.push({
        id: `jg_raft_${z}_${i}`,
        kind: 'platform',
        mesh: raft,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addJungleConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.34, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `jg_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addLeafSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const stem = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.65, 0.9, 0.36, 12)), barkMat);
    stem.position.y = 0.18;
    const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.28, 1.16, 0.24, 18)), leafBrightMat);
    cap.position.y = 0.42;
    padGroup.add(stem, cap);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `jg_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cap],
    });
  };

  const addJungleGust = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const hollow = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.8, 1.5, 2.2, 16)), stoneMat);
    hollow.rotation.z = Math.PI / 2;
    hollow.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(hollow);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), leafBrightMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe6ffd2, transparent: true, opacity: 0.62 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `jg_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'ジャングルの突風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addMossBoulder(segment % 3, zCursor);
        addBambooHurdle((segment + 1) % 3, zCursor - 16);
        addJungleConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addMudSwamp(zCursor - 10, 22);
        addLeafSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingCoconut(zCursor, segment * 1.3, 1.48);
        addMossBoulder((segment + 2) % 3, zCursor - 22);
        addLeafSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addVinePendulum(zCursor, segment * 0.85);
        addBambooHurdle(0, zCursor - 22);
        addBambooHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addJungleGust(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addLogRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addLogRoller(zCursor, segment * 0.7);
        addMudSwamp(zCursor - 24, 20);
        addMossBoulder((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `jg_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `jg_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Drifting golden jungle fireflies / sunlit pollen spores
  const sporeGeo = trackGeom(new THREE.SphereGeometry(0.18, 6, 6));
  const spores: { mesh: THREE.Mesh; baseX: number; baseY: number; phase: number; speed: number }[] = [];
  for (let i = 0; i < 65; i++) {
    const sz = -Math.random() * L;
    const sx = getCenterX(sz) + (Math.random() - 0.5) * 32;
    const sy = 1.6 + Math.random() * 11;
    const mesh = new THREE.Mesh(sporeGeo, sporeMat);
    mesh.position.set(sx, sy, sz);
    group.add(mesh);
    spores.push({ mesh, baseX: sx, baseY: sy, phase: Math.random() * Math.PI * 2, speed: 0.65 + Math.random() * 0.9 });
  }
  let sporeClock = 0;
  const updateStageEffects = (dt: number): void => {
    sporeClock += dt;
    for (const s of spores) {
      s.mesh.position.y = s.baseY + Math.sin(sporeClock * s.speed + s.phase) * 1.15;
      s.mesh.position.x = s.baseX + Math.cos(sporeClock * s.speed * 0.7 + s.phase) * 1.25;
      s.mesh.scale.setScalar(0.7 + 0.5 * Math.sin(sporeClock * 2.2 + s.phase));
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'jungle',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * STAGE 16: Old Haunted Japanese House (古い日本家屋)
 * Dilapidated creaky tatami hallway lined with towering aged dark timber pillars, torn yellowed shoji sliding doors,
 * peeling red-ink ofuda talismans, dimly glowing paper andon/chochin lanterns, cobwebs & drifting purple/cyan hitodama!
 * Pursued by the giant twin-tailed YOKAI BAKENEKO (化け猫)!
 */
function buildProceduralOldHouse(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 10.6;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Haunted decaying Japanese timber & tatami materials
  const tatamiMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.oldhouseTatami, roughness: 0.9, metalness: 0.04 }),
  );
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b1d16, roughness: 0.92 }));
  const rottedWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.94 }));
  const shojiPaperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6c79c,
      emissive: 0x3b2b18,
      emissiveIntensity: 0.25,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  const holeDarkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0b080d }));
  const ofudaPaperMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xefe2c2, roughness: 0.85, side: THREE.DoubleSide }),
  );
  const ofudaInkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xb81a28 }));
  const lanternGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd082,
      emissive: 0xff8c2b,
      emissiveIntensity: 1.05,
      roughness: 0.5,
    }),
  );
  const lanternGhostMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x90ffe4,
      emissive: 0x25c9a8,
      emissiveIntensity: 0.95,
      roughness: 0.45,
    }),
  );
  const ceramicUrnMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x453e4a, roughness: 0.72 }));
  const zabutonRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7d1e2b, roughness: 0.82 }));
  const cobwebMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.cobweb,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const mireMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.oldhouseMire,
      roughness: 0.22,
      metalness: 0.14,
      emissive: 0x4f2375,
      emissiveIntensity: 0.35,
    }),
  );
  const wispCyanMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x62ffe0, transparent: true, opacity: 0.82 }));
  const wispPurpleMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xc270ff, transparent: true, opacity: 0.78 }));

  // 1. Aged worn tatami corridor + dark engawa wooden side rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    tatamiMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.94);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.32, 8, false)),
      darkWoodMat,
    );
    group.add(bar);
  }

  // Dark wooden sub-floor beneath the haunted house
  const subFloor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(300, L + 240)), darkWoodMat);
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -1.6, -L / 2);
  group.add(subFloor);

  // 2. Dilapidated shoji sliding walls, crooked aged timber pillars, ofuda talismans, cobwebs & eerie lanterns!
  for (let z = -18; z > -L + 12; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 5.6);

      // Towering slightly crooked dark timber pillar
      const pillar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.4, 21.0, 1.4)), darkWoodMat);
      pillar.position.set(sx, 9.2, z);
      pillar.rotation.z = side * (idx % 2 === 0 ? 0.035 : -0.025);
      pillar.castShadow = true;
      group.add(pillar);

      // Torn aged yellowed Shoji paper sliding wall panel between pillars
      const shoji = new THREE.Group();
      shoji.position.set(sx + side * 0.6, 8.6, z - 12);
      shoji.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      const panel = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(21, 17.5)), shojiPaperMat);
      shoji.add(panel);
      // Wooden lattice bars (kumiko)
      for (const gx of [-7, -3.5, 0, 3.5, 7]) {
        const vbar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 17.6, 0.34)), rottedWoodMat);
        vbar.position.x = gx;
        shoji.add(vbar);
      }
      for (const gy of [-6, -2, 2, 6]) {
        const hbar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(21.2, 0.32, 0.34)), rottedWoodMat);
        hbar.position.y = gy;
        shoji.add(hbar);
      }
      // Creepy dark torn holes ripped straight through the yellowed paper!
      if ((idx + (side === 1 ? 1 : 0)) % 2 === 0) {
        const hole1 = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(2.6, 3.2)), holeDarkMat);
        hole1.position.set(-1.7, -1.0, 0.12);
        hole1.rotation.z = 0.25;
        const hole2 = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.9, 2.2)), holeDarkMat);
        hole2.position.set(5.1, 3.6, 0.12);
        hole2.rotation.z = -0.3;
        shoji.add(hole1, hole2);
      }
      group.add(shoji);

      // Peeling red-ink Ofuda talismans plastered crookedly on wooden pillars
      if (idx % 2 === 0) {
        const tag = new THREE.Group();
        tag.position.set(sx - side * 0.78, 4.4 + (idx % 3) * 1.4, z);
        tag.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        tag.rotation.z = side * 0.12;
        const p = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.2, 2.6)), ofudaPaperMat);
        const ink = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.28, 1.85)), ofudaInkMat);
        ink.position.z = 0.04;
        tag.add(p, ink);
        group.add(tag);
      }

      // Dimly glowing aged paper floor Andon / hanging Chochin lanterns (alternating warm amber & ghostly green!)
      if (idx % 2 === 1) {
        const lMat = idx % 4 === 1 ? lanternGlowMat : lanternGhostMat;
        const lx = sx - side * 1.9;
        const cord = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.06, 0.06, 5.2, 6)), darkWoodMat);
        cord.position.set(lx, 11.4, z);
        const lantern = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.32, 12, 10)), lMat);
        lantern.scale.set(0.92, 1.32, 0.92);
        lantern.position.set(lx, 7.6, z);
        const capTop = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.85, 0.95, 0.34, 10)), darkWoodMat);
        capTop.position.set(lx, 9.2, z);
        const capBot = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 0.85, 0.34, 10)), darkWoodMat);
        capBot.position.set(lx, 6.0, z);
        group.add(cord, lantern, capTop, capBot);
      }
    }

    // Overhead sagging heavy wooden roof beams + cobwebs hanging down!
    if (idx % 2 === 0) {
      const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(24.0, 1.35, 1.35)), darkWoodMat);
      beam.position.set(cx, 17.6, z);
      beam.rotation.z = idx % 4 === 0 ? 0.03 : -0.03;
      group.add(beam);

      const web = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(7.2, 6.2)), cobwebMat);
      web.position.set(cx + (idx % 4 === 0 ? -7.4 : 7.4), 14.4, z + 0.72);
      group.add(web);
    }
  }

  // 3. Haunted House Obstacles & Gimmicks
  const addCrackedUrn = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.05, 2.35, 14)), ceramicUrnMat);
    body.position.y = 1.18;
    body.castShadow = true;
    const rim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.08, 0.16, 8, 16)), ceramicUrnMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 2.35;
    g.add(body, rim);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `oh_urn_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.3,
      halfH: 1.5,
      halfD: 1.2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addWoodBeamHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.92, 0.66)), rottedWoodMat);
    beam.position.y = 0.46;
    beam.castShadow = true;
    const tag = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.55, 0.85)), ofudaPaperMat);
    tag.position.set(0, 0.48, 0.36);
    g.add(beam, tag);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `oh_hurdle_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.56,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingBarrel = (z: number, phaseOffset: number, speed = 1.45) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 16, 14)), zabutonRedMat);
    ball.castShadow = true;
    const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.12, 8, 16)), darkWoodMat);
    g.add(ball, band);
    const cx = getCenterX(z);
    g.position.set(cx, 1.06, z);
    group.add(g);

    obstacles.push({
      id: `oh_roll_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.06,
      baseZ: z,
      currentX: cx,
      currentY: 1.06,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addTatamiRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 16)), tatamiMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), darkWoodMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `oh_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addLanternPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.56, 0.58)), darkWoodMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rope = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.1, 8)), rottedWoodMat);
    rope.position.set(0, -2.05, 0);
    const lantern = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.95, 12, 10)), lanternGhostMat);
    lantern.scale.set(0.9, 1.25, 0.9);
    lantern.position.set(0, -4.45, 0);
    pivot.add(rope, lantern);
    group.add(frame);

    obstacles.push({
      id: `oh_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.66,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addYokaiMire = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      mireMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `oh_mire_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '妖怪のよどみ！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const plank = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), rottedWoodMat);
      plank.position.set(px, 0.68, pz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);

      obstacles.push({
        id: `oh_plank_${z}_${i}`,
        kind: 'platform',
        mesh: plank,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addHouseConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.34, metalness: 0.16 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `oh_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addZabutonSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.35, 0.24, 2.35)), darkWoodMat);
    base.position.y = 0.12;
    const cushion = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.4, 0.32, 2.4)), zabutonRedMat);
    cushion.position.y = 0.38;
    padGroup.add(base, cushion);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `oh_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cushion],
    });
  };

  const addHauntedDraft = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const frame = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.8, 1.5, 2.2, 16)), darkWoodMat);
    frame.rotation.z = Math.PI / 2;
    frame.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(frame);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), lanternGhostMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa0ffe8, transparent: true, opacity: 0.6 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `oh_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'すきま風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addCrackedUrn(segment % 3, zCursor);
        addWoodBeamHurdle((segment + 1) % 3, zCursor - 16);
        addHouseConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addYokaiMire(zCursor - 10, 22);
        addZabutonSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingBarrel(zCursor, segment * 1.3, 1.45);
        addCrackedUrn((segment + 2) % 3, zCursor - 22);
        addZabutonSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addLanternPendulum(zCursor, segment * 0.85);
        addWoodBeamHurdle(0, zCursor - 22);
        addWoodBeamHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addHauntedDraft(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addTatamiRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addTatamiRoller(zCursor, segment * 0.7);
        addYokaiMire(zCursor - 24, 20);
        addCrackedUrn((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `oh_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `oh_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Eerie floating Hitodama / Yokai spirit wisps drifting along both sides of the dilapidated hallway
  const wispGeo = trackGeom(new THREE.SphereGeometry(0.45, 10, 8));
  const tailGeo = trackGeom(new THREE.ConeGeometry(0.32, 1.15, 8));
  const wisps: { mesh: THREE.Group; baseX: number; baseY: number; phase: number; speed: number }[] = [];
  for (let i = 0; i < 42; i++) {
    const wz = -18 - i * 16;
    const side = i % 2 === 0 ? -1 : 1;
    const wx = getCenterX(wz) + side * (wallHalfWidth + 2.8 + (i % 3) * 0.9);
    const wy = 2.8 + (i % 4) * 1.6;
    const g = new THREE.Group();
    const mat = i % 2 === 0 ? wispCyanMat : wispPurpleMat;
    const orb = new THREE.Mesh(wispGeo, mat);
    const flame = new THREE.Mesh(tailGeo, mat);
    flame.position.y = 0.65;
    g.add(orb, flame);
    g.position.set(wx, wy, wz);
    group.add(g);
    wisps.push({ mesh: g, baseX: wx, baseY: wy, phase: i * 0.9, speed: 0.75 + (i % 3) * 0.25 });
  }
  let wispClock = 0;
  const updateStageEffects = (dt: number): void => {
    wispClock += dt;
    for (const w of wisps) {
      w.mesh.position.y = w.baseY + Math.sin(wispClock * w.speed + w.phase) * 1.1;
      w.mesh.position.x = w.baseX + Math.sin(wispClock * w.speed * 0.6 + w.phase) * 0.75;
      w.mesh.scale.setScalar(0.82 + Math.sin(wispClock * 2.4 + w.phase) * 0.2);
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'oldhouse',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * STAGE 17: Japanese Bathhouse (お風呂場)
 * Warm steamy hinoki-wood & slate stone Japanese home bathhouse at giant mouse-eye scale:
 * towering hinoki tubs filled with turquoise hot water, giant yellow kerorin washbasins,
 * wooden stools & ladles, frosted shoji-style bath windows glowing amber, bamboo fences,
 * hanging shampoo bottles, and rising clouds of hot-spring steam wisps!
 */
function buildProceduralOfuro(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 10.8;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.ofuroFloor, roughness: 0.42, metalness: 0.12 }),
  );
  const hinokiMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc99c63, roughness: 0.72 }));
  const hinokiDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f6638, roughness: 0.82 }));
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6ce3dc,
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
      clearcoat: 1.0,
    }),
  );
  const kerorinYellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf6c93b, roughness: 0.28, metalness: 0.06 }),
  );
  const bambooFenceMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7b8c4e, roughness: 0.76 }));
  const frostedWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0d0,
      emissive: 0xffd08a,
      emissiveIntensity: 0.55,
      roughness: 0.5,
    }),
  );
  const soapPinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59eb0, roughness: 0.36 }));
  const towelMintMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x88d1c2, roughness: 0.88 }));
  const towelCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf7eee0, roughness: 0.88 }));
  const spongeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.85 }));
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdce4e8, roughness: 0.2, metalness: 0.88 }),
  );
  const steamPoolMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.ofuroSteamPool,
      roughness: 0.16,
      metalness: 0.14,
      emissive: 0x35969c,
      emissiveIntensity: 0.22,
    }),
  );
  const steamWispMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false }),
  );

  // 1. Wet slate stone bath floor + hinoki wood rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    floorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.94);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.32, 8, false)),
      hinokiMat,
    );
    group.add(bar);
  }

  // Deep slate drainage floor below
  const subFloor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(300, L + 240)), new THREE.MeshStandardMaterial({ color: 0x3c484a, roughness: 0.8 }));
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -1.6, -L / 2);
  disposables.push(subFloor.material as THREE.Material);
  group.add(subFloor);

  // 2. Giant mouse-eye scale hinoki bathtubs, kerorin buckets, frosted glow windows & bamboo walls!
  for (let z = -18; z > -L + 12; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 6.4);
      const kind = (idx + (side === 1 ? 1 : 0)) % 4;

      if (kind === 0) {
        // Towering Hinoki cypress bathtub overflowing with warm aqua water!
        const tub = new THREE.Group();
        tub.position.set(sx, -1.0, z);
        const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(6.8, 7.6, 15.0)), hinokiMat);
        body.position.y = 3.8;
        body.castShadow = true;
        const rim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(7.3, 0.65, 15.5)), hinokiDarkMat);
        rim.position.y = 7.75;
        const water = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(6.1, 0.4, 14.3)), waterMat);
        water.position.y = 7.95;
        // Classic copper band straps
        const band = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(6.95, 0.36, 15.15)), hinokiDarkMat);
        band.position.y = 2.6;
        tub.add(body, rim, water, band);
        group.add(tub);
      } else if (kind === 1) {
        // Giant stacked yellow Kerorin-style washbasins + wooden hand ladle
        const stack = new THREE.Group();
        stack.position.set(sx - side * 1.4, -0.4, z);
        for (let b = 0; b < 3; b++) {
          const basin = new THREE.Mesh(
            trackGeom(new THREE.CylinderGeometry(2.65, 2.25, 2.1, 20)),
            kerorinYellowMat,
          );
          basin.position.y = 1.05 + b * 1.65;
          basin.castShadow = true;
          stack.add(basin);
        }
        // Giant wooden bath stool beside it
        const stool = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.8, 3.2, 5.2)), hinokiMat);
        stool.position.set(side * 3.0, 1.6, 4.2);
        stack.add(stool);
        group.add(stack);
      } else if (kind === 2) {
        // Towering frosted sliding bath window with warm amber lantern glow behind + bamboo frame
        const wall = new THREE.Group();
        wall.position.set(sx + side * 0.8, 8.8, z);
        wall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        const pane = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(17.5, 14.0, 0.5)), frostedWindowMat);
        wall.add(pane);
        for (const gx of [-8.8, -4.4, 0, 4.4, 8.8]) {
          const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.45, 14.4, 0.72)), hinokiDarkMat);
          bar.position.x = gx;
          wall.add(bar);
        }
        for (const gy of [-7, -2.5, 2.5, 7]) {
          const hbar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(18.0, 0.45, 0.72)), hinokiDarkMat);
          hbar.position.y = gy;
          wall.add(hbar);
        }
        group.add(wall);
      } else {
        // Towering bamboo garden privacy fence + giant folded tenugui towels
        const fence = new THREE.Group();
        fence.position.set(sx, -0.6, z);
        for (let b = -3; b <= 3; b++) {
          const stalk = new THREE.Mesh(
            trackGeom(new THREE.CylinderGeometry(0.55, 0.62, 17.5, 8)),
            bambooFenceMat,
          );
          stalk.position.set(0, 8.7, b * 1.45);
          fence.add(stalk);
        }
        const towel = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(2.8, 1.4, 6.2)),
          idx % 2 === 0 ? towelMintMat : towelCreamMat,
        );
        towel.position.set(-side * 2.2, 2.1, 0);
        fence.add(towel);
        group.add(fence);
      }
    }

    // Overhead wooden bathhouse ceiling beam
    if (idx % 3 === 0) {
      const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(25.0, 1.25, 1.25)), hinokiDarkMat);
      beam.position.set(cx, 17.2, z);
      group.add(beam);
    }
  }

  // 3. Obstacles & Gimmicks
  const addBathStool = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const seat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.55, 0.55, 1.95)), hinokiMat);
    seat.position.y = 2.05;
    seat.castShadow = true;
    g.add(seat);
    for (const lx of [-0.92, 0.92]) {
      const leg = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.45, 2.0, 1.85)), hinokiDarkMat);
      leg.position.set(lx, 1.0, 0);
      leg.castShadow = true;
      g.add(leg);
    }
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `of_stool_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.3,
      halfH: 1.5,
      halfD: 1.2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addLadleHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const handle = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.32, 0.32, 2.75, 10)), hinokiMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.y = 0.45;
    handle.castShadow = true;
    const cup = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.48, 0.85, 12)), kerorinYellowMat);
    cup.position.set(0.95, 0.52, 0);
    g.add(handle, cup);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `of_hurdle_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.56,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingSoap = (z: number, phaseOffset: number, speed = 1.46) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 16, 14)), soapPinkMat);
    ball.castShadow = true;
    const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.1, 8, 16)), towelCreamMat);
    g.add(ball, band);
    const cx = getCenterX(z);
    g.position.set(cx, 1.06, z);
    group.add(g);

    obstacles.push({
      id: `of_soap_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.06,
      baseZ: z,
      currentX: cx,
      currentY: 1.06,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addTowelRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 16)), towelMintMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), towelCreamMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `of_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addShowerPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.52, 0.52)), chromeMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const hose = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 4.1, 8)), chromeMat);
    hose.position.set(0, -2.05, 0);
    const head = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.05, 0.6, 0.72, 14)), chromeMat);
    head.position.set(0, -4.45, 0);
    pivot.add(hose, head);
    group.add(frame);

    obstacles.push({
      id: `of_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.66,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addSteamPool = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      steamPoolMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `of_pool_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'あつい湯気と泡！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const sunoko = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), hinokiMat);
      sunoko.position.set(px, 0.68, pz);
      sunoko.castShadow = true;
      sunoko.receiveShadow = true;
      group.add(sunoko);

      obstacles.push({
        id: `of_sunoko_${z}_${i}`,
        kind: 'platform',
        mesh: sunoko,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addOfuroConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.34, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `of_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addSpongeSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.3, 0.24, 2.3)), hinokiDarkMat);
    base.position.y = 0.12;
    const sponge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.38, 0.36, 2.38)), spongeMat);
    sponge.position.y = 0.4;
    padGroup.add(base, sponge);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `of_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [sponge],
    });
  };

  const addBathVentFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.8, 1.5, 2.2, 16)), towelCreamMat);
    housing.rotation.z = Math.PI / 2;
    housing.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), waterMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `of_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '換気扇の風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addBathStool(segment % 3, zCursor);
        addLadleHurdle((segment + 1) % 3, zCursor - 16);
        addOfuroConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addSteamPool(zCursor - 10, 22);
        addSpongeSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingSoap(zCursor, segment * 1.3, 1.46);
        addBathStool((segment + 2) % 3, zCursor - 22);
        addSpongeSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addShowerPendulum(zCursor, segment * 0.85);
        addLadleHurdle(0, zCursor - 22);
        addLadleHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addBathVentFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addTowelRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addTowelRoller(zCursor, segment * 0.7);
        addSteamPool(zCursor - 24, 20);
        addBathStool((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `of_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `of_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Rising hot-spring steam clouds along both sides of the bathhouse
  const steamGeo = trackGeom(new THREE.SphereGeometry(1.5, 8, 8));
  const steamPuffs: { mesh: THREE.Mesh; speedY: number; baseX: number; phase: number }[] = [];
  for (let i = 0; i < 48; i++) {
    const sz = -14 - i * 14.5;
    const side = i % 2 === 0 ? -1 : 1;
    const sx = getCenterX(sz) + side * (wallHalfWidth + 3.2 + (i % 3) * 1.4);
    const mesh = new THREE.Mesh(steamGeo, steamWispMat);
    mesh.scale.set(1.25, 0.9, 1.25);
    mesh.position.set(sx, (i * 2.1) % 16, sz);
    group.add(mesh);
    steamPuffs.push({ mesh, speedY: 1.4 + (i % 3) * 0.65, baseX: sx, phase: i * 0.7 });
  }
  let steamClock = 0;
  const updateStageEffects = (dt: number): void => {
    steamClock += dt;
    for (const p of steamPuffs) {
      p.mesh.position.y += dt * p.speedY;
      p.mesh.position.x = p.baseX + Math.sin(steamClock * 0.65 + p.phase) * 0.95;
      if (p.mesh.position.y > 17) p.mesh.position.y = 0.5;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'ofuro',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * STAGE 18: Walk-In Closet (クローゼット)
 * Warm cedar hardwood floor winding beneath towering colorful hanging coats & sweaters on thick chrome rods,
 * giant stacked shoeboxes & hatboxes, oversized sneakers, floating warm lint dust motes,
 * spinning lint rollers (コロコロ), swinging hangers, and tangled laundry piles!
 */
function buildProceduralCloset(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 10.6;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.closetWood, roughness: 0.62, metalness: 0.08 }),
  );
  const cedarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.85 }));
  const walnutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3f2718, roughness: 0.88 }));
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e6eb, roughness: 0.18, metalness: 0.9 }),
  );
  const boxColors = [0xd46a5e, 0x4f78a8, 0xe0b253, 0x6a9e7c, 0x8d6b94];
  const boxMats = boxColors.map((c) => trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 })));
  const clothColors = [0xc94f4f, 0x3d668f, 0xe3b95d, 0x5c8f6e, 0x7c5a8a, 0xeae1d0];
  const clothMats = clothColors.map((c) => trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })));
  const creamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.84 }));
  const laundryMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.closetLaundry, roughness: 0.94, metalness: 0.02 }),
  );
  const lintMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe8c2, transparent: true, opacity: 0.65 }),
  );

  // 1. Cedar hardwood runway + brass-toned wood side trim rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    floorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.94);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.32, 8, false)),
      cedarMat,
    );
    group.add(bar);
  }

  const subFloor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(300, L + 240)), walnutMat);
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -1.6, -L / 2);
  group.add(subFloor);

  // 2. Giant mouse-eye scale hanging coats, chrome closet rods, stacked shoeboxes & hatboxes!
  for (let z = -18; z > -L + 12; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 5.8);
      const kind = (idx + (side === 1 ? 1 : 0)) % 3;

      // Towering wardrobe side cabinet wall behind decorations
      const panel = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.2, 22.0, 25.0)), cedarMat);
      panel.position.set(sx + side * 4.4, 9.5, z);
      group.add(panel);

      if (kind === 0) {
        // Giant hanging garments suspended from a thick chrome closet rod!
        const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 19.0, 12)), chromeMat);
        rod.rotation.x = Math.PI / 2;
        rod.position.set(sx, 16.5, z);
        group.add(rod);
        for (let gIdx = -2; gIdx <= 2; gIdx++) {
          const cMat = clothMats[(idx + gIdx + 6) % clothMats.length];
          const garment = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.2, 11.2, 2.2)), cMat);
          garment.position.set(sx, 10.2, z + gIdx * 3.4);
          garment.rotation.z = side * (gIdx % 2 === 0 ? 0.04 : -0.04);
          group.add(garment);
        }
      } else if (kind === 1) {
        // Towering stack of giant colorful shoeboxes & round hatbox
        const stack = new THREE.Group();
        stack.position.set(sx - side * 0.4, -0.4, z);
        for (let b = 0; b < 4; b++) {
          const bm = boxMats[(idx + b) % boxMats.length];
          const bw = 5.4 - b * 0.25;
          const box = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(bw, 2.8, 7.6)), bm);
          box.position.set((b % 2 === 0 ? 0.2 : -0.2), 1.4 + b * 2.85, 0);
          box.rotation.y = (b % 2 === 0 ? 0.08 : -0.06);
          box.castShadow = true;
          stack.add(box);
        }
        group.add(stack);
      } else {
        // Giant folded sweater shelf tower + round hatboxes
        const shelf = new THREE.Group();
        shelf.position.set(sx, -0.6, z);
        const frame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.6, 15.0, 9.0)), walnutMat);
        frame.position.y = 7.5;
        shelf.add(frame);
        for (let s = 0; s < 3; s++) {
          const sweater = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(6.0, 2.1, 6.2)),
            clothMats[(idx + s) % clothMats.length],
          );
          sweater.position.set(-side * 1.1, 2.6 + s * 4.4, 0);
          shelf.add(sweater);
        }
        group.add(shelf);
      }
    }

    // Overhead thick chrome hanging rod spanning across the closet
    if (idx % 3 === 1) {
      const topRod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.42, 0.42, 24.5, 12)), chromeMat);
      topRod.rotation.z = Math.PI / 2;
      topRod.position.set(cx, 17.5, z);
      group.add(topRod);
    }
  }

  // 3. Closet Obstacles & Gimmicks
  const addShoebox = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const m = boxMats[Math.abs(Math.floor(z)) % boxMats.length];
    const box = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.45, 2.2, 2.1)), m);
    box.position.y = 1.1;
    box.castShadow = true;
    const lid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.62, 0.45, 2.26)), creamMat);
    lid.position.y = 2.3;
    g.add(box, lid);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `cl_box_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.3,
      halfH: 1.5,
      halfD: 1.2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addHangerHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.48, 0.42)), cedarMat);
    bar.position.y = 0.42;
    bar.castShadow = true;
    const hook = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.32, 0.08, 6, 12, Math.PI * 1.4)), chromeMat);
    hook.position.set(0, 0.96, 0);
    g.add(bar, hook);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `cl_hurdle_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.56,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingYarn = (z: number, phaseOffset: number, speed = 1.48) => {
    const g = new THREE.Group();
    const mat = clothMats[Math.abs(Math.floor(z)) % clothMats.length];
    const ball = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 16, 14)), mat);
    ball.castShadow = true;
    const wrap = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.11, 8, 16)), creamMat);
    g.add(ball, wrap);
    const cx = getCenterX(z);
    g.position.set(cx, 1.06, z);
    group.add(g);

    obstacles.push({
      id: `cl_yarn_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.06,
      baseZ: z,
      currentX: cx,
      currentY: 1.06,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addLintRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 16)), creamMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), boxMats[0]);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `cl_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addHangerPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.48, 0.48)), chromeMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.1, 8)), chromeMat);
    rod.position.set(0, -2.05, 0);
    const tie = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.55, 1.85, 0.45)), boxMats[1]);
    tie.position.set(0, -4.45, 0);
    pivot.add(rod, tie);
    group.add(frame);

    obstacles.push({
      id: `cl_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.66,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addLaundryPile = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      laundryMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `cl_pile_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'ふかふかの服の山！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const lid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), creamMat);
      lid.position.set(px, 0.68, pz);
      lid.castShadow = true;
      lid.receiveShadow = true;
      group.add(lid);

      obstacles.push({
        id: `cl_lid_${z}_${i}`,
        kind: 'platform',
        mesh: lid,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addClosetConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.34, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `cl_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addCushionSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.0, 1.1, 0.28, 16)), walnutMat);
    base.position.y = 0.14;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.26, 1.2, 0.3, 18)), boxMats[2]);
    top.position.y = 0.4;
    padGroup.add(base, top);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `cl_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addDehumidifierFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.8, 1.5, 2.2, 16)), creamMat);
    body.rotation.z = Math.PI / 2;
    body.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(body);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), boxMats[1]);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffeacc, transparent: true, opacity: 0.6 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `cl_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '除湿機の風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addShoebox(segment % 3, zCursor);
        addHangerHurdle((segment + 1) % 3, zCursor - 16);
        addClosetConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addLaundryPile(zCursor - 10, 22);
        addCushionSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingYarn(zCursor, segment * 1.3, 1.48);
        addShoebox((segment + 2) % 3, zCursor - 22);
        addCushionSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addHangerPendulum(zCursor, segment * 0.85);
        addHangerHurdle(0, zCursor - 22);
        addHangerHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addDehumidifierFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addLintRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addLintRoller(zCursor, segment * 0.7);
        addLaundryPile(zCursor - 24, 20);
        addShoebox((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `cl_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `cl_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Gently drifting warm golden lint dust motes inside the closet
  const lintGeo = trackGeom(new THREE.SphereGeometry(0.16, 6, 6));
  const lints: { mesh: THREE.Mesh; baseX: number; baseY: number; phase: number; speed: number }[] = [];
  for (let i = 0; i < 65; i++) {
    const lz = -Math.random() * L;
    const lx = getCenterX(lz) + (Math.random() - 0.5) * 28;
    const ly = 1.6 + Math.random() * 11;
    const mesh = new THREE.Mesh(lintGeo, lintMat);
    mesh.position.set(lx, ly, lz);
    group.add(mesh);
    lints.push({ mesh, baseX: lx, baseY: ly, phase: Math.random() * Math.PI * 2, speed: 0.55 + Math.random() * 0.75 });
  }
  let lintClock = 0;
  const updateStageEffects = (dt: number): void => {
    lintClock += dt;
    for (const l of lints) {
      l.mesh.position.y = l.baseY + Math.sin(lintClock * l.speed + l.phase) * 0.9;
      l.mesh.position.x = l.baseX + Math.cos(lintClock * l.speed * 0.65 + l.phase) * 0.85;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'closet',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Adds stage-themed solid edge-lane obstacles along both flanks of every stage
 * EXCEPT Stage 1 ('kitchen') so players cannot bypass gimmicks by hugging empty edges.
 */
function applyStageEdgeObstacles(built: BuiltCourse, textures: ProceduralTextureSet): void {
  const { stageId, group, obstacles, courseLength, wallHalfWidth, getCenterX, isUsingGLB } = built;
  const edgeDisposables: { dispose: () => void }[] = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    edgeDisposables.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    edgeDisposables.push(m);
    return m;
  };

  type EdgeStyle = 'block' | 'book' | 'box' | 'cyl' | 'cone' | 'lantern' | 'pillar' | 'tire' | 'rock';
  interface EdgeTheme {
    style: EdgeStyle;
    colors: number[];
    capColor: number;
    roughness: number;
    metalness: number;
    label: string;
  }

  const THEMES: Record<Exclude<StageId, 'kitchen'>, EdgeTheme> = {
    living: { style: 'box', colors: [0x8f6b4a, 0xc9b196, 0x5f7a68], capColor: 0xf4ece0, roughness: 0.72, metalness: 0.05, label: 'クッションの端！' },
    classic: { style: 'cyl', colors: [0xd96b52, 0xe8b044, 0x5d8aa8], capColor: 0xf7f2e8, roughness: 0.35, metalness: 0.15, label: '調味料ビン！' },
    kitchen2: { style: 'cyl', colors: [0xcf5d46, 0xdeb04a, 0x53839c], capColor: 0xe6e8eb, roughness: 0.3, metalness: 0.25, label: '巨大キャニスター！' },
    attic: { style: 'box', colors: [0x6b4b32, 0x513825, 0x7d654e], capColor: 0x3b2a1c, roughness: 0.88, metalness: 0.05, label: '古い木箱！' },
    kids: { style: 'block', colors: [0xe65b5b, 0x4b9ce2, 0xf2c94c, 0x5ec97e], capColor: 0xfff3d4, roughness: 0.55, metalness: 0.04, label: 'つみき！' },
    storage: { style: 'cyl', colors: [0x6d7782, 0xc9623c, 0x4c687a], capColor: 0x32383e, roughness: 0.45, metalness: 0.55, label: '工具缶！' },
    matsuri: { style: 'lantern', colors: [0xe03e2f, 0xffb347, 0xfff1d0], capColor: 0x261d19, roughness: 0.5, metalness: 0.08, label: '提灯の柱！' },
    bathroom: { style: 'cyl', colors: [0x6fd0d6, 0xf5f9fa, 0xf4a8c4], capColor: 0xffffff, roughness: 0.22, metalness: 0.1, label: 'シャンプーボトル！' },
    graveyard: { style: 'pillar', colors: [0x6d7380, 0x575c69, 0x848b99], capColor: 0xb7bdc9, roughness: 0.92, metalness: 0.04, label: '古い墓石！' },
    supermarket: { style: 'box', colors: [0xe05143, 0x3b7bc4, 0xf0be43, 0x4ca674], capColor: 0xfff7e6, roughness: 0.58, metalness: 0.05, label: '商品の箱！' },
    amusement: { style: 'cone', colors: [0xe8487a, 0x52c4ff, 0xffd24a], capColor: 0xffffff, roughness: 0.4, metalness: 0.12, label: 'カラーポール！' },
    f1: { style: 'tire', colors: [0x262930, 0x32363f, 0xc93030], capColor: 0xe6e8eb, roughness: 0.9, metalness: 0.08, label: 'タイヤバリア！' },
    ice: { style: 'cone', colors: [0x9be2ff, 0xd8f5ff, 0x6ec3f0], capColor: 0xffffff, roughness: 0.18, metalness: 0.15, label: '氷柱！' },
    jungle: { style: 'rock', colors: [0x5d6e4c, 0x73634a, 0x44663b], capColor: 0x85a858, roughness: 0.92, metalness: 0.02, label: 'コケむした岩！' },
    oldhouse: { style: 'pillar', colors: [0x5a3e2c, 0x4a3325, 0x7a5c44], capColor: 0xffd999, roughness: 0.85, metalness: 0.06, label: '古い柱！' },
    ofuro: { style: 'cyl', colors: [0xd9b382, 0xe8d0a8, 0xc49a6c], capColor: 0x8a643d, roughness: 0.68, metalness: 0.05, label: 'ヒノキの桶！' },
    closet: { style: 'box', colors: [0xcf6a5e, 0x4d73a3, 0xddb052, 0x6d9c7a], capColor: 0xf4ece0, roughness: 0.72, metalness: 0.05, label: 'シューズボックス！' },
    toyroom: { style: 'block', colors: [0xf25555, 0x3d99f5, 0xffcc33, 0x45c97a, 0xa86cf2], capColor: 0xfff5dc, roughness: 0.48, metalness: 0.06, label: '巨大ブロック！' },
    bookshelf: { style: 'book', colors: [0x8c2f39, 0x264653, 0x3d5a80, 0x6b4f3a, 0x2f6b55], capColor: 0xf0e4c8, roughness: 0.78, metalness: 0.05, label: '積み上がった本！' },
    walkincloset: { style: 'box', colors: [0x3b2f2c, 0xb89b72, 0x8c5c5c, 0xd8cec2], capColor: 0xf6efe4, roughness: 0.62, metalness: 0.14, label: 'ブランドボックス！' },
    garden: { style: 'cyl', colors: [0xc46741, 0xb55936, 0xd47b52, 0x6f9452], capColor: 0x4b7d3b, roughness: 0.78, metalness: 0.04, label: '植木鉢！' },
    aquarium: { style: 'pillar', colors: [0x249ec4, 0x3ec2bd, 0xe87d99, 0xff9f68], capColor: 0xbaf6ff, roughness: 0.25, metalness: 0.12, label: 'サンゴ柱！' },
    fireworks: { style: 'lantern', colors: [0xff4d6d, 0xffb703, 0x38bdf8, 0xc084fc], capColor: 0x261d2e, roughness: 0.42, metalness: 0.1, label: '花火の提灯！' },
  };

  const theme = THEMES[stageId as Exclude<StageId, 'kitchen'>];
  if (!theme) return;

  const scale = isUsingGLB ? Math.min(0.62, Math.max(0.46, wallHalfWidth / 5.5)) : 1.0;
  const edgeMats = theme.colors.map((c) =>
    trackM(
      new THREE.MeshStandardMaterial({
        color: c,
        map: theme.style === 'book' || theme.style === 'box' ? textures.pbr.bundles.paper.map : undefined,
        roughness: theme.roughness,
        metalness: theme.metalness,
      }),
    ),
  );
  const capMat = trackM(
    new THREE.MeshStandardMaterial({
      color: theme.capColor,
      roughness: Math.max(0.25, theme.roughness - 0.1),
      metalness: theme.style === 'lantern' ? 0.05 : theme.metalness,
      emissive: theme.style === 'lantern' ? 0xffa838 : 0x000000,
      emissiveIntensity: theme.style === 'lantern' ? 0.35 : 0,
    }),
  );

  // Shared geometries for minimal draw overhead
  const blockGeo = trackG(new THREE.BoxGeometry(1.55 * scale, 1.95 * scale, 1.95 * scale));
  const blockStudGeo = trackG(new THREE.CylinderGeometry(0.28 * scale, 0.28 * scale, 0.24 * scale, 10));
  const bookGeo = trackG(new THREE.BoxGeometry(1.62 * scale, 0.72 * scale, 2.25 * scale));
  const bookPageGeo = trackG(new THREE.BoxGeometry(1.48 * scale, 0.56 * scale, 2.12 * scale));
  const boxGeo = trackG(new THREE.BoxGeometry(1.58 * scale, 1.85 * scale, 2.0 * scale));
  const boxLidGeo = trackG(new THREE.BoxGeometry(1.7 * scale, 0.32 * scale, 2.12 * scale));
  const cylGeo = trackG(new THREE.CylinderGeometry(0.76 * scale, 0.82 * scale, 2.25 * scale, 12));
  const cylCapGeo = trackG(new THREE.CylinderGeometry(0.62 * scale, 0.66 * scale, 0.42 * scale, 12));
  const coneGeo = trackG(new THREE.ConeGeometry(0.78 * scale, 2.55 * scale, 10));
  const tireGeo = trackG(new THREE.TorusGeometry(0.62 * scale, 0.28 * scale, 8, 14));
  const rockGeo = trackG(new THREE.DodecahedronGeometry(0.95 * scale, 0));
  const lanternBodyGeo = trackG(new THREE.CylinderGeometry(0.68 * scale, 0.68 * scale, 1.55 * scale, 12));
  const lanternCapGeo = trackG(new THREE.CylinderGeometry(0.46 * scale, 0.52 * scale, 0.28 * scale, 10));
  const pillarGeo = trackG(new THREE.BoxGeometry(1.38 * scale, 2.65 * scale, 1.38 * scale));
  const pillarCapGeo = trackG(new THREE.BoxGeometry(1.58 * scale, 0.3 * scale, 1.58 * scale));

  const halfW = 0.8 * scale;
  const halfH = 1.15 * scale;
  const halfD = 1.0 * scale;
  const stepZ = isUsingGLB ? Math.max(8, courseLength / 18) : 28;
  const startZ = isUsingGLB ? -Math.max(8, courseLength * 0.08) : -24;
  const endZ = -(courseLength - (isUsingGLB ? Math.max(10, courseLength * 0.08) : 28));

  let placed = 0;
  for (let z = startZ; z > endZ; z -= stepZ) {
    const sideOrder: readonly (-1 | 1)[] = placed % 2 === 0 ? [-1, 1] : [1, -1];
    const bothSides = placed % 3 === 0;
    const sides = bothSides ? sideOrder : [sideOrder[0]];

    for (const side of sides) {
      const zOff = bothSides && side === 1 ? -stepZ * 0.28 : 0;
      const pz = z + zOff;
      if (pz <= endZ) continue;
      const pCx = getCenterX(pz);
      const px = pCx + side * Math.max(1.2, wallHalfWidth - halfW * 0.8 - 0.08);

      // Avoid overlapping an existing obstacle right at this edge spot (e.g., side fans or solid cups)
      const crowded = obstacles.some(
        (o) =>
          Math.abs(o.baseZ - pz) < 3.4 * scale &&
          (o.kind === 'fan' || o.kind === 'cheeseRiver' || Math.abs(o.baseX - px) < 1.9 * scale),
      );
      if (crowded) continue;

      const mat = edgeMats[(placed + (side === 1 ? 1 : 0)) % edgeMats.length];
      const holder = new THREE.Group();
      holder.position.set(px, 0, pz);

      switch (theme.style) {
        case 'block': {
          const base = new THREE.Mesh(blockGeo, mat);
          base.position.y = 0.98 * scale;
          base.castShadow = !isUsingGLB;
          holder.add(base);
          for (const sx of [-0.36, 0.36]) {
            for (const sz of [-0.46, 0.46]) {
              const stud = new THREE.Mesh(blockStudGeo, mat);
              stud.position.set(sx * scale, 2.04 * scale, sz * scale);
              holder.add(stud);
            }
          }
          break;
        }
        case 'book': {
          for (let b = 0; b < 3; b++) {
            const bm = edgeMats[(placed + b) % edgeMats.length];
            const book = new THREE.Mesh(bookGeo, bm);
            book.position.set(0, (0.36 + b * 0.72) * scale, 0);
            book.rotation.y = (b - 1) * 0.14;
            book.castShadow = !isUsingGLB;
            const pages = new THREE.Mesh(bookPageGeo, capMat);
            pages.position.set(-side * 0.1 * scale, (0.36 + b * 0.72) * scale, 0);
            pages.rotation.y = book.rotation.y;
            holder.add(book, pages);
          }
          break;
        }
        case 'box': {
          const b = new THREE.Mesh(boxGeo, mat);
          b.position.y = 0.92 * scale;
          b.castShadow = !isUsingGLB;
          const lid = new THREE.Mesh(boxLidGeo, capMat);
          lid.position.y = 1.92 * scale;
          holder.add(b, lid);
          break;
        }
        case 'cyl': {
          const c = new THREE.Mesh(cylGeo, mat);
          c.position.y = 1.12 * scale;
          c.castShadow = !isUsingGLB;
          const cap = new THREE.Mesh(cylCapGeo, capMat);
          cap.position.y = 2.4 * scale;
          holder.add(c, cap);
          break;
        }
        case 'cone': {
          const c = new THREE.Mesh(coneGeo, mat);
          c.position.y = 1.28 * scale;
          c.castShadow = !isUsingGLB;
          holder.add(c);
          break;
        }
        case 'tire': {
          for (let t = 0; t < 3; t++) {
            const tire = new THREE.Mesh(tireGeo, t === 1 ? capMat : mat);
            tire.rotation.x = Math.PI / 2;
            tire.position.y = (0.3 + t * 0.56) * scale;
            tire.castShadow = !isUsingGLB;
            holder.add(tire);
          }
          break;
        }
        case 'rock': {
          const rock = new THREE.Mesh(rockGeo, mat);
          rock.position.y = 0.85 * scale;
          rock.scale.set(1.0, 1.22, 1.1);
          rock.rotation.set(placed * 0.3, placed * 0.7, 0);
          rock.castShadow = !isUsingGLB;
          holder.add(rock);
          break;
        }
        case 'lantern': {
          const body = new THREE.Mesh(lanternBodyGeo, capMat);
          body.position.y = 1.18 * scale;
          const top = new THREE.Mesh(lanternCapGeo, mat);
          top.position.y = 2.02 * scale;
          const bot = new THREE.Mesh(lanternCapGeo, mat);
          bot.position.y = 0.32 * scale;
          holder.add(body, top, bot);
          break;
        }
        default: {
          const p = new THREE.Mesh(pillarGeo, mat);
          p.position.y = 1.32 * scale;
          p.castShadow = !isUsingGLB;
          const cap = new THREE.Mesh(pillarCapGeo, capMat);
          cap.position.y = 2.75 * scale;
          holder.add(p, cap);
          break;
        }
      }

      group.add(holder);
      obstacles.push({
        id: `edge_${stageId}_${Math.round(pz)}_${side}`,
        kind: theme.style === 'block' ? 'toyBlock' : 'cup',
        mesh: holder,
        baseX: px,
        baseY: halfH,
        baseZ: pz,
        currentX: px,
        currentY: halfH,
        currentZ: pz,
        halfW,
        halfH,
        halfD,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: true,
        statusLabel: theme.label,
      });
    }
    placed += 1;
  }

  const origDispose = built.dispose;
  built.dispose = () => {
    for (const d of edgeDisposables) d.dispose();
    origDispose();
  };
}

/** Stage 19: Giant Toy Room (おもちゃ部屋) — towering blocks, crayons, plush giants & toy arches! */
function buildProceduralToyRoom(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.5) * 11.2;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.kidsMat, roughness: 0.72, metalness: 0.04 }),
  );
  const woodRailMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.pbr.bundles.wood.map, color: 0xe6be8a, roughness: 0.6 }),
  );
  const subFloorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9bfa0, roughness: 0.88 }));
  const creamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.62 }));
  const toyColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x9b5de5, 0xff8c42];
  const toyMats = toyColors.map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.06 })),
  );
  const plushMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb87a4b, map: textures.pbr.bundles.fabric.map, roughness: 0.94 }),
  );
  const legoPitMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.kidsSlime, color: 0xffd166, roughness: 0.52, metalness: 0.1 }),
  );
  const metalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdde3ea, roughness: 0.25, metalness: 0.82 }));
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfae8d0, roughness: 0.92 }));

  // 1. Bright interlocking playroom mat runway + chunky wooden train-track side rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    floorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.94);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.36, z));
    }
    const rail = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.34, 8, false)),
      woodRailMat,
    );
    group.add(rail);
  }

  const subFloor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(340, L + 260)), subFloorMat);
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -1.6, -L / 2);
  group.add(subFloor);

  // 2. Giant mouse-eye scale toy landmarks towering overhead on both sides
  for (let z = -22; z > -L + 16; z -= 30) {
    const idx = Math.abs(Math.floor(z / 30));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 6.4);
      const kind = (idx + (side === 1 ? 1 : 0)) % 3;

      // Towering sunlit playroom wall panels way out behind the toys
      const wall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.4, 28, 29)), wallMat);
      wall.position.set(sx + side * 6.5, 12.5, z);
      group.add(wall);

      if (kind === 0) {
        // Colossal stacked building-block castle tower (looking straight up!)
        const tower = new THREE.Group();
        tower.position.set(sx, -0.4, z);
        for (let b = 0; b < 5; b++) {
          const bw = 6.2 - b * 0.55;
          const bh = 4.2;
          const block = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(bw, bh, bw)),
            toyMats[(idx + b) % toyMats.length],
          );
          block.position.set((b % 2 === 0 ? 0.35 : -0.35), bh * 0.5 + b * bh, 0);
          block.rotation.y = (b % 2 === 0 ? 0.08 : -0.07);
          block.castShadow = true;
          tower.add(block);
        }
        const roof = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(3.2, 5.2, 4)), toyMats[idx % toyMats.length]);
        roof.position.y = 23.6;
        roof.rotation.y = Math.PI / 4;
        tower.add(roof);
        group.add(tower);
      } else if (kind === 1) {
        // Giant crayon cluster leaning skyward like colored columns
        const cluster = new THREE.Group();
        cluster.position.set(sx, -0.4, z);
        for (let c = 0; c < 3; c++) {
          const crayon = new THREE.Group();
          const cm = toyMats[(idx + c * 2) % toyMats.length];
          const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.35, 1.35, 17.5, 14)), cm);
          body.position.y = 8.75;
          const wrapper = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.39, 1.39, 11.2, 14)), creamMat);
          wrapper.position.y = 8.2;
          const tip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(1.35, 4.4, 14)), cm);
          tip.position.y = 19.7;
          crayon.add(body, wrapper, tip);
          crayon.position.set((c - 1) * 2.1, 0, (c % 2 === 0 ? -1.8 : 1.8));
          crayon.rotation.z = side * (0.08 - c * 0.05);
          crayon.rotation.x = (c - 1) * 0.06;
          cluster.add(crayon);
        }
        group.add(cluster);
      } else {
        // Giant plush teddy-bear silhouette towering over the runway
        const bear = new THREE.Group();
        bear.position.set(sx, 0, z);
        const belly = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(5.6, 16, 14)), plushMat);
        belly.scale.set(1.0, 1.3, 0.92);
        belly.position.y = 6.8;
        const head = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(4.4, 16, 14)), plushMat);
        head.position.set(-side * 0.6, 15.8, 0);
        for (const ez of [-3.1, 3.1]) {
          const ear = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.65, 12, 10)), plushMat);
          ear.position.set(-side * 0.8, 19.5, ez);
          bear.add(ear);
        }
        bear.add(belly, head);
        group.add(bear);
      }
    }

    // Overhead giant wooden block rainbow arch framing the mouse's upward view!
    if (idx % 3 === 1) {
      const arch = new THREE.Mesh(
        trackGeom(new THREE.TorusGeometry(13.8, 1.35, 10, 28, Math.PI)),
        toyMats[idx % toyMats.length],
      );
      arch.position.set(cx, 7.6, z);
      group.add(arch);
    }
  }

  // 3. Toy Room Obstacles & Gimmicks
  const addGiantBlock = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const m = toyMats[Math.abs(Math.floor(z)) % toyMats.length];
    const cube = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.35, 2.35, 2.2)), m);
    cube.position.y = 1.18;
    cube.castShadow = true;
    g.add(cube);
    for (const sx of [-0.58, 0.58]) {
      for (const sz of [-0.54, 0.54]) {
        const stud = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.38, 0.38, 0.34, 12)), m);
        stud.position.set(sx, 2.5, sz);
        g.add(stud);
      }
    }
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `tr_block_${z}_${lane}`,
      kind: 'toyBlock',
      mesh: g,
      baseX: x,
      baseY: 1.35,
      baseZ: z,
      currentX: x,
      currentY: 1.35,
      currentZ: z,
      halfW: 1.24,
      halfH: 1.35,
      halfD: 1.18,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      statusLabel: '巨大ブロック！',
    });
  };

  const addCrayonHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const m = toyMats[(Math.abs(Math.floor(z)) + 2) % toyMats.length];
    const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.42, 0.42, 2.4, 12)), m);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.y = 0.42;
    shaft.castShadow = true;
    const tip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.42, 0.72, 12)), m);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(1.56, 0.42, 0);
    g.add(shaft, tip);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `tr_crayon_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.5,
      baseZ: z,
      currentX: x,
      currentY: 0.5,
      currentZ: z,
      halfW: 1.35,
      halfH: 0.52,
      halfD: 0.48,
      phaseOffset: z * 0.1,
      speed: 1.2,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBouncyBall = (z: number, phaseOffset: number, speed = 1.55) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.1, 16, 14)),
      toyMats[Math.abs(Math.floor(z)) % toyMats.length],
    );
    ball.castShadow = true;
    const stripe = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.06, 0.14, 8, 18)), creamMat);
    g.add(ball, stripe);
    const cx = getCenterX(z);
    g.position.set(cx, 1.1, z);
    group.add(g);

    obstacles.push({
      id: `tr_ball_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.1,
      baseZ: z,
      currentX: cx,
      currentY: 1.1,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.02,
      halfD: 1.05,
      phaseOffset,
      speed,
      amplitude: 3.4,
      direction: 1,
      isSolid: true,
    });
  };

  const addToyRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.86;
    holder.add(rotor);
    const drum = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.3, 14)),
      toyMats[3],
    );
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    rotor.add(drum);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 0.95, 0.36, 12)), toyMats[1]);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `tr_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.86,
      baseZ: z,
      currentX: cx,
      currentY: 0.86,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.2,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addToyHammerPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(12.2, 0.65, 0.65)), woodRailMat);
    beam.position.set(0, 6.2, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.16, 0.16, 4.1, 8)), metalMat);
    rod.position.set(0, -2.05, 0);
    const mallet = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 1.95, 14)), toyMats[0]);
    mallet.rotation.z = Math.PI / 2;
    mallet.position.set(0, -4.45, 0);
    pivot.add(rod, mallet);
    group.add(frame);

    obstacles.push({
      id: `tr_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addScatteredToysPit = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      legoPitMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `tr_pit_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'おもちゃの山！',
    });

    const lanePattern = [1, 0, 2];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const plank = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), woodRailMat);
      plank.position.set(px, 0.68, pz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);

      obstacles.push({
        id: `tr_plat_${z}_${i}`,
        kind: 'platform',
        mesh: plank,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addToyConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.34, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `tr_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addTrampolineSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 1.2, 0.28, 16)), toyMats[3]);
    base.position.y = 0.14;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.32, 1.26, 0.28, 18)), toyMats[1]);
    top.position.y = 0.4;
    padGroup.add(base, top);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `tr_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addToyFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.85, 1.55, 2.2, 16)), toyMats[0]);
    body.rotation.z = Math.PI / 2;
    body.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(body);
    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.48, 0.42)), toyMats[1]);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }
    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }
    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `tr_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'おもちゃ扇風機！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addGiantBlock(segment % 3, zCursor);
        addCrayonHurdle((segment + 1) % 3, zCursor - 16);
        addToyConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addScatteredToysPit(zCursor - 10, 22);
        addTrampolineSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addBouncyBall(zCursor, segment * 1.35, 1.55);
        addGiantBlock((segment + 2) % 3, zCursor - 22);
        addTrampolineSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addToyHammerPendulum(zCursor, segment * 0.9);
        addCrayonHurdle(0, zCursor - 22);
        addCrayonHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addToyFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addToyRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addToyRoller(zCursor, segment * 0.72);
        addScatteredToysPit(zCursor - 24, 20);
        addGiantBlock((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `tr_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `tr_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'toyroom',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/** Stage 20: Colossal Bookshelf Canyon (本棚) — towering hardcover cliffs, brass beams & reading lamps! */
function buildProceduralBookshelf(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.0 + 0.4) * 9.8;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const shelfFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.atticWood, color: 0x9e6f45, roughness: 0.68, metalness: 0.06 }),
  );
  const mahoganyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.85 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4a94f, roughness: 0.28, metalness: 0.86 }));
  const pageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4ead2, map: textures.pbr.bundles.paper.map, roughness: 0.9 }),
  );
  const spineColors = [0x8c2f39, 0x264653, 0x3d5a80, 0x6b4f3a, 0x2f6b55, 0x5c3a6e, 0xa86432];
  const spineMats = spineColors.map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0.06 })),
  );
  const lampGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.72 }),
  );

  // 1. Mahogany bookshelf runway + brass trim guide rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    shelfFloorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.94);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.3, 8, false)),
      brassMat,
    );
    group.add(bar);
  }

  const subFloor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(320, L + 240)), mahoganyMat);
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -1.6, -L / 2);
  group.add(subFloor);

  // 2. Sky-high bookshelves & giant leaning hardcover volumes towering overhead!
  for (let z = -18; z > -L + 12; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 5.8);

      // Massive vertical wooden bookcase back panel rising 28m up
      const back = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.4, 28, 25.5)), mahoganyMat);
      back.position.set(sx + side * 4.8, 12.5, z);
      group.add(back);

      // Shelf ledges climbing upward so mouse looks up into multi-story library shelves
      for (const sy of [0, 12.2, 23.5]) {
        const ledge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(9.0, 0.95, 25.5)), mahoganyMat);
        ledge.position.set(sx + side * 0.6, sy, z);
        group.add(ledge);
      }

      // Row of colossal vertical hardcover books on lower & upper shelves
      for (const tierY of [0.5, 12.7]) {
        for (let b = -2; b <= 2; b++) {
          const bH = 9.4 + ((idx + b + (tierY > 5 ? 1 : 0)) % 3) * 1.1;
          const bThick = 3.2;
          const sm = spineMats[(idx * 3 + b + 14 + (side === 1 ? 2 : 0)) % spineMats.length];
          const book = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(6.8, bH, bThick)), sm);
          book.position.set(sx, tierY + bH * 0.5, z + b * 4.3);
          // Slight leaning bookend tilt for dramatic towering canyon silhouette
          if (b === 2 && idx % 2 === 0) {
            book.rotation.x = 0.16;
          } else if (b === -2 && idx % 3 === 1) {
            book.rotation.x = -0.14;
          }
          book.castShadow = true;
          group.add(book);

          // Gold foil spine band
          const foil = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.6, bThick * 0.88)), brassMat);
          foil.position.set(sx - side * 3.42, tierY + bH * 0.72, z + b * 4.3);
          group.add(foil);
        }
      }
    }

    // Overhead wooden cross-beam & glowing brass reading lamp every few bays
    if (idx % 3 === 1) {
      const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(25, 1.2, 1.8)), mahoganyMat);
      beam.position.set(cx, 20.5, z);
      group.add(beam);

      const shade = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(2.2, 1.6, 12)), brassMat);
      shade.position.set(cx, 18.2, z);
      const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.8, 10, 8)), lampGlowMat);
      bulb.position.set(cx, 17.5, z);
      group.add(shade, bulb);
    }
  }

  // 3. Bookshelf Obstacles & Gimmicks
  const addBookStack = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    for (let b = 0; b < 3; b++) {
      const sm = spineMats[(Math.abs(Math.floor(z)) + b) % spineMats.length];
      const book = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.45, 0.78, 2.2)), sm);
      book.position.y = 0.39 + b * 0.78;
      book.rotation.y = (b - 1) * 0.12;
      book.castShadow = true;
      const pages = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.3, 0.6, 2.02)), pageMat);
      pages.position.set(0.08, 0.39 + b * 0.78, 0);
      pages.rotation.y = book.rotation.y;
      g.add(book, pages);
    }
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `bs_stack_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.25,
      baseZ: z,
      currentX: x,
      currentY: 1.25,
      currentZ: z,
      halfW: 1.3,
      halfH: 1.32,
      halfD: 1.18,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      statusLabel: '分厚い本！',
    });
  };

  const addPencilHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.32, 0.32, 2.55, 6)), spineMats[6]);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.y = 0.42;
    shaft.castShadow = true;
    const tip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.32, 0.65, 6)), pageMat);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(1.58, 0.42, 0);
    g.add(shaft, tip);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `bs_pencil_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.48,
      baseZ: z,
      currentX: x,
      currentY: 0.48,
      currentZ: z,
      halfW: 1.35,
      halfH: 0.48,
      halfD: 0.46,
      phaseOffset: z * 0.1,
      speed: 1.2,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingScroll = (z: number, phaseOffset: number, speed = 1.48) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.04, 16, 14)), brassMat);
    body.castShadow = true;
    const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.0, 0.12, 8, 16)), spineMats[0]);
    g.add(body, band);
    const cx = getCenterX(z);
    g.position.set(cx, 1.04, z);
    group.add(g);

    obstacles.push({
      id: `bs_orb_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.04,
      baseZ: z,
      currentX: cx,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.3,
      direction: 1,
      isSolid: true,
    });
  };

  const addPaperRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.82, 0.82, 3.25, 16)), pageMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), brassMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `bs_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.18,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addBookmarkPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(12.2, 0.56, 0.56)), mahoganyMat);
    beam.position.set(0, 6.1, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const ribbon = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 4.1, 0.14)), spineMats[0]);
    ribbon.position.set(0, -2.05, 0);
    const tassel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.92, 1.75, 12)), brassMat);
    tassel.position.set(0, -4.45, 0);
    pivot.add(ribbon, tassel);
    group.add(frame);

    obstacles.push({
      id: `bs_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.65,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addLoosePagesZone = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      pageMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `bs_pages_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'ちらかった紙！',
    });

    const lanePattern = [2, 1, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const book = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(2.85, 0.42, 5.2)),
        spineMats[(i + Math.abs(Math.floor(z))) % spineMats.length],
      );
      book.position.set(px, 0.68, pz);
      book.castShadow = true;
      book.receiveShadow = true;
      group.add(book);

      obstacles.push({
        id: `bs_plat_${z}_${i}`,
        kind: 'platform',
        mesh: book,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.21,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addBookConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.34, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `bs_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addNotebookSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.04, 1.12, 0.28, 16)), mahoganyMat);
    base.position.y = 0.14;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.26, 1.2, 0.28, 18)), brassMat);
    top.position.y = 0.4;
    padGroup.add(base, top);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `bs_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addLibraryFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.8, 1.5, 2.2, 16)), mahoganyMat);
    body.rotation.z = Math.PI / 2;
    body.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(body);
    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), brassMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }
    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffeacc, transparent: true, opacity: 0.56 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }
    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `bs_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'ページの風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addBookStack(segment % 3, zCursor);
        addPencilHurdle((segment + 1) % 3, zCursor - 16);
        addBookConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addLoosePagesZone(zCursor - 10, 22);
        addNotebookSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingScroll(zCursor, segment * 1.3, 1.5);
        addBookStack((segment + 2) % 3, zCursor - 22);
        addNotebookSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addBookmarkPendulum(zCursor, segment * 0.85);
        addPencilHurdle(0, zCursor - 22);
        addPencilHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addLibraryFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addPaperRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addPaperRoller(zCursor, segment * 0.7);
        addLoosePagesZone(zCursor - 24, 20);
        addBookStack((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `bs_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `bs_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(140, L + 20, 32);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'bookshelf',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/** Stage 21: Grand Walk-In Closet (ウォークインクローゼット) — double-height boutique racks & display towers! */
function buildProceduralWalkInCloset(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0 + 0.6) * 11.4;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.closetWood, color: 0xf0e0cc, roughness: 0.42, metalness: 0.08 }),
  );
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.pbr.bundles.marble.map, roughness: 0.24, metalness: 0.06 }),
  );
  const espressoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2a24, roughness: 0.72 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.22, metalness: 0.9 }));
  const creamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf7f0e6, roughness: 0.78 }));
  const velvetMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.closetLaundry, color: 0xc99ca3, roughness: 0.94, metalness: 0.02 }),
  );
  const garmentColors = [0x2e3545, 0x9c3d48, 0xd9c2a3, 0x456b65, 0x705675, 0xe8e0d5, 0xb88644];
  const garmentMats = garmentColors.map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, map: textures.pbr.bundles.fabric.map, roughness: 0.92 })),
  );
  const spotMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.72 }),
  );

  // 1. Polished herringbone-toned hardwood walkway + champagne-brass rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    floorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.94);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.3, 8, false)),
      brassMat,
    );
    group.add(bar);
  }

  const subFloor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(340, L + 260)), espressoMat);
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -1.6, -L / 2);
  group.add(subFloor);

  // 2. Double-height boutique walk-in closet architecture (28m towering wardrobes & overhead hanging racks!)
  for (let z = -18; z > -L + 12; z -= 28) {
    const idx = Math.abs(Math.floor(z / 28));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 6.4);
      const kind = (idx + (side === 1 ? 1 : 0)) % 3;

      // Towering espresso wardrobe alcove walls rising far overhead
      const back = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.4, 29, 27.5)), espressoMat);
      back.position.set(sx + side * 5.2, 13.0, z);
      group.add(back);

      if (kind === 0) {
        // Double-tier hanging coat & dress racks reaching sky-high
        for (const tierY of [11.5, 22.8]) {
          const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 22, 12)), brassMat);
          rod.rotation.x = Math.PI / 2;
          rod.position.set(sx, tierY, z);
          group.add(rod);
          for (let gIdx = -2; gIdx <= 2; gIdx++) {
            const gm = garmentMats[(idx + gIdx + 7 + (tierY > 15 ? 2 : 0)) % garmentMats.length];
            const garment = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.4, 9.2, 2.5)), gm);
            garment.position.set(sx, tierY - 5.2, z + gIdx * 3.9);
            garment.rotation.z = side * (gIdx % 2 === 0 ? 0.05 : -0.05);
            group.add(garment);
          }
        }
      } else if (kind === 1) {
        // Giant illuminated boutique handbag & designer box display tower
        const tower = new THREE.Group();
        tower.position.set(sx, -0.4, z);
        for (let t = 0; t < 4; t++) {
          const shelf = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(6.8, 0.7, 10.2)), marbleMat);
          shelf.position.y = 2.5 + t * 5.8;
          const displayBox = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(4.6, 3.4, 6.2)),
            garmentMats[(idx + t) % garmentMats.length],
          );
          displayBox.position.set(-side * 0.4, 4.55 + t * 5.8, 0);
          displayBox.castShadow = true;
          tower.add(shelf, displayBox);
        }
        group.add(tower);
      } else {
        // Giant round stacked hatbox column + marble base island
        const island = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(6.5, 4.2, 9.2)), marbleMat);
        island.position.set(sx, 1.8, z);
        group.add(island);
        for (let h = 0; h < 4; h++) {
          const r = 3.2 - h * 0.35;
          const hatbox = new THREE.Mesh(
            trackGeom(new THREE.CylinderGeometry(r, r, 3.6, 18)),
            garmentMats[(idx + h + 2) % garmentMats.length],
          );
          hatbox.position.set(sx, 5.7 + h * 3.8, z);
          hatbox.castShadow = true;
          group.add(hatbox);
        }
      }
    }

    // Overhead skylight ceiling beam + warm boutique spotlight globe
    if (idx % 3 === 1) {
      const bridge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(27, 1.2, 1.6)), brassMat);
      bridge.position.set(cx, 23.0, z);
      group.add(bridge);
      const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.15, 12, 10)), spotMat);
      bulb.position.set(cx, 21.8, z);
      group.add(bulb);
    }
  }

  // 3. Walk-In Closet Obstacles & Gimmicks
  const addHatbox = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const m = garmentMats[Math.abs(Math.floor(z)) % garmentMats.length];
    const box = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.22, 2.2, 18)), m);
    box.position.y = 1.1;
    box.castShadow = true;
    const lid = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.28, 1.28, 0.42, 18)), creamMat);
    lid.position.y = 2.25;
    g.add(box, lid);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `wc_hatbox_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.35,
      baseZ: z,
      currentX: x,
      currentY: 1.35,
      currentZ: z,
      halfW: 1.28,
      halfH: 1.4,
      halfD: 1.25,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      statusLabel: '巨大ハットボックス！',
    });
  };

  const addVelvetHanger = (lane: number, z: number) => {
    const g = new THREE.Group();
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.46, 0.42)), espressoMat);
    bar.position.y = 0.42;
    bar.castShadow = true;
    const hook = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.32, 0.08, 6, 12, Math.PI * 1.4)), brassMat);
    hook.position.set(0, 0.96, 0);
    g.add(bar, hook);
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `wc_hanger_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.56,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingSilkSpool = (z: number, phaseOffset: number, speed = 1.52) => {
    const g = new THREE.Group();
    const mat = garmentMats[Math.abs(Math.floor(z)) % garmentMats.length];
    const orb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 16, 14)), mat);
    orb.castShadow = true;
    const trim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.11, 8, 16)), brassMat);
    g.add(orb, trim);
    const cx = getCenterX(z);
    g.position.set(cx, 1.06, z);
    group.add(g);

    obstacles.push({
      id: `wc_spool_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.06,
      baseZ: z,
      currentX: cx,
      currentY: 1.06,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addVelvetRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 16)), creamMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 14)), brassMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `wc_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.22,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addScarfPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(12.2, 0.5, 0.5)), brassMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.1, 8)), brassMat);
    rod.position.set(0, -2.05, 0);
    const weight = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.55, 1.85, 0.48)), garmentMats[1]);
    weight.position.set(0, -4.45, 0);
    pivot.add(rod, weight);
    group.add(frame);

    obstacles.push({
      id: `wc_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.7,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addVelvetCarpetZone = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      velvetMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `wc_pile_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'ふかふかのカーペット！',
    });

    const lanePattern = [0, 2, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const lid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), marbleMat);
      lid.position.set(px, 0.68, pz);
      lid.castShadow = true;
      lid.receiveShadow = true;
      group.add(lid);

      obstacles.push({
        id: `wc_lid_${z}_${i}`,
        kind: 'platform',
        mesh: lid,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addBoutiqueConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.34, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `wc_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addOttomanSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.02, 1.1, 0.28, 16)), brassMat);
    base.position.y = 0.14;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.26, 1.2, 0.3, 18)), garmentMats[1]);
    top.position.y = 0.4;
    padGroup.add(base, top);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `wc_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addAirPurifierFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.8, 1.5, 2.2, 16)), creamMat);
    body.rotation.z = Math.PI / 2;
    body.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(body);
    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), brassMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }
    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff0d4, transparent: true, opacity: 0.6 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }
    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `wc_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '空気清浄機の風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addHatbox(segment % 3, zCursor);
        addVelvetHanger((segment + 1) % 3, zCursor - 16);
        addBoutiqueConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addVelvetCarpetZone(zCursor - 10, 22);
        addOttomanSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingSilkSpool(zCursor, segment * 1.3, 1.52);
        addHatbox((segment + 2) % 3, zCursor - 22);
        addOttomanSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addScarfPendulum(zCursor, segment * 0.85);
        addVelvetHanger(0, zCursor - 22);
        addVelvetHanger(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addAirPurifierFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addVelvetRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addVelvetRoller(zCursor, segment * 0.7);
        addVelvetCarpetZone(zCursor - 24, 20);
        addHatbox((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.24,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `wc_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `wc_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(140, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'walkincloset',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Shared helper for our 3 new giant mouse-scale courses (garden, aquarium, fireworks):
 * builds the standard obstacle cadence cleanly with themed materials.
 */
function buildStandardThemedGimmicks(params: {
  prefix: string;
  group: THREE.Group;
  obstacles: CourseObstacle[];
  textures: ProceduralTextureSet;
  length: number;
  getCenterX: (z: number) => number;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  blockColors: number[];
  blockLabel: string;
  hurdleColor: number;
  hurdleLabel: string;
  rollerColor: number;
  rollerLabel: string;
  zoneColor: number;
  zoneEmissive: number;
  zoneLabel: string;
  platformColor: number;
  springColor: number;
  fanColor: number;
}): void {
  const {
    prefix,
    group,
    obstacles,
    textures,
    length: L,
    getCenterX,
    trackGeo,
    trackMat,
    blockColors,
    blockLabel,
    hurdleColor,
    hurdleLabel,
    rollerColor,
    rollerLabel,
    zoneColor,
    zoneEmissive,
    zoneLabel,
    platformColor,
    springColor,
    fanColor,
  } = params;

  const blockMats = blockColors.map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.56, metalness: 0.08 })),
  );
  const hurdleMat = trackMat(new THREE.MeshStandardMaterial({ color: hurdleColor, roughness: 0.42, metalness: 0.12 }));
  const rollerMat = trackMat(new THREE.MeshStandardMaterial({ color: rollerColor, roughness: 0.34, metalness: 0.24 }));
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.45, metalness: 0.18 }));
  const zoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: zoneColor,
      emissive: zoneEmissive,
      emissiveIntensity: 0.22,
      roughness: 0.32,
      transparent: true,
      opacity: 0.86,
    }),
  );
  const platformMat = trackMat(new THREE.MeshStandardMaterial({ color: platformColor, roughness: 0.55, metalness: 0.1 }));
  const springMat = trackMat(new THREE.MeshStandardMaterial({ color: springColor, roughness: 0.28, metalness: 0.4 }));
  const fanMat = trackMat(new THREE.MeshStandardMaterial({ color: fanColor, roughness: 0.35, metalness: 0.45 }));

  const blockGeo = trackGeo(new THREE.BoxGeometry(2.35, 2.55, 2.35));
  const hurdleGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 3.0, 14));
  hurdleGeo.rotateZ(Math.PI / 2);
  const rollerGeo = trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 10.6, 18));
  rollerGeo.rotateZ(Math.PI / 2);
  const springCoilGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 0.55, 16));
  const platGeo = trackGeo(new THREE.BoxGeometry(2.9, 0.48, 4.2));
  const hammerPivotGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 5.4, 10));
  const hammerHeadGeo = trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 2.4, 14));
  hammerHeadGeo.rotateZ(Math.PI / 2);
  const fanBladeGeo = trackGeo(new THREE.BoxGeometry(0.32, 3.6, 0.58));

  const addBlock = (lane: number, z: number, idx: number) => {
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const m = new THREE.Mesh(blockGeo, blockMats[idx % blockMats.length]);
    m.position.set(x, 1.28, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    obstacles.push({
      id: `${prefix}_blk_${Math.round(-z)}_${lane}`,
      kind: 'toyBlock',
      mesh: m,
      baseX: x, baseY: 1.28, baseZ: z,
      currentX: x, currentY: 1.28, currentZ: z,
      halfW: 1.2, halfH: 1.28, halfD: 1.2,
      phaseOffset: 0, speed: 0, amplitude: 0, direction: 1,
      isSolid: true,
      statusLabel: blockLabel,
    });
  };

  const addHurdle = (lane: number, z: number) => {
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const h = new THREE.Group();
    const bar = new THREE.Mesh(hurdleGeo, hurdleMat);
    bar.position.y = 0.52;
    bar.castShadow = true;
    h.add(bar);
    h.position.set(x, 0, z);
    group.add(h);
    obstacles.push({
      id: `${prefix}_hrd_${Math.round(-z)}_${lane}`,
      kind: 'spoon',
      mesh: h,
      baseX: x, baseY: 0.52, baseZ: z,
      currentX: x, currentY: 0.52, currentZ: z,
      halfW: 1.48, halfH: 0.56, halfD: 0.45,
      phaseOffset: 0, speed: 0, amplitude: 0, direction: 1,
      isSolid: true,
      statusLabel: hurdleLabel,
    });
  };

  const addRoller = (z: number, phase: number) => {
    const cx = getCenterX(z);
    const r = new THREE.Mesh(rollerGeo, rollerMat);
    r.position.set(cx, 0.85, z);
    r.castShadow = true;
    group.add(r);
    obstacles.push({
      id: `${prefix}_rol_${Math.round(-z)}`,
      kind: 'cheeseRoller',
      mesh: r,
      baseX: cx, baseY: 0.85, baseZ: z,
      currentX: cx, currentY: 0.85, currentZ: z,
      halfW: 5.2, halfH: 0.88, halfD: 0.85,
      phaseOffset: phase, speed: 1.4, amplitude: 2.2, direction: 1,
      isSolid: true,
      statusLabel: rollerLabel,
    });
  };

  const addPendulum = (z: number, phase: number) => {
    const cx = getCenterX(z);
    const pivot = new THREE.Group();
    pivot.position.set(cx, 6.2, z);
    const shaft = new THREE.Mesh(hammerPivotGeo, trimMat);
    shaft.position.y = -2.7;
    const head = new THREE.Mesh(hammerHeadGeo, hurdleMat);
    head.position.y = -5.1;
    head.castShadow = true;
    pivot.add(shaft, head);
    group.add(pivot);
    obstacles.push({
      id: `${prefix}_ham_${Math.round(-z)}`,
      kind: 'hammer',
      mesh: pivot,
      baseX: cx, baseY: 1.1, baseZ: z,
      currentX: cx, currentY: 1.1, currentZ: z,
      halfW: 1.35, halfH: 1.15, halfD: 1.0,
      phaseOffset: phase, speed: 1.65, amplitude: 3.4, direction: 1,
      isSolid: true,
      statusLabel: hurdleLabel,
    });
  };

  const addSlowZone = (z: number, lenZ: number) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.8, 0.08, lenZ)), zoneMat);
    slab.position.set(cx, 0.04, z);
    slab.receiveShadow = true;
    group.add(slab);
    obstacles.push({
      id: `${prefix}_zone_${Math.round(-z)}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx, baseY: 0.04, baseZ: z,
      currentX: cx, currentY: 0.04, currentZ: z,
      halfW: 5.4, halfH: 0.35, halfD: lenZ * 0.5,
      phaseOffset: 0, speed: 0, amplitude: 0, direction: 1,
      isSolid: false,
      statusLabel: zoneLabel,
    });
    for (let k = -1; k <= 1; k++) {
      const pz = z + k * (lenZ * 0.28);
      const lane = (k + 3) % 3;
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[lane];
      const plat = new THREE.Mesh(platGeo, platformMat);
      plat.position.set(px, 0.32, pz);
      plat.receiveShadow = true;
      group.add(plat);
      obstacles.push({
        id: `${prefix}_plat_${Math.round(-pz)}_${lane}`,
        kind: 'platform',
        mesh: plat,
        baseX: px, baseY: 0.56, baseZ: pz,
        currentX: px, currentY: 0.56, currentZ: pz,
        halfW: 1.48, halfH: 0.35, halfD: 2.1,
        phaseOffset: 0, speed: 0, amplitude: 0, direction: 1,
        isSolid: false,
      });
    }
  };

  const addConveyor = (z: number, lenZ: number) => {
    const cx = getCenterX(z);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.conveyorOutbound,
        roughness: 0.55,
        metalness: 0.2,
      }),
    );
    const belt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.14, lenZ)), mat);
    belt.position.set(cx, 0.07, z);
    belt.userData.isConveyorBelt = true;
    group.add(belt);
    obstacles.push({
      id: `${prefix}_conv_${Math.round(-z)}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: cx, baseY: 0.07, baseZ: z,
      currentX: cx, currentY: 0.07, currentZ: z,
      halfW: 2.8, halfH: 0.3, halfD: lenZ * 0.5,
      phaseOffset: 0, speed: 1.0, amplitude: 0, direction: 1,
      isSolid: false,
      scrollMat: mat,
    });
  };

  const addSpring = (lane: number, z: number) => {
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    const sp = new THREE.Mesh(springCoilGeo, springMat);
    sp.position.set(x, 0.28, z);
    group.add(sp);
    obstacles.push({
      id: `${prefix}_spr_${Math.round(-z)}_${lane}`,
      kind: 'spring',
      mesh: sp,
      baseX: x, baseY: 0.28, baseZ: z,
      currentX: x, currentY: 0.28, currentZ: z,
      halfW: 1.25, halfH: 0.45, halfD: 1.25,
      phaseOffset: 0, speed: 0, amplitude: 0, direction: 1,
      isSolid: false,
    });
  };

  const addFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 0.9, 16)), fanMat);
    housing.rotation.z = Math.PI / 2;
    const blade = new THREE.Mesh(fanBladeGeo, trimMat);
    blade.position.x = -side * 0.52;
    fanGroup.add(housing, blade);
    fanGroup.position.set(cx + side * 5.8, 2.1, z);
    group.add(fanGroup);
    obstacles.push({
      id: `${prefix}_fan_${Math.round(-z)}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx + side * 5.8, baseY: 2.1, baseZ: z,
      currentX: cx + side * 5.8, currentY: 2.1, currentZ: z,
      halfW: 5.5, halfH: 2.6, halfD: 4.5,
      phaseOffset: 0, speed: 8, amplitude: 0, direction: -side as -1 | 1,
      isSolid: false,
      rotor: blade,
    });
  };

  let zCursor = -38;
  let seg = 0;
  while (zCursor > -(L - 52)) {
    switch (seg % 6) {
      case 0:
        addBlock(seg % 3, zCursor, seg);
        addHurdle((seg + 1) % 3, zCursor - 18);
        addBlock((seg + 2) % 3, zCursor - 36, seg + 1);
        zCursor -= 54;
        break;
      case 1:
        addSlowZone(zCursor - 12, 22);
        addSpring(seg % 3, zCursor - 34);
        zCursor -= 56;
        break;
      case 2:
        addRoller(zCursor, seg * 0.9);
        addConveyor(zCursor - 24, 22);
        zCursor -= 54;
        break;
      case 3:
        addPendulum(zCursor, seg * 1.1);
        addBlock(seg % 3, zCursor - 22, seg);
        addHurdle((seg + 2) % 3, zCursor - 36);
        zCursor -= 56;
        break;
      case 4:
        addFan(zCursor, seg % 2 === 0 ? -1 : 1);
        addRoller(zCursor - 24, seg * 1.25);
        zCursor -= 52;
        break;
      default:
        addConveyor(zCursor, 20);
        addPendulum(zCursor - 24, seg * 0.7);
        addBlock((seg + 1) % 3, zCursor - 40, seg);
        zCursor -= 58;
        break;
    }
    seg += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.62,
      roughness: 0.32,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.28,
      roughness: 0.4,
    }),
  );
  for (let bz = -76; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `${prefix}_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `${prefix}_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }
}

/** Stage 22: Giant Botanical Garden & Flower Beds (観葉植物と花壇) */
function buildProceduralGarden(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;
  const disposables: { dispose: () => void }[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const getCenterX = (z: number) => Math.sin(-z * 0.014) * 1.4;

  // Warm stone garden path & lush moss border
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f7658,
      map: textures.pbr.bundles.marble.map,
      roughness: 0.86,
      metalness: 0.03,
    }),
  );
  const pathMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 3.2, 0.5, L + 90)), floorMat);
  pathMesh.position.set(0, -0.25, -L / 2);
  pathMesh.receiveShadow = true;
  group.add(pathMesh);

  // Giant grass lawn banks beyond the stone borders
  const lawnMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b8742, roughness: 0.92 }));
  const brickMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc46d45, roughness: 0.78 }));
  const soilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.95 }));
  const potMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb85832, roughness: 0.74 }));
  const stemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7d39, roughness: 0.72 }));
  const leafMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2f7d3a, roughness: 0.62, side: THREE.DoubleSide })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x489c42, roughness: 0.58, side: THREE.DoubleSide })),
  ];
  const petalColors = [0xff6b8b, 0xffd147, 0xff8c42, 0xc084fc, 0xfff5e6];
  const petalMats = petalColors.map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, emissive: c, emissiveIntensity: 0.08 })),
  );
  const centerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }));

  const lawnGeo = trackGeo(new THREE.PlaneGeometry(54, L + 120));
  lawnGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const lawn = new THREE.Mesh(lawnGeo, lawnMat);
    lawn.position.set(side * (wallHalfWidth + 28), -0.08, -L / 2);
    lawn.receiveShadow = true;
    group.add(lawn);
  }

  const curbGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.35, 3.8));
  const potGeo = trackGeo(new THREE.CylinderGeometry(3.8, 2.7, 7.6, 16));
  const potRimGeo = trackGeo(new THREE.CylinderGeometry(4.2, 4.0, 1.1, 16));
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 16, 10));
  const leafGeo = trackGeo(new THREE.PlaneGeometry(6.8, 12.2));
  const petalGeo = trackGeo(new THREE.SphereGeometry(2.1, 10, 8));
  petalGeo.scale(0.85, 0.25, 1.65);

  for (let z = -10; z > -(L + 10); z -= 20) {
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      // Terracotta flower-bed brick edging
      const curb = new THREE.Mesh(curbGeo, brickMat);
      curb.position.set(cx + side * (wallHalfWidth + 0.9), 0.65, z);
      curb.receiveShadow = true;
      group.add(curb);
    }
    // Towering houseplants & giant flowers rising 20–28m overhead
    if (Math.abs(Math.round(z)) % 40 === 10) {
      for (const side of [-1, 1] as const) {
        const px = cx + side * (wallHalfWidth + 6.2);
        const pot = new THREE.Group();
        const body = new THREE.Mesh(potGeo, potMat);
        body.position.y = 3.8;
        const rim = new THREE.Mesh(potRimGeo, potMat);
        rim.position.y = 7.7;
        const soil = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(3.6, 14)), soilMat);
        soil.rotation.x = -Math.PI / 2;
        soil.position.y = 7.9;
        pot.add(body, rim, soil);
        // Giant fanning monstera / fern leaves leaning over the course
        for (let l = 0; l < 5; l++) {
          const leaf = new THREE.Mesh(leafGeo, leafMats[l % leafMats.length]);
          const ang = (l / 5) * Math.PI * 2;
          leaf.position.set(Math.cos(ang) * 2.1, 14.5 + (l % 2) * 3.0, Math.sin(ang) * 2.1);
          leaf.rotation.set(-0.68, ang, 0.25 * side);
          pot.add(leaf);
        }
        pot.position.set(px, 0, z);
        group.add(pot);
      }
    } else {
      for (const side of [-1, 1] as const) {
        const fx = cx + side * (wallHalfWidth + 5.0);
        const fGroup = new THREE.Group();
        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.position.y = 8;
        const bloom = new THREE.Group();
        bloom.position.set(0, 16.4, 0);
        bloom.rotation.z = side * 0.45;
        bloom.rotation.x = 0.22;
        const pm = petalMats[Math.abs(Math.round(z) + side) % petalMats.length];
        for (let p = 0; p < 6; p++) {
          const pet = new THREE.Mesh(petalGeo, pm);
          const a = (p / 6) * Math.PI * 2;
          pet.position.set(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4);
          pet.rotation.y = -a + Math.PI / 2;
          bloom.add(pet);
        }
        const core = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.55, 12, 10)), centerMat);
        bloom.add(core);
        fGroup.add(stem, bloom);
        fGroup.position.set(fx, 0, z);
        group.add(fGroup);
      }
    }
  }

  // Towering overhead greenhouse/pergola arches
  const archMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c5738, roughness: 0.78 }));
  const archGeo = trackGeo(new THREE.BoxGeometry(W + 14, 1.0, 1.8));
  for (let z = -60; z > -L; z -= 95) {
    const beam = new THREE.Mesh(archGeo, archMat);
    beam.position.set(getCenterX(z), 24.5, z);
    group.add(beam);
  }

  buildStandardThemedGimmicks({
    prefix: 'garden',
    group,
    obstacles,
    textures,
    length: L,
    getCenterX,
    trackGeo,
    trackMat,
    blockColors: [0xc46741, 0x5d9c51, 0xf2b749],
    blockLabel: '植木鉢ブロック！',
    hurdleColor: 0x6ea64e,
    hurdleLabel: '園芸ホース！',
    rollerColor: 0xb87644,
    rollerLabel: '丸太ローラー！',
    zoneColor: 0x4f7848,
    zoneEmissive: 0x20401e,
    zoneLabel: 'ぬかるみ花壇！',
    platformColor: 0xd9c7ad,
    springColor: 0xf472b6,
    fanColor: 0x6c9c70,
  });

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(150, L + 20, 26);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'garden',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/** Stage 23: Giant Aquarium Tunnel (水族館) — glowing glass arch, coral reefs & swimming fish! */
function buildProceduralAquarium(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;
  const disposables: { dispose: () => void }[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const getCenterX = (z: number) => Math.sin(-z * 0.012) * 1.15;

  // Shimmering aqua-glass deck
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e5c82,
      emissive: 0x0a304d,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.35,
    }),
  );
  const floorMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 3, 0.5, L + 90)), floorMat);
  floorMesh.position.set(0, -0.25, -L / 2);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Luminous translucent arched glass tunnel enveloping the whole run
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x5ad2f5,
      emissive: 0x105b85,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.24,
      side: THREE.BackSide,
    }),
  );
  const ribMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a4d66, roughness: 0.35, metalness: 0.72 }));
  const neonEdgeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x62f0ff }));
  const coralColors = [0xff6f91, 0xff9f68, 0x7c6cf0, 0x3ed9c2];
  const coralMats = coralColors.map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.22, roughness: 0.5 })),
  );

  const archRibGeo = trackGeo(new THREE.TorusGeometry(13.8, 0.42, 8, 28, Math.PI));
  const tubeGeo = trackGeo(new THREE.CylinderGeometry(14.0, 14.0, L + 80, 24, 1, true, 0, Math.PI));
  tubeGeo.rotateZ(Math.PI / 2);
  tubeGeo.rotateY(Math.PI / 2);
  const tunnel = new THREE.Mesh(tubeGeo, glassMat);
  tunnel.position.set(0, 0.2, -L / 2);
  group.add(tunnel);

  for (let side of [-1, 1] as const) {
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.18, L + 60)), neonEdgeMat);
    strip.position.set(side * (wallHalfWidth + 0.55), 0.14, -L / 2);
    group.add(strip);
  }

  for (let z = -14; z > -L; z -= 36) {
    const rib = new THREE.Mesh(archRibGeo, ribMat);
    rib.position.set(getCenterX(z), 0, z);
    group.add(rib);
  }

  // Animated swimming glowing fish & jellyfish silhouettes cruising outside the glass walls!
  interface Swimmer {
    mesh: THREE.Group;
    side: -1 | 1;
    baseY: number;
    baseX: number;
    zOffset: number;
    speed: number;
    phase: number;
  }
  const swimmers: Swimmer[] = [];
  const fishBodyGeo = trackGeo(new THREE.SphereGeometry(1.15, 10, 8));
  fishBodyGeo.scale(0.45, 0.85, 1.9);
  const fishTailGeo = trackGeo(new THREE.ConeGeometry(0.9, 1.5, 6));
  fishTailGeo.rotateX(Math.PI / 2);
  const fishColors = [0xffd166, 0x4cc9f0, 0xff7aa2, 0x80ffdb, 0xff9f1c];
  const fishMats = fishColors.map((c) =>
    trackMat(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 })),
  );
  const coralGeo = trackGeo(new THREE.DodecahedronGeometry(2.6, 0));

  for (let z = -22; z > -L; z -= 26) {
    const side = (Math.abs(Math.round(z / 26)) % 2 === 0 ? -1 : 1) as -1 | 1;
    // Coral reef clump outside tank glass
    const coral = new THREE.Mesh(coralGeo, coralMats[Math.abs(Math.round(z)) % coralMats.length]);
    coral.position.set(side * (wallHalfWidth + 6.5), 2.2, z);
    coral.scale.set(1.2, 2.2, 1.1);
    group.add(coral);

    // Swimming fish high & low around the tunnel
    const fish = new THREE.Group();
    const fm = fishMats[Math.abs(Math.round(z / 13)) % fishMats.length];
    const body = new THREE.Mesh(fishBodyGeo, fm);
    const tail = new THREE.Mesh(fishTailGeo, fm);
    tail.position.z = 2.0;
    fish.add(body, tail);
    const scale = 0.85 + (Math.abs(Math.sin(z)) * 1.15);
    fish.scale.setScalar(scale);
    const baseY = 4.5 + Math.abs(Math.cos(z * 0.13)) * 11.5;
    const baseX = side * (wallHalfWidth + 4.4 + Math.abs(Math.sin(z * 0.09)) * 4.5);
    fish.position.set(baseX, baseY, z);
    group.add(fish);
    swimmers.push({
      mesh: fish,
      side,
      baseY,
      baseX,
      zOffset: z,
      speed: 2.0 + Math.abs(Math.sin(z)) * 2.5,
      phase: z * 0.1,
    });
  }

  buildStandardThemedGimmicks({
    prefix: 'aqua',
    group,
    obstacles,
    textures,
    length: L,
    getCenterX,
    trackGeo,
    trackMat,
    blockColors: [0x249ec4, 0x3ec2bd, 0xe87d99],
    blockLabel: 'サンゴブロック！',
    hurdleColor: 0x5ae2ff,
    hurdleLabel: 'ガラスパイプ！',
    rollerColor: 0x2ec4b6,
    rollerLabel: 'アクアローラー！',
    zoneColor: 0x168aad,
    zoneEmissive: 0x0b5269,
    zoneLabel: '深い水たまり！',
    platformColor: 0x9de8f7,
    springColor: 0xffd166,
    fanColor: 0x38bdf8,
  });

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(180, L + 20, 22);
  group.add(dustParticles);

  let animClock = 0;
  const updateStageEffects = (dt: number): void => {
    animClock += dt;
    for (const sw of swimmers) {
      sw.mesh.position.y = sw.baseY + Math.sin(animClock * 1.4 + sw.phase) * 1.35;
      sw.mesh.position.z = sw.zOffset + Math.sin(animClock * 0.35 * sw.speed + sw.phase) * 7.5;
      sw.mesh.rotation.y = Math.sin(animClock * 4.5 + sw.phase) * 0.12;
    }
  };

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'aquarium',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Stage 24: Night Sky Fireworks Festival (花火) —
 * Dazzling fireworks launch and burst continuously on BOTH sides against a starry night sky!
 */
function buildProceduralFireworks(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;
  const disposables: { dispose: () => void }[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const getCenterX = (z: number) => Math.sin(-z * 0.01) * 0.9;

  // Sleek dark lakeside pier deck reflecting glowing lanterns
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x201d36,
      roughness: 0.34,
      metalness: 0.28,
    }),
  );
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 3, 0.5, L + 90)), floorMat);
  deck.position.set(0, -0.25, -L / 2);
  deck.receiveShadow = true;
  group.add(deck);

  // Glowing golden side rails & festival lanterns lining both edges
  const goldRailMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffcf5c }));
  const tubeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3a2e42, roughness: 0.52, metalness: 0.45 }));
  const lanternPalette = [0xff4d6d, 0xffbe0b, 0x38bdf8, 0xc084fc];
  const lanternMats = lanternPalette.map((c) => trackMat(new THREE.MeshBasicMaterial({ color: c })));

  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.16, L + 60)), goldRailMat);
    rail.position.set(side * (wallHalfWidth + 0.5), 0.12, -L / 2);
    group.add(rail);
  }

  const postGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 8));
  const lanternGeo = trackGeo(new THREE.SphereGeometry(0.95, 10, 8));
  const launchTubeGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.1, 4.6, 12));
  for (let z = -12; z > -L; z -= 26) {
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const px = cx + side * (wallHalfWidth + 1.85);
      const post = new THREE.Mesh(postGeo, tubeMat);
      post.position.set(px, 3.1, z);
      const orb = new THREE.Mesh(lanternGeo, lanternMats[Math.abs(Math.round(z) + side) % lanternMats.length]);
      orb.position.set(px, 6.6, z);
      group.add(post, orb);

      // Giant mortar launch tube standing outside each edge
      if (Math.abs(Math.round(z)) % 52 === 12) {
        const mortar = new THREE.Mesh(launchTubeGeo, tubeMat);
        mortar.position.set(cx + side * (wallHalfWidth + 9.5), 2.3, z);
        group.add(mortar);
      }
    }
  }

  // Deep starry night sky field flanking & arching overhead
  const starGeo = trackGeo(new THREE.BufferGeometry());
  const starCount = 520;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const ang = (Math.random() - 0.5) * Math.PI * 0.92;
    const rad = 42 + Math.random() * 28;
    starPos[i * 3] = Math.sin(ang) * rad;
    starPos[i * 3 + 1] = 16 + Math.cos(ang) * rad * 0.72;
    starPos[i * 3 + 2] = -Math.random() * (L + 80);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = trackMat(new THREE.PointsMaterial({ color: 0xfff6d8, size: 0.72, sizeAttenuation: true }));
  group.add(new THREE.Points(starGeo, starMat));

  // === DAZZLING DUAL-SIDE LIVE FIREWORKS SYSTEM ===
  // Uses additive-blended radial burst shells + rising rockets placed ahead on BOTH sides of the player!
  const SPARKS_PER_BURST = 32;
  const BURST_SLOTS = 8; // 4 on left, 4 on right alternating continuously
  interface FireworkShell {
    root: THREE.Group;
    rocket: THREE.Mesh;
    flash: THREE.Mesh;
    sparks: THREE.Points;
    sparkVel: Float32Array;
    sparkPos: Float32Array;
    sparkMat: THREE.PointsMaterial;
    flashMat: THREE.MeshBasicMaterial;
    rocketMat: THREE.MeshBasicMaterial;
    side: -1 | 1;
    phase: 'launch' | 'burst';
    timer: number;
    launchDur: number;
    burstDur: number;
    targetX: number;
    targetY: number;
    targetZ: number;
    color: THREE.Color;
  }

  const fwPalette = [
    new THREE.Color(0xff4d6d), // vivid rose red
    new THREE.Color(0xffd23f), // golden chrysanthemum
    new THREE.Color(0x38bdf8), // electric cyan
    new THREE.Color(0xc084fc), // royal violet
    new THREE.Color(0x4ade80), // emerald sparkle
    new THREE.Color(0xff9f43), // warm orange
    new THREE.Color(0xff77d9), // neon sakura pink
    new THREE.Color(0xfff5c0), // pure silver-gold
  ];

  const rocketGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.28, 2.4, 8));
  const flashGeo = trackGeo(new THREE.SphereGeometry(2.6, 12, 10));
  const shells: FireworkShell[] = [];

  for (let s = 0; s < BURST_SLOTS; s++) {
    const side = (s % 2 === 0 ? -1 : 1) as -1 | 1;
    const root = new THREE.Group();
    const color = fwPalette[s % fwPalette.length];

    const rocketMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfff3b0,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const rocket = new THREE.Mesh(rocketGeo, rocketMat);
    root.add(rocket);

    const flashMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: color.clone(),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const flash = new THREE.Mesh(flashGeo, flashMat);
    root.add(flash);

    const sparkPos = new Float32Array(SPARKS_PER_BURST * 3);
    const sparkVel = new Float32Array(SPARKS_PER_BURST * 3);
    const sGeo = trackGeo(new THREE.BufferGeometry());
    sGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = trackMat(
      new THREE.PointsMaterial({
        color: color.clone(),
        size: 1.55,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    const sparks = new THREE.Points(sGeo, sparkMat);
    root.add(sparks);

    group.add(root);
    shells.push({
      root,
      rocket,
      flash,
      sparks,
      sparkVel,
      sparkPos,
      sparkMat,
      flashMat,
      rocketMat,
      side,
      phase: 'launch',
      // Stagger starts so the night sky is already bursting brightly on frame 1!
      timer: (s / BURST_SLOTS) * 1.15,
      launchDur: 0.65,
      burstDur: 1.55,
      targetX: side * (16 + (s % 3) * 4),
      targetY: 20 + (s % 4) * 3.5,
      targetZ: -46 - s * 14,
      color: color.clone(),
    });
  }

  let fwColorIdx = 0;
  const resetShell = (sh: FireworkShell, playerZ: number, isReturn: boolean) => {
    const dir = isReturn ? 1 : -1;
    sh.phase = 'launch';
    sh.timer = 0;
    sh.launchDur = 0.55 + Math.random() * 0.28;
    sh.burstDur = 1.45 + Math.random() * 0.45;
    sh.targetX = getCenterX(playerZ) + sh.side * (14 + Math.random() * 11);
    sh.targetY = 17 + Math.random() * 13;
    sh.targetZ = playerZ + dir * (38 + Math.random() * 48);
    sh.color.copy(fwPalette[fwColorIdx % fwPalette.length]);
    fwColorIdx += 1;
    sh.sparkMat.color.copy(sh.color);
    sh.flashMat.color.copy(sh.color);
    sh.rocket.visible = true;
    sh.sparks.visible = false;
    sh.flash.visible = false;
    sh.sparkMat.opacity = 0;
    sh.flashMat.opacity = 0;

    // Seed spherical chrysanthemum burst velocities
    const speedBase = 9.5 + Math.random() * 4.5;
    for (let i = 0; i < SPARKS_PER_BURST; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / SPARKS_PER_BURST);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const spd = speedBase * (0.76 + Math.random() * 0.36);
      sh.sparkPos[i * 3] = 0;
      sh.sparkPos[i * 3 + 1] = 0;
      sh.sparkPos[i * 3 + 2] = 0;
      sh.sparkVel[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      sh.sparkVel[i * 3 + 1] = Math.cos(phi) * spd;
      sh.sparkVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
    }
    (sh.sparks.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  };

  // Trigger half the shells right away into mid-burst for instant dramatic skyline
  shells.forEach((sh, i) => {
    resetShell(sh, -20, false);
    if (i % 2 === 1) {
      sh.phase = 'burst';
      sh.timer = 0.25 + (i * 0.12);
      sh.rocket.visible = false;
      sh.sparks.visible = true;
      sh.flash.visible = true;
      sh.root.position.set(sh.targetX, sh.targetY, sh.targetZ);
    }
  });

  buildStandardThemedGimmicks({
    prefix: 'fw',
    group,
    obstacles,
    textures,
    length: L,
    getCenterX,
    trackGeo,
    trackMat,
    blockColors: [0xff4d6d, 0xffbe0b, 0x38bdf8],
    blockLabel: '花火筒ブロック！',
    hurdleColor: 0xffd166,
    hurdleLabel: '金のリボンバー！',
    rollerColor: 0xc084fc,
    rollerLabel: '光のローラー！',
    zoneColor: 0x33205e,
    zoneEmissive: 0x1d123b,
    zoneLabel: 'スモークゾーン！',
    platformColor: 0xffd56b,
    springColor: 0xff5c8a,
    fanColor: 0x62d8ff,
  });

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(160, L + 20, 28);
  group.add(dustParticles);

  const updateStageEffects = (
    dt: number,
    isReturn: boolean,
    _playerDistRatio: number,
    playerZ: number,
    _isClear: boolean,
    onBurst?: () => void,
  ): void => {
    for (const sh of shells) {
      sh.timer += dt;
      if (sh.phase === 'launch') {
        const t = Math.min(1, sh.timer / sh.launchDur);
        sh.root.position.set(sh.targetX, 1.5 + (sh.targetY - 1.5) * Math.pow(t, 0.72), sh.targetZ);
        sh.rocketMat.opacity = 1 - t * 0.25;
        if (t >= 1) {
          sh.phase = 'burst';
          sh.timer = 0;
          sh.rocket.visible = false;
          sh.sparks.visible = true;
          sh.flash.visible = true;
          sh.flash.scale.setScalar(1.0);
          sh.flashMat.opacity = 0.95;
          sh.sparkMat.opacity = 1.0;
          onBurst?.();
        }
      } else {
        const t = sh.timer / sh.burstDur;
        if (t >= 1) {
          resetShell(sh, playerZ, isReturn);
          continue;
        }
        sh.root.position.set(sh.targetX, sh.targetY, sh.targetZ);
        // Quick radiant core bloom flash
        const flashScale = 1 + t * 4.2;
        sh.flash.scale.setScalar(flashScale);
        sh.flashMat.opacity = Math.max(0, (1 - t * 3.4) * 0.92);
        // Expand radial sparks smoothly with delicate willow gravity droop
        const posAttr = sh.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = sh.sparkPos;
        const vel = sh.sparkVel;
        const drag = Math.exp(-dt * 1.45);
        for (let i = 0; i < SPARKS_PER_BURST; i++) {
          const idx = i * 3;
          vel[idx] *= drag;
          vel[idx + 1] = vel[idx + 1] * drag - dt * 4.2;
          vel[idx + 2] *= drag;
          arr[idx] += vel[idx] * dt;
          arr[idx + 1] += vel[idx + 1] * dt;
          arr[idx + 2] += vel[idx + 2] * dt;
        }
        posAttr.needsUpdate = true;
        sh.sparkMat.opacity = Math.max(0, 1 - Math.pow(t, 1.55));
        sh.sparkMat.size = 1.75 * (1 - t * 0.42);
      }
    }
  };

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'fireworks',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

function buildKitchenScenery(group: THREE.Group, length: number, textures: ProceduralTextureSet): void {
  const b = textures.pbr.bundles;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f0ee,
    normalMap: b.glass.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.14,
    metalness: 0.04,
    transparent: true,
    opacity: 0.36,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.2,
  });
  const toasterMat = new THREE.MeshStandardMaterial({
    color: 0xc9cfd4,
    map: b.metalBrushed.map,
    normalMap: b.metalBrushed.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: b.metalBrushed.roughnessMap,
    aoMap: b.metalBrushed.aoMap,
    aoMapIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.84,
    envMapIntensity: 1.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc6933c,
    map: b.metalAged.map,
    normalMap: b.metalAged.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: b.metalAged.roughnessMap,
    roughness: 0.36,
    metalness: 0.78,
  });
  const woodShelfMat = new THREE.MeshStandardMaterial({
    color: 0xb88450,
    map: b.wood.map,
    normalMap: b.wood.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: b.wood.roughnessMap,
    aoMap: b.wood.aoMap,
    aoMapIntensity: 0.48,
    roughness: 0.7,
  });
  const corkLidMat = new THREE.MeshStandardMaterial({
    color: 0xa67442,
    map: b.cork.map,
    normalMap: b.cork.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: b.cork.roughnessMap,
    aoMap: b.cork.aoMap,
    aoMapIntensity: 0.56,
    roughness: 0.9,
  });
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xf2e4c4,
    map: b.paper.map,
    normalMap: b.paper.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.9,
  });
  const potMat = new THREE.MeshPhysicalMaterial({
    color: 0x355c74,
    map: b.ceramic.map,
    normalMap: b.ceramic.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: b.ceramic.roughnessMap,
    aoMap: b.ceramic.aoMap,
    aoMapIntensity: 0.36,
    roughness: 0.38,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
  });
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.92 });
  applyPainterlyShading(toasterMat, 'metal');
  applyPainterlyShading(brassMat, 'metal');
  applyPainterlyShading(woodShelfMat, 'default');
  applyPainterlyShading(corkLidMat, 'default');
  applyPainterlyShading(labelMat, 'default');
  applyPainterlyShading(potMat, 'default');

  const spiceColors = [0xc94e32, 0xd99628, 0x4f7f3e, 0x825030];
  const jarBodyGeo = createChamferedCylinderGeometry(2.6, 7.6, 0.35, 24);
  const jarContentGeo = createChamferedCylinderGeometry(2.22, 5.1, 0.16, 20);
  const jarLidGeo = createChamferedCylinderGeometry(2.66, 1.15, 0.18, 24);
  const jarLabelGeo = new THREE.CylinderGeometry(2.64, 2.64, 2.5, 24, 1, true, -0.9, 1.8);
  const toasterBodyGeo = createBeveledBoxGeometry(7.2, 6.2, 10.2, 0.72, 3);
  const shelfGeo = createBeveledBoxGeometry(6, 0.8, 28, 0.14, 2);
  const bracketGeo = createBeveledBoxGeometry(4.4, 2.4, 0.55, 0.08, 2);
  const potGeo = new THREE.CylinderGeometry(4.4, 3.4, 5.2, 24);
  const potRimGeo = new THREE.TorusGeometry(4.35, 0.28, 12, 28);
  potRimGeo.rotateX(Math.PI / 2);

  // Periodic sculpted kitchen appliances, spice jars, bracketed shelves & ceramic pots
  for (let z = -30; z > -length; z -= 68) {
    const idx = Math.abs(Math.floor(z / 68));
    if (idx % 2 === 0) {
      const jar = new THREE.Group();
      const body = new THREE.Mesh(jarBodyGeo, glassMat);
      body.position.y = 3.8;
      const spiceMat = new THREE.MeshStandardMaterial({
        color: spiceColors[idx % spiceColors.length],
        map: b.stone.map,
        normalMap: b.stone.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.9,
      });
      applyPainterlyShading(spiceMat, 'default');
      const contents = new THREE.Mesh(jarContentGeo, spiceMat);
      contents.position.y = 2.6;
      const lid = new THREE.Mesh(jarLidGeo, corkLidMat);
      lid.position.y = 8.0;
      const neckRing = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.14, 10, 24), brassMat);
      neckRing.rotation.x = Math.PI / 2;
      neckRing.position.y = 7.35;
      const label = new THREE.Mesh(jarLabelGeo, labelMat);
      label.position.y = 4.2;
      label.rotation.y = -Math.PI * 0.5;
      jar.add(body, contents, lid, neckRing, label);
      jar.position.set(12.2, 0, z);
      group.add(jar);
    } else {
      const toaster = new THREE.Group();
      const body = new THREE.Mesh(toasterBodyGeo, toasterMat);
      body.position.y = 3.1;
      const trimBase = new THREE.Mesh(createBeveledBoxGeometry(7.5, 0.5, 10.5, 0.16, 2), brassMat);
      trimBase.position.y = 0.28;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 7.6), slotMat);
      slot.position.set(-1.3, 6.18, 0);
      const slot2 = slot.clone();
      slot2.position.x = 1.3;
      const leverStem = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.5), brassMat);
      leverStem.position.set(-3.8, 3.6, 0);
      const leverKnob = new THREE.Mesh(createBeveledBoxGeometry(0.65, 0.5, 1.3, 0.18, 2), corkLidMat);
      leverKnob.position.set(-4.15, 3.6, 0);
      toaster.add(body, trimBase, slot, slot2, leverStem, leverKnob);
      toaster.position.set(13.8, 0, z);
      group.add(toaster);
    }

    // Distant floating warm wood wall shelves with sculpted brackets & lived-in kitchen props
    if (idx % 3 === 0) {
      const shelfGroup = new THREE.Group();
      const sMat = woodShelfMat.clone();
      sMat.color.lerp(new THREE.Color(idx % 6 === 0 ? 0x8f643e : 0xb3895e), 0.35);
      const shelf = new THREE.Mesh(shelfGeo, sMat);
      shelfGroup.add(shelf);
      for (const bz of [-9.5, 9.5]) {
        const bracket = new THREE.Mesh(bracketGeo, brassMat);
        bracket.position.set(0.6, -1.45, bz);
        shelfGroup.add(bracket);
      }
      // Small lived-in spice canister, ceramic mug & stacked cookbooks resting on top of shelf
      const miniJar = new THREE.Mesh(createChamferedCylinderGeometry(1.2, 3.1, 0.16, 16), glassMat);
      miniJar.position.set(-0.2, 1.95, -7.2);
      const miniLid = new THREE.Mesh(createChamferedCylinderGeometry(1.25, 0.45, 0.08, 16), corkLidMat);
      miniLid.position.set(-0.2, 3.65, -7.2);
      const shelfBookA = new THREE.Mesh(
        createBeveledBoxGeometry(3.2, 1.0, 2.2, 0.12, 2),
        new THREE.MeshStandardMaterial({ color: 0x3b5c49, map: b.paper.map, roughness: 0.88 }),
      );
      shelfBookA.position.set(0.0, 0.9, 6.2);
      const shelfBookB = new THREE.Mesh(
        createBeveledBoxGeometry(2.8, 0.85, 1.95, 0.1, 2),
        new THREE.MeshStandardMaterial({ color: 0x8c4435, map: b.paper.map, roughness: 0.88 }),
      );
      shelfBookB.position.set(0.0, 1.82, 6.1);
      shelfBookB.rotation.y = 0.14;
      const mug = new THREE.Mesh(createChamferedCylinderGeometry(1.05, 1.9, 0.14, 16), potMat);
      mug.position.set(0.2, 1.35, -0.5);
      shelfGroup.add(miniJar, miniLid, shelfBookA, shelfBookB, mug);
      shelfGroup.position.set(18.5, 16.5, z);
      group.add(shelfGroup);
    }

    // Hand-glazed ceramic pot with rim & base saucer across the sunlit void
    if (idx % 3 === 1) {
      const potGroup = new THREE.Group();
      const pot = new THREE.Mesh(potGeo, potMat);
      const rim = new THREE.Mesh(potRimGeo, potMat);
      rim.position.y = 2.55;
      const saucer = new THREE.Mesh(createChamferedCylinderGeometry(3.9, 0.55, 0.15, 24), corkLidMat);
      saucer.position.y = -2.6;
      potGroup.add(pot, rim, saucer);
      potGroup.position.set(-14.5, -2.2, z - 12);
      group.add(potGroup);
    }
  }
}

export function switchCourseVisualPhase(
  course: BuiltCourse,
  textures: ProceduralTextureSet,
  isReturn: boolean,
): void {
  const nextTex = isReturn ? textures.conveyorReturn : textures.conveyorOutbound;
  course.group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj.userData.isConveyorBelt) {
      const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
      mat.map = nextTex;
      mat.needsUpdate = true;
    }
  });
  // Sync scrollMat references stored on obstacles (Conveyors + Speed Boost -> Reverse Slow Trap!)
  const flippedBoostMats = new Set<THREE.MeshStandardMaterial>();
  for (const obs of course.obstacles) {
    if (obs.kind === 'conveyor' && obs.scrollMat) {
      obs.scrollMat.map = nextTex;
      obs.scrollMat.needsUpdate = true;
    } else if (obs.kind === 'speedBoost' && obs.scrollMat) {
      // Keep pad oriented toward -Z on return so red arrows point opposite the +Z return runner (reverse slow trap!)
      obs.mesh.rotation.y = 0;
      const rimMat = obs.mesh.userData.rimMat as THREE.MeshStandardMaterial | undefined;
      if (rimMat) {
        rimMat.color.setHex(isReturn ? 0xff4d4d : 0xffd043);
        rimMat.emissive.setHex(isReturn ? 0xc92a2a : 0xff9800);
      }
      if (!flippedBoostMats.has(obs.scrollMat)) {
        flippedBoostMats.add(obs.scrollMat);
        const swapTex = isReturn
          ? (obs.scrollMat.userData.returnTex as THREE.Texture | undefined)
          : (obs.scrollMat.userData.outboundTex as THREE.Texture | undefined);
        if (swapTex) {
          obs.scrollMat.map = swapTex;
          obs.scrollMat.emissiveMap = swapTex;
          obs.scrollMat.emissive.setHex(isReturn ? 0xe02828 : 0xffa014);
          obs.scrollMat.needsUpdate = true;
        }
      }
    }
  }
}
