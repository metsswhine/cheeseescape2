import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  Box,
  Volume2,
  VolumeX,
  Home,
  ArrowRight,
  Star,
  Map,
  Flag,
  Trophy,
  Timer,
  Sparkles,
  Gift,
  Shirt,
} from 'lucide-react';
import { CheeseEscapeEngine } from './game/gameEngine';
import { DEFAULT_CHEESE_ATTACH_CONFIG, STAGE_CONFIGS } from './game/config';
import {
  MAX_TOTAL_STARS,
  STAGE_TARGET_TIMES,
  countTotalEarnedStars,
  getAvailableStars,
  getCostumeProgress,
  getStageStars,
  loadProgress,
  type ProgressData,
} from './game/progress';
import { canPullDailyGacha } from './game/costumes';
import type {
  CheeseAttachConfig,
  GraphicsPreset,
  GraphicsSettings,
  HudSnapshot,
  ModelSlot,
  StageId,
} from './game/types';
import { buildPresetSettings } from './game/postProcessing';
import { GameHud } from './components/GameHud';
import { ModelManagerModal } from './components/ModelManagerModal';
import { StageSelectModal } from './components/StageSelectModal';
import { MouseHouseModal } from './components/MouseHouseModal';
import { GraphicsSettingsModal } from './components/GraphicsSettingsModal';
import { DailyGachaModal } from './components/DailyGachaModal';
import { WardrobeModal } from './components/WardrobeModal';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  gameState: 'title',
  phase: 'outbound',
  countdownValue: 3,
  elapsedSec: 0,
  outboundSec: 0,
  returnSec: 0,
  playerProgress: 0,
  playerRank: 1,
  cheeseClaimedCount: 0,
  totalMice: 4,
  playerHasCheese: false,
  catActive: false,
  catDistance: 24,
  catDanger: 0,
  speedKmh: 0,
  statusTag: null,
  markers: [],
  banner: null,
  muted: false,
  bestTimeSec: null,
  finalRank: 1,
  caughtDistanceLeft: 0,
  models: {
    course: {
      slot: 'course',
      expectedFilename: 'MouseKitchenCourse_v2.glb',
      status: 'loading',
      sourceLabel: '検索中...',
    },
    mouse: {
      slot: 'mouse',
      expectedFilename: 'HeroMouse_v2.glb',
      status: 'loading',
      sourceLabel: '検索中...',
    },
    cheese: {
      slot: 'cheese',
      expectedFilename: 'Cheese_v1.glb',
      status: 'loading',
      sourceLabel: '検索中...',
    },
  },
  usingFallbackPreview: true,
  cheeseConfig: DEFAULT_CHEESE_ATTACH_CONFIG,
  stageId: 'kitchen',
  stageNameJa: STAGE_CONFIGS.kitchen.nameJa,
  boostActive: false,
  cheeseGaugeCount: 0,
  cheeseGaugeMax: 3,
  cheeseBoostActive: false,
  cheeseBoostRemainingSec: 0,
  cheeseBoostDurationSec: 4.0,
  isSecretBoss: false,
  livingCourseReady: false,
  kitchen2CourseReady: false,
  collectedGoldenCoin: false,
  collectedGoldenCheese: false,
  targetTimeSec: STAGE_TARGET_TIMES.kitchen,
  lastRaceStars: null,
  graphicsQuality: 'high',
  graphicsSettings: buildPresetSettings('auto', false, false),
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CheeseEscapeEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [stageSelectOpen, setStageSelectOpen] = useState(false);
  const [houseOpen, setHouseOpen] = useState(false);
  const [gachaOpen, setGachaOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [progress, setProgress] = useState<ProgressData>(() => loadProgress());

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new CheeseEscapeEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.lastRaceStars) {
      setProgress(loadProgress());
    }
  }, [hud.lastRaceStars]);

  // Keep live title/race player mouse costume synced with saved wardrobe state
  const equippedCostume = getCostumeProgress(progress).equipped;
  useEffect(() => {
    engineRef.current?.setPlayerCostume(equippedCostume);
  }, [equippedCostume.hat, equippedCostume.uniform, equippedCostume.shoes]);

  const mouseHomeAssets = useMemo(
    () => ((houseOpen || wardrobeOpen) && engineRef.current ? engineRef.current.getMouseHomeAssets() : null),
    [houseOpen, wardrobeOpen, hud.models.mouse.status],
  );

  const handleStart = () => {
    setStageSelectOpen(false);
    setHouseOpen(false);
    setGachaOpen(false);
    setWardrobeOpen(false);
    engineRef.current?.startGame();
  };
  const handleTitle = () => engineRef.current?.returnToTitle();
  const handleSelectStage = (stageId: StageId) => engineRef.current?.selectStage(stageId);
  const handleStartSelectedStage = (stageId: StageId) => {
    engineRef.current?.selectStage(stageId);
    setStageSelectOpen(false);
    engineRef.current?.startGame();
  };
  const getNextStage = (cur: StageId): StageId => {
    if (cur === 'kitchen') return hud.livingCourseReady ? 'living' : 'classic';
    if (cur === 'living') return 'classic';
    if (cur === 'classic') return hud.kitchen2CourseReady ? 'kitchen2' : 'attic';
    if (cur === 'kitchen2') return 'attic';
    if (cur === 'attic') return 'kids';
    if (cur === 'kids') return 'storage';
    if (cur === 'storage') return 'matsuri';
    if (cur === 'matsuri') return 'bathroom';
    if (cur === 'bathroom') return 'graveyard';
    if (cur === 'graveyard') return 'supermarket';
    if (cur === 'supermarket') return 'amusement';
    if (cur === 'amusement') return 'f1';
    if (cur === 'f1') return 'ice';
    if (cur === 'ice') return 'jungle';
    if (cur === 'jungle') return 'oldhouse';
    if (cur === 'oldhouse') return 'ofuro';
    if (cur === 'ofuro') return 'closet';
    if (cur === 'closet') return 'toyroom';
    if (cur === 'toyroom') return 'bookshelf';
    if (cur === 'bookshelf') return 'walkincloset';
    if (cur === 'walkincloset') return 'garden';
    if (cur === 'garden') return 'aquarium';
    if (cur === 'aquarium') return 'fireworks';
    return 'kitchen';
  };
  const handleNextStage = () => {
    const next = getNextStage(hud.stageId);
    engineRef.current?.selectStage(next);
    engineRef.current?.startGame();
  };
  const handleHoldDir = (dir: -1 | 0 | 1) => engineRef.current?.setHoldDir(dir);
  const handleJump = () => engineRef.current?.jump();
  const handleActivateCheeseBoost = () => engineRef.current?.activateCheeseBoost();
  const handleMute = () => engineRef.current?.toggleMute();
  const handleSelectGraphicsPreset = (preset: GraphicsPreset) =>
    engineRef.current?.setGraphicsPreset(preset);
  const handleUpdateGraphicsSetting = <K extends keyof GraphicsSettings>(
    key: K,
    value: GraphicsSettings[K],
  ) => engineRef.current?.updateGraphicsSetting(key, value);
  const handleCheeseConfig = (next: Partial<CheeseAttachConfig>) =>
    engineRef.current?.updateCheeseConfig(next);
  const handleUploadGLB = async (slot: ModelSlot, file: File) => {
    if (!engineRef.current) return 'ゲームエンジン初期化中です';
    return engineRef.current.loadLocalGLB(slot, file);
  };

  const totalEarnedStars = countTotalEarnedStars(progress);
  const availableStars = getAvailableStars(progress);
  const gachaAvailableToday = canPullDailyGacha(getCostumeProgress(progress));
  const nextStageId = getNextStage(hud.stageId);
  const nextStageRevealed = nextStageId === 'kitchen' || getStageStars(progress, nextStageId).goal;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1b140f]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Title Screen */}
      {hud.gameState === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8">
          {/* Subtle top & bottom contrast scrims keeping the 3D kitchen wide open */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#120b07]/72 via-[#120b07]/28 to-transparent"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-[#120b07]/90 via-[#120b07]/42 to-transparent"
            aria-hidden="true"
          />

          {/* Top bar: sleek star readout (left) + utility controls (right) */}
          <div className="relative flex items-center justify-between gap-2.5">
            <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-[#18110c]/74 border border-white/14 px-3.5 py-2 backdrop-blur-md shadow-[0_6px_20px_rgba(0,0,0,0.38)]">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#ffd854] font-num whitespace-nowrap">
                <Star className="w-4 h-4 fill-[#ffd854] text-[#ffd854]" />
                <span>
                  {totalEarnedStars}
                  <span className="text-white/40 font-normal">/{MAX_TOTAL_STARS}</span>
                </span>
              </div>
              <span className="h-3.5 w-px bg-white/16" aria-hidden="true" />
              <div className="text-[11px] font-medium text-[#e8d8c2] font-num whitespace-nowrap">
                所持 <span className="text-[#ffd854] font-bold">☆{availableStars}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGraphicsOpen(true)}
                aria-label="描画・画質設定を開く"
                className="pointer-events-auto game-btn flex h-10 items-center gap-1.5 rounded-xl bg-[#18110c]/74 border border-white/14 px-3 text-xs font-bold text-[#f7ede0] backdrop-blur-md shadow-[0_6px_20px_rgba(0,0,0,0.35)] hover:bg-[#2a1e15]/90 hover:border-[#ffd854]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd854] whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#ffd854]" />
                <span>
                  {hud.graphicsSettings.preset === 'auto'
                    ? '画質 自動'
                    : hud.graphicsSettings.preset === 'high'
                      ? '画質 高'
                      : hud.graphicsSettings.preset === 'medium'
                        ? '画質 中'
                        : '画質 低'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setModelsOpen(true)}
                aria-label="3Dモデル設定"
                className="pointer-events-auto game-btn flex h-10 items-center gap-1.5 rounded-xl bg-[#18110c]/74 border border-white/14 px-3 text-xs font-bold text-[#f7ede0] backdrop-blur-md shadow-[0_6px_20px_rgba(0,0,0,0.35)] hover:bg-[#2a1e15]/90 hover:border-[#ffd854]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd854] whitespace-nowrap"
              >
                <Box className="w-3.5 h-3.5 text-[#ffd854]" />
                <span className="hidden sm:inline">3Dモデル</span>
              </button>
              <button
                type="button"
                onClick={handleMute}
                aria-label={hud.muted ? 'サウンドをオン' : 'サウンドをオフ'}
                className="pointer-events-auto game-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#18110c]/74 border border-white/14 text-[#f7ede0] backdrop-blur-md shadow-[0_6px_20px_rgba(0,0,0,0.35)] hover:bg-[#2a1e15]/90 hover:border-[#ffd854]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd854]"
              >
                {hud.muted ? <VolumeX className="w-4 h-4 text-[#cbb69b]" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Center-bottom sleek wordmark & tactile dual CTAs */}
          <div className="relative mx-auto w-full max-w-md text-center pb-5 sm:pb-9">
            <h1 className="font-display font-extrabold text-[clamp(2.85rem,11vw,4.35rem)] leading-[0.94] tracking-[-0.035em] select-none">
              <span className="block hero-wordmark">CHEESE</span>
              <span className="block hero-wordmark">ESCAPE</span>
            </h1>

            <div className="mt-3 flex items-center justify-center gap-3">
              <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#ffd854]/70" aria-hidden="true" />
              <p className="text-[13px] sm:text-sm font-bold tracking-[0.06em] text-[#fff6e6] drop-shadow-[0_2px_10px_rgba(12,8,4,0.95)] whitespace-nowrap">
                チーズを抱えて、ネコから逃げ切れ！
              </p>
              <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#ffd854]/70" aria-hidden="true" />
            </div>

            {/* Primary home navigation: Stage Select & Mouse House */}
            <div className="mt-7 grid grid-cols-2 gap-2.5 sm:gap-3 max-w-[26rem] mx-auto">
              <button
                type="button"
                onClick={() => setStageSelectOpen(true)}
                className="pointer-events-auto home-cta-primary flex min-h-[58px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[#fff0b3]/60 px-3 sm:px-4 py-3.5 text-[13.5px] sm:text-[15px] font-black tracking-[0.02em] text-[#231407] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fff4c2] whitespace-nowrap"
              >
                <Map className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>チーズを探そう</span>
              </button>
              <button
                type="button"
                onClick={() => setHouseOpen(true)}
                className="pointer-events-auto home-cta-secondary flex min-h-[58px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[#ffd854]/42 backdrop-blur-md px-3 sm:px-4 py-3.5 text-[13.5px] sm:text-[15px] font-bold tracking-[0.02em] text-[#fff6e6] hover:border-[#ffd854]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd854] whitespace-nowrap"
              >
                <Home className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-[#ffd854]" />
                <span>ぼくらのおうち</span>
              </button>
            </div>

            {/* Secondary costume navigation: Daily Gacha & Wardrobe */}
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:gap-3 max-w-[26rem] mx-auto">
              <button
                type="button"
                onClick={() => setGachaOpen(true)}
                className="pointer-events-auto home-cta-secondary relative flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#ffd854]/42 backdrop-blur-md px-3 py-2.5 text-[13px] sm:text-sm font-bold tracking-[0.02em] text-[#fff6e6] hover:border-[#ffd854]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd854] whitespace-nowrap"
              >
                <Gift className="w-4 h-4 shrink-0 text-[#ffd854]" />
                <span>本日のガチャ</span>
                {gachaAvailableToday && (
                  <span
                    className="absolute -right-1 -top-1 flex h-3 w-3"
                    aria-label="本日の無料ガチャあり"
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#ffe57f] opacity-75" />
                    <span className="relative inline-flex h-3 w-3 rounded-full border border-[#231407] bg-[#ff5b6e]" />
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setWardrobeOpen(true)}
                className="pointer-events-auto home-cta-secondary flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#ffd854]/42 backdrop-blur-md px-3 py-2.5 text-[13px] sm:text-sm font-bold tracking-[0.02em] text-[#fff6e6] hover:border-[#ffd854]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd854] whitespace-nowrap"
              >
                <Shirt className="w-4 h-4 shrink-0 text-[#ffd854]" />
                <span>ドレスルーム</span>
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center gap-1.5 text-[11px] sm:text-xs font-medium tracking-[0.03em] text-[#e8d9c4]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              <div className="flex items-center gap-2">
                <span>左右ドラッグで移動</span>
                <span className="text-[#ffd854]/60" aria-hidden="true">·</span>
                <span>上スワイプでジャンプ</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Play HUD */}
      {hud.gameState !== 'title' &&
        hud.gameState !== 'gameover' &&
        hud.gameState !== 'clear' && (
          <GameHud
            hud={hud}
            onHoldDir={handleHoldDir}
            onJump={handleJump}
            onActivateCheeseBoost={handleActivateCheeseBoost}
            onToggleMute={handleMute}
            onOpenModels={() => setModelsOpen(true)}
            onOpenGraphics={() => setGraphicsOpen(true)}
          />
        )}

      {/* Game Over Overlay */}
      {hud.gameState === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-5">
          <div className="w-full max-w-sm rounded-3xl bg-[#241814] border border-[#ff6b4a]/45 p-6 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-bold text-[#ff7b5f]">
              {hud.isSecretBoss ? '呑み込まれた…' : '食べられた…'}
            </h2>
            <p className="mt-2 text-sm text-[#e8d4be]">
              {hud.isSecretBoss
                ? 'シークレットボス「仮面の大鬼」に呑み込まれてしまった！'
                : hud.stageId === 'jungle'
                  ? '巨大なトラに食べられてしまった！'
                  : hud.stageId === 'oldhouse'
                    ? '妖怪・化け猫に食べられてしまった！'
                    : '巨大な黒猫に食べられてしまった！'}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-sm border-y border-white/10 py-4">
              <div>
                <div className="text-xs text-[#cbb69b]">走行タイム</div>
                <div className="font-num text-xl font-bold text-[#fff8ee] mt-0.5">
                  {formatClock(hud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#cbb69b]">ゴールまで残り</div>
                <div className="font-num text-xl font-bold text-[#ffd043] mt-0.5">
                  {hud.caughtDistanceLeft}m
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleStart}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f5b301] py-3.5 text-base font-black text-[#23160a] hover:bg-[#ffc42b]"
              >
                <RotateCcw className="w-5 h-5" />
                もう一度挑戦
              </button>
              <button
                type="button"
                onClick={() => setStageSelectOpen(true)}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-white/15 py-3 text-sm font-bold text-[#fff8ee] hover:bg-white/22"
              >
                <Map className="w-4 h-4 text-[#ffd54a]" />
                チーズを探そう
              </button>
              <button
                type="button"
                onClick={handleTitle}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 text-sm font-bold text-[#fff8ee] hover:bg-white/18"
              >
                <Home className="w-4 h-4" />
                タイトルへ戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Overlay */}
      {hud.gameState === 'clear' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-end justify-center bg-gradient-to-t from-black/62 via-black/18 to-transparent p-4 pb-5 sm:pb-7">
          <div className="pointer-events-auto w-full max-w-sm max-h-[88vh] overflow-y-auto rounded-3xl bg-[#1f1a14]/92 border border-[#ffd043]/55 p-5 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-[#ffd54a]">
              脱出成功！
            </h2>
            <p className="mt-1.5 text-sm text-[#f5e7d2]">
              チーズを抱えて無事にスタート地点へ帰還！
            </p>

            {/* 3-Star Conditions Result */}
            {hud.lastRaceStars && (
              <div className="mt-4 rounded-2xl bg-[#17120d]/90 border border-white/10 p-3">
                <div className="flex items-center justify-between text-xs px-1 mb-2.5">
                  <span className="font-bold text-[#ffd54a]">
                    {hud.lastRaceStars.gainedCount > 0
                      ? `今回 +☆${hud.lastRaceStars.gainedCount} 獲得！`
                      : '今回の新規☆なし'}
                  </span>
                  <span className="font-num text-[#cbb69b]">
                    累計 {totalEarnedStars}/{MAX_TOTAL_STARS} · 所持 ☆{availableStars}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        key: 'goal',
                        label: 'ゴール',
                        icon: <Flag className="w-3.5 h-3.5" />,
                        isNew: hud.lastRaceStars.newlyEarned.goal,
                        isOld: hud.lastRaceStars.alreadyEarned.goal,
                      },
                      {
                        key: 'rank1',
                        label: '1位',
                        icon: <Trophy className="w-3.5 h-3.5" />,
                        isNew: hud.lastRaceStars.newlyEarned.rank1,
                        isOld: hud.lastRaceStars.alreadyEarned.rank1,
                      },
                      {
                        key: 'time',
                        label: `${formatClock(hud.lastRaceStars.targetTimeSec)}以内`,
                        icon: <Timer className="w-3.5 h-3.5" />,
                        isNew: hud.lastRaceStars.newlyEarned.time,
                        isOld: hud.lastRaceStars.alreadyEarned.time,
                      },
                    ] as const
                  ).map((item) => {
                    const lit = item.isNew || item.isOld;
                    return (
                      <div
                        key={item.key}
                        className="flex flex-col items-center gap-1 py-1.5"
                      >
                        <Star
                          className={`w-7 h-7 ${
                            lit
                              ? 'fill-[#ffd54a] text-[#ffd54a] drop-shadow-[0_0_8px_rgba(255,213,74,0.45)]'
                              : 'text-[#5b4d3e]'
                          }`}
                        />
                        <div className="flex items-center gap-1 text-[11px] font-bold text-[#f5e7d2] whitespace-nowrap">
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                        <div
                          className={`text-[10px] font-bold whitespace-nowrap ${
                            item.isNew
                              ? 'text-[#ffe066]'
                              : item.isOld
                                ? 'text-[#9e8e7a]'
                                : 'text-[#6e5e4d]'
                          }`}
                        >
                          {item.isNew ? 'NEW!' : item.isOld ? '獲得済' : '未達成'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2 text-sm border-y border-white/12 py-3">
              <div>
                <div className="text-[11px] text-[#cbb69b]">順位</div>
                <div className="font-num text-xl font-bold text-[#ffd54a] mt-0.5">
                  {hud.finalRank}位
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#cbb69b]">クリアタイム</div>
                <div className="font-num text-xl font-bold text-[#fff8ee] mt-0.5">
                  {formatClock(hud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#cbb69b]">ベスト</div>
                <div className="font-num text-xl font-bold text-[#7ee8b7] mt-0.5">
                  {hud.bestTimeSec !== null ? formatClock(hud.bestTimeSec) : '--:--'}
                </div>
              </div>
            </div>

            <div className="mt-2.5 text-xs text-[#d6c3aa]">
              往路 <span className="font-num">{formatClock(hud.outboundSec)}</span> · 復路{' '}
              <span className="font-num">{formatClock(hud.returnSec)}</span>
            </div>

            <div className="mt-2 flex items-center justify-center gap-4 text-[11px] font-bold">
              <span className={hud.collectedGoldenCoin ? 'text-[#ffd54a]' : 'text-[#8c7a64]'}>
                ゴールデンコイン {hud.collectedGoldenCoin ? '獲得!' : '未獲得'}
              </span>
              <span className={hud.collectedGoldenCheese ? 'text-[#ffd54a]' : 'text-[#8c7a64]'}>
                ゴールデンチーズ {hud.collectedGoldenCheese ? '獲得!' : '未獲得'}
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleNextStage}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f5b301] py-3.5 text-base font-black text-[#23160a] hover:bg-[#ffc42b]"
              >
                <ArrowRight className="w-5 h-5" />
                {nextStageRevealed
                  ? `${STAGE_CONFIGS[nextStageId].nameJa}へ！`
                  : '次のステージへ！'}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHouseOpen(true)}
                  className="game-btn flex items-center justify-center gap-1.5 rounded-2xl bg-white/15 py-2.5 text-xs font-bold text-[#ffd54a] hover:bg-white/22 whitespace-nowrap"
                >
                  <Home className="w-4 h-4" />
                  ぼくらのおうち
                </button>
                <button
                  type="button"
                  onClick={() => setStageSelectOpen(true)}
                  className="game-btn flex items-center justify-center gap-1.5 rounded-2xl bg-white/15 py-2.5 text-xs font-bold text-[#fff8ee] hover:bg-white/22 whitespace-nowrap"
                >
                  <Map className="w-4 h-4" />
                  チーズを探そう
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleStart}
                  className="game-btn flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 py-2.5 text-xs font-bold text-[#fff8ee] hover:bg-white/18 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  もう一度遊ぶ
                </button>
                <button
                  type="button"
                  onClick={handleTitle}
                  className="game-btn flex items-center justify-center gap-1.5 rounded-2xl bg-white/10 py-2.5 text-xs font-bold text-[#fff8ee] hover:bg-white/18 whitespace-nowrap"
                >
                  <Home className="w-3.5 h-3.5" />
                  タイトルへ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stage Select Modal */}
      <StageSelectModal
        open={stageSelectOpen}
        onClose={() => setStageSelectOpen(false)}
        selectedStage={hud.stageId}
        activeTargetTimeSec={hud.targetTimeSec}
        progress={progress}
        livingCourseReady={hud.livingCourseReady}
        kitchen2CourseReady={hud.kitchen2CourseReady}
        onSelectStage={handleSelectStage}
        onStartStage={handleStartSelectedStage}
      />

      {/* Mouse House 3D Home Room Modal */}
      <MouseHouseModal
        open={houseOpen}
        onClose={() => setHouseOpen(false)}
        onOpenStageSelect={() => setStageSelectOpen(true)}
        progress={progress}
        onProgressChange={setProgress}
        mouseAssets={mouseHomeAssets}
      />

      {/* 3D Model Inspector / Uploader & Cheese Tuner Modal */}
      <ModelManagerModal
        open={modelsOpen}
        onClose={() => setModelsOpen(false)}
        models={hud.models}
        cheeseConfig={hud.cheeseConfig}
        onUpdateCheeseConfig={handleCheeseConfig}
        onUploadGLB={handleUploadGLB}
      />

      {/* Graphics & Rendering Settings Modal */}
      <GraphicsSettingsModal
        open={graphicsOpen}
        onClose={() => setGraphicsOpen(false)}
        settings={hud.graphicsSettings}
        onSelectPreset={handleSelectGraphicsPreset}
        onUpdateSetting={handleUpdateGraphicsSetting}
      />

      {/* Daily Costume Gacha Modal */}
      <DailyGachaModal
        open={gachaOpen}
        onClose={() => setGachaOpen(false)}
        progress={progress}
        onProgressChange={setProgress}
        onOpenWardrobe={() => setWardrobeOpen(true)}
        onPlayCrank={() => engineRef.current?.playGachaCrank()}
        onPlayDrop={() => engineRef.current?.playGachaDrop()}
        onPlayReveal={(rarity) => engineRef.current?.playGachaReveal(rarity)}
        onPlayEquip={() => engineRef.current?.playEquipPop()}
      />

      {/* Close-Up 3D Wardrobe / Dress-Up Modal */}
      <WardrobeModal
        open={wardrobeOpen}
        onClose={() => setWardrobeOpen(false)}
        progress={progress}
        onProgressChange={setProgress}
        onOpenGacha={() => setGachaOpen(true)}
        mouseAssets={mouseHomeAssets}
        onPlayEquip={() => engineRef.current?.playEquipPop()}
      />
    </div>
  );
}
