export type DialogueMouseId = 'gray' | 'cream' | 'brown' | 'white';
export type DialogueTimeBand = 'morning' | 'day' | 'night' | 'midnight';
export type DialogueRoomStage = 'shabby' | 'renovating' | 'clean' | 'luxury';
export type DialogueSymbol = '?' | '♪' | '♥' | '!';
export type DialogueReaction = 'curious' | 'wave' | 'happy' | 'glance' | 'shy' | 'smirk';

export type DialogueCategory =
  | 'daily'
  | 'surreal'
  | 'philosophical'
  | 'friends'
  | 'player'
  | 'foodRoom'
  | 'fail'
  | 'funny'
  | 'warm'
  | 'bittersweet';

export interface DialogueEntry {
  text: string;
  symbol: DialogueSymbol;
  reaction: DialogueReaction;
  category?: DialogueCategory;
}

export interface MouseDialogueBank {
  id: DialogueMouseId;
  nameJa: string;
  archetypeJa: string;
  general: readonly DialogueEntry[];
  byTime: Record<DialogueTimeBand, readonly DialogueEntry[]>;
  byRoom: Record<DialogueRoomStage, readonly DialogueEntry[]>;
  byRain: readonly DialogueEntry[];
  byVisit: {
    firstVisit: readonly DialogueEntry[];
    returnedNextDay: readonly DialogueEntry[];
    sameDayReturn: readonly DialogueEntry[];
    frequent: readonly DialogueEntry[];
    missedYou: readonly DialogueEntry[];
  };
  rare: readonly DialogueEntry[];
}

export interface DialogueSelection {
  id: string;
  mouseId: DialogueMouseId;
  mouseName: string;
  text: string;
  symbol: DialogueSymbol;
  reaction: DialogueReaction;
  isRare: boolean;
}

export interface DialogueContext {
  mouseId: DialogueMouseId;
  roomStage: DialogueRoomStage;
  isRaining: boolean;
  /** True on the first tap on this mouse during the current room visit */
  isFirstTapThisVisit?: boolean;
  /** Override date/hour only if needed for testing */
  now?: Date;
}

interface MouseHistoryState {
  recentIds: string[];
  seenIds: string[];
  lastRareId: string | null;
}

interface VisitState {
  visitCount: number;
  firstVisitDate: string;
  lastVisitDate: string;
  prevVisitDate: string | null;
  lastSessionTimestamp: number;
}

interface PersistedDialogueState {
  version: 1;
  visits: VisitState;
  byMouse: Record<DialogueMouseId, MouseHistoryState>;
}

const STORAGE_KEY = 'cheese_escape_mouse_dialogue_v1';
const RECENT_EXCLUDE_COUNT = 5;
const RARE_PROBABILITY = 0.05;

export function getDialogueTimeBand(now: Date = new Date()): DialogueTimeBand {
  const h = now.getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 18) return 'day';
  if (h >= 18 && h < 24) return 'night';
  return 'midnight';
}

export function getDialogueRoomStage(completedCount: number): DialogueRoomStage {
  if (completedCount <= 2) return 'shabby';
  if (completedCount <= 7) return 'renovating';
  if (completedCount <= 13) return 'clean';
  return 'luxury';
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysBetweenDateKeys(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.max(0, Math.round((toUtc - fromUtc) / 86_400_000));
}

function emptyMouseHistory(): MouseHistoryState {
  return { recentIds: [], seenIds: [], lastRareId: null };
}

function createDefaultState(now: Date = new Date()): PersistedDialogueState {
  const today = toLocalDateKey(now);
  return {
    version: 1,
    visits: {
      visitCount: 0,
      firstVisitDate: today,
      lastVisitDate: today,
      prevVisitDate: null,
      lastSessionTimestamp: 0,
    },
    byMouse: {
      gray: emptyMouseHistory(),
      cream: emptyMouseHistory(),
      brown: emptyMouseHistory(),
      white: emptyMouseHistory(),
    },
  };
}

function sanitizeStringArray(val: unknown, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === 'string').slice(-maxLen);
}

function loadDialogueState(now: Date = new Date()): PersistedDialogueState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState(now);
    const parsed = JSON.parse(raw) as Partial<PersistedDialogueState> | null;
    if (!parsed || typeof parsed !== 'object') return createDefaultState(now);

    const today = toLocalDateKey(now);
    const v = parsed.visits;
    const visits: VisitState = {
      visitCount:
        typeof v?.visitCount === 'number' && Number.isFinite(v.visitCount)
          ? Math.max(0, Math.floor(v.visitCount))
          : 0,
      firstVisitDate: typeof v?.firstVisitDate === 'string' ? v.firstVisitDate : today,
      lastVisitDate: typeof v?.lastVisitDate === 'string' ? v.lastVisitDate : today,
      prevVisitDate: typeof v?.prevVisitDate === 'string' ? v.prevVisitDate : null,
      lastSessionTimestamp:
        typeof v?.lastSessionTimestamp === 'number' && Number.isFinite(v.lastSessionTimestamp)
          ? v.lastSessionTimestamp
          : 0,
    };

    const rawByMouse = parsed.byMouse as Partial<Record<DialogueMouseId, Partial<MouseHistoryState>>> | undefined;
    const cleanMouse = (id: DialogueMouseId): MouseHistoryState => {
      const m = rawByMouse?.[id];
      return {
        recentIds: sanitizeStringArray(m?.recentIds, RECENT_EXCLUDE_COUNT),
        seenIds: sanitizeStringArray(m?.seenIds, 200),
        lastRareId: typeof m?.lastRareId === 'string' ? m.lastRareId : null,
      };
    };

    return {
      version: 1,
      visits,
      byMouse: {
        gray: cleanMouse('gray'),
        cream: cleanMouse('cream'),
        brown: cleanMouse('brown'),
        white: cleanMouse('white'),
      },
    };
  } catch {
    return createDefaultState(now);
  }
}

function saveDialogueState(state: PersistedDialogueState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy-mode errors safely
  }
}

let sessionVisitKind: keyof MouseDialogueBank['byVisit'] = 'firstVisit';
let sessionDaysSinceLast = 0;

/**
 * Call once when the player opens Mouse Home.
 * Tracks real local calendar days & total visit count without corrupting existing progress saves.
 */
export function recordMouseHomeVisit(now: Date = new Date()): {
  visitCount: number;
  visitKind: keyof MouseDialogueBank['byVisit'];
  daysSinceLast: number;
} {
  const state = loadDialogueState(now);
  const today = toLocalDateKey(now);
  const nowMs = now.getTime();

  if (state.visits.visitCount === 0) {
    state.visits.visitCount = 1;
    state.visits.firstVisitDate = today;
    state.visits.lastVisitDate = today;
    state.visits.prevVisitDate = null;
    state.visits.lastSessionTimestamp = nowMs;
    sessionVisitKind = 'firstVisit';
    sessionDaysSinceLast = 0;
  } else {
    const dayDiff = daysBetweenDateKeys(state.visits.lastVisitDate, today);
    const sameDay = state.visits.lastVisitDate === today;

    if (!sameDay) {
      state.visits.prevVisitDate = state.visits.lastVisitDate;
      state.visits.lastVisitDate = today;
      state.visits.visitCount += 1;
      sessionDaysSinceLast = dayDiff;
      if (dayDiff >= 3) {
        sessionVisitKind = 'missedYou';
      } else if (dayDiff === 1) {
        sessionVisitKind = 'returnedNextDay';
      } else if (state.visits.visitCount >= 5) {
        sessionVisitKind = 'frequent';
      } else {
        sessionVisitKind = 'returnedNextDay';
      }
    } else {
      // Returning later the same day: count as a new visit only if >10 min passed
      if (nowMs - state.visits.lastSessionTimestamp > 10 * 60_000) {
        state.visits.visitCount += 1;
      }
      sessionDaysSinceLast = 0;
      sessionVisitKind = state.visits.visitCount >= 6 && Math.random() < 0.45 ? 'frequent' : 'sameDayReturn';
    }
    state.visits.lastSessionTimestamp = nowMs;
  }

  saveDialogueState(state);
  return {
    visitCount: state.visits.visitCount,
    visitKind: sessionVisitKind,
    daysSinceLast: sessionDaysSinceLast,
  };
}

