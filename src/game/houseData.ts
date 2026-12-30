import type { HouseSlot } from './progress';

export interface HouseUpgradeTier {
  level: 0 | 1 | 2 | 3;
  nameJa: string;
  descJa: string;
  cost: number; // Stars required to upgrade FROM (level - 1) TO this level
  swatchHex: string;
}

export interface HouseSlotDef {
  slot: HouseSlot;
  labelJa: string;
  shortJa: string;
  tiers: readonly [HouseUpgradeTier, HouseUpgradeTier, HouseUpgradeTier, HouseUpgradeTier];
}

export const HOUSE_MAX_LEVEL = 3;

export const HOUSE_UPGRADES: readonly HouseSlotDef[] = [
  {
    slot: 'floor',
    labelJa: '床',
    shortJa: '床',
    tiers: [
      { level: 0, nameJa: 'むき出しの板張り', descJa: 'すきま風のある古い木床。', cost: 0, swatchHex: '#6b4c34' },
      { level: 1, nameJa: 'あったかコルク床', descJa: '足音がやさしく響くコルク張り。', cost: 1, swatchHex: '#b98856' },
      { level: 2, nameJa: '磨きオーク材', descJa: 'ツヤのある美しい寄木フローリング。', cost: 3, swatchHex: '#c89252' },
      { level: 3, nameJa: '大理石と金枠タイル', descJa: '光沢あるチェッカー大理石の贅沢床。', cost: 5, swatchHex: '#ebe2d0' },
    ],
  },
  {
    slot: 'wall',
    labelJa: '壁・壁紙',
    shortJa: '壁',
    tiers: [
      { level: 0, nameJa: 'しっくいの古い壁', descJa: 'ひび割れのある素朴な壁面。', cost: 0, swatchHex: '#59483b' },
      { level: 1, nameJa: 'クリーム縦縞の壁紙', descJa: '部屋が明るく見えるしま模様。', cost: 1, swatchHex: '#d9c5a0' },
      { level: 2, nameJa: '木目腰壁＆ペイント', descJa: 'あたたかい腰壁つきの上質仕上げ。', cost: 3, swatchHex: '#9a734b' },
      { level: 3, nameJa: 'チーズ紋様ロイヤル壁', descJa: '黄金の模様が映える特別な壁紙。', cost: 4, swatchHex: '#8d2b24' },
    ],
  },
  {
    slot: 'bed',
    labelJa: 'ベッド',
    shortJa: '寝床',
    tiers: [
      { level: 0, nameJa: 'わらと布切れの寝床', descJa: 'とりあえず眠れる小さな巣。', cost: 0, swatchHex: '#a58a57' },
      { level: 1, nameJa: 'マッチ箱の木製ベッド', descJa: 'ネズミにぴったりの丈夫な箱ベッド。', cost: 2, swatchHex: '#c97b55' },
      { level: 2, nameJa: 'ふかふかボタン布団', descJa: '青いキルトと丸枕の快適ベッド。', cost: 3, swatchHex: '#4f7ea8' },
      { level: 3, nameJa: '天蓋つきチーズ王様寝台', descJa: 'ベルベットカーテン付きの最高級寝床。', cost: 5, swatchHex: '#b92e36' },
    ],
  },
  {
    slot: 'rug',
    labelJa: 'ラグ・絨毯',
    shortJa: '敷物',
    tiers: [
      { level: 0, nameJa: 'なし', descJa: '床がそのまま見えている状態。', cost: 0, swatchHex: '#4b3b2f' },
      { level: 1, nameJa: 'パッチワーク丸ラグ', descJa: '端切れを縫った手づくりの円形ラグ。', cost: 1, swatchHex: '#d1784e' },
      { level: 2, nameJa: 'ふんわり北欧ボーダー', descJa: 'やわらかなフリンジ付きの織り絨毯。', cost: 2, swatchHex: '#567c72' },
      { level: 3, nameJa: '深紅のロイヤル絨毯', descJa: '金色の縁取りが輝く豪華カーペット。', cost: 4, swatchHex: '#9e1f2c' },
    ],
  },
  {
    slot: 'pantry',
    labelJa: 'チーズ棚',
    shortJa: '棚',
    tiers: [
      { level: 0, nameJa: 'どんぐりと空き缶', descJa: '拾った小物を並べた簡易コーナー。', cost: 0, swatchHex: '#7d7f84' },
      { level: 1, nameJa: '木製ミニチーズラック', descJa: '集めたチーズを置ける小さな棚。', cost: 2, swatchHex: '#b07b47' },
      { level: 2, nameJa: 'ティーセットとチーズ台', descJa: 'お皿とカップが揃ったくつろぎ棚。', cost: 3, swatchHex: '#f0dfbe' },
      { level: 3, nameJa: '黄金チーズの飾り棚', descJa: 'ガラスドーム入りの特選チーズ棚。', cost: 5, swatchHex: '#f5b301' },
    ],
  },
  {
    slot: 'lighting',
    labelJa: '照明・灯り',
    shortJa: '照明',
    tiers: [
      { level: 0, nameJa: '小さなろうそく', descJa: 'ボトルのふたに立てた素朴な灯り。', cost: 0, swatchHex: '#e3963e' },
      { level: 1, nameJa: '王冠ランプシェード', descJa: '手もとをやさしく照らす卓上灯。', cost: 1, swatchHex: '#f3d078' },
      { level: 2, nameJa: 'フェアリーライト飾り', descJa: '天井をぐるりと彩るあたたかな連灯。', cost: 2, swatchHex: '#ffdf85' },
      { level: 3, nameJa: 'ミニシャンデリア', descJa: '部屋全体を華やかに包む光の結晶。', cost: 4, swatchHex: '#fff0ad' },
    ],
  },
];

export const TOTAL_UPGRADE_COST = HOUSE_UPGRADES.reduce(
  (sum, def) => sum + def.tiers[1].cost + def.tiers[2].cost + def.tiers[3].cost,
  0,
); // 51

export function getHouseLevelSum(levels: Record<HouseSlot, number>): number {
  return HOUSE_UPGRADES.reduce((sum, def) => sum + (levels[def.slot] ?? 0), 0);
}

export const HOUSE_MAX_LEVEL_SUM = HOUSE_UPGRADES.length * HOUSE_MAX_LEVEL; // 18
