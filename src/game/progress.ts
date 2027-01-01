import type { StageId } from './types';
import {
  COSTUME_BY_ID,
  canPullDailyGacha,
  createEmptyCostumeProgress,
  getLocalDateKey,
  rollRandomCostume,
  sanitizeCostumeProgress,
  type CostumeProgress,
  type CostumeSlot,
  type GachaResult,
} from './costumes';

export interface StageStars {
  goal: boolean;
  rank1: boolean;
  time: boolean;
}

export type HouseSlot = 'floor' | 'wall' | 'bed' | 'rug' | 'pantry' | 'lighting';

export interface ProgressData {
  version: 1;
  starsByStage: Partial<Record<StageId, StageStars>>;
  spentStars: number;
  houseLevels: Record<HouseSlot, number>;
  /** Individual unlocked furniture & decoration IDs in the 3D Mouse Home */
  ownedItems?: Record<string, boolean>;
  /** Ad-exclusive luxury rare upgrade unlocks (independent from star economy) */
  rareUnlocks?: Record<string, boolean>;
  /** Whether each rare tier skin is currently equipped (floor / wall / lighting) */
  activeRareSlots?: Partial<Record<'floor' | 'wall' | 'lighting', boolean>>;
  /** Purely cosmetic costume collection & daily gacha state */
  costumes?: CostumeProgress;
}

export interface RaceStarAward {
  stageId: StageId;
  targetTimeSec: number;
  elapsedSec: number;
  finalRank: number;
  achieved: StageStars;
  newlyEarned: StageStars;
  alreadyEarned: StageStars;
  gainedCount: number;
  totalEarnedStars: number;
  availableStars: number;
}

export const PROGRESS_STORAGE_KEY = 'cheese_escape_progress_v1';

export const STAGE_ORDER: readonly StageId[] = [
  'kitchen',
  'living',
  'classic',
  'kitchen2',
  'attic',
  'kids',
  'storage',
  'matsuri',
  'bathroom',
  'graveyard',
  'supermarket',
  'amusement',
  'f1',
  'ice',
  'jungle',
  'oldhouse',
  'ofuro',
  'closet',
  'toyroom',
  'bookshelf',
  'walkincloset',
  'garden',
  'aquarium',
  'fireworks',
];

export const MAX_TOTAL_STARS = STAGE_ORDER.length * 3;

/**
 * Tight, barely achievable target clear times (seconds) per stage.
 * Procedural 960m courses take ~115.5s with zero boosts/hits,
 * and ~101–107s with aggressive boost & turbo-cheese pickups and clean dodging.
 */
export const STAGE_TARGET_TIMES: Record<StageId, number> = {
  kitchen: 106,
  living: 26,
  classic: 104,
  kitchen2: 28,
  attic: 109,
  kids: 106,
  storage: 109,
  matsuri: 106,
  bathroom: 106,
  graveyard: 109,
  supermarket: 104,
  amusement: 104,
  f1: 104,
  ice: 109,
  jungle: 109,
  oldhouse: 109,
  ofuro: 106,
  closet: 106,
  toyroom: 106,
  bookshelf: 108,
  walkincloset: 106,
  garden: 106,
  aquarium: 106,
  fireworks: 104,
};

/**
 * Computes exact tight target time for the active course geometry.
 * GLB courses have variable lengths and speeds, so scale tightly from
 * their actual measured length and speeds (~89% of baseline cruise time).
 */
export function computeStageTargetTime(
  stageId: StageId,
  courseLength: number,
  isUsingGLB: boolean,
  outSpeed?: number,
  retSpeed?: number,
): number {
  if (isUsingGLB && courseLength > 20) {
    const outAvg = (outSpeed ?? (stageId === 'living' ? 8.4 : stageId === 'kitchen2' ? 8.6 : 4.2)) * 1.045;
    const retAvg = (retSpeed ?? (stageId === 'living' ? 8.8 : stageId === 'kitchen2' ? 9.0 : 4.4)) * 1.045;
    const baseline = courseLength / outAvg + courseLength / retAvg;
    return Math.max(15, Math.round(baseline * 0.89));
  }
  return STAGE_TARGET_TIMES[stageId] ?? 106;
}

