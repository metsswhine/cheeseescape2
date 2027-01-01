import type { MouseCharacter } from './mouseCharacter';
import type { CourseObstacle } from './obstacles';

export interface RivalAIDecision {
  wantJump: boolean;
  /** Live speed multiplier (form + organic pace wave + spurt + cat panic + hesitation) */
  paceMult: number;
}

interface RivalBrain {
  /** Race-long random form factor so any rival can have a great or off day */
  dailyForm: number;
  /** Preferred lateral position normalized (-0.82..+0.82) — never stuck at center */
  preferredOffsetNorm: number;
  /** Timer until shifting preferred line */
  preferredShiftTimer: number;
  /** How greedily this mouse chases boosts/mini-cheeses this race */
  greedBias: number;
  /** How eagerly this mouse prefers jumping vs going around low obstacles */
  jumpBias: number;
  /** How easily startled into dodging early vs cutting close */
  cautionBias: number;
  /** Phase offset & frequency for organic breathing/stride pace waves */
  wavePhase: number;
  waveFreq: number;
  waveAmp: number;
  /** Active sprint burst timer & cooldown */
  spurtTimer: number;
  spurtCooldown: number;
  spurtMult: number;
  /** Occasional brief hesitation/wide-turn moment so they feel human */
  slumpTimer: number;
  slumpCooldown: number;
  /** Re-evaluated steering decision interval (avoids frame-by-frame robot snapping) */
  rethinkTimer: number;
  /** Cached lateral steering noise per sample slot so paths stay smooth, not jittery */
  slotNoise: number[];
  /** Trigger distance for the next jump (varies each obstacle!) */
  jumpTriggerDz: number;
  /** Playful spontaneous hop cooldown */
  playfulHopCooldown: number;
  /** Small continuous organic weave phase */
  weavePhase: number;
  weaveSpeed: number;
  weaveAmp: number;
  /** Random multiplier on lookahead distance for this race */
  lookAheadMult: number;
  /** Current chosen smooth target (normalized offset) before clamps */
  desiredNorm: number;
}

const brainMap = new WeakMap<MouseCharacter, RivalBrain>();

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createFreshBrain(mouse: MouseCharacter): RivalBrain {
  const id = mouse.profile.id;
  // Blend archetype tendencies with generous per-race randomness so every race plays differently
  const isBrown = id === 'brown';
  const isCream = id === 'cream';
  const isWhite = id === 'white';

  const baseForm = isBrown ? randRange(0.96, 1.07) : isCream ? randRange(0.93, 1.05) : randRange(0.94, 1.06);
  const startNorm = randRange(-0.74, 0.74);

  return {
    dailyForm: baseForm,
    preferredOffsetNorm: startNorm,
    preferredShiftTimer: randRange(2.4, 5.8),
    greedBias: (isBrown ? 1.0 : isCream ? 0.6 : 0.7) * randRange(0.55, 1.45),
    jumpBias: (isBrown ? 0.78 : isCream ? 0.52 : 0.68) * randRange(0.75, 1.2),
    cautionBias: (isWhite ? 1.2 : isCream ? 0.85 : 0.95) * randRange(0.75, 1.3),
    wavePhase: randRange(0, Math.PI * 2),
    waveFreq: randRange(0.45, 0.95),
    waveAmp: randRange(0.032, 0.068),
    spurtTimer: 0,
    spurtCooldown: randRange(3.2, 8.5),
    spurtMult: randRange(1.07, 1.15),
    slumpTimer: 0,
    slumpCooldown: randRange(5.0, 12.0),
    rethinkTimer: randRange(0.05, 0.28),
    slotNoise: Array.from({ length: 9 }, () => randRange(-0.28, 0.28)),
    jumpTriggerDz: randRange(2.6, 5.6),
    playfulHopCooldown: randRange(6.0, 15.0),
    weavePhase: randRange(0, Math.PI * 2),
    weaveSpeed: randRange(0.7, 1.45),
    weaveAmp: randRange(0.04, 0.14),
    lookAheadMult: randRange(0.84, 1.22),
    desiredNorm: startNorm,
  };
}

