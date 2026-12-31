import { useEffect, useRef, useState } from 'react';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
  Star,
  Map,
  Check,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Layers,
  BrickWall,
  Armchair,
  Flower2,
  Lightbulb,
  X,
  SkipForward,
  Hammer,
} from 'lucide-react';
import {
  HOUSE_CATEGORIES,
  HOUSE_ITEMS,
  HOUSE_MAX_COMPLETION_COUNT,
  HOUSE_MAX_LEVEL,
  HOUSE_TIER_SLOTS,
  getHouseCompletionCount,
  type HouseCategory,
  type HouseItemDef,
  type HouseSlotDef,
} from '../game/houseData';
import { MouseHomeScene } from '../game/mouseHomeScene';
import {
  MAX_TOTAL_STARS,
  countTotalEarnedStars,
  getAvailableStars,
  isHouseItemOwned,
  purchaseHouseItem,
  upgradeHouseSlot,
  type HouseSlot,
  type ProgressData,
} from '../game/progress';
import type { ProceduralTextureSet } from '../game/textures';

interface MouseHouseModalProps {
  open: boolean;
  onClose: () => void;
  onOpenStageSelect?: () => void;
  progress: ProgressData;
  onProgressChange: (next: ProgressData) => void;
  mouseAssets: { mouseGLTF: GLTF | null; textures: ProceduralTextureSet } | null;
}

interface PendingConfirm {
  labelJa: string;
  descJa: string;
  cost: number;
  swatchHex: string;
  kind: 'tier' | 'item';
  slot?: HouseSlot;
  itemId?: string;
}

const CAT_ICONS: Record<HouseCategory, typeof Layers> = {
  floor: Layers,
  wall: BrickWall,
  furniture: Armchair,
  decoration: Flower2,
  lighting: Lightbulb,
};

