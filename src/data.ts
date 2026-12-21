// ゲームデータ (肉・タレ・スキルツリー)。DOM に依存しない。

export interface MeatDef {
  name: string
  note: string
  /** 仕入れ値 (kcal) */
  cost: number
  /** 素焼きで回収したときの基本 kcal */
  kcal: number
  /** 片面が食べ頃になるまでの秒数 */
  time: number
  /** 食べ頃の長さ (片面焼き時間に対する倍率) */
  window: number
  /** お品書きへ載せるための解禁料 */
  unlock: number
}

export const LEGEND = 7

export const MEATS: MeatDef[] = [
  {
    name: '豚バラ',
    note: 'いつでも無料。何枚でもどうぞ',
    cost: 0,
    kcal: 2,
    time: 3.0,
    window: 1.0,
    unlock: 0,
  },
  { name: 'カルビ', note: '脂ののった定番', cost: 30, kcal: 22, time: 3.0, window: 1.0, unlock: 60 },
  {
    name: 'タン塩',
    note: 'すぐ焼けて、すぐ焦げる',
    cost: 300,
    kcal: 130,
    time: 1.7,
    window: 0.8,
    unlock: 1500,
  },
  {
    name: 'ハラミ',
    note: '食べ頃が長く、焦げにくい',
    cost: 5000,
    kcal: 1100,
    time: 3.2,
    window: 1.5,
    unlock: 30000,
  },
  {
    name: 'ホルモン',
    note: '焼けると炎が上がり、周りの火力アップ',
    cost: 100000,
    kcal: 16000,
    time: 2.8,
    window: 1.0,
    unlock: 700000,
  },
  {
    name: '特上ロース',
    note: 'じっくり焼く厚切り',
    cost: 8e6,
    kcal: 720000,
    time: 3.6,
    window: 1.1,
    unlock: 6e7,
  },
  {
    name: 'A5霜降り',
    note: 'とろける最高級。コンボをつないで稼ぐ',
    cost: 8e8,
    kcal: 4.3e7,
    time: 4.2,
    window: 1.1,
    unlock: 6e9,
  },
  {
    name: '伝説の黄金A5和牛',
    note: 'タレ 10 杯ぶんで仕上げる、伝説の一枚',
    cost: 1e13,
    kcal: 2e14,
    time: 8,
    window: 1.4,
    unlock: 0,
  },
]

export interface SauceDef {
  name: string
  mult: number
  crit: number
}

export const SAUCES: SauceDef[] = [
  { name: '素焼き', mult: 1, crit: 0 },
  { name: '醤油ダレ', mult: 2, crit: 0 },
  { name: 'にんにくダレ', mult: 3.5, crit: 0 },
  { name: 'ネギ塩ダレ', mult: 5.5, crit: 0.2 },
  { name: '黄金の秘伝ダレ', mult: 10, crit: 0.3 },
]

export interface SkillDef {
  name: string
  desc: string
  costs: number[]
  /** 前提スキル [id, 必要Lv] */
  req?: [string, number][]
  /** 前提として解禁が必要な肉 */
  meat?: number
  /** ツリー上の位置 (中央が 0,0) と、線をつなぐ親 */
  x: number
  y: number
  from: string
  icon: string
}

