import { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import { CheeseEscapeEngine } from './game/gameEngine';
import { DEFAULT_CHEESE_ATTACH_CONFIG, STAGE_CONFIGS } from './game/config';
import {
  MAX_TOTAL_STARS,
  STAGE_TARGET_TIMES,
  countTotalEarnedStars,
  getAvailableStars,
  getStageStars,
  loadProgress,
  type ProgressData,
} from './game/progress';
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

  const handleStart = () => {
    setStageSelectOpen(false);
    setHouseOpen(false);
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
    return 'kitchen';
  };
  const handleNextStage = () => {
    const next = getNextStage(hud.stageId);
    engineRef.current?.selectStage(next);
    engineRef.current?.startGame();
  };
  const handleHoldDir = (dir: -1 | 0 | 1) => engineRef.current?.setHoldDir(dir);
  const handleJump = () => engineRef.current?.jump();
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

  const missingCount = (['course', 'mouse', 'cheese'] as ModelSlot[]).filter(
    (s) => hud.models[s].status !== 'loaded',
  ).length;
  const totalEarnedStars = countTotalEarnedStars(progress);
  const availableStars = getAvailableStars(progress);
  const nextStageId = getNextStage(hud.stageId);
  const nextStageRevealed = nextStageId === 'kitchen' || getStageStars(progress, nextStageId).goal;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1b140f]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Title Screen */}
      {hud.gameState === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
          {/* Top bar: cumulative star readout (left) + model/audio controls (right) */}
          <div className="flex items-start justify-between gap-3">
            <div className="pointer-events-auto flex flex-col rounded-xl bg-[#1f1610]/78 border border-white/12 px-3.5 py-2 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-[#ffd54a] font-num whitespace-nowrap">
                <Star className="w-4 h-4 fill-[#ffd54a] text-[#ffd54a]" />
                <span>
                  {totalEarnedStars} / {MAX_TOTAL_STARS}
                </span>
              </div>
              <div className="text-[11px] text-[#d9c5ab] font-num whitespace-nowrap">
                所持 ☆{availableStars}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGraphicsOpen(true)}
                aria-label="描画・画質設定を開く"
                className="pointer-events-auto game-btn flex items-center gap-1.5 rounded-xl bg-[#1f1610]/80 border border-white/15 px-3 py-2 text-xs font-bold text-[#f7ead6] hover:bg-[#2c2017] whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-[#ffd043]" />
                画質:
                {hud.graphicsSettings.preset === 'auto'
                  ? '自動'
                  : hud.graphicsSettings.preset === 'high'
                    ? '高'
                    : hud.graphicsSettings.preset === 'medium'
                      ? '中'
                      : '低'}
              </button>
              <button
                type="button"
                onClick={() => setModelsOpen(true)}
                className="pointer-events-auto game-btn flex items-center gap-1.5 rounded-xl bg-[#1f1610]/80 border border-white/15 px-3 py-2 text-xs font-bold text-[#f7ead6] hover:bg-[#2c2017] whitespace-nowrap"
              >
                <Box className="w-4 h-4 text-[#ffd043]" />
                3Dモデル設定
              </button>
              <button
                type="button"
                onClick={handleMute}
                aria-label={hud.muted ? 'サウンドをオン' : 'サウンドをオフ'}
                className="pointer-events-auto game-btn flex items-center justify-center rounded-xl bg-[#1f1610]/80 border border-white/15 p-2 text-[#f7ead6] hover:bg-[#2c2017]"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Center-bottom playful title & two main menu buttons leaving the 3D scene open */}
          <div className="mx-auto w-full max-w-md text-center pb-4 sm:pb-8">
            <h1
              className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#ffd54a]"
              style={{
                textShadow: '0 4px 0 #6e3d06, 0 12px 28px rgba(24,14,6,0.75)',
              }}
            >
              CHEESE ESCAPE
            </h1>
            <p className="mt-2 text-sm sm:text-base font-bold text-[#fff8ee] drop-shadow-[0_2px_8px_rgba(20,12,6,0.9)]">
              チーズを抱えて、ネコから逃げ切れ！
            </p>

            {/* Primary home navigation: Stage Select & Mouse House */}
            <div className="mt-6 flex items-center justify-center gap-3 max-w-sm mx-auto">
              <button
                type="button"
                onClick={() => setStageSelectOpen(true)}
                className="pointer-events-auto game-btn flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#f5b301] px-5 py-4 text-base font-black text-[#23160a] shadow-[0_6px_0_#a36800,0_14px_26px_rgba(0,0,0,0.45)] hover:bg-[#ffc42b] whitespace-nowrap"
              >
                <Map className="w-5 h-5" />
                ステージ選択
              </button>
              <button
                type="button"
                onClick={() => setHouseOpen(true)}
                className="pointer-events-auto game-btn flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1f1610]/88 border border-[#ffd54a]/50 px-5 py-4 text-base font-bold text-[#fff8ee] shadow-[0_6px_0_#110c08,0_14px_26px_rgba(0,0,0,0.45)] hover:bg-[#2e2117] whitespace-nowrap"
              >
                <Home className="w-5 h-5 text-[#ffd54a]" />
                ネズミの家
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center gap-1 text-xs font-medium text-[#f5e6cf] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              <div>左右ドラッグで微調整移動 · 上スワイプでジャンプ</div>
              {missingCount > 0 && hud.models.course.status !== 'loading' && (
                <button
                  type="button"
                  onClick={() => setModelsOpen(true)}
                  className="pointer-events-auto mt-1 underline decoration-[#ffd54a]/60 underline-offset-2 text-[11px] text-[#ffe0a3] hover:text-white"
                >
                  GLB未添付（{missingCount}件）・プレビュー表示中 → モデルを読み込む
                </button>
              )}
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
              食べられた…
            </h2>
            <p className="mt-2 text-sm text-[#e8d4be]">
              {hud.stageId === 'jungle'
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
                ステージ選択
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
                  ネズミの家
                </button>
                <button
                  type="button"
                  onClick={() => setStageSelectOpen(true)}
                  className="game-btn flex items-center justify-center gap-1.5 rounded-2xl bg-white/15 py-2.5 text-xs font-bold text-[#fff8ee] hover:bg-white/22 whitespace-nowrap"
                >
                  <Map className="w-4 h-4" />
                  ステージ選択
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

      {/* Mouse House Upgrade Room Modal */}
      <MouseHouseModal
        open={houseOpen}
        onClose={() => setHouseOpen(false)}
        progress={progress}
        onProgressChange={setProgress}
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
    </div>
  );
}