export const EMPTY_STARS: StageStars = { goal: false, rank1: false, time: false };

export const DEFAULT_HOUSE_LEVELS: Record<HouseSlot, number> = {
  floor: 0,
  wall: 0,
  bed: 0,
  rug: 0,
  pantry: 0,
  lighting: 0,
};

export function createEmptyProgress(): ProgressData {
  return {
    version: 1,
    starsByStage: {},
    spentStars: 0,
    houseLevels: { ...DEFAULT_HOUSE_LEVELS },
    ownedItems: {},
    rareUnlocks: {},
    activeRareSlots: {},
    costumes: createEmptyCostumeProgress(),
  };
}

function sanitizeLevel(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(3, Math.floor(val)));
}

export function loadProgress(): ProgressData {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<ProgressData> | null;
    if (!parsed || typeof parsed !== 'object') return createEmptyProgress();

    const starsByStage: Partial<Record<StageId, StageStars>> = {};
    if (parsed.starsByStage && typeof parsed.starsByStage === 'object') {
      for (const sid of STAGE_ORDER) {
        const entry = parsed.starsByStage[sid];
        if (entry && typeof entry === 'object') {
          starsByStage[sid] = {
            goal: Boolean(entry.goal),
            rank1: Boolean(entry.rank1),
            time: Boolean(entry.time),
          };
        }
      }
    }

    const rawLevels = parsed.houseLevels as Partial<Record<HouseSlot, unknown>> | undefined;
    const houseLevels: Record<HouseSlot, number> = {
      floor: sanitizeLevel(rawLevels?.floor),
      wall: sanitizeLevel(rawLevels?.wall),
      bed: sanitizeLevel(rawLevels?.bed),
      rug: sanitizeLevel(rawLevels?.rug),
      pantry: sanitizeLevel(rawLevels?.pantry),
      lighting: sanitizeLevel(rawLevels?.lighting),
    };

    const spentStars =
      typeof parsed.spentStars === 'number' && Number.isFinite(parsed.spentStars)
        ? Math.max(0, Math.floor(parsed.spentStars))
        : 0;

    const ownedItems: Record<string, boolean> = {};
    if (parsed.ownedItems && typeof parsed.ownedItems === 'object') {
      for (const [k, v] of Object.entries(parsed.ownedItems)) {
        if (v === true) ownedItems[k] = true;
      }
    }

    const rareUnlocks: Record<string, boolean> = {};
    if (parsed.rareUnlocks && typeof parsed.rareUnlocks === 'object') {
      for (const [k, v] of Object.entries(parsed.rareUnlocks)) {
        if (v === true) rareUnlocks[k] = true;
      }
    }

    const activeRareSlots: Partial<Record<'floor' | 'wall' | 'lighting', boolean>> = {};
    if (parsed.activeRareSlots && typeof parsed.activeRareSlots === 'object') {
      for (const slot of ['floor', 'wall', 'lighting'] as const) {
        if (parsed.activeRareSlots[slot] === true) activeRareSlots[slot] = true;
        else if (parsed.activeRareSlots[slot] === false) activeRareSlots[slot] = false;
      }
    }

    return {
      version: 1,
      starsByStage,
      spentStars,
      houseLevels,
      ownedItems,
      rareUnlocks,
      activeRareSlots,
      costumes: sanitizeCostumeProgress(parsed.costumes),
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveProgress(progress: ProgressData): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStageStars(progress: ProgressData, stageId: StageId): StageStars {
  return progress.starsByStage[stageId] ?? EMPTY_STARS;
}

/**
 * Stage 1 is always unlocked. Any subsequent stage unlocks once the nearest
 * previous playable stage has been cleared at least once (goal === true).
 */
export function isStageUnlocked(
  progress: ProgressData,
  stageId: StageId,
  livingCourseReady: boolean,
  kitchen2CourseReady: boolean,
): boolean {
  const idx = STAGE_ORDER.indexOf(stageId);
  if (idx <= 0) return true;
  if (getStageStars(progress, stageId).goal) return true;

  for (let i = idx - 1; i >= 0; i -= 1) {
    const prevId = STAGE_ORDER[i];
    if (prevId === 'living' && !livingCourseReady) continue;
    if (prevId === 'kitchen2' && !kitchen2CourseReady) continue;
    return getStageStars(progress, prevId).goal;
  }
  return true;
}

export function countStageStars(stars: StageStars): number {
  return (stars.goal ? 1 : 0) + (stars.rank1 ? 1 : 0) + (stars.time ? 1 : 0);
}

export function countTotalEarnedStars(progress: ProgressData): number {
  let total = 0;
  for (const sid of STAGE_ORDER) {
    total += countStageStars(getStageStars(progress, sid));
  }
  return total;
}

export function getAvailableStars(progress: ProgressData): number {
  return Math.max(0, countTotalEarnedStars(progress) - progress.spentStars);
}

/**
 * Evaluates the 3 race star conditions (goal / rank1 / time).
 * Each condition can ONLY be earned once per stage forever.
 */
export function recordRaceStars(
  stageId: StageId,
  finalRank: number,
  elapsedSec: number,
  targetTimeSec: number,
): RaceStarAward {
  const progress = loadProgress();
  const prev = getStageStars(progress, stageId);

  const achieved: StageStars = {
    goal: true,
    rank1: finalRank === 1,
    time: elapsedSec <= targetTimeSec,
  };

  const newlyEarned: StageStars = {
    goal: achieved.goal && !prev.goal,
    rank1: achieved.rank1 && !prev.rank1,
    time: achieved.time && !prev.time,
  };

  const alreadyEarned: StageStars = {
    goal: achieved.goal && prev.goal,
    rank1: achieved.rank1 && prev.rank1,
    time: achieved.time && prev.time,
  };

  const gainedCount = countStageStars(newlyEarned);

  if (gainedCount > 0) {
    progress.starsByStage[stageId] = {
      goal: prev.goal || achieved.goal,
      rank1: prev.rank1 || achieved.rank1,
      time: prev.time || achieved.time,
    };
    saveProgress(progress);
  }

  return {
    stageId,
    targetTimeSec,
    elapsedSec,
    finalRank,
    achieved,
    newlyEarned,
    alreadyEarned,
    gainedCount,
    totalEarnedStars: countTotalEarnedStars(progress),
    availableStars: getAvailableStars(progress),
  };
}

export function upgradeHouseSlot(
  progress: ProgressData,
  slot: HouseSlot,
  cost: number,
): ProgressData | null {
  const currentLevel = progress.houseLevels[slot] ?? 0;
  if (currentLevel >= 3) return null;
  if (cost < 0 || getAvailableStars(progress) < cost) return null;

  const next: ProgressData = {
    ...progress,
    spentStars: progress.spentStars + cost,
    houseLevels: {
      ...progress.houseLevels,
      [slot]: currentLevel + 1,
    },
  };
  saveProgress(next);
  return next;
}

export function isHouseItemOwned(progress: ProgressData, itemId: string): boolean {
  return Boolean(progress.ownedItems?.[itemId]);
}

export function purchaseHouseItem(
  progress: ProgressData,
  itemId: string,
  cost: number,
): ProgressData | null {
  if (isHouseItemOwned(progress, itemId)) return null;
  if (cost < 0 || getAvailableStars(progress) < cost) return null;

  const next: ProgressData = {
    ...progress,
    spentStars: progress.spentStars + cost,
    ownedItems: {
      ...(progress.ownedItems ?? {}),
      [itemId]: true,
    },
  };
  saveProgress(next);
  return next;
}

export type RareTierSlot = 'floor' | 'wall' | 'lighting';

export function isRareUnlocked(progress: ProgressData, rareId: string): boolean {
  return Boolean(progress.rareUnlocks?.[rareId]);
}

export function isRareSlotActive(
  progress: ProgressData,
  slot: RareTierSlot,
  rareId: string,
): boolean {
  if (!isRareUnlocked(progress, rareId)) return false;
  return progress.activeRareSlots?.[slot] !== false;
}

export function unlockRareUpgrade(
  progress: ProgressData,
  rareId: string,
  tierSlot?: RareTierSlot,
): ProgressData {
  const next: ProgressData = {
    ...progress,
    rareUnlocks: {
      ...(progress.rareUnlocks ?? {}),
      [rareId]: true,
    },
    activeRareSlots: tierSlot
      ? { ...(progress.activeRareSlots ?? {}), [tierSlot]: true }
      : progress.activeRareSlots,
  };
  saveProgress(next);
  return next;
}

export function toggleRareSlotActive(
  progress: ProgressData,
  slot: RareTierSlot,
  active: boolean,
): ProgressData {
  const next: ProgressData = {
    ...progress,
    activeRareSlots: {
      ...(progress.activeRareSlots ?? {}),
      [slot]: active,
    },
  };
  saveProgress(next);
  return next;
}

export function getCostumeProgress(progress: ProgressData): CostumeProgress {
  return progress.costumes ?? createEmptyCostumeProgress();
}

export function pullDailyGacha(
  progress: ProgressData,
  now = new Date(),
): { progress: ProgressData; result: GachaResult } | null {
  const cur = getCostumeProgress(progress);
  if (!canPullDailyGacha(cur, now)) return null;

  const dateKey = getLocalDateKey(now);
  const item = rollRandomCostume();
  const isNew = !cur.ownedIds.includes(item.id);
  const nextOwned = isNew ? [...cur.ownedIds, item.id] : cur.ownedIds;
  const nextCostumes: CostumeProgress = {
    ownedIds: nextOwned,
    equipped: { ...cur.equipped },
    lastGachaDate: dateKey,
    totalPulls: cur.totalPulls + 1,
    recentPulls: [item.id, ...cur.recentPulls].slice(0, 12),
    lastPulledId: item.id,
  };
  const nextProgress: ProgressData = {
    ...progress,
    costumes: nextCostumes,
  };
  saveProgress(nextProgress);
  return {
    progress: nextProgress,
    result: { item, isNew, dateKey },
  };
}

export function equipCostumeItem(
  progress: ProgressData,
  slot: CostumeSlot,
  costumeId: string | null,
): ProgressData {
  const cur = getCostumeProgress(progress);
  const valid =
    costumeId !== null &&
    cur.ownedIds.includes(costumeId) &&
    COSTUME_BY_ID[costumeId]?.slot === slot
      ? costumeId
      : null;

  const next: ProgressData = {
    ...progress,
    costumes: {
      ...cur,
      equipped: {
        ...cur.equipped,
        [slot]: valid,
      },
    },
  };
  saveProgress(next);
  return next;
}

/** Grants an extra gacha roll earned via rewarded ad view without affecting the daily free lock. */
export function pullAdGacha(
  progress: ProgressData,
  now = new Date(),
): { progress: ProgressData; result: GachaResult } {
  const cur = getCostumeProgress(progress);
  const dateKey = getLocalDateKey(now);
  const item = rollRandomCostume();
  const isNew = !cur.ownedIds.includes(item.id);
  const nextOwned = isNew ? [...cur.ownedIds, item.id] : cur.ownedIds;
  const nextCostumes: CostumeProgress = {
    ownedIds: nextOwned,
    equipped: { ...cur.equipped },
    lastGachaDate: cur.lastGachaDate,
    totalPulls: cur.totalPulls + 1,
    recentPulls: [item.id, ...cur.recentPulls].slice(0, 12),
    lastPulledId: item.id,
  };
  const nextProgress: ProgressData = {
    ...progress,
    costumes: nextCostumes,
  };
  saveProgress(nextProgress);
  return {
    progress: nextProgress,
    result: { item, isNew, dateKey },
  };
}

/** Debug helper: clears today's daily gacha lock so the player can pull again immediately. */
export function resetDailyGachaLock(progress: ProgressData): ProgressData {
  const cur = getCostumeProgress(progress);
  const next: ProgressData = {
    ...progress,
    costumes: {
      ...cur,
      lastGachaDate: null,
    },
  };
  saveProgress(next);
  return next;
}

