import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Shirt,
  Footprints,
  Crown,
  Check,
  Clock,
  Info,
  Gift,
  RotateCcw,
  Tv,
} from 'lucide-react';
import {
  COSTUME_BY_ID,
  COSTUMES,
  RARITY_META,
  RARITY_ORDER,
  SLOT_META,
  TOTAL_COSTUMES,
  canPullDailyGacha,
  formatCountdownToNextDay,
  type CostumeDef,
  type CostumeSlot,
  type GachaResult,
} from '../game/costumes';
import { GachaScene, type GachaScenePhase } from '../game/gachaScene';
import {
  equipCostumeItem,
  getCostumeProgress,
  pullAdGacha,
  pullDailyGacha,
  resetDailyGachaLock,
  type ProgressData,
} from '../game/progress';
import { GachaRewardAdModal } from './GachaRewardAdModal';

interface DailyGachaModalProps {
  open: boolean;
  onClose: () => void;
  progress: ProgressData;
  onProgressChange: (next: ProgressData) => void;
  onOpenWardrobe: () => void;
  onPlayCrank?: () => void;
  onPlayDrop?: () => void;
  onPlayReveal?: (rarity: 'N' | 'R' | 'SR' | 'SSR') => void;
  onPlayEquip?: () => void;
}

function SlotIcon({ slot, className = 'w-4 h-4' }: { slot: CostumeSlot; className?: string }) {
  if (slot === 'hat') return <Crown className={className} />;
  if (slot === 'uniform') return <Shirt className={className} />;
  return <Footprints className={className} />;
}

