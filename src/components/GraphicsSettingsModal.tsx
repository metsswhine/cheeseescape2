import { X, RotateCcw, Sparkles } from 'lucide-react';
import type { GraphicsPreset, GraphicsSettings, ToneMappingMode } from '../game/types';

interface GraphicsSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: GraphicsSettings;
  onSelectPreset: (preset: GraphicsPreset) => void;
  onUpdateSetting: <K extends keyof GraphicsSettings>(
    key: K,
    value: GraphicsSettings[K],
  ) => void;
}

const PRESETS: { id: GraphicsPreset; label: string; desc: string }[] = [
  { id: 'auto', label: '自動', desc: '負荷に応じて自動最適化' },
  { id: 'high', label: '高', desc: '最高画質（PC・高性能端末）' },
  { id: 'medium', label: '中', desc: 'バランス（スマホ標準）' },
  { id: 'low', label: '低', desc: '軽量・60fps優先' },
];

export function GraphicsSettingsModal({
  open,
  onClose,
  settings,
  onSelectPreset,
  onUpdateSetting,
}: GraphicsSettingsModalProps) {
  if (!open) return null;

  const toggleRow = (
    label: string,
    description: string,
    checked: boolean,
    onChange: (next: boolean) => void,
  ) => (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#2f231a] border border-white/8 px-3.5 py-2.5 text-left hover:bg-[#38291f] transition-colors"
    >
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-bold text-[#fff8ee]">{label}</div>
        <div className="text-[11px] text-[#cbb69b]">{description}</div>
      </div>
      <span
        className={`shrink-0 inline-flex h-6 w-11 items-center rounded-full px-0.5 transition-colors ${
          checked ? 'bg-[#f5b301]' : 'bg-white/15'
        }`}
        aria-hidden="true"
      >
        <span
          className={`h-5 w-5 rounded-full bg-[#1f1610] shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[#241b14] border border-[#f5c76b]/25 text-[#fff8ee] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#ffd043]" />
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-wide">描画・画質設定</h2>
              <p className="text-[11px] text-[#d6c3aa]">
                端末の性能に合わせて各効果を個別に調整できます
              </p>
            </div>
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

        <div className="p-4 sm:p-5 space-y-4">
          {/* 1-Click Quality Presets */}
          <div>
            <div className="text-[11px] font-bold text-[#cbb69b] mb-2">プリセット</div>
            <div className="grid grid-cols-4 gap-1.5">
              {PRESETS.map((p) => {
                const active = settings.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPreset(p.id)}
                    className={`rounded-xl py-2 px-2 text-xs font-black transition-colors border ${
                      active
                        ? 'bg-[#f5b301] border-[#ffe38a] text-[#1f1610]'
                        : 'bg-[#2f231a] border-white/10 text-[#efe0ca] hover:bg-[#3a2b20]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-[#cbb69b]">
              {PRESETS.find((p) => p.id === settings.preset)?.desc}
            </p>
          </div>

          {/* Sliders: Resolution & Particles */}
          <div className="rounded-xl bg-[#2f231a] border border-white/8 p-3.5 space-y-3.5">
            <label className="block">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span>描画解像度</span>
                <span className="font-num text-[#ffd043]">
                  {Math.round(settings.resolutionScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.0}
                step={0.05}
                value={settings.resolutionScale}
                onChange={(e) => onUpdateSetting('resolutionScale', Number(e.target.value))}
                className="w-full accent-[#f5b301]"
              />
            </label>

            <label className="block">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span>パーティクル量</span>
                <span className="font-num text-[#ffd043]">
                  {Math.round(settings.particleScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.0}
                step={0.05}
                value={settings.particleScale}
                onChange={(e) => onUpdateSetting('particleScale', Number(e.target.value))}
                className="w-full accent-[#f5b301]"
              />
            </label>
          </div>

          {/* Segmented Selectors: Shadow / Reflection / Tone Mapping */}
          <div className="rounded-xl bg-[#2f231a] border border-white/8 p-3.5 space-y-3">
            <div>
              <div className="text-xs font-bold mb-1.5">シャドウ品質</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'high', label: '高 (2048)' },
                    { id: 'medium', label: '中 (1024)' },
                    { id: 'off', label: 'オフ' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSetting('shadowQuality', opt.id)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold border transition-colors ${
                      settings.shadowQuality === opt.id
                        ? 'bg-[#f5b301] border-[#ffe38a] text-[#1f1610]'
                        : 'bg-[#241b14] border-white/10 text-[#dfd0ba] hover:bg-[#38291f]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold mb-1.5">反射品質（環境光・SSR簡易）</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'high', label: '高' },
                    { id: 'medium', label: '中' },
                    { id: 'low', label: '低' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSetting('reflectionQuality', opt.id)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold border transition-colors ${
                      settings.reflectionQuality === opt.id
                        ? 'bg-[#f5b301] border-[#ffe38a] text-[#1f1610]'
                        : 'bg-[#241b14] border-white/10 text-[#dfd0ba] hover:bg-[#38291f]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold mb-1.5">トーンマッピング（HDR）</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'agx', label: 'AgX（映画的・自然）' },
                    { id: 'aces', label: 'ACES Filmic（鮮やか）' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSetting('toneMapping', opt.id as ToneMappingMode)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold border transition-colors ${
                      settings.toneMapping === opt.id
                        ? 'bg-[#f5b301] border-[#ffe38a] text-[#1f1610]'
                        : 'bg-[#241b14] border-white/10 text-[#dfd0ba] hover:bg-[#38291f]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Individual Post-Processing Toggles */}
          <div className="space-y-2">
            {toggleRow(
              '環境遮蔽（深度ベースSSAO）',
              '接触部や隙間に自然な陰影を追加',
              settings.ssaoEnabled,
              (v) => onUpdateSetting('ssaoEnabled', v),
            )}
            {toggleRow(
              'アンチエイリアス（FXAA）',
              'エッジのギザギザを滑らかに補正',
              settings.aaEnabled,
              (v) => onUpdateSetting('aaEnabled', v),
            )}
            {toggleRow(
              'ボリューメトリックフォグ（簡易）',
              '高さに応じた柔らかい大気のかすみ',
              settings.volumetricFogEnabled,
              (v) => onUpdateSetting('volumetricFogEnabled', v),
            )}
            {toggleRow(
              '被写界深度（DOF）',
              'タイトル・演出・背景に自然なボケ味',
              settings.dofEnabled,
              (v) => onUpdateSetting('dofEnabled', v),
            )}
            {toggleRow(
              'モーションブラー',
              '高速走行・回避時のスピード演出',
              settings.motionBlurEnabled,
              (v) => onUpdateSetting('motionBlurEnabled', v),
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => onSelectPreset('auto')}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#cbb69b] hover:bg-white/10 hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              自動設定に戻す
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#f5b301] px-5 py-2 text-xs font-black text-[#1f1610] hover:bg-[#ffc42b] transition-colors"
            >
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
