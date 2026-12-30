import type { MouseCharacter } from './mouseCharacter';
import type { CourseObstacle } from './obstacles';

/**
 * Smooth continuous AI steering for the 3 rival mice relative to track centerX(z).
 *  - Cream (おっとり): relaxed speed, gentle wandering, shorter lookahead
 *  - Brown (すばしっこい): swift dodging, faster pace, loves speed boosts & mini cheeses
 *  - White (臆病): cautious early dodging, panic burst when the cat gets close
 */
export function updateRivalAI(
  mouse: MouseCharacter,
  obstacles: CourseObstacle[],
  isReturn: boolean,
  catDistance: number,
  dt: number,
  getCenterX: (z: number) => number,
  wallHalfWidth: number,
): { wantJump: boolean } {
  const p = mouse.profile;
  mouse.laneWanderTimer -= dt;
  mouse.jumpCooldown = Math.max(0, mouse.jumpCooldown - dt);

  let wantJump = false;
  const lookAhead = p.reactionDistance * (isReturn ? 1.15 : 1.0);
  const myX = mouse.x;
  const myZ = mouse.z;
  const maxOffset = Math.max(1.2, wallHalfWidth - 0.55);

  // Sample 5 smooth lateral offsets across the track width
  const candidateOffsets = [
    -maxOffset * 0.78,
    -maxOffset * 0.38,
    0,
    maxOffset * 0.38,
    maxOffset * 0.78,
  ];
  const danger = [0, 0, 0, 0, 0];

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const dz = isReturn ? obs.currentZ - myZ : myZ - obs.currentZ;
    if (dz < -1.0 || dz > lookAhead) continue;

    const obsRelX = obs.currentX - getCenterX(obs.currentZ);

    // Outbound: seek speed boosts & mini cheeses; Return: speedBoost pads become slow traps so DODGE them!
    if (obs.kind === 'speedBoost') {
      const weight = isReturn ? 2.1 * (1 + (lookAhead - Math.max(0, dz)) / lookAhead) : (p.id === 'brown' ? -1.4 : -0.75);
      for (let k = 0; k < candidateOffsets.length; k++) {
        if (Math.abs(candidateOffsets[k] - obsRelX) < obs.halfW + 0.9) {
          danger[k] += weight;
        }
      }
      continue;
    }
    if (obs.kind === 'turboCheese' && !(isReturn ? obs.collectedReturn : obs.collectedOutbound)) {
      const attract = p.id === 'brown' ? -1.4 : -0.75;
      for (let k = 0; k < candidateOffsets.length; k++) {
        if (Math.abs(candidateOffsets[k] - obsRelX) < obs.halfW + 0.9) {
          danger[k] += attract;
        }
      }
      continue;
    }

    if (obs.kind === 'spring' && p.id === 'brown') {
      for (let k = 0; k < candidateOffsets.length; k++) {
        if (Math.abs(candidateOffsets[k] - obsRelX) < 1.4) danger[k] -= 0.55;
      }
      continue;
    }

    if (!obs.isSolid && obs.kind !== 'cheeseRiver' && !(isReturn && obs.kind === 'conveyor')) {
      continue;
    }

    const weight = 1 + (lookAhead - Math.max(0, dz)) / lookAhead;
    for (let k = 0; k < candidateOffsets.length; k++) {
      if (Math.abs(candidateOffsets[k] - obsRelX) <= obs.halfW + 0.85) {
        danger[k] += obs.kind === 'cheeseRiver' ? 0.55 * weight : 2.3 * weight;
      }
    }

    // Jump when a low obstacle is directly ahead
    if (Math.abs(myX - obs.currentX) <= obs.halfW + 0.65 && dz > 1.2 && dz < 7.0) {
      if (obs.kind === 'spoon' || obs.kind === 'tomato' || obs.kind === 'cheeseRoller' || obs.kind === 'toyBlock') {
        wantJump = true;
      }
    }
  }

  // Pick safest / most rewarding smooth offset
  let bestIdx = 2;
  let bestScore = danger[2];
  for (let k = 0; k < candidateOffsets.length; k++) {
    // Small bias to stay near current offset to avoid twitchy zig-zagging
    const stayBonus = Math.abs(candidateOffsets[k] - mouse.targetOffsetX) * 0.08;
    const score = danger[k] + stayBonus;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = k;
    }
  }

  if (danger[bestIdx] < -0.2 || bestScore < -0.2 || bestScore > 0.6 || danger.some((d) => d > 0.8)) {
    mouse.targetOffsetX = candidateOffsets[bestIdx];
  } else if (mouse.laneWanderTimer <= 0) {
    mouse.laneWanderTimer = 1.4 + Math.random() * 2.2;
    if (Math.random() < p.wanderChance) {
      const target = (Math.random() * 2 - 1) * maxOffset * 0.72;
      mouse.targetOffsetX = target;
    }
  }

  mouse.targetOffsetX = Math.max(-maxOffset, Math.min(maxOffset, mouse.targetOffsetX));

  if (isReturn && catDistance < 14 && p.panicBoost > 0) {
    mouse.speed *= 1 + p.panicBoost * 0.08 * dt;
  }

  if (wantJump && mouse.grounded && mouse.jumpCooldown <= 0) {
    mouse.jumpCooldown = 0.55;
    return { wantJump: true };
  }

  return { wantJump: false };
}