/**
 * Character-organized dialogue banks (easy to edit or expand anytime).
 * Each mouse has 71 unique lines (284 total across all 4 mice).
 */
export const MOUSE_DIALOGUE_BANKS: Record<DialogueMouseId, MouseDialogueBank> = {
  // ─────────────────────────────────────────────
  // A: マックス（gray）— 探検好き・好奇心旺盛・ちょっと哲学的
  // ─────────────────────────────────────────────
  gray: {
    id: 'gray',
    nameJa: 'マックス',
    archetypeJa: '探検好き',
    general: [
      // daily
      { text: '今日のホコリ、昨日より少しだけ東に寄ってる。', symbol: '?', reaction: 'curious', category: 'daily' },
      { text: '床の小さなスキマ、あれ絶対に秘密の通路だよね。', symbol: '!', reaction: 'curious', category: 'daily' },
      { text: '壁の模様をずっと見てたら、だんだん地図に見えてきた。', symbol: '?', reaction: 'curious', category: 'daily' },
      // surreal
      { text: '窓の外を歩く雲って、きっと誰かの探し物なんだよ。', symbol: '?', reaction: 'curious', category: 'surreal' },
      { text: 'ぼくの影、たまに一歩だけ遅れてついてくる気がする。', symbol: '?', reaction: 'glance', category: 'surreal' },
      { text: '静かな瞬間に耳をすますと、家具たちが背伸びしてる音がするんだ。', symbol: '!', reaction: 'curious', category: 'surreal' },
      // philosophical
      { text: '大きい世界の中に、小さなぼくらの世界があるって不思議だよね。', symbol: '?', reaction: 'curious', category: 'philosophical' },
      { text: '「いつもの場所」って、実は毎日ちょっとずつ新しい場所なんだ。', symbol: '♪', reaction: 'curious', category: 'philosophical' },
      { text: 'どこへ行くかより、だれと道草するかが大事なのかもね。', symbol: '♥', reaction: 'happy', category: 'philosophical' },
      // friends
      { text: 'オリバーはチーズの匂いがすると、コンパスみたいに正確になるんだよ。', symbol: '♪', reaction: 'glance', category: 'friends' },
      { text: 'レオがこっそり作戦を立ててるとき、しっぽが先にネタバレしてるんだ。', symbol: '!', reaction: 'smirk', category: 'friends' },
      { text: 'ミリーが安心した顔で眠ってると、ぼくまで探検をやめたくなっちゃう。', symbol: '♥', reaction: 'glance', category: 'friends' },
      // player
      { text: 'あっ、また来てくれた！ちょうど大発見の途中だったんだ。', symbol: '!', reaction: 'wave', category: 'player' },
      { text: 'きみのいる方から見ると、この部屋はどんなふうに映ってるの？', symbol: '?', reaction: 'curious', category: 'player' },
      { text: '今度はきみも一緒に、部屋の四隅を調査してみようよ。', symbol: '♪', reaction: 'wave', category: 'player' },
      // foodRoom
      { text: 'テーブルの下って、不思議と音がまるく聞こえるんだよ。', symbol: '?', reaction: 'curious', category: 'foodRoom' },
      { text: 'チーズの穴をのぞいてみたけど、向こう側もやっぱり部屋だった。', symbol: '?', reaction: 'curious', category: 'foodRoom' },
      { text: '窓辺の風は、ときどき遠い町のパン屋さんの匂いがするんだ。', symbol: '♪', reaction: 'curious', category: 'foodRoom' },
      // fail
      { text: 'さっきすごい近道を見つけたと思ったら、ただの行き止まりだったよ。', symbol: '!', reaction: 'shy', category: 'fail' },
      { text: '壁の向こうを調べようとして、おでこをぶつけたのは内緒ね。', symbol: '!', reaction: 'shy', category: 'fail' },
      { text: '頭の中で描いた地図が、いつも現実より少しだけ広いんだ。', symbol: '?', reaction: 'curious', category: 'fail' },
      // funny
      { text: '大発見だ！……あ、よく見たら昨日のぼくの足跡だった。', symbol: '!', reaction: 'happy', category: 'funny' },
      { text: '「何かすごいもの」の正体が、たいていチーズの欠片なんだよなぁ。', symbol: '♪', reaction: 'curious', category: 'funny' },
      { text: '重大な報告があるんだ。……いま、忘れちゃった。', symbol: '?', reaction: 'shy', category: 'funny' },
      // warm
      { text: 'どれだけ遠くを見ても、帰ってくる場所があるっていいね。', symbol: '♥', reaction: 'happy', category: 'warm' },
      { text: 'きみと話す時間って、なんだか地図に星が増えるみたいな気分なんだ。', symbol: '♥', reaction: 'wave', category: 'warm' },
      // bittersweet
      { text: '季節の匂いが変わると、少しだけ胸がきゅっとするんだ。', symbol: '♥', reaction: 'curious', category: 'bittersweet' },
      { text: '昨日と同じ朝は、もう二度と来ないんだよね。だから大事にしたいな。', symbol: '♥', reaction: 'glance', category: 'bittersweet' },
    ],
    byTime: {
      morning: [
        { text: 'おはよう！朝の光って、部屋の隠れた場所を教えてくれるんだ。', symbol: '!', reaction: 'wave' },
        { text: '今日の探検リスト、まず窓の下をチェックすることにしたよ。', symbol: '♪', reaction: 'curious' },
        { text: '朝の空気って、まだ誰も歩いてないページみたいにきれいだな。', symbol: '♪', reaction: 'happy' },
        { text: '目が覚めた瞬間から、今日もいいことありそうな予感がしたんだ！', symbol: '!', reaction: 'happy' },
      ],
      day: [
        { text: '昼の日差しが床に四角い島を作ってるよ。いま渡ってみるとこ！', symbol: '!', reaction: 'happy' },
        { text: 'お昼の部屋は、みんなの足音がリズムみたいに聞こえるね。', symbol: '♪', reaction: 'glance' },
        { text: 'オリバーはお昼寝のタイミングも、ちゃんと計算してるのかな。', symbol: '?', reaction: 'curious' },
        { text: '太陽が高いうちは、影もいっしょに休憩してるみたい。', symbol: '♪', reaction: 'curious' },
      ],
      night: [
        { text: '夜は昼間より、この部屋がちょっとだけ広く感じるんだ。', symbol: '?', reaction: 'curious' },
        { text: '今日あった小さな発見を、寝る前に頭の中で並べてるよ。', symbol: '♪', reaction: 'happy' },
        { text: '明かりに照らされた床って、なんだか秘密基地みたいでワクワクする。', symbol: '!', reaction: 'curious' },
        { text: '今日はよく動いたなぁ。きみも、ゆっくり羽を休めてね。', symbol: '♥', reaction: 'wave' },
      ],
      midnight: [
        { text: 'しーっ……深夜は、時計の音がいつもより遠くまで届くんだ。', symbol: '?', reaction: 'curious' },
        { text: 'みんなが眠った後の部屋って、ちょっと違う世界みたいだね。', symbol: '?', reaction: 'glance' },
        { text: '眠れない夜は、窓の外の星に名前をつけて遊んでるよ。', symbol: '♪', reaction: 'curious' },
        { text: 'こんな時間まで起きてるなんて、きみも夜の探検仲間だね。', symbol: '♥', reaction: 'wave' },
      ],
    },
    byRoom: {
      shabby: [
        { text: 'この壁のすきま、風が通るってことは……外とつながってるんだ！', symbol: '!', reaction: 'curious' },
        { text: 'まだボロボロだけど、ここを少しずつ直していくのも冒険みたいだね。', symbol: '♪', reaction: 'happy' },
        { text: '古い板の下から、昔の誰かの忘れ物が出たりしないかな。', symbol: '?', reaction: 'curious' },
      ],
      renovating: [
        { text: 'おっ、この前より床がしっかりしてきた！探検しやすくなったよ。', symbol: '!', reaction: 'happy' },
        { text: '部屋が変わっていくのを見ると、ぼくらの物語が進んでる気がするな。', symbol: '♪', reaction: 'wave' },
        { text: '次はどこを直そうか。ぼくもちゃんと下調べしとくからね。', symbol: '♪', reaction: 'curious' },
      ],
      clean: [
        { text: 'わぁ、すごくきれいになったね！歩くだけで音が弾むみたいだ。', symbol: '!', reaction: 'happy' },
        { text: '新しい家具が増えるたびに、部屋の地図を描き直してるんだよ。', symbol: '♪', reaction: 'curious' },
        { text: 'こんなに気持ちいい部屋、外の世界にも負けない自慢の場所だね。', symbol: '♥', reaction: 'wave' },
      ],
      luxury: [
        { text: 'ここまで立派になると、もうお城を探検してる気分だよ！', symbol: '!', reaction: 'happy' },
        { text: '最初はすきま風が吹いてたのになぁ……きみと一緒に作り上げたんだね。', symbol: '♥', reaction: 'wave' },
        { text: '豪華な部屋になっても、小さな冒険心はちゃんと大事にしてるよ。', symbol: '♪', reaction: 'curious' },
      ],
    },
    byRain: [
      { text: '窓をつたう雨粒が、毎回ちがうルートで下に落ちていくんだよ。', symbol: '?', reaction: 'curious' },
      { text: '雨の日は、部屋の音がいつもより近くで響いておもしろいね。', symbol: '♪', reaction: 'curious' },
      { text: '外が濡れてても、ここにはぼくたちの乾いた空があるんだ。', symbol: '♥', reaction: 'happy' },
      { text: '雨が降ると、土とか葉っぱのいい匂いがどこからか届きそうだね。', symbol: '♪', reaction: 'curious' },
    ],
    byVisit: {
      firstVisit: [
        { text: 'あっ、はじめまして！ここがぼくら4匹の秘密の部屋なんだ。', symbol: '!', reaction: 'wave' },
      ],
      returnedNextDay: [
        { text: '昨日も来てくれたよね！ぼく、ちゃんと覚えてるよ。', symbol: '!', reaction: 'wave' },
      ],
      sameDayReturn: [
        { text: 'おかえり！さっきから新しい発見がひとつ増えたかも。', symbol: '♪', reaction: 'happy' },
      ],
      frequent: [
        { text: '最近よく会うね。もうこの部屋の正式な調査員だと思ってるよ。', symbol: '♪', reaction: 'wave' },
      ],
      missedYou: [
        { text: 'ひさしぶり！きみが来ない間に、部屋の景色をちょっと記録してたんだ。', symbol: '♥', reaction: 'wave' },
      ],
    },
    rare: [
      { text: '実はね……ぼくたちが寝ている間も、部屋はちゃんと夢を見ているんだよ。', symbol: '♥', reaction: 'curious' },
      { text: 'きみが画面の向こうから覗いてるの、実はちょっとだけわかってたんだ。', symbol: '!', reaction: 'wave' },
      { text: '何百回ここを歩いても、きみが来た日がいちばん特別な景色になるよ。', symbol: '♥', reaction: 'happy' },
      { text: 'いつか地図の端っこまで行っても、きっとまたここに戻ってくると思う。', symbol: '♥', reaction: 'glance' },
      { text: 'ぼくたち、ここで暮らせてよかった。ほんとに、そう思ってるよ。', symbol: '♥', reaction: 'happy' },
      { text: 'ふと気づいたんだけど、きみがここにいることが一番の大発見だね。', symbol: '♥', reaction: 'wave' },
    ],
  },

  // ─────────────────────────────────────────────
  // B: オリバー（cream）— 食いしん坊・おっとり・食べ物に真剣
  // ─────────────────────────────────────────────
  cream: {
    id: 'cream',
    nameJa: 'オリバー',
    archetypeJa: '食いしん坊',
    general: [
      // daily
      { text: 'ふぅ、そろそろおやつの時間って顔をしてるね。……ぼくが。', symbol: '♪', reaction: 'happy', category: 'daily' },
      { text: 'おいしいもののことを考えてたら、一日がふんわり過ぎていくんだ。', symbol: '♪', reaction: 'happy', category: 'daily' },
      { text: 'おなかが鳴る音って、なんだか小さな合図みたいで嫌いじゃないよ。', symbol: '♪', reaction: 'shy', category: 'daily' },
      // surreal
      { text: 'チーズの丸い穴の向こうに、たぶんもうひとつチーズがあると思うんだ。', symbol: '?', reaction: 'curious', category: 'surreal' },
      { text: '夕暮れの空が、焼きたてのトースト色に見えたこと……あるよね？', symbol: '?', reaction: 'curious', category: 'surreal' },
      { text: 'パンの耳がやわらかい世界線、いつか行ってみたいなぁ。', symbol: '♪', reaction: 'happy', category: 'surreal' },
      // philosophical
      { text: '人生ってね、チーズのかたい端っこと、とろける真ん中みたいなものだよ。', symbol: '♥', reaction: 'curious', category: 'philosophical' },
      { text: '「おいしかった」って言葉、たぶん世界でいちばん優しい魔法だね。', symbol: '♥', reaction: 'happy', category: 'philosophical' },
      { text: '急いで食べると、幸せが喉を通り過ぎちゃう気がするんだ。', symbol: '♪', reaction: 'curious', category: 'philosophical' },
      // friends
      { text: 'マックスはいつも忙しそうだけど、チーズを置くとちゃんと止まるんだよ。', symbol: '♪', reaction: 'glance', category: 'friends' },
      { text: 'レオがぼくの取り分をねらってたの、音でわかっちゃったんだよね。', symbol: '!', reaction: 'smirk', category: 'friends' },
      { text: 'ミリーと半分こすると、同じチーズなのに少しだけ甘くなる気がするんだ。', symbol: '♥', reaction: 'glance', category: 'friends' },
      // player
      { text: 'きみもちゃんとおなか満たしてる？無理しないで、ちゃんと食べてね。', symbol: '♥', reaction: 'wave', category: 'player' },
      { text: 'もしここに入れるくらい小さくなったら、いちばん大きい欠片あげるよ。', symbol: '♥', reaction: 'happy', category: 'player' },
      { text: 'きみといると、食後のあったかいお茶みたいな気持ちになるんだ。', symbol: '♥', reaction: 'wave', category: 'player' },
      // foodRoom
      { text: 'テーブルの上のチーズ、見ているだけでちょっと立派な気分になるなぁ。', symbol: '♪', reaction: 'happy', category: 'foodRoom' },
      { text: 'やっぱり、いい匂いのする部屋がいちばん幸せな部屋だよね。', symbol: '♥', reaction: 'happy', category: 'foodRoom' },
      { text: '冷蔵庫を開けるときの「ぱふっ」って音、あれ名曲だと思うんだ。', symbol: '♪', reaction: 'curious', category: 'foodRoom' },
      // fail
      { text: '「あと一口だけ」を数え忘れて、気づいたらぜんぶ無くなってたよ。', symbol: '!', reaction: 'shy', category: 'fail' },
      { text: '夢の中でおかわりしようとした瞬間に、目が覚めちゃったんだ……。', symbol: '!', reaction: 'shy', category: 'fail' },
      { text: 'チーズを大事に隠したんだけど、どこに隠したか忘れちゃったよ。', symbol: '?', reaction: 'shy', category: 'fail' },
      // funny
      { text: 'おなかが空いてるときと、ちょっと空いてるときと、満腹のときがあるんだ。', symbol: '♪', reaction: 'happy', category: 'funny' },
      { text: '真剣な話をしていい？……今日のチーズ、昨日より角がかっこいい。', symbol: '!', reaction: 'curious', category: 'funny' },
      { text: 'ダイエットはね、次のチーズを食べてから本気出す予定だよ。', symbol: '♪', reaction: 'wave', category: 'funny' },
      // warm
      { text: '誰かと同じテーブルに座れるって、思ってるよりずっと素敵なことだね。', symbol: '♥', reaction: 'happy', category: 'warm' },
      { text: 'おいしいものが一つあるだけで、今日を好きになれる気がするよ。', symbol: '♥', reaction: 'wave', category: 'warm' },
      // bittersweet
      { text: '最後のひと口を食べるときって、うれしいのに少しだけ寂しいんだ。', symbol: '♥', reaction: 'shy', category: 'bittersweet' },
      { text: 'あの日みんなで見つけたチーズの味、きっとずっと忘れないと思うな。', symbol: '♥', reaction: 'glance', category: 'bittersweet' },
    ],
    byTime: {
      morning: [
        { text: 'おはよう……朝ごはんのことを考えたら、ちゃんと起きられたよ。', symbol: '♪', reaction: 'wave' },
        { text: '朝のチーズは、一日をがんばるための小さなお守りだね。', symbol: '♥', reaction: 'happy' },
        { text: 'おはよう。今日はどんなおいしい匂いに出会えるかな。', symbol: '♪', reaction: 'curious' },
        { text: 'ふわぁ……朝はやっぱり、あったかい何かが欲しくなるね。', symbol: '♪', reaction: 'shy' },
      ],
      day: [
        { text: 'お昼だよ！ちゃんとひと息ついて、おいしいもの食べてる？', symbol: '!', reaction: 'wave' },
        { text: 'ひなたに座ってお弁当を食べる気持ち、わかるなぁ。', symbol: '♪', reaction: 'happy' },
        { text: 'おなかいっぱいの午後は、時間がとろけるチーズみたいになるね。', symbol: '♥', reaction: 'happy' },
        { text: 'テーブルのまわりを歩くだけで、なんだか元気が出てくるよ。', symbol: '♪', reaction: 'happy' },
      ],
      night: [
        { text: 'おつかれさま。今日はおいしいもの、食べられた？', symbol: '♥', reaction: 'wave' },
        { text: '夜の部屋は、あったかいスープみたいな優しい色になるね。', symbol: '♥', reaction: 'happy' },
        { text: '夜食って、ちょっとだけ悪いことみたいで魅力的だよね……。', symbol: '!', reaction: 'smirk' },
        { text: '今日もみんな無事にそろってよかった。それだけでごちそうだよ。', symbol: '♥', reaction: 'glance' },
      ],
      midnight: [
        { text: 'こんな時間なのに、ちょっとだけ小腹が空いちゃったな。', symbol: '!', reaction: 'shy' },
        { text: '深夜に思い出す食べ物って、昼間の3倍くらいおいしそうに見えるね。', symbol: '♪', reaction: 'curious' },
        { text: 'もうすぐ夢の中で、大きなチーズの丘に行けそうな気がするよ……。', symbol: '♪', reaction: 'happy' },
        { text: '起きてるなら、あったかい飲み物でも飲んでゆっくりしてね。', symbol: '♥', reaction: 'wave' },
      ],
    },
    byRoom: {
      shabby: [
        { text: 'ちょっと古い部屋だけど、みんなと分け合うチーズはちゃんと美味しいよ。', symbol: '♥', reaction: 'happy' },
        { text: 'いつかここに、ぴかぴかの大きなテーブルが来たらいいなぁ。', symbol: '♪', reaction: 'curious' },
        { text: 'まずはお腹を満たして、それから少しずつ直していけばいいよね。', symbol: '♪', reaction: 'wave' },
      ],
      renovating: [
        { text: '部屋がきれいになってきたら、ごはんまで美味しく感じる不思議！', symbol: '!', reaction: 'happy' },
        { text: 'お手伝いのあとに食べるひと口って、なんでこんなに最高なんだろう。', symbol: '♥', reaction: 'happy' },
        { text: 'だんだん居心地がよくなってきたね。つい長居しちゃいそう。', symbol: '♪', reaction: 'wave' },
      ],
      clean: [
        { text: 'すっかりきれいな部屋だね！まるで素敵なお店みたいだよ。', symbol: '!', reaction: 'happy' },
        { text: 'ここでゆっくりお茶を飲んだら、きっとほっぺた落ちちゃうね。', symbol: '♥', reaction: 'happy' },
        { text: 'あちこち整ってるから、チーズの香りがまっすぐ届く気がするよ。', symbol: '♪', reaction: 'curious' },
      ],
      luxury: [
        { text: 'こんなに立派な部屋だと、チーズにもちゃんと挨拶したくなるね。', symbol: '!', reaction: 'happy' },
        { text: '三つ星のレストランより、ぼくらにとってはここがずっと一番だよ。', symbol: '♥', reaction: 'wave' },
        { text: '昔とくらべたら夢みたいだなぁ……今日のお祝いに大盛りにする？', symbol: '♪', reaction: 'happy' },
      ],
    },
    byRain: [
      { text: '雨の音を聞きながら、のんびりおやつを待つ時間って好きだな。', symbol: '♥', reaction: 'happy' },
      { text: '雨の日は無理に動かず、部屋でまったりするのが正解だよ。', symbol: '♪', reaction: 'wave' },
      { text: 'しっとりした空気だと、なんだか甘い焼き菓子が食べたくなるね。', symbol: '♪', reaction: 'curious' },
      { text: '雨粒ひとつひとつに味があったら……たぶん少ししょっぱいかな。', symbol: '?', reaction: 'curious' },
    ],
    byVisit: {
      firstVisit: [
        { text: 'やぁ、はじめまして！まずはゆっくりしてってね。チーズはあとで分けるから。', symbol: '!', reaction: 'wave' },
      ],
      returnedNextDay: [
        { text: '今日も会えたね。ちょうど食べごろのタイミングだったよ！', symbol: '♪', reaction: 'happy' },
      ],
      sameDayReturn: [
        { text: 'おかえり。さっきから、おやつの時間かなって気にしてたんだ。', symbol: '♪', reaction: 'wave' },
      ],
      frequent: [
        { text: '最近よく来てくれるね。すっかり家族みたいな安心感があるよ。', symbol: '♥', reaction: 'happy' },
      ],
      missedYou: [
        { text: 'ひさしぶり！きみの分のチーズ、気持ちだけずっと残してたんだ。', symbol: '♥', reaction: 'wave' },
      ],
    },
    rare: [
      { text: 'きみが来ない日は、みんなで君の話をしてるんだ。……内容は秘密だけどね。', symbol: '♥', reaction: 'shy' },
      { text: 'いちばん好きな食べ物はチーズだけど、いちばん好きな時間は今だよ。', symbol: '♥', reaction: 'happy' },
      { text: 'もし願いがひとつ叶うなら、またこうしてきみに会える日が続くことかな。', symbol: '♥', reaction: 'wave' },
      { text: 'どんなに立派なごちそうより、みんなが笑ってる空気の方がお腹いっぱいになるんだ。', symbol: '♥', reaction: 'happy' },
      { text: 'ぼくがチーズを大事に取っておくの、実はみんなと一緒に食べたいからなんだよ。', symbol: '♥', reaction: 'glance' },
      { text: '今日もここでゆっくり息ができたよ。ほんとに、ありがとうね。', symbol: '♥', reaction: 'happy' },
    ],
  },

  // ─────────────────────────────────────────────
  // C: ミリー（white）— 甘えん坊・優しい・ほんわか・少し切ない
  // ─────────────────────────────────────────────
  white: {
    id: 'white',
    nameJa: 'ミリー',
    archetypeJa: '甘えん坊',
    general: [
      // daily
      { text: 'きみがそっと見てくれるだけで、なんだかほっとするよ。', symbol: '♥', reaction: 'shy', category: 'daily' },
      { text: '今日はね、あんまり急がなくてもいい日だと思うの。', symbol: '♥', reaction: 'happy', category: 'daily' },
      { text: 'やわらかいところを見つけて、そっとまるくなるのが好きだよ。', symbol: '♪', reaction: 'shy', category: 'daily' },
      // surreal
      { text: 'クッションのふわっとした中に、小さな午後がしまわれてる気がするの。', symbol: '♪', reaction: 'curious', category: 'surreal' },
      { text: 'ときどき、お部屋の空気がそっと「おつかれさま」ってなでてくれるよ。', symbol: '♥', reaction: 'happy', category: 'surreal' },
      { text: 'しっぽをくるんとすると、嫌なことが少しだけ遠くなるみたい。', symbol: '♪', reaction: 'shy', category: 'surreal' },
      // philosophical
      { text: 'やさしい時間って、音もなく増えていくものなんだね。', symbol: '♥', reaction: 'happy', category: 'philosophical' },
      { text: '大きな声じゃなくても、ちゃんと届く気持ちってあるよ。', symbol: '♥', reaction: 'shy', category: 'philosophical' },
      { text: 'ひとりで過ごす静けさも好きだけど、誰かがいる静けさはもっと好き。', symbol: '♥', reaction: 'glance', category: 'philosophical' },
      // friends
      { text: 'マックスは好奇心いっぱいだけど、こわい時はいつも先に見てくれるの。', symbol: '♥', reaction: 'glance', category: 'friends' },
      { text: 'オリバーのそばにいると、なんだかお日さまみたいな安心感があるよ。', symbol: '♥', reaction: 'glance', category: 'friends' },
      { text: 'レオはいたずらっ子だけど、本当はいちばん寂しがり屋さんなのかもね。', symbol: '♪', reaction: 'glance', category: 'friends' },
      // player
      { text: '……あっ、なでてくれた？えへへ、うれしいな。', symbol: '♥', reaction: 'happy', category: 'player' },
      { text: '疲れたときは、いつでもここに戻ってきて休んでいいんだよ。', symbol: '♥', reaction: 'wave', category: 'player' },
      { text: 'あと少しだけ、ここにいてくれる？……なんて、わがままかな。', symbol: '♥', reaction: 'shy', category: 'player' },
      // foodRoom
      { text: 'お部屋の隅っこに当たる、やさしい光の場所を見つけたんだ。', symbol: '♪', reaction: 'happy', category: 'foodRoom' },
      { text: 'チーズの香りとみんなの気配があると、ぐっすり眠れるの。', symbol: '♥', reaction: 'happy', category: 'foodRoom' },
      { text: 'ベッドのふち、ちょうどあごを乗せるのにぴったりなんだよ。', symbol: '♪', reaction: 'shy', category: 'foodRoom' },
      // fail
      { text: 'かっこよくお迎えしようとしたのに、ちょっとだけ照れちゃった。', symbol: '!', reaction: 'shy', category: 'fail' },
      { text: 'さっきまで起きてたのに、いつの間にかこっくり眠ってたみたい。', symbol: '?', reaction: 'shy', category: 'fail' },
      { text: '話したいこと、たくさんあったのに……会えた瞬間に全部とろけちゃった。', symbol: '♥', reaction: 'shy', category: 'fail' },
      // funny
      { text: 'お耳がぴくっとしたら、それは「きみのこと好き」の合図かも。', symbol: '♪', reaction: 'happy', category: 'funny' },
      { text: 'ぼくのこと、ちっちゃいおもちって思った？……ちょっとだけ合ってるよ。', symbol: '♪', reaction: 'shy', category: 'funny' },
      { text: 'ねむいけど、きみに見てもらいたいから、がんばって目を開けてるよ。', symbol: '!', reaction: 'happy', category: 'funny' },
      // warm
      { text: '今日もがんばったんだね。ちゃんと見てるからね。', symbol: '♥', reaction: 'wave', category: 'warm' },
      { text: 'そのままのきみで、とっても素敵だと思うよ。', symbol: '♥', reaction: 'happy', category: 'warm' },
      // bittersweet
      { text: '楽しい時間って、どうして気づくといつも終わりに近づいちゃうのかな。', symbol: '♥', reaction: 'shy', category: 'bittersweet' },
      { text: '少し寂しくなった夜は、今日もらった優しさを思い出してるの。', symbol: '♥', reaction: 'glance', category: 'bittersweet' },
    ],
    byTime: {
      morning: [
        { text: 'おはよう……まだ少しだけねむいけど、きみの顔見られてうれしい。', symbol: '♥', reaction: 'shy' },
        { text: '今日の朝が、きみにとってやさしい色の一日になりますように。', symbol: '♥', reaction: 'wave' },
        { text: '朝のひなた、ぽかぽかでつい目を細めちゃうね。', symbol: '♪', reaction: 'happy' },
        { text: 'おはよう。今日はいっぱい笑えることがあるといいね。', symbol: '♥', reaction: 'happy' },
      ],
      day: [
        { text: 'ぽかぽかのお昼だね。少しだけ隣でひと休みしよ？', symbol: '♥', reaction: 'happy' },
        { text: 'みんながそれぞれの場所で過ごしてるの、見てるだけで好きだな。', symbol: '♪', reaction: 'glance' },
        { text: 'おひさまの匂いって、なんだか抱きしめられたみたいで温かいね。', symbol: '♥', reaction: 'happy' },
        { text: '忙しい日の真ん中に、ちょっとだけ深呼吸していってね。', symbol: '♥', reaction: 'wave' },
      ],
      night: [
        { text: '今日も一日、おつかれさま。ゆっくりできたかな？', symbol: '♥', reaction: 'wave' },
        { text: '夜はね、みんなと近くに集まるから、いちばん安心する時間なの。', symbol: '♥', reaction: 'glance' },
        { text: '今日あった嫌なこと、明かりが消える前にそっと置いていこうね。', symbol: '♥', reaction: 'shy' },
        { text: 'もうすぐおやすみの時間だね。あたたかくして眠ってね。', symbol: '♥', reaction: 'happy' },
      ],
      midnight: [
        { text: 'こんな遅くまで……眠れなかった？そっとそばにいるからね。', symbol: '♥', reaction: 'shy' },
        { text: '静かな夜って、ちょっと寂しいけど、きみがいると温かくなるね。', symbol: '♥', reaction: 'wave' },
        { text: '夜中に目が覚めても、この部屋はずっと明かりをともして待ってるよ。', symbol: '♥', reaction: 'happy' },
        { text: 'おやすみ。きみがやさしい夢に包まれますように……。', symbol: '♥', reaction: 'happy' },
      ],
    },
    byRoom: {
      shabby: [
        { text: '少しすきま風が冷たいけど、みんな一緒ならちゃんとあたたかいよ。', symbol: '♥', reaction: 'shy' },
        { text: 'いつかふわふわのクッションに埋もれて、みんなでお昼寝したいな。', symbol: '♪', reaction: 'happy' },
        { text: 'ボロボロでも、きみが来てくれるだけでここが大好きになるよ。', symbol: '♥', reaction: 'wave' },
      ],
      renovating: [
        { text: 'お部屋、少しずつやさしくなってきてるね。うれしいな。', symbol: '♥', reaction: 'happy' },
        { text: 'きみがかけてくれた時間、ちゃんとお部屋にも伝わってるよ。', symbol: '♥', reaction: 'wave' },
        { text: 'きれいになるたびに、眠るときももっと安心できるようになってるの。', symbol: '♪', reaction: 'happy' },
      ],
      clean: [
        { text: 'とてもきれいで、どこに座っても気持ちいいお部屋だね。', symbol: '♥', reaction: 'happy' },
        { text: 'こんなに大切にされて、この部屋もきっと嬉しがってると思うな。', symbol: '♥', reaction: 'wave' },
        { text: 'ふんわりした雰囲気になって、ここにいるだけで心が落ち着くよ。', symbol: '♪', reaction: 'happy' },
      ],
      luxury: [
        { text: '絵本の中みたいに素敵な部屋になっちゃったね……えへへ。', symbol: '♥', reaction: 'happy' },
        { text: 'どれだけ豪華になっても、いちばん好きなのはみんなの笑い声だよ。', symbol: '♥', reaction: 'glance' },
        { text: 'こんな幸せな場所を作ってくれて、ほんとうにありがとうね。', symbol: '♥', reaction: 'wave' },
      ],
    },
    byRain: [
      { text: '雨の日は、みんなが近くにいる気がして、なんだか少し好きなの。', symbol: '♥', reaction: 'shy' },
      { text: 'しとしとって音、小さな子守歌みたいに聞こえるね。', symbol: '♪', reaction: 'happy' },
      { text: '外の雨が冷たくても、ここはあたたかいから大丈夫だよ。', symbol: '♥', reaction: 'wave' },
      { text: '雨の窓をぼーっと眺めるの、心がふわっと軽くなるね。', symbol: '♪', reaction: 'curious' },
    ],
    byVisit: {
      firstVisit: [
        { text: 'あ……はじめまして。来てくれて、ほんとうにうれしいな。', symbol: '♥', reaction: 'shy' },
      ],
      returnedNextDay: [
        { text: '今日も会えた……！昨日から、また会えるかなって思ってたの。', symbol: '♥', reaction: 'happy' },
      ],
      sameDayReturn: [
        { text: 'おかえりなさい。また来てくれて、心がぽかぽかするよ。', symbol: '♥', reaction: 'wave' },
      ],
      frequent: [
        { text: 'いつもそばに来てくれて、ありがとう。すごく安心するんだ。', symbol: '♥', reaction: 'happy' },
      ],
      missedYou: [
        { text: 'あ、やっと会えた……！少しだけ、寂しかったんだよ。', symbol: '♥', reaction: 'shy' },
      ],
    },
    rare: [
      { text: 'きみが来る日も、来ない日も、この部屋はずっときみの帰る場所だよ。', symbol: '♥', reaction: 'happy' },
      { text: 'ねぇ、秘密だよ。ぼく、きみのこと世界でいちばん信頼してるんだ。', symbol: '♥', reaction: 'shy' },
      { text: '「ありがとう」って言葉、何回言っても足りないくらい思ってるよ。', symbol: '♥', reaction: 'wave' },
      { text: 'ぼくたちが眠っている間、きみのいい夢を守れたらいいのにな。', symbol: '♥', reaction: 'happy' },
      { text: 'ずっと一緒にいられなくても、今ここで出会えたことが宝物だよ。', symbol: '♥', reaction: 'glance' },
      { text: 'ここでみんなと、きみと暮らせて……ほんとうによかった。', symbol: '♥', reaction: 'happy' },
    ],
  },

  // ─────────────────────────────────────────────
  // D: レオ（brown）— いたずら好き・生意気・自信家だけど抜けている
  // ─────────────────────────────────────────────
  brown: {
    id: 'brown',
    nameJa: 'レオ',
    archetypeJa: 'いたずら好き',
    general: [
      // daily
      { text: 'ふふん、いま見てた？おれ様の華麗なターン、100点だろ！', symbol: '!', reaction: 'smirk', category: 'daily' },
      { text: '何にもしてないよ？……ほんとに。そういう顔してるだけだって。', symbol: '?', reaction: 'smirk', category: 'daily' },
      { text: '今日も退屈しないように、ちょっとだけ事件を起こしとくか。', symbol: '!', reaction: 'wave', category: 'daily' },
      // surreal
      { text: '床のキズに名前をつけたら、急に愛着わいて踏めなくなったぞ。', symbol: '?', reaction: 'curious', category: 'surreal' },
      { text: 'おれ様が速く走りすぎると、昨日の空気が追いつけてない気がするんだ。', symbol: '!', reaction: 'smirk', category: 'surreal' },
      { text: '家具のうしろって、たぶんちょっとだけ時間の流れが遅いと思うんだよな。', symbol: '?', reaction: 'curious', category: 'surreal' },
      // philosophical
      { text: '失敗ってのはな、成功が照れて遠回りしてるだけなんだぞ！', symbol: '!', reaction: 'smirk', category: 'philosophical' },
      { text: '「ちゃんとしてる」って、実はちょっとだけつまらないときもあるだろ？', symbol: '♪', reaction: 'curious', category: 'philosophical' },
      { text: '笑われたとしても、だれかを笑顔にできたならおれ様の勝ちだよな。', symbol: '♪', reaction: 'happy', category: 'philosophical' },
      // friends
      { text: 'マックスはまじめに壁を見てるけど、たまに鼻先が壁にめり込んでるぞ。', symbol: '!', reaction: 'smirk', category: 'friends' },
      { text: 'オリバーのチーズにこっそり近づいたら、気配だけでバレた。すごすぎだろ。', symbol: '!', reaction: 'glance', category: 'friends' },
      { text: 'ミリーを驚かせようとしたのに、こっちが先に和まされちまったよ。', symbol: '♥', reaction: 'shy', category: 'friends' },
      // player
      { text: 'おい、タップしすぎだぞ！……ま、かまってくれるのは悪くないけどな。', symbol: '!', reaction: 'smirk', category: 'player' },
      { text: 'きみもなかなか見る目あるじゃん。おれ様を選ぶなんてセンス抜群！', symbol: '♪', reaction: 'wave', category: 'player' },
      { text: '困ったことがあったら言えよ。たぶん助けに行って、一緒に転ぶから。', symbol: '♪', reaction: 'smirk', category: 'player' },
      // foodRoom
      { text: 'あのテーブルの上のチーズ、絶対いつかかっこよく味見してやるんだ。', symbol: '!', reaction: 'smirk', category: 'foodRoom' },
      { text: 'いい部屋になればなるほど、いたずらのやりがいもあるってもんだ！', symbol: '♪', reaction: 'happy', category: 'foodRoom' },
      { text: 'おれ様の隠れ家ランキング、1位は部屋のあそこな。場所は内緒だ。', symbol: '♪', reaction: 'smirk', category: 'foodRoom' },
      // fail
      { text: '完璧なジャンプだったのに、着地だけがちょっとだけ予定と違ったな！', symbol: '!', reaction: 'shy', category: 'fail' },
      { text: 'みんなをびっくりさせようと隠れたのに、誰も探しに来なかったぞ……。', symbol: '!', reaction: 'shy', category: 'fail' },
      { text: 'かっこいいセリフ考えてたのに、舌かみそうでやめた。', symbol: '?', reaction: 'shy', category: 'fail' },
      // funny
      { text: '見ろよこのバランス感覚！……うわっ、いまのは風のせいだからな！', symbol: '!', reaction: 'happy', category: 'funny' },
      { text: 'おれ様の弱点？……ないね。あ、強いて言うなら急なほめ言葉かな。', symbol: '♥', reaction: 'shy', category: 'funny' },
      { text: '大事なことを思い出したぞ！……いや、別にすごくなかったわ。', symbol: '?', reaction: 'smirk', category: 'funny' },
      // warm
      { text: 'まぁ、みんなとこうして騒げるのは、正直かなり気に入ってるんだ。', symbol: '♥', reaction: 'happy', category: 'warm' },
      { text: 'きみが笑ってると、おれ様もなんだか調子よくなってくるんだよな。', symbol: '♥', reaction: 'wave', category: 'warm' },
      // bittersweet
      { text: 'ふざけてばっかりだけど、ちゃんとみんなのこと大事に思ってんだからな。', symbol: '♥', reaction: 'shy', category: 'bittersweet' },
      { text: 'いつか今日みたいな日も思い出になるのかな。……ま、今は全力で遊ぶか。', symbol: '♥', reaction: 'glance', category: 'bittersweet' },
    ],
    byTime: {
      morning: [
        { text: 'おはよ！朝イチからテンション高めでいくぜ。ついて来いよな！', symbol: '!', reaction: 'wave' },
        { text: 'まだ寝ぼけてるやつに、そっと驚かしにいってこよっと。', symbol: '!', reaction: 'smirk' },
        { text: '朝から元気が余ってるんだ。きみもちょっと分けてほしいか？', symbol: '♪', reaction: 'happy' },
        { text: 'ふぁ〜……って、あくびなんかしてないぞ。気合いの深呼吸だ。', symbol: '!', reaction: 'shy' },
      ],
      day: [
        { text: '昼間は堂々と走り回る時間だろ！部屋中、おれ様のステージだ。', symbol: '!', reaction: 'happy' },
        { text: 'ひなたが気持ちよすぎて、ちょっとだけサボる許可を出してやる。', symbol: '♪', reaction: 'smirk' },
        { text: 'おい、いまおれ様の尻尾、光って見えただろ？かっこいいからな。', symbol: '♪', reaction: 'smirk' },
        { text: '午後の作戦会議だ。まず何して遊ぶか、きみが決めろよ！', symbol: '!', reaction: 'wave' },
      ],
      night: [
        { text: '夜になったな。そろそろおれ様のカッコいい時間帯ってわけだ。', symbol: '!', reaction: 'smirk' },
        { text: '今日はよくやったんじゃないか？きみにも特別に拍手してやるよ。', symbol: '♥', reaction: 'wave' },
        { text: '本当はもうちょっと遊べるけど……今日はみんなの分も休んでおくか。', symbol: '♪', reaction: 'shy' },
        { text: 'おやすみ前のいたずらは、さすがにやめておいてやるよ。今日はな！', symbol: '♪', reaction: 'smirk' },
      ],
      midnight: [
        { text: 'おいおい、夜ふかし仲間か？おれ様と秘密の作戦でも立てる？', symbol: '!', reaction: 'smirk' },
        { text: '静かな深夜にこっそり歩くと、なんだか映画の主役みたいだろ。', symbol: '♪', reaction: 'curious' },
        { text: '寝ようとしたんだけど、妙に目が冴えちまってさ。……付き合ってくれるか。', symbol: '♥', reaction: 'shy' },
        { text: '夜中は意外と落ち着くんだよな。ま、誰にも言うなよ。', symbol: '♥', reaction: 'glance' },
      ],
    },
    byRoom: {
      shabby: [
        { text: 'ボロボロの部屋も味があるけど、もっとカッコよくしてやろうぜ！', symbol: '!', reaction: 'wave' },
        { text: 'すきま風？いや、あれはおれ様の演出みたいなもんだからな。', symbol: '♪', reaction: 'smirk' },
        { text: 'いつかここを、どえらい秘密基地みたいに改造してやろうぜ！', symbol: '!', reaction: 'happy' },
      ],
      renovating: [
        { text: 'おっ、いい感じに変わってきたな！おれ様の目が光ってるおかげだな。', symbol: '!', reaction: 'smirk' },
        { text: '少しずつきれいになるの、正直めちゃくちゃワクワクするぜ。', symbol: '♪', reaction: 'happy' },
        { text: 'よしよし、次はどこだ？腕が鳴るってもんだぞ！', symbol: '!', reaction: 'wave' },
      ],
      clean: [
        { text: 'ぴかぴかじゃん！走るたびに自分がスピードアップした気がするぜ。', symbol: '!', reaction: 'happy' },
        { text: 'こんないい部屋、きみががんばったってちゃんとわかってるからな。', symbol: '♥', reaction: 'shy' },
        { text: 'うっかり汚して怒られないように、ちょっとだけ気をつけるか……。', symbol: '?', reaction: 'smirk' },
      ],
      luxury: [
        { text: 'なんだこの豪華さは！もうおれ様のこと「殿」って呼んでいいぞ。', symbol: '!', reaction: 'smirk' },
        { text: '最初はボロボロだったのに、ほんとにすごいとこまで来たな……！', symbol: '♥', reaction: 'happy' },
        { text: 'この部屋に負けないくらい、おれ様も毎日カッコよくしてやるからな！', symbol: '♪', reaction: 'wave' },
      ],
    },
    byRain: [
      { text: '雨だからってしょげるなよ！こういう日こそ部屋で暴れるチャンスだ。', symbol: '!', reaction: 'happy' },
      { text: '窓の外、すごい雨だな。おれ様は濡れてないから余裕だけど！', symbol: '♪', reaction: 'smirk' },
      { text: '雷がなったら……べ、別にこわくないぞ。耳がちょっと驚いただけだ。', symbol: '!', reaction: 'shy' },
      { text: '雨の日にみんなそろうと、ちょっと秘密基地っぽくていいよな。', symbol: '♥', reaction: 'glance' },
    ],
    byVisit: {
      firstVisit: [
        { text: 'よぉ、新入りさんか？おれ様がこの部屋のエース、レオだ。よろしくな！', symbol: '!', reaction: 'smirk' },
      ],
      returnedNextDay: [
        { text: '今日も来たね。待ってた……とは言ってないよ。たまたま起きてただけだ。', symbol: '!', reaction: 'shy' },
      ],
      sameDayReturn: [
        { text: 'おっ、また来たのか！おれ様の魅力から逃げられないみたいだな。', symbol: '♪', reaction: 'smirk' },
      ],
      frequent: [
        { text: '最近よく会うね。偶然ってすごいね。……いや、まあ嬉しいけどさ。', symbol: '♥', reaction: 'shy' },
      ],
      missedYou: [
        { text: 'おい、どこ行ってたんだよ！べつに寂しくなんかなかったけどな。', symbol: '!', reaction: 'shy' },
      ],
    },
    rare: [
      { text: 'ほんとはな、きみが来てくれるの、おれ様がいちばん楽しみにしてるんだぞ。', symbol: '♥', reaction: 'shy' },
      { text: '強がってばっかりだけど、ここがなくなったらって思うとちょっと怖いな。', symbol: '♥', reaction: 'glance' },
      { text: '4匹そろうと、なぜかどんな日でも笑えるんだよな。不思議だぜ。', symbol: '♥', reaction: 'happy' },
      { text: 'きみにほめられると、しっぽが勝手に動いちまうから反則だよな。', symbol: '♥', reaction: 'shy' },
      { text: '今度こっそり教えてやる。おれ様の宝物は、実はこの部屋の時間なんだ。', symbol: '♥', reaction: 'wave' },
      { text: 'いろいろあるけどさ……また明日もここで会えたら、それでいいや。', symbol: '♥', reaction: 'happy' },
    ],
  },
};