export function MouseHouseModal({
  open,
  onClose,
  onOpenStageSelect,
  progress,
  onProgressChange,
  mouseAssets,
}: MouseHouseModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<MouseHomeScene | null>(null);

  const [activeCategory, setActiveCategory] = useState<HouseCategory>('floor');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [confirmTarget, setConfirmTarget] = useState<PendingConfirm | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [renovationBanner, setRenovationBanner] = useState<string | null>(null);
  const prevDrawerBeforeRenoRef = useRef(true);

  // Mount live 3D Mouse Home room whenever modal opens
  useEffect(() => {
    if (!open || !mountRef.current || !mouseAssets) return;
    const room = new MouseHomeScene(
      mountRef.current,
      progress,
      mouseAssets.mouseGLTF,
      mouseAssets.textures,
    );
    room.onRenovationChange = (st) => {
      if (st?.active) {
        setRenovationBanner(st.labelJa);
        setDrawerOpen((cur) => {
          prevDrawerBeforeRenoRef.current = cur;
          return false;
        });
      } else {
        setRenovationBanner(null);
        setDrawerOpen(prevDrawerBeforeRenoRef.current);
      }
    };
    sceneRef.current = room;
    return () => {
      room.onRenovationChange = undefined;
      room.dispose();
      sceneRef.current = null;
      setRenovationBanner(null);
    };
    // Mount once per open session; progress updates flow through the separate effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mouseAssets]);

  // Sync progress changes immediately into the live 3D scene with interactive renovation choreography
  useEffect(() => {
    sceneRef.current?.applyProgress(progress, true);
  }, [progress]);

  // Keep the 3D room framed right above the bottom dock on portrait phones
  useEffect(() => {
    sceneRef.current?.setDockOpen(drawerOpen);
  }, [drawerOpen, open]);

  // Show golden placement preview ring when inspecting a furniture/decor item
  useEffect(() => {
    if (confirmTarget?.kind === 'item' && confirmTarget.itemId) {
      sceneRef.current?.setPreviewHighlight(confirmTarget.itemId);
    } else if (selectedItemId && (activeCategory === 'furniture' || activeCategory === 'decoration')) {
      sceneRef.current?.setPreviewHighlight(selectedItemId);
    } else {
      sceneRef.current?.setPreviewHighlight(null);
    }
  }, [confirmTarget, selectedItemId, activeCategory]);

  // Auto-clear celebratory toast after 2.6s
  useEffect(() => {
    if (!feedback) return;
    const id = window.setTimeout(() => setFeedback(null), 2600);
    return () => window.clearTimeout(id);
  }, [feedback]);

  if (!open) return null;

  const totalEarned = countTotalEarnedStars(progress);
  const available = getAvailableStars(progress);
  const completedCount = getHouseCompletionCount(progress.houseLevels, progress.ownedItems);

  const handleConfirmPurchase = () => {
    if (!confirmTarget) return;
    let next: ProgressData | null = null;
    if (confirmTarget.kind === 'tier' && confirmTarget.slot) {
      next = upgradeHouseSlot(progress, confirmTarget.slot, confirmTarget.cost);
    } else if (confirmTarget.kind === 'item' && confirmTarget.itemId) {
      next = purchaseHouseItem(progress, confirmTarget.itemId, confirmTarget.cost);
    }
    if (next) {
      onProgressChange(next);
      setFeedback(`「${confirmTarget.labelJa}」を反映しました！`);
      sceneRef.current?.setPreviewHighlight(null);
      setSelectedItemId(null);
    }
    setConfirmTarget(null);
  };

  const renderTierPanel = (def: HouseSlotDef) => {
    const lv = Math.min(HOUSE_MAX_LEVEL, Math.max(0, progress.houseLevels[def.slot] ?? 0));
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {([1, 2, 3] as const).map((tierNum) => {
          const tier = def.tiers[tierNum];
          const owned = lv >= tierNum;
          const isNext = lv === tierNum - 1;
          const locked = lv < tierNum - 1;
          const affordable = available >= tier.cost;
          return (
            <div
              key={tierNum}
              className={`rounded-2xl border p-3 transition-colors ${
                owned
                  ? 'border-[#8ce6ba]/40 bg-[#1f2c24]/85'
                  : isNext
                    ? 'border-[#ffd54a]/55 bg-[#2d2117]/95'
                    : 'border-white/10 bg-[#1b1410]/85 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                    style={{ backgroundColor: tier.swatchHex }}
                  />
                  <span className="text-[11px] font-bold text-[#ffd54a] whitespace-nowrap">
                    LEVEL {tierNum}
                  </span>
                </div>
                {owned ? (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#8ce6ba]">
                    <Check className="w-3.5 h-3.5" />
                    購入済
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 font-num text-xs font-bold text-[#ffd54a]">
                    <Star className="w-3.5 h-3.5 fill-[#ffd54a]" />
                    {tier.cost}
                  </span>
                )}
              </div>
              <div className="mt-1 font-bold text-sm text-[#fff8ee] truncate">{tier.nameJa}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-[#d6c3aa] line-clamp-2">
                {tier.descJa}
              </div>
              {!owned && (
                <button
                  type="button"
                  disabled={!isNext || !affordable}
                  onClick={() =>
                    setConfirmTarget({
                      labelJa: `${def.labelJa} LV.${tierNum}「${tier.nameJa}」`,
                      descJa: tier.descJa,
                      cost: tier.cost,
                      swatchHex: tier.swatchHex,
                      kind: 'tier',
                      slot: def.slot,
                    })
                  }
                  className={`game-btn mt-2.5 w-full rounded-xl py-2 text-xs font-black transition-colors ${
                    isNext && affordable
                      ? 'bg-[#f5b301] text-[#23160a] hover:bg-[#ffc42b]'
                      : 'bg-white/10 text-[#9e8b76] cursor-not-allowed'
                  }`}
                >
                  {locked
                    ? `先に LV.${tierNum - 1} を購入`
                    : affordable
                      ? `☆${tier.cost} でアップグレード`
                      : `星が ${tier.cost - available} 個足りません`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderItemGrid = (category: 'furniture' | 'decoration') => {
    const items: HouseItemDef[] = HOUSE_ITEMS.filter((i) => i.category === category);
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {items.map((item) => {
          const owned = isHouseItemOwned(progress, item.id);
          const affordable = available >= item.cost;
          const highlighted = selectedItemId === item.id;
          return (
            <div
              key={item.id}
              onClick={() => {
                if (!owned) setSelectedItemId(highlighted ? null : item.id);
              }}
              className={`rounded-2xl border p-2.5 transition-colors cursor-pointer ${
                owned
                  ? 'border-[#8ce6ba]/35 bg-[#1f2c24]/85'
                  : highlighted
                    ? 'border-[#ffd54a] bg-[#362619]/95'
                    : 'border-white/10 bg-[#231a13]/92 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className="h-4 w-4 shrink-0 rounded-md border border-white/30"
                  style={{ backgroundColor: item.swatchHex }}
                />
                {owned ? (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#8ce6ba]">
                    <Check className="w-3 h-3" />
                    済
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 font-num text-xs font-bold text-[#ffd54a]">
                    <Star className="w-3 h-3 fill-[#ffd54a]" />
                    {item.cost}
                  </span>
                )}
              </div>
              <div className="mt-1 font-bold text-xs sm:text-sm text-[#fff8ee] truncate">
                {item.nameJa}
              </div>
              <div className="mt-0.5 text-[10px] leading-snug text-[#cbb69b] line-clamp-2">
                {item.behaviorHintJa}
              </div>
              {!owned && (
                <button
                  type="button"
                  disabled={!affordable}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedItemId(item.id);
                    setConfirmTarget({
                      labelJa: item.nameJa,
                      descJa: item.descJa,
                      cost: item.cost,
                      swatchHex: item.swatchHex,
                      kind: 'item',
                      itemId: item.id,
                    });
                  }}
                  className={`game-btn mt-2 w-full rounded-xl py-1.5 text-[11px] font-black transition-colors ${
                    affordable
                      ? 'bg-[#f5b301] text-[#23160a] hover:bg-[#ffc42b]'
                      : 'bg-white/10 text-[#9e8b76] cursor-not-allowed'
                  }`}
                >
                  {affordable ? '購入' : '星不足'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const activeTierDef = HOUSE_TIER_SLOTS.find((s) => s.category === activeCategory);

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#1a120d]"
      role="dialog"
      aria-modal="true"
      aria-label="ネズミの部屋"
    >
      {/* Full-viewport 3D Isometric Mouse Home Room */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top HUD Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3 bg-gradient-to-b from-black/68 via-black/32 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="rounded-2xl bg-[#1d1510]/88 backdrop-blur-md border border-[#f5b301]/35 px-3 py-1.5 flex items-center gap-2.5 shadow-lg">
            <span className="inline-flex items-center gap-1 font-num text-sm sm:text-base font-black text-[#ffd54a]">
              <Star className="w-4 h-4 fill-[#ffd54a] text-[#ffd54a]" />
              {available}
            </span>
            <span className="h-3.5 w-px bg-white/15" />
            <span className="font-num text-[11px] sm:text-xs text-[#e8d4be] whitespace-nowrap">
              累計 {totalEarned}/{MAX_TOTAL_STARS}
            </span>
            <span className="hidden sm:inline h-3.5 w-px bg-white/15" />
            <span className="hidden sm:inline font-num text-[11px] sm:text-xs text-[#cbb69b] whitespace-nowrap">
              改装 {completedCount}/{HOUSE_MAX_COMPLETION_COUNT}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          {onOpenStageSelect && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStageSelect();
              }}
              className="game-btn flex items-center gap-1.5 rounded-xl bg-[#f5b301] px-3 py-2 text-xs sm:text-sm font-black text-[#23160a] shadow-lg hover:bg-[#ffc42b] whitespace-nowrap"
            >
              <Map className="w-4 h-4" />
              チーズを探そう
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="game-btn flex h-9 w-9 items-center justify-center rounded-xl bg-[#1d1510]/88 backdrop-blur-md border border-white/15 text-[#fff8ee] hover:bg-[#2d2117]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Renovation Banner + Instant Skip Button */}
      {renovationBanner && (
        <div className="relative z-20 mx-auto mt-1.5 flex items-center gap-2.5 rounded-full bg-[#241911]/94 border border-[#ffd54a]/55 pl-3.5 pr-1.5 py-1 text-xs font-bold text-[#ffe59e] shadow-xl">
          <Hammer className="w-3.5 h-3.5 text-[#ffd54a]" />
          <span>{renovationBanner}</span>
          <button
            type="button"
            onClick={() => sceneRef.current?.skipRenovation()}
            className="game-btn inline-flex items-center gap-1 rounded-full bg-[#f5b301] px-2.5 py-1 text-[11px] font-black text-[#23160a] hover:bg-[#ffc42b]"
          >
            <SkipForward className="w-3 h-3" />
            スキップ
          </button>
        </div>
      )}

      {/* Upgrade Success Toast */}
      {!renovationBanner && feedback && (
        <div className="relative z-20 mx-auto mt-1 flex items-center gap-1.5 rounded-full bg-[#1f2c24]/92 border border-[#8ce6ba]/50 px-4 py-1.5 text-xs font-bold text-[#8ce6ba] shadow-xl">
          <Sparkles className="w-3.5 h-3.5" />
          {feedback}
        </div>
      )}

      {/* Spacer keeps center 3D diorama wide open and unobstructed */}
      <div className="flex-1 pointer-events-none" />

      {/* Bottom Dock: Collapsible Upgrade Drawer + 5 Category Tabs */}
      <div className="relative z-10 px-2.5 pb-2.5 sm:px-4 sm:pb-4 max-w-4xl w-full mx-auto">
        {drawerOpen && (
          <div className="mb-2 rounded-3xl bg-[#1b140f]/90 backdrop-blur-md border border-[#f5b301]/25 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#ffd54a]">
                <span>{HOUSE_CATEGORIES.find((c) => c.id === activeCategory)?.labelJa}のアップグレード</span>
                {(activeCategory === 'furniture' || activeCategory === 'decoration') && (
                  <span className="text-[10px] font-normal text-[#cbb69b] hidden sm:inline">
                    タップで配置場所をハイライト
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#d6c3aa] hover:text-white"
              >
                部屋を見る
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[34vh] sm:max-h-[30vh] overflow-y-auto p-2.5 sm:p-3">
              {activeTierDef
                ? renderTierPanel(activeTierDef)
                : renderItemGrid(activeCategory as 'furniture' | 'decoration')}
            </div>
          </div>
        )}

        {/* 5 Category Tabs */}
        <div className="grid grid-cols-5 gap-1.5 rounded-2xl bg-[#1b140f]/92 backdrop-blur-md border border-white/15 p-1.5 shadow-2xl">
          {HOUSE_CATEGORIES.map((cat) => {
            const Icon = CAT_ICONS[cat.id];
            const active = activeCategory === cat.id && drawerOpen;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  if (activeCategory === cat.id) {
                    setDrawerOpen((o) => !o);
                  } else {
                    setActiveCategory(cat.id);
                    setDrawerOpen(true);
                    setSelectedItemId(null);
                  }
                }}
                className={`game-btn flex flex-col items-center justify-center rounded-xl py-2 px-1 transition-colors ${
                  active
                    ? 'bg-[#f5b301] text-[#23160a]'
                    : 'text-[#e8d4be] hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-0.5">
                  <Icon className="w-4 h-4" />
                  {activeCategory === cat.id && !drawerOpen && (
                    <ChevronUp className="w-3 h-3" />
                  )}
                </div>
                <span className="mt-0.5 text-[9px] sm:text-[10px] font-black tracking-tight whitespace-nowrap">
                  {cat.labelEn}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Purchase Confirmation Dialog */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#221912] border border-[#ffd54a]/45 p-5 shadow-2xl text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-white/25" style={{ backgroundColor: confirmTarget.swatchHex }}>
              <Sparkles className="w-5 h-5 text-white drop-shadow" />
            </div>
            <h3 className="mt-3 font-display text-lg font-bold text-[#ffd54a]">
              購入の確認
            </h3>
            <p className="mt-1.5 text-sm font-bold text-[#fff8ee]">{confirmTarget.labelJa}</p>
            <p className="mt-1 text-xs text-[#d6c3aa]">{confirmTarget.descJa}</p>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1 text-sm font-black text-[#ffd54a] font-num">
              <Star className="w-4 h-4 fill-[#ffd54a]" />
              {confirmTarget.cost} 個消費
              <span className="text-xs font-normal text-[#cbb69b]">
                (残り {Math.max(0, available - confirmTarget.cost)})
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="game-btn rounded-2xl bg-white/10 py-2.5 text-sm font-bold text-[#fff8ee] hover:bg-white/20"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmPurchase}
                className="game-btn rounded-2xl bg-[#f5b301] py-2.5 text-sm font-black text-[#23160a] hover:bg-[#ffc42b]"
              >
                購入する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
