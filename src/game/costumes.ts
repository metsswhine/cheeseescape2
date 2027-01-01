export type CostumeSlot = 'hat' | 'uniform' | 'shoes';
export type CostumeRarity = 'N' | 'R' | 'SR' | 'SSR';

export interface CostumeDef {
  id: string;
  slot: CostumeSlot;
  nameJa: string;
  descJa: string;
  rarity: CostumeRarity;
  primaryHex: string;
  secondaryHex: string;
  accentHex?: string;
}

export interface EquippedCostume {
  hat: string | null;
  uniform: string | null;
  shoes: string | null;
}

export interface CostumeProgress {
  ownedIds: string[];
  equipped: EquippedCostume;
  /** Local calendar date key YYYY-MM-DD when the daily gacha was last pulled */
  lastGachaDate: string | null;
  totalPulls: number;
  recentPulls: string[];
  lastPulledId: string | null;
}

export interface GachaResult {
  item: CostumeDef;
  isNew: boolean;
  dateKey: string;
}

export const EMPTY_EQUIPPED: EquippedCostume = {
  hat: null,
  uniform: null,
  shoes: null,
};

export function createEmptyCostumeProgress(): CostumeProgress {
  return {
    ownedIds: [],
    equipped: { ...EMPTY_EQUIPPED },
    lastGachaDate: null,
    totalPulls: 0,
    recentPulls: [],
    lastPulledId: null,
  };
}

export const RARITY_ORDER: readonly CostumeRarity[] = ['SSR', 'SR', 'R', 'N'];

export const RARITY_META: Record<
  CostumeRarity,
  {
    labelJa: string;
    weightPct: number;
    colorHex: string;
    glowHex: string;
    capsuleTopHex: string;
    capsuleBottomHex: string;
    borderClass: string;
    badgeClass: string;
    textClass: string;
  }
> = {
  N: {
    labelJa: 'ノーマル',
    weightPct: 42,
    colorHex: '#cfd6e0',
    glowHex: '#aeb9c7',
    capsuleTopHex: '#e2e8f0',
    capsuleBottomHex: '#94a3b8',
    borderClass: 'border-white/25',
    badgeClass: 'bg-[#d8e0ea] text-[#1f2937]',
    textClass: 'text-[#dbe3ed]',
  },
  R: {
    labelJa: 'レア',
    weightPct: 35,
    colorHex: '#5cb8ff',
    glowHex: '#3b9eff',
    capsuleTopHex: '#67c8ff',
    capsuleBottomHex: '#1f6fd1',
    borderClass: 'border-[#5cb8ff]/60',
    badgeClass: 'bg-gradient-to-r from-[#76d1ff] to-[#3090f5] text-[#08213f]',
    textClass: 'text-[#8ad1ff]',
  },
  SR: {
    labelJa: 'スーパーレア',
    weightPct: 16,
    colorHex: '#ffd854',
    glowHex: '#f5a800',
    capsuleTopHex: '#ffe678',
    capsuleBottomHex: '#d98a00',
    borderClass: 'border-[#ffd854]/75',
    badgeClass: 'bg-gradient-to-r from-[#ffe57f] to-[#f0a500] text-[#2b1704]',
    textClass: 'text-[#ffe066]',
  },
  SSR: {
    labelJa: '超レア',
    weightPct: 7,
    colorHex: '#ff8ae2',
    glowHex: '#ff52c8',
    capsuleTopHex: '#ff96e6',
    capsuleBottomHex: '#6d5cff',
    borderClass: 'border-[#ff9de6]/85',
    badgeClass: 'bg-gradient-to-r from-[#ff8de2] via-[#ffe27a] to-[#7cf0ff] text-[#261036]',
    textClass: 'text-[#ffb5ee]',
  },
};

export const SLOT_META: Record<CostumeSlot, { labelJa: string; shortJa: string }> = {
  hat: { labelJa: '帽子', shortJa: '帽子' },
  uniform: { labelJa: 'ユニフォーム・服', shortJa: '服' },
  shoes: { labelJa: '靴', shortJa: '靴' },
};

/**
 * 30 orthodox, purely cosmetic costumes (10 Hats + 10 Uniforms + 10 Shoes).
 * Zero gameplay stat or ability changes.
 */