export const SKILLS: Record<string, SkillDef> = {
  // 上: 火力
  U1: {
    name: '備長炭',
    desc: '焼ける速さ +15%',
    costs: [40, 2000, 150000, 3e8, 5e10],
    x: 0,
    y: -1,
    from: '',
    icon: 'coal',
  },
  U4: {
    name: 'うちわの風',
    desc: 'トングを動かすと近くの火力アップ',
    costs: [3000, 4e8],
    req: [['U1', 1]],
    x: 1,
    y: -1,
    from: 'U1',
    icon: 'fan',
  },
  U6: {
    name: '強火バーナー',
    desc: '中央の強火エリアが広く、強くなる',
    costs: [2e6, 2e9, 1e12],
    req: [['U1', 2]],
    x: 0,
    y: -2,
    from: 'U1',
    icon: 'burner',
  },
  U5: {
    name: '両面遠赤外線',
    desc: '裏返し不要。一度で両面が焼ける',
    costs: [3e9],
    req: [
      ['U6', 1],
      ['U1', 3],
    ],
    x: 0,
    y: -3,
    from: 'U6',
    icon: 'infra',
  },
  // 右: トング
  R1: {
    name: 'ホバー裏返し',
    desc: 'トングで触れるだけで裏返す',
    costs: [60],
    x: 1,
    y: 0,
    from: '',
    icon: 'flip',
  },
  R2: {
    name: 'ホバー回収',
    desc: 'トングで触れるだけで回収する',
    costs: [250],
    req: [['R1', 1]],
    x: 2,
    y: 0,
    from: 'R1',
    icon: 'grab',
  },
  R3: {
    name: 'ワイドトング',
    desc: 'トングの届く範囲が広がる',
    costs: [4000, 1.2e6, 5e9, 2e12],
    req: [['R2', 1]],
    x: 3,
    y: 0,
    from: 'R2',
    icon: 'ring',
  },
  R4: {
    name: '焦げスワイプ',
    desc: '焦げた肉も触れるだけで弾き飛ばす',
    costs: [3000],
    req: [['R2', 1]],
    x: 2,
    y: 1,
    from: 'R2',
    icon: 'swipe',
  },
  R5: {
    name: '絶妙な火加減',
    desc: '食べ頃が長くなり、焦げにくい',
    costs: [50000, 3e8, 1e12],
    req: [['R3', 1]],
    x: 4,
    y: 0,
    from: 'R3',
    icon: 'timer',
  },
  // 下: 肉
  D1: {
    name: '肉質アップ',
    desc: 'すべての肉の kcal +20%',
    costs: [60, 5000, 2e7, 2e10, 5e12],
    x: 0,
    y: 1,
    from: '',
    icon: 'star',
  },
  D2: {
    name: 'まとめ置き',
    desc: '一度にたくさんの肉を並べる',
    costs: [2500, 2.5e6, 1e10],
    req: [['D1', 1]],
    x: 0,
    y: 2,
    from: 'D1',
    icon: 'multi',
  },
  D4: {
    name: '値切り上手',
    desc: '肉の仕入れ値 -10%',
    costs: [1.5e6, 1e10, 3e12],
    req: [['D2', 1]],
    x: 1,
    y: 2,
    from: 'D2',
    icon: 'sale',
  },
  D7: {
    name: '伝説の仕入れ',
    desc: '伝説の黄金A5和牛がお品書きに並ぶ',
    costs: [8e12],
    req: [
      ['D2', 1],
      ['L4', 1],
      ['U5', 1],
    ],
    meat: 6,
    x: 0,
    y: 3,
    from: 'D2',
    icon: 'legend',
  },
  // 左: タレ
  L1: {
    name: '醤油ダレ',
    desc: 'タレ皿が登場。つけて回収すると ×2',
    costs: [30],
    x: -1,
    y: 0,
    from: '',
    icon: 'sauce1',
  },
  L2: {
    name: 'にんにくダレ',
    desc: '×3.5。つけると少しの間、火力アップ',
    costs: [5000],
    req: [['L1', 1]],
    x: -2,
    y: 0,
    from: 'L1',
    icon: 'sauce2',
  },
  L3: {
    name: 'ネギ塩ダレ',
    desc: '×5.5。20% で絶品 (さらに ×2)',
    costs: [8e7],
    req: [['L2', 1]],
    x: -3,
    y: 0,
    from: 'L2',
    icon: 'sauce3',
  },
  L4: {
    name: '黄金の秘伝ダレ',
    desc: '×10。30% で絶品 (さらに ×2)',
    costs: [8e11],
    req: [['L3', 1]],
    x: -4,
    y: 0,
    from: 'L3',
    icon: 'sauce4',
  },
  L5: {
    name: '大きいタレ皿',
    desc: 'タレ皿にたくさん入る',
    costs: [100, 25000, 2e8, 3e10],
    req: [['L1', 1]],
    x: -1,
    y: -1,
    from: 'L1',
    icon: 'dish',
  },
  L6: {
    name: '太口ボトル',
    desc: 'タレをすばやく注げる',
    costs: [600, 1e6, 1e10],
    req: [['L5', 1]],
    x: -2,
    y: -1,
    from: 'L5',
    icon: 'bottle',
  },
  L7: {
    name: '継ぎ足しの旨味',
    desc: '残りわずかから満タンにすると 8 秒間 ×1.5',
    costs: [400000],
    req: [['L6', 1]],
    x: -3,
    y: -1,
    from: 'L6',
    icon: 'umami',
  },
  L8: {
    name: '焼き奉行コンボ',
    desc: '続けて回収するほど kcal アップ',
    costs: [100, 600000, 5e9],
    req: [['L1', 1]],
    x: -1,
    y: 1,
    from: 'L1',
    icon: 'combo',
  },
}

