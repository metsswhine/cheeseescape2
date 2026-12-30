import * as THREE from 'three';
import { COURSE_CONFIG } from './config';
import type { ObstacleKind } from './types';

export interface CourseObstacle {
  id: string;
  kind: ObstacleKind;
  mesh: THREE.Object3D;
  /** Center position in course local space (Z runs 0 -> -length) */
  baseX: number;
  baseY: number;
  baseZ: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  halfW: number;
  halfH: number;
  halfD: number;
  phaseOffset: number;
  speed: number;
  amplitude: number;
  direction: 1 | -1; // Fan push or conveyor dir
  isSolid: boolean;
  /** Optional sub-parts for procedural animation */
  rotor?: THREE.Object3D;
  pivot?: THREE.Object3D;
  scrollMat?: THREE.MeshStandardMaterial;
  extraParts?: THREE.Object3D[];
  collectedOutbound?: boolean;
  collectedReturn?: boolean;
  statusLabel?: string;
}

export interface ObstacleTickResult {
  bump: boolean;
  springLaunch: boolean;
  inCheeseRiver: boolean;
  onConveyor: 'boost' | 'headwind' | null;
  speedBoost: boolean;
  speedSlowTrap: boolean;
  turboCheese: boolean;
  turboCheesePos?: THREE.Vector3;
  fanForceX: number;
  supportY: number;
  statusTag: string | null;
}

/**
 * Updates dynamic obstacle motion each frame.
 * Return phase makes gimmicks faster, reverses conveyors/fans, and heightens tension.
 */
export function updateObstacles(
  obstacles: CourseObstacle[],
  elapsed: number,
  dt: number,
  isReturn: boolean,
): void {
  const speedMul = isReturn ? 1.48 : 1.0;
  const scrolledConveyorMaps = new Set<THREE.Texture>();
  const scrolledRiverMaps = new Set<THREE.Texture>();
  const scrolledBoostMaps = new Set<THREE.Texture>();

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const t = elapsed * obs.speed * speedMul + obs.phaseOffset;

    switch (obs.kind) {
      case 'tomato': {
        // Rolling tomatoes travel laterally across the counter; faster & wider on return
        const amp = obs.amplitude * (isReturn ? 1.12 : 1.0);
        obs.currentX = obs.baseX + Math.sin(t) * amp;
        obs.mesh.position.x = obs.currentX;
        obs.mesh.rotation.z = -Math.cos(t) * (isReturn ? 4.8 : 3.2);
        obs.mesh.rotation.x += dt * (isReturn ? 2.4 : 0.8);
        break;
      }
      case 'cheeseRoller': {
        // Giant wooden/cheese rolling pin spinning in place or oscillating when amplitude > 0
        if (obs.amplitude > 0.01) {
          obs.currentX = obs.baseX + Math.sin(t * 0.85) * obs.amplitude;
          obs.mesh.position.x = obs.currentX;
        }
        if (obs.rotor) {
          obs.rotor.rotation.x += dt * (isReturn ? 8.5 : 4.5);
        }
        break;
      }
      case 'hammer': {
        // Swinging kitchen meat mallet across lanes
        const angle = Math.sin(t) * (isReturn ? 1.18 : 1.02);
        if (obs.pivot) {
          obs.pivot.rotation.z = angle;
        }
        const armLen = 4.6;
        obs.currentX = obs.baseX + Math.sin(angle) * armLen;
        obs.currentY = obs.baseY + (5.2 - Math.cos(angle) * armLen);
        break;
      }
      case 'fan': {
        if (obs.rotor) {
          const dir = isReturn ? -1 : 1;
          obs.rotor.rotation.z += dt * (isReturn ? 22 : 14) * dir;
        }
        if (obs.extraParts) {
          const dir = (isReturn ? -obs.direction : obs.direction);
          obs.extraParts.forEach((p, idx) => {
            const wave = ((elapsed * 3.8 + idx * 0.33) % 1);
            p.position.x = dir * (1.2 + wave * 9.0);
            p.position.y = 0.8 + Math.sin(wave * Math.PI * 2 + idx) * 0.35;
            p.scale.setScalar(0.75 + Math.sin(wave * Math.PI) * 0.55);
          });
        }
        break;
      }
      case 'conveyor': {
        const map = obs.scrollMat?.map;
        if (map && !scrolledConveyorMaps.has(map)) {
          scrolledConveyorMaps.add(map);
          // Keep exact same scroll direction (-Z) on return — only belt color changes!
          map.offset.y -= dt * (isReturn ? 1.9 : 1.55);
        }
        break;
      }
      case 'cheeseRiver': {
        const map = obs.scrollMat?.map;
        if (map && !scrolledRiverMaps.has(map)) {
          scrolledRiverMaps.add(map);
          map.offset.x += dt * (isReturn ? 0.38 : 0.22);
          map.offset.y += dt * (isReturn ? 0.14 : 0.08);
        }
        break;
      }
      case 'spring': {
        // Gentle idle bob waiting to bounce
        if (obs.extraParts && obs.extraParts[0]) {
          obs.extraParts[0].position.y = 0.36 + Math.sin(elapsed * 4.5 + obs.phaseOffset) * 0.04;
        }
        break;
      }
      case 'spoon': {
        // Slight metallic glint wobble on return
        if (isReturn) {
          obs.mesh.rotation.y = Math.sin(t * 0.6) * 0.08;
        } else {
          obs.mesh.rotation.y = 0;
        }
        break;
      }
      case 'speedBoost': {
        const map = obs.scrollMat?.map;
        if (map && !scrolledBoostMaps.has(map)) {
          scrolledBoostMaps.add(map);
          map.offset.y -= dt * (isReturn ? 3.4 : 3.2);
        }
        break;
      }
      case 'turboCheese': {
        const collected = isReturn ? !!obs.collectedReturn : !!obs.collectedOutbound;
        obs.mesh.visible = !collected;
        if (!collected) {
          obs.mesh.rotation.y = elapsed * 2.8 + obs.phaseOffset;
          obs.mesh.position.y = obs.baseY + Math.sin(elapsed * 4.2 + obs.phaseOffset) * 0.16;
        }
        break;
      }
      case 'toyBlock': {
        if (obs.amplitude > 0.01) {
          obs.currentX = obs.baseX + Math.sin(t * 0.9) * obs.amplitude;
          obs.mesh.position.x = obs.currentX;
        }
        break;
      }
      default:
        break;
    }
  }
}