function pickFromCandidates(
  candidates: { id: string; entry: DialogueEntry }[],
  recentIds: string[],
  seenIds: string[],
): { picked: { id: string; entry: DialogueEntry }; resetSeen: boolean } {
  const recentSet = new Set(recentIds);
  const seenSet = new Set(seenIds);

  // 1) Prefer unseen lines that are also NOT in the last 5 recent lines
  let pool = candidates.filter((c) => !seenSet.has(c.id) && !recentSet.has(c.id));
  let resetSeen = false;

  // 2) If every line in the current eligible pool has been seen once, reset cycle while still avoiding recent 5!
  if (pool.length === 0) {
    resetSeen = true;
    pool = candidates.filter((c) => !recentSet.has(c.id));
  }

  // 3) Absolute fallback (only if candidate pool itself <= 5)
  if (pool.length === 0) {
    pool = candidates;
  }

  const picked = pool[Math.floor(Math.random() * pool.length)];
  return { picked, resetSeen };
}

/**
 * Selects a personality-authentic, context-aware dialogue line with:
 * - ~5% rare line chance (with its own repeat guard)
 * - Strict last-5 non-repetition per mouse
 * - Full-cycle tracking & automatic reset when all lines are seen
 * - Local time-of-day, room renovation state, rain, and visit-history awareness
 */
