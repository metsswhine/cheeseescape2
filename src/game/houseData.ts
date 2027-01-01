import type { HouseSlot } from './progress';

export type HouseCategory = 'floor' | 'wall' | 'furniture' | 'decoration' | 'lighting';

export interface HouseUpgradeTier {
  level: 0 | 1 | 2 | 3;
  nameJa: string;
  descJa: string;
  cost: number; // Stars required to upgrade FROM (level - 1) TO this level
  swatchHex: string;
}

export interface HouseSlotDef {
  slot: HouseSlot;
  category: HouseCategory;
  labelJa: string;
  shortJa: string;
  tiers: readonly [HouseUpgradeTier, HouseUpgradeTier, HouseUpgradeTier, HouseUpgradeTier];
}

export interface HouseItemDef {
  id: string;
  category: 'furniture' | 'decoration';
  nameJa: string;
  descJa: string;
  cost: number;
  swatchHex: string;
  /** Which mouse behavior it unlocks in the 3D room */
  behaviorHintJa: string;
  /** Approximate anchor in room local XZ (width -5.2..5.2, depth -4.0..4.0) */
  spotX: number;
  spotZ: number;
  radius: number;
}

export interface HouseCategoryTab {
  id: HouseCategory;
  labelEn: string;
  labelJa: string;
}

export const HOUSE_CATEGORIES: readonly HouseCategoryTab[] = [
  { id: 'floor', labelEn: 'FLOOR', labelJa: '床' },
  { id: 'wall', labelEn: 'WALL', labelJa: '壁' },
  { id: 'furniture', labelEn: 'FURNITURE', labelJa: '家具' },
  { id: 'decoration', labelEn: 'DECORATION', labelJa: '装飾' },
  { id: 'lighting', labelEn: 'LIGHTING', labelJa: '照明' },
];

export const HOUSE_MAX_LEVEL = 3;

/**
 * Progressive room shell upgrades (FLOOR, WALL, LIGHTING).
 * Total cost: Floor 15 + Wall 15 + Lighting 4 = 34 stars.
 */
export const HOUSE_TIER_SLOTS: readonly HouseSlotDef[] = [
  {
    slot: 'floor',
    category: 'floor',
    labelJa: '床',
    shortJa: '床',
    tiers: [
      { level: 0, nameJa: 'ボロボロの古い木床', descJa: '剥がれ・傷・シミが残る古い板張り。', cost: 0, swatchHex: '#59402e' },
      { level: 1, nameJa: '修復された木床', descJa: '穴と破損を直し、埃もきれいに掃除済み。', cost: 3, swatchHex: '#8d6644' },
      { level: 2, nameJa: '新しい木製フローリング', descJa: '明るい木目が並ぶ気持ちいい新フローリング。', cost: 5, swatchHex: '#bf8b54' },
      { level: 3, nameJa: '高級木製フローリング', descJa: '自然な木目と艶が輝く特注オーク寄木床。', cost: 7, swatchHex: '#d5a162' },
    ],
  },
  {
    slot: 'wall',
    category: 'wall',
    labelJa: '壁',
    shortJa: '壁',
    tiers: [
      { level: 0, nameJa: '剥がれた古い壁紙', descJa: '破れやシミ、ひび割れのある古い壁。', cost: 0, swatchHex: '#5d4f43' },
      { level: 1, nameJa: '修復された壁', descJa: '破れと汚れを直して清潔な質感に。', cost: 3, swatchHex: '#b9a68f' },
      { level: 2, nameJa: '新しい壁紙', descJa: 'やさしいクリーム縦縞の明るい壁紙。', cost: 5, swatchHex: '#e6d4b3' },
      { level: 3, nameJa: '高級パネル＆ロイヤル壁', descJa: '木製腰壁と金縁モールディングの上質仕上げ。', cost: 7, swatchHex: '#8e3b36' },
    ],
  },
  {
    slot: 'lighting',
    category: 'lighting',
    labelJa: '照明',
    shortJa: '照明',
    tiers: [
      { level: 0, nameJa: '薄暗い小さな灯り', descJa: '古いろうそくがぼんやり照らす寂しい明かり。', cost: 0, swatchHex: '#a36f38' },
      { level: 1, nameJa: 'あたたかい室内灯', descJa: '部屋全体がやわらかな電球色に包まれる。', cost: 1, swatchHex: '#f0c46c' },
      { level: 2, nameJa: '間接照明＆フェアリーライト', descJa: '天井を彩る連灯と壁からの優しい間接光。', cost: 1, swatchHex: '#ffe08a' },
      { level: 3, nameJa: '豪華シャンデリア＆陽光', descJa: '結晶シャンデリアと窓の光が満ちる憧れの空間。', cost: 2, swatchHex: '#fff3b8' },
    ],
  },
];