/**
 * Evaluates collision between a runner (at local course coordinates x, y, z) and nearby obstacles.
 * On return, course Z coordinate is mapped into the same local course space.
 */
export function evaluateObstacleCollisions(
  obstacles: CourseObstacle[],
  x: number,
  y: number,
  z: number,
  isReturn: boolean,
  radius = COURSE_CONFIG.playerRadius,
  height = COURSE_CONFIG.playerHeight,
): ObstacleTickResult {
  const result: ObstacleTickResult = {
    bump: false,
    springLaunch: false,
    inCheeseRiver: false,
    onConveyor: null,
    speedBoost: false,
    speedSlowTrap: false,
    turboCheese: false,
    fanForceX: 0,
    supportY: 0,
    statusTag: null,
  };

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    // Fast Z broadphase rejection
    const dz = Math.abs(z - obs.currentZ);
    if (dz > obs.halfD + radius + 1.2) continue;

    if (obs.kind === 'fan') {
      if (dz <= obs.halfD + 1.0 && y < 3.6) {
        const pushDir = isReturn ? -obs.direction : obs.direction;
        result.fanForceX += pushDir * (isReturn ? 5.6 : 3.9);
        result.statusTag = obs.statusLabel ?? 'ファンの風！';
      }
      continue;
    }

    const dx = Math.abs(x - obs.currentX);
    if (dx > obs.halfW + radius) continue;

    if (obs.kind === 'platform') {
      const topY = obs.currentY + obs.halfH;
      if (dz <= obs.halfD + radius * 0.6 && dx <= obs.halfW + radius * 0.5 && y >= topY - 0.85) {
        if (topY > result.supportY) result.supportY = topY;
      }
      continue;
    }

    if (obs.kind === 'cheeseRiver') {
      if (dz <= obs.halfD && y < 0.48) {
        result.inCheeseRiver = true;
        if (obs.statusLabel) result.statusTag = obs.statusLabel;
      }
      continue;
    }

    if (obs.kind === 'conveyor') {
      if (dz <= obs.halfD && y < 0.55) {
        result.onConveyor = isReturn ? 'headwind' : 'boost';
        result.statusTag = isReturn ? '逆走コンベア' : 'コンベア加速！';
      }
      continue;
    }

    if (obs.kind === 'spring') {
      if (dz <= obs.halfD + 0.35 && dx <= obs.halfW + 0.25 && y < 0.95) {
        result.springLaunch = true;
        result.statusTag = 'バネジャンプ！';
        if (obs.extraParts && obs.extraParts[0]) {
          obs.extraParts[0].position.y = 0.72;
        }
      }
      continue;
    }

    if (obs.kind === 'speedBoost') {
      if (dz <= obs.halfD + 0.25 && dx <= obs.halfW + 0.2 && y < 0.75) {
        if (isReturn) {
          result.speedSlowTrap = true;
          result.statusTag = '減速トラップ！';
        } else {
          result.speedBoost = true;
          result.statusTag = 'スピードブースト！';
        }
      }
      continue;
    }

    if (obs.kind === 'turboCheese') {
      const already = isReturn ? obs.collectedReturn : obs.collectedOutbound;
      if (!already && dz <= obs.halfD + 0.35 && dx <= obs.halfW + 0.35 && Math.abs(y + 0.65 - obs.currentY) < 1.35) {
        if (isReturn) obs.collectedReturn = true;
        else obs.collectedOutbound = true;
        obs.mesh.visible = false;
        result.turboCheese = true;
        result.turboCheesePos = new THREE.Vector3(obs.currentX, obs.currentY, obs.currentZ);
        result.statusTag = 'ミニチーズ加速！';
      }
      continue;
    }

    // Solid obstacle bump check
    if (obs.isSolid && dz <= obs.halfD + radius * 0.72) {
      const minY = obs.currentY - obs.halfH;
      const maxY = obs.currentY + obs.halfH;
      const playerTop = y + height * 0.82;
      const playerBottom = y + 0.14;
      if (playerBottom < maxY && playerTop > minY) {
        result.bump = true;
      }
    }
  }

  // Standing on an elevated platform avoids the cheese river / sticky spiderweb below!
  if (result.supportY > 0.35) {
    result.inCheeseRiver = false;
    if (result.statusTag === 'クモの巣！') result.statusTag = null;
  } else if (result.inCheeseRiver && !result.statusTag) {
    result.statusTag = 'チーズの川！';
  }

  return result;
}
