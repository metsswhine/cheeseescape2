import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, ArrowUp, Volume2, VolumeX, Box, Sparkles, Zap } from 'lucide-react';
import type { GraphicsPreset, HudSnapshot } from '../game/types';
import mouseGrayImg from '../assets/images/mouse_closeup_gray_1798362514465.jpg';
import mouseCreamImg from '../assets/images/mouse_closeup_cream_1798362516567.jpg';
import mouseBrownImg from '../assets/images/mouse_closeup_brown_1798362517565.jpg';
import mouseWhiteImg from '../assets/images/mouse_closeup_white_1798362518082.jpg';
import cheeseHeroImg from '../assets/images/cheese_closeup_hero_1798362516875.jpg';

const CUTIN_IMAGES = [
  mouseGrayImg,
  mouseCreamImg,
  mouseBrownImg,
  mouseWhiteImg,
  cheeseHeroImg,
];

interface GameHudProps {
  hud: HudSnapshot;
  onHoldDir: (dir: -1 | 0 | 1) => void;
  onJump: () => void;
  onActivateCheeseBoost: () => void;
  onToggleMute: () => void;
  onOpenModels: () => void;
  onOpenGraphics: () => void;
}

const PRESET_LABEL: Record<GraphicsPreset, string> = {
  auto: '自動',
  high: '高',
  medium: '中',
  low: '低',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function GameHud({
  hud,
  onHoldDir,
  onJump,
  onActivateCheeseBoost,
  onToggleMute,
  onOpenModels,
  onOpenGraphics,
}: GameHudProps) {
  const isReturn = hud.phase === 'return';
  const showControls = hud.gameState === 'outbound' || hud.gameState === 'return';
  const cheeseGaugeFull = hud.cheeseGaugeCount >= hud.cheeseGaugeMax && !hud.cheeseBoostActive;
  const cheeseGaugeRatio = hud.cheeseBoostActive
    ? Math.max(0, Math.min(1, hud.cheeseBoostRemainingSec / Math.max(0.1, hud.cheeseBoostDurationSec)))
    : Math.max(0, Math.min(1, hud.cheeseGaugeCount / Math.max(1, hud.cheeseGaugeMax)));

  // Warm browser image cache so countdown cut-ins appear with zero hitch on frame 1
  useEffect(() => {
    CUTIN_IMAGES.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  return (
    <>
      {/* Fallback red edge danger vignette for low quality (post-processing shader handles medium/high) */}
      {hud.graphicsQuality === 'low' &&
        hud.catDanger > 0.08 &&
        (hud.gameState === 'return' || hud.gameState === 'catReveal') && (
          <div
            className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-150"
            style={{
              opacity: Math.min(0.85, hud.catDanger * 0.9),
              background:
                'radial-gradient(circle at center, rgba(220,38,38,0) 48%, rgba(200,24,24,0.68) 100%)',
            }}
          />
        )}

      {/* Compact Top HUD Strip (strictly <= 15% mobile height) */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-20 px-3 pt-3 sm:px-5 sm:pt-4">
        <div className="mx-auto max-w-xl rounded-2xl bg-[#1f1610]/82 border border-white/12 px-3.5 py-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            {/* Phase + Rank + Time as clean unboxed typography */}
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#fff8ee] whitespace-nowrap">
              <span className="text-[#cbb69b]">{hud.stageNameJa}</span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span className={isReturn ? 'text-[#ff8364]' : 'text-[#ffd043]'}>
                {isReturn ? '復路・逃走' : '往路・チーズ'}
              </span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span>
                <span className="font-num text-base text-[#ffd043]">{hud.playerRank}</span>
                <span className="text-[#cbb69b]">/{hud.totalMice}位</span>
              </span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span className="font-num text-[#f7ead6]">{formatClock(hud.elapsedSec)}</span>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenGraphics}
                title={`描画設定（現在: ${PRESET_LABEL[hud.graphicsSettings.preset]}）`}
                aria-label="描画・画質設定を開く"
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold text-[#ffd043] hover:bg-white/12 hover:text-white transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{PRESET_LABEL[hud.graphicsSettings.preset]}</span>
              </button>
              <button
                type="button"
                onClick={onOpenModels}
                aria-label="3Dモデル設定"
                className="p-1.5 rounded-lg text-[#dfd0ba] hover:bg-white/12 hover:text-white transition-colors"
              >
                <Box className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.muted ? 'サウンドをオン' : 'サウンドをオフ'}
                className="p-1.5 rounded-lg text-[#dfd0ba] hover:bg-white/12 hover:text-white transition-colors"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Course Progress Bar with all 4 mice markers */}
          <div className="mt-2 flex items-center gap-2 text-[10px] font-bold text-[#d8c4a9]">
            <span className="shrink-0">スタート</span>
            <div className="relative flex-1 h-2.5 rounded-full bg-white/15">
              {/* Filled track */}
              <div
                className="absolute top-0 bottom-0 rounded-full transition-all duration-100"
                style={{
                  left: isReturn ? `${(1 - hud.playerProgress) * 100}%` : '0%',
                  right: isReturn ? '0%' : `${(1 - hud.playerProgress) * 100}%`,
                  background: isReturn ? '#ff6b4a' : '#f5b301',
                }}
              />
              {/* 4 mouse positions */}
              {hud.markers.map((m) => (
                <div
                  key={m.id}
                  title={m.nameJa}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-100"
                  style={{
                    left: `${Math.max(2, Math.min(98, m.progress * 100))}%`,
                    width: m.isPlayer ? 13 : 9,
                    height: m.isPlayer ? 13 : 9,
                    backgroundColor: m.eaten ? '#3a1616' : m.color,
                    border: m.eaten
                      ? '1.5px solid #ff4d4d'
                      : m.isPlayer
                        ? '2px solid #1f1610'
                        : '1px solid rgba(31,22,16,0.7)',
                    opacity: m.eaten ? 0.55 : 1,
                    zIndex: m.isPlayer ? 5 : 2,
                  }}
                />
              ))}
            </div>
            <span className="shrink-0 text-[#ffd043]">チーズ</span>
          </div>

          {/* Compact Cheese Gauge Row (collect 3 cheeses -> speed boost button) */}
          <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold">
            <span className={hud.cheeseBoostActive || cheeseGaugeFull ? 'text-[#ffd54a] shrink-0' : 'text-[#cbb69b] shrink-0'}>
              チーズゲージ
            </span>
            <div className="flex items-center gap-1 shrink-0" aria-label={`チーズ ${hud.cheeseGaugeCount}/${hud.cheeseGaugeMax}`}>
              {Array.from({ length: hud.cheeseGaugeMax }).map((_, i) => {
                const filled = hud.cheeseBoostActive || i < hud.cheeseGaugeCount;
                return (
                  <svg
                    key={i}
                    viewBox="0 0 24 20"
                    className="h-3.5 w-4 transition-transform duration-150"
                    style={{ transform: filled ? 'scale(1.08)' : 'scale(0.92)' }}
                    aria-hidden="true"
                  >
                    <path
                      d="M2 16 L12 3 L22 14 L18 18 L2 18 Z"
                      fill={filled ? '#ffd043' : 'rgba(255,255,255,0.12)'}
                      stroke={filled ? '#8f5200' : 'rgba(255,255,255,0.22)'}
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                    {filled && (
                      <>
                        <circle cx="9.5" cy="13.5" r="1.4" fill="#c97b00" />
                        <circle cx="14.5" cy="11.5" r="1.1" fill="#c97b00" />
                      </>
                    )}
                  </svg>
                );
              })}
            </div>
            <div className="relative flex-1 h-2 rounded-full bg-white/12 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 rounded-full transition-all duration-100"
                style={{
                  width: `${cheeseGaugeRatio * 100}%`,
                  background: hud.cheeseBoostActive
                    ? 'linear-gradient(90deg, #ff9900, #ffe156)'
                    : cheeseGaugeFull
                      ? 'linear-gradient(90deg, #f5b301, #fff08a)'
                      : '#f5b301',
                }}
              />
            </div>
            <span className="font-num shrink-0 min-w-[2.4rem] text-right text-[#ffd54a]">
              {hud.cheeseBoostActive
                ? `${hud.cheeseBoostRemainingSec.toFixed(1)}s`
                : cheeseGaugeFull
                  ? 'MAX!'
                  : `${hud.cheeseGaugeCount}/${hud.cheeseGaugeMax}`}
            </span>
          </div>

          {/* Cat Distance & Gimmick feedback row (only when relevant) */}
          {(hud.catActive || hud.statusTag || (hud.gameState === 'return' && !hud.catActive)) && (
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
              {hud.catActive ? (
                <span className={hud.catDanger > 0.55 ? 'text-[#ff7b61]' : hud.isSecretBoss ? 'text-[#9fffe8]' : 'text-[#f3d4a8]'}>
                  {hud.isSecretBoss
                    ? '仮面の大鬼との距離'
                    : hud.stageId === 'jungle'
                      ? 'トラとの距離'
                      : hud.stageId === 'oldhouse'
                        ? '化け猫との距離'
                        : 'ネコとの距離'}{' '}
                  <span className="font-num">{hud.catDistance.toFixed(1)}m</span>
                </span>
              ) : hud.gameState === 'return' && !hud.catActive ? (
                <span className="text-[#ffd043]">
                  チーズ獲得 <span className="font-num">{hud.cheeseClaimedCount}/{hud.totalMice}</span>匹（全員獲得で
                  {hud.stageId === 'jungle'
                    ? 'トラ出現！'
                    : hud.stageId === 'oldhouse'
                      ? '化け猫出現！'
                      : 'ネコ出現！'}
                  ）
                </span>
              ) : (
                <span />
              )}
              {hud.statusTag && (
                <span
                  className={
                    hud.statusTag === '減速トラップ！' ||
                    hud.statusTag === 'ぶつかった！' ||
                    hud.statusTag === '逆走コンベア' ||
                    hud.statusTag === 'クモの巣！' ||
                    hud.statusTag === 'ペタペタスライム！' ||
                    hud.statusTag === 'オイルだまり！' ||
                    hud.statusTag === '金魚すくい！' ||
                    hud.statusTag === '泡のおふろ！' ||
                    hud.statusTag === '呪いのぬかるみ！' ||
                    hud.statusTag === 'こぼれたジュース！' ||
                    hud.statusTag === 'あま〜いシロップ！' ||
                    hud.statusTag === 'こおりの割れ目！' ||
                    hud.statusTag === '泥ぬま！' ||
                    hud.statusTag === '妖怪のよどみ！' ||
                    hud.statusTag === 'あつい湯気と泡！' ||
                    hud.statusTag === 'ふかふかの服の山！'
                      ? 'text-[#ff7b61]'
                      : hud.boostActive
                        ? 'text-[#ffd54a]'
                        : 'text-[#7ee8b7]'
                  }
                >
                  {hud.statusTag}
                </span>
              )}
              {!hud.statusTag && (hud.collectedGoldenCoin || hud.collectedGoldenCheese) && (
                <span className="text-[#ffd54a]">
                  {[
                    hud.collectedGoldenCoin ? 'Gコイン' : '',
                    hud.collectedGoldenCheese ? 'Gチーズ' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  {' 獲得'}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Countdown Overlay + Dramatic Character & Cheese Cut-ins */}
      {hud.gameState === 'countdown' && hud.countdownValue > 0 && (
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
          {/* Subtle dramatic darkening vignette to make cut-ins pop over the 3D scene */}
          <div
            className="absolute inset-0 transition-opacity duration-200"
            style={{
              background:
                hud.countdownValue === 1
                  ? 'radial-gradient(circle at center, rgba(245,179,1,0.22) 0%, rgba(16,10,6,0.58) 72%)'
                  : 'radial-gradient(circle at center, rgba(16,10,6,0.08) 25%, rgba(16,10,6,0.52) 100%)',
            }}
          />

          {/* Count 3..1: First 2 mice (マックス & オリバー) stay visible throughout the countdown */}
          {hud.countdownValue <= 3 && (
            <>
              <div
                key="cutin-tl"
                className="anim-cutin-tl absolute top-24 left-3 sm:top-24 sm:left-8 md:left-14 z-0 w-36 h-36 sm:w-52 sm:h-52 md:w-64 md:h-64 rounded-3xl overflow-hidden border-[3px] border-[#ffd54a] shadow-[0_14px_38px_rgba(0,0,0,0.68)] bg-gradient-to-br from-[#2b384a] to-[#111824]"
              >
                <img
                  src={mouseGrayImg}
                  alt="マックス（あなた）のアップ"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-6 pb-2">
                  <div className="flex items-baseline gap-1.5 text-xs sm:text-sm font-black text-[#fff8ee]">
                    <span>マックス</span>
                    <span className="text-[10px] sm:text-xs font-bold text-[#ffd54a]">あなた</span>
                  </div>
                </div>
              </div>

              <div
                key="cutin-br"
                className="anim-cutin-br absolute bottom-10 right-3 sm:bottom-12 sm:right-8 md:right-14 z-0 w-36 h-36 sm:w-52 sm:h-52 md:w-64 md:h-64 rounded-3xl overflow-hidden border-[3px] border-[#f3d8a8] shadow-[0_14px_38px_rgba(0,0,0,0.68)] bg-gradient-to-br from-[#59401f] to-[#24170a]"
              >
                <img
                  src={mouseCreamImg}
                  alt="オリバーのアップ"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-6 pb-2 text-right">
                  <span className="text-xs sm:text-sm font-black text-[#fff8ee]">オリバー</span>
                </div>
              </div>
            </>
          )}

          {/* Count 2..1: Add remaining 2 mice (レオ & ミリー) so all 4 stay visible together */}
          {hud.countdownValue <= 2 && (
            <>
              <div
                key="cutin-bl"
                className="anim-cutin-bl absolute bottom-10 left-3 sm:bottom-12 sm:left-8 md:left-14 z-0 w-36 h-36 sm:w-52 sm:h-52 md:w-64 md:h-64 rounded-3xl overflow-hidden border-[3px] border-[#e08a4c] shadow-[0_14px_38px_rgba(0,0,0,0.68)] bg-gradient-to-br from-[#5e2d18] to-[#241008]"
              >
                <img
                  src={mouseBrownImg}
                  alt="レオのアップ"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-6 pb-2">
                  <span className="text-xs sm:text-sm font-black text-[#fff8ee]">レオ</span>
                </div>
              </div>

              <div
                key="cutin-tr"
                className="anim-cutin-tr absolute top-24 right-3 sm:top-24 sm:right-8 md:right-14 z-0 w-36 h-36 sm:w-52 sm:h-52 md:w-64 md:h-64 rounded-3xl overflow-hidden border-[3px] border-[#cbe0ff] shadow-[0_14px_38px_rgba(0,0,0,0.68)] bg-gradient-to-br from-[#233352] to-[#11192e]"
              >
                <img
                  src={mouseWhiteImg}
                  alt="ミリーのアップ"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-6 pb-2 text-right">
                  <span className="text-xs sm:text-sm font-black text-[#fff8ee]">ミリー</span>
                </div>
              </div>
            </>
          )}

          {/* Count 1: Dramatic Golden Cheese Close-Up layered ON TOP of all 4 mice */}
          {hud.countdownValue === 1 && (
            <div className="absolute inset-0 z-10 flex items-center justify-center">
              <div
                key="cutin-1-cheese"
                className="anim-cutin-cheese relative w-60 h-60 sm:w-80 sm:h-80 md:w-96 md:h-96 rounded-[2rem] overflow-hidden border-4 border-[#ffd54a] shadow-[0_0_64px_rgba(255,204,51,0.62),0_18px_46px_rgba(0,0,0,0.75)] bg-gradient-to-br from-[#523007] to-[#1f1204]"
              >
                <img
                  src={cheeseHeroImg}
                  alt="黄金チーズのアップ"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
              </div>
            </div>
          )}

          {/* Preserved Center Countdown Numeral floating cleanly on top */}
          <div className="absolute inset-0 z-20 flex items-center justify-center">
            <div
              key={`cd-num-${hud.countdownValue}`}
              className="anim-countdown-num font-display text-8xl sm:text-9xl font-bold text-[#ffd043] drop-shadow-[0_6px_18px_rgba(30,18,8,0.92)]"
              style={{
                WebkitTextStroke: '3px rgba(68, 36, 4, 0.72)',
              }}
            >
              {hud.countdownValue}
            </div>
          </div>
        </div>
      )}

      {/* Celebratory / Drama Event Banner */}
      {hud.banner && (
        <div className="pointer-events-none fixed top-28 left-0 right-0 z-20 flex justify-center px-4">
          <div
            className="rounded-2xl px-6 py-3 text-center shadow-2xl border"
            style={{
              backgroundColor:
                hud.banner.tone === 'cat'
                  ? 'rgba(130, 26, 22, 0.92)'
                  : hud.banner.tone === 'cheese'
                    ? 'rgba(180, 118, 8, 0.92)'
                    : hud.banner.tone === 'clear'
                      ? 'rgba(26, 108, 72, 0.92)'
                      : 'rgba(36, 26, 18, 0.9)',
              borderColor: 'rgba(255, 240, 200, 0.35)',
            }}
          >
            <div className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#fff9ef]">
              {hud.banner.title}
            </div>
            {hud.banner.subtitle && (
              <div className="text-xs sm:text-sm font-medium text-[#ffeed2] mt-0.5">
                {hud.banner.subtitle}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Ergonomic Mobile Touch Controls at Bottom Corners */}
      {showControls && (
        <div className="pointer-events-none fixed bottom-4 left-0 right-0 z-20 px-4 pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-xl items-end justify-between">
            <div className="pointer-events-auto flex items-center gap-2.5">
              <button
                type="button"
                aria-label="左へ移動"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onHoldDir(-1);
                }}
                onPointerUp={() => onHoldDir(0)}
                onPointerLeave={() => onHoldDir(0)}
                onPointerCancel={() => onHoldDir(0)}
                className="game-btn flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1f1610]/72 border border-white/18 text-[#fff8ee] active:bg-[#f5b301] active:text-[#1f1610] select-none touch-none"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
              <button
                type="button"
                aria-label="右へ移動"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onHoldDir(1);
                }}
                onPointerUp={() => onHoldDir(0)}
                onPointerLeave={() => onHoldDir(0)}
                onPointerCancel={() => onHoldDir(0)}
                className="game-btn flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1f1610]/72 border border-white/18 text-[#fff8ee] active:bg-[#f5b301] active:text-[#1f1610] select-none touch-none"
              >
                <ChevronRight className="w-7 h-7" />
              </button>
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-2.5">
              {cheeseGaugeFull && (
                <button
                  type="button"
                  aria-label="チーズブースト発動"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onActivateCheeseBoost();
                  }}
                  className="game-btn flex h-12 px-4 items-center justify-center gap-1.5 rounded-2xl border-2 border-[#fff3b0] text-[#261404] font-black text-sm shadow-[0_6px_22px_rgba(255,196,0,0.58)] active:scale-95 whitespace-nowrap"
                  style={{
                    background: 'linear-gradient(135deg, #ffe05c 0%, #ffaa00 100%)',
                  }}
                >
                  <Zap className="w-4 h-4 fill-[#261404]" />
                  <span>チーズブースト！</span>
                </button>
              )}
              <button
                type="button"
                aria-label="ジャンプ"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onJump();
                }}
                className="game-btn flex h-14 px-5 items-center justify-center gap-1 rounded-2xl bg-[#f5b301]/90 border border-[#fff2c2]/50 text-[#1f1610] font-bold text-sm shadow-lg"
              >
                <ArrowUp className="w-5 h-5" />
                ジャンプ
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