export const COSTUMES: readonly CostumeDef[] = [
  // === HATS (10) ===
  {
    id: 'hat_cap_red',
    slot: 'hat',
    nameJa: '赤キャップ',
    descJa: 'スポーティな定番の赤い野球帽',
    rarity: 'N',
    primaryHex: '#d63638',
    secondaryHex: '#f8fafc',
    accentHex: '#9e1f22',
  },
  {
    id: 'hat_beanie_navy',
    slot: 'hat',
    nameJa: '紺ニット帽',
    descJa: 'ポンポン付きのあたたかいリブニット帽',
    rarity: 'N',
    primaryHex: '#25406e',
    secondaryHex: '#35578f',
    accentHex: '#e2e8f0',
  },
  {
    id: 'hat_straw',
    slot: 'hat',
    nameJa: '麦わら帽子',
    descJa: '赤いリボンを巻いた夏らしい定番ハット',
    rarity: 'R',
    primaryHex: '#e4c175',
    secondaryHex: '#c83434',
    accentHex: '#f6df9e',
  },
  {
    id: 'hat_beret_wine',
    slot: 'hat',
    nameJa: 'ワインベレー帽',
    descJa: 'ちょっと斜めにかぶる上品なベレー帽',
    rarity: 'R',
    primaryHex: '#7e223d',
    secondaryHex: '#5a162b',
    accentHex: '#e8c468',
  },
  {
    id: 'hat_police',
    slot: 'hat',
    nameJa: '警察帽',
    descJa: '金バッジが輝くキリッと頼れる制帽',
    rarity: 'R',
    primaryHex: '#1f2d47',
    secondaryHex: '#111827',
    accentHex: '#f4c542',
  },
  {
    id: 'hat_sailor',
    slot: 'hat',
    nameJa: '水兵帽',
    descJa: '白と紺のラインが爽やかなマリンキャップ',
    rarity: 'R',
    primaryHex: '#f5f7fa',
    secondaryHex: '#1d3c72',
    accentHex: '#f2c14e',
  },
  {
    id: 'hat_chef',
    slot: 'hat',
    nameJa: 'コック帽',
    descJa: 'キッチンに似合うふんわり高いシェフハット',
    rarity: 'SR',
    primaryHex: '#f8fafc',
    secondaryHex: '#e2e8f0',
    accentHex: '#d43f3f',
  },
  {
    id: 'hat_detective',
    slot: 'hat',
    nameJa: '探偵帽',
    descJa: '落ち着いたブラウンのクラシック鹿撃ち帽',
    rarity: 'SR',
    primaryHex: '#7a593a',
    secondaryHex: '#503720',
    accentHex: '#c89e64',
  },
  {
    id: 'hat_silk',
    slot: 'hat',
    nameJa: 'シルクハット',
    descJa: '深紅リボンを巻いた正統派トップハット',
    rarity: 'SSR',
    primaryHex: '#1a1a22',
    secondaryHex: '#9d1734',
    accentHex: '#f5d061',
  },
  {
    id: 'hat_crown',
    slot: 'hat',
    nameJa: '王冠',
    descJa: 'ルビーとサファイアが輝く黄金のクラウン',
    rarity: 'SSR',
    primaryHex: '#f3c13a',
    secondaryHex: '#d41f4f',
    accentHex: '#38bdf8',
  },

  // === UNIFORMS (10) ===
  {
    id: 'uni_tee_white',
    slot: 'uniform',
    nameJa: '白Tシャツ',
    descJa: '毎日着たくなるシンプル定番の白シャツ',
    rarity: 'N',
    primaryHex: '#f4f4f6',
    secondaryHex: '#d4d8df',
    accentHex: '#3b82f6',
  },
  {
    id: 'uni_hoodie_gray',
    slot: 'uniform',
    nameJa: 'グレーパーカー',
    descJa: 'フード付きの動きやすいカジュアルパーカー',
    rarity: 'N',
    primaryHex: '#6b7280',
    secondaryHex: '#4b5563',
    accentHex: '#f3f4f6',
  },
  {
    id: 'uni_overalls_blue',
    slot: 'uniform',
    nameJa: 'デニムオーバーオール',
    descJa: '金ボタンが映える昔ながらの作業つなぎ',
    rarity: 'R',
    primaryHex: '#2f5e9e',
    secondaryHex: '#f4c542',
    accentHex: '#e11d48',
  },
  {
    id: 'uni_apron_chef',
    slot: 'uniform',
    nameJa: 'コックエプロン',
    descJa: '赤いスカーフを添えた清潔な白エプロン',
    rarity: 'R',
    primaryHex: '#f8fafc',
    secondaryHex: '#d63638',
    accentHex: '#1f2937',
  },
  {
    id: 'uni_soccer_blue',
    slot: 'uniform',
    nameJa: 'サッカーユニフォーム',
    descJa: '青と白のストライプが爽やかな選手シャツ',
    rarity: 'R',
    primaryHex: '#1d6ce0',
    secondaryHex: '#f8fafc',
    accentHex: '#facc15',
  },
  {
    id: 'uni_sailor_navy',
    slot: 'uniform',
    nameJa: 'セーラー服',
    descJa: '大きなマリン襟と赤リボンの制服トップス',
    rarity: 'R',
    primaryHex: '#f5f7fa',
    secondaryHex: '#1c3563',
    accentHex: '#cf2a37',
  },
  {
    id: 'uni_baseball_cream',
    slot: 'uniform',
    nameJa: '野球ユニフォーム',
    descJa: 'クリーム地に赤ラインの本格ベースボール服',
    rarity: 'SR',
    primaryHex: '#f2ead7',
    secondaryHex: '#c8282f',
    accentHex: '#1f2937',
  },
  {
    id: 'uni_vest_tweed',
    slot: 'uniform',
    nameJa: '探偵ベスト',
    descJa: '蝶ネクタイ付きのクラシカルなツイードベスト',
    rarity: 'SR',
    primaryHex: '#7d5b3e',
    secondaryHex: '#f3ede2',
    accentHex: '#a3242b',
  },
  {
    id: 'uni_suit_tux',
    slot: 'uniform',
    nameJa: 'タキシード',
    descJa: '黒ジャケットと赤蝶ネクタイのフォーマル正装',
    rarity: 'SSR',
    primaryHex: '#18181f',
    secondaryHex: '#f8fafc',
    accentHex: '#e11d48',
  },
  {
    id: 'uni_cape_royal',
    slot: 'uniform',
    nameJa: '王様マント',
    descJa: '白いファー襟と金留め具のロイヤルマント',
    rarity: 'SSR',
    primaryHex: '#a81c2e',
    secondaryHex: '#f8f5ef',
    accentHex: '#f2c14e',
  },

  // === SHOES (10) ===
  {
    id: 'shoe_sneaker_red',
    slot: 'shoes',
    nameJa: '赤スニーカー',
    descJa: '白ソール＆靴紐付きの元気な定番スニーカー',
    rarity: 'N',
    primaryHex: '#d63638',
    secondaryHex: '#f8fafc',
    accentHex: '#e2e8f0',
  },
  {
    id: 'shoe_sneaker_blue',
    slot: 'shoes',
    nameJa: '青スニーカー',
    descJa: '軽く走れそうな爽やかブルーの運動靴',
    rarity: 'N',
    primaryHex: '#2563eb',
    secondaryHex: '#f8fafc',
    accentHex: '#93c5fd',
  },
  {
    id: 'shoe_slippers_plush',
    slot: 'shoes',
    nameJa: 'もこもこスリッパ',
    descJa: 'おうち時間にぴったりな柔らかスリッパ',
    rarity: 'N',
    primaryHex: '#d8b48a',
    secondaryHex: '#f8efe2',
    accentHex: '#b08458',
  },
  {
    id: 'shoe_leather_brown',
    slot: 'shoes',
    nameJa: '茶革靴',
    descJa: 'きちんと磨かれたブラウンのローファー',
    rarity: 'R',
    primaryHex: '#6b4226',
    secondaryHex: '#2c1b10',
    accentHex: '#d4a353',
  },
  {
    id: 'shoe_boots_yellow',
    slot: 'shoes',
    nameJa: '黄色長靴',
    descJa: '雨の日でも弾みそうな鮮やかなレインブーツ',
    rarity: 'R',
    primaryHex: '#eab308',
    secondaryHex: '#713f12',
    accentHex: '#fef08a',
  },
  {
    id: 'shoe_boots_work',
    slot: 'shoes',
    nameJa: 'ワークブーツ',
    descJa: '丈夫なキャメル色のレースアップブーツ',
    rarity: 'R',
    primaryHex: '#b47438',
    secondaryHex: '#3f2a1d',
    accentHex: '#f1c27d',
  },
  {
    id: 'shoe_cleats_green',
    slot: 'shoes',
    nameJa: 'スパイクシューズ',
    descJa: '芝生でよく映えるグリーンの競技シューズ',
    rarity: 'SR',
    primaryHex: '#15803d',
    secondaryHex: '#f8fafc',
    accentHex: '#facc15',
  },
  {
    id: 'shoe_high_top_gold',
    slot: 'shoes',
    nameJa: 'ハイカットシューズ',
    descJa: '白とゴールドで決めたバスケ風ハイカット',
    rarity: 'SR',
    primaryHex: '#f8fafc',
    secondaryHex: '#eab308',
    accentHex: '#1f2937',
  },
  {
    id: 'shoe_dress_black',
    slot: 'shoes',
    nameJa: '黒エナメル靴',
    descJa: 'ピカピカ光沢のあるフォーマルシューズ',
    rarity: 'SR',
    primaryHex: '#141418',
    secondaryHex: '#3f3f46',
    accentHex: '#d4af37',
  },
  {
    id: 'shoe_royal_boots',
    slot: 'shoes',
    nameJa: 'ロイヤルブーツ',
    descJa: '金バックルが輝く深紅のナイトブーツ',
    rarity: 'SSR',
    primaryHex: '#8e1b2d',
    secondaryHex: '#f3c13a',
    accentHex: '#fff3c4',
  },
];