/**
 * Individual unlockable FURNITURE & DECORATION items (data-driven prices).
 * Furniture subtotal: 3+4+3+2+3+2+5+3 = 25 stars
 * Decoration subtotal: 2+2+2+3+2+2 = 13 stars
 * Grand total across all 72 stars: 15 (Floor) + 15 (Wall) + 25 (Furniture) + 13 (Decoration) + 4 (Lighting) = 72!
 */
export const HOUSE_ITEMS: readonly HouseItemDef[] = [
  // === FURNITURE (25 stars) ===
  {
    id: 'bed',
    category: 'furniture',
    nameJa: 'ネズミ用ベッド',
    descJa: 'ふかふかのキルト布団と丸枕の可愛いベッド。',
    cost: 3,
    swatchHex: '#527ca6',
    behaviorHintJa: 'ネズミがベッドでぐっすり眠ります',
    spotX: 3.1,
    spotZ: -1.8,
    radius: 1.5,
  },
  {
    id: 'sofa',
    category: 'furniture',
    nameJa: 'ソファ',
    descJa: 'クッション付きのやわらかいミニチュアソファ。',
    cost: 4,
    swatchHex: '#c85a53',
    behaviorHintJa: 'ネズミがソファでくつろぎます',
    spotX: -0.2,
    spotZ: -2.4,
    radius: 1.35,
  },
  {
    id: 'table',
    category: 'furniture',
    nameJa: 'テーブル',
    descJa: 'チーズと花瓶が似合う丸い木製テーブル。',
    cost: 3,
    swatchHex: '#b57b45',
    behaviorHintJa: 'ネズミがテーブルの周りに集まります',
    spotX: -0.1,
    spotZ: 0.4,
    radius: 1.05,
  },
  {
    id: 'chair',
    category: 'furniture',
    nameJa: '椅子',
    descJa: 'テーブルとおそろいの可愛いミニチュアチェア。',
    cost: 2,
    swatchHex: '#9c6334',
    behaviorHintJa: 'おやつタイムがもっと楽しくなります',
    spotX: -1.35,
    spotZ: 0.55,
    radius: 0.55,
  },
  {
    id: 'bookshelf',
    category: 'furniture',
    nameJa: '本棚',
    descJa: 'カラフルな小さな本がずらりと並ぶ木製本棚。',
    cost: 3,
    swatchHex: '#7e5232',
    behaviorHintJa: 'ネズミが本棚の前でキョロキョロ探検します',
    spotX: -3.9,
    spotZ: -2.35,
    radius: 1.1,
  },
  {
    id: 'storage',
    category: 'furniture',
    nameJa: '収納棚',
    descJa: 'おもちゃやチーズをしまえる整理棚。',
    cost: 2,
    swatchHex: '#8d7355',
    behaviorHintJa: '散らかった木箱がすっきり片付きます',
    spotX: 3.9,
    spotZ: 1.2,
    radius: 0.9,
  },
  {
    id: 'kitchen',
    category: 'furniture',
    nameJa: '小さなキッチン',
    descJa: 'シンクとコンロが揃ったネズミ専用の調理台。',
    cost: 5,
    swatchHex: '#e6d8c3',
    behaviorHintJa: 'ネズミがごはんを食べに集まります',
    spotX: -3.9,
    spotZ: 0.8,
    radius: 1.15,
  },
  {
    id: 'cupboard',
    category: 'furniture',
    nameJa: '食器棚',
    descJa: 'ティーセットとお皿を飾れるガラス扉の棚。',
    cost: 3,
    swatchHex: '#6c8778',
    behaviorHintJa: '部屋が一気に温かいカフェ風に',
    spotX: -2.3,
    spotZ: -2.9,
    radius: 0.9,
  },

  // === DECORATION (13 stars) ===
  {
    id: 'clock',
    category: 'decoration',
    nameJa: '壁掛け時計',
    descJa: '振り子つきのレトロで可愛い壁掛け時計。',
    cost: 2,
    swatchHex: '#d4a23b',
    behaviorHintJa: '奥の壁で針がチクタク動きます',
    spotX: 1.5,
    spotZ: -3.85,
    radius: 0.3,
  },
  {
    id: 'plant',
    category: 'decoration',
    nameJa: '観葉植物',
    descJa: '元気な緑が部屋を明るくする鉢植え。',
    cost: 2,
    swatchHex: '#4b9c54',
    behaviorHintJa: '部屋の空気がすっきり爽やかに',
    spotX: 4.1,
    spotZ: -0.2,
    radius: 0.65,
  },
  {
    id: 'lamp',
    category: 'decoration',
    nameJa: '卓上ランプ',
    descJa: 'テーブルやベッド脇を照らす優しいシェード灯。',
    cost: 2,
    swatchHex: '#f5d27a',
    behaviorHintJa: '温かな光の輪が足元に広がります',
    spotX: 1.75,
    spotZ: -2.75,
    radius: 0.45,
  },
  {
    id: 'curtain',
    category: 'decoration',
    nameJa: '窓のカーテン',
    descJa: 'タッセル付きのふわりとしたレース＆布カーテン。',
    cost: 3,
    swatchHex: '#d9786c',
    behaviorHintJa: '窓辺が柔らかくおしゃれな装いに',
    spotX: -0.2,
    spotZ: -3.85,
    radius: 0.25,
  },
  {
    id: 'frame',
    category: 'decoration',
    nameJa: '額縁',
    descJa: '黄金チーズの名画が入った金縁のフレーム。',
    cost: 2,
    swatchHex: '#c99b2e',
    behaviorHintJa: '壁を上品に彩るアートフレーム',
    spotX: -3.4,
    spotZ: -3.85,
    radius: 0.2,
  },
  {
    id: 'toy',
    category: 'decoration',
    nameJa: 'おもちゃ',
    descJa: '積み木とコロコロボールで遊べるおもちゃコーナー。',
    cost: 2,
    swatchHex: '#e85d75',
    behaviorHintJa: 'ネズミがボールや積み木のそばで遊びます',
    spotX: 1.85,
    spotZ: 1.9,
    radius: 0.85,
  },
];

