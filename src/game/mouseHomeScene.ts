import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MOUSE_PROFILES } from './config';
import { createTaperedTubeGeometry } from './geometryCraft';
import {
  getHouseCompletionCount,
  HOUSE_ITEMS,
  RARE_UPGRADES,
  type HouseCategory,
} from './houseData';
import {
  getDialogueRoomStage,
  recordMouseHomeVisit,
  selectMouseDialogue,
  type DialogueMouseId,
  type DialogueReaction,
  type DialogueRoomStage,
  type DialogueSelection,
} from './mouseDialogue';
import { buildHousePlant, type HousePlantRig } from './housePlant';
import { MouseCharacter } from './mouseCharacter';
import {
  getCostumeProgress,
  isRareSlotActive,
  isRareUnlocked,
  loadProgress,
  type ProgressData,
} from './progress';
import type { CheeseAttachConfig, MouseId } from './types';
import type { ProceduralTextureSet } from './textures';

const ROOM_HALF_W = 5.4;
const ROOM_HALF_D = 4.2;
const WALL_H = 4.75;
const MOUSE_SCALE = 0.7;
const DAY_CYCLE_SECONDS = 180; // 1 full day = 3 minutes

type DayPeriod = 'sunrise' | 'day' | 'sunset' | 'night';

const ZERO_CHEESE_CFG: CheeseAttachConfig = {
  offsetX: 0,
  offsetY: 1.5,
  offsetZ: 0,
  scale: 0.5,
  tiltX: 0,
  bobAmplitude: 0,
};

type HomeBehavior =
  | 'walk'
  | 'trot'
  | 'look'
  | 'sit'
  | 'sleep'
  | 'groom'
  | 'social'
  | 'eat'
  | 'sniff_plant'
  | 'play_toy'
  | 'inspect_shelf'
  | 'celebrate'
  | 'reno_plank'
  | 'reno_hammer'
  | 'reno_press_wall'
  | 'reno_pull_wall'
  | 'reno_roll_wall'
  | 'reno_watch'
  | 'reno_admire'
  | 'tap_question'
  | 'tap_wave'
  | 'tap_happy'
  | 'tap_look_friends'
  | 'tap_shy'
  | 'tap_smirk'
  | 'patrol_wall'
  | 'sniff_floor'
  | 'zoomie'
  | 'spin_play'
  | 'stretch'
  | 'nap_floor';

type CelebrateStyle = 'spin_hop' | 'double_bounce' | 'big_leap' | 'face_friend';

interface SpeechBubble {
  sprite: THREE.Sprite;
  agentIdx: number;
  life: number;
  maxLife: number;
  isRare: boolean;
  aspect: number;
  baseWidth: number;
}

interface MouseTools {
  plank: THREE.Group;
  hammer: THREE.Group;
  roller: THREE.Group;
}

interface HomeMouseAgent {
  id: MouseId;
  personality: 'explorer' | 'foodie' | 'playful' | 'cuddly';
  celebrateStyle: CelebrateStyle;
  char: MouseCharacter;
  tools: MouseTools;
  x: number;
  z: number;
  y: number;
  targetX: number;
  targetZ: number;
  targetY: number;
  onFurnitureId: string | null;
  facingY: number;
  behavior: HomeBehavior;
  timer: number;
  phase: number;
  partnerIdx: number;
  celebrateTimer: number;
  sleepDotTimer: number;
  earTwitchTimer: number;
  headTiltTarget: number;
  tapReactionTimer: number;
  tapCycle: number;
  lastQuote?: string;
  hitMesh: THREE.Mesh;
}

interface SparkleParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  spin: number;
  isDust: boolean;
}

interface AssemblyPart {
  obj: THREE.Object3D;
  startPos: THREE.Vector3;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
  restScale: THREE.Vector3;
  rotOffset: THREE.Euler;
  delay: number;
}

interface RenovationState {
  kind: 'floor' | 'wall' | 'furniture' | 'decoration' | 'lighting';
  itemId?: string;
  labelJa: string;
  elapsed: number;
  duration: number;
  phase: 'work' | 'finish';
  dustTimer: number;
  targetLightLv?: number;
  oldFloorOverlay?: THREE.Mesh;
  floorSweepBar?: THREE.Mesh;
  oldWallOverlays?: { pivot: THREE.Group; mesh: THREE.Mesh }[];
  assemblyParts?: AssemblyPart[];
  assemblyGroup?: THREE.Group;
}

interface PairedTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makePairedCanvas(
  size: number,
  drawColor: (ctx: CanvasRenderingContext2D, s: number) => void,
  drawBump: (ctx: CanvasRenderingContext2D, s: number) => void,
  drawRough: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
): PairedTextureSet {
  const mk = (isColor: boolean, fn: (ctx: CanvasRenderingContext2D, s: number) => void) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    fn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = anisotropy;
    return tex;
  };
  return {
    map: mk(true, drawColor),
    bumpMap: mk(false, drawBump),
    roughnessMap: mk(false, drawRough),
  };
}

function createFloorSets(anisotropy: number): PairedTextureSet[] {
  const size = 512;
  const rows = 8;
  const h = size / rows;

  const drawPlankGrain = (
    ctx: CanvasRenderingContext2D,
    y0: number,
    height: number,
    seed: number,
    stroke: string,
    count: number,
  ) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    for (let g = 0; g < count; g++) {
      const gy = y0 + 5 + g * ((height - 10) / count);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 32; x <= size; x += 64) {
        const wy = gy + Math.sin(x * 0.015 + seed * 1.9 + g) * 2.5;
        ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  };

  // Level 0: Aged, scratched, water-stained boards with dark crevices & dust
  const lv0 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#473222';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        const tone = 68 + ((r * 23) % 30);
        const grad = ctx.createLinearGradient(0, r * h, 0, r * h + h);
        grad.addColorStop(0, `rgb(${tone + 18}, ${tone - 8}, ${tone - 26})`);
        grad.addColorStop(0.5, `rgb(${tone + 10}, ${tone - 14}, ${tone - 32})`);
        grad.addColorStop(1, `rgb(${tone}, ${tone - 22}, ${tone - 40})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, r * h + 2, s, h - 4);
        drawPlankGrain(ctx, r * h, h, r, 'rgba(30,16,8,0.42)', 7);
        // Subtle knot
        if (r === 1 || r === 4 || r === 6) {
          const kx = ((r * 179 + 90) % (s - 60)) + 30;
          ctx.fillStyle = 'rgba(38,22,12,0.55)';
          ctx.beginPath();
          ctx.ellipse(kx, r * h + h * 0.52, 14, 7, 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
        // Dark missing plank gap
        if (r === 2 || r === 5) {
          ctx.fillStyle = '#1f130c';
          ctx.fillRect(r === 2 ? 78 : 286, r * h + 4, 96, h - 8);
        }
        // Seam + nail heads
        ctx.fillStyle = '#24150c';
        ctx.fillRect(0, r * h, s, 3.5);
        const jointX = (r * 163 + 80) % s;
        ctx.fillRect(jointX, r * h, 3, h);
        ctx.fillStyle = '#332c28';
        ctx.fillRect(jointX - 10, r * h + 10, 3, 3);
        ctx.fillRect(jointX - 10, r * h + h - 13, 3, 3);
        ctx.fillRect(jointX + 9, r * h + 10, 3, 3);
        ctx.fillRect(jointX + 9, r * h + h - 13, 3, 3);
      }
      // Water stains & dust
      for (const [sx, sy, sr] of [[128, 142, 68], [392, 294, 76], [248, 424, 58]]) {
        const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, sr);
        g.addColorStop(0, 'rgba(30,20,12,0.55)');
        g.addColorStop(0.65, 'rgba(42,30,18,0.22)');
        g.addColorStop(1, 'rgba(42,30,18,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
      }
      ctx.strokeStyle = 'rgba(170,140,108,0.28)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 32; i++) {
        const x = (i * 89) % s;
        const y = (i * 53) % s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 26, y + (i % 2 === 0 ? 11 : -9));
        ctx.stroke();
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        drawPlankGrain(ctx, r * h, h, r, '#6a6a6a', 7);
        ctx.fillStyle = '#1f1f1f';
        ctx.fillRect(0, r * h, s, 4);
        ctx.fillRect((r * 163 + 80) % s, r * h, 3, h);
        if (r === 2 || r === 5) ctx.fillRect(r === 2 ? 78 : 286, r * h + 4, 96, h - 8);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#ececec';
      ctx.fillRect(0, 0, s, s);
      // Slight sheen only on worn center paths
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = r % 2 === 0 ? '#dcdcdc' : '#f2f2f2';
        ctx.fillRect(0, r * h + 2, s, h - 4);
      }
    },
    2,
    2,
    anisotropy,
  );

  // Level 1: Repaired & swept clean warm aged planks
  const lv1 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#6e4d30';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        const base = 114 + ((r * 19) % 24);
        ctx.fillStyle = `rgb(${base + 26}, ${base - 8}, ${base - 38})`;
        ctx.fillRect(0, r * h + 1, s, h - 2);
        drawPlankGrain(ctx, r * h, h, r + 3, 'rgba(54,32,16,0.26)', 6);
        ctx.fillStyle = '#472d18';
        ctx.fillRect(0, r * h, s, 2.5);
        ctx.fillRect((r * 197 + 44) % s, r * h, 2, h);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#a4a4a4';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        drawPlankGrain(ctx, r * h, h, r + 3, '#888888', 6);
        ctx.fillStyle = '#383838';
        ctx.fillRect(0, r * h, s, 2.5);
        ctx.fillRect((r * 197 + 44) % s, r * h, 2, h);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = r % 2 === 0 ? '#bcbcbc' : '#d2d2d2';
        ctx.fillRect(0, r * h + 2, s, h - 4);
      }
    },
    2,
    2,
    anisotropy,
  );

  // Level 2: Brand-new warm honey-oak strip flooring
  const lv2 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#a9743e';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        const base = 178 + ((r * 13) % 24);
        const grad = ctx.createLinearGradient(0, r * h, 0, r * h + h);
        grad.addColorStop(0, `rgb(${base + 22}, ${base - 32}, ${base - 88})`);
        grad.addColorStop(1, `rgb(${base + 8}, ${base - 44}, ${base - 96})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, r * h + 1, s, h - 2);
        drawPlankGrain(ctx, r * h, h, r + 9, 'rgba(110,64,26,0.2)', 8);
        ctx.fillStyle = '#784b20';
        ctx.fillRect(0, r * h, s, 2);
        ctx.fillRect((r * 149 + 64) % s, r * h, 1.5, h);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#b4b4b4';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        drawPlankGrain(ctx, r * h, h, r + 9, '#9e9e9e', 8);
        ctx.fillStyle = '#484848';
        ctx.fillRect(0, r * h, s, 2);
        ctx.fillRect((r * 149 + 64) % s, r * h, 1.5, h);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = r % 2 === 0 ? '#787878' : '#969696';
        ctx.fillRect(0, r * h + 1, s, h - 2);
      }
    },
    2,
    2,
    anisotropy,
  );

  // Level 3: Luxury inlaid herringbone/parquet oak with brass accents
  const lv3 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#c48d4f';
      ctx.fillRect(0, 0, s, s);
      const tile = 64;
      for (let y = 0; y < s; y += tile) {
        for (let x = 0; x < s; x += tile) {
          const alt = ((x / tile) + (y / tile)) % 2 === 0;
          const grad = ctx.createLinearGradient(x, y, x + tile, y + tile);
          grad.addColorStop(0, alt ? '#e0ae6e' : '#c99050');
          grad.addColorStop(1, alt ? '#bd8444' : '#a86e34');
          ctx.fillStyle = grad;
          ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
          ctx.strokeStyle = 'rgba(84,48,16,0.18)';
          ctx.lineWidth = 1;
          for (let k = 8; k < tile; k += 10) {
            ctx.beginPath();
            if (alt) {
              ctx.moveTo(x + 2, y + k);
              ctx.lineTo(x + tile - 2, y + k);
            } else {
              ctx.moveTo(x + k, y + 2);
              ctx.lineTo(x + k, y + tile - 2);
            }
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(235, 194, 102, 0.52)';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
        }
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(0, 0, s, s);
      const tile = 64;
      ctx.strokeStyle = '#4e4e4e';
      ctx.lineWidth = 2;
      for (let y = 0; y < s; y += tile) {
        for (let x = 0; x < s; x += tile) {
          ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
        }
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#4c4c4c';
      ctx.fillRect(0, 0, s, s);
      const tile = 64;
      for (let y = 0; y < s; y += tile) {
        for (let x = 0; x < s; x += tile) {
          ctx.fillStyle = ((x / tile) + (y / tile)) % 2 === 0 ? '#424242' : '#5e5e5e';
          ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        }
      }
    },
    2,
    2,
    anisotropy,
  );

  return [lv0, lv1, lv2, lv3];
}