export const SKILL_IDS = Object.keys(SKILLS)

// ---- 焼きロボ ----
// 持ち場 (円) の中の肉を、決まった速さで 1 枚ずつ世話する。最初は遅くて狭いが、部品ごとに強化できる。
export type RobotId = 'place' | 'flip' | 'grab'
export interface RobotDef {
  id: RobotId
  name: string
  desc: string
  color: string
  /** 速さ Lv1 (=購入), Lv2, ... の値段 */
  speed: number[]
  /** 範囲 Lv2, Lv3, ... の値段 (Lv1 は購入時についてくる) */
  range: number[]
}
export const ROBOTS: RobotDef[] = [
  {
    id: 'place',
    name: '配膳ロボ',
    desc: '選んでいる肉を仕入れて並べる',
    color: '#7be05a',
    speed: [200, 3000, 60000, 1.5e6, 5e7, 2e9, 8e10, 3e12],
    range: [1500, 50000, 2e6, 1.5e8, 3e10],
  },
  {
    id: 'flip',
    name: '返しロボ',
    desc: '食べ頃の肉を裏返し、焦げを払う',
    color: '#5fb4ff',
    speed: [150, 2500, 50000, 1.2e6, 4e7, 1.5e9, 6e10, 2e12],
    range: [1200, 40000, 1.5e6, 1e8, 2e10],
  },
  {
    id: 'grab',
    name: '回収ロボ',
    desc: '焼けた肉をタレ皿へ運ぶ',
    color: '#ffd84a',
    speed: [400, 5000, 80000, 2e6, 7e7, 3e9, 1e11, 4e12],
    range: [2500, 70000, 3e6, 2e8, 4e10],
  },
]
/** 速さ Lv ごとの「1 秒に世話できる枚数」 */
export const ROBOT_RATE = [0, 0.4, 0.8, 1.5, 3, 6, 12, 25, 50]
/** 範囲 Lv ごとの半径 (px)。最後は網の全面 */
export const ROBOT_REACH = [0, 18, 28, 42, 62, 95, 999]

export const CAPACITY = [12, 30, 70, 150, 300]
export const FILL_TIME = [1.4, 0.9, 0.55, 0.3]
export const TONG_RADIUS = [9, 16, 24, 34, 46]
export const BRUSH = [1, 3, 6, 10]
export const COMBO_CAP = [0, 20, 50, 100]
export const COMBO_STEP = 0.03
export const HOT_MULT = [1.4, 1.7, 2.0, 2.3]
export const FAN_MULT = [1, 1.3, 1.6]
export const WINDOW_EXT = [1, 1.3, 1.6, 2]

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi']
const EXP_AT = 1000 ** UNITS.length
/** 12,345 → 12.3K のように短く表す */
export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞'
  n = Math.floor(n + 1e-6)
  if (n < 10000) return n.toLocaleString('en-US')
  if (n >= EXP_AT) {
    const [man, exp] = n.toExponential().split('e+')
    const d = Number(exp) >= 100 ? 1 : 2
    const f = 10 ** d
    const v = Math.min(10 * f - 1, Math.floor(Number(man) * f + 1e-9)) / f
    return v.toFixed(d) + 'e' + exp
  }
  let u = 0
  while (n >= 1000 && u < UNITS.length - 1) {
    n /= 1000
    u++
  }
  const d = n >= 100 ? 0 : n >= 10 ? 1 : 2
  return (Math.floor(n * 10 ** d) / 10 ** d).toFixed(d) + UNITS[u]
}
