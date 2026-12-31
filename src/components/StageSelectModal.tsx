import { useState } from 'react';
import { Play, Star, X, Trophy, Flag, Timer, Lock } from 'lucide-react';
import { BEST_TIME_STORAGE_KEY, STAGE_CONFIGS } from '../game/config';
import {
  MAX_TOTAL_STARS,
  STAGE_ORDER,
  STAGE_TARGET_TIMES,
  countStageStars,
  countTotalEarnedStars,
  getAvailableStars,
  getStageStars,
  isStageUnlocked,
  type ProgressData,
} from '../game/progress';
import type { StageId } from '../game/types';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function readStageBestTime(stageId: StageId): number | null {
  try {
    const raw = window.localStorage.getItem(`${BEST_TIME_STORAGE_KEY}_${stageId}`);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

interface StageSelectModalProps {
  open: boolean;
  onClose: () => void;
  selectedStage: StageId;
  activeTargetTimeSec: number;
  progress: ProgressData;
  livingCourseReady: boolean;
  kitchen2CourseReady: boolean;
  onSelectStage: (stageId: StageId) => void;
  onStartStage: (stageId: StageId) => void;
}

export function StageSelectModal({
  open,
  onClose,
  selectedStage,
  activeTargetTimeSec,
  progress,
  livingCourseReady,
  kitchen2CourseReady,
  onSelectStage,
  onStartStage,
}: StageSelectModalProps) {
  // TODO: 本番リリース前に削除（全ステージをデバッグ表示する一時トグル）
  const [debugShowAll, setDebugShowAll] = useState(false);

  if (!open) return null;

  const totalEarned = countTotalEarnedStars(progress);
  const available = getAvailableStars(progress);
  const selStars = getStageStars(progress, selectedStage);
  const selBest = readStageBestTime(selectedStage);
  const selTarget = activeTargetTimeSec > 0 ? activeTargetTimeSec : STAGE_TARGET_TIMES[selectedStage];
  const selIndex = STAGE_ORDER.indexOf(selectedStage);
  const selNum = selIndex + 1;
  const selReady =
    selectedStage === 'living'
      ? livingCourseReady
      : selectedStage === 'kitchen2'
        ? kitchen2CourseReady
        : true;
  const selUnlocked =
    debugShowAll ||
    isStageUnlocked(progress, selectedStage, livingCourseReady, kitchen2CourseReady);
  const selRevealed = debugShowAll || selIndex === 0 || selStars.goal;
  const selCanPlay = selReady && selUnlocked;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="チーズを探そう"
    >
      <div className="flex w-full max-w-4xl max-h-[90vh] flex-col rounded-3xl bg-[#1d1510] border border-[#f5b301]/30 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#ffd54a] whitespace-nowrap">
              チーズを探そう
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#e8d4be]">
              <span className="inline-flex items-center gap-1 font-bold text-[#ffd54a] font-num">
                <Star className="w-3.5 h-3.5 fill-[#ffd54a] text-[#ffd54a]" />
                累計 {totalEarned} / {MAX_TOTAL_STARS}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="font-num text-[#cbb69b]">所持 {available}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* TODO: 本番リリース前に削除 */}
            <button
              type="button"
              onClick={() => setDebugShowAll((prev) => !prev)}
              aria-pressed={debugShowAll}
              className={`game-btn rounded-xl border border-dashed px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                debugShowAll
                  ? 'border-[#f5b301] bg-[#f5b301]/20 text-[#ffd54a]'
                  : 'border-[#f5b301]/60 bg-transparent text-[#e8c675] hover:bg-[#f5b301]/10'
              }`}
            >
              デバッグ: 全表示 {debugShowAll ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="game-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#fff8ee] hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stage Grid */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
            {STAGE_ORDER.map((sid, index) => {
              const cfg = STAGE_CONFIGS[sid];
              const isSelected = sid === selectedStage;
              const stars = getStageStars(progress, sid);
              const starCount = countStageStars(stars);
              const best = readStageBestTime(sid);
              const target = sid === selectedStage ? selTarget : STAGE_TARGET_TIMES[sid];
              const ready =
                sid === 'living'
                  ? livingCourseReady
                  : sid === 'kitchen2'
                    ? kitchen2CourseReady
                    : true;
              const unlocked =
                debugShowAll ||
                isStageUnlocked(progress, sid, livingCourseReady, kitchen2CourseReady);
              const revealed = debugShowAll || index === 0 || stars.goal;
              const canPlay = ready && unlocked;

              return (
                <button
                  key={sid}
                  type="button"
                  disabled={!canPlay}
                  onClick={() => onSelectStage(sid)}
                  className={`game-btn text-left rounded-2xl p-3 sm:p-3.5 border transition-colors ${
                    isSelected && canPlay
                      ? 'bg-[#352414] border-[#ffd54a] shadow-[0_0_0_1px_#ffd54a]'
                      : canPlay
                        ? 'bg-[#261c15] border-white/10 hover:bg-[#2f2219] hover:border-white/20'
                        : 'bg-[#1a130e] border-white/5 opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-num text-[11px] font-bold text-[#cbb69b] whitespace-nowrap">
                      STAGE {index + 1}
                    </span>
                    {canPlay ? (
                      <div className="flex items-center gap-0.5 shrink-0" aria-label={`獲得星 ${starCount}個`}>
                        {([stars.goal, stars.rank1, stars.time] as const).map((earned, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              earned
                                ? 'fill-[#ffd54a] text-[#ffd54a]'
                                : 'text-[#6a5846]'
                            }`}
                          />
                        ))}
                      </div>
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#75624e] shrink-0" />
                    )}
                  </div>

                  <div
                    className={`mt-1 font-bold text-sm sm:text-base truncate ${
                      revealed && canPlay ? 'text-[#fff8ee]' : canPlay ? 'text-[#ffd54a]' : 'text-[#87745f]'
                    }`}
                  >
                    {!ready && !stars.goal ? '準備中' : revealed ? cfg.nameJa : '？？？'}
                  </div>

                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#cbb69b] font-num">
                    {!ready && !stars.goal ? (
                      <span>GLB未読込</span>
                    ) : !unlocked ? (
                      <span>シークレット</span>
                    ) : !revealed ? (
                      <span className="text-[#e8c675]">未クリア · 挑戦可</span>
                    ) : (
                      <>
                        <span>目標 {formatClock(target)}</span>
                        {best !== null && (
                          <>
                            <span aria-hidden="true" className="text-white/25">
                              ·
                            </span>
                            <span className="text-[#8ce6ba]">{formatClock(best)}</span>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Stage Details & Start Footer */}
        <div className="border-t border-white/10 bg-[#17110d] px-5 py-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-num text-xs font-bold text-[#ffd54a] whitespace-nowrap">
                  STAGE {selNum}
                </span>
                <span className="font-bold text-base text-[#fff8ee] truncate">
                  {selRevealed ? STAGE_CONFIGS[selectedStage].nameJa : '？？？'}
                </span>
                {selRevealed && selBest !== null && (
                  <span className="text-xs text-[#8ce6ba] font-num whitespace-nowrap">
                    ベスト {formatClock(selBest)}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span
                  className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                    selStars.goal ? 'text-[#ffd54a]' : 'text-[#b5a087]'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  ゴール {selStars.goal ? '★' : '☆'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                    selStars.rank1 ? 'text-[#ffd54a]' : 'text-[#b5a087]'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  1位 {selStars.rank1 ? '★' : '☆'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-medium font-num whitespace-nowrap ${
                    selStars.time ? 'text-[#ffd54a]' : 'text-[#b5a087]'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" />
                  {formatClock(selTarget)}以内 {selStars.time ? '★' : '☆'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!selCanPlay}
                onClick={() => onStartStage(selectedStage)}
                className="game-btn flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-2xl bg-[#f5b301] px-6 py-3 text-sm sm:text-base font-black text-[#23160a] shadow-[0_4px_0_#a36800] hover:bg-[#ffc42b] disabled:opacity-45 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                スタート
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
