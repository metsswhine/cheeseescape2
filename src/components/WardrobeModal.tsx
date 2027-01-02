import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Crown,
  Shirt,
  Footprints,
  Sparkles,
  Check,
  Gift,
  RotateCcw,
  Lock,
} from 'lucide-react';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
  COSTUME_BY_ID,
  RARITY_META,
  SLOT_META,
  TOTAL_COSTUMES,
  getCostumesBySlot,
  isEquippedEmpty,
  type CostumeSlot,
  type EquippedCostume,
} from '../game/costumes';
import { equipCostumeItem, getCostumeProgress, type ProgressData } from '../game/progress';
import type { ProceduralTextureSet } from '../game/textures';
import { WardrobeScene, type WardrobeFocus } from '../game/wardrobeScene';

interface WardrobeModalProps {
  open: boolean;
  onClose: () => void;
  progress: ProgressData;
  onProgressChange: (next: ProgressData) => void;
  onOpenGacha: () => void;
  mouseAssets: { mouseGLTF: GLTF | null; textures: ProceduralTextureSet } | null;
  onPlayEquip?: () => void;
}

const TABS: { id: WardrobeFocus; labelJa: string }[] = [
  { id: 'all', labelJa: '全体' },
  { id: 'hat', labelJa: '帽子' },
  { id: 'uniform', labelJa: '服' },
  { id: 'shoes', labelJa: '靴' },
];