export function DailyGachaModal({
  open,
  onClose,
  progress,
  onProgressChange,
  onOpenWardrobe,
  onPlayCrank,
  onPlayDrop,
  onPlayReveal,
  onPlayEquip,
}: DailyGachaModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GachaScene | null>(null);
  const timersRef = useRef<number[]>([]);

  const [phase, setPhase] = useState<GachaScenePhase>('idle');
  const [result, setResult] = useState<GachaResult | null>(null);
  const [showRates, setShowRates] = useState(false);
  const [adOpen, setAdOpen] = useState(false);
  const [countdown, setCountdown] = useState(() => formatCountdownToNextDay());

  const costumes = getCostumeProgress(progress);
  const canPull = canPullDailyGacha(costumes);

  const lastPulledDef: CostumeDef | null = useMemo(
    () => (costumes.lastPulledId ? COSTUME_BY_ID[costumes.lastPulledId] ?? null : null),
    [costumes.lastPulledId],
  );

  // Refs so 3D canvas tap callback sees latest state without remounting WebGL
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const canPullRef = useRef(canPull);
  canPullRef.current = canPull;
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;
  const onPlayCrankRef = useRef(onPlayCrank);
  onPlayCrankRef.current = onPlayCrank;
  const onPlayDropRef = useRef(onPlayDrop);
  onPlayDropRef.current = onPlayDrop;
  const onPlayRevealRef = useRef(onPlayReveal);
  onPlayRevealRef.current = onPlayReveal;

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const runPullAnimation = useCallback(
    (outcome: { progress: ProgressData; result: GachaResult }) => {
      clearTimers();
      onProgressChangeRef.current(outcome.progress);
      setResult(outcome.result);
      setPhase('cranking');
      sceneRef.current?.setState('cranking', outcome.result.item);
      onPlayCrankRef.current?.();

      const t1 = window.setTimeout(() => {
        setPhase('dropping');
        sceneRef.current?.setState('dropping', outcome.result.item);
        onPlayDropRef.current?.();
      }, 1150);

      const t2 = window.setTimeout(() => {
        setPhase('opening');
        sceneRef.current?.setState('opening', outcome.result.item);
      }, 1900);

      const t3 = window.setTimeout(() => {
        setPhase('result');
        sceneRef.current?.setState('result', outcome.result.item);
        onPlayRevealRef.current?.(outcome.result.item.rarity);
      }, 2480);

      timersRef.current = [t1, t2, t3];
    },
    [],
  );

  const handlePull = useCallback(() => {
    const curPhase = phaseRef.current;
    if (curPhase !== 'idle' || !canPullRef.current) return;
    const outcome = pullDailyGacha(progressRef.current);
    if (!outcome) return;
    runPullAnimation(outcome);
  }, [runPullAnimation]);

  const handleAdComplete = useCallback(() => {
    setAdOpen(false);
    const outcome = pullAdGacha(progressRef.current);
    runPullAnimation(outcome);
  }, [runPullAnimation]);

  // Reset modal lifecycle & tick countdown timer
  useEffect(() => {
    if (!open) {
      clearTimers();
      setPhase('idle');
      setResult(null);
      setShowRates(false);
      setAdOpen(false);
      return;
    }
    setCountdown(formatCountdownToNextDay());
    const interval = window.setInterval(() => {
      setCountdown(formatCountdownToNextDay());
    }, 1000);
    return () => {
      window.clearInterval(interval);
      clearTimers();
    };
  }, [open]);

  // Mount dedicated 3D Gachapon WebGL scene while modal is open
  useEffect(() => {
    if (!open || !mountRef.current) return;
    const gs = new GachaScene(mountRef.current, () => {
      if (canPullRef.current && phaseRef.current === 'idle') {
        handlePull();
      }
    });
    sceneRef.current = gs;

    // If today's gacha was already pulled, showcase the machine + last 3D costume floating out of an opened capsule!
    const curCostumes = getCostumeProgress(progressRef.current);
    const alreadyPulled = !canPullDailyGacha(curCostumes);
    if (alreadyPulled && curCostumes.lastPulledId && COSTUME_BY_ID[curCostumes.lastPulledId]) {
      gs.setState('result', COSTUME_BY_ID[curCostumes.lastPulledId]);
    } else {
      gs.setState('idle', null);
    }

    return () => {
      gs.dispose();
      sceneRef.current = null;
    };
  }, [open, handlePull]);

  if (!open) return null;

  const isBusy = phase === 'cranking' || phase === 'dropping' || phase === 'opening';
  const activeItem = result?.item ?? (!canPull ? lastPulledDef : null);
  const activeRarityMeta = activeItem ? RARITY_META[activeItem.rarity] : null;
  const activeIsEquipped = activeItem ? costumes.equipped[activeItem.slot] === activeItem.id : false;

  const handleEquipActive = () => {
    if (!activeItem) return;
    onPlayEquip?.();
    const next = equipCostumeItem(progress, activeItem.slot, activeItem.id);
    onProgressChange(next);
  };

  const handleResetDebug = () => {
    clearTimers();
    const next = resetDailyGachaLock(progress);
    onProgressChange(next);
    setResult(null);
    setPhase('idle');
    setShowRates(false);
    sceneRef.current?.setState('idle', null);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#1c130e] text-[#fff8ee]"
      role="dialog"
      aria-modal="true"
      aria-label="本日のガチャ"
    >
      {/* Full-bleed live 3D Gachapon Scene Canvas */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Subtle top & bottom gradient scrims keeping the 3D machine wide open */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-[#120b07]/88 via-[#120b07]/40 to-transparent"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-56 bg-gradient-to-t from-[#120b07]/95 via-[#120b07]/62 to-transparent"
        aria-hidden="true"
      />

      {/* Top Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3 sm:px-6 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ffe27a] to-[#e09400] text-[#241406] shadow-lg">
            <Gift className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold leading-tight text-[#ffe58f] drop-shadow">
              本日のガチャ
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-[#e8d6be] font-num">
              <span>1日1回 無料</span>
              <span className="text-white/30">·</span>
              <span>
                収集 {costumes.ownedIds.length}/{TOTAL_COSTUMES}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowRates((v) => !v)}
            className={`game-btn flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold backdrop-blur-md transition-colors ${
              showRates
                ? 'border-[#ffd854]/80 bg-[#402e17]/95 text-[#ffe58f]'
                : 'border-white/18 bg-[#1a120d]/76 text-[#f2e2cb] hover:bg-[#2a1e15]/90'
            }`}
          >
            <Info className="h-3.5 w-3.5" />
            <span>提供割合</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isBusy) onClose();
            }}
            disabled={isBusy}
            aria-label="閉じる"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/18 bg-[#1a120d]/76 text-[#f2e2cb] backdrop-blur-md hover:bg-[#2a1e15]/90 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Subtle hint pill under header */}
      {!showRates && phase === 'idle' && (
        <div className="pointer-events-none relative z-20 flex justify-center px-4">
          <div className="rounded-full border border-white/14 bg-[#18100b]/68 px-3.5 py-1 text-[11px] font-medium text-[#f1e2cc] backdrop-blur-sm">
            {canPull ? '横ドラッグで360°回転 · ガチャ台をタップでも回せます' : '横ドラッグで角度を変えられます'}
          </div>
        </div>
      )}

      {/* Spacer keeping center 3D scene completely unobstructed */}
      <div className="flex-1" />

      {/* Rates / Lineup Overlay Drawer */}
      {showRates && (
        <div className="fixed inset-x-3 bottom-4 top-16 z-30 mx-auto flex max-w-md flex-col overflow-hidden rounded-3xl border border-[#ffd854]/40 bg-[#1e150f]/95 shadow-2xl backdrop-blur-lg">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 shrink-0">
            <span className="text-sm font-bold text-[#ffe58f]">提供割合・全{TOTAL_COSTUMES}種ラインナップ</span>
            <button
              type="button"
              onClick={() => setShowRates(false)}
              className="rounded-lg bg-white/10 p-1.5 text-[#f2e2cb] hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            <div className="rounded-2xl border border-white/12 bg-black/28 p-3.5">
              <div className="mb-2 text-xs font-bold text-[#ffe58f]">レア度別 提供割合</div>
              <div className="grid grid-cols-2 gap-2">
                {RARITY_ORDER.map((r) => {
                  const meta = RARITY_META[r];
                  return (
                    <div
                      key={r}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
                    >
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${meta.badgeClass}`}>
                        {r}
                      </span>
                      <span className="font-num font-bold text-[#fff5e2]">{meta.weightPct}%</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-[#cbb69b]">
                すべての衣装は見た目専用です。能力や走る速さは変化しません。
              </p>
            </div>

            {(['hat', 'uniform', 'shoes'] as CostumeSlot[]).map((slot) => (
              <div key={slot}>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#e9d5b7]">
                  <SlotIcon slot={slot} className="w-3.5 h-3.5 text-[#ffd854]" />
                  <span>{SLOT_META[slot].labelJa}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {COSTUMES.filter((c) => c.slot === slot).map((item) => {
                    const owned = costumes.ownedIds.includes(item.id);
                    const rm = RARITY_META[item.rarity];
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                          owned
                            ? 'border-[#ffd854]/45 bg-[#322417]'
                            : 'border-white/8 bg-black/22 opacity-75'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                          style={{ backgroundColor: item.primaryHex }}
                        />
                        <span className="flex-1 truncate font-medium text-[#fff5e4]">
                          {item.nameJa}
                        </span>
                        <span className={`shrink-0 text-[9px] font-black ${rm.textClass}`}>
                          {item.rarity}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Floating Controls / Result Card */}
      <div className="relative z-20 mx-auto w-full max-w-md px-4 pb-6 pt-2 sm:pb-8 shrink-0">
        {phase === 'result' && result ? (
          <div className="rounded-3xl border border-[#ffe596]/45 bg-[#1b120d]/90 p-4 text-center shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-center gap-2">
              <span
                className={`rounded-md px-2.5 py-0.5 text-xs font-black shadow ${RARITY_META[result.item.rarity].badgeClass}`}
              >
                {result.item.rarity} · {RARITY_META[result.item.rarity].labelJa}
              </span>
              {result.isNew ? (
                <span className="rounded-md bg-[#ffe26a] px-2 py-0.5 text-[10px] font-black text-[#2b1803] shadow">
                  NEW!
                </span>
              ) : (
                <span className="rounded-md bg-white/14 px-2 py-0.5 text-[10px] font-bold text-[#e5d4bc]">
                  獲得済み
                </span>
              )}
            </div>
            <h3 className="mt-1.5 font-display text-2xl font-extrabold text-[#fff8ee]">
              {result.item.nameJa}
            </h3>
            <p className="mt-0.5 text-xs text-[#d6c2a5]">
              {SLOT_META[result.item.slot].labelJa} · {result.item.descJa}
            </p>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleEquipActive}
                disabled={activeIsEquipped}
                className={`game-btn flex items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-black shadow-lg ${
                  activeIsEquipped
                    ? 'border border-[#7be6b4]/50 bg-[#1e3529] text-[#9af2c8]'
                    : 'bg-gradient-to-b from-[#ffe27a] to-[#e49a00] text-[#241305]'
                }`}
              >
                <Check className="h-4 w-4" />
                <span>{activeIsEquipped ? '着用中' : '今すぐ着る'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWardrobe();
                }}
                className="game-btn flex items-center justify-center gap-1.5 rounded-2xl border border-[#ffd854]/45 bg-white/12 py-3 text-sm font-bold text-[#fff6e6] hover:bg-white/20"
              >
                <Shirt className="h-4 w-4 text-[#ffd854]" />
                <span>ドレスルームへ</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAdOpen(true)}
              className="game-btn mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl border border-[#ffe28a]/55 bg-gradient-to-r from-[#b45309]/90 via-[#d97706]/90 to-[#b45309]/90 py-2.5 text-xs font-black text-[#fff9e8] shadow-lg hover:brightness-110"
            >
              <Tv className="h-4 w-4 text-[#ffe58f]" />
              <span>広告を見て1回まわす</span>
            </button>
            <div className="mt-2.5 flex items-center justify-center gap-3 text-[11px] text-[#cbb69b] font-num">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                <span>次の無料ガチャまで {countdown}</span>
              </span>
              <button
                type="button"
                onClick={handleResetDebug}
                className="game-btn flex items-center gap-1 rounded-lg border border-white/18 bg-white/10 px-2 py-1 font-sans text-[10px] font-bold text-[#ffe29a] hover:bg-white/20"
              >
                <RotateCcw className="h-3 w-3" />
                <span>リセット</span>
              </button>
            </div>
          </div>
        ) : canPull || isBusy ? (
          <div className="space-y-2 text-center">
            <button
              type="button"
              disabled={isBusy}
              onClick={handlePull}
              className="game-btn home-cta-primary flex w-full items-center justify-center gap-2 rounded-2xl border border-[#fff0b3]/70 py-3.5 text-base font-black text-[#231407] disabled:opacity-75"
            >
              <Sparkles className="h-5 w-5" />
              <span>
                {phase === 'cranking'
                  ? 'ハンドルを回しています…'
                  : phase === 'dropping'
                    ? 'カプセルが落ちてきた！'
                    : phase === 'opening'
                      ? 'カプセル開封中…'
                      : '今日の1回を回す！'}
              </span>
            </button>
            <p className="text-[11px] text-[#e5d4bc]/90 drop-shadow">
              帽子・ユニフォーム・靴 全{TOTAL_COSTUMES}種（能力変化なし）
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 rounded-3xl border border-white/14 bg-[#1b120d]/88 p-4 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#ffd854]">
                <Clock className="h-4 w-4" />
                <span>本日は獲得済み</span>
              </div>
              <div className="font-num text-sm font-bold text-[#fff8ee]">
                次まで {countdown}
              </div>
            </div>

            {activeItem && activeRarityMeta && (
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${activeRarityMeta.borderClass}`}
                    style={{
                      background: `linear-gradient(135deg, ${activeItem.primaryHex}, ${activeItem.secondaryHex})`,
                    }}
                  >
                    <SlotIcon slot={activeItem.slot} className="h-5 w-5 text-white drop-shadow" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#cbb69b]">前回の獲得</span>
                      <span className={`text-[10px] font-black ${activeRarityMeta.textClass}`}>
                        {activeItem.rarity}
                      </span>
                    </div>
                    <div className="truncate text-sm font-bold text-[#fff6e6]">
                      {activeItem.nameJa}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleEquipActive}
                  disabled={activeIsEquipped}
                  className={`game-btn shrink-0 rounded-xl px-3 py-2 text-xs font-black ${
                    activeIsEquipped
                      ? 'bg-[#1e3529] text-[#9af2c8]'
                      : 'bg-[#f5b301] text-[#241405]'
                  }`}
                >
                  {activeIsEquipped ? '着用中' : '着る'}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setAdOpen(true)}
              className="game-btn home-cta-primary flex w-full items-center justify-center gap-2 rounded-2xl border border-[#fff0b3]/70 py-3 text-sm font-black text-[#231407]"
            >
              <Tv className="h-4 w-4" />
              <span>広告を見て1回まわす</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWardrobe();
                }}
                className="game-btn flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[#ffd854]/45 bg-white/10 py-2.5 text-xs font-bold text-[#fff6e6] hover:bg-white/18"
              >
                <Shirt className="h-4 w-4 text-[#ffd854]" />
                <span>ドレスルーム</span>
              </button>
              <button
                type="button"
                onClick={handleResetDebug}
                className="game-btn flex w-full items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/8 py-2.5 text-xs font-bold text-[#ffe29a] hover:bg-white/16"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>ガチャリセット</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <GachaRewardAdModal
        open={adOpen}
        onCancel={() => setAdOpen(false)}
        onComplete={handleAdComplete}
      />
    </div>
  );
}