// Kept for backwards compatibility with any legacy import
export const HOUSE_UPGRADES = HOUSE_TIER_SLOTS;

export const TOTAL_TIER_UPGRADE_COST = HOUSE_TIER_SLOTS.reduce(
  (sum, def) => sum + def.tiers[1].cost + def.tiers[2].cost + def.tiers[3].cost,
  0,
); // 34

export const TOTAL_ITEM_UPGRADE_COST = HOUSE_ITEMS.reduce((sum, it) => sum + it.cost, 0); // 38

export const TOTAL_UPGRADE_COST = TOTAL_TIER_UPGRADE_COST + TOTAL_ITEM_UPGRADE_COST; // 72

export const HOUSE_MAX_COMPLETION_COUNT = HOUSE_TIER_SLOTS.length * HOUSE_MAX_LEVEL + HOUSE_ITEMS.length; // 9 + 14 = 23

export function getHouseCompletionCount(
  levels: Record<HouseSlot, number>,
  ownedItems?: Record<string, boolean>,
): number {
  let count = 0;
  for (const def of HOUSE_TIER_SLOTS) {
    count += Math.min(HOUSE_MAX_LEVEL, levels[def.slot] ?? 0);
  }
  if (ownedItems) {
    for (const item of HOUSE_ITEMS) {
      if (ownedItems[item.id]) count += 1;
    }
  }
  return count;
}

export function getHouseLevelSum(levels: Record<HouseSlot, number>): number {
  return HOUSE_TIER_SLOTS.reduce((sum, def) => sum + (levels[def.slot] ?? 0), 0);
}

