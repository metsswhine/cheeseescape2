export type GameState =
  | 'title'
  | 'countdown'
  | 'outbound'
  | 'cheeseWait'
  | 'catReveal'
  | 'return'
  | 'gameover'
  | 'clear';

export type MouseId = 'gray' | 'cream' | 'brown' | 'white';

export type StageId =
  | 'kitchen'
  | 'living'
  | 'classic'
  | 'kitchen2'
  | 'attic'
  | 'kids'
  | 'storage'
  | 'matsuri'
  | 'bathroom'
  | 'graveyard'
  | 'supermarket'
  | 'amusement'
  | 'f1'
  | 'ice'
  | 'jungle'
  | 'oldhouse'
  | 'ofuro'
  | 'closet'
  | 'toyroom'
  | 'bookshelf'
  | 'walkincloset'
  | 'garden'
  | 'aquarium'
  | 'fireworks';

export type ObstacleKind =
  | 'spoon'
  | 'cup'
  | 'tomato'
  | 'conveyor'
  | 'cheeseRoller'
  | 'hammer'
  | 'cheeseRiver'
  | 'platform'
  | 'spring'
  | 'fan'
  | 'speedBoost'
  | 'turboCheese'
  | 'toyBlock';

export type ModelSlot = 'course' | 'mouse' | 'cheese';

export type ModelLoadStatus = 'loading' | 'loaded' | 'missing' | 'error';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type GraphicsPreset = 'auto' | 'high' | 'medium' | 'low';

export type ToneMappingMode = 'agx' | 'aces';

export interface GraphicsSettings {
  preset: GraphicsPreset;
  /** 0.65 - 1.0 multiplier applied to capped device pixel ratio */
  resolutionScale: number;
  shadowQuality: 'high' | 'medium' | 'off';
  reflectionQuality: 'high' | 'medium' | 'low';
  ssaoEnabled: boolean;
  aaEnabled: boolean;
  /** 0.35 - 1.0 multiplier for dynamic particle spawns */
  particleScale: number;
  toneMapping: ToneMappingMode;
  dofEnabled: boolean;
  motionBlurEnabled: boolean;
  volumetricFogEnabled: boolean;
}

export interface ModelInspection {
  slot: ModelSlot;
  expectedFilename: string;
  status: ModelLoadStatus;
  sourceLabel: string;
  errorMessage?: string;
  dimensions?: [number, number, number];
  originOffset?: [number, number, number];
  detectedForwardAxis?: string;
  meshCount?: number;
  materialCount?: number;
  animations?: string[];
  detectedObstacles?: Record<string, number>;
}

export interface CheeseAttachConfig {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  scale: number;
  tiltX: number;
  bobAmplitude: number;
}

export interface MouseProfile {
  id: MouseId;
  nameJa: string;
  personalityJa: string;
  isPlayer: boolean;
  tintHex: number;
  earHex: number;
  baseSpeedFactor: number;
  laneShiftSpeed: number;
  reactionDistance: number;
  wanderChance: number;
  panicBoost: number;
}

export interface HudMouseMarker {
  id: MouseId;
  nameJa: string;
  color: string;
  progress: number; // 0 = start, 1 = cheese
  hasCheese: boolean;
  isPlayer: boolean;
  finishedReturn: boolean;
  eaten?: boolean;
}

export interface EventBanner {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'cheese' | 'cat' | 'info' | 'clear';
}

export interface HudSnapshot {
  gameState: GameState;
  phase: 'outbound' | 'return';
  countdownValue: number;
  elapsedSec: number;
  outboundSec: number;
  returnSec: number;
  playerProgress: number; // 0..1 along current leg
  playerRank: number; // 1..4
  cheeseClaimedCount: number;
  totalMice: number;
  playerHasCheese: boolean;
  catActive: boolean;
  catDistance: number; // meters behind player
  catDanger: number; // 0..1
  speedKmh: number;
  statusTag: string | null; // e.g., "コンベア加速", "チーズの川", "ジャンプ！"
  markers: HudMouseMarker[];
  banner: EventBanner | null;
  muted: boolean;
  bestTimeSec: number | null;
  finalRank: number;
  caughtDistanceLeft: number;
  models: Record<ModelSlot, ModelInspection>;
  usingFallbackPreview: boolean;
  cheeseConfig: CheeseAttachConfig;
  stageId: StageId;
  stageNameJa: string;
  boostActive: boolean;
  cheeseGaugeCount: number;
  cheeseGaugeMax: number;
  cheeseBoostActive: boolean;
  cheeseBoostRemainingSec: number;
  cheeseBoostDurationSec: number;
  isSecretBoss: boolean;
  livingCourseReady: boolean;
  kitchen2CourseReady: boolean;
  collectedGoldenCoin: boolean;
  collectedGoldenCheese: boolean;
  targetTimeSec: number;
  lastRaceStars: import('./progress').RaceStarAward | null;
  graphicsQuality: GraphicsQuality;
  graphicsSettings: GraphicsSettings;
}