export function selectMouseDialogue(ctx: DialogueContext): DialogueSelection {
  const now = ctx.now ?? new Date();
  const bank = MOUSE_DIALOGUE_BANKS[ctx.mouseId];
  const state = loadDialogueState(now);
  const mouseState = state.byMouse[ctx.mouseId];

  // ~5% chance for a special RARE line!
  if (bank.rare.length > 0 && Math.random() < RARE_PROBABILITY) {
    const rareCandidates = bank.rare.map((entry, idx) => ({
      id: `${ctx.mouseId}:rare:${idx}`,
      entry,
    }));
    const nonRepeat = rareCandidates.filter((c) => c.id !== mouseState.lastRareId);
    const rarePool = nonRepeat.length > 0 ? nonRepeat : rareCandidates;
    const chosen = rarePool[Math.floor(Math.random() * rarePool.length)];
    mouseState.lastRareId = chosen.id;
    mouseState.recentIds = [...mouseState.recentIds, chosen.id].slice(-RECENT_EXCLUDE_COUNT);
    saveDialogueState(state);
    return {
      id: chosen.id,
      mouseId: ctx.mouseId,
      mouseName: bank.nameJa,
      text: chosen.entry.text,
      symbol: chosen.entry.symbol,
      reaction: chosen.entry.reaction,
      isRare: true,
    };
  }

  const timeBand = getDialogueTimeBand(now);
  const candidates: { id: string; entry: DialogueEntry }[] = [];

  // Core 10-category repertoire
  bank.general.forEach((entry, idx) => {
    candidates.push({ id: `${ctx.mouseId}:gen:${idx}`, entry });
  });

  // Current real-world time band (double-weighted so time-of-day feels alive!)
  bank.byTime[timeBand].forEach((entry, idx) => {
    candidates.push({ id: `${ctx.mouseId}:time:${timeBand}:${idx}`, entry });
  });

  // Current room upgrade state
  bank.byRoom[ctx.roomStage].forEach((entry, idx) => {
    candidates.push({ id: `${ctx.mouseId}:room:${ctx.roomStage}:${idx}`, entry });
  });

  // Active cozy rain
  if (ctx.isRaining) {
    bank.byRain.forEach((entry, idx) => {
      candidates.push({ id: `${ctx.mouseId}:rain:${idx}`, entry });
    });
  }

  // Visit relationship greeting (prioritized subtly on first tap of this visit)
  const visitPool = bank.byVisit[sessionVisitKind];
  if (ctx.isFirstTapThisVisit && visitPool.length > 0 && Math.random() < 0.65) {
    const vEntry = visitPool[Math.floor(Math.random() * visitPool.length)];
    const vId = `${ctx.mouseId}:visit:${sessionVisitKind}`;
    mouseState.recentIds = [...mouseState.recentIds, vId].slice(-RECENT_EXCLUDE_COUNT);
    if (!mouseState.seenIds.includes(vId)) mouseState.seenIds.push(vId);
    saveDialogueState(state);
    return {
      id: vId,
      mouseId: ctx.mouseId,
      mouseName: bank.nameJa,
      text: vEntry.text,
      symbol: vEntry.symbol,
      reaction: vEntry.reaction,
      isRare: false,
    };
  }

  // Also include visit lines lightly in normal rotation when relevant
  visitPool.forEach((entry, idx) => {
    candidates.push({ id: `${ctx.mouseId}:visit:${sessionVisitKind}:${idx}`, entry });
  });

  // Bias gently toward contextual lines (time / room / rain) ~45% of the time if unseen available
  let chosenPool = candidates;
  const contextual = candidates.filter((c) => !c.id.includes(':gen:'));
  const unseenContextual = contextual.filter(
    (c) => !mouseState.seenIds.includes(c.id) && !mouseState.recentIds.includes(c.id),
  );
  if (unseenContextual.length > 0 && Math.random() < 0.45) {
    chosenPool = contextual;
  }

  const { picked, resetSeen } = pickFromCandidates(
    chosenPool,
    mouseState.recentIds,
    mouseState.seenIds,
  );

  // If we only drew from contextual subset and ran out, fall back across all candidates cleanly
  let finalPicked = picked;
  let finalReset = resetSeen;
  if (chosenPool !== candidates && resetSeen) {
    const retry = pickFromCandidates(candidates, mouseState.recentIds, mouseState.seenIds);
    finalPicked = retry.picked;
    finalReset = retry.resetSeen;
  }

  if (finalReset) {
    mouseState.seenIds = [finalPicked.id];
  } else if (!mouseState.seenIds.includes(finalPicked.id)) {
    mouseState.seenIds.push(finalPicked.id);
  }
  mouseState.recentIds = [...mouseState.recentIds, finalPicked.id].slice(-RECENT_EXCLUDE_COUNT);
  saveDialogueState(state);

  return {
    id: finalPicked.id,
    mouseId: ctx.mouseId,
    mouseName: bank.nameJa,
    text: finalPicked.entry.text,
    symbol: finalPicked.entry.symbol,
    reaction: finalPicked.entry.reaction,
    isRare: false,
  };
}

/** Utility helper to count total unique lines per mouse (handy for QA checks). */
export function getDialogueCounts(): Record<DialogueMouseId, number> {
  const countBank = (b: MouseDialogueBank): number =>
    b.general.length +
    b.byTime.morning.length +
    b.byTime.day.length +
    b.byTime.night.length +
    b.byTime.midnight.length +
    b.byRoom.shabby.length +
    b.byRoom.renovating.length +
    b.byRoom.clean.length +
    b.byRoom.luxury.length +
    b.byRain.length +
    b.byVisit.firstVisit.length +
    b.byVisit.returnedNextDay.length +
    b.byVisit.sameDayReturn.length +
    b.byVisit.frequent.length +
    b.byVisit.missedYou.length +
    b.rare.length;

  return {
    gray: countBank(MOUSE_DIALOGUE_BANKS.gray),
    cream: countBank(MOUSE_DIALOGUE_BANKS.cream),
    brown: countBank(MOUSE_DIALOGUE_BANKS.brown),
    white: countBank(MOUSE_DIALOGUE_BANKS.white),
  };
}