export function WardrobeModal({
  open,
  onClose,
  progress,
  onProgressChange,
  onOpenGacha,
  mouseAssets,
  onPlayEquip,
}: WardrobeModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WardrobeScene | null>(null);
  const [activeTab, setActiveTab] = useState<WardrobeFocus>('all');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Latest refs so 3D canvas tap callback always sees current state without rebuilding WebGL context
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const tabRef = useRef(activeTab);
  tabRef.current = activeTab;
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;
  const onPlayEquipRef = useRef(onPlayEquip);
  onPlayEquipRef.current = onPlayEquip;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1900);
  }, []);

  const handleTapMouse = useCallback(() => {
    const curProg = progressRef.current;
    const cp = getCostumeProgress(curProg);
    const owned = cp.ownedIds;
    const tab = tabRef.current;

    if (owned.length === 0) {
      sceneRef.current?.triggerChangeEffect();
      showToast('まだ衣装がありません。「本日のガチャ」でゲットしよう！');
      return;
    }

    if (tab !== 'all') {
      // Cycle owned items in the selected slot (including unequipping -> null at end of cycle)
      const slotOwned = owned.filter((id) => COSTUME_BY_ID[id]?.slot === tab);
      if (slotOwned.length === 0) {
        sceneRef.current?.triggerChangeEffect();
        showToast(`${SLOT_META[tab].labelJa}をまだ持っていません`);
        return;
      }
      const cycle: (string | null)[] = [...slotOwned, null];
      const curId = cp.equipped[tab];
      const idx = cycle.indexOf(curId);
      const nextId = cycle[(idx + 1) % cycle.length];
      const nextProg = equipCostumeItem(curProg, tab, nextId);
      onProgressChangeRef.current(nextProg);
      onPlayEquipRef.current?.();
      sceneRef.current?.setCostume(getCostumeProgress(nextProg).equipped, true);
      showToast(nextId ? `${COSTUME_BY_ID[nextId].nameJa} に着替えた！` : `${SLOT_META[tab].labelJa}を外しました`);
      return;
    }

    // "全体" mode: Tap cycles a cute outfit change across all owned slots!
    let nextProg = curProg;
    const changedNames: string[] = [];
    for (const slot of ['hat', 'uniform', 'shoes'] as CostumeSlot[]) {
      const slotOwned = owned.filter((id) => COSTUME_BY_ID[id]?.slot === slot);
      if (slotOwned.length === 0) continue;
      const curId = getCostumeProgress(nextProg).equipped[slot];
      const candidates = slotOwned.filter((id) => id !== curId);
      const pool = candidates.length > 0 ? candidates : slotOwned;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick !== curId) {
        nextProg = equipCostumeItem(nextProg, slot, pick);
        changedNames.push(COSTUME_BY_ID[pick].nameJa);
      }
    }

    if (changedNames.length === 0) {
      // Only 1 item owned total -> toggle it off/on so every tap responds visibly!
      const onlyId = owned[0];
      const onlyDef = COSTUME_BY_ID[onlyId];
      if (onlyDef) {
        const isOn = cp.equipped[onlyDef.slot] === onlyId;
        nextProg = equipCostumeItem(curProg, onlyDef.slot, isOn ? null : onlyId);
        showToast(isOn ? `${onlyDef.nameJa} を外しました` : `${onlyDef.nameJa} に着替えた！`);
      }
    } else {
      showToast(changedNames.length === 1 ? `${changedNames[0]} に着替えた！` : `コーデチェンジ！（${changedNames.length}点）`);
    }
    onProgressChangeRef.current(nextProg);
    onPlayEquipRef.current?.();
    sceneRef.current?.setCostume(getCostumeProgress(nextProg).equipped, true);
  }, [showToast]);

  // Mount / dispose dedicated WebGL dressing room
  useEffect(() => {
    if (!open || !mouseAssets || !mountRef.current) return;
    const initialEq = getCostumeProgress(progressRef.current).equipped;
    const ws = new WardrobeScene(
      mountRef.current,
      mouseAssets.mouseGLTF,
      mouseAssets.textures,
      initialEq,
      handleTapMouse,
    );
    sceneRef.current = ws;
    return () => {
      ws.dispose();
      sceneRef.current = null;
    };
  }, [open, mouseAssets, handleTapMouse]);

  // Sync focus camera & equipped costume whenever React state updates
  const costumes = getCostumeProgress(progress);
  useEffect(() => {
    sceneRef.current?.setFocus(activeTab);
  }, [activeTab]);

  useEffect(() => {
    sceneRef.current?.setCostume(costumes.equipped, false);
  }, [costumes.equipped.hat, costumes.equipped.uniform, costumes.equipped.shoes]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const displayedItems = useMemo(() => {
    if (activeTab === 'all') {
      return [...getCostumesBySlot('hat'), ...getCostumesBySlot('uniform'), ...getCostumesBySlot('shoes')];
    }
    return getCostumesBySlot(activeTab);
  }, [activeTab]);

  if (!open) return null;

  const handleEquipClick = (slot: CostumeSlot, id: string | null) => {
    const next = equipCostumeItem(progress, slot, id);
    onProgressChange(next);
    onPlayEquip?.();
    sceneRef.current?.setCostume(getCostumeProgress(next).equipped, true);
    showToast(id ? `${COSTUME_BY_ID[id].nameJa} に着替えた！` : `${SLOT_META[slot].labelJa}を外しました`);
  };

  const handleResetAll = () => {
    let next = progress;
    next = equipCostumeItem(next, 'hat', null);
    next = equipCostumeItem(next, 'uniform', null);
    next = equipCostumeItem(next, 'shoes', null);
    onProgressChange(next);
    onPlayEquip?.();
    sceneRef.current?.setCostume(getCostumeProgress(next).equipped, true);
    showToast('もとの姿に戻しました');
  };

  const equippedSummary: EquippedCostume = costumes.equipped;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#1a120d] text-[#fff8ee]"
      role="dialog"
      aria-modal="true"
      aria-label="ドレスルーム"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#231812]/92 px-4 py-3 backdrop-blur-md shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ffe27a] to-[#e09400] text-[#241406]">
            <Shirt className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold leading-tight text-[#ffe58f]">
              ドレスルーム
            </h2>
            <p className="text-[11px] text-[#d6c2a5] font-num">
              所持衣装 {costumes.ownedIds.length}/{TOTAL_COSTUMES} · 能力変化なし
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenGacha();
            }}
            className="game-btn flex items-center gap-1 rounded-xl border border-[#ffd854]/50 bg-[#3a2814] px-3 py-1.5 text-xs font-bold text-[#ffe58f] hover:bg-[#4a3319]"
          >
            <Gift className="h-3.5 w-3.5" />
            <span>ガチャ</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-[#f5e7d2] hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Close-up 3D Mouse Stage */}
      <div className="relative flex-1 min-h-[260px] bg-[#231812]">
        <div ref={mountRef} className="h-full w-full" />

        {/* Subtle interactive hint floating cleanly near bottom of 3D view */}
        <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-1.5 px-4">
          {toast ? (
            <div className="rounded-full border border-[#ffe27a]/65 bg-[#20150d]/92 px-4 py-1.5 text-xs font-bold text-[#ffe89a] shadow-lg backdrop-blur-md">
              {toast}
            </div>
          ) : (
            <div className="rounded-full border border-white/15 bg-[#18100b]/70 px-3.5 py-1 text-[11px] font-medium text-[#f1e2cc] backdrop-blur-sm">
              ねずみをタップして着替え · 横ドラッグで回転
            </div>
          )}
        </div>

        {/* Equipped quick readout chips (bottom-left of 3D stage) */}
        <div className="pointer-events-none absolute bottom-3 inset-x-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['hat', 'uniform', 'shoes'] as CostumeSlot[]).map((slot) => {
              const id = equippedSummary[slot];
              const def = id ? COSTUME_BY_ID[id] : null;
              return (
                <div
                  key={slot}
                  className="flex items-center gap-1 rounded-lg border border-white/14 bg-[#18100b]/78 px-2 py-1 text-[10px] font-bold text-[#f3e4cd] backdrop-blur-sm"
                >
                  {slot === 'hat' ? (
                    <Crown className="h-3 w-3 text-[#ffd854]" />
                  ) : slot === 'uniform' ? (
                    <Shirt className="h-3 w-3 text-[#ffd854]" />
                  ) : (
                    <Footprints className="h-3 w-3 text-[#ffd854]" />
                  )}
                  <span className="max-w-[84px] truncate">{def ? def.nameJa : 'なし'}</span>
                </div>
              );
            })}
          </div>

          {!isEquippedEmpty(equippedSummary) && (
            <button
              type="button"
              onClick={handleResetAll}
              className="pointer-events-auto game-btn flex items-center gap-1 rounded-lg border border-white/15 bg-[#18100b]/82 px-2.5 py-1 text-[10px] font-bold text-[#e6d3b8] hover:text-white backdrop-blur-sm"
            >
              <RotateCcw className="h-3 w-3" />
              <span>すべて外す</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Closet Drawer */}
      <div className="flex max-h-[42vh] flex-col border-t border-[#ffd854]/25 bg-[#1f1610] shrink-0">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2 shrink-0 overflow-x-auto">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            const slotOwnedCount =
              t.id === 'all'
                ? costumes.ownedIds.length
                : costumes.ownedIds.filter((id) => COSTUME_BY_ID[id]?.slot === t.id).length;
            const slotTotal = t.id === 'all' ? TOTAL_COSTUMES : getCostumesBySlot(t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`game-btn flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                  active
                    ? 'border-[#ffd854]/75 bg-gradient-to-b from-[#ffe27a] to-[#e09400] text-[#231407]'
                    : 'border-white/12 bg-white/6 text-[#e4d2b8] hover:bg-white/12'
                }`}
              >
                <span>{t.labelJa}</span>
                <span className={`font-num text-[10px] ${active ? 'text-[#231407]/80' : 'text-[#b8a285]'}`}>
                  {slotOwnedCount}/{slotTotal}
                </span>
              </button>
            );
          })}

          {activeTab !== 'all' && costumes.equipped[activeTab] && (
            <button
              type="button"
              onClick={() => handleEquipClick(activeTab, null)}
              className="ml-auto shrink-0 rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 text-[11px] font-bold text-[#e6d3b8] hover:bg-white/16"
            >
              外す
            </button>
          )}
        </div>

        {/* Item Grid */}
        <div className="flex-1 overflow-y-auto p-3">
          {costumes.ownedIds.length === 0 && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-[#ffd854]/35 bg-[#2d2115] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[#f5e3c6]">
                <Sparkles className="h-4 w-4 shrink-0 text-[#ffd854]" />
                <span>まずは「本日のガチャ」で最初の衣装をゲットしよう！</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGacha();
                }}
                className="game-btn shrink-0 rounded-xl bg-[#f5b301] px-3 py-1.5 text-[11px] font-black text-[#231407]"
              >
                回す
              </button>
            </div>
          )}

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {displayedItems.map((item) => {
              const owned = costumes.ownedIds.includes(item.id);
              const equipped = costumes.equipped[item.slot] === item.id;
              const rm = RARITY_META[item.rarity];
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!owned}
                  onClick={() => handleEquipClick(item.slot, equipped ? null : item.id)}
                  className={`game-btn relative flex flex-col items-center rounded-2xl border p-2 text-center transition-all ${
                    equipped
                      ? 'border-[#ffe27a] bg-gradient-to-b from-[#453118] to-[#2b1e10] shadow-[0_0_16px_rgba(255,216,84,0.28)]'
                      : owned
                        ? `${rm.borderClass} bg-[#2b2017] hover:bg-[#36271c]`
                        : 'border-white/8 bg-[#17110d] opacity-60 cursor-not-allowed'
                  }`}
                >
                  {equipped && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#ffe27a] text-[#231407]">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}

                  <div
                    className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 shadow-inner"
                    style={{
                      background: owned
                        ? `linear-gradient(135deg, ${item.primaryHex}, ${item.secondaryHex})`
                        : '#251d18',
                    }}
                  >
                    {owned ? (
                      item.slot === 'hat' ? (
                        <Crown className="h-5 w-5 text-white drop-shadow" />
                      ) : item.slot === 'uniform' ? (
                        <Shirt className="h-5 w-5 text-white drop-shadow" />
                      ) : (
                        <Footprints className="h-5 w-5 text-white drop-shadow" />
                      )
                    ) : (
                      <Lock className="h-4 w-4 text-[#7d6c58]" />
                    )}
                  </div>

                  <div className="mt-1.5 w-full truncate text-[11px] font-bold text-[#fff4e0]">
                    {owned ? item.nameJa : '未所持'}
                  </div>
                  <div className={`text-[9px] font-black ${owned ? rm.textClass : 'text-[#6c5d4c]'}`}>
                    {item.rarity}
                    {activeTab === 'all' ? ` · ${SLOT_META[item.slot].shortJa}` : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