export const COSTUME_BY_ID: Record<string, CostumeDef> = Object.fromEntries(
  COSTUMES.map((c) => [c.id, c]),
);

export const TOTAL_COSTUMES = COSTUMES.length;

export function getCostumesBySlot(slot: CostumeSlot): CostumeDef[] {
  return COSTUMES.filter((c) => c.slot === slot);
}

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function canPullDailyGacha(costumes: CostumeProgress, now = new Date()): boolean {
  return costumes.lastGachaDate !== getLocalDateKey(now);
}

export function formatCountdownToNextDay(now = new Date()): string {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((nextMidnight.getTime() - now.getTime()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function rollRandomCostume(): CostumeDef {
  // Authentic rarity-weighted draw
  const r = Math.random() * 100;
  let pickedRarity: CostumeRarity = 'N';
  let acc = 0;
  for (const rarity of ['SSR', 'SR', 'R', 'N'] as const) {
    acc += RARITY_META[rarity].weightPct;
    if (r < acc) {
      pickedRarity = rarity;
      break;
    }
  }
  const pool = COSTUMES.filter((c) => c.rarity === pickedRarity);
  return pool[Math.floor(Math.random() * pool.length)] ?? COSTUMES[0];
}

export function sanitizeCostumeProgress(raw: unknown): CostumeProgress {
  if (!raw || typeof raw !== 'object') return createEmptyCostumeProgress();
  const p = raw as Partial<CostumeProgress>;
  const ownedSet = new Set<string>();
  if (Array.isArray(p.ownedIds)) {
    for (const id of p.ownedIds) {
      if (typeof id === 'string' && COSTUME_BY_ID[id]) {
        ownedSet.add(id);
      }
    }
  }
  const eq = p.equipped as Partial<EquippedCostume> | undefined;
  const pickEquipped = (slot: CostumeSlot): string | null => {
    const val = eq?.[slot];
    if (typeof val === 'string' && ownedSet.has(val) && COSTUME_BY_ID[val]?.slot === slot) {
      return val;
    }
    return null;
  };
  const recentPulls = Array.isArray(p.recentPulls)
    ? p.recentPulls.filter((id): id is string => typeof id === 'string' && !!COSTUME_BY_ID[id]).slice(0, 12)
    : [];
  const lastGachaDate =
    typeof p.lastGachaDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.lastGachaDate)
      ? p.lastGachaDate
      : null;
  const totalPulls =
    typeof p.totalPulls === 'number' && Number.isFinite(p.totalPulls)
      ? Math.max(0, Math.floor(p.totalPulls))
      : 0;
  const lastPulledId =
    typeof p.lastPulledId === 'string' && COSTUME_BY_ID[p.lastPulledId]
      ? p.lastPulledId
      : null;

  return {
    ownedIds: Array.from(ownedSet),
    equipped: {
      hat: pickEquipped('hat'),
      uniform: pickEquipped('uniform'),
      shoes: pickEquipped('shoes'),
    },
    lastGachaDate,
    totalPulls,
    recentPulls,
    lastPulledId,
  };
}

export function isEquippedEmpty(eq: EquippedCostume): boolean {
  return !eq.hat && !eq.uniform && !eq.shoes;
}
