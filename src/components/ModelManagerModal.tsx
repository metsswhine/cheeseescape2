import { useRef, useState } from 'react';
import { Upload, X, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { DEFAULT_CHEESE_ATTACH_CONFIG } from '../game/config';
import type { CheeseAttachConfig, ModelInspection, ModelSlot } from '../game/types';

interface ModelManagerModalProps {
  open: boolean;
  onClose: () => void;
  models: Record<ModelSlot, ModelInspection>;
  cheeseConfig: CheeseAttachConfig;
  onUpdateCheeseConfig: (next: Partial<CheeseAttachConfig>) => void;
  onUploadGLB: (slot: ModelSlot, file: File) => Promise<string | null>;
}

const SLOT_LABELS: Record<ModelSlot, { title: string; role: string }> = {
  course: { title: 'キッチンコース', role: 'MouseKitchenCourse_v2.glb' },
  mouse: { title: '主人公ネズミ（4匹複製）', role: 'HeroMouse_v2.glb' },
  cheese: { title: 'チーズ単体モデル', role: 'Cheese_v1.glb' },
};

export function ModelManagerModal({
  open,
  onClose,
  models,
  cheeseConfig,
  onUpdateCheeseConfig,
  onUploadGLB,
}: ModelManagerModalProps) {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [busySlot, setBusySlot] = useState<ModelSlot | null>(null);
  const inputRefs = useRef<Partial<Record<ModelSlot, HTMLInputElement | null>>>({});

  if (!open) return null;

  const handleFile = async (slot: ModelSlot, file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setBusySlot(slot);
    const err = await onUploadGLB(slot, file);
    setBusySlot(null);
    if (err) {
      setUploadError(`${SLOT_LABELS[slot].role}: ${err}`);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl bg-[#241b14] border border-[#f5c76b]/25 text-[#fff8ee] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-bold tracking-wide">3Dモデル管理・調整</h2>
            <p className="text-xs text-[#d6c3aa] mt-0.5">
              GLBファイルを読み込むとプレビューから実モデルへ即座に切り替わります
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="p-2 rounded-lg text-[#d6c3aa] hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {uploadError && (
            <div className="rounded-xl bg-[#4c1e1a] border border-[#ff6b57]/50 px-3.5 py-2.5 text-xs text-[#ffd2cc]">
              {uploadError}
            </div>
          )}

          <div className="space-y-3">
            {(['course', 'mouse', 'cheese'] as ModelSlot[]).map((slot) => {
              const info = models[slot];
              const isLoaded = info.status === 'loaded';
              return (
                <div
                  key={slot}
                  className="rounded-xl bg-[#2f231a] border border-white/10 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {isLoaded ? (
                          <CheckCircle2 className="w-4 h-4 text-[#4ad991] shrink-0" />
                        ) : info.status === 'error' ? (
                          <AlertTriangle className="w-4 h-4 text-[#ff6b57] shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-[#f5b301] shrink-0" />
                        )}
                        <span className="font-bold text-sm truncate">
                          {SLOT_LABELS[slot].title}
                        </span>
                      </div>
                      <p className="font-num text-[11px] text-[#cbb69b] mt-0.5">
                        {info.expectedFilename} · {info.sourceLabel}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busySlot === slot}
                      onClick={() => inputRefs.current[slot]?.click()}
                      className="game-btn shrink-0 flex items-center gap-1.5 rounded-lg bg-[#f5b301] px-3 py-1.5 text-xs font-bold text-[#1e150e] hover:bg-[#ffc42b] disabled:opacity-60 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {busySlot === slot ? '読込中…' : 'GLBを選択'}
                    </button>
                    <input
                      ref={(el) => {
                        inputRefs.current[slot] = el;
                      }}
                      type="file"
                      accept=".glb"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleFile(slot, f);
                      }}
                    />
                  </div>

                  {isLoaded ? (
                    <div className="mt-2.5 pt-2.5 border-t border-white/10 text-[11px] text-[#e6d5be] space-y-1">
                      {info.dimensions && (
                        <div>
                          寸法: <span className="font-num">{info.dimensions.join(' × ')}</span>
                          {' / '}メッシュ数: <span className="font-num">{info.meshCount}</span>
                          {' / '}マテリアル: <span className="font-num">{info.materialCount}</span>
                        </div>
                      )}
                      {info.detectedForwardAxis && (
                        <div>向き判定: {info.detectedForwardAxis}</div>
                      )}
                      {info.animations && info.animations.length > 0 && (
                        <div>アニメ: {info.animations.join(', ')}</div>
                      )}
                      {info.detectedObstacles && Object.keys(info.detectedObstacles).length > 0 && (
                        <div>
                          検出ギミック:{' '}
                          {Object.entries(info.detectedObstacles)
                            .map(([k, v]) => `${k}(${v})`)
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-[#e8c68a]">
                      {info.errorMessage ??
                        '未添付のため、確認用プレビューモデルで表示中です（GLBを自動で成功扱いにしません）。'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tunable Cheese Overhead Placement */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">チーズ掲げ位置・サイズ調整</h3>
              <button
                type="button"
                onClick={() => onUpdateCheeseConfig(DEFAULT_CHEESE_ATTACH_CONFIG)}
                className="flex items-center gap-1 text-xs text-[#cbb69b] hover:text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                初期値に戻す
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block">
                <div className="flex justify-between mb-1 text-[#dfd0ba]">
                  <span>頭上の高さ (Y)</span>
                  <span className="font-num">{cheeseConfig.offsetY.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={2.4}
                  step={0.02}
                  value={cheeseConfig.offsetY}
                  onChange={(e) => onUpdateCheeseConfig({ offsetY: Number(e.target.value) })}
                  className="cheese-slider w-full"
                />
              </label>

              <label className="block">
                <div className="flex justify-between mb-1 text-[#dfd0ba]">
                  <span>前後位置 (Z)</span>
                  <span className="font-num">{cheeseConfig.offsetZ.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={-0.6}
                  max={0.8}
                  step={0.02}
                  value={cheeseConfig.offsetZ}
                  onChange={(e) => onUpdateCheeseConfig({ offsetZ: Number(e.target.value) })}
                  className="cheese-slider w-full"
                />
              </label>

              <label className="block">
                <div className="flex justify-between mb-1 text-[#dfd0ba]">
                  <span>大きさ (Scale)</span>
                  <span className="font-num">{cheeseConfig.scale.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.45}
                  max={1.6}
                  step={0.02}
                  value={cheeseConfig.scale}
                  onChange={(e) => onUpdateCheeseConfig({ scale: Number(e.target.value) })}
                  className="cheese-slider w-full"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
