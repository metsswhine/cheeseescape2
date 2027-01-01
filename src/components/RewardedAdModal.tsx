import { useEffect, useState } from 'react';
import { Crown, Sparkles, Tv, X, CheckCircle2 } from 'lucide-react';
import type { RareUpgradeDef } from '../game/houseData';

interface RewardedAdModalProps {
  target: RareUpgradeDef | null;
  onCancel: () => void;
  onComplete: (rare: RareUpgradeDef) => void;
}

const AD_DURATION_SEC = 5;

/**
 * Rewarded ad preview player seam.
 * In production builds, swap the timer flow here with your native AdMob / rewarded video SDK callback.
 */
export function RewardedAdModal({ target, onCancel, onComplete }: RewardedAdModalProps) {
  const [elapsed, setElapsed] = useState(0);
  const [confirmExit, setConfirmExit] = useState(false);

  useEffect(() => {
    if (!target) {
      setElapsed(0);
      setConfirmExit(false);
      return;
    }
    setElapsed(0);
    setConfirmExit(false);
    const start = performance.now();
    const id = window.setInterval(() => {
      const sec = Math.min(AD_DURATION_SEC, (performance.now() - start) / 1000);
      setElapsed(sec);
      if (sec >= AD_DURATION_SEC) {
        window.clearInterval(id);
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [target]);

  if (!target) return null;

  const remaining = Math.max(0, Math.ceil(AD_DURATION_SEC - elapsed));
  const progressPct = Math.min(100, (elapsed / AD_DURATION_SEC) * 100);
  const finished = elapsed >= AD_DURATION_SEC;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="広告視聴でレアアイテムを解放"
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-[#f5c75d]/55 bg-gradient-to-b from-[#251b14] via-[#17110d] to-[#120d0a] shadow-[0_24px_70px_rgba(0,0,0,0.85)]">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-wider text-[#ffd873]">
            <Tv className="h-3.5 w-3.5" />
            <span>{finished ? '視聴完了！' : `広告プレビュー 残り ${remaining} 秒`}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (finished) onComplete(target);
              else setConfirmExit(true);
            }}
            aria-label="閉じる"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-[#f3e4cd] hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Rich animated sponsor preview showcase */}
        <div className="relative overflow-hidden px-5 py-7 text-center">
          <div
            className="pointer-events-none absolute -inset-12 opacity-30 blur-3xl"
            style={{
              background: `radial-gradient(circle at 50% 45%, ${target.accentHex}, transparent 68%)`,
            }}
          />

          <div className="relative mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl border-2 border-[#ffe28a]/75 shadow-[0_0_32px_rgba(245,199,93,0.45)]"
            style={{
              background: `linear-gradient(135deg, ${target.swatchHex}, ${target.accentHex})`,
            }}
          >
            {finished ? (
              <CheckCircle2 className="h-10 w-10 text-white drop-shadow-md" />
            ) : (
              <Crown className="h-10 w-10 text-white drop-shadow-md animate-pulse" />
            )}
          </div>

          <div className="relative inline-flex items-center gap-1 rounded-full border border-[#ffd873]/50 bg-[#ffd873]/15 px-3 py-0.5 text-[10px] font-black tracking-widest text-[#ffe59c]">
            <Sparkles className="h-3 w-3" />
            {target.rarityTag} ・ {target.subtitleJa}
          </div>

          <h3 className="relative mt-2.5 font-display text-xl font-bold text-[#fff8ee]">
            {target.nameJa}
          </h3>
          <p className="relative mt-1.5 text-xs leading-relaxed text-[#d9c7b0]">
            {target.descJa}
          </p>

          <p className="relative mt-4 rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-[10px] text-[#baa68f]">
            プレビュー用テスト広告（本番では動画広告が再生されます）
          </p>
        </div>

        {/* Progress track */}
        <div className="h-1.5 w-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-[#d69824] via-[#ffd86b] to-[#fff2be] transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Action footer */}
        <div className="p-4">
          {finished ? (
            <button
              type="button"
              onClick={() => onComplete(target)}
              className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#ffe287] to-[#e0a21c] py-3 text-sm font-black text-[#261606] shadow-[0_6px_22px_rgba(245,190,60,0.45)] hover:brightness-105"
            >
              <Sparkles className="h-4 w-4" />
              レアアイテムを受け取る！
            </button>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/5 py-2.5 text-center text-xs font-bold text-[#d8c4aa]">
              視聴完了まであと <span className="font-num text-sm text-[#ffd873]">{remaining}</span> 秒…
            </div>
          )}
        </div>

        {/* Confirm early close */}
        {confirmExit && !finished && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/78 p-5 backdrop-blur-sm">
            <div className="w-full rounded-2xl border border-white/15 bg-[#221912] p-4 text-center shadow-2xl">
              <p className="text-sm font-bold text-[#fff8ee]">途中で閉じますか？</p>
              <p className="mt-1 text-[11px] text-[#cbb69b]">
                最後まで視聴するとレアアイテムが解放されます。
              </p>
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="game-btn rounded-xl bg-white/10 py-2 text-xs font-bold text-[#fff8ee] hover:bg-white/20"
                >
                  閉じる
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmExit(false)}
                  className="game-btn rounded-xl bg-[#f5b301] py-2 text-xs font-black text-[#23160a]"
                >
                  視聴を続ける
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