function createWallSets(anisotropy: number): PairedTextureSet[] {
  const size = 512;

  // Level 0: Peeling wallpaper, damp stains, exposed plaster & fine cracks
  const lv0 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#6c5c4c';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? 'rgba(84,70,54,0.48)' : 'rgba(136,120,102,0.22)';
        ctx.fillRect(x, 0, 16, s);
      }
      // Exposed plaster peeling tears
      ctx.fillStyle = '#8b7e6d';
      ctx.beginPath();
      ctx.moveTo(64, 34); ctx.lineTo(176, 52); ctx.lineTo(154, 186); ctx.lineTo(78, 152); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#382c21'; ctx.lineWidth = 3.5; ctx.stroke();

      ctx.fillStyle = '#4c3e32';
      ctx.beginPath();
      ctx.moveTo(324, 210); ctx.lineTo(438, 190); ctx.lineTo(454, 356); ctx.lineTo(346, 322); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2d2219'; ctx.lineWidth = 3; ctx.stroke();

      // Moisture stains
      for (const [sx, sy, sr] of [[248, 86, 78], [88, 396, 86], [442, 66, 58]]) {
        const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, sr);
        g.addColorStop(0, 'rgba(38,26,18,0.52)');
        g.addColorStop(1, 'rgba(38,26,18,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
      }
      // Cracks
      ctx.strokeStyle = '#2a2018';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(256, 118); ctx.lineTo(276, 168); ctx.lineTo(260, 212); ctx.lineTo(294, 272);
      ctx.stroke();
      // Old faded wood baseboard
      ctx.fillStyle = '#3f2b1c';
      ctx.fillRect(0, s - 48, s, 48);
    },
    (ctx, s) => {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#585858';
      ctx.beginPath();
      ctx.moveTo(64, 34); ctx.lineTo(176, 52); ctx.lineTo(154, 186); ctx.lineTo(78, 152); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#202020'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(256, 118); ctx.lineTo(276, 168); ctx.lineTo(260, 212); ctx.lineTo(294, 272);
      ctx.stroke();
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, s - 48, s, 48);
    },
    (ctx, s) => {
      ctx.fillStyle = '#f0f0f0';
      ctx.fillRect(0, 0, s, s);
    },
    2,
    1,
    anisotropy,
  );

  // Level 1: Freshly plastered warm linen-beige wall
  const lv1 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#ccb89c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.08)' : 'rgba(120,92,62,0.06)';
        ctx.fillRect((i * 73) % s, (i * 139) % s, 16, 6);
      }
      ctx.fillStyle = '#9b744e';
      ctx.fillRect(0, s - 64, s, 64);
      ctx.fillStyle = '#bf9669';
      ctx.fillRect(0, s - 70, s, 7);
    },
    (ctx, s) => {
      ctx.fillStyle = '#989898';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#d6d6d6';
      ctx.fillRect(0, s - 64, s, 64);
    },
    (ctx, s) => {
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(0, 0, s, s);
    },
    2,
    1,
    anisotropy,
  );

  // Level 2: Cream woven vertical-stripe wallpaper + raised wood wainscoting
  const lv2 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#f0e2c6';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? '#e3cfa7' : '#f6ebd7';
        ctx.fillRect(x, 0, 16, s - 144);
      }
      ctx.fillStyle = '#9c6e42';
      ctx.fillRect(0, s - 144, s, 144);
      ctx.fillStyle = '#cc9f68';
      ctx.fillRect(0, s - 152, s, 10);
      for (let x = 16; x < s; x += 96) {
        ctx.fillStyle = '#8a5d36';
        ctx.fillRect(x, s - 126, 68, 96);
        ctx.strokeStyle = '#c49660';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, s - 126, 68, 96);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#cccccc';
      ctx.fillRect(0, s - 144, s, 144);
      for (let x = 16; x < s; x += 96) {
        ctx.fillStyle = '#787878';
        ctx.fillRect(x + 4, s - 122, 60, 88);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, 0, s, s - 144);
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, s - 144, s, 144);
    },
    2,
    1,
    anisotropy,
  );

  // Level 3: Royal burgundy damask wallpaper + walnut wainscoting & double gold molding
  const lv3 = makePairedCanvas(
    size,
    (ctx, s) => {
      ctx.fillStyle = '#7d2629';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(238, 196, 86, 0.3)';
      ctx.lineWidth = 2;
      for (let y = 0; y < s - 152; y += 64) {
        for (let x = 0; x < s; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x + 32, y + 6);
          ctx.lineTo(x + 58, y + 32);
          ctx.lineTo(x + 32, y + 58);
          ctx.lineTo(x + 6, y + 32);
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = 'rgba(246, 204, 84, 0.25)';
          ctx.beginPath();
          ctx.arc(x + 32, y + 32, 6.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#4c261b';
      ctx.fillRect(0, s - 152, s, 152);
      ctx.fillStyle = '#e6b848';
      ctx.fillRect(0, s - 160, s, 10);
      ctx.fillRect(0, s - 22, s, 6);
      for (let x = 14; x < s; x += 96) {
        ctx.fillStyle = '#3d1c13';
        ctx.fillRect(x, s - 134, 70, 96);
        ctx.strokeStyle = '#dfb046';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x, s - 134, 70, 96);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#929292';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, s - 152, s, 152);
      for (let x = 14; x < s; x += 96) {
        ctx.fillStyle = '#707070';
        ctx.fillRect(x + 4, s - 130, 62, 88);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#b4b4b4';
      ctx.fillRect(0, 0, s, s - 152);
      ctx.fillStyle = '#5a5a5a';
      ctx.fillRect(0, s - 152, s, 152);
    },
    2,
    1,
    anisotropy,
  );

  return [lv0, lv1, lv2, lv3];
}

/**
 * Deterministic fast hash & quintic value noise for photorealistic procedural Italian marble.
 */
function marbleHash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function marbleNoise2(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const wrap = (a: number) => (period > 0 ? ((a % period) + period) % period : a);
  const x0 = wrap(xi);
  const x1 = wrap(xi + 1);
  const y0 = wrap(yi);
  const y1 = wrap(yi + 1);
  const aa = marbleHash2(x0, y0, seed);
  const ba = marbleHash2(x1, y0, seed);
  const ab = marbleHash2(x0, y1, seed);
  const bb = marbleHash2(x1, y1, seed);
  const lx0 = aa + (ba - aa) * u;
  const lx1 = ab + (bb - ab) * u;
  return lx0 + (lx1 - lx0) * v;
}

function marbleFbm(x: number, y: number, octaves: number, period: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += marbleNoise2(x * freq, y * freq, period > 0 ? period * freq : 0, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Evaluates a single pixel of authentic Calacatta Gold Italian marble (albedo RGB + height + roughness).
 */
function sampleCalacattaPixel(
  u: number,
  v: number,
  period: number,
  seed: number,
  toneShift: number,
  goldRichness = 1.0,
): [number, number, number, number, number] {
  const s = period > 0 ? period : 1;
  const x = u * s;
  const y = v * s;

  // Two-stage domain warping for sinuous geological strata flow
  const wx1 = marbleFbm(x + 1.3, y + 4.7, 4, period, seed + 11);
  const wy1 = marbleFbm(x + 5.9, y + 2.1, 4, period, seed + 23);
  const wx2 = marbleFbm(x + wx1 * 2.15 + 3.2, y + wy1 * 2.15 + 1.4, 4, period, seed + 37);
  const wy2 = marbleFbm(x + wx1 * 2.15 + 7.1, y + wy1 * 2.15 + 6.3, 4, period, seed + 53);

  // Soft translucent alabaster / warm-cool mineral body clouding
  const cloud = marbleFbm(x + wx2 * 1.4, y + wy2 * 1.4, 4, period, seed + 71);
  const baseMix = Math.min(1, Math.max(0, (cloud - 0.18) * 1.45));
  // Alabaster ivory-white (#f4f1ea) blending softly into cool dove-grey mineral cloud (#d5d3cf)
  let r = 244 - baseMix * 31 + toneShift;
  let g = 241 - baseMix * 32 + toneShift;
  let b = 234 - baseMix * 28 + toneShift;

  // Diagonal primary Calacatta fracture vein (broad smoky halo + crisp graphite core)
  const diagCoord = (u * 1.15 + v * 0.72) * Math.PI * 2;
  const veinWave1 = Math.sin(diagCoord + wx2 * 5.8 + wy2 * 2.6);
  const ridge1 = 1 - Math.abs(veinWave1);
  const halo1 = Math.pow(Math.max(0, ridge1), 4.0);
  const midVein1 = Math.pow(Math.max(0, ridge1), 10.5);
  const coreVein1 = Math.pow(Math.max(0, ridge1), 22.0);

  // Secondary crossing fine branching tributary vein
  const diag2 = (u * 0.55 - v * 1.45) * Math.PI * 2;
  const veinWave2 = Math.sin(diag2 + wy1 * 4.9 + wx2 * 3.4);
  const ridge2 = 1 - Math.abs(veinWave2);
  const branchMask = Math.max(0, Math.min(1, (marbleFbm(x * 1.3, y * 1.3, 3, period, seed + 101) - 0.34) * 2.8));
  const fineVein2 = Math.pow(Math.max(0, ridge2), 18.5) * branchMask;

  // Subtle smoky slate-grey halo (#a9aeb8)
  r = r * (1 - halo1 * 0.36) + 166 * (halo1 * 0.36);
  g = g * (1 - halo1 * 0.36) + 170 * (halo1 * 0.36);
  b = b * (1 - halo1 * 0.36) + 178 * (halo1 * 0.36);

  // Medium cool-taupe mineral wash (#7f7e84)
  r = r * (1 - midVein1 * 0.52) + 122 * (midVein1 * 0.52);
  g = g * (1 - midVein1 * 0.52) + 121 * (midVein1 * 0.52);
  b = b * (1 - midVein1 * 0.52) + 128 * (midVein1 * 0.52);

  // Sharp charcoal-graphite mineral fissure (#3d3c43)
  const fissure = Math.min(1, coreVein1 * 0.95 + fineVein2 * 0.78);
  r = r * (1 - fissure * 0.74) + 61 * (fissure * 0.74);
  g = g * (1 - fissure * 0.74) + 60 * (fissure * 0.74);
  b = b * (1 - fissure * 0.74) + 67 * (fissure * 0.74);

  // Authentic sparse champagne-gold Calacatta Oro mineral seams tucked along natural pockets
  const goldPocket = Math.max(0, Math.min(1, (marbleFbm(x + 9.2, y + 3.4, 3, period, seed + 131) - 0.44) * 3.1));
  const goldVein = Math.pow(Math.max(0, ridge1), 16.0) * goldPocket * goldRichness;
  const goldFine = Math.pow(Math.max(0, ridge2), 26.0) * Math.max(0, 1 - goldPocket * 0.5) * 0.65 * goldRichness;
  const gAmt = Math.min(0.88, goldVein * 0.95 + goldFine * 0.7);
  r = r * (1 - gAmt) + 214 * gAmt;
  g = g * (1 - gAmt) + 172 * gAmt;
  b = b * (1 - gAmt) + 84 * gAmt;

  // Fine calcite crystal micro-grain
  const grain = (marbleHash2(Math.floor(u * 512), Math.floor(v * 512), seed + 199) - 0.5) * 4.5;
  r += grain;
  g += grain;
  b += grain;

  // Height & roughness map values (gleaming mirror stone ~26, mineral veins slightly rougher ~78)
  const height = 220 - fissure * 42 - midVein1 * 14 + gAmt * 8 + grain * 0.8;
  const rough = 26 + fissure * 64 + midVein1 * 24 + halo1 * 14 + gAmt * 30;
  return [clampByte(r), clampByte(g), clampByte(b), clampByte(height), clampByte(rough)];
}

/**
 * Ad-exclusive VIP RARE Floor: Grand bookmatched Calacatta Gold Italian marble slabs with slim brushed-brass inlays.
 */
function createRareMarbleFloorSet(anisotropy: number): PairedTextureSet {
  const size = 512;
  const tile = 256; // Grand 2×2 palace-scale slabs per repeat (4×4 across the room)

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const cd = cImg.data;
  const bd = bImg.data;
  const rd = rImg.data;

  // Bookmatched symmetry across adjacent slabs with gentle natural quarry tone shift
  const slabToneShifts = [2.5, -3.5, -2.0, 3.0];
  const slabSeeds = [17, 17, 17, 17]; // bookmatched veins meeting seamlessly at slab centers!

  for (let py = 0; py < size; py++) {
    const sy = Math.floor(py / tile);
    const ly = py - sy * tile;
    const fy = ly / (tile - 1);
    // Bookmatch vertical mirror on row 1
    const vNorm = sy === 1 ? 1 - fy : fy;

    for (let px = 0; px < size; px++) {
      const sx = Math.floor(px / tile);
      const lx = px - sx * tile;
      const fx = lx / (tile - 1);
      // Bookmatch horizontal mirror on col 1
      const uNorm = sx === 1 ? 1 - fx : fx;

      const sIdx = sy * 2 + sx;
      // Scale inside each slab so veins span diagonally from corner to corner cleanly
      const [mr, mg, mb, mh, mrough] = sampleCalacattaPixel(
        uNorm * 0.92 + 0.04,
        vNorm * 0.92 + 0.04,
        4,
        slabSeeds[sIdx],
        slabToneShifts[sIdx],
        1.08,
      );

      let r = mr;
      let g = mg;
      let b = mb;
      let h = mh;
      let rough = mrough;

      // Distance to nearest slab edge for precision chamfered bevel + slim brushed-brass inlay
      const dx = Math.min(lx, tile - 1 - lx);
      const dy = Math.min(ly, tile - 1 - ly);
      const edgeDist = Math.min(dx, dy);

      if (edgeDist < 2) {
        // Slim architectural brushed-brass inlay strip (metallic champagne sheen)
        const brush = Math.sin((px + py) * 0.45) * 10;
        r = clampByte(208 + brush);
        g = clampByte(170 + brush * 0.8);
        b = clampByte(88 + brush * 0.4);
        h = edgeDist === 0 ? 158 : 196;
        rough = 72;
      } else if (edgeDist < 5) {
        // Subtle recessed stone bevel catching specular highlight
        const bevelDark = edgeDist === 2 ? 0.82 : edgeDist === 3 ? 0.90 : 0.96;
        r = clampByte(r * bevelDark);
        g = clampByte(g * bevelDark);
        b = clampByte(b * bevelDark);
        h = clampByte(h - (5 - edgeDist) * 16);
        rough = clampByte(rough + (5 - edgeDist) * 26);
      }

      const idx = (py * size + px) * 4;
      cd[idx] = r;
      cd[idx + 1] = g;
      cd[idx + 2] = b;
      cd[idx + 3] = 255;

      bd[idx] = h;
      bd[idx + 1] = h;
      bd[idx + 2] = h;
      bd[idx + 3] = 255;

      rd[idx] = rough;
      rd[idx + 1] = rough;
      rd[idx + 2] = rough;
      rd[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Delicate architectural brass diamond medallions at slab intersections
  for (let y = 0; y <= size; y += tile) {
    for (let x = 0; x <= size; x += tile) {
      const grad = cCtx.createLinearGradient(x - 10, y - 10, x + 10, y + 10);
      grad.addColorStop(0, '#f2d98c');
      grad.addColorStop(0.5, '#c89b3c');
      grad.addColorStop(1, '#f7e5a8');
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.moveTo(x, y - 11);
      cCtx.lineTo(x + 11, y);
      cCtx.lineTo(x, y + 11);
      cCtx.lineTo(x - 11, y);
      cCtx.closePath();
      cCtx.fill();

      cCtx.fillStyle = '#f8f6f0';
      cCtx.beginPath();
      cCtx.moveTo(x, y - 5.5);
      cCtx.lineTo(x + 5.5, y);
      cCtx.lineTo(x, y + 5.5);
      cCtx.lineTo(x - 5.5, y);
      cCtx.closePath();
      cCtx.fill();

      bCtx.fillStyle = '#d2d2d2';
      bCtx.beginPath();
      bCtx.moveTo(x, y - 11);
      bCtx.lineTo(x + 11, y);
      bCtx.lineTo(x, y + 11);
      bCtx.lineTo(x - 11, y);
      bCtx.closePath();
      bCtx.fill();

      rCtx.fillStyle = '#383838';
      rCtx.beginPath();
      rCtx.moveTo(x, y - 11);
      rCtx.lineTo(x + 11, y);
      rCtx.lineTo(x, y + 11);
      rCtx.lineTo(x - 11, y);
      rCtx.closePath();
      rCtx.fill();
    }
  }

  const wrapSetup = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = anisotropy;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: wrapSetup(colorCanvas, true),
    bumpMap: wrapSetup(bumpCanvas, false),
    roughnessMap: wrapSetup(roughCanvas, false),
  };
}

/**
 * Seamless un-tiled Calacatta Gold Italian marble texture set for sculptural objects
 * (the ad-exclusive Marble Fireplace and Golden Cheese Fountain pedestal).
 */
function createRareMarbleObjectSet(anisotropy: number): PairedTextureSet {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const [r, g, b, h, rough] = sampleCalacattaPixel(u, v, 4, 83, 2.0, 0.92);
      const idx = (py * size + px) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      bImg.data[idx] = h;
      bImg.data[idx + 1] = h;
      bImg.data[idx + 2] = h;
      bImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const wrapSetup = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = anisotropy;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: wrapSetup(colorCanvas, true),
    bumpMap: wrapSetup(bumpCanvas, false),
    roughnessMap: wrapSetup(roughCanvas, false),
  };
}

/**
 * Ad-exclusive VIP RARE Wall: Deep royal emerald velvet damask with ebony-mahogany boiserie & 24K gold molding.
 */
function createRareEmeraldWallSet(anisotropy: number): PairedTextureSet {
  const size = 512;
  return makePairedCanvas(
    size,
    (ctx, s) => {
      const wg = ctx.createLinearGradient(0, 0, 0, s - 160);
      wg.addColorStop(0, '#0f3b32');
      wg.addColorStop(0.55, '#154f43');
      wg.addColorStop(1, '#0d322a');
      ctx.fillStyle = wg;
      ctx.fillRect(0, 0, s, s - 160);

      // Ornate gold damask lattice & tiny botanical fleur motifs
      for (let y = 0; y < s - 160; y += 64) {
        for (let x = 0; x < s; x += 64) {
          ctx.strokeStyle = 'rgba(236, 194, 86, 0.36)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x + 32, y + 4);
          ctx.lineTo(x + 60, y + 32);
          ctx.lineTo(x + 32, y + 60);
          ctx.lineTo(x + 4, y + 32);
          ctx.closePath();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(248, 214, 118, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x + 32, y + 18);
          ctx.quadraticCurveTo(x + 42, y + 24, x + 32, y + 32);
          ctx.quadraticCurveTo(x + 22, y + 24, x + 32, y + 18);
          ctx.moveTo(x + 32, y + 46);
          ctx.quadraticCurveTo(x + 42, y + 40, x + 32, y + 32);
          ctx.quadraticCurveTo(x + 22, y + 40, x + 32, y + 46);
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 224, 128, 0.42)';
          ctx.beginPath();
          ctx.arc(x + 32, y + 32, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Rich dark espresso-mahogany boiserie wainscoting
      const bg = ctx.createLinearGradient(0, s - 160, 0, s);
      bg.addColorStop(0, '#361b14');
      bg.addColorStop(1, '#200f0b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, s - 160, s, 160);

      // Gleaming 24K double gold cornice & baseboard molding
      ctx.fillStyle = '#ecc154';
      ctx.fillRect(0, s - 166, s, 9);
      ctx.fillStyle = '#fff0a8';
      ctx.fillRect(0, s - 164, s, 2.5);
      ctx.fillStyle = '#d49d30';
      ctx.fillRect(0, s - 22, s, 8);
      ctx.fillRect(0, 0, s, 8);
      ctx.fillStyle = '#f5d273';
      ctx.fillRect(0, 8, s, 3);

      // Recessed double gold-framed wainscoting panels
      for (let x = 14; x < s; x += 96) {
        ctx.fillStyle = '#27120d';
        ctx.fillRect(x, s - 138, 70, 98);
        ctx.strokeStyle = '#ecc154';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(x, s - 138, 70, 98);
        ctx.strokeStyle = 'rgba(245, 208, 108, 0.52)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 7, s - 131, 56, 84);
      }
    },
    (ctx, s) => {
      ctx.fillStyle = '#8b8b8b';
      ctx.fillRect(0, 0, s, s - 160);
      ctx.fillStyle = '#d6d6d6';
      ctx.fillRect(0, s - 160, s, 160);
      for (let x = 14; x < s; x += 96) {
        ctx.fillStyle = '#6c6c6c';
        ctx.fillRect(x + 5, s - 133, 60, 88);
      }
    },
    (ctx, s) => {
      // Soft satin-velvet wall + glossy carved mahogany & gleaming gold trim
      ctx.fillStyle = '#929292';
      ctx.fillRect(0, 0, s, s - 160);
      ctx.fillStyle = '#4a4a4a';
      ctx.fillRect(0, s - 160, s, 160);
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(0, s - 166, s, 9);
    },
    2,
    1,
    anisotropy,
  );
}

function createRugTexture(colors: { base: string; border: string; accent: string }): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = colors.base;
  ctx.fillRect(0, 0, 512, 384);
  // Subtle woven fiber crosshatch
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 6) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 384); ctx.stroke();
  }
  for (let y = 0; y < 384; y += 6) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 18;
  ctx.strokeRect(20, 20, 472, 344);
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(42, 42, 428, 300);
  // Central medallion diamond
  ctx.fillStyle = colors.accent;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.ellipse(256, 192, 92, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MouseHomeScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private roomRoot = new THREE.Group();
  private textures: ProceduralTextureSet;
  private mouseGLTF: GLTF | null;

  private floorMat!: THREE.MeshPhysicalMaterial;
  private floorTrim!: THREE.Mesh;
  private wallMats: THREE.MeshStandardMaterial[] = [];
  private floorSets: PairedTextureSet[] = [];
  private wallSets: PairedTextureSet[] = [];
  private peelingStrips = new THREE.Group();
  private cobwebsGroup = new THREE.Group();
  private starterClutter = new THREE.Group();
  private starterNest!: THREE.Group;
  private starterCrate!: THREE.Group;
  private starterStool!: THREE.Group;
  private rugMesh!: THREE.Mesh;
  private rugMat!: THREE.MeshStandardMaterial;
  private rugTexs: THREE.CanvasTexture[] = [];

  // Lighting & Atmosphere
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private lampPointLight!: THREE.PointLight;
  private chandelierLight!: THREE.PointLight;
  private windowPaneMat!: THREE.MeshBasicMaterial;
  private windowSkyCanvas!: HTMLCanvasElement;
  private windowSkyCtx!: CanvasRenderingContext2D;
  private windowSkyTex!: THREE.CanvasTexture;
  private windowRedrawTimer = 0;
  private sunbeamMesh!: THREE.Mesh;
  private sunbeamMat!: THREE.MeshBasicMaterial;
  private dustPoints!: THREE.Points;
  private candleGroup = new THREE.Group();
  private pendantGroup = new THREE.Group();
  private fairyGroup = new THREE.Group();
  private chandelierGroup = new THREE.Group();
  private candleFlame!: THREE.Mesh;
  private terrariumBulbMat!: THREE.MeshStandardMaterial;
  private terrariumGlassMat!: THREE.MeshPhysicalMaterial;
  private currentLightLv = 0;
  private currentOwnedLamp = false;
  // Ad-exclusive VIP RARE luxury upgrades
  private rareFloorSet!: PairedTextureSet;
  private rareMarbleObjSet!: PairedTextureSet;
  private rareWallSet!: PairedTextureSet;
  private rareSapphireRugTex!: THREE.CanvasTexture;
  private rareFloorActive = false;
  private rareWallActive = false;
  private rareLightingActive = false;
  private rareAuroraGroup = new THREE.Group();
  private rareAuroraChandelier = new THREE.Group();
  private rareAuroraStars: { obj: THREE.Object3D; baseY: number; phase: number }[] = [];
  private rareStardustPoints!: THREE.Points;
  private rareFireplaceGroup = new THREE.Group();
  private rareFireplaceLight!: THREE.PointLight;
  private rareFireFlames: THREE.Mesh[] = [];
  private rareFountainGroup = new THREE.Group();
  private rareFountainCrown!: THREE.Object3D;
  private rareFountainStreams: THREE.Mesh[] = [];
  private rareFountainBubbles: { mesh: THREE.Mesh; baseAngle: number; radius: number; speed: number; phase: number }[] = [];
  // 3-minute day/night cycle (start in bright cozy morning-day!) + gentle rain showers
  private dayTime = 0.24;
  private weatherClock = 12;
  private rainAmount = 0;
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();
  private skyStars: { x: number; y: number; r: number; phase: number }[] = [];

  // High-craft furniture & decorations
  private itemGroups = new Map<string, THREE.Group>();
  private clockMinuteHand!: THREE.Object3D;
  private clockHourHand!: THREE.Object3D;
  private clockPendulum!: THREE.Object3D;
  private plantRig!: HousePlantRig;
  private toyBall!: THREE.Mesh;
  private previewRing!: THREE.Mesh;
  private previewRingMat!: THREE.MeshBasicMaterial;

  // 4 Living Race Mice (EXACT existing HeroMouse_v2.glb / MouseCharacter)
  private agents: HomeMouseAgent[] = [];
  private hitMeshes: THREE.Mesh[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0, ts: 0 };
  private bubbles: SpeechBubble[] = [];
  private zzzSprites: { sprite: THREE.Sprite; velY: number; life: number }[] = [];
  private sparkles: SparkleParticle[] = [];
  private prevProgress: ProgressData | null = null;
  private currentRoomStage: DialogueRoomStage = 'shabby';
  private tappedThisVisit = new Set<string>();
  private tmpProjVec = new THREE.Vector3();
  private sparkleGeo = new THREE.OctahedronGeometry(0.085, 0);
  private chipGeo = new THREE.BoxGeometry(0.11, 0.032, 0.075);
  private dustGeo = new THREE.DodecahedronGeometry(0.11, 0);
  private disposables: { dispose: () => void }[] = [];

  // Smooth portrait-adaptive camera framing state
  private dockOpen = true;
  private camGoalPos = new THREE.Vector3(0, 10.5, 14.5);
  private camGoalLook = new THREE.Vector3(0, 1.38, -0.35);
  private camCurLook = new THREE.Vector3(0, 1.38, -0.35);

  // Interactive Renovation Sequence State (2.5–3.5s, skippable)
  private renovation: RenovationState | null = null;
  public onRenovationChange?: (state: { labelJa: string; active: boolean } | null) => void;
  private aniso = 4;

  private rafId = 0;
  private lastTs = performance.now();
  private clock = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialProgress: ProgressData,
    mouseGLTF: GLTF | null,
    textures: ProceduralTextureSet,
  ) {
    this.container = container;
    this.mouseGLTF = mouseGLTF;
    this.textures = textures;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x211812);
    this.scene.fog = new THREE.FogExp2(0x211812, 0.0175);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.bakeCozyEnvironment();

    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.2, 60);
    this.updateCameraFraming(w, h);
    this.scene.add(this.roomRoot);

    this.buildLights();
    this.buildRoomShell();
    this.buildTerrariumDioramaDetails();
    this.buildStarterClutter();
    this.buildFurnitureAndDecor();
    this.buildAtmosphericDust();
    this.buildPreviewRing();
    this.buildLivingMice();

    this.applyProgress(initialProgress, false);
    this.prevProgress = structuredClone(initialProgress);
    recordMouseHomeVisit();

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.lastTs = performance.now();
    this.loop();
  }

  private trackG<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.push(g);
    return g;
  }
  private trackM<T extends THREE.Material>(m: T): T {
    this.disposables.push(m);
    return m;
  }

  private bakeCozyEnvironment(): void {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x3a2b20);
    const addPanel = (w: number, h: number, color: number, intensity: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    addPanel(10, 7, 0xffefd0, 3.6, -7, 8, 5);
    addPanel(10, 7, 0xc9ddff, 1.4, 8, 5, 4);
    addPanel(12, 3, 0xffd28a, 2.2, 0, 9, -7);
    this.envRT = this.pmrem.fromScene(env, 0.04);
    this.scene.environment = this.envRT.texture;
    env.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).geometry.dispose();
        ((o as THREE.Mesh).material as THREE.Material).dispose();
      }
    });
  }

  public setDockOpen(open: boolean): void {
    if (this.dockOpen === open) return;
    this.dockOpen = open;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.updateCameraFraming(w, h, false);
  }

  private updateCameraFraming(w: number, h: number, snap = true): void {
    const aspect = Math.max(0.42, w / Math.max(1, h));
    this.camera.aspect = aspect;
    const isPortrait = aspect < 0.92;

    if (isPortrait) {
      // Portrait mobile-first framing: fits full room width cleanly edge-to-edge
      // and shifts lookAt Y smoothly down when dock is open so the room sits right above the drawer!
      this.camera.fov = 39;
      const vRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
      const hTan = Math.tan(vRad) * aspect;
      const halfSpan = ROOM_HALF_W + 1.2;
      const baseDist = halfSpan / Math.max(0.18, hTan);
      const zoom = this.dockOpen ? 1.02 : 0.94;
      const dist = Math.min(34, baseDist * zoom);
      // Higher cozy diorama pitch makes floor + tall back wall fill the tall portrait screen!
      const elevRatio = this.dockOpen ? 0.66 : 0.6;
      const lookY = this.dockOpen ? -1.45 : 0.85;
      this.camGoalPos.set(0.35, dist * elevRatio, dist * 0.82);
      this.camGoalLook.set(0, lookY, -0.35);
    } else {
      // Desktop / landscape framing
      this.camera.fov = 34;
      const pull = aspect < 1.0 ? 1 + (1.0 - aspect) * 0.85 : 1.0;
      const dist = 16.4 * pull;
      this.camGoalPos.set(0.32 * dist * 0.25, 10.45 * pull, dist * 0.89);
      this.camGoalLook.set(0, this.dockOpen ? 0.85 : 1.38, -0.35);
    }

    if (snap) {
      this.camera.position.copy(this.camGoalPos);
      this.camCurLook.copy(this.camGoalLook);
      this.camera.lookAt(this.camCurLook);
    }
    this.camera.updateProjectionMatrix();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.updateCameraFraming(w, h, false);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, ts: performance.now() };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.disposed) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    const elapsed = performance.now() - this.pointerDownPos.ts;
    // Only treat as tap when minimal drag & quick press
    if (Math.hypot(dx, dy) > 14 || elapsed > 420) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) return;

    const hitIdx = hits[0].object.userData.agentIdx as number;
    if (typeof hitIdx === 'number' && this.agents[hitIdx]) {
      this.triggerMouseTapReaction(hitIdx);
    }
  };

  private buildLights(): void {
    this.hemiLight = new THREE.HemisphereLight(0xd8e0f5, 0x5c3e26, 0.6);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffdfb0, 1.15);
    this.keyLight.position.set(-6.5, 12.2, 7.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -7.6;
    this.keyLight.shadow.camera.right = 7.6;
    this.keyLight.shadow.camera.top = 7.6;
    this.keyLight.shadow.camera.bottom = -7.6;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 28;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.radius = 2.6;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xaec4eb, 0.36);
    this.fillLight.position.set(8.5, 5.2, 5.5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xffd28c, 0.38);
    this.rimLight.position.set(0, 6.5, -8.5);
    this.scene.add(this.rimLight);

    this.lampPointLight = new THREE.PointLight(0xffc96b, 0.9, 12, 1.6);
    this.lampPointLight.position.set(1.75, 1.85, -2.55);
    this.scene.add(this.lampPointLight);

    this.chandelierLight = new THREE.PointLight(0xffe9b5, 0.0, 16, 1.3);
    this.chandelierLight.position.set(0, 3.6, -0.3);
    this.scene.add(this.chandelierLight);
  }

  private buildRoomShell(): void {
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.aniso = aniso;
    this.floorSets = createFloorSets(aniso);
    this.wallSets = createWallSets(aniso);
    this.rareFloorSet = createRareMarbleFloorSet(aniso);
    this.rareMarbleObjSet = createRareMarbleObjectSet(aniso);
    this.rareWallSet = createRareEmeraldWallSet(aniso);
    this.rareSapphireRugTex = createRugTexture({ base: '#152e58', border: '#ecc154', accent: '#fff0ad' });
    this.disposables.push(this.rareSapphireRugTex);
    for (const s of [...this.floorSets, ...this.wallSets, this.rareFloorSet, this.rareMarbleObjSet, this.rareWallSet]) {
      this.disposables.push(s.map, s.bumpMap, s.roughnessMap);
    }

    // Thick beveled cutaway diorama plinth base
    const plinthMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0x3b2618,
        map: this.textures.pbr.bundles.woodDark.map,
        roughness: 0.78,
      }),
    );
    const plinth = new THREE.Mesh(
      this.trackG(new RoundedBoxGeometry(ROOM_HALF_W * 2 + 0.84, 0.62, ROOM_HALF_D * 2 + 0.84, 3, 0.1)),
      plinthMat,
    );
    plinth.position.set(0, -0.32, 0);
    plinth.receiveShadow = true;
    this.roomRoot.add(plinth);

    // Physical PBR Floor slab (with clearcoat gloss progression!)
    this.floorMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        map: this.floorSets[0].map,
        bumpMap: this.floorSets[0].bumpMap,
        bumpScale: 0.055,
        roughnessMap: this.floorSets[0].roughnessMap,
        roughness: 0.9,
        metalness: 0.02,
        clearcoat: 0.0,
        clearcoatRoughness: 0.35,
      }),
    );
    const floorMesh = new THREE.Mesh(
      this.trackG(new THREE.BoxGeometry(ROOM_HALF_W * 2, 0.09, ROOM_HALF_D * 2)),
      this.floorMat,
    );
    floorMesh.position.set(0, -0.02, 0);
    floorMesh.receiveShadow = true;
    this.roomRoot.add(floorMesh);

    // Stepped champagne-brass perimeter molding tucked cleanly BELOW the floor slab top (+0.025)
    // (previously centered at y=0 height=0.07 -> top +0.035, burying the entire marble / Lv.3 floor!)
    this.floorTrim = new THREE.Mesh(
      this.trackG(new RoundedBoxGeometry(ROOM_HALF_W * 2 + 0.28, 0.048, ROOM_HALF_D * 2 + 0.28, 2, 0.016)),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0xd4b26a, roughness: 0.28, metalness: 0.85 })),
    );
    this.floorTrim.position.set(0, -0.008, 0);
    this.floorTrim.receiveShadow = true;
    this.floorTrim.visible = false;
    this.roomRoot.add(this.floorTrim);

    // Cozy layered woven rug with progressive textures
    this.rugTexs = [
      createRugTexture({ base: '#6e5645', border: '#4e3c30', accent: '#9e7c5a' }),
      createRugTexture({ base: '#a8704e', border: '#7a4d34', accent: '#e6c280' }),
      createRugTexture({ base: '#4e7b72', border: '#f0e4cc', accent: '#e8c474' }),
      createRugTexture({ base: '#9c2030', border: '#f2c144', accent: '#ffe082' }),
    ];
    this.rugTexs.forEach((t) => this.disposables.push(t));
    this.rugMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        map: this.rugTexs[0],
        normalMap: this.textures.pbr.bundles.fabric.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.94,
        sheen: 0.65,
        sheenColor: new THREE.Color(0xfff2dc),
      }),
    );
    this.rugMesh = new THREE.Mesh(
      this.trackG(new RoundedBoxGeometry(4.25, 0.055, 2.95, 2, 0.025)),
      this.rugMat,
    );
    this.rugMesh.position.set(-0.08, 0.032, 0.42);
    this.rugMesh.receiveShadow = true;
    this.roomRoot.add(this.rugMesh);

    // Walls (Back + Left + Right — NO front wall!)
    const wallT = 0.34;
    const makeWall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = this.trackM(
        new THREE.MeshStandardMaterial({
          map: this.wallSets[0].map,
          bumpMap: this.wallSets[0].bumpMap,
          bumpScale: 0.04,
          roughnessMap: this.wallSets[0].roughnessMap,
          roughness: 0.92,
          metalness: 0.02,
        }),
      );
      this.wallMats.push(m);
      const mesh = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(w, h, d)), m);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.roomRoot.add(mesh);
    };
    makeWall(ROOM_HALF_W * 2 + wallT * 2, WALL_H, wallT, 0, WALL_H / 2, -ROOM_HALF_D - wallT / 2);
    makeWall(wallT, WALL_H, ROOM_HALF_D * 2, -ROOM_HALF_W - wallT / 2, WALL_H / 2, 0);
    makeWall(wallT, WALL_H, ROOM_HALF_D * 2, ROOM_HALF_W + wallT / 2, WALL_H / 2, 0);

    // Architectural Baseboards (巾木) & Top Beveled Cap Molding & Corner Pilasters
    const trimMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0x52341f,
        map: this.textures.pbr.bundles.woodDark.map,
        roughness: 0.62,
      }),
    );
    const addBaseboard = (w: number, d: number, x: number, z: number) => {
      const bb = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(w, 0.34, d, 2, 0.03)), trimMat);
      bb.position.set(x, 0.17, z);
      bb.receiveShadow = true;
      bb.castShadow = true;
      this.roomRoot.add(bb);
    };
    addBaseboard(ROOM_HALF_W * 2, 0.12, 0, -ROOM_HALF_D + 0.05);
    addBaseboard(0.12, ROOM_HALF_D * 2, -ROOM_HALF_W + 0.05, 0);
    addBaseboard(0.12, ROOM_HALF_D * 2, ROOM_HALF_W - 0.05, 0);

    // Wall-top beveled wood crown frame
    const backCap = new THREE.Mesh(
      this.trackG(new RoundedBoxGeometry(ROOM_HALF_W * 2 + wallT * 2.4, 0.16, wallT + 0.18, 2, 0.04)),
      trimMat,
    );
    backCap.position.set(0, WALL_H + 0.06, -ROOM_HALF_D - wallT / 2);
    this.roomRoot.add(backCap);
    for (const side of [-1, 1] as const) {
      const sideCap = new THREE.Mesh(
        this.trackG(new RoundedBoxGeometry(wallT + 0.18, 0.16, ROOM_HALF_D * 2 + wallT * 1.1, 2, 0.04)),
        trimMat,
      );
      sideCap.position.set(side * (ROOM_HALF_W + wallT / 2), WALL_H + 0.06, 0);
      this.roomRoot.add(sideCap);
      // Corner pilaster molding
      const corner = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.24, WALL_H, 0.24, 2, 0.04)), trimMat);
      corner.position.set(side * (ROOM_HALF_W - 0.06), WALL_H / 2, -ROOM_HALF_D + 0.06);
      this.roomRoot.add(corner);
    }

    // Subtle soft AO contact darkening ribbon along floor-wall seam
    const aoMat = this.trackM(
      new THREE.MeshBasicMaterial({
        color: 0x160c05,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
    );
    const backAo = new THREE.Mesh(this.trackG(new THREE.PlaneGeometry(ROOM_HALF_W * 2, 0.6)), aoMat);
    backAo.rotation.x = -Math.PI / 2;
    backAo.position.set(0, 0.025, -ROOM_HALF_D + 0.3);
    this.roomRoot.add(backAo);

    // 3D Curled peeling wallpaper strips (visible only at Wall Lv 0!)
    const peelMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0x8d7b66, roughness: 0.96, side: THREE.DoubleSide }),
    );
    const peelGeo = this.trackG(new THREE.PlaneGeometry(0.42, 0.92, 2, 5));
    const pPos = peelGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const py = pPos.getY(i);
      const t = Math.max(0, 0.46 - py);
      pPos.setZ(i, t * t * 0.65);
    }
    peelGeo.computeVertexNormals();
    for (const [px, py, pz, ry] of [
      [-3.9, 3.85, -ROOM_HALF_D + 0.06, 0],
      [2.65, 3.7, -ROOM_HALF_D + 0.06, 0],
      [-ROOM_HALF_W + 0.06, 3.6, -1.6, Math.PI / 2],
    ]) {
      const strip = new THREE.Mesh(peelGeo, peelMat);
      strip.position.set(px, py, pz);
      strip.rotation.y = ry;
      this.peelingStrips.add(strip);
    }
    this.roomRoot.add(this.peelingStrips);

    // Recessed cozy arched window with windowsill & LIVE animated sky canvas!
    const winGroup = new THREE.Group();
    winGroup.position.set(-0.2, 2.82, -ROOM_HALF_D + 0.05);
    const winOuter = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(2.5, 1.98, 0.16, 2, 0.04)), trimMat);
    this.windowSkyCanvas = document.createElement('canvas');
    this.windowSkyCanvas.width = 256;
    this.windowSkyCanvas.height = 192;
    this.windowSkyCtx = this.windowSkyCanvas.getContext('2d')!;
    // Pre-generate deterministic twinkling star coordinates for clear night skies
    this.skyStars = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 73 + 29) % 240) + 8,
      y: ((i * 47 + 17) % 126) + 8,
      r: 1.0 + (i % 3) * 0.75,
      phase: i * 1.13,
    }));
    this.windowSkyTex = new THREE.CanvasTexture(this.windowSkyCanvas);
    this.windowSkyTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(this.windowSkyTex);
    this.windowPaneMat = this.trackM(new THREE.MeshBasicMaterial({ map: this.windowSkyTex }));
    this.drawWindowSky(0.24, 0, 0);
    const winPane = new THREE.Mesh(this.trackG(new THREE.PlaneGeometry(2.14, 1.62)), this.windowPaneMat);
    winPane.position.z = 0.09;
    const sill = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(2.74, 0.14, 0.36, 2, 0.03)), trimMat);
    sill.position.set(0, -1.0, 0.12);
    winGroup.add(winOuter, winPane, sill);
    this.roomRoot.add(winGroup);

    // Soft daylight / golden-hour sunbeam shaft pouring from the window across the floor
    this.sunbeamMat = this.trackM(
      new THREE.MeshBasicMaterial({
        color: 0xffeeb5,
        transparent: true,
        opacity: 0.09,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.sunbeamMesh = new THREE.Mesh(this.trackG(new THREE.PlaneGeometry(2.35, 5.5)), this.sunbeamMat);
    this.sunbeamMesh.position.set(-0.2, 1.4, -1.95);
    this.sunbeamMesh.rotation.x = -0.68;
    this.roomRoot.add(this.sunbeamMesh);

    // Corner cobwebs (visible ONLY when floor & wall are both Lv 0!)
    const webMat = this.trackM(
      new THREE.MeshBasicMaterial({ color: 0xd8cfc4, transparent: true, opacity: 0.44, side: THREE.DoubleSide }),
    );
    const webGeo = this.trackG(new THREE.CircleGeometry(1.02, 7, 0, Math.PI / 2));
    for (const [wx, wy, wz, ry] of [
      [-ROOM_HALF_W + 0.08, WALL_H - 0.1, -ROOM_HALF_D + 0.08, 0],
      [ROOM_HALF_W - 0.08, WALL_H - 0.1, -ROOM_HALF_D + 0.08, -Math.PI / 2],
    ]) {
      const w = new THREE.Mesh(webGeo, webMat);
      w.position.set(wx, wy, wz);
      w.rotation.z = Math.PI;
      w.rotation.y = ry;
      this.cobwebsGroup.add(w);
    }
    this.roomRoot.add(this.cobwebsGroup);

    // === Progressive Ceiling Lighting Fixtures ===
    // Lv 0: bottlecap candle
    const candleCapMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0x9c483a, roughness: 0.45, metalness: 0.42 }));
    const waxMat = this.trackM(new THREE.MeshPhysicalMaterial({ color: 0xf7ebd2, roughness: 0.65, clearcoat: 0.25 }));
    const cap = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 16)), candleCapMat);
    cap.position.y = 0.045;
    const wax = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.11, 0.12, 0.36, 14)), waxMat);
    wax.position.y = 0.26;
    this.candleFlame = new THREE.Mesh(
      this.trackG(new THREE.ConeGeometry(0.08, 0.24, 10)),
      this.trackM(new THREE.MeshBasicMaterial({ color: 0xffcb52 })),
    );
    this.candleFlame.position.y = 0.54;
    this.candleGroup.add(cap, wax, this.candleFlame);
    this.candleGroup.position.set(0.95, 0, -1.65);
    this.roomRoot.add(this.candleGroup);

    // Lv 1: warm pendant shade
    const cordMat = this.trackM(new THREE.MeshBasicMaterial({ color: 0x261910 }));
    const shadeMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0xf5ce70,
        emissive: 0xffaa30,
        emissiveIntensity: 0.52,
        roughness: 0.4,
        side: THREE.DoubleSide,
      }),
    );
    const cord = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 8)), cordMat);
    cord.position.y = 4.4;
    const shade = new THREE.Mesh(this.trackG(new THREE.ConeGeometry(0.58, 0.38, 22, 1, true)), shadeMat);
    shade.position.y = 3.92;
    const bulb = new THREE.Mesh(
      this.trackG(new THREE.SphereGeometry(0.14, 12, 10)),
      this.trackM(new THREE.MeshBasicMaterial({ color: 0xfff6cf })),
    );
    bulb.position.y = 3.8;
    this.pendantGroup.add(cord, shade, bulb);
    this.pendantGroup.position.set(0, 0, -0.35);
    this.roomRoot.add(this.pendantGroup);

    // Lv 2: fairy light garland draped smoothly across back wall
    const fairyBulbMat = this.trackM(new THREE.MeshBasicMaterial({ color: 0xffeba0 }));
    const fairyGeo = this.trackG(new THREE.SphereGeometry(0.1, 10, 8));
    const wirePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const fx = -ROOM_HALF_W + 0.5 + t * (ROOM_HALF_W * 2 - 1.0);
      const fy = 4.35 - Math.sin(t * Math.PI) * 0.46;
      const pt = new THREE.Vector3(fx, fy, -ROOM_HALF_D + 0.24);
      wirePts.push(pt);
      const fb = new THREE.Mesh(fairyGeo, fairyBulbMat);
      fb.position.copy(pt);
      this.fairyGroup.add(fb);
    }
    const wireCurve = new THREE.CatmullRomCurve3(wirePts);
    const wire = new THREE.Mesh(
      this.trackG(new THREE.TubeGeometry(wireCurve, 24, 0.015, 6, false)),
      cordMat,
    );
    this.fairyGroup.add(wire);
    this.roomRoot.add(this.fairyGroup);

    // Lv 3: sparkling crystal mini chandelier
    const goldMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xe8ba46, roughness: 0.2, metalness: 0.88 }));
    const crystalMat = this.trackM(
      new THREE.MeshPhysicalMaterial({ color: 0xfff9e6, transparent: true, opacity: 0.9, roughness: 0.06, clearcoat: 1.0 }),
    );
    const chStem = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.035, 0.035, 0.86, 10)), goldMat);
    chStem.position.y = 4.35;
    const chRing = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.8, 0.048, 10, 28)), goldMat);
    chRing.rotation.x = Math.PI / 2;
    chRing.position.y = 3.85;
    this.chandelierGroup.add(chStem, chRing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const cr = new THREE.Mesh(this.trackG(new THREE.OctahedronGeometry(0.12, 0)), crystalMat);
      cr.position.set(Math.cos(a) * 0.8, 3.68, Math.sin(a) * 0.8);
      const b = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.09, 10, 8)), fairyBulbMat);
      b.position.set(Math.cos(a) * 0.8, 3.98, Math.sin(a) * 0.8);
      this.chandelierGroup.add(cr, b);
    }
    this.chandelierGroup.position.set(0, 0, -0.35);
    this.roomRoot.add(this.chandelierGroup);

    // === VIP RARE: Grand 2-Tier Crystal Chandelier & Starry Aurora Canopy ===
    this.buildRareAuroraLighting();
  }

  private buildRareAuroraLighting(): void {
    const goldMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0xf2c95d,
        roughness: 0.16,
        metalness: 0.92,
      }),
    );
    const crystalMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xfffdf2,
        emissive: 0xffe4a0,
        emissiveIntensity: 0.28,
        transparent: true,
        opacity: 0.92,
        roughness: 0.04,
        clearcoat: 1.0,
      }),
    );
    const pearlBulbMat = this.trackM(new THREE.MeshBasicMaterial({ color: 0xfff6d1 }));
    const starMat = this.trackM(
      new THREE.MeshBasicMaterial({ color: 0xffe88c }),
    );
    const threadMat = this.trackM(
      new THREE.MeshBasicMaterial({ color: 0xdab254, transparent: true, opacity: 0.45 }),
    );

    // Grand 2-tier chandelier centerpiece
    const c = this.rareAuroraChandelier;
    c.position.set(0, 0, -0.35);
    const canopyCap = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.32, 0.18, 0.12, 18)), goldMat);
    canopyCap.position.y = 4.68;
    const stem = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.045, 0.06, 1.38, 14)), goldMat);
    stem.position.y = 4.02;
    const centerOrb = new THREE.Mesh(this.trackG(new THREE.OctahedronGeometry(0.18, 1)), crystalMat);
    centerOrb.position.y = 3.24;
    const upperRing = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.98, 0.052, 12, 36)), goldMat);
    upperRing.rotation.x = Math.PI / 2;
    upperRing.position.y = 3.92;
    const lowerRing = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.58, 0.04, 10, 28)), goldMat);
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = 3.5;
    c.add(canopyCap, stem, centerOrb, upperRing, lowerRing);

    const dropGeo = this.trackG(new THREE.OctahedronGeometry(0.11, 0));
    const tinyDropGeo = this.trackG(new THREE.OctahedronGeometry(0.075, 0));
    const bulbGeo = this.trackG(new THREE.SphereGeometry(0.09, 10, 8));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rx = Math.cos(a) * 0.98;
      const rz = Math.sin(a) * 0.98;
      const drop = new THREE.Mesh(dropGeo, crystalMat);
      drop.position.set(rx, 3.72, rz);
      drop.scale.set(0.85, 1.55, 0.85);
      const b = new THREE.Mesh(bulbGeo, pearlBulbMat);
      b.position.set(rx, 4.08, rz);
      const spoke = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.015, 0.015, 0.96, 6)), goldMat);
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.y = -a;
      spoke.position.set(rx * 0.5, 3.94, rz * 0.5);
      c.add(drop, b, spoke);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const rx = Math.cos(a) * 0.58;
      const rz = Math.sin(a) * 0.58;
      const drop = new THREE.Mesh(tinyDropGeo, crystalMat);
      drop.position.set(rx, 3.34, rz);
      drop.scale.set(0.8, 1.6, 0.8);
      c.add(drop);
    }
    this.rareAuroraGroup.add(c);

    // Floating suspended stars & crystal charms across the ceiling canopy
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? 0.14 : 0.06;
      if (i === 0) starShape.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      else starShape.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    starShape.closePath();
    const starGeo = this.trackG(new THREE.ExtrudeGeometry(starShape, { depth: 0.035, bevelEnabled: false }));
    starGeo.center();

    const moonGeo = this.trackG(new THREE.TorusGeometry(0.15, 0.042, 8, 18, Math.PI * 1.45));
    const starCoords: [number, number, number, boolean][] = [
      [-3.8, 4.12, -2.5, true],
      [-2.8, 3.85, -1.3, false],
      [-1.9, 4.22, -2.8, false],
      [-1.1, 3.98, 1.5, false],
      [1.3, 4.15, 1.4, true],
      [2.3, 3.9, -2.6, false],
      [3.5, 4.1, -1.6, false],
      [4.1, 3.85, 0.7, false],
      [-3.9, 3.92, 1.1, false],
      [0.1, 4.28, -2.9, false],
      [2.6, 4.02, 2.1, false],
      [-2.5, 4.05, 2.0, true],
    ];
    starCoords.forEach(([sx, sy, sz, isMoon], idx) => {
      const holder = new THREE.Group();
      holder.position.set(sx, sy, sz);
      const charm = new THREE.Mesh(isMoon ? moonGeo : starGeo, isMoon ? goldMat : starMat);
      charm.rotation.y = idx * 0.6;
      if (isMoon) charm.rotation.z = 0.6;
      const lineLen = Math.max(0.2, 4.72 - sy);
      const thread = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.008, 0.008, lineLen, 4)), threadMat);
      thread.position.y = lineLen * 0.5;
      holder.add(charm, thread);
      this.rareAuroraGroup.add(holder);
      this.rareAuroraStars.push({ obj: holder, baseY: sy, phase: idx * 0.85 });
    });

    // Shimmering champagne-gold stardust motes floating upward throughout the room
    const count = 42;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * (ROOM_HALF_W * 1.85);
      pos[i * 3 + 1] = 0.5 + Math.random() * (WALL_H - 0.8);
      pos[i * 3 + 2] = (Math.random() - 0.5) * (ROOM_HALF_D * 1.85);
    }
    const dustGeo = this.trackG(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dustMat = this.trackM(
      new THREE.PointsMaterial({
        color: 0xffe696,
        size: 0.13,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.rareStardustPoints = new THREE.Points(dustGeo, dustMat);
    this.rareAuroraGroup.add(this.rareStardustPoints);

    this.rareAuroraGroup.visible = false;
    this.roomRoot.add(this.rareAuroraGroup);
  }

  private buildTerrariumDioramaDetails(): void {
    const diorama = new THREE.Group();

    const darkWalnutMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0x2c1b10,
        map: this.textures.pbr.bundles.woodDark.map,
        roughness: 0.72,
      }),
    );
    const warmOakTrimMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0x5c3b22,
        map: this.textures.pbr.bundles.wood.map,
        roughness: 0.62,
      }),
    );
    const brassMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0xd6a94e,
        roughness: 0.26,
        metalness: 0.86,
      }),
    );
    const darkBrassMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0x9c732e,
        roughness: 0.36,
        metalness: 0.8,
      }),
    );

    // 1) Stepped lower terrarium planter tray / dollhouse pedestal
    const lowerW = ROOM_HALF_W * 2 + 1.66;
    const lowerD = ROOM_HALF_D * 2 + 1.66;
    const lowerStep = new THREE.Mesh(
      this.trackG(new RoundedBoxGeometry(lowerW, 0.36, lowerD, 3, 0.08)),
      darkWalnutMat,
    );
    lowerStep.position.set(0, -0.78, 0);
    lowerStep.receiveShadow = true;
    lowerStep.castShadow = true;
    diorama.add(lowerStep);

    // Brushed-brass inlay bezel wrapping the waist between upper plinth & tray ledge
    const waistW = ROOM_HALF_W * 2 + 0.92;
    const waistD = ROOM_HALF_D * 2 + 0.92;
    const brassBezel = new THREE.Mesh(
      this.trackG(new RoundedBoxGeometry(waistW, 0.055, waistD, 2, 0.015)),
      brassMat,
    );
    brassBezel.position.set(0, -0.60, 0);
    diorama.add(brassBezel);

    // Thin outer brass lip edging around the planter tray top edge
    const addRimBar = (w: number, d: number, x: number, z: number) => {
      const bar = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(w, 0.08, d, 2, 0.02)), darkBrassMat);
      bar.position.set(x, -0.57, z);
      diorama.add(bar);
    };
    addRimBar(lowerW - 0.06, 0.06, 0, lowerD / 2 - 0.05);
    addRimBar(lowerW - 0.06, 0.06, 0, -lowerD / 2 + 0.05);
    addRimBar(0.06, lowerD - 0.12, -lowerW / 2 + 0.05, 0);
    addRimBar(0.06, lowerD - 0.12, lowerW / 2 - 0.05, 0);

    // Four turned miniature brass ball feet supporting the dollhouse tray
    const footGeo = this.trackG(new THREE.SphereGeometry(0.18, 12, 10));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const foot = new THREE.Mesh(footGeo, brassMat);
        foot.scale.set(1.1, 0.65, 1.1);
        foot.position.set(sx * (lowerW / 2 - 0.55), -0.96, sz * (lowerD / 2 - 0.55));
        diorama.add(foot);
      }
    }

    // Engraved miniature brass nameplate mounted on the front plinth skirt
    const plaqueCanvas = document.createElement('canvas');
    plaqueCanvas.width = 512;
    plaqueCanvas.height = 128;
    const pctx = plaqueCanvas.getContext('2d')!;
    const pGrad = pctx.createLinearGradient(0, 0, 512, 128);
    pGrad.addColorStop(0, '#c89b40');
    pGrad.addColorStop(0.5, '#f0ce76');
    pGrad.addColorStop(1, '#b5842e');
    pctx.fillStyle = pGrad;
    pctx.fillRect(0, 0, 512, 128);
    pctx.strokeStyle = '#5e3c0e';
    pctx.lineWidth = 6;
    pctx.strokeRect(10, 10, 492, 108);
    pctx.strokeStyle = 'rgba(255,248,215,0.65)';
    pctx.lineWidth = 2;
    pctx.strokeRect(18, 18, 476, 92);
    // Tiny corner rivets
    pctx.fillStyle = '#4f320a';
    for (const [rx, ry] of [[32, 32], [480, 32], [32, 96], [480, 96]]) {
      pctx.beginPath();
      pctx.arc(rx, ry, 5, 0, Math.PI * 2);
      pctx.fill();
    }
    pctx.fillStyle = '#3a2205';
    pctx.font = '800 44px "Bricolage Grotesque", Georgia, serif';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('CHEESE HOME', 256, 56);
    pctx.font = '700 20px "Zen Kaku Gothic New", sans-serif';
    pctx.fillStyle = '#56350c';
    pctx.fillText('✦  4 MICE TERRARIUM  ✦', 256, 92);
    const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
    plaqueTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(plaqueTex);
    const plaqueMat = this.trackM(
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.34,
        metalness: 0.68,
      }),
    );
    const plaque = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(2.35, 0.42, 0.055)), plaqueMat);
    plaque.position.set(0, -0.32, ROOM_HALF_D + 0.45);
    diorama.add(plaque);

    // 2) Soft warm tabletop desk surface extending gently beneath the diorama box
    const deskTexCanvas = document.createElement('canvas');
    deskTexCanvas.width = 256;
    deskTexCanvas.height = 256;
    const dctx = deskTexCanvas.getContext('2d')!;
    dctx.fillStyle = '#332419';
    dctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * 256;
      dctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,180,0.025)' : 'rgba(12,6,2,0.055)';
      dctx.fillRect(0, y, 256, 4 + (i % 5));
    }
    const deskTex = new THREE.CanvasTexture(deskTexCanvas);
    deskTex.wrapS = THREE.RepeatWrapping;
    deskTex.wrapT = THREE.RepeatWrapping;
    deskTex.repeat.set(6, 6);
    deskTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(deskTex);
    const deskMat = this.trackM(
      new THREE.MeshStandardMaterial({
        map: deskTex,
        roughness: 0.82,
        metalness: 0.04,
      }),
    );
    const deskPlane = new THREE.Mesh(this.trackG(new THREE.PlaneGeometry(72, 72)), deskMat);
    deskPlane.rotation.x = -Math.PI / 2;
    deskPlane.position.set(0, -1.07, 0);
    deskPlane.receiveShadow = true;
    diorama.add(deskPlane);

    // Grounded soft contact shadow directly beneath the diorama tray
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 256;
    shCanvas.height = 256;
    const sctx = shCanvas.getContext('2d')!;
    const sGrad = sctx.createRadialGradient(128, 128, 36, 128, 128, 124);
    sGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
    sGrad.addColorStop(0.65, 'rgba(0,0,0,0.32)');
    sGrad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = sGrad;
    sctx.fillRect(0, 0, 256, 256);
    const shTex = new THREE.CanvasTexture(shCanvas);
    this.disposables.push(shTex);
    const boxShadow = new THREE.Mesh(
      this.trackG(new THREE.PlaneGeometry(lowerW + 3.2, lowerD + 3.2)),
      this.trackM(new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })),
    );
    boxShadow.rotation.x = -Math.PI / 2;
    boxShadow.position.set(0, -1.055, 0.15);
    diorama.add(boxShadow);

    // 3) Lush Terrarium Botanical Rim (moss cushions, pebbles, curved ferns, tiny mushrooms!)
    const mossMats = [
      this.trackM(new THREE.MeshStandardMaterial({ color: 0x3b602f, roughness: 0.96 })),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0x5c883f, roughness: 0.94 })),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0x82a650, roughness: 0.92 })),
    ];
    const mossGeo = this.trackG(new THREE.DodecahedronGeometry(0.18, 1));
    const mossPlacements: [number, number, number, number][] = [
      // Front-left lush cluster
      [-5.92, -0.53, 4.72, 1.35],
      [-5.62, -0.54, 4.82, 1.15],
      [-5.25, -0.56, 4.84, 0.92],
      [-6.02, -0.54, 4.25, 1.2],
      [-6.02, -0.55, 3.65, 1.05],
      [-5.98, -0.56, 2.95, 0.85],
      [-4.65, -0.56, 4.82, 0.78],
      // Front-right lush cluster
      [5.92, -0.53, 4.72, 1.38],
      [5.6, -0.54, 4.82, 1.12],
      [5.18, -0.56, 4.83, 0.88],
      [6.02, -0.54, 4.22, 1.24],
      [6.02, -0.55, 3.55, 1.02],
      [5.98, -0.56, 2.8, 0.86],
      [4.55, -0.56, 4.8, 0.76],
      // Front plaque flanking moss tufts
      [-2.15, -0.57, 4.8, 0.74],
      [-1.78, -0.58, 4.84, 0.62],
      [2.15, -0.57, 4.8, 0.76],
      [1.76, -0.58, 4.84, 0.6],
      // Side rim pockets
      [-6.0, -0.55, 0.6, 0.95],
      [-6.0, -0.56, 0.12, 0.72],
      [6.0, -0.55, 0.4, 0.96],
      [6.0, -0.56, -0.1, 0.75],
      // Subtle creeping moss tufts peeking over the upper side wall beams
      [-5.58, WALL_H + 0.17, -4.18, 0.72],
      [-5.25, WALL_H + 0.15, -4.3, 0.56],
      [5.55, WALL_H + 0.17, -4.15, 0.68],
    ];
    mossPlacements.forEach(([mx, my, mz, ms], i) => {
      const m = new THREE.Mesh(mossGeo, mossMats[i % mossMats.length]);
      m.position.set(mx, my, mz);
      m.scale.set(ms * 1.25, ms * 0.56, ms * 1.15);
      m.rotation.set(i * 0.7, i * 1.3, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      diorama.add(m);
    });

    // Smooth miniature river pebbles tucked alongside the moss banks
    const pebbleMats = [
      this.trackM(new THREE.MeshStandardMaterial({ color: 0x8e867c, roughness: 0.72 })),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0xb7ae9f, roughness: 0.66 })),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0x625d58, roughness: 0.78 })),
    ];
    const pebbleGeo = this.trackG(new THREE.SphereGeometry(0.11, 10, 8));
    for (const [px, py, pz, ps, ci] of [
      [-4.92, -0.55, 4.82, 1.15, 0],
      [-4.76, -0.56, 4.68, 0.78, 1],
      [-5.96, -0.55, 3.25, 0.95, 2],
      [-2.5, -0.56, 4.78, 0.9, 1],
      [4.88, -0.55, 4.8, 1.18, 1],
      [4.68, -0.56, 4.68, 0.76, 2],
      [5.98, -0.55, 3.15, 1.0, 0],
      [2.52, -0.56, 4.8, 0.92, 0],
      [-5.95, -0.56, 1.0, 0.85, 1],
      [5.95, -0.56, 0.85, 0.82, 2],
    ]) {
      const p = new THREE.Mesh(pebbleGeo, pebbleMats[ci]);
      p.position.set(px, py, pz);
      p.scale.set(ps * 1.25, ps * 0.52, ps * 1.0);
      p.rotation.y = px * 1.7;
      diorama.add(p);
    }

    // Delicate arched botanical fern fronds fanning out from the corner moss clusters
    const frondMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0x4f7d36, roughness: 0.76, side: THREE.DoubleSide }),
    );
    const frondGeo = this.trackG(new THREE.PlaneGeometry(0.18, 0.72, 1, 5));
    const fPos = frondGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const ly = fPos.getY(i) + 0.36; // 0..0.72
      const t = ly / 0.72;
      fPos.setX(i, fPos.getX(i) * Math.sin(t * Math.PI) * 1.15);
      fPos.setY(i, ly * 0.82);
      fPos.setZ(i, t * t * 0.34);
    }
    frondGeo.computeVertexNormals();
    const fernClusters: [number, number, number][] = [
      [-5.82, -0.49, 4.62],
      [5.82, -0.49, 4.62],
      [-5.96, -0.5, 0.55],
      [5.96, -0.5, 0.35],
    ];
    for (const [fx, fy, fz] of fernClusters) {
      const count = 5;
      for (let i = 0; i < count; i++) {
        const frond = new THREE.Mesh(frondGeo, frondMat);
        const angle = (i / count) * Math.PI * 2 + fx * 0.4;
        frond.position.set(fx, fy, fz);
        frond.rotation.y = angle;
        frond.rotation.x = 0.32 + (i % 2) * 0.14;
        frond.scale.setScalar(0.85 + (i % 3) * 0.18);
        diorama.add(frond);
      }
    }

    // Cute tiny terrarium toadstool mushrooms on front-left & front-right moss ledges
    const stemMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.85 }));
    const redCapMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xc84534, roughness: 0.55 }));
    const amberCapMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xd99238, roughness: 0.58 }));
    const spotMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xfff8ea, roughness: 0.7 }));
    const addMushroom = (x: number, y: number, z: number, s: number, capMat: THREE.Material, tilt: number) => {
      const mg = new THREE.Group();
      const stem = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.036, 0.048, 0.2, 8)), stemMat);
      stem.position.y = 0.1;
      const cap = new THREE.Mesh(
        this.trackG(new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        capMat,
      );
      cap.position.y = 0.175;
      cap.scale.set(1, 0.76, 1);
      mg.add(stem, cap);
      if (capMat === redCapMat) {
        const spGeo = this.trackG(new THREE.SphereGeometry(0.02, 6, 5));
        for (const [sx, sy, sz] of [[0.05, 0.23, 0.04], [-0.05, 0.22, 0.03], [0, 0.25, -0.05]]) {
          const sp = new THREE.Mesh(spGeo, spotMat);
          sp.position.set(sx, sy, sz);
          mg.add(sp);
        }
      }
      mg.position.set(x, y, z);
      mg.scale.setScalar(s);
      mg.rotation.z = tilt;
      diorama.add(mg);
    };
    addMushroom(-5.42, -0.52, 4.78, 1.05, redCapMat, 0.12);
    addMushroom(-5.24, -0.54, 4.68, 0.72, redCapMat, -0.14);
    addMushroom(5.42, -0.52, 4.78, 0.96, amberCapMat, -0.1);
    addMushroom(5.26, -0.54, 4.66, 0.68, amberCapMat, 0.16);

    // 4) Handcrafted Brass Terrarium Showcase Frame & Cutaway Roof Silhouette
    const postH = WALL_H + 0.68;
    const postGeo = this.trackG(new THREE.CylinderGeometry(0.052, 0.06, postH, 12));
    const finialGeo = this.trackG(new THREE.SphereGeometry(0.115, 12, 10));
    const collarGeo = this.trackG(new THREE.CylinderGeometry(0.088, 0.088, 0.07, 12));
    for (const side of [-1, 1] as const) {
      const px = side * (ROOM_HALF_W + 0.36);
      const pz = ROOM_HALF_D + 0.2;
      const post = new THREE.Mesh(postGeo, brassMat);
      post.position.set(px, postH / 2 - 0.56, pz);
      const finial = new THREE.Mesh(finialGeo, brassMat);
      finial.position.set(px, postH - 0.52, pz);
      const collar = new THREE.Mesh(collarGeo, darkBrassMat);
      collar.position.set(px, -0.5, pz);
      diorama.add(post, finial, collar);

      // Subtle slender diagonal brass tie-rail connecting front post up to the wall crown
      const railGeo = this.trackG(new THREE.CylinderGeometry(0.032, 0.032, ROOM_HALF_D * 2 + 0.56, 8));
      const rail = new THREE.Mesh(railGeo, darkBrassMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(px, WALL_H + 0.12, -0.04);
      diorama.add(rail);
    }

    // Ultra-subtle beveled glass terrarium side-pane lip (only edge slice so interior stays razor crisp!)
    this.terrariumGlassMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6f4ff,
        transparent: true,
        opacity: 0.09,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const glassEdgeGeo = this.trackG(new THREE.PlaneGeometry(1.15, WALL_H + 0.08));
    for (const side of [-1, 1] as const) {
      const gp = new THREE.Mesh(glassEdgeGeo, this.terrariumGlassMat);
      gp.rotation.y = Math.PI / 2;
      gp.position.set(side * (ROOM_HALF_W + 0.36), WALL_H / 2 + 0.06, ROOM_HALF_D - 0.36);
      diorama.add(gp);
    }

    // Dollhouse subtle pitched back attic gable cornice framing the top rear silhouette
    const gableY = WALL_H + 0.16;
    const rafterLen = 5.95;
    const rafterGeo = this.trackG(new RoundedBoxGeometry(rafterLen, 0.2, 0.42, 2, 0.04));
    for (const side of [-1, 1] as const) {
      const rafter = new THREE.Mesh(rafterGeo, warmOakTrimMat);
      rafter.position.set(side * 2.86, gableY + 0.52, -ROOM_HALF_D - 0.16);
      rafter.rotation.z = side * -0.175;
      diorama.add(rafter);
    }
    const peakFinial = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.14, 12, 10)), brassMat);
    peakFinial.position.set(0, gableY + 1.14, -ROOM_HALF_D - 0.16);
    diorama.add(peakFinial);

    // 5) Tiny warm glowing terrarium micro-bulbs along outer side rails (syncs with sunset/night!)
    this.terrariumBulbMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0xfff0c2,
        emissive: 0xffbe55,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      }),
    );
    const bulbGeo = this.trackG(new THREE.SphereGeometry(0.085, 10, 8));
    const capGeo = this.trackG(new THREE.CylinderGeometry(0.055, 0.065, 0.06, 8));
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 4; i++) {
        const bz = -3.1 + i * 2.05;
        const cap = new THREE.Mesh(capGeo, darkBrassMat);
        cap.position.set(side * (ROOM_HALF_W + 0.36), WALL_H + 0.06, bz);
        const bulb = new THREE.Mesh(bulbGeo, this.terrariumBulbMat);
        bulb.position.set(side * (ROOM_HALF_W + 0.36), WALL_H - 0.04, bz);
        diorama.add(cap, bulb);
      }
    }

    // Miniature hanging brass terrarium lanterns flanking the upper front brass finials
    const lanternGlassGeo = this.trackG(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 6));
    const lanternCapGeo = this.trackG(new THREE.ConeGeometry(0.15, 0.12, 6));
    for (const side of [-1, 1] as const) {
      const lg = new THREE.Group();
      const lCap = new THREE.Mesh(lanternCapGeo, darkBrassMat);
      lCap.position.y = 0.16;
      const lCore = new THREE.Mesh(lanternGlassGeo, this.terrariumBulbMat);
      lCore.position.y = 0;
      const lBase = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.12, 0.1, 0.05, 6)), darkBrassMat);
      lBase.position.y = -0.14;
      lg.add(lCap, lCore, lBase);
      lg.position.set(side * (ROOM_HALF_W + 0.36), WALL_H - 0.12, ROOM_HALF_D + 0.2);
      diorama.add(lg);
    }

    this.roomRoot.add(diorama);
  }

  private buildStarterClutter(): void {
    // Old cozy straw/rag nest (replaced when 'bed' is unlocked)
    this.starterNest = new THREE.Group();
    const strawMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0xa28650,
        normalMap: this.textures.pbr.bundles.fabric.normalMap,
        roughness: 0.96,
      }),
    );
    const ragMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0x824d42,
        normalMap: this.textures.pbr.bundles.fabric.normalMap,
        roughness: 0.92,
        sheen: 0.5,
      }),
    );
    const nestBase = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.95, 0.24, 10, 24)), strawMat);
    nestBase.rotation.x = Math.PI / 2;
    nestBase.position.y = 0.14;
    const nestCore = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.95, 1.05, 0.12, 18)), strawMat);
    nestCore.position.y = 0.06;
    const rag = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.18, 0.14, 0.78, 3, 0.05)), ragMat);
    rag.position.set(-0.12, 0.16, 0.08);
    rag.rotation.y = 0.25;
    this.starterNest.add(nestBase, nestCore, rag);
    this.starterNest.position.set(3.1, 0, -1.8);
    this.starterClutter.add(this.starterNest);

    // Cracked old crate & tin can (replaced when 'storage' or 'kitchen' is unlocked)
    this.starterCrate = new THREE.Group();
    const crateMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0x6f5136,
        map: this.textures.pbr.bundles.woodDark.map,
        roughness: 0.9,
      }),
    );
    const canMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0x8a929b, roughness: 0.36, metalness: 0.68 }),
    );
    const crate = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.98, 0.68, 0.86, 2, 0.04)), crateMat);
    crate.position.set(0, 0.34, 0);
    crate.rotation.y = -0.18;
    const can = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.22, 0.22, 0.44, 16)), canMat);
    can.position.set(0.74, 0.22, 0.22);
    this.starterCrate.add(crate, can);
    this.starterCrate.position.set(-3.7, 0, 0.9);
    this.starterClutter.add(this.starterCrate);

    // Wobbly crooked little wooden box-stool (replaced when 'table' is unlocked)
    this.starterStool = new THREE.Group();
    const stoolTop = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.96, 0.14, 0.74, 2, 0.03)), crateMat);
    stoolTop.position.y = 0.46;
    stoolTop.rotation.z = 0.05;
    const stoolLeg = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.56, 0.44, 0.5, 2, 0.03)), crateMat);
    stoolLeg.position.y = 0.22;
    // Humble little starter cheese wedge on a tiny tin plate so cheese is visible from day 1!
    const stPlate = new THREE.Mesh(
      this.trackG(new THREE.CylinderGeometry(0.28, 0.24, 0.035, 18)),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.45 })),
    );
    stPlate.position.set(0.02, 0.55, 0.02);
    const stCheese = this.createSwissCheeseWedge(0.68);
    stCheese.position.set(-0.08, 0.565, 0.02);
    stCheese.rotation.y = 0.42;
    this.starterStool.add(stoolTop, stoolLeg, stPlate, stCheese);
    this.starterStool.position.set(-0.2, 0, 0.45);
    this.starterClutter.add(this.starterStool);

    this.roomRoot.add(this.starterClutter);
  }

  /**
   * Sculpted Swiss cheese wedge with beveled edges, REAL circular holes punched through
   * the extruded wedge profile, warm golden rind sheen, and recessed dimples on the top face!
   */
  private createSwissCheeseWedge(scale = 1): THREE.Group {
    const grp = new THREE.Group();
    const cheeseShape = new THREE.Shape();
    cheeseShape.moveTo(-0.26, 0);
    cheeseShape.lineTo(0.28, 0);
    cheeseShape.lineTo(0.24, 0.24);
    cheeseShape.quadraticCurveTo(-0.02, 0.14, -0.26, 0.04);
    cheeseShape.closePath();

    // Real punch-through circular Swiss cheese holes!
    const holes: [number, number, number][] = [
      [0.12, 0.085, 0.036],
      [0.01, 0.055, 0.028],
      [0.18, 0.155, 0.026],
      [-0.08, 0.045, 0.022],
    ];
    for (const [hx, hy, hr] of holes) {
      const p = new THREE.Path();
      p.absarc(hx, hy, hr, 0, Math.PI * 2, true);
      cheeseShape.holes.push(p);
    }

    const wedgeGeo = this.trackG(
      new THREE.ExtrudeGeometry(cheeseShape, {
        depth: 0.26,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.018,
        bevelSegments: 2,
      }),
    );
    wedgeGeo.translate(0, 0, -0.13);

    const cheeseBodyMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xffd23b,
        map: this.textures.cheeseSkin,
        normalMap: this.textures.pbr.bundles.cheese.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.42,
        clearcoat: 0.22,
        clearcoatRoughness: 0.42,
      }),
    );
    const holeMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0xd99b1e, roughness: 0.72 }),
    );

    const wedge = new THREE.Mesh(wedgeGeo, cheeseBodyMat);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    grp.add(wedge);

    // Subtle darker amber dimples along the sloped top edge & back face
    for (const [dx, dy, dz, dr] of [
      [0.06, 0.16, 0.04, 0.034],
      [0.16, 0.19, -0.04, 0.03],
      [-0.05, 0.1, -0.05, 0.028],
    ]) {
      const dimple = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(dr, 10, 8)), holeMat);
      dimple.scale.set(1, 0.42, 1);
      dimple.position.set(dx, dy, dz);
      grp.add(dimple);
    }

    grp.scale.setScalar(scale);
    return grp;
  }

  private buildFurnitureAndDecor(): void {
    const pbr = this.textures.pbr.bundles;

    const woodDark = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0x6b4125,
        map: pbr.woodDark.map,
        normalMap: pbr.woodDark.normalMap,
        roughnessMap: pbr.woodDark.roughnessMap,
        roughness: 0.56,
        clearcoat: 0.18,
      }),
    );
    const woodWarm = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xba8047,
        map: pbr.wood.map,
        normalMap: pbr.wood.normalMap,
        roughnessMap: pbr.wood.roughnessMap,
        roughness: 0.48,
        clearcoat: 0.25,
      }),
    );
    const woodCream = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xf0e5cf,
        normalMap: pbr.ceramic.normalMap,
        roughness: 0.42,
        clearcoat: 0.22,
      }),
    );
    const goldMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0xe6b643,
        normalMap: pbr.metalBrushed.normalMap,
        roughness: 0.22,
        metalness: 0.88,
      }),
    );
    const ceramicMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xf7f2e8,
        roughness: 0.18,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08,
      }),
    );
    const fabricMat = (color: number) =>
      this.trackM(
        new THREE.MeshPhysicalMaterial({
          color,
          normalMap: pbr.fabric.normalMap,
          normalScale: new THREE.Vector2(0.75, 0.75),
          roughness: 0.88,
          sheen: 0.72,
          sheenRoughness: 0.65,
          sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.42),
        }),
      );

    const addGroup = (id: string, grp: THREE.Group, x: number, y: number, z: number) => {
      grp.position.set(x, y, z);
      grp.visible = false;
      grp.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      this.roomRoot.add(grp);
      this.itemGroups.set(id, grp);
    };

    // Soft contact shadow helper under every furniture piece
    const addContactShadow = (grp: THREE.Group, sx: number, sz: number) => {
      const sh = new THREE.Mesh(
        this.trackG(new THREE.PlaneGeometry(sx, sz)),
        this.trackM(
          new THREE.MeshBasicMaterial({
            map: this.textures.contactShadow,
            transparent: true,
            opacity: 0.52,
            depthWrite: false,
          }),
        ),
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.025;
      grp.add(sh);
    };

    // === BED (ネズミ用ベッド): turned finial posts, beveled frame, mattress, quilted duvet & plush pillows ===
    const bed = new THREE.Group();
    addContactShadow(bed, 3.1, 2.5);
    const bFrame = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(2.58, 0.34, 2.02, 3, 0.06)), woodDark);
    bFrame.position.y = 0.28;
    const headboard = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.22, 1.18, 2.04, 3, 0.06)), woodDark);
    headboard.position.set(1.2, 0.66, 0);
    // Corner finial posts
    for (const [px, pz, h] of [[1.2, -0.96, 1.38], [1.2, 0.96, 1.38], [-1.2, -0.96, 0.72], [-1.2, 0.96, 0.72]]) {
      const post = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.08, 0.09, h, 14)), woodDark);
      post.position.set(px, h / 2, pz);
      const knob = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.11, 14, 10)), goldMat);
      knob.position.set(px, h + 0.04, pz);
      bed.add(post, knob);
    }
    const mattress = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(2.36, 0.32, 1.82, 4, 0.12)), fabricMat(0xf5ecdc));
    mattress.position.y = 0.54;
    const duvet = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.62, 0.34, 1.88, 4, 0.14)), fabricMat(0x4b7aa8));
    duvet.position.set(-0.32, 0.6, 0);
    // Folded duvet trim lip
    const duvetLip = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.28, 0.37, 1.9, 3, 0.1)), fabricMat(0xeef2f7));
    duvetLip.position.set(0.4, 0.61, 0);
    // Plump bolster pillow + mini cheese throw pillow
    const pillow = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.56, 0.28, 1.32, 4, 0.12)), fabricMat(0xffe19c));
    pillow.position.set(0.76, 0.78, 0);
    pillow.rotation.z = -0.18;
    const miniCush = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.32, 0.26, 0.32, 3, 0.09)), fabricMat(0xe06d53));
    miniCush.position.set(0.56, 0.84, 0.52);
    miniCush.rotation.set(0.12, 0.4, -0.2);
    bed.add(bFrame, headboard, mattress, duvet, duvetLip, pillow, miniCush);
    addGroup('bed', bed, 3.1, 0, -1.8);

    // === SOFA (ソファ): rounded cushions, rolled arms, tufted seam buttons, angled legs & brass caps ===
    const sofa = new THREE.Group();
    addContactShadow(sofa, 2.95, 1.55);
    const sMat = fabricMat(0xc4534a);
    const sBase = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(2.48, 0.32, 1.12, 3, 0.09)), sMat);
    sBase.position.y = 0.3;
    const sBack = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(2.42, 0.84, 0.34, 4, 0.12)), sMat);
    sBack.position.set(0, 0.76, -0.42);
    sBack.rotation.x = -0.08;
    // Two plump seat cushions
    for (const sx of [-0.52, 0.52]) {
      const seat = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.02, 0.22, 0.9, 4, 0.09)), fabricMat(0xcf5d53));
      seat.position.set(sx, 0.5, 0.08);
      sofa.add(seat);
    }
    // Rolled armrests
    for (const side of [-1, 1] as const) {
      const arm = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.36, 0.54, 1.12, 4, 0.14)), sMat);
      arm.position.set(side * 1.14, 0.54, 0.0);
      sofa.add(arm);
    }
    // Throw pillows with contrasting woven colors
    const p1 = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.46, 0.42, 0.18, 3, 0.08)), fabricMat(0xf4cd6e));
    p1.position.set(-0.76, 0.8, -0.14);
    p1.rotation.set(-0.18, 0.24, 0.18);
    const p2 = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.44, 0.4, 0.18, 3, 0.08)), fabricMat(0x6d9c8e));
    p2.position.set(0.76, 0.8, -0.14);
    p2.rotation.set(-0.18, -0.22, -0.16);
    // Tapered walnut legs with brass feet
    for (const [lx, lz] of [[-1.08, -0.42], [1.08, -0.42], [-1.08, 0.42], [1.08, 0.42]]) {
      const leg = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.06, 0.04, 0.2, 10)), woodDark);
      leg.position.set(lx, 0.1, lz);
      const foot = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.044, 0.04, 0.06, 10)), goldMat);
      foot.position.set(lx, 0.03, lz);
      sofa.add(leg, foot);
    }
    sofa.add(sBase, sBack, p1, p2);
    addGroup('sofa', sofa, -0.2, 0, -2.5);

    // === TABLE (テーブル): beveled oak top, lathe-turned pedestal, curved feet, cheese platter & flower vase ===
    const table = new THREE.Group();
    addContactShadow(table, 2.35, 2.35);
    const tProfile = [
      new THREE.Vector2(0.02, 0.0),
      new THREE.Vector2(0.58, 0.0),
      new THREE.Vector2(0.52, 0.08),
      new THREE.Vector2(0.22, 0.14),
      new THREE.Vector2(0.14, 0.36),
      new THREE.Vector2(0.24, 0.52),
      new THREE.Vector2(0.15, 0.72),
      new THREE.Vector2(0.02, 0.74),
    ];
    const tPed = new THREE.Mesh(this.trackG(new THREE.LatheGeometry(tProfile, 24)), woodDark);
    const tTop = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.98, 0.94, 0.12, 32)), woodWarm);
    tTop.position.y = 0.78;
    const tRim = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.96, 0.04, 10, 32)), woodWarm);
    tRim.rotation.x = Math.PI / 2;
    tRim.position.y = 0.78;
    // Generous ceramic cheese platter & unmistakable sculpted Swiss cheese wedge + mini slice!
    const plate = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.46, 0.36, 0.055, 24)), ceramicMat);
    plate.position.set(-0.18, 0.865, 0.16);
    const cheeseMain = this.createSwissCheeseWedge(1.18);
    cheeseMain.position.set(-0.22, 0.89, 0.16);
    cheeseMain.rotation.y = 0.45;
    const cheeseSlice = this.createSwissCheeseWedge(0.62);
    cheeseSlice.position.set(-0.02, 0.89, 0.38);
    cheeseSlice.rotation.y = -0.85;
    // Tiny porcelain teacup
    const cup = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.1, 0.08, 0.14, 14)), ceramicMat);
    cup.position.set(-0.24, 0.91, -0.48);
    // Tiny ceramic flower vase with sculpted blooms
    const vaseProfile = [
      new THREE.Vector2(0.02, 0),
      new THREE.Vector2(0.11, 0),
      new THREE.Vector2(0.16, 0.12),
      new THREE.Vector2(0.09, 0.26),
      new THREE.Vector2(0.12, 0.32),
    ];
    const vase = new THREE.Mesh(
      this.trackG(new THREE.LatheGeometry(vaseProfile, 16)),
      this.trackM(new THREE.MeshPhysicalMaterial({ color: 0x6fb1c4, roughness: 0.16, clearcoat: 0.9 })),
    );
    vase.position.set(0.44, 0.84, -0.2);
    for (const [fx, fy, fz, fc] of [[0.44, 1.24, -0.2, 0xff8fab], [0.53, 1.19, -0.12, 0xffd166], [0.37, 1.2, -0.27, 0xc084fc]]) {
      const fl = new THREE.Mesh(
        this.trackG(new THREE.SphereGeometry(0.09, 10, 8)),
        this.trackM(new THREE.MeshStandardMaterial({ color: fc, roughness: 0.5 })),
      );
      fl.position.set(fx, fy, fz);
      table.add(fl);
    }
    table.add(tPed, tTop, tRim, plate, cheeseMain, cheeseSlice, cup, vase);
    addGroup('table', table, -0.1, 0, 0.4);

    // === CHAIR (椅子): cushioned seat, spindle curved backrest, turned legs & stretchers ===
    const chair = new THREE.Group();
    addContactShadow(chair, 0.95, 0.95);
    const cSeat = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.66, 0.1, 0.62, 3, 0.04)), woodWarm);
    cSeat.position.y = 0.46;
    const cPad = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.56, 0.08, 0.52, 3, 0.035)), fabricMat(0xcf5d53));
    cPad.position.y = 0.52;
    const topRail = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.64, 0.11, 0.09, 3, 0.03)), woodDark);
    topRail.position.set(0, 1.02, -0.26);
    for (const sx of [-0.24, -0.08, 0.08, 0.24]) {
      const sp = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.025, 0.025, 0.54, 8)), woodDark);
      sp.position.set(sx, 0.74, -0.26);
      chair.add(sp);
    }
    for (const [lx, lz] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]]) {
      const leg = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.04, 0.032, 0.46, 10)), woodDark);
      leg.position.set(lx, 0.23, lz);
      chair.add(leg);
    }
    chair.rotation.y = Math.PI * 0.46;
    chair.add(cSeat, cPad, topRail);
    addGroup('chair', chair, -1.45, 0, 0.55);

    // === BOOKSHELF (本棚): cornice molding, individual books w/ page blocks & golden globe ===
    const shelf = new THREE.Group();
    addContactShadow(shelf, 2.1, 1.0);
    const bsBody = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.82, 2.42, 0.64, 2, 0.04)), woodDark);
    bsBody.position.y = 1.21;
    const bsCrown = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.98, 0.16, 0.76, 2, 0.04)), woodDark);
    bsCrown.position.y = 2.44;
    shelf.add(bsBody, bsCrown);
    const bookColors = [0xc84b4b, 0x3b7ca6, 0x4f9656, 0xe8b647, 0x8f62a8, 0xd4784a];
    const pageMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xf2ead6, roughness: 0.85 }));
    for (let row = 0; row < 3; row++) {
      const recess = new THREE.Mesh(
        this.trackG(new THREE.BoxGeometry(1.58, 0.56, 0.5)),
        this.trackM(new THREE.MeshStandardMaterial({ color: 0x331c10, roughness: 0.92 })),
      );
      recess.position.set(0, 0.52 + row * 0.72, 0.11);
      shelf.add(recess);
      const count = row === 2 ? 5 : 6;
      for (let b = 0; b < count; b++) {
        const bh = 0.34 + ((row * 3 + b * 5) % 4) * 0.035;
        const bk = new THREE.Mesh(
          this.trackG(new RoundedBoxGeometry(0.2, bh, 0.36, 2, 0.02)),
          this.trackM(new THREE.MeshStandardMaterial({ color: bookColors[(row * 2 + b) % bookColors.length], roughness: 0.74 })),
        );
        bk.position.set(-0.62 + b * 0.24, 0.26 + row * 0.72 + bh / 2, 0.15);
        if (b === count - 1 && row === 1) bk.rotation.z = -0.16;
        const pages = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.16, bh - 0.04, 0.33)), pageMat);
        pages.position.set(0, 0, -0.01);
        bk.add(pages);
        shelf.add(bk);
      }
    }
    // Tiny golden ornament sphere on top shelf
    const orb = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.16, 14, 10)), goldMat);
    orb.position.set(0.54, 1.88, 0.16);
    shelf.add(orb);
    shelf.rotation.y = Math.PI / 4;
    addGroup('bookshelf', shelf, -4.05, 0, -2.55);

    // === STORAGE (収納棚): shaker doors, brass handles & woven straw baskets ===
    const storage = new THREE.Group();
    addContactShadow(storage, 1.8, 1.1);
    const stCab = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.52, 1.18, 0.78, 3, 0.05)), woodWarm);
    stCab.position.y = 0.6;
    const stTop = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.62, 0.1, 0.88, 2, 0.03)), woodDark);
    stTop.position.y = 1.22;
    const basketMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0xd9b37c,
        normalMap: pbr.fabric.normalMap,
        roughness: 0.94,
      }),
    );
    for (const bx of [-0.38, 0.38]) {
      const basket = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.58, 0.4, 0.64, 2, 0.04)), basketMat);
      basket.position.set(bx, 0.36, 0.14);
      const knob = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.055, 10, 8)), goldMat);
      knob.position.set(bx, 0.88, 0.42);
      storage.add(basket, knob);
    }
    storage.rotation.y = -Math.PI / 2;
    storage.add(stCab, stTop);
    addGroup('storage', storage, 4.15, 0, 1.25);

    // === KITCHEN (小さなキッチン): butcher block, backsplash, brushed sink, curved brass faucet & copper pot ===
    const kitchen = new THREE.Group();
    addContactShadow(kitchen, 2.25, 1.3);
    const kBase = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.92, 1.02, 0.94, 3, 0.04)), woodCream);
    kBase.position.y = 0.51;
    const kTop = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(2.04, 0.11, 1.04, 2, 0.03)), woodWarm);
    kTop.position.y = 1.06;
    const splash = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.96, 0.55, 0.1, 2, 0.02)), ceramicMat);
    splash.position.set(0, 1.36, -0.46);
    const sink = new THREE.Mesh(
      this.trackG(new RoundedBoxGeometry(0.66, 0.08, 0.56, 2, 0.03)),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0xaab4bd, roughness: 0.22, metalness: 0.85 })),
    );
    sink.position.set(-0.46, 1.11, 0.04);
    const faucetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.46, 1.12, -0.22),
      new THREE.Vector3(-0.46, 1.48, -0.22),
      new THREE.Vector3(-0.46, 1.54, -0.02),
      new THREE.Vector3(-0.46, 1.42, 0.05),
    ]);
    const faucet = new THREE.Mesh(createTaperedTubeGeometry(faucetCurve, 16, 10, () => 0.03, true), goldMat);
    this.disposables.push(faucet.geometry);
    const copperPot = new THREE.Mesh(
      this.trackG(new THREE.CylinderGeometry(0.22, 0.2, 0.26, 18)),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0xd46a4a, roughness: 0.26, metalness: 0.68 })),
    );
    copperPot.position.set(0.48, 1.24, 0.06);
    const potLid = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.23, 0.23, 0.05, 18)), goldMat);
    potLid.position.set(0.48, 1.38, 0.06);
    // Brass cabinet pulls
    for (const px of [-0.5, 0.0, 0.5]) {
      const pull = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.05, 8, 6)), goldMat);
      pull.position.set(px, 0.72, 0.49);
      kitchen.add(pull);
    }
    kitchen.add(kBase, kTop, splash, sink, faucet, copperPot, potLid);
    kitchen.rotation.y = Math.PI / 2;
    addGroup('kitchen', kitchen, -4.15, 0, 0.85);

    // === CUPBOARD (食器棚): sage vitrine, glass doors & porcelain dish display ===
    const cupboard = new THREE.Group();
    addContactShadow(cupboard, 1.65, 0.9);
    const sageMat = this.trackM(
      new THREE.MeshPhysicalMaterial({ color: 0x678a78, roughness: 0.52, clearcoat: 0.16 }),
    );
    const cBody = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.4, 2.08, 0.64, 3, 0.05)), sageMat);
    cBody.position.y = 1.04;
    const cGlass = new THREE.Mesh(
      this.trackG(new THREE.BoxGeometry(1.16, 1.06, 0.04)),
      this.trackM(
        new THREE.MeshPhysicalMaterial({
          color: 0xe6f6fa,
          transparent: true,
          opacity: 0.36,
          roughness: 0.06,
          clearcoat: 1.0,
        }),
      ),
    );
    cGlass.position.set(0, 1.44, 0.32);
    for (const [dx, dy] of [[-0.28, 1.56], [0.28, 1.56], [-0.28, 1.18], [0.28, 1.18]]) {
      const dish = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.16, 0.13, 0.06, 16)), ceramicMat);
      dish.rotation.x = Math.PI / 2;
      dish.position.set(dx, dy, 0.22);
      cupboard.add(dish);
    }
    for (const kx of [-0.14, 0.14]) {
      const knob = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.048, 8, 6)), goldMat);
      knob.position.set(kx, 0.72, 0.35);
      cupboard.add(knob);
    }
    cupboard.add(cBody, cGlass);
    addGroup('cupboard', cupboard, -2.4, 0, -3.55);

    // === CLOCK (壁掛け時計): sculpted brass rim, dual ticking hands & swinging pendulum ===
    const clock = new THREE.Group();
    const clkRim = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.48, 0.48, 0.13, 28)), woodDark);
    clkRim.rotation.x = Math.PI / 2;
    const clkRing = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.44, 0.035, 8, 28)), goldMat);
    clkRing.position.z = 0.06;
    const clkFace = new THREE.Mesh(this.trackG(new THREE.CircleGeometry(0.39, 24)), woodCream);
    clkFace.position.z = 0.075;
    this.clockMinuteHand = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.032, 0.26, 0.025)), woodDark);
    this.clockMinuteHand.position.set(0, 0.09, 0.095);
    this.clockHourHand = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.04, 0.18, 0.025)), woodDark);
    this.clockHourHand.position.set(0.06, 0.02, 0.092);
    this.clockHourHand.rotation.z = -1.1;
    const pendPivot = new THREE.Group();
    pendPivot.position.set(0, -0.38, 0.04);
    const pRod = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.028, 0.44, 0.025)), goldMat);
    pRod.position.y = -0.22;
    const pBob = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.1, 14, 10)), goldMat);
    pBob.position.y = -0.46;
    pendPivot.add(pRod, pBob);
    this.clockPendulum = pendPivot;
    clock.add(clkRim, clkRing, clkFace, this.clockMinuteHand, this.clockHourHand, pendPivot);
    addGroup('clock', clock, 1.65, 3.08, -ROOM_HALF_D + 0.08);

    // === PLANT (観葉植物): benchmark high-craft procedural potted houseplant ===
    this.plantRig = buildHousePlant(this.textures.contactShadow, this.aniso);
    this.disposables.push(...this.plantRig.disposables);
    addGroup('plant', this.plantRig.group, 4.15, 0, -0.1);

    // === LAMP (卓上ランプ): brass pedestal & glowing linen shade ===
    const lamp = new THREE.Group();
    addContactShadow(lamp, 0.9, 0.9);
    const lBase = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.28, 0.34, 0.09, 20)), goldMat);
    lBase.position.y = 0.045;
    const lStem = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.05, 0.055, 1.38, 12)), goldMat);
    lStem.position.y = 0.72;
    const lShade = new THREE.Mesh(
      this.trackG(new THREE.ConeGeometry(0.48, 0.44, 22, 1, true)),
      this.trackM(
        new THREE.MeshStandardMaterial({
          color: 0xf7dc8d,
          emissive: 0xffb33d,
          emissiveIntensity: 0.72,
          roughness: 0.48,
          side: THREE.DoubleSide,
        }),
      ),
    );
    lShade.position.y = 1.5;
    lamp.add(lBase, lStem, lShade);
    addGroup('lamp', lamp, 1.68, 0, -2.6);

    // === CURTAIN (窓のカーテン): soft pleated drapes w/ golden tiebacks & finials ===
    const curtain = new THREE.Group();
    const cMat = fabricMat(0xd67065);
    for (const side of [-1, 1] as const) {
      const panel = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.6, 2.15, 0.16, 3, 0.07)), cMat);
      panel.position.set(side * 1.24, 0, 0);
      panel.rotation.z = side * -0.05;
      const tie = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.66, 0.11, 0.2, 2, 0.04)), goldMat);
      tie.position.set(side * 1.24, -0.35, 0);
      curtain.add(panel, tie);
    }
    const rod = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.045, 0.045, 3.25, 12)), goldMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 1.06, 0.04);
    for (const side of [-1, 1] as const) {
      const fin = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.095, 12, 10)), goldMat);
      fin.position.set(side * 1.68, 1.06, 0.04);
      curtain.add(fin);
    }
    curtain.add(rod);
    addGroup('curtain', curtain, -0.2, 2.82, -ROOM_HALF_D + 0.25);

    // === FRAME (額縁): ornate beveled golden frame showcasing the Golden Cheese ===
    const frame = new THREE.Group();
    const fOuter = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.56, 1.12, 0.12, 2, 0.03)), goldMat);
    const fCanvas = new THREE.Mesh(
      this.trackG(new THREE.PlaneGeometry(1.28, 0.86)),
      this.trackM(new THREE.MeshStandardMaterial({ color: 0x241a24, roughness: 0.72 })),
    );
    fCanvas.position.z = 0.07;
    const fCheese = this.createSwissCheeseWedge(1.32);
    fCheese.position.set(0.0, -0.14, 0.14);
    fCheese.rotation.y = 0.22;
    frame.add(fOuter, fCanvas, fCheese);
    addGroup('frame', frame, -3.15, 2.98, -ROOM_HALF_D + 0.08);

    // === TOY (おもちゃ): beveled blocks & bouncing plush yarn ball ===
    const toy = new THREE.Group();
    addContactShadow(toy, 1.5, 1.2);
    const blkColors = [0xef5350, 0x42a5f5, 0xffca28];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(
        this.trackG(new RoundedBoxGeometry(0.38, 0.38, 0.38, 3, 0.05)),
        this.trackM(new THREE.MeshPhysicalMaterial({ color: blkColors[i], roughness: 0.38, clearcoat: 0.25 })),
      );
      b.position.set(i === 2 ? -0.1 : i * 0.42 - 0.3, i === 2 ? 0.56 : 0.19, i === 2 ? 0.02 : (i % 2) * 0.14);
      b.rotation.y = i * 0.38;
      toy.add(b);
    }
    this.toyBall = new THREE.Mesh(this.trackG(new THREE.SphereGeometry(0.24, 18, 14)), fabricMat(0xe85d8a));
    this.toyBall.position.set(0.58, 0.24, 0.26);
    toy.add(this.toyBall);
    addGroup('toy', toy, 1.85, 0, 1.9);

    // === VIP RARE FURNITURE: Gilded Marble Fireplace (黄金装飾の大理石暖炉) ===
    this.buildRareFireplace(addGroup, addContactShadow, goldMat);

    // === VIP RARE DECORATION: 3-Tier Golden Cheese Fountain (黄金の3段チーズ噴水) ===
    this.buildRareCheeseFountain(addGroup, addContactShadow, goldMat);
  }

  private buildRareFireplace(
    addGroup: (id: string, grp: THREE.Group, x: number, y: number, z: number) => void,
    addContactShadow: (grp: THREE.Group, sx: number, sz: number) => void,
    goldMat: THREE.MeshStandardMaterial,
  ): void {
    const grp = new THREE.Group();
    addContactShadow(grp, 1.75, 1.05);

    const marbleMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: this.rareMarbleObjSet.map,
        bumpMap: this.rareMarbleObjSet.bumpMap,
        bumpScale: 0.014,
        roughnessMap: this.rareMarbleObjSet.roughnessMap,
        roughness: 0.72,
        metalness: 0.04,
        clearcoat: 0.96,
        clearcoatRoughness: 0.06,
      }),
    );
    const ironMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.72, metalness: 0.45 }),
    );
    const hearthRugMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0x8b1e2d, roughness: 0.92 }),
    );
    const logMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.92 }),
    );
    const emberMat = this.trackM(
      new THREE.MeshStandardMaterial({
        color: 0x4f1e0e,
        emissive: 0xff4e12,
        emissiveIntensity: 1.55,
        roughness: 0.6,
      }),
    );

    // Stepped marble hearth base + velvet edge mat
    const base = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.52, 0.14, 0.68, 2, 0.03)), marbleMat);
    base.position.set(0, 0.07, 0.04);
    const hRug = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.18, 0.03, 0.42, 2, 0.015)), hearthRugMat);
    hRug.position.set(0, 0.02, 0.42);
    grp.add(base, hRug);

    // Fluted side marble pilasters & brass capitals
    for (const side of [-1, 1] as const) {
      const pilaster = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.28, 1.18, 0.46, 3, 0.04)), marbleMat);
      pilaster.position.set(side * 0.56, 0.7, -0.02);
      const cap = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.34, 0.1, 0.52, 2, 0.02)), goldMat);
      cap.position.set(side * 0.56, 1.3, -0.02);
      const foot = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.32, 0.1, 0.5, 2, 0.02)), goldMat);
      foot.position.set(side * 0.56, 0.17, -0.02);
      grp.add(pilaster, cap, foot);
    }

    // Back wall surround & cast-iron firebox
    const backBox = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.18, 1.18, 0.36, 2, 0.02)), marbleMat);
    backBox.position.set(0, 0.7, -0.1);
    const firebox = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.76, 0.76, 0.24, 2, 0.03)), ironMat);
    firebox.position.set(0, 0.52, 0.02);
    const brassArch = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.84, 0.07, 0.08, 2, 0.02)), goldMat);
    brassArch.position.set(0, 0.91, 0.18);
    // Brass fender rail
    const fender = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.022, 0.022, 1.06, 8)), goldMat);
    fender.rotation.z = Math.PI / 2;
    fender.position.set(0, 0.22, 0.32);
    for (const fx of [-0.5, 0.5]) {
      const fPost = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.025, 0.03, 0.14, 8)), goldMat);
      fPost.position.set(fx, 0.18, 0.32);
      grp.add(fPost);
    }
    grp.add(backBox, firebox, brassArch, fender);

    // Wide sculpted mantelpiece shelf + front gold crest
    const mantle = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.66, 0.14, 0.58, 3, 0.04)), marbleMat);
    mantle.position.set(0, 1.38, 0.02);
    const goldEdge = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.56, 0.05, 0.52, 2, 0.02)), goldMat);
    goldEdge.position.set(0, 1.29, 0.02);
    const medallion = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16)), goldMat);
    medallion.rotation.x = Math.PI / 2;
    medallion.position.set(0, 1.12, 0.18);
    grp.add(mantle, goldEdge, medallion);

    // Logs & glowing ember bed
    const embers = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.56, 0.09, 0.22, 2, 0.03)), emberMat);
    embers.position.set(0, 0.19, 0.1);
    grp.add(embers);
    for (const [lx, ry] of [[-0.04, 0.35], [0.06, -0.32]] as const) {
      const log = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.055, 0.065, 0.48, 10)), logMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = ry;
      log.position.set(lx, 0.25, 0.12);
      grp.add(log);
    }

    // 3 layered animated dancing flame tongues
    const flameColors = [0xff5512, 0xffaa22, 0xfff0a0];
    this.rareFireFlames = [];
    flameColors.forEach((col, i) => {
      const flame = new THREE.Mesh(
        this.trackG(new THREE.ConeGeometry(0.16 - i * 0.042, 0.44 - i * 0.09, 10)),
        this.trackM(
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: i === 2 ? 0.96 : 0.85,
          }),
        ),
      );
      flame.position.set((i - 1) * 0.045, 0.42 + i * 0.02, 0.12 + i * 0.015);
      grp.add(flame);
      this.rareFireFlames.push(flame);
    });

    // Ornate gold oval mirror above mantle
    const mirrorFrame = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.46, 0.055, 10, 28)), goldMat);
    mirrorFrame.position.set(0, 1.98, -0.14);
    mirrorFrame.scale.set(1.12, 0.92, 0.7);
    const mirrorGlass = new THREE.Mesh(
      this.trackG(new THREE.CircleGeometry(0.43, 24)),
      this.trackM(
        new THREE.MeshPhysicalMaterial({
          color: 0xe6e0d2,
          roughness: 0.08,
          metalness: 0.88,
          clearcoat: 1.0,
        }),
      ),
    );
    mirrorGlass.position.set(0, 1.98, -0.13);
    mirrorGlass.scale.set(1.1, 0.9, 1);
    grp.add(mirrorFrame, mirrorGlass);

    // Pair of miniature brass taper candlesticks on the mantle
    for (const sx of [-0.58, 0.58]) {
      const holder = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.05, 0.075, 0.14, 12)), goldMat);
      holder.position.set(sx, 1.52, 0.1);
      const candle = new THREE.Mesh(
        this.trackG(new THREE.CylinderGeometry(0.026, 0.028, 0.22, 10)),
        this.trackM(new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.55 })),
      );
      candle.position.set(sx, 1.69, 0.1);
      const tip = new THREE.Mesh(
        this.trackG(new THREE.ConeGeometry(0.026, 0.09, 8)),
        this.trackM(new THREE.MeshBasicMaterial({ color: 0xffd252 })),
      );
      tip.position.set(sx, 1.84, 0.1);
      grp.add(holder, candle, tip);
      this.rareFireFlames.push(tip);
    }

    // Dynamic warm flickering hearth PointLight inside the firebox
    this.rareFireplaceLight = new THREE.PointLight(0xff8c38, 1.8, 7.5, 1.8);
    this.rareFireplaceLight.position.set(0, 0.62, 0.42);
    grp.add(this.rareFireplaceLight);

    grp.rotation.y = Math.PI / 2 - 0.14;
    this.rareFireplaceGroup = grp;
    addGroup('rare_fireplace', grp, -4.85, 0, 2.95);
  }

  private buildRareCheeseFountain(
    addGroup: (id: string, grp: THREE.Group, x: number, y: number, z: number) => void,
    addContactShadow: (grp: THREE.Group, sx: number, sz: number) => void,
    goldMat: THREE.MeshStandardMaterial,
  ): void {
    const grp = new THREE.Group();
    addContactShadow(grp, 1.38, 1.38);

    const marbleMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: this.rareMarbleObjSet.map,
        bumpMap: this.rareMarbleObjSet.bumpMap,
        bumpScale: 0.014,
        roughnessMap: this.rareMarbleObjSet.roughnessMap,
        roughness: 0.70,
        metalness: 0.04,
        clearcoat: 0.98,
        clearcoatRoughness: 0.05,
      }),
    );
    const cheeseLiquidMat = this.trackM(
      new THREE.MeshPhysicalMaterial({
        color: 0xffc633,
        emissive: 0xd98a00,
        emissiveIntensity: 0.28,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      }),
    );

    // Fluted ivory marble pedestal base
    const pedFoot = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.46, 0.56, 0.14, 20)), marbleMat);
    pedFoot.position.y = 0.07;
    const pedCol = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.28, 0.34, 0.42, 18)), marbleMat);
    pedCol.position.y = 0.34;
    const pedCollar = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.32, 0.036, 10, 24)), goldMat);
    pedCollar.rotation.x = Math.PI / 2;
    pedCollar.position.y = 0.54;
    grp.add(pedFoot, pedCol, pedCollar);

    // 3 graduated sculpted golden bowls + shimmering liquid cheese pools
    const tiers = [
      { y: 0.62, r: 0.54, h: 0.14 },
      { y: 1.04, r: 0.36, h: 0.12 },
      { y: 1.42, r: 0.21, h: 0.1 },
    ];
    this.rareFountainStreams = [];
    tiers.forEach((tr, idx) => {
      const bowl = new THREE.Mesh(
        this.trackG(new THREE.CylinderGeometry(tr.r, tr.r * 0.68, tr.h, 24)),
        goldMat,
      );
      bowl.position.y = tr.y;
      const rim = new THREE.Mesh(
        this.trackG(new THREE.TorusGeometry(tr.r, 0.028, 8, 28)),
        goldMat,
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = tr.y + tr.h * 0.48;
      const pool = new THREE.Mesh(
        this.trackG(new THREE.CylinderGeometry(tr.r * 0.9, tr.r * 0.9, 0.04, 22)),
        cheeseLiquidMat,
      );
      pool.position.y = tr.y + tr.h * 0.38;
      grp.add(bowl, rim, pool);

      // Center column connecting upward
      if (idx < 2) {
        const nextY = tiers[idx + 1].y;
        const shaft = new THREE.Mesh(
          this.trackG(new THREE.CylinderGeometry(0.085 - idx * 0.02, 0.11 - idx * 0.02, nextY - tr.y, 14)),
          goldMat,
        );
        shaft.position.y = (tr.y + nextY) * 0.5;
        grp.add(shaft);
      }

      // Glossy cascading golden cheese streams from upper bowls down to lower bowls
      if (idx > 0) {
        const lowerY = tiers[idx - 1].y + tiers[idx - 1].h * 0.42;
        const topY = tr.y + tr.h * 0.4;
        const sCount = idx === 1 ? 6 : 4;
        for (let s = 0; s < sCount; s++) {
          const ang = (s / sCount) * Math.PI * 2;
          const stream = new THREE.Mesh(
            this.trackG(new THREE.CylinderGeometry(0.022, 0.036, topY - lowerY, 8)),
            cheeseLiquidMat,
          );
          stream.position.set(
            Math.cos(ang) * (tr.r * 0.94),
            (topY + lowerY) * 0.5,
            Math.sin(ang) * (tr.r * 0.94),
          );
          grp.add(stream);
          this.rareFountainStreams.push(stream);
        }
      }
    });

    // Rotating golden crown finial perched on top of the fountain
    const crown = new THREE.Group();
    crown.position.y = 1.72;
    const crownBand = new THREE.Mesh(this.trackG(new THREE.TorusGeometry(0.11, 0.024, 8, 18)), goldMat);
    crownBand.rotation.x = Math.PI / 2;
    crown.add(crownBand);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(this.trackG(new THREE.ConeGeometry(0.032, 0.12, 6)), goldMat);
      spike.position.set(Math.cos(a) * 0.105, 0.06, Math.sin(a) * 0.105);
      crown.add(spike);
    }
    const jewel = new THREE.Mesh(
      this.trackG(new THREE.OctahedronGeometry(0.085, 0)),
      this.trackM(
        new THREE.MeshBasicMaterial({ color: 0xfff3ad }),
      ),
    );
    jewel.position.y = 0.11;
    crown.add(jewel);
    this.rareFountainCrown = crown;
    grp.add(crown);

    // Rising shimmering golden fondue bubbles/sparkles
    this.rareFountainBubbles = [];
    const bubbleGeo = this.trackG(new THREE.SphereGeometry(0.042, 8, 6));
    const bubbleMat = this.trackM(
      new THREE.MeshBasicMaterial({ color: 0xfff1a6, transparent: true, opacity: 0.9 }),
    );
    for (let i = 0; i < 8; i++) {
      const bm = new THREE.Mesh(bubbleGeo, bubbleMat);
      grp.add(bm);
      this.rareFountainBubbles.push({
        mesh: bm,
        baseAngle: (i / 8) * Math.PI * 2,
        radius: 0.14 + (i % 3) * 0.12,
        speed: 0.65 + (i % 4) * 0.18,
        phase: i * 0.9,
      });
    }

    this.rareFountainGroup = grp;
    addGroup('rare_fountain', grp, 3.65, 0, 2.95);
  }

  private buildAtmosphericDust(): void {
    const count = 48;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * (ROOM_HALF_W * 1.8);
      pos[i * 3 + 1] = 0.6 + Math.random() * (WALL_H - 0.9);
      pos[i * 3 + 2] = (Math.random() - 0.5) * (ROOM_HALF_D * 1.8);
    }
    const geo = this.trackG(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = this.trackM(
      new THREE.PointsMaterial({
        color: 0xffeec2,
        size: 0.075,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    this.dustPoints = new THREE.Points(geo, mat);
    this.roomRoot.add(this.dustPoints);
  }

  private buildPreviewRing(): void {
    this.previewRingMat = this.trackM(
      new THREE.MeshBasicMaterial({
        color: 0xffd54a,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    this.previewRing = new THREE.Mesh(this.trackG(new THREE.RingGeometry(0.85, 1.15, 36)), this.previewRingMat);
    this.previewRing.rotation.x = -Math.PI / 2;
    this.previewRing.position.y = 0.055;
    this.previewRing.visible = false;
    this.roomRoot.add(this.previewRing);
  }

  private buildLivingMice(): void {
    // Scatter the 4 mice into the 4 distinct quadrants of the room from frame 1!
    const startCoords: [number, number][] = [
      [-3.35, -1.55], // gray  (マックス / explorer)  - back-left wall & shelf
      [-1.15, 1.55],  // cream (オリバー / foodie)    - front-left cheese zone
      [2.25, 1.85],   // brown (レオ / playful)       - front-right play zone
      [3.05, -1.78],  // white (ミリー / cuddly)      - back-right cozy nest/bed
    ];
    // Distinct personality & celebration style mapping per existing race mouse
    const personalities: ('explorer' | 'foodie' | 'playful' | 'cuddly')[] = [
      'explorer', // gray (マックス)
      'foodie',   // cream (オリバー)
      'playful',  // brown (レオ)
      'cuddly',   // white (ミリー)
    ];
    const celebrateStyles: CelebrateStyle[] = [
      'spin_hop',
      'double_bounce',
      'big_leap',
      'face_friend',
    ];
    const plankMat = this.trackM(
      new THREE.MeshStandardMaterial({ color: 0xc28a52, map: this.textures.pbr.bundles.wood.map, roughness: 0.72 }),
    );
    const handleMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0x734726, roughness: 0.75 }));
    const metalMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xbcc4cc, roughness: 0.28, metalness: 0.82 }));
    const rollerFoamMat = this.trackM(new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.9 }));

    const createTools = (): MouseTools => {
      // Mini wooden plank carried across shoulder/front paws
      const plank = new THREE.Group();
      const board = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(1.18, 0.1, 0.36, 2, 0.02)), plankMat);
      board.castShadow = true;
      plank.add(board);
      plank.position.set(0, 0.62, -0.58);
      plank.rotation.set(0.08, 0.12, 0.06);
      plank.visible = false;

      // Mini carpenter mallet/hammer
      const hammer = new THREE.Group();
      const hShaft = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.04, 0.048, 0.56, 8)), handleMat);
      hShaft.position.y = 0.28;
      const hHead = new THREE.Mesh(this.trackG(new RoundedBoxGeometry(0.28, 0.18, 0.18, 2, 0.03)), metalMat);
      hHead.position.y = 0.54;
      hammer.add(hShaft, hHead);
      hammer.position.set(0.32, 0.45, -0.46);
      hammer.visible = false;

      // Mini wallpaper roller/brush
      const roller = new THREE.Group();
      const rShaft = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.032, 0.036, 0.58, 8)), handleMat);
      rShaft.position.y = 0.28;
      const rFoam = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.095, 0.095, 0.44, 12)), rollerFoamMat);
      rFoam.rotation.z = Math.PI / 2;
      rFoam.position.set(0, 0.58, -0.05);
      roller.add(rShaft, rFoam);
      roller.position.set(-0.28, 0.42, -0.48);
      roller.visible = false;

      return { plank, hammer, roller };
    };

    const hitGeo = this.trackG(new THREE.SphereGeometry(1.15, 10, 8));
    const hitMat = this.trackM(new THREE.MeshBasicMaterial({ visible: false }));

    MOUSE_PROFILES.forEach((profile, idx) => {
      const ch = new MouseCharacter(profile, this.mouseGLTF, this.textures.contactShadow, this.textures.pbr);
      if (profile.isPlayer) {
        ch.setCostume(getCostumeProgress(loadProgress()).equipped);
      }
      ch.root.scale.setScalar(MOUSE_SCALE);
      const tools = createTools();
      ch.modelContainer.add(tools.plank, tools.hammer, tools.roller);

      // Generous invisible touch hit-sphere for easy mobile tapping
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.72;
      hitMesh.userData.agentIdx = idx;
      ch.root.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      this.roomRoot.add(ch.root);
      const [sx, sz] = startCoords[idx % startCoords.length];
      const initialBehaviors: HomeBehavior[] = ['patrol_wall', 'eat', 'zoomie', 'sleep'];
      const initialTimers = [2.2, 3.6, 2.8, 4.9];
      this.agents.push({
        id: profile.id,
        personality: personalities[idx % personalities.length],
        celebrateStyle: celebrateStyles[idx % celebrateStyles.length],
        char: ch,
        tools,
        x: sx,
        z: sz,
        y: idx === 3 ? 0.14 : 0,
        targetX: idx === 0 ? -3.4 : idx === 1 ? -0.95 : idx === 2 ? 2.6 : 3.05,
        targetZ: idx === 0 ? -2.3 : idx === 1 ? 1.15 : idx === 2 ? 1.95 : -1.78,
        targetY: idx === 3 ? 0.14 : 0,
        onFurnitureId: null,
        facingY: [0.4, -2.5, 1.2, 2.7][idx % 4],
        behavior: initialBehaviors[idx % initialBehaviors.length],
        timer: initialTimers[idx % initialTimers.length],
        phase: idx * 1.95,
        partnerIdx: (idx + 1) % 4,
        celebrateTimer: 0,
        sleepDotTimer: 0,
        earTwitchTimer: 1.5 + idx * 0.9,
        headTiltTarget: 0,
        tapReactionTimer: 0,
        tapCycle: idx,
        hitMesh,
      });
    });
  }

  public setPreviewHighlight(itemId: string | null): void {
    if (!itemId) {
      this.previewRing.visible = false;
      return;
    }
    const def =
      HOUSE_ITEMS.find((i) => i.id === itemId) ??
      RARE_UPGRADES.find((r) => r.id === itemId && r.spotX !== undefined && r.spotZ !== undefined);
    if (!def || def.spotX === undefined || def.spotZ === undefined) {
      this.previewRing.visible = false;
      return;
    }
    this.previewRing.position.set(def.spotX, 0.06, def.spotZ);
    const s = Math.max(0.78, (def.radius ?? 0.85) * 0.92);
    this.previewRing.scale.set(s, s, 1);
    this.previewRing.visible = true;
  }

  public applyProgress(progress: ProgressData, withCelebrateFx = true): void {
    const floorLv = Math.min(3, Math.max(0, progress.houseLevels.floor ?? 0));
    const wallLv = Math.min(3, Math.max(0, progress.houseLevels.wall ?? 0));
    const lightLv = Math.min(3, Math.max(0, progress.houseLevels.lighting ?? 0));
    const owned = progress.ownedItems ?? {};
    const completedCount = getHouseCompletionCount(progress.houseLevels, owned);
    this.currentRoomStage = getDialogueRoomStage(completedCount);

    const rareFloorActive = isRareSlotActive(progress, 'floor', 'rare_floor_marble');
    const rareWallActive = isRareSlotActive(progress, 'wall', 'rare_wall_emerald');
    const rareLightingActive = isRareSlotActive(progress, 'lighting', 'rare_lighting_aurora');
    const rareFireplaceOwned = isRareUnlocked(progress, 'rare_fireplace');
    const rareFountainOwned = isRareUnlocked(progress, 'rare_fountain');

    const prevRareFloorActive = this.rareFloorActive;
    const prevRareWallActive = this.rareWallActive;
    const prevRareLightingActive = this.rareLightingActive;
    const prevRareFireplaceOwned = this.itemGroups.get('rare_fireplace')?.visible ?? false;
    const prevRareFountainOwned = this.itemGroups.get('rare_fountain')?.visible ?? false;

    this.rareFloorActive = rareFloorActive;
    this.rareWallActive = rareWallActive;
    this.rareLightingActive = rareLightingActive;

    // Paired PBR floor update (albedo + bump + roughness + clearcoat)
    if (rareFloorActive) {
      this.floorMat.map = this.rareFloorSet.map;
      this.floorMat.bumpMap = this.rareFloorSet.bumpMap;
      this.floorMat.bumpScale = 0.024;
      this.floorMat.roughnessMap = this.rareFloorSet.roughnessMap;
      this.floorMat.roughness = 0.72;
      this.floorMat.metalness = 0.08;
      this.floorMat.clearcoat = 1.0;
      this.floorMat.clearcoatRoughness = 0.045;
      this.floorMat.needsUpdate = true;
      this.floorTrim.visible = true;
      this.rugMat.map = this.rareSapphireRugTex;
      this.rugMat.needsUpdate = true;
    } else {
      const fSet = this.floorSets[floorLv];
      this.floorMat.map = fSet.map;
      this.floorMat.bumpMap = fSet.bumpMap;
      this.floorMat.bumpScale = [0.065, 0.04, 0.028, 0.02][floorLv];
      this.floorMat.roughnessMap = fSet.roughnessMap;
      this.floorMat.roughness = [0.96, 0.8, 0.52, 0.28][floorLv];
      this.floorMat.metalness = 0.02;
      this.floorMat.clearcoat = [0.0, 0.06, 0.26, 0.62][floorLv];
      this.floorMat.clearcoatRoughness = 0.35;
      this.floorMat.needsUpdate = true;
      this.floorTrim.visible = floorLv >= 3;
      this.rugMat.map = this.rugTexs[floorLv];
      this.rugMat.needsUpdate = true;
    }

    // Paired PBR wall update
    if (rareWallActive) {
      for (const wm of this.wallMats) {
        wm.map = this.rareWallSet.map;
        wm.bumpMap = this.rareWallSet.bumpMap;
        wm.bumpScale = 0.028;
        wm.roughnessMap = this.rareWallSet.roughnessMap;
        wm.roughness = 0.44;
        wm.needsUpdate = true;
      }
      this.peelingStrips.visible = false;
      this.cobwebsGroup.visible = false;
    } else {
      const wSet = this.wallSets[wallLv];
      for (const wm of this.wallMats) {
        wm.map = wSet.map;
        wm.bumpMap = wSet.bumpMap;
        wm.bumpScale = [0.055, 0.032, 0.028, 0.024][wallLv];
        wm.roughnessMap = wSet.roughnessMap;
        wm.roughness = [0.95, 0.86, 0.72, 0.56][wallLv];
        wm.needsUpdate = true;
      }
      this.peelingStrips.visible = wallLv === 0;
      this.cobwebsGroup.visible = floorLv === 0 && wallLv === 0;
    }

    // Store lighting upgrade level; live lights blend smoothly with the 3-minute day/night & rain cycle!
    this.currentLightLv = lightLv;
    this.currentOwnedLamp = Boolean(owned.lamp);
    this.updateAtmosphereLighting();

    if (rareLightingActive) {
      this.candleGroup.visible = false;
      this.pendantGroup.visible = false;
      this.fairyGroup.visible = true;
      this.chandelierGroup.visible = false;
      this.rareAuroraGroup.visible = true;
    } else {
      this.candleGroup.visible = lightLv === 0;
      this.pendantGroup.visible = lightLv === 1;
      this.fairyGroup.visible = lightLv >= 2;
      this.chandelierGroup.visible = lightLv >= 3;
      this.rareAuroraGroup.visible = false;
    }

    // Replace starter clutter cleanly as real furniture unlocks
    this.starterNest.visible = !owned.bed;
    this.starterCrate.visible = !owned.storage && !owned.kitchen;
    this.starterStool.visible = !owned.table;

    const prevFloorLv = this.prevProgress ? Math.min(3, Math.max(0, this.prevProgress.houseLevels.floor ?? 0)) : floorLv;
    const prevWallLv = this.prevProgress ? Math.min(3, Math.max(0, this.prevProgress.houseLevels.wall ?? 0)) : wallLv;
    const prevLightLv = this.prevProgress ? Math.min(3, Math.max(0, this.prevProgress.houseLevels.lighting ?? 0)) : lightLv;

    let newlyOwnedItemId: string | null = null;
    for (const item of HOUSE_ITEMS) {
      const grp = this.itemGroups.get(item.id);
      if (!grp) continue;
      const nowOwned = Boolean(owned[item.id]);
      const wasOwned = Boolean(this.prevProgress?.ownedItems?.[item.id]);
      grp.visible = nowOwned;
      if (withCelebrateFx && nowOwned && !wasOwned) {
        newlyOwnedItemId = item.id;
      }
    }

    // Toggle VIP RARE furniture & decoration visibility
    const fpGrp = this.itemGroups.get('rare_fireplace');
    if (fpGrp) fpGrp.visible = rareFireplaceOwned;
    const fnGrp = this.itemGroups.get('rare_fountain');
    if (fnGrp) fnGrp.visible = rareFountainOwned;
    if (withCelebrateFx && this.prevProgress) {
      if (rareFireplaceOwned && !prevRareFireplaceOwned) newlyOwnedItemId = 'rare_fireplace';
      else if (rareFountainOwned && !prevRareFountainOwned) newlyOwnedItemId = 'rare_fountain';
    }

    if (withCelebrateFx && this.prevProgress) {
      if (rareFloorActive && !prevRareFloorActive) {
        this.startFloorRenovation(prevFloorLv, 3);
      } else if (rareWallActive && !prevRareWallActive) {
        this.startWallRenovation(prevWallLv, 3);
      } else if (rareLightingActive && !prevRareLightingActive) {
        this.startLightingRenovation(3);
      } else if (floorLv > prevFloorLv && !rareFloorActive) {
        this.startFloorRenovation(prevFloorLv, floorLv);
      } else if (wallLv > prevWallLv && !rareWallActive) {
        this.startWallRenovation(prevWallLv, wallLv);
      } else if (lightLv > prevLightLv && !rareLightingActive) {
        this.startLightingRenovation(lightLv);
      } else if (newlyOwnedItemId) {
        this.startItemAssemblyRenovation(newlyOwnedItemId);
      }
    }

    this.prevProgress = structuredClone(progress);
  }

  private hideAllMouseTools(): void {
    for (const a of this.agents) {
      a.tools.plank.visible = false;
      a.tools.hammer.visible = false;
      a.tools.roller.visible = false;
      a.headTiltTarget = 0;
    }
  }

  private cleanupRenovationVisuals(): void {
    const r = this.renovation;
    if (!r) return;
    if (r.oldFloorOverlay) {
      this.roomRoot.remove(r.oldFloorOverlay);
      r.oldFloorOverlay.geometry.dispose();
      (r.oldFloorOverlay.material as THREE.Material).dispose();
    }
    if (r.floorSweepBar) {
      this.roomRoot.remove(r.floorSweepBar);
      r.floorSweepBar.geometry.dispose();
      (r.floorSweepBar.material as THREE.Material).dispose();
    }
    if (r.oldWallOverlays) {
      for (const wo of r.oldWallOverlays) {
        this.roomRoot.remove(wo.pivot);
        wo.mesh.geometry.dispose();
        (wo.mesh.material as THREE.Material).dispose();
      }
    }
    if (r.assemblyParts) {
      for (const part of r.assemblyParts) {
        part.obj.position.copy(part.restPos);
        part.obj.rotation.copy(part.restRot);
        part.obj.scale.copy(part.restScale);
      }
    }
    this.hideAllMouseTools();
    this.renovation = null;
    this.onRenovationChange?.(null);
  }

  public skipRenovation(): void {
    if (!this.renovation) return;
    const finished = this.renovation;
    this.cleanupRenovationVisuals();
    // Apply final post-renovation reaction gently so mice look proud & alive
    if (finished.kind === 'floor') {
      this.spawnSparkleBurst(new THREE.Vector3(0, 0.35, 0.2), 18);
      this.celebrateAllMice();
    } else if (finished.kind === 'wall') {
      this.spawnSparkleBurst(new THREE.Vector3(0, 2.3, -ROOM_HALF_D + 0.45), 18);
      this.triggerWallAdmire();
    } else if (finished.itemId) {
      const def =
        HOUSE_ITEMS.find((i) => i.id === finished.itemId) ??
        RARE_UPGRADES.find((r) => r.id === finished.itemId);
      if (def && def.spotX !== undefined && def.spotZ !== undefined) {
        this.spawnSparkleBurst(new THREE.Vector3(def.spotX, 0.95, def.spotZ), 20);
      }
      this.assignPostItemInteractions(finished.itemId);
    } else {
      this.celebrateAllMice();
    }
  }

  private startFloorRenovation(oldLv: number, _newLv: number): void {
    this.cleanupRenovationVisuals();
    const oldSet = this.floorSets[oldLv];
    const overlayW = ROOM_HALF_W * 2;
    const overlayD = ROOM_HALF_D * 2;
    // Overlay displaying the old floor that smoothly slides/wipes off revealing the gleaming new floor!
    const geo = new THREE.BoxGeometry(overlayW, 0.04, overlayD);
    // Anchor on the right edge so scaling X smoothly pulls the seam left -> right
    geo.translate(-overlayW / 2, 0, 0);
    const mat = new THREE.MeshStandardMaterial({
      map: oldSet.map,
      bumpMap: oldSet.bumpMap,
      bumpScale: 0.055,
      roughnessMap: oldSet.roughnessMap,
      roughness: 0.94,
    });
    const oldFloorOverlay = new THREE.Mesh(geo, mat);
    oldFloorOverlay.position.set(ROOM_HALF_W, 0.036, 0);
    oldFloorOverlay.receiveShadow = true;
    this.roomRoot.add(oldFloorOverlay);

    // Subtle warm golden sweep bar riding along the advancing renovation seam
    const barGeo = new THREE.BoxGeometry(0.14, 0.08, overlayD);
    const barMat = new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.85 });
    const floorSweepBar = new THREE.Mesh(barGeo, barMat);
    floorSweepBar.position.set(-ROOM_HALF_W, 0.06, 0);
    this.roomRoot.add(floorSweepBar);

    this.renovation = {
      kind: 'floor',
      labelJa: '床を張り替え中…',
      elapsed: 0,
      duration: 3.5,
      phase: 'work',
      dustTimer: 0,
      oldFloorOverlay,
      floorSweepBar,
    };
    this.onRenovationChange?.({ labelJa: this.renovation.labelJa, active: true });

    // Assign 4 distinct collaborative mouse construction roles
    const [m0, m1, m2, m3] = this.agents;
    if (m0) {
      m0.onFurnitureId = null;
      m0.targetY = 0;
      m0.behavior = 'reno_plank';
      m0.tools.plank.visible = true;
      m0.targetX = -1.6;
      m0.targetZ = 1.25;
      m0.timer = 2.6;
    }
    if (m1) {
      m1.onFurnitureId = null;
      m1.targetY = 0;
      m1.behavior = 'reno_hammer';
      m1.tools.hammer.visible = true;
      m1.targetX = -1.0;
      m1.targetZ = 0.05;
      m1.timer = 2.6;
    }
    if (m2) {
      m2.onFurnitureId = null;
      m2.targetY = 0;
      m2.behavior = 'trot';
      m2.targetX = 0.8;
      m2.targetZ = 1.65;
      m2.timer = 2.4;
    }
    if (m3) {
      m3.onFurnitureId = null;
      m3.targetY = 0;
      m3.behavior = 'reno_watch';
      m3.targetX = 1.5;
      m3.targetZ = -0.35;
      m3.partnerIdx = 1;
      m3.timer = 2.6;
    }
  }

  private startWallRenovation(oldLv: number, _newLv: number): void {
    this.cleanupRenovationVisuals();
    const oldSet = this.wallSets[oldLv];
    const overlays: { pivot: THREE.Group; mesh: THREE.Mesh }[] = [];

    const makeWallOverlay = (w: number, h: number, x: number, z: number, rotY: number) => {
      const pivot = new THREE.Group();
      // Anchor pivot cleanly at TOP cornice edge so old wallpaper rolls/peels UPWARD
      pivot.position.set(x, WALL_H, z);
      pivot.rotation.y = rotY;
      const geo = new THREE.PlaneGeometry(w, h, 2, 4);
      geo.translate(0, -h / 2, 0);
      const mat = new THREE.MeshStandardMaterial({
        map: oldSet.map,
        bumpMap: oldSet.bumpMap,
        bumpScale: 0.04,
        roughness: 0.94,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      pivot.add(mesh);
      this.roomRoot.add(pivot);
      overlays.push({ pivot, mesh });
    };

    makeWallOverlay(ROOM_HALF_W * 2, WALL_H, 0, -ROOM_HALF_D + 0.03, 0);
    makeWallOverlay(ROOM_HALF_D * 2, WALL_H, -ROOM_HALF_W + 0.03, 0, Math.PI / 2);
    makeWallOverlay(ROOM_HALF_D * 2, WALL_H, ROOM_HALF_W - 0.03, 0, -Math.PI / 2);

    this.renovation = {
      kind: 'wall',
      labelJa: '壁紙を貼り替え中…',
      elapsed: 0,
      duration: 3.5,
      phase: 'work',
      dustTimer: 0,
      oldWallOverlays: overlays,
    };
    this.onRenovationChange?.({ labelJa: this.renovation.labelJa, active: true });

    // Assign 4 distinct wall-renovation roles
    const [m0, m1, m2, m3] = this.agents;
    if (m0) {
      m0.onFurnitureId = null;
      m0.targetY = 0;
      m0.behavior = 'reno_press_wall';
      m0.targetX = -2.2;
      m0.targetZ = -ROOM_HALF_D + 0.95;
      m0.timer = 2.6;
    }
    if (m1) {
      m1.onFurnitureId = null;
      m1.targetY = 0;
      m1.behavior = 'reno_pull_wall';
      m1.targetX = 1.9;
      m1.targetZ = -ROOM_HALF_D + 1.05;
      m1.timer = 2.6;
    }
    if (m2) {
      m2.onFurnitureId = null;
      m2.targetY = 0;
      m2.behavior = 'reno_roll_wall';
      m2.tools.roller.visible = true;
      m2.targetX = 0.0;
      m2.targetZ = -ROOM_HALF_D + 1.15;
      m2.timer = 2.6;
    }
    if (m3) {
      m3.onFurnitureId = null;
      m3.targetY = 0;
      m3.behavior = 'reno_watch';
      m3.headTiltTarget = -0.34;
      m3.targetX = 0.9;
      m3.targetZ = -0.6;
      m3.partnerIdx = 0;
      m3.timer = 2.6;
    }
  }

  private startLightingRenovation(lightLv: number): void {
    this.cleanupRenovationVisuals();
    this.renovation = {
      kind: 'lighting',
      labelJa: '照明を交換中…',
      elapsed: 0,
      duration: 2.5,
      phase: 'work',
      dustTimer: 0,
      targetLightLv: lightLv,
    };
    this.onRenovationChange?.({ labelJa: this.renovation.labelJa, active: true });
    this.spawnSparkleBurst(new THREE.Vector3(0, 3.6, -0.35), 24);
    this.triggerWallAdmire();
  }

  private startItemAssemblyRenovation(itemId: string): void {
    const def =
      HOUSE_ITEMS.find((i) => i.id === itemId) ??
      RARE_UPGRADES.find((r) => r.id === itemId && r.spotX !== undefined && r.spotZ !== undefined);
    const grp = this.itemGroups.get(itemId);
    if (!def || !grp || def.spotX === undefined || def.spotZ === undefined) return;

    this.cleanupRenovationVisuals();

    // Capture every direct child part for a staggered tactile assembly drop-in!
    const assemblyParts: AssemblyPart[] = [];
    const total = Math.max(1, grp.children.length);
    grp.children.forEach((child, idx) => {
      // Skip flat contact shadow plane so it stays anchored on the floor
      if (child.position.y < 0.04 && (child as THREE.Mesh).isMesh && Math.abs(child.rotation.x + Math.PI / 2) < 0.1) {
        return;
      }
      const restPos = child.position.clone();
      const restRot = child.rotation.clone();
      const restScale = child.scale.clone();
      const ang = (idx / total) * Math.PI * 2;
      const offset = new THREE.Vector3(
        Math.cos(ang) * 0.45,
        1.15 + (idx % 3) * 0.42,
        Math.sin(ang) * 0.45,
      );
      const rotOffset = new THREE.Euler(
        (idx % 2 === 0 ? 1 : -1) * 0.25,
        (idx % 3 - 1) * 0.35,
        (idx % 2 === 0 ? -1 : 1) * 0.2,
      );
      const startPos = restPos.clone().add(offset);
      assemblyParts.push({
        obj: child,
        startPos,
        restPos,
        restRot,
        restScale,
        rotOffset,
        delay: (idx / total) * 0.42,
      });
      child.position.copy(startPos);
      child.rotation.set(
        restRot.x + rotOffset.x,
        restRot.y + rotOffset.y,
        restRot.z + rotOffset.z,
      );
      child.scale.copy(restScale).multiplyScalar(0.12);
    });

    this.renovation = {
      kind: def.category === 'decoration' ? 'decoration' : 'furniture',
      itemId,
      labelJa: `「${def.nameJa}」を設置中…`,
      elapsed: 0,
      duration: 3.1,
      phase: 'work',
      dustTimer: 0,
      assemblyParts,
      assemblyGroup: grp,
    };
    this.onRenovationChange?.({ labelJa: this.renovation.labelJa, active: true });

    // Have the 4 mice run over around the new item with distinct helper/spectator roles!
    this.agents.forEach((a, idx) => {
      a.onFurnitureId = null;
      a.targetY = 0;
      const ang = (idx / 4) * Math.PI * 2 + 0.45;
      const standR = Math.min(2.2, (def.radius ?? 0.85) + 0.95);
      a.targetX = THREE.MathUtils.clamp((def.spotX ?? 0) + Math.cos(ang) * standR, -ROOM_HALF_W + 0.95, ROOM_HALF_W - 0.95);
      a.targetZ = THREE.MathUtils.clamp((def.spotZ ?? 0) + Math.sin(ang) * standR, -ROOM_HALF_D + 0.95, ROOM_HALF_D - 0.95);
      if (idx === 1 && def.category === 'furniture') {
        a.behavior = 'reno_hammer';
        a.tools.hammer.visible = true;
      } else if (idx === 0) {
        a.behavior = 'reno_plank';
        a.tools.plank.visible = true;
      } else if (idx === 2) {
        a.behavior = 'trot';
      } else {
        a.behavior = 'reno_watch';
        a.partnerIdx = 0;
      }
      a.timer = 1.9;
    });
  }

  private triggerWallAdmire(): void {
    this.agents.forEach((a, idx) => {
      a.onFurnitureId = null;
      a.targetY = 0;
      a.behavior = 'reno_admire';
      a.headTiltTarget = -0.4;
      a.targetX = -2.2 + idx * 1.45;
      a.targetZ = -1.1 + (idx % 2) * 0.65;
      a.partnerIdx = (idx + 1) % 4;
      a.celebrateTimer = 1.9 + idx * 0.18;
    });
  }

  private assignPostItemInteractions(itemId: string): void {
    this.hideAllMouseTools();
    const [m0, m1, m2, m3] = this.agents;

    if (itemId === 'rare_fireplace') {
      // Mice cozy up in front of the warm glowing marble fireplace!
      if (m3) {
        m3.behavior = 'sit';
        m3.onFurnitureId = null;
        m3.targetX = -3.85;
        m3.targetZ = 2.75;
        m3.targetY = 0;
        m3.celebrateTimer = 0;
        m3.timer = 6.5;
      }
      if (m0) {
        m0.behavior = 'reno_admire';
        m0.targetX = -3.55;
        m0.targetZ = 1.95;
        m0.headTiltTarget = -0.18;
        m0.timer = 5.5;
      }
      [m1, m2].forEach((m, i) => {
        if (!m) return;
        m.behavior = 'celebrate';
        m.celebrateTimer = 2.1 + i * 0.22;
      });
      return;
    }

    if (itemId === 'rare_fountain') {
      // Foodie rushes right to the golden cheese fountain while friends marvel!
      if (m1) {
        m1.behavior = 'eat';
        m1.onFurnitureId = null;
        m1.targetX = 2.8;
        m1.targetZ = 2.85;
        m1.targetY = 0;
        m1.celebrateTimer = 0;
        m1.timer = 6.5;
      }
      [m0, m2, m3].forEach((m, i) => {
        if (!m) return;
        m.behavior = i === 1 ? 'celebrate' : 'reno_admire';
        m.headTiltTarget = -0.22;
        m.celebrateTimer = 2.2 + i * 0.2;
      });
      return;
    }

    const def = HOUSE_ITEMS.find((i) => i.id === itemId);
    if (!def) {
      this.celebrateAllMice();
      return;
    }

    if (itemId === 'bed') {
      // Cuddly hops right up onto the mattress to sleep!
      if (m3) {
        m3.behavior = 'sleep';
        m3.onFurnitureId = 'bed';
        m3.targetX = 2.75;
        m3.targetZ = -1.78;
        m3.targetY = 0.7;
        m3.celebrateTimer = 0;
        m3.timer = 7.0;
      }
      [m0, m1, m2].forEach((m, i) => {
        if (!m) return;
        m.behavior = 'celebrate';
        m.celebrateTimer = 1.8 + i * 0.25;
      });
    } else if (itemId === 'sofa') {
      // Cuddly & Foodie hop right onto the sofa cushions to sit together!
      if (m3) {
        m3.behavior = 'sit';
        m3.onFurnitureId = 'sofa';
        m3.targetX = -0.62;
        m3.targetZ = -2.35;
        m3.targetY = 0.58;
        m3.celebrateTimer = 0;
        m3.timer = 6.5;
      }
      if (m1) {
        m1.behavior = 'sit';
        m1.onFurnitureId = 'sofa';
        m1.targetX = 0.28;
        m1.targetZ = -2.35;
        m1.targetY = 0.58;
        m1.celebrateTimer = 0;
        m1.timer = 6.5;
      }
      [m0, m2].forEach((m, i) => {
        if (!m) return;
        m.behavior = 'celebrate';
        m.celebrateTimer = 1.9 + i * 0.2;
      });
    } else if (itemId === 'plant') {
      // Explorer walks right up to sniff the new realistic plant leaves!
      if (m0) {
        m0.behavior = 'sniff_plant';
        m0.onFurnitureId = null;
        m0.targetX = 3.25;
        m0.targetZ = -0.05;
        m0.targetY = 0;
        m0.celebrateTimer = 0;
        m0.timer = 5.5;
      }
      [m1, m2, m3].forEach((m, i) => {
        if (!m) return;
        m.behavior = i === 2 ? 'celebrate' : 'reno_admire';
        m.headTiltTarget = -0.22;
        m.celebrateTimer = 1.8 + i * 0.2;
      });
    } else if (itemId === 'table' || itemId === 'kitchen') {
      if (m1) {
        m1.behavior = 'eat';
        m1.targetX = itemId === 'kitchen' ? -2.65 : -0.1;
        m1.targetZ = itemId === 'kitchen' ? 0.85 : 1.75;
        m1.celebrateTimer = 0;
        m1.timer = 5.5;
      }
      [m0, m2, m3].forEach((m, i) => {
        if (!m) return;
        m.behavior = 'celebrate';
        m.celebrateTimer = 1.8 + i * 0.22;
      });
    } else if (itemId === 'toy') {
      if (m2) {
        m2.behavior = 'play_toy';
        m2.targetX = 1.55;
        m2.targetZ = 1.65;
        m2.celebrateTimer = 0;
        m2.timer = 5.5;
      }
      [m0, m1, m3].forEach((m, i) => {
        if (!m) return;
        m.behavior = 'celebrate';
        m.celebrateTimer = 1.7 + i * 0.2;
      });
    } else if (itemId === 'bookshelf' || itemId === 'cupboard' || itemId === 'storage') {
      if (m0) {
        m0.behavior = 'inspect_shelf';
        m0.targetX = THREE.MathUtils.clamp(def.spotX + 0.9, -ROOM_HALF_W + 0.9, ROOM_HALF_W - 0.9);
        m0.targetZ = THREE.MathUtils.clamp(def.spotZ + 0.8, -ROOM_HALF_D + 0.9, ROOM_HALF_D - 0.9);
        m0.celebrateTimer = 0;
        m0.timer = 5.2;
      }
      [m1, m2, m3].forEach((m, i) => {
        if (!m) return;
        m.behavior = 'celebrate';
        m.celebrateTimer = 1.7 + i * 0.22;
      });
    } else {
      this.celebrateAllMice();
    }
  }

  public triggerCategoryPreviewEffect(_cat: HouseCategory): void {
    this.previewRing.visible = false;
  }

  private celebrateAllMice(): void {
    this.hideAllMouseTools();
    this.agents.forEach((a, idx) => {
      a.celebrateTimer = 1.85 + idx * 0.22;
      a.behavior = 'celebrate';
      a.onFurnitureId = null;
      a.targetY = 0;
      a.partnerIdx = (idx + 1) % this.agents.length;
    });
  }

  private spawnSparkleBurst(origin: THREE.Vector3, count: number): void {
    const colors = [0xffd54a, 0xfff3b0, 0xff9f43, 0x8ef5cb];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.sparkleGeo, mat);
      mesh.position.copy(origin);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 1.5 + Math.random() * 2.2;
      this.scene.add(mesh);
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.0 + Math.random() * 2.6, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.72 + Math.random() * 0.36,
        gravity: 4.5,
        spin: 5.5,
        isDust: false,
      });
    }
  }

  private spawnRenovationParticles(origin: THREE.Vector3, count: number, mode: 'wood' | 'dust'): void {
    const woodColors = [0xd4a36a, 0xae7642, 0xe8c492, 0x8f5d32];
    const dustColors = [0xdfd2be, 0xf0e8da, 0xcabaa4];
    for (let i = 0; i < count; i++) {
      const isChip = mode === 'wood' && i % 2 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isChip
          ? woodColors[i % woodColors.length]
          : dustColors[i % dustColors.length],
        transparent: true,
        opacity: isChip ? 0.95 : 0.62,
      });
      const mesh = new THREE.Mesh(isChip ? this.chipGeo : this.dustGeo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.9,
        origin.y + Math.random() * 0.25,
        origin.z + (Math.random() - 0.5) * 1.4,
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = isChip ? 1.2 + Math.random() * 1.8 : 0.45 + Math.random() * 0.9;
      this.scene.add(mesh);
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(ang) * spd,
          isChip ? 1.6 + Math.random() * 1.9 : 0.55 + Math.random() * 0.9,
          Math.sin(ang) * spd,
        ),
        life: 0,
        maxLife: isChip ? 0.65 + Math.random() * 0.3 : 0.85 + Math.random() * 0.45,
        gravity: isChip ? 5.2 : 0.35,
        spin: isChip ? 9.0 : 1.5,
        isDust: !isChip,
      });
    }
  }

  private getDayPeriod(t = this.dayTime): DayPeriod {
    if (t < 0.17) return 'sunrise';
    if (t < 0.5) return 'day';
    if (t < 0.68) return 'sunset';
    return 'night';
  }

  private drawWindowSky(t: number, rain: number, animSec: number): void {
    const ctx = this.windowSkyCtx;
    const W = 256;
    const H = 192;

    const lerpRgb = (a: [number, number, number], b: [number, number, number], f: number) => {
      const k = THREE.MathUtils.clamp(f, 0, 1);
      return [
        Math.round(a[0] + (b[0] - a[0]) * k),
        Math.round(a[1] + (b[1] - a[1]) * k),
        Math.round(a[2] + (b[2] - a[2]) * k),
      ] as [number, number, number];
    };
    const toCss = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;

    // Keyframe sky palettes: top & bottom horizon colors across the 3-minute day!
    const nightTop: [number, number, number] = [14, 24, 58];
    const nightBot: [number, number, number] = [38, 52, 98];
    const riseTop: [number, number, number] = [88, 128, 198];
    const riseBot: [number, number, number] = [255, 178, 134];
    const dayTop: [number, number, number] = [96, 176, 242];
    const dayBot: [number, number, number] = [214, 240, 255];
    const setTop: [number, number, number] = [74, 84, 152];
    const setBot: [number, number, number] = [255, 146, 86];

    let topC: [number, number, number];
    let botC: [number, number, number];
    let nightAlpha = 0;
    let sunAlpha = 0;
    let sunX = W * 0.5;
    let sunY = H * 0.4;
    let sunColor = '#fff6cf';

    if (t < 0.17) {
      const p = t / 0.17;
      topC = lerpRgb(nightTop, riseTop, p);
      botC = lerpRgb(nightBot, riseBot, p);
      nightAlpha = Math.max(0, 1 - p * 1.45);
      sunAlpha = Math.max(0, (p - 0.15) / 0.85);
      sunX = W * (0.2 + p * 0.18);
      sunY = H * (0.88 - p * 0.34);
      sunColor = '#ffd08a';
    } else if (t < 0.5) {
      const p = (t - 0.17) / 0.33;
      const mid = p < 0.3 ? p / 0.3 : 1;
      topC = lerpRgb(riseTop, dayTop, mid);
      botC = lerpRgb(riseBot, dayBot, mid);
      sunAlpha = 1;
      sunX = W * (0.38 + p * 0.34);
      sunY = H * (0.54 - Math.sin(p * Math.PI) * 0.28);
      sunColor = '#fff8d4';
    } else if (t < 0.68) {
      const p = (t - 0.5) / 0.18;
      topC = lerpRgb(dayTop, setTop, p);
      botC = lerpRgb(dayBot, setBot, p);
      sunAlpha = Math.max(0, 1 - p * 0.85);
      sunX = W * (0.72 + p * 0.14);
      sunY = H * (0.48 + p * 0.44);
      sunColor = '#ffaa5e';
    } else {
      const p = (t - 0.68) / 0.32;
      topC = lerpRgb(setTop, nightTop, Math.min(1, p * 2.1));
      botC = lerpRgb(setBot, nightBot, Math.min(1, p * 2.1));
      nightAlpha = Math.min(1, p * 2.2);
    }

    // Soft cozy rain overcast tint when raining
    if (rain > 0.01) {
      const overcastTop: [number, number, number] = [68, 86, 112];
      const overcastBot: [number, number, number] = [118, 134, 152];
      topC = lerpRgb(topC, overcastTop, rain * 0.68);
      botC = lerpRgb(botC, overcastBot, rain * 0.68);
      sunAlpha *= Math.max(0, 1 - rain * 1.15);
      nightAlpha *= Math.max(0.25, 1 - rain * 0.6);
    }

    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, toCss(topC));
    skyGrad.addColorStop(1, toCss(botC));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Twinkling stars + sculpted crescent moon at night
    if (nightAlpha > 0.04) {
      for (const s of this.skyStars) {
        const tw = 0.45 + 0.55 * Math.sin(animSec * 2.6 + s.phase);
        ctx.fillStyle = `rgba(255, 250, 224, ${nightAlpha * tw})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crescent moon
      const mx = W * 0.72;
      const my = H * 0.28;
      ctx.save();
      ctx.globalAlpha = nightAlpha;
      const glow = ctx.createRadialGradient(mx, my, 8, mx, my, 42);
      glow.addColorStop(0, 'rgba(255, 244, 196, 0.55)');
      glow.addColorStop(1, 'rgba(255, 244, 196, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mx, my, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3be';
      ctx.beginPath();
      ctx.arc(mx, my, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = toCss(topC);
      ctx.beginPath();
      ctx.arc(mx + 8, my - 5, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Glowing sunrise / soft day / golden sunset sun orb + soft halo
    if (sunAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = sunAlpha;
      const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 64);
      halo.addColorStop(0, sunColor);
      halo.addColorStop(0.38, 'rgba(255, 232, 168, 0.52)');
      halo.addColorStop(1, 'rgba(255, 232, 168, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Drifting fluffy clouds (tinted warm at sunset, soft blue-gray when raining)
    const cloudAlpha = Math.max(0.18, (1 - nightAlpha * 0.72) * (0.55 + rain * 0.35));
    const cloudRgb = rain > 0.1
      ? lerpRgb([238, 244, 250], [164, 176, 192], rain * 0.85)
      : t >= 0.48 && t < 0.68
        ? lerpRgb([255, 248, 238], [255, 202, 164], 0.6)
        : [255, 252, 245] as [number, number, number];
    ctx.fillStyle = `rgba(${cloudRgb[0]},${cloudRgb[1]},${cloudRgb[2]},${cloudAlpha})`;
    for (let c = 0; c < 3; c++) {
      const cx = ((animSec * (5 + c * 2.5) + c * 96) % (W + 100)) - 50;
      const cy = 44 + c * 32;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.arc(cx + 18, cy - 6, 16, 0, Math.PI * 2);
      ctx.arc(cx + 34, cy + 2, 15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gentle distant rolling hill silhouette at bottom of window
    const hillColor = lerpRgb([96, 134, 92], [22, 30, 48], nightAlpha * 0.85);
    ctx.fillStyle = toCss(rain > 0.1 ? lerpRgb(hillColor, [52, 68, 72], rain * 0.5) : hillColor);
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.quadraticCurveTo(W * 0.28, H - 46, W * 0.58, H - 24);
    ctx.quadraticCurveTo(W * 0.82, H - 44, W, H - 22);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Soft slanted rain streaks visible through the window glass
    if (rain > 0.06) {
      ctx.strokeStyle = `rgba(218, 234, 255, ${rain * 0.72})`;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let i = 0; i < 36; i++) {
        const rx = ((i * 31 + animSec * 52) % (W + 40)) - 20;
        const ry = ((i * 43 + animSec * 220) % (H + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 7, ry + 18);
        ctx.stroke();
      }
    }

    this.windowSkyTex.needsUpdate = true;
  }

  private updateAtmosphereLighting(): void {
    const lv = this.currentLightLv;
    const t = this.dayTime;
    const r = this.rainAmount;

    // Smooth weights across the 3-minute day/night arc
    const isDay = t >= 0.12 && t <= 0.62 ? Math.sin(((t - 0.12) / 0.5) * Math.PI) : 0;
    const isSunrise = t < 0.2 ? Math.sin((t / 0.2) * Math.PI) : 0;
    const isSunset = t >= 0.48 && t <= 0.72 ? Math.sin(((t - 0.48) / 0.24) * Math.PI) : 0;
    const isNight = Math.max(0, 1 - Math.min(1, isDay * 1.15 + isSunrise * 0.9 + isSunset * 0.9));

    const baseHemi = [0.44, 0.68, 0.84, 1.0][lv];
    const baseKey = [0.68, 1.08, 1.4, 1.65][lv];

    // Sky/sun ambient color shifts naturally across sunrise -> soft day -> sunset -> moonlight!
    this.tmpColorA.setHex(0x8fa4d8).multiplyScalar(isNight);
    this.tmpColorB.setHex(0xfff4df).multiplyScalar(isDay);
    this.tmpColorA.add(this.tmpColorB);
    this.tmpColorB.setHex(0xffc9a6).multiplyScalar(isSunrise * 0.8 + isSunset);
    this.tmpColorA.add(this.tmpColorB);
    if (r > 0.01) {
      this.tmpColorB.setHex(0x9cb0c8);
      this.tmpColorA.lerp(this.tmpColorB, r * 0.55);
    }
    this.hemiLight.color.copy(this.tmpColorA);
    this.hemiLight.intensity = baseHemi * (0.68 + isDay * 0.44 + (isSunrise + isSunset) * 0.2 - r * 0.12);

    // Key directional sunlight color & angle tint
    this.tmpColorA.setHex(0x9bb2e8).multiplyScalar(isNight);
    this.tmpColorB.setHex(0xfff1d4).multiplyScalar(isDay);
    this.tmpColorA.add(this.tmpColorB);
    this.tmpColorB.setHex(0xffb470).multiplyScalar(isSunrise * 0.75 + isSunset);
    this.tmpColorA.add(this.tmpColorB);
    this.keyLight.color.copy(this.tmpColorA);
    this.keyLight.intensity = baseKey * (0.58 + isDay * 0.56 + (isSunrise + isSunset) * 0.34 - r * 0.24);

    // Interior warm lights gently shine brighter at night and on cozy rainy afternoons!
    const cozyGlow = 0.85 + isNight * 0.72 + r * 0.35;
    this.fillLight.intensity = (this.rareLightingActive ? 0.68 : [0.22, 0.36, 0.48, 0.6][lv]) * (0.8 + isDay * 0.25);
    this.rimLight.intensity = this.rareLightingActive ? 0.68 : [0.22, 0.36, 0.46, 0.56][lv];
    this.chandelierLight.intensity = (this.rareLightingActive ? 2.45 : [0.0, 0.55, 1.15, 1.95][lv]) * cozyGlow;
    this.lampPointLight.intensity = (this.currentOwnedLamp ? 1.65 : [0.7, 0.85, 1.0, 1.15][lv]) * cozyGlow;

    // Soft glowing sunbeam shaft on floor during sunny day / sunrise / sunset (dims during night & rain)
    const beamAmt = Math.max(isDay * 0.11, isSunrise * 0.13, isSunset * 0.15) * (1 - r * 0.9);
    this.sunbeamMat.opacity = beamAmt;
    if (isSunset > 0.25) {
      this.sunbeamMat.color.setHex(0xffb26b);
    } else if (isSunrise > 0.25) {
      this.sunbeamMat.color.setHex(0xffd2a6);
    } else {
      this.sunbeamMat.color.setHex(0xfff1c4);
    }

    // Subtle warm/cool background harmony matching time of day
    this.tmpColorA.setHex(0x16121f).multiplyScalar(isNight);
    this.tmpColorB.setHex(0x2e231c).multiplyScalar(isDay);
    this.tmpColorA.add(this.tmpColorB);
    this.tmpColorB.setHex(0x2c1d18).multiplyScalar(Math.min(1, isSunrise + isSunset));
    this.tmpColorA.add(this.tmpColorB);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.tmpColorA);
    } else {
      this.scene.background = this.tmpColorA.clone();
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.tmpColorA);
    }
    // Glow outer terrarium fairy bulbs & corner brass lanterns warmer at dusk/night & rain!
    if (this.terrariumBulbMat) {
      this.terrariumBulbMat.emissiveIntensity = 0.48 + isNight * 1.65 + isSunset * 0.72 + r * 0.45;
    }
    if (this.terrariumGlassMat) {
      this.terrariumGlassMat.opacity = 0.075 + isDay * 0.03 + isNight * 0.025;
    }
    this.renderer.toneMappingExposure = 0.98 + isDay * 0.14 + lv * 0.04 - r * 0.05;
  }

  private mapReactionToBehavior(reaction: DialogueReaction): HomeBehavior {
    switch (reaction) {
      case 'curious':
        return 'tap_question';
      case 'wave':
        return 'tap_wave';
      case 'happy':
        return 'tap_happy';
      case 'glance':
        return 'tap_look_friends';
      case 'shy':
        return 'tap_shy';
      case 'smirk':
        return 'tap_smirk';
    }
  }

  private triggerMouseTapReaction(idx: number): void {
    const a = this.agents[idx];
    if (!a) return;
    // Don't interrupt active construction work
    if (this.renovation && this.renovation.phase === 'work') return;

    const mouseId = a.id as DialogueMouseId;
    const isFirstTap = !this.tappedThisVisit.has(mouseId);
    this.tappedThisVisit.add(mouseId);

    const dialogue = selectMouseDialogue({
      mouseId,
      roomStage: this.currentRoomStage,
      isRaining: this.rainAmount > 0.25,
      isFirstTapThisVisit: isFirstTap,
    });

    const readingSec = Math.max(4.0, Math.min(6.8, 2.2 + dialogue.text.length * 0.115));
    const totalSec = dialogue.isRare ? readingSec + 1.0 : readingSec;

    a.tapCycle = (a.tapCycle + 1) % 6;
    a.targetX = a.x;
    a.targetZ = a.z;
    a.tapReactionTimer = Math.min(3.8, totalSec * 0.72);
    a.earTwitchTimer = 0.12; // Immediate lively ear twitch on every tap!
    a.celebrateTimer = 0;
    a.behavior = this.mapReactionToBehavior(dialogue.reaction);
    if (a.behavior === 'tap_look_friends') {
      a.partnerIdx = (idx + 1 + Math.floor(Math.random() * 3)) % this.agents.length;
    }

    if (dialogue.isRare) {
      // Celebratory golden sparkle burst for discovering a rare line!
      this.spawnSparkleBurst(new THREE.Vector3(a.x, a.y + 1.05, a.z), 20);
    } else if (dialogue.reaction === 'happy') {
      this.spawnSparkleBurst(new THREE.Vector3(a.x, a.y + 0.95, a.z), 8);
    }

    this.spawnSpeechBubble(idx, dialogue, totalSec);
  }

  private wrapJapaneseLines(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
  ): string[] {
    const clean = text.trim();
    if (ctx.measureText(clean).width <= maxWidth) return [clean];

    const lines: string[] = [];
    let current = '';
    const chars = Array.from(clean);
    const noStartChars = new Set(['、', '。', '！', '？', '」', '』', '）', '…', '・', 'ー', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'ゃ', 'ゅ', 'ょ', 'っ']);

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === ' ' || ch === '　') {
        const testWithSpace = current + ' ';
        if (current.length > 0 && ctx.measureText(testWithSpace).width > maxWidth) {
          lines.push(current.trim());
          current = '';
        } else {
          current = testWithSpace;
        }
        continue;
      }

      const test = current + ch;
      if (current.length > 0 && ctx.measureText(test).width > maxWidth) {
        if (noStartChars.has(ch)) {
          // Keep punctuation attached cleanly if possible
          lines.push(test.trim());
          current = '';
        } else {
          // Prefer breaking after last punctuation or space in current line
          const breakIdx = Math.max(current.lastIndexOf('、'), current.lastIndexOf('。'), current.lastIndexOf(' '));
          if (breakIdx >= Math.floor(current.length * 0.45)) {
            lines.push(current.slice(0, breakIdx + 1).trim());
            current = current.slice(breakIdx + 1).trimStart() + ch;
          } else {
            lines.push(current.trim());
            current = ch;
          }
        }
      } else {
        current = test;
      }
    }
    if (current.trim().length > 0) lines.push(current.trim());
    return lines.slice(0, 3);
  }

  private drawFourPointStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    outerR: number,
    innerR: number,
    color: string,
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private spawnSpeechBubble(
    agentIdx: number,
    dialogue: DialogueSelection,
    durationSec: number,
  ): void {
    // Clear ALL existing bubbles so tapping another mouse never causes overlapping text!
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      this.roomRoot.remove(b.sprite);
      const m = b.sprite.material as THREE.SpriteMaterial;
      m.map?.dispose();
      m.dispose();
      this.bubbles.splice(i, 1);
    }

    const { text, symbol, mouseName, isRare } = dialogue;
    const accent = isRare
      ? '#d48d00'
      : symbol === '♥'
        ? '#df526d'
        : symbol === '?'
          ? '#356ec0'
          : symbol === '!'
            ? '#d96e1c'
            : '#c98a12';

    const c = document.createElement('canvas');
    c.width = isRare ? 900 : 860;
    c.height = isRare ? 410 : 380;
    const ctx = c.getContext('2d')!;
    const W = c.width;
    const H = c.height;

    const padX = 28;
    const boxY = isRare ? 42 : 24;
    const boxW = W - padX * 2;
    const boxH = H - boxY - 62;
    const r = 48;

    const traceBubble = () => {
      const tailCx = W / 2;
      ctx.beginPath();
      ctx.moveTo(padX + r, boxY);
      ctx.lineTo(padX + boxW - r, boxY);
      ctx.quadraticCurveTo(padX + boxW, boxY, padX + boxW, boxY + r);
      ctx.lineTo(padX + boxW, boxY + boxH - r);
      ctx.quadraticCurveTo(padX + boxW, boxY + boxH, padX + boxW - r, boxY + boxH);
      ctx.lineTo(tailCx + 38, boxY + boxH);
      ctx.lineTo(tailCx, boxY + boxH + 46);
      ctx.lineTo(tailCx - 38, boxY + boxH);
      ctx.lineTo(padX + r, boxY + boxH);
      ctx.quadraticCurveTo(padX, boxY + boxH, padX, boxY + boxH - r);
      ctx.lineTo(padX, boxY + r);
      ctx.quadraticCurveTo(padX, boxY, padX + r, boxY);
      ctx.closePath();
    };

    ctx.save();
    // Outer drop shadow (warm golden halo for rare!)
    ctx.shadowColor = isRare ? 'rgba(255, 196, 48, 0.65)' : 'rgba(22, 12, 4, 0.36)';
    ctx.shadowBlur = isRare ? 26 : 18;
    ctx.shadowOffsetY = isRare ? 6 : 7;

    if (isRare) {
      const bg = ctx.createLinearGradient(padX, boxY, padX + boxW, boxY + boxH);
      bg.addColorStop(0, '#fffdf0');
      bg.addColorStop(0.5, '#fff5cc');
      bg.addColorStop(1, '#ffe9a8');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = 'rgba(255, 251, 244, 0.99)';
    }
    traceBubble();
    ctx.fill();

    // Main outer stroke
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = isRare ? '#f0a60a' : accent;
    ctx.lineWidth = isRare ? 12 : 10;
    traceBubble();
    ctx.stroke();

    // Inner gleaming hairline border for RARE bubbles!
    if (isRare) {
      const ip = 15;
      const ir = 36;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(padX + ip, boxY + ip, boxW - ip * 2, boxH - ip * 2, ir);
      ctx.stroke();
    }

    // Speaker header row (compact symbol badge + mouse name)
    const headerY = boxY + 46;
    const badgeX = padX + 54;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(badgeX, headerY, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf8';
    ctx.font = 'bold 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isRare ? '★' : symbol, badgeX, headerY + 2);

    ctx.fillStyle = isRare ? '#8f5800' : accent;
    ctx.font = '900 30px "Zen Kaku Gothic New", "Hiragino Maru Gothic ProN", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(mouseName, badgeX + 40, headerY + 1);

    // Subtle special RARE tag floating cleanly on top-right border
    if (isRare) {
      const tagW = 192;
      const tagH = 48;
      const tagX = padX + boxW - tagW - 32;
      const tagY = boxY - 24;
      ctx.fillStyle = '#e69800';
      ctx.strokeStyle = '#fff9d6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(tagX, tagY, tagW, tagH, 24);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffef2';
      ctx.font = '800 26px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★ RARE', tagX + tagW / 2, tagY + tagH / 2 + 1);

      // Corner sparkle stars
      this.drawFourPointStar(ctx, padX + 36, boxY + 4, 22, 7, '#ffd54a');
      this.drawFourPointStar(ctx, padX + boxW - 14, boxY + boxH - 22, 18, 6, '#ffd54a');
      this.drawFourPointStar(ctx, padX + 20, boxY + boxH - 18, 15, 5, '#ffbb1f');
    }

    // Crisp, readable 1–3 line wrapped dialogue text
    const textLeft = padX + 42;
    const textMaxW = boxW - 84;
    const textTop = boxY + 86;
    const textAreaH = boxH - 108;

    let fontSize = 46;
    ctx.font = `900 ${fontSize}px "Zen Kaku Gothic New", "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`;
    let lines = this.wrapJapaneseLines(ctx, text, textMaxW);
    if (lines.length >= 3) {
      fontSize = 39;
      ctx.font = `900 ${fontSize}px "Zen Kaku Gothic New", "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`;
      lines = this.wrapJapaneseLines(ctx, text, textMaxW);
    }

    const lineH = fontSize * 1.32;
    const totalTextH = lines.length * lineH;
    let curY = textTop + (textAreaH - totalTextH) / 2 + lineH / 2;

    ctx.fillStyle = isRare ? '#3c2404' : '#2e1d10';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const ln of lines) {
      ctx.fillText(ln, textLeft, curY, textMaxW);
      curY += lineH;
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 12;

    const aspect = c.width / c.height;
    const baseWidth = isRare ? 6.15 : 5.75;
    const a = this.agents[agentIdx];
    sprite.position.set(a.x, a.y + 2.38, a.z);
    sprite.scale.set(0.35 * aspect, 0.35, 1);
    this.roomRoot.add(sprite);
    this.bubbles.push({
      sprite,
      agentIdx,
      life: 0,
      maxLife: durationSec,
      isRare,
      aspect,
      baseWidth,
    });
  }

  private spawnSleepZ(x: number, y: number, z: number): void {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.font = 'bold 44px sans-serif';
    ctx.fillStyle = '#ffe99c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Z', 32, 34);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y + 1.05, z);
    sprite.scale.setScalar(0.36);
    this.roomRoot.add(sprite);
    this.zzzSprites.push({ sprite, velY: 0.65, life: 0 });
  }

  private isActivityBusy(behavior: HomeBehavior, excludeIdx: number): boolean {
    return this.agents.some((other, i) => i !== excludeIdx && other.behavior === behavior);
  }

  private pickZonePoint(personality: HomeMouseAgent['personality']): { x: number; z: number } {
    const r = Math.random();
    // 80% stay inside their favorite room quadrant so all 4 stay nicely scattered;
    // 20% take a curious trip across the room for natural variety!
    if (r < 0.8) {
      if (personality === 'explorer') {
        return { x: -4.2 + Math.random() * 3.0, z: -3.0 + Math.random() * 2.8 };
      }
      if (personality === 'foodie') {
        return { x: -3.6 + Math.random() * 3.4, z: 0.2 + Math.random() * 2.8 };
      }
      if (personality === 'playful') {
        return { x: 0.6 + Math.random() * 3.6, z: 0.3 + Math.random() * 2.7 };
      }
      // cuddly
      return { x: 1.2 + Math.random() * 3.0, z: -3.0 + Math.random() * 2.6 };
    }
    return {
      x: (Math.random() * 2 - 1) * (ROOM_HALF_W - 1.35),
      z: (Math.random() * 2 - 1) * (ROOM_HALF_D - 1.2),
    };
  }

  private chooseNextBehavior(agent: HomeMouseAgent, idx: number): void {
    const owned = this.prevProgress?.ownedItems ?? {};
    const roll = Math.random();
    agent.onFurnitureId = null;
    agent.targetY = 0;

    // Each mouse has a rich, non-overlapping personality repertoire!
    // Social gatherings are now rare (<= 10%) so the 4 mice don't clump together.
    if (agent.personality === 'explorer') {
      // マックス (gray): patrols walls, checks shelf/cupboard, sniffs plant, scans around!
      if (owned.bookshelf && !this.isActivityBusy('inspect_shelf', idx) && roll < 0.28) {
        agent.behavior = 'inspect_shelf';
        agent.targetX = -3.05;
        agent.targetZ = -1.55;
        agent.timer = 4.2 + Math.random() * 2.2;
        return;
      }
      if (owned.plant && !this.isActivityBusy('sniff_plant', idx) && roll < 0.52) {
        agent.behavior = 'sniff_plant';
        agent.targetX = 3.25;
        agent.targetZ = -0.05;
        agent.timer = 3.8 + Math.random() * 2.0;
        return;
      }
      if (roll < 0.78) {
        // Patrol along the back or side walls inspecting window, clock, frame!
        agent.behavior = 'patrol_wall';
        const spot = Math.random();
        if (spot < 0.35) {
          agent.targetX = -3.2 + Math.random() * 1.4;
          agent.targetZ = -2.85;
        } else if (spot < 0.7) {
          agent.targetX = -0.4 + Math.random() * 1.2;
          agent.targetZ = -1.45;
        } else {
          agent.targetX = -3.55;
          agent.targetZ = -0.9 + Math.random() * 2.0;
        }
        agent.timer = 4.0 + Math.random() * 2.4;
        return;
      }
      if (roll < 0.91) {
        agent.behavior = 'look';
        agent.timer = 2.8 + Math.random() * 1.8;
        return;
      }
    } else if (agent.personality === 'foodie') {
      // オリバー (cream): obsessed with the cheese table/stool, kitchen, crumb sniffing & cozy stretches!
      if (!this.isActivityBusy('eat', idx) && roll < 0.44) {
        agent.behavior = 'eat';
        if (owned.kitchen && Math.random() < 0.42) {
          agent.targetX = -2.65;
          agent.targetZ = 0.85 + (Math.random() - 0.5) * 0.75;
        } else if (owned.table) {
          const ang = Math.PI * 0.65 + (Math.random() - 0.5) * 1.4;
          agent.targetX = -0.1 + Math.cos(ang) * 1.55;
          agent.targetZ = 0.4 + Math.sin(ang) * 1.45;
        } else {
          // Starter cheese stool is always present from day 1!
          agent.targetX = -0.95 + (Math.random() - 0.5) * 0.4;
          agent.targetZ = 1.0 + (Math.random() - 0.5) * 0.45;
        }
        agent.timer = 4.6 + Math.random() * 2.6;
        return;
      }
      if (roll < 0.72) {
        agent.behavior = 'sniff_floor';
        const pt = this.pickZonePoint('foodie');
        agent.targetX = pt.x;
        agent.targetZ = pt.z;
        agent.timer = 3.8 + Math.random() * 2.2;
        return;
      }
      if (roll < 0.9) {
        agent.behavior = 'stretch';
        agent.timer = 2.8 + Math.random() * 1.8;
        return;
      }
    } else if (agent.personality === 'playful') {
      // レオ (brown): high-energy zoomies, toy play, spinning pounces!
      if (owned.toy && !this.isActivityBusy('play_toy', idx) && roll < 0.4) {
        agent.behavior = 'play_toy';
        agent.targetX = 1.65 + (Math.random() - 0.5) * 0.85;
        agent.targetZ = 1.65 + (Math.random() - 0.5) * 0.75;
        agent.timer = 3.8 + Math.random() * 2.2;
        return;
      }
      if (roll < 0.7) {
        agent.behavior = 'zoomie';
        const pt = this.pickZonePoint('playful');
        agent.targetX = pt.x;
        agent.targetZ = pt.z;
        agent.timer = 2.8 + Math.random() * 1.8;
        return;
      }
      if (roll < 0.9) {
        agent.behavior = 'spin_play';
        agent.timer = 2.4 + Math.random() * 1.5;
        return;
      }
    } else {
      // ミリー (white / cuddly): naps in bed or starter nest, lounges on sofa, dainty grooming!
      if (!this.isActivityBusy('sleep', idx) && roll < 0.4) {
        agent.behavior = 'sleep';
        if (owned.bed) {
          agent.onFurnitureId = 'bed';
          agent.targetX = 2.75 + (Math.random() - 0.5) * 0.35;
          agent.targetZ = -1.78 + (Math.random() - 0.5) * 0.4;
          agent.targetY = 0.7;
        } else {
          // Cozy straw nest exists from day 1!
          agent.targetX = 3.05;
          agent.targetZ = -1.78;
          agent.targetY = 0.14;
        }
        agent.timer = 6.2 + Math.random() * 3.5;
        return;
      }
      if (owned.sofa && !this.isActivityBusy('sit', idx) && roll < 0.64) {
        agent.behavior = 'sit';
        agent.onFurnitureId = 'sofa';
        agent.targetX = -0.2 + (Math.random() - 0.5) * 0.85;
        agent.targetZ = -2.35;
        agent.targetY = 0.58;
        agent.timer = 5.0 + Math.random() * 2.8;
        return;
      }
      if (roll < 0.82) {
        agent.behavior = 'groom';
        const pt = this.pickZonePoint('cuddly');
        agent.targetX = pt.x;
        agent.targetZ = pt.z;
        agent.timer = 3.6 + Math.random() * 2.0;
        return;
      }
      if (roll < 0.92) {
        agent.behavior = 'nap_floor';
        agent.targetX = 0.8 + Math.random() * 1.4;
        agent.targetZ = -1.35 + Math.random() * 0.8;
        agent.timer = 4.2 + Math.random() * 2.0;
        return;
      }
    }

    // Rare friendly moment: greet ONE companion mouse (only if no one else is already doing social!)
    if (!this.isActivityBusy('social', idx) && Math.random() < 0.55) {
      let partner = Math.floor(Math.random() * this.agents.length);
      if (partner === idx) partner = (idx + 1) % this.agents.length;
      agent.partnerIdx = partner;
      agent.behavior = 'social';
      agent.timer = 3.0 + Math.random() * 1.6;
      return;
    }

    // Otherwise wander cheerfully inside own favorite quadrant
    const pt = this.pickZonePoint(agent.personality);
    agent.behavior = agent.personality === 'playful' ? 'trot' : 'walk';
    agent.targetX = pt.x;
    agent.targetZ = pt.z;
    agent.timer = 3.2 + Math.random() * 2.2;
  }

  private clampAndAvoidFurniture(agent: HomeMouseAgent, idx: number): void {
    const padX = ROOM_HALF_W - 0.85;
    const padZ = ROOM_HALF_D - 0.85;
    agent.x = THREE.MathUtils.clamp(agent.x, -padX, padX);
    agent.z = THREE.MathUtils.clamp(agent.z, -padZ, padZ);

    const owned = this.prevProgress?.ownedItems ?? {};
    for (const item of HOUSE_ITEMS) {
      if (item.category !== 'furniture' || !owned[item.id]) continue;
      // Allow mouse to rest ON TOP of its assigned furniture!
      if (agent.onFurnitureId === item.id) continue;
      const dx = agent.x - item.spotX;
      const dz = agent.z - item.spotZ;
      const dist = Math.hypot(dx, dz);
      const minDist = item.radius + 0.42;
      if (dist > 0.001 && dist < minDist) {
        agent.x = item.spotX + (dx / dist) * minDist;
        agent.z = item.spotZ + (dz / dist) * minDist;
      }
    }

    // Soft personal-space separation so mice naturally scatter instead of stacking on each other!
    if (agent.onFurnitureId === null && agent.behavior !== 'social' && !agent.behavior.startsWith('reno_')) {
      for (let j = 0; j < this.agents.length; j++) {
        if (j === idx) continue;
        const other = this.agents[j];
        if (other.onFurnitureId !== null) continue;
        const dx = agent.x - other.x;
        const dz = agent.z - other.z;
        const dist = Math.hypot(dx, dz);
        const minSpace = 1.48;
        if (dist > 0.001 && dist < minSpace) {
          const push = (minSpace - dist) * 0.25;
          agent.x += (dx / dist) * push;
          agent.z += (dz / dist) * push;
        }
      }
      agent.x = THREE.MathUtils.clamp(agent.x, -padX, padX);
      agent.z = THREE.MathUtils.clamp(agent.z, -padZ, padZ);
    }
  }

  private updateSimulation(dt: number): void {
    this.clock += dt;

    // Advance 3-minute day/night cycle & gentle periodic rain showers
    this.dayTime = (this.dayTime + dt / DAY_CYCLE_SECONDS) % 1;
    this.weatherClock += dt;
    const wPhase = this.weatherClock % 90;
    const targetRain = wPhase > 58 && wPhase < 86 ? 1 : 0;
    this.rainAmount = THREE.MathUtils.damp(this.rainAmount, targetRain, 1.2, dt);

    // Throttle live window sky canvas redraw & atmosphere lighting to ~12 fps for smooth mobile perf
    this.windowRedrawTimer += dt;
    if (this.windowRedrawTimer >= 0.08) {
      this.windowRedrawTimer = 0;
      this.drawWindowSky(this.dayTime, this.rainAmount, this.clock);
      this.updateAtmosphereLighting();
    }

    // Smoothly glide camera & lookAt target when dock expands/collapses or window resizes
    this.camera.position.lerp(this.camGoalPos, 1 - Math.exp(-7.5 * dt));
    this.camCurLook.lerp(this.camGoalLook, 1 - Math.exp(-7.5 * dt));
    this.camera.lookAt(this.camCurLook);

    if (this.candleGroup.visible) {
      this.candleFlame.scale.setScalar(0.92 + Math.sin(this.clock * 14) * 0.14);
    }
    if (this.itemGroups.get('clock')?.visible) {
      this.clockMinuteHand.rotation.z = -this.clock * 0.35;
      this.clockHourHand.rotation.z = -1.1 - this.clock * 0.03;
      this.clockPendulum.rotation.z = Math.sin(this.clock * 3.14) * 0.25;
    }
    if (this.itemGroups.get('plant')?.visible) {
      this.plantRig.update(this.clock);
    }
    if (this.itemGroups.get('toy')?.visible) {
      this.toyBall.position.y = 0.24 + Math.abs(Math.sin(this.clock * 2.4)) * 0.09;
    }
    if (this.previewRing.visible) {
      this.previewRingMat.opacity = 0.48 + Math.sin(this.clock * 5.0) * 0.32;
    }

    // VIP RARE: Animate celestial chandelier, floating star charms & rising golden stardust
    if (this.rareAuroraGroup.visible) {
      this.rareAuroraChandelier.rotation.y = this.clock * 0.14;
      for (const s of this.rareAuroraStars) {
        s.obj.position.y = s.baseY + Math.sin(this.clock * 1.45 + s.phase) * 0.08;
        s.obj.rotation.y = Math.sin(this.clock * 0.6 + s.phase) * 0.45;
      }
      const sdAttr = this.rareStardustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const sdArr = sdAttr.array as Float32Array;
      for (let i = 0; i < sdAttr.count; i++) {
        sdArr[i * 3 + 1] += dt * (0.14 + (i % 4) * 0.03);
        sdArr[i * 3] += Math.sin(this.clock * 0.7 + i) * dt * 0.04;
        if (sdArr[i * 3 + 1] > WALL_H - 0.15) sdArr[i * 3 + 1] = 0.35;
      }
      sdAttr.needsUpdate = true;
    }

    // VIP RARE: Animate live crackling fireplace flames & dynamic warm hearth light
    if (this.rareFireplaceGroup.visible) {
      this.rareFireFlames.forEach((f, idx) => {
        const flicker = Math.sin(this.clock * (13 + idx * 2.7) + idx) * 0.14;
        f.scale.set(1 + flicker * 0.45, 0.92 + Math.abs(flicker) * 1.45, 1 + flicker * 0.45);
        f.rotation.z = Math.sin(this.clock * (9 + idx) + idx * 1.7) * 0.12;
      });
      if (this.rareFireplaceLight) {
        this.rareFireplaceLight.intensity = 1.65 + Math.sin(this.clock * 11.3) * 0.25 + Math.cos(this.clock * 17.9) * 0.15;
      }
    }

    // VIP RARE: Animate 3-tier golden cheese fountain crown, cascading streams & fondue sparkles
    if (this.rareFountainGroup.visible) {
      this.rareFountainCrown.rotation.y = this.clock * 0.75;
      this.rareFountainCrown.position.y = 1.72 + Math.sin(this.clock * 2.2) * 0.03;
      this.rareFountainStreams.forEach((st, idx) => {
        const p = 0.92 + Math.sin(this.clock * 5.2 + idx * 1.1) * 0.1;
        st.scale.set(p, 1, p);
      });
      this.rareFountainBubbles.forEach((b) => {
        const cyc = (this.clock * b.speed + b.phase) % 1;
        const ang = b.baseAngle + this.clock * 0.4;
        b.mesh.position.set(
          Math.cos(ang) * (b.radius * (1 - cyc * 0.2)),
          0.74 + cyc * 1.28,
          Math.sin(ang) * (b.radius * (1 - cyc * 0.2)),
        );
        b.mesh.scale.setScalar(Math.sin(cyc * Math.PI) * 1.05);
      });
    }

    // Gentle ambient floating dust drift
    const dAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const dArr = dAttr.array as Float32Array;
    for (let i = 0; i < dAttr.count; i++) {
      dArr[i * 3 + 1] += Math.sin(this.clock * 0.55 + i) * dt * 0.08;
      if (dArr[i * 3 + 1] > WALL_H - 0.3) dArr[i * 3 + 1] = 0.6;
    }
    dAttr.needsUpdate = true;

    // Advance active renovation/assembly sequence (floor, wall, furniture, lighting)
    if (this.renovation) {
      const r = this.renovation;
      r.elapsed += dt;
      r.dustTimer += dt;
      const norm = Math.min(1, r.elapsed / r.duration);

      if (r.kind === 'floor') {
        const wipeP = Math.min(1, norm / 0.68);
        const eased = 1 - Math.pow(1 - wipeP, 2.2);
        if (r.oldFloorOverlay) {
          r.oldFloorOverlay.scale.x = Math.max(0.001, 1 - eased);
          r.oldFloorOverlay.visible = wipeP < 0.99;
        }
        const seamX = -ROOM_HALF_W + eased * ROOM_HALF_W * 2;
        if (r.floorSweepBar) {
          r.floorSweepBar.position.x = seamX;
          r.floorSweepBar.visible = wipeP < 0.99;
        }
        // Mice walk smoothly along with the advancing floor seam
        const m0 = this.agents[0];
        const m1 = this.agents[1];
        if (r.phase === 'work' && m0) {
          m0.targetX = THREE.MathUtils.clamp(seamX - 0.65, -ROOM_HALF_W + 1.0, ROOM_HALF_W - 1.2);
          m0.targetZ = 1.15;
        }
        if (r.phase === 'work' && m1) {
          m1.targetX = THREE.MathUtils.clamp(seamX - 0.45, -ROOM_HALF_W + 1.0, ROOM_HALF_W - 1.1);
          m1.targetZ = -0.1;
        }
        if (r.phase === 'work' && r.dustTimer >= 0.14 && wipeP < 0.98) {
          r.dustTimer = 0;
          this.spawnRenovationParticles(new THREE.Vector3(seamX, 0.12, (Math.random() - 0.5) * 3.8), 6, 'wood');
        }
        if (r.phase === 'work' && norm >= 0.68) {
          r.phase = 'finish';
          this.spawnSparkleBurst(new THREE.Vector3(0, 0.4, 0.2), 26);
          this.celebrateAllMice();
        }
      } else if (r.kind === 'wall') {
        const peelP = Math.min(1, norm / 0.68);
        const eased = peelP * peelP * (3 - 2 * peelP);
        if (r.oldWallOverlays) {
          for (const wo of r.oldWallOverlays) {
            wo.pivot.scale.y = Math.max(0.001, 1 - eased);
            wo.pivot.visible = peelP < 0.99;
            // Subtle peel-curl feel as it rolls up
            wo.mesh.rotation.x = Math.sin(peelP * Math.PI) * 0.08;
          }
        }
        if (r.phase === 'work' && r.dustTimer >= 0.16 && peelP < 0.96) {
          r.dustTimer = 0;
          const seamY = WALL_H * eased;
          this.spawnRenovationParticles(
            new THREE.Vector3((Math.random() - 0.5) * 7.2, Math.max(0.3, seamY), -ROOM_HALF_D + 0.35),
            5,
            'dust',
          );
        }
        if (r.phase === 'work' && norm >= 0.68) {
          r.phase = 'finish';
          this.hideAllMouseTools();
          this.spawnSparkleBurst(new THREE.Vector3(0, 2.35, -ROOM_HALF_D + 0.45), 26);
          this.triggerWallAdmire();
        }
      } else if (r.kind === 'furniture' || r.kind === 'decoration') {
        const asmNorm = Math.min(1, norm / 0.58);
        if (r.assemblyParts) {
          for (const part of r.assemblyParts) {
            const localT = THREE.MathUtils.clamp((asmNorm - part.delay) / (1 - part.delay + 0.001), 0, 1);
            const eased = 1 - Math.pow(1 - localT, 3);
            const bounce = Math.sin(localT * Math.PI) * (1 - localT) * 0.14;
            part.obj.position.lerpVectors(
              part.startPos,
              part.restPos,
              Math.min(1.04, eased + bounce * 0.2),
            );
            part.obj.rotation.set(
              THREE.MathUtils.lerp(part.restRot.x + part.rotOffset.x, part.restRot.x, eased),
              THREE.MathUtils.lerp(part.restRot.y + part.rotOffset.y, part.restRot.y, eased),
              THREE.MathUtils.lerp(part.restRot.z + part.rotOffset.z, part.restRot.z, eased),
            );
            const sc = THREE.MathUtils.clamp(0.12 + eased * 0.88 + bounce * 0.28, 0.1, 1.15);
            part.obj.scale.set(
              part.restScale.x * sc,
              part.restScale.y * sc,
              part.restScale.z * sc,
            );
          }
        }
        if (r.phase === 'work' && r.dustTimer >= 0.18 && asmNorm < 0.96 && r.itemId) {
          r.dustTimer = 0;
          const def =
            HOUSE_ITEMS.find((i) => i.id === r.itemId) ??
            RARE_UPGRADES.find((u) => u.id === r.itemId);
          if (def && def.spotX !== undefined && def.spotZ !== undefined) {
            this.spawnRenovationParticles(
              new THREE.Vector3(def.spotX, 0.35 + (def.radius ?? 0.8) * 0.3, def.spotZ),
              4,
              r.kind === 'furniture' ? 'wood' : 'dust',
            );
          }
        }
        if (r.phase === 'work' && norm >= 0.58) {
          r.phase = 'finish';
          if (r.assemblyParts) {
            for (const part of r.assemblyParts) {
              part.obj.position.copy(part.restPos);
              part.obj.rotation.copy(part.restRot);
              part.obj.scale.copy(part.restScale);
            }
          }
          if (r.itemId) {
            const def =
              HOUSE_ITEMS.find((i) => i.id === r.itemId) ??
              RARE_UPGRADES.find((u) => u.id === r.itemId);
            if (def && def.spotX !== undefined && def.spotZ !== undefined) {
              this.spawnSparkleBurst(new THREE.Vector3(def.spotX, 0.95, def.spotZ), 22);
            }
            this.assignPostItemInteractions(r.itemId);
          }
        }
      } else if (r.kind === 'lighting') {
        if (r.phase === 'work' && norm >= 0.55) {
          r.phase = 'finish';
          this.spawnSparkleBurst(new THREE.Vector3(0, 3.6, -0.35), 20);
        }
      }

      if (r.elapsed >= r.duration) {
        this.cleanupRenovationVisuals();
      }
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparkles.splice(i, 1);
      } else {
        sp.vel.y -= dt * sp.gravity;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.rotation.x += dt * sp.spin;
        sp.mesh.rotation.y += dt * (sp.spin * 1.15);
        const r = 1 - sp.life / sp.maxLife;
        const baseOp = sp.isDust ? 0.58 : 1.0;
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = r * baseOp;
        if (sp.isDust) {
          sp.mesh.scale.setScalar(0.6 + (1 - r) * 1.45);
        } else {
          sp.mesh.scale.setScalar(0.5 + r * 0.9);
        }
      }
    }

    for (let i = this.zzzSprites.length - 1; i >= 0; i--) {
      const z = this.zzzSprites[i];
      z.life += dt;
      z.sprite.position.y += z.velY * dt;
      z.sprite.position.x += Math.sin(z.life * 4) * dt * 0.16;
      const mat = z.sprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.max(0, 1 - z.life / 1.6);
      if (z.life >= 1.6) {
        this.roomRoot.remove(z.sprite);
        mat.map?.dispose();
        mat.dispose();
        this.zzzSprites.splice(i, 1);
      }
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life += dt;
      const a = this.agents[b.agentIdx];
      if (a) {
        const popT = Math.min(1, b.life / 0.24);
        const basePop = 0.12 + (1 - Math.pow(1 - popT, 3)) * 0.88 + Math.sin(popT * Math.PI) * 0.1;
        const rarePulse = b.isRare ? 1 + Math.sin(b.life * 6.0) * 0.024 : 1;
        const s = basePop * rarePulse;
        const bob = Math.sin(b.life * 4.0) * 0.045;

        // Compute dynamic visible camera width at mouse depth so bubble NEVER clips off portrait/landscape screens!
        this.tmpProjVec.set(a.x, a.y + 2.38, a.z);
        const distToCam = this.camera.position.distanceTo(this.tmpProjVec);
        const halfVisH = distToCam * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
        const halfVisW = halfVisH * this.camera.aspect;
        const targetW = Math.min(b.baseWidth, halfVisW * 1.82);
        const targetH = targetW / b.aspect;

        b.sprite.scale.set(targetW * s, targetH * s, 1);
        const safeHalfX = Math.max(0.15, halfVisW - targetW * 0.53);
        const bx = THREE.MathUtils.clamp(a.x, -safeHalfX, safeHalfX);
        const by = THREE.MathUtils.clamp(a.y + 2.25 + bob, 2.0, WALL_H - 0.35);
        b.sprite.position.set(bx, by, a.z);
      }
      const mat = b.sprite.material as THREE.SpriteMaterial;
      mat.opacity = b.life > b.maxLife - 0.55 ? Math.max(0, (b.maxLife - b.life) / 0.55) : 1;
      if (b.life >= b.maxLife) {
        this.roomRoot.remove(b.sprite);
        mat.map?.dispose();
        mat.dispose();
        this.bubbles.splice(i, 1);
      }
    }

    // Update all 4 living mice with smooth furniture climbing & expressive life animations
    this.agents.forEach((a, idx) => {
      const isTapState =
        a.behavior === 'tap_question' ||
        a.behavior === 'tap_wave' ||
        a.behavior === 'tap_happy' ||
        a.behavior === 'tap_look_friends' ||
        a.behavior === 'tap_shy' ||
        a.behavior === 'tap_smirk';
      const isRenoState =
        a.behavior === 'reno_plank' ||
        a.behavior === 'reno_hammer' ||
        a.behavior === 'reno_press_wall' ||
        a.behavior === 'reno_pull_wall' ||
        a.behavior === 'reno_roll_wall' ||
        a.behavior === 'reno_watch' ||
        a.behavior === 'reno_admire';

      if (a.tapReactionTimer > 0) {
        a.tapReactionTimer -= dt;
        if (a.tapReactionTimer <= 0) {
          a.headTiltTarget = 0;
          this.chooseNextBehavior(a, idx);
        }
      } else if (a.celebrateTimer > 0) {
        a.celebrateTimer -= dt;
        if (a.behavior !== 'reno_admire') a.behavior = 'celebrate';
        if (a.celebrateTimer <= 0) {
          a.headTiltTarget = 0;
          this.chooseNextBehavior(a, idx);
        }
      } else if (!isRenoState && !isTapState) {
        a.timer -= dt;
        if (a.timer <= 0) this.chooseNextBehavior(a, idx);
      }

      if (a.behavior === 'social') {
        const partner = this.agents[a.partnerIdx];
        if (partner) {
          a.targetX = partner.x + Math.cos(this.clock + idx) * 0.98;
          a.targetZ = partner.z + Math.sin(this.clock + idx) * 0.98;
        }
      }

      if (a.behavior === 'reno_roll_wall') {
        a.targetX = Math.sin(this.clock * 2.2) * 2.4;
        a.targetZ = -ROOM_HALF_D + 1.15;
      }

      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const dist = Math.hypot(dx, dz);
      const isMoving = a.behavior !== 'celebrate' && dist > 0.16;

      if (isMoving) {
        // Distinct personality speed signature so each mouse moves with its own energy!
        const baseSpd =
          a.personality === 'playful'
            ? 2.15
            : a.personality === 'explorer'
              ? 1.75
              : a.personality === 'foodie'
                ? 1.22
                : 1.02;
        const spd =
          a.behavior === 'zoomie' || a.behavior === 'reno_roll_wall'
            ? 2.85
            : a.behavior === 'trot'
              ? Math.max(2.1, baseSpd * 1.25)
              : a.behavior === 'social' || a.behavior === 'reno_plank'
                ? 1.8
                : baseSpd;
        a.x += (dx / dist) * Math.min(dist, spd * dt);
        a.z += (dz / dist) * Math.min(dist, spd * dt);
        a.facingY = Math.atan2(-dx, -dz);
      } else if (a.behavior === 'tap_question') {
        // Faces player first, then glances curiously left and right!
        const camFace = Math.atan2(-(this.camera.position.x - a.x), -(this.camera.position.z - a.z));
        const scan = a.tapReactionTimer < 1.35 ? Math.sin(this.clock * 4.5 + a.phase) * 0.72 : 0;
        a.facingY = THREE.MathUtils.damp(a.facingY, camFace + scan, 8, dt);
      } else if (a.behavior === 'tap_wave' || a.behavior === 'tap_happy' || a.behavior === 'tap_shy' || a.behavior === 'tap_smirk') {
        const camFace = Math.atan2(-(this.camera.position.x - a.x), -(this.camera.position.z - a.z));
        const sway = a.behavior === 'tap_smirk' ? Math.sin(this.clock * 5.2) * 0.22 : a.behavior === 'tap_shy' ? 0.14 : 0;
        a.facingY = THREE.MathUtils.damp(a.facingY, camFace + sway, 10, dt);
      } else if (a.behavior === 'tap_look_friends') {
        const lookFriend = a.tapReactionTimer < 1.3 && a.tapReactionTimer > 0.45;
        const partner = this.agents[a.partnerIdx];
        const goalFace = lookFriend && partner
          ? Math.atan2(-(partner.x - a.x), -(partner.z - a.z))
          : Math.atan2(-(this.camera.position.x - a.x), -(this.camera.position.z - a.z));
        a.facingY = THREE.MathUtils.damp(a.facingY, goalFace, 9, dt);
      } else if (a.behavior === 'spin_play') {
        // Playful dizzy twirl!
        a.facingY += dt * 7.5;
      } else if (a.behavior === 'patrol_wall') {
        // Turns toward the back wall or left wall scanning curiously
        const wallFace = a.x < -2.6 ? -Math.PI * 0.5 + Math.sin(this.clock * 1.9) * 0.5 : Math.sin(this.clock * 1.9 + a.phase) * 0.8;
        a.facingY = THREE.MathUtils.damp(a.facingY, wallFace, 6, dt);
      } else if (a.behavior === 'sniff_floor') {
        // Slow nose-sweeping search for cheese crumbs
        a.facingY += Math.sin(this.clock * 3.8 + a.phase) * dt * 1.9;
      } else if (a.behavior === 'look' || a.behavior === 'inspect_shelf') {
        a.facingY += Math.sin(this.clock * 2.1 + a.phase) * dt * 1.35;
      } else if (a.behavior === 'reno_press_wall' || a.behavior === 'reno_pull_wall' || a.behavior === 'reno_admire') {
        // Face back wall admiringly, occasionally glancing toward a companion!
        const glanceFriend = a.behavior === 'reno_admire' && Math.sin(this.clock * 1.8 + a.phase) > 0.45;
        if (glanceFriend) {
          const partner = this.agents[a.partnerIdx];
          if (partner) a.facingY = THREE.MathUtils.damp(a.facingY, Math.atan2(-(partner.x - a.x), -(partner.z - a.z)), 8, dt);
        } else {
          a.facingY = THREE.MathUtils.damp(a.facingY, 0, 8, dt);
        }
      } else if (a.behavior === 'social' || a.behavior === 'reno_watch') {
        const partner = this.agents[a.partnerIdx];
        if (partner) a.facingY = THREE.MathUtils.damp(a.facingY, Math.atan2(-(partner.x - a.x), -(partner.z - a.z)), 7, dt);
      } else if (a.behavior === 'sit' && a.onFurnitureId === 'sofa') {
        a.facingY = THREE.MathUtils.damp(a.facingY, Math.PI, 8, dt);
      } else if (a.behavior === 'celebrate' && a.celebrateStyle === 'face_friend') {
        const partner = this.agents[a.partnerIdx];
        if (partner) a.facingY = THREE.MathUtils.damp(a.facingY, Math.atan2(-(partner.x - a.x), -(partner.z - a.z)), 8, dt);
      } else if (a.behavior === 'celebrate' && a.celebrateStyle === 'spin_hop') {
        a.facingY += dt * 4.5;
      }

      // Smooth parabolic elevation when hopping onto/off bed or sofa!
      const destY = dist < 0.45 ? a.targetY : 0;
      a.y = THREE.MathUtils.damp(a.y, destY, 9, dt);

      this.clampAndAvoidFurniture(a, idx);

      a.char.x = a.x;
      a.char.z = a.z;
      a.char.y = a.y;
      a.char.speed = isMoving
        ? a.behavior === 'zoomie'
          ? 11.2
          : a.behavior === 'trot'
            ? 8.8
            : a.personality === 'foodie'
              ? 4.4
              : 5.4
        : 0;

      const animState =
        a.behavior === 'celebrate' ? 'celebrate' : isMoving ? 'run' : 'idle';
      a.char.update(dt, animState, ZERO_CHEESE_CFG, 16, a.facingY);

      // Expressive organic secondary motion (tools, wall-work, breathing, sleeping, distinct celebrations!)
      const mc = a.char.modelContainer;
      a.earTwitchTimer -= dt;
      const twitch = a.earTwitchTimer < 0.14 ? Math.sin(this.clock * 48) * 0.06 : 0;
      if (a.earTwitchTimer <= 0) a.earTwitchTimer = 2.4 + Math.random() * 3.0;

      if (a.behavior === 'tap_question') {
        // Curious head tilt + gentle quizzical hop
        mc.position.y = Math.abs(Math.sin(this.clock * 4.2)) * 0.04;
        mc.rotation.z = Math.sin(this.clock * 3.6) * 0.22;
        mc.rotation.x = -0.14;
        mc.scale.set(1, 1.03, 1);
      } else if (a.behavior === 'tap_wave') {
        // Friendly upright waving rock facing the player!
        mc.position.y = 0.08 + Math.abs(Math.sin(this.clock * 9.5)) * 0.14;
        mc.rotation.x = -0.22;
        mc.rotation.z = Math.sin(this.clock * 11.5) * 0.24;
        mc.scale.set(0.98, 1.06, 0.98);
      } else if (a.behavior === 'tap_happy') {
        // Joyful bouncy heart hop!
        mc.position.y = Math.abs(Math.sin(this.clock * 8.6)) * 0.34;
        mc.rotation.z = Math.sin(this.clock * 8.6) * 0.12;
        mc.rotation.x = -0.1;
        mc.scale.set(1.03, 1.05, 1.03);
      } else if (a.behavior === 'tap_look_friends') {
        // Startled little hop looking between player and friend
        mc.position.y = a.tapReactionTimer > 1.75 ? Math.sin((2.15 - a.tapReactionTimer) * 14) * 0.22 : 0.02;
        mc.rotation.x = -0.12;
        mc.rotation.z = twitch;
        mc.scale.set(1, 1.02, 1);
      } else if (a.behavior === 'tap_shy') {
        // Gentle shy head-dip / eye-squint cuddle motion!
        mc.position.y = Math.abs(Math.sin(this.clock * 3.2 + a.phase)) * 0.03;
        mc.rotation.x = 0.16 + Math.sin(this.clock * 2.8) * 0.06;
        mc.rotation.z = Math.sin(this.clock * 2.6) * 0.18;
        mc.scale.set(1.04, 0.94, 1.04);
      } else if (a.behavior === 'tap_smirk') {
        // Cheeky confident tilt + brisk double hop!
        mc.position.y = Math.max(0, Math.sin(this.clock * 10.5)) * 0.18;
        mc.rotation.x = -0.16;
        mc.rotation.z = -0.18 + Math.sin(this.clock * 6.5) * 0.12;
        mc.scale.set(0.99, 1.05, 0.99);
      } else if (a.behavior === 'reno_hammer') {
        // Rhythmic hammering tap on floor seam or furniture!
        const swing = Math.sin(this.clock * 14 + a.phase);
        a.tools.hammer.rotation.x = -0.35 - Math.max(0, swing) * 1.15;
        mc.rotation.x = 0.14 + Math.max(0, swing) * 0.1;
        mc.position.y = Math.abs(swing) * 0.05;
        mc.scale.set(1, 1, 1);
      } else if (a.behavior === 'reno_plank') {
        // Busy proud scurry carrying miniature wooden plank
        mc.position.y = isMoving ? Math.abs(Math.sin(this.clock * 11 + a.phase)) * 0.08 : 0.02;
        mc.rotation.x = 0.06;
        mc.rotation.z = isMoving ? Math.sin(this.clock * 11 + a.phase) * 0.06 : twitch;
        mc.scale.set(1, 1, 1);
      } else if (a.behavior === 'reno_press_wall') {
        // Reaches up pressing new wallpaper smoothly onto the wall
        const press = Math.sin(this.clock * 6.5 + a.phase);
        mc.position.y = 0.08 + Math.max(0, press) * 0.12;
        mc.rotation.x = -0.26;
        mc.rotation.z = Math.sin(this.clock * 3.2) * 0.06;
        mc.scale.set(0.96, 1.07, 0.96);
      } else if (a.behavior === 'reno_pull_wall') {
        // Tugs and hops playfully at the peeling old wallpaper edge
        const tug = Math.sin(this.clock * 8.5 + a.phase);
        mc.position.y = Math.max(0, tug) * 0.16;
        mc.rotation.x = 0.15 + tug * 0.12;
        mc.rotation.z = twitch;
        mc.scale.set(1, 1.04, 1);
      } else if (a.behavior === 'reno_roll_wall') {
        // Zips side-to-side holding mini wallpaper roller up high
        a.tools.roller.rotation.x = -0.3 + Math.sin(this.clock * 10) * 0.25;
        mc.position.y = Math.abs(Math.sin(this.clock * 12)) * 0.06;
        mc.rotation.x = -0.14;
        mc.scale.set(1, 1, 1);
      } else if (a.behavior === 'reno_admire') {
        // Tilts head up proudly gazing at wall/lighting/plant with happy little bounce!
        mc.rotation.x = THREE.MathUtils.damp(mc.rotation.x, a.headTiltTarget, 7, dt);
        mc.position.y = Math.abs(Math.sin(this.clock * 5.2 + a.phase)) * 0.14;
        mc.rotation.z = twitch;
        mc.scale.set(1, 1.02, 1);
      } else if (a.behavior === 'reno_watch') {
        mc.rotation.x = THREE.MathUtils.damp(mc.rotation.x, a.headTiltTarget, 6, dt);
        mc.position.y = Math.abs(Math.sin(this.clock * 3.2 + a.phase)) * 0.03;
        mc.rotation.z = twitch;
        mc.scale.set(1, 1, 1);
      } else if (a.behavior === 'celebrate') {
        // 4 DISTINCT celebration motions so the mice never move in unison!
        if (a.celebrateStyle === 'big_leap') {
          mc.position.y = Math.abs(Math.sin(this.clock * 7.8 + a.phase)) * 0.42;
          mc.scale.set(0.95, 1.08, 0.95);
        } else if (a.celebrateStyle === 'double_bounce') {
          mc.position.y = Math.abs(Math.sin(this.clock * 12.2 + a.phase)) * 0.24;
          mc.rotation.z = Math.sin(this.clock * 12.2) * 0.11;
          mc.scale.set(1.04, 0.97, 1.04);
        } else if (a.celebrateStyle === 'spin_hop') {
          mc.position.y = Math.abs(Math.sin(this.clock * 6.4 + a.phase)) * 0.3;
          mc.scale.set(1, 1.03, 1);
        } else {
          mc.position.y = Math.abs(Math.sin(this.clock * 5.6 + a.phase)) * 0.18;
          mc.rotation.z = Math.sin(this.clock * 7.0) * 0.07;
          mc.scale.set(1, 1, 1);
        }
      } else if ((a.behavior === 'sleep' || a.behavior === 'nap_floor') && !isMoving) {
        mc.position.y = -0.14 + Math.sin(this.clock * 1.9 + a.phase) * 0.02;
        mc.rotation.z = 0.34;
        mc.scale.set(1.05, 0.85, 1.03);
        a.sleepDotTimer += dt;
        if (a.sleepDotTimer > 1.35) {
          a.sleepDotTimer = 0;
          this.spawnSleepZ(a.x, a.y + 0.18, a.z);
        }
      } else if (a.behavior === 'zoomie' && isMoving) {
        // High-energy playful bouncy galloping hops!
        mc.position.y = Math.abs(Math.sin(this.clock * 14.5 + a.phase)) * 0.24;
        mc.rotation.x = 0.16;
        mc.rotation.z = Math.sin(this.clock * 14.5) * 0.09;
        mc.scale.set(0.98, 1.04, 1.02);
      } else if (a.behavior === 'spin_play') {
        // Playful twirling pounce hops!
        mc.position.y = Math.abs(Math.sin(this.clock * 9.2 + a.phase)) * 0.22;
        mc.rotation.x = -0.08;
        mc.scale.set(1.02, 1.04, 1.02);
      } else if (a.behavior === 'patrol_wall') {
        // Alert detective sniffing nose-up posture along walls
        mc.position.y = isMoving ? Math.abs(Math.sin(this.clock * 9 + a.phase)) * 0.06 : Math.abs(Math.sin(this.clock * 3.8)) * 0.04;
        mc.rotation.x = isMoving ? -0.1 : -0.22;
        mc.rotation.z = twitch;
        mc.scale.set(1, 1.03, 1);
      } else if (a.behavior === 'sniff_floor') {
        // Cute nose-down crumb hunting bob
        mc.position.y = 0;
        mc.rotation.x = 0.28 + Math.sin(this.clock * 10 + a.phase) * 0.06;
        mc.rotation.z = Math.sin(this.clock * 6.5) * 0.08;
        mc.scale.set(1.03, 0.96, 1.03);
      } else if (a.behavior === 'stretch') {
        // Satisfied long foodie stretch & cozy sigh!
        const st = Math.sin(this.clock * 2.6 + a.phase);
        mc.position.y = Math.max(0, st) * 0.06;
        mc.rotation.x = -0.18 * Math.max(0, st);
        mc.scale.set(0.96 - st * 0.04, 1 + st * 0.08, 1.06 + st * 0.08);
      } else if (a.behavior === 'sit' && !isMoving) {
        mc.position.y = -0.05 + Math.sin(this.clock * 2.4 + a.phase) * 0.015;
        mc.rotation.z = twitch;
        mc.scale.set(1.02, 0.92, 1.02);
      } else if (a.behavior === 'groom' && !isMoving) {
        mc.position.y = Math.abs(Math.sin(this.clock * 8.5 + a.phase)) * 0.045;
        mc.rotation.x = 0.18 + Math.sin(this.clock * 11 + a.phase) * 0.09;
        mc.rotation.z = twitch;
        mc.scale.set(1, 1, 1);
      } else if ((a.behavior === 'eat' || a.behavior === 'sniff_plant') && !isMoving) {
        mc.position.y = Math.abs(Math.sin(this.clock * 9.5 + a.phase)) * 0.032;
        mc.rotation.x = 0.24 + Math.sin(this.clock * 12 + a.phase) * 0.065;
        mc.scale.set(1, 1, 1);
      } else if ((a.behavior === 'social' || a.behavior === 'play_toy') && !isMoving) {
        mc.position.y = Math.abs(Math.sin(this.clock * 6.8 + a.phase)) * 0.18;
        mc.scale.set(1, 1, 1);
      } else if (a.personality === 'foodie' && isMoving) {
        // Gentle plump side-to-side waddle
        mc.rotation.z = Math.sin(this.clock * 8.5 + a.phase) * 0.08;
        mc.rotation.x = THREE.MathUtils.damp(mc.rotation.x, 0, 7, dt);
        mc.scale.set(1.03, 0.98, 1.02);
      } else {
        mc.rotation.x = THREE.MathUtils.damp(mc.rotation.x, 0, 7, dt);
        mc.rotation.z = twitch;
        mc.scale.set(1, 1 + Math.sin(this.clock * 2.8 + a.phase) * 0.02, 1);
      }
    });
  }

  private loop = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.updateSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.cleanupRenovationVisuals();
    for (const sp of this.sparkles) (sp.mesh.material as THREE.Material).dispose();
    this.sparkles = [];
    for (const b of this.bubbles) {
      const m = b.sprite.material as THREE.SpriteMaterial;
      m.map?.dispose();
      m.dispose();
    }
    this.bubbles = [];
    for (const z of this.zzzSprites) {
      const m = z.sprite.material as THREE.SpriteMaterial;
      m.map?.dispose();
      m.dispose();
    }
    this.zzzSprites = [];
    this.sparkleGeo.dispose();
    this.chipGeo.dispose();
    this.dustGeo.dispose();
    this.envRT?.dispose();
    this.pmrem.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