export const HOUSE_MAX_LEVEL_SUM = HOUSE_TIER_SLOTS.length * HOUSE_MAX_LEVEL;

export interface RareUpgradeDef {
  id: string;
  category: HouseCategory;
  /** Defined for tier skin replacements (floor / wall / lighting) */
  tierSlot?: 'floor' | 'wall' | 'lighting';
  nameJa: string;
  subtitleJa: string;
  descJa: string;
  rarityTag: string;
  swatchHex: string;
  accentHex: string;
  behaviorHintJa: string;
  /** Approximate anchor in room local XZ (for furniture/decoration preview ring & placement) */
  spotX?: number;
  spotZ?: number;
  radius?: number;
}

/**
 * Ad-exclusive ultra-luxury RARE upgrades (unlocked ONLY by watching a rewarded ad, never stars).
 * Independent from star balance and existing LV.0-3 progress.
 */
export const RARE_UPGRADES: readonly RareUpgradeDef[] = [
  {
    id: 'rare_floor_marble',
    category: 'floor',
    tierSlot: 'floor',
    nameJa: '王宮ホワイト大理石＆金象嵌',
    subtitleJa: 'ROYAL MARBLE',
    descJa: '白大理石と金の象嵌が輝く鏡面フロア。中央のラグもロイヤルサファイアのベルベット仕様に変化します。',
    rarityTag: 'VIP RARE',
    swatchHex: '#f1eadc',
    accentHex: '#e6b848',
    behaviorHintJa: 'LV.3床ともいつでも切替可能',
  },
  {
    id: 'rare_wall_emerald',
    category: 'wall',
    tierSlot: 'wall',
    nameJa: 'エメラルド宮殿ベルベット壁',
    subtitleJa: 'ROYAL EMERALD',
    descJa: '深いエメラルドのダマスク壁紙に、黒檀調の腰壁と24金モールディングを合わせた特別仕様。',
    rarityTag: 'VIP RARE',
    swatchHex: '#155045',
    accentHex: '#ecc154',
    behaviorHintJa: 'LV.3壁ともいつでも切替可能',
  },
  {
    id: 'rare_fireplace',
    category: 'furniture',
    nameJa: '黄金装飾の大理石暖炉',
    subtitleJa: 'GRAND HEARTH',
    descJa: '白大理石と金箔ミラーで仕立てた高級暖炉。揺れる炎が部屋とネズミたちを温かく照らします。',
    rarityTag: 'VIP RARE',
    swatchHex: '#e8dfd1',
    accentHex: '#ff8a3d',
    behaviorHintJa: '左前コーナーで本物の炎がゆらめきます',
    spotX: -4.85,
    spotZ: 2.95,
    radius: 0.92,
  },
  {
    id: 'rare_fountain',
    category: 'decoration',
    nameJa: '黄金の3段チーズ噴水',
    subtitleJa: 'CHEESE FOUNTAIN',
    descJa: '大理石の台座に黄金のチーズがとろとろと流れ落ちる王宮噴水。頂上の王冠がくるくる輝きます。',
    rarityTag: 'VIP RARE',
    swatchHex: '#f6c542',
    accentHex: '#fff1a8',
    behaviorHintJa: '右前コーナーでチーズの滝と光が舞います',
    spotX: 3.65,
    spotZ: 2.95,
    radius: 0.72,
  },
  {
    id: 'rare_lighting_aurora',
    category: 'lighting',
    tierSlot: 'lighting',
    nameJa: '星空キャノピー＆大シャンデリア',
    subtitleJa: 'CELESTIAL GRAND',
    descJa: '二段式クリスタル大シャンデリアに加え、星と三日月の天蓋飾りと金色の光の粒が空間を彩ります。',
    rarityTag: 'VIP RARE',
    swatchHex: '#28365e',
    accentHex: '#ffe58f',
    behaviorHintJa: '夜や雨の時間が特に幻想的に輝きます',
  },
];

export const RARE_MAX_COUNT = RARE_UPGRADES.length;

export function getRareUnlockCount(rareUnlocks?: Record<string, boolean>): number {
  if (!rareUnlocks) return 0;
  return RARE_UPGRADES.reduce((sum, u) => sum + (rareUnlocks[u.id] ? 1 : 0), 0);
}