function getBrain(mouse: MouseCharacter): RivalBrain {
  let b = brainMap.get(mouse);
  if (!b) {
    b = createFreshBrain(mouse);
    brainMap.set(mouse, b);
  }
  return b;
}

/** Re-roll fresh racing moods, lines, and pace rhythms for all rival mice at the start of every race */
export function resetRivalBrains(mice: MouseCharacter[]): void {
  for (const m of mice) {
    if (!m.profile.isPlayer) {
      brainMap.set(m, createFreshBrain(m));
    }
  }
}

/**
 * Human-like continuous AI steering & pacing for the 3 rival mice:
 *  - Per-race unique form, preferred line, risk appetite, greed, and reaction rhythm
 *  - Continuous 9-candidate sampling with organic noise (no rigid center-snap or 5-lane rails!)
 *  - Occasional late jumps, side-step dodges, sprint bursts, fatigue lulls & playful hops
 *  - Awareness of nearby mice for natural overtaking and pack spacing
 */
export function updateRivalAI(
  mouse: MouseCharacter,
  obstacles: CourseObstacle[],
  isReturn: boolean,
  catDistance: number,
  dt: number,
  getCenterX: (z: number) => number,
  wallHalfWidth: number,
  allMice?: MouseCharacter[],
): RivalAIDecision {
  const p = mouse.profile;
  const b = getBrain(mouse);

  mouse.laneWanderTimer -= dt;
  mouse.jumpCooldown = Math.max(0, mouse.jumpCooldown - dt);
  b.preferredShiftTimer -= dt;
  b.rethinkTimer -= dt;
  b.playfulHopCooldown -= dt;
  b.wavePhase += dt * b.waveFreq;
  b.weavePhase += dt * b.weaveSpeed;

  // Dynamic sprint bursts & occasional brief recovery lulls
  if (b.spurtTimer > 0) {
    b.spurtTimer -= dt;
  } else {
    b.spurtCooldown -= dt;
    if (b.spurtCooldown <= 0 && b.slumpTimer <= 0) {
      b.spurtTimer = randRange(1.2, 2.7);
      b.spurtMult = randRange(1.06, 1.15);
      b.spurtCooldown = randRange(4.8, 10.5);
    }
  }

  if (b.slumpTimer > 0) {
    b.slumpTimer -= dt;
  } else {
    b.slumpCooldown -= dt;
    if (b.slumpCooldown <= 0 && b.spurtTimer <= 0 && !(isReturn && catDistance < 14)) {
      b.slumpTimer = randRange(0.85, 1.9);
      b.slumpCooldown = randRange(7.5, 15.0);
    }
  }

  // Periodically drift preferred racing line so they never camp on the exact same stripe all race
  if (b.preferredShiftTimer <= 0) {
    b.preferredShiftTimer = randRange(2.2, 5.4);
    b.preferredOffsetNorm = randRange(-0.78, 0.78);
    // Refresh small route preference noise too
    for (let k = 0; k < b.slotNoise.length; k++) {
      b.slotNoise[k] = randRange(-0.34, 0.34);
    }
  }

  const maxOffset = Math.max(1.2, wallHalfWidth - 0.55);
  const myX = mouse.x;
  const myZ = mouse.z;
  const myRelX = myX - getCenterX(myZ);
  const lookAhead = p.reactionDistance * b.lookAheadMult * (isReturn ? 1.18 : 1.0);

  // Sample 9 continuous lateral positions across the track width
  const N = 9;
  const candidateOffsets: number[] = [];
  const danger: number[] = [];
  for (let k = 0; k < N; k++) {
    const frac = (k / (N - 1)) * 2 - 1; // -1..+1
    candidateOffsets.push(frac * maxOffset * 0.84);
    danger.push(b.slotNoise[k]);
  }

  let wantJump = false;
  let obstacleDirectlyAhead = false;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const dz = isReturn ? obs.currentZ - myZ : myZ - obs.currentZ;
    if (dz < -1.0 || dz > lookAhead) continue;

    const obsRelX = obs.currentX - getCenterX(obs.currentZ);

    // Outbound: opportunistically chase speed boosts & mini cheeses; Return: boost pads slow you down -> dodge!
    if (obs.kind === 'speedBoost') {
      const weight = isReturn
        ? (1.9 + b.cautionBias * 0.5) * (1 + (lookAhead - Math.max(0, dz)) / lookAhead)
        : -1.15 * b.greedBias;
      for (let k = 0; k < N; k++) {
        if (Math.abs(candidateOffsets[k] - obsRelX) < obs.halfW + 0.88) {
          danger[k] += weight;
        }
      }
      continue;
    }

    if (obs.kind === 'turboCheese' && !(isReturn ? obs.collectedReturn : obs.collectedOutbound)) {
      const attract = -1.2 * b.greedBias;
      for (let k = 0; k < N; k++) {
        if (Math.abs(candidateOffsets[k] - obsRelX) < obs.halfW + 0.92) {
          danger[k] += attract;
        }
      }
      continue;
    }

    if (obs.kind === 'spring' && b.jumpBias > 0.62) {
      for (let k = 0; k < N; k++) {
        if (Math.abs(candidateOffsets[k] - obsRelX) < 1.35) {
          danger[k] -= 0.72 * b.greedBias;
        }
      }
      continue;
    }

    if (!obs.isSolid && obs.kind !== 'cheeseRiver' && !(isReturn && obs.kind === 'conveyor')) {
      continue;
    }

    const proximity = 1 + (lookAhead - Math.max(0, dz)) / lookAhead;
    for (let k = 0; k < N; k++) {
      const gap = Math.abs(candidateOffsets[k] - obsRelX);
      const safePad = obs.halfW + 0.72 + b.cautionBias * 0.22;
      if (gap <= safePad) {
        danger[k] += (obs.kind === 'cheeseRiver' ? 0.58 : 2.35) * proximity;
      } else if (gap <= safePad + 0.7) {
        // Soft shoulder cushion so cautious mice give a slightly wider berth
        danger[k] += 0.22 * b.cautionBias * proximity;
      }
    }

    // Jump decision with varied trigger distance and occasional decision to dodge around instead
    if (Math.abs(myX - obs.currentX) <= obs.halfW + 0.62 && dz > 0.9 && dz < b.jumpTriggerDz) {
      if (
        obs.kind === 'spoon' ||
        obs.kind === 'tomato' ||
        obs.kind === 'cheeseRoller' ||
        obs.kind === 'toyBlock'
      ) {
        obstacleDirectlyAhead = true;
        if (Math.random() < b.jumpBias * 0.35 + 0.65) {
          wantJump = true;
        }
      }
    }
  }

  // Overtaking & personal space awareness: avoid running glued on top of another mouse!
  if (allMice && allMice.length > 1) {
    for (let j = 0; j < allMice.length; j++) {
      const other = allMice[j];
      if (other === mouse || other.eaten) continue;
      const dz = isReturn ? other.z - myZ : myZ - other.z;
      if (dz < -1.8 || dz > 7.5) continue;
      const otherRelX = other.x - getCenterX(other.z);
      const crowdWeight = dz > 0 ? 1.15 : 0.45;
      for (let k = 0; k < N; k++) {
        const sep = Math.abs(candidateOffsets[k] - otherRelX);
        if (sep < 1.25) {
          danger[k] += (1.25 - sep) * crowdWeight;
        }
      }
    }
  }

  // Think on a slightly staggered human cadence instead of frame-locking onto an optimal rail
  if (b.rethinkTimer <= 0 || obstacleDirectlyAhead) {
    b.rethinkTimer = randRange(0.12, 0.34);

    // Score each candidate combining safety, preferred racing line, and mild stay-course inertia
    const prefX = b.preferredOffsetNorm * maxOffset * 0.82;
    let bestIdx = 0;
    let secondIdx = 0;
    let bestScore = Infinity;
    let secondScore = Infinity;

    for (let k = 0; k < N; k++) {
      const prefPenalty = Math.abs(candidateOffsets[k] - prefX) * 0.16;
      const stayPenalty = Math.abs(candidateOffsets[k] - myRelX) * 0.09;
      const score = danger[k] + prefPenalty + stayPenalty;
      if (score < bestScore) {
        secondScore = bestScore;
        secondIdx = bestIdx;
        bestScore = score;
        bestIdx = k;
      } else if (score < secondScore) {
        secondScore = score;
        secondIdx = k;
      }
    }

    // Occasionally pick the 2nd-best line when it's also reasonably safe -> feels genuinely human!
    const pickSecond =
      secondIdx !== bestIdx &&
      secondScore < bestScore + 0.52 &&
      danger[secondIdx] < 1.2 &&
      Math.random() < 0.24;

    const chosenIdx = pickSecond ? secondIdx : bestIdx;
    const minDanger = danger[chosenIdx];

    if (minDanger < -0.22 || minDanger > 0.65 || danger.some((d) => d > 0.9)) {
      // Slight continuous imperfection so they don't hit pixel-identical lane centers
      const microJitter = randRange(-0.22, 0.22);
      b.desiredNorm = (candidateOffsets[chosenIdx] + microJitter) / maxOffset;
    } else if (mouse.laneWanderTimer <= 0) {
      mouse.laneWanderTimer = randRange(1.2, 3.1);
      if (Math.random() < Math.min(0.95, p.wanderChance + 0.22)) {
        b.desiredNorm = randRange(-0.78, 0.78);
      } else {
        b.desiredNorm = b.preferredOffsetNorm * randRange(0.7, 1.15);
      }
    }
  }

  // Gentle organic running weave when no urgent obstacle is forcing a hard dodge
  const weaveOffset = Math.sin(b.weavePhase) * b.weaveAmp;
  const targetX = (b.desiredNorm + weaveOffset) * maxOffset;
  mouse.targetOffsetX = Math.max(-maxOffset, Math.min(maxOffset, targetX));

  // Build organic pace multiplier (daily form + breathing wave + spurt/lull + cat panic adrenaline!)
  let paceMult = b.dailyForm + Math.sin(b.wavePhase) * b.waveAmp;
  if (b.spurtTimer > 0) paceMult *= b.spurtMult;
  else if (b.slumpTimer > 0) paceMult *= 0.935;

  if (isReturn && catDistance < 16 && p.panicBoost > 0) {
    const panicRatio = Math.max(0, Math.min(1, (16 - catDistance) / 16));
    paceMult *= 1 + p.panicBoost * 0.14 * panicRatio;
  }

  // Playful spontaneous hop when clear & energetic (rare, cute, feels alive!)
  if (
    !wantJump &&
    b.playfulHopCooldown <= 0 &&
    mouse.grounded &&
    mouse.jumpCooldown <= 0 &&
    !isReturn &&
    b.spurtTimer > 0 &&
    Math.random() < dt * 0.6
  ) {
    b.playfulHopCooldown = randRange(9.0, 18.0);
    wantJump = true;
  }

  if (wantJump && mouse.grounded && mouse.jumpCooldown <= 0) {
    mouse.jumpCooldown = randRange(0.5, 0.85);
    b.jumpTriggerDz = randRange(2.4, 5.8);
    return { wantJump: true, paceMult };
  }

  return { wantJump: false, paceMult };
}
