// ゲームの状態と進行。描画・音・DOM には触れず、起きた出来事は on() で通知する。
import {
  BRUSH,
  CAPACITY,
  COMBO_CAP,
  COMBO_STEP,
  FAN_MULT,
  FILL_TIME,
  HOT_MULT,
  LEGEND,
  MEATS,
  ROBOTS,
  ROBOT_RATE,
  ROBOT_REACH,
  SAUCES,
  SKILLS,
  SKILL_IDS,
  TONG_RADIUS,
  WINDOW_EXT,
} from './data'
import type { RobotId } from './data'

export interface Meat {
  k: number
  /** 焼き場の中での位置 (0〜1) */
  x: number
  y: number
  /** いまの面の焼け具合。1 で食べ頃、limit() を超えると焦げ */
  p: number
  /** 0: 表を焼いている / 1: 裏返したあと */
  s: number
  /** 置いて (裏返して) からの秒数。アニメーション用 */
  a: number
  /** ぷるっと揺れる残り時間 */
  wob: number
  /** ホルモンの炎をもらっている残り時間 */
  fire: number
}

/** だれの手で行われたか (音や演出の強さを変える) */
export type Actor = 'click' | 'hover' | 'robot'

export type GameEvent =
  | { t: 'place'; m: Meat; auto: boolean; paid: boolean }
  | { t: 'deny'; why: 'kcal' | 'sauce' | 'raw' | 'one' | 'full'; x: number; y: number }
  | { t: 'ready'; m: Meat }
  | { t: 'flip'; m: Meat; by: Actor }
  | { t: 'collect'; m: Meat; value: number; crit: boolean; dipped: boolean; by: Actor }
  | { t: 'burnt'; m: Meat }
  | { t: 'flick'; m: Meat; by: Actor }
  | { t: 'robot'; id: RobotId }
  | { t: 'work'; id: RobotId; x: number; y: number }
  | { t: 'fire'; m: Meat }
  | { t: 'full' }
  | { t: 'bonus' }
  | { t: 'combo'; n: number }
  | { t: 'unlock'; k: number }
  | { t: 'skill'; id: string }
  | { t: 'win' }

const listeners: ((e: GameEvent) => void)[] = []
export const on = (f: (e: GameEvent) => void) => void listeners.push(f)
const emit = (e: GameEvent) => listeners.forEach((f) => f(e))

const KEY = 'kcal-grill-v2'
const store: Storage | undefined = (globalThis as { localStorage?: Storage }).localStorage

function fresh() {
  return {
    kcal: 0,
    total: 0,
    lv: Object.fromEntries(SKILL_IDS.map((id) => [id, 0])) as Record<string, number>,
    /** 解禁済みのいちばん上の肉 */
    unlocked: 0,
    sel: 0,
    meats: [] as Meat[],
    stock: 0,
    combo: 0,
    comboT: 0,
    bonus: 0,
    garlic: 0,
    time: 0,
    started: false,
    served: 0,
    burnt: 0,
    best: 0,
    fills: 0,
    won: false,
    endless: false,
    /** 焼きロボ。speed 0 は未購入。x, y は持ち場の中心 */
    bots: {
      place: { speed: 0, range: 0, x: 0.5, y: 0.5, on: true },
      flip: { speed: 0, range: 0, x: 0.5, y: 0.5, on: true },
      grab: { speed: 0, range: 0, x: 0.5, y: 0.5, on: true },
    } as Record<RobotId, Bot>,
  }
}
export interface Bot {
  speed: number
  range: number
  x: number
  y: number
  on: boolean
}
export type State = ReturnType<typeof fresh>

const SAVE_PREFIX = 'KCAL1:'

const clampInt = (v: unknown, min: number, max: number, fallback = min) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : fallback
}
const clampNum = (v: unknown, min: number, max: number, fallback = min) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback
}
const round = (n: number, p: number) => Math.round(n * p) / p

function parseState(saved: unknown): State | null {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null
  const s = saved as Record<string, unknown>
  if (typeof s.kcal !== 'number' || !Number.isFinite(s.kcal) || s.kcal < 0) return null
  if (!s.lv || typeof s.lv !== 'object' || Array.isArray(s.lv)) return null
  const base = fresh()
  base.kcal = s.kcal
  base.total = clampNum(s.total, 0, Infinity, 0)
  const lvIn = s.lv as Record<string, unknown>
  for (const id of SKILL_IDS) base.lv[id] = clampInt(lvIn[id], 0, SKILLS[id].costs.length)
  base.unlocked = clampInt(s.unlocked, 0, LEGEND - 1)
  base.sel = clampInt(s.sel, 0, LEGEND)
  if (!(base.sel === LEGEND ? base.lv.D7 > 0 : base.sel <= base.unlocked)) base.sel = 0
  base.stock = clampNum(s.stock, 0, CAPACITY[base.lv.L5])
  base.combo = clampInt(s.combo, 0, COMBO_CAP[base.lv.L8])
  base.comboT = clampNum(s.comboT, 0, 6)
  base.bonus = clampNum(s.bonus, 0, 60)
  base.garlic = clampNum(s.garlic, 0, 60)
  base.time = clampNum(s.time, 0, Infinity)
  base.started = Boolean(s.started)
  base.served = clampInt(s.served, 0, Infinity)
  base.burnt = clampInt(s.burnt, 0, Infinity)
  base.best = clampInt(s.best, 0, Infinity)
  base.fills = clampInt(s.fills, 0, Infinity)
  base.won = Boolean(s.won)
  base.endless = Boolean(s.endless)
  const botsIn = s.bots && typeof s.bots === 'object' ? (s.bots as Record<string, unknown>) : {}
  for (const r of ROBOTS) {
    const sb = botsIn[r.id]
    if (!sb || typeof sb !== 'object') continue
    const b = sb as Record<string, unknown>
    const speed = clampInt(b.speed, 0, r.speed.length)
    const range = speed ? clampInt(b.range, 1, r.range.length + 1, 1) : 0
    base.bots[r.id] = {
      speed,
      range,
      x: clampNum(b.x, 0, 1, 0.5),
      y: clampNum(b.y, 0, 1, 0.5),
      on: typeof b.on === 'boolean' ? b.on : true,
    }
  }
  if (Array.isArray(s.meats)) {
    base.meats = s.meats
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
      .map((m) => ({
        k: clampInt(m.k, -1, MEATS.length - 1, -1),
        x: Number(m.x),
        y: Number(m.y),
        p: clampNum(m.p, 0, 999),
        s: m.s === 1 ? 1 : 0,
        a: clampNum(m.a, 0, 999, 1),
        wob: clampNum(m.wob, 0, 1),
        fire: clampNum(m.fire, 0, 10),
      }))
      .filter(
        (m) =>
          m.k >= 0 &&
          Number.isFinite(m.x) &&
          m.x >= 0 &&
          m.x <= 1 &&
          Number.isFinite(m.y) &&
          m.y >= 0 &&
          m.y <= 1,
      )
  }
  return base
}

function load(): State {
  try {
    const parsed = parseState(JSON.parse(store?.getItem(KEY) || 'null'))
    if (parsed) return parsed
  } catch {
    /* 壊れたセーブは捨てる */
  }
  return fresh()
}

export const g: State = load()
export function save() {
  try {
    store?.setItem(KEY, JSON.stringify(g))
  } catch {
    /* ストレージ容量超過や無効時は無視 */
  }
}
function resetRuntime() {
  income.length = 0
  for (const r of ROBOTS) work[r.id] = 0
  seat = 0
  pouring = false
  pourFromLow = false
}
export function wipe() {
  try {
    store?.removeItem(KEY)
  } catch {
    /* 無視 */
  }
  Object.assign(g, fresh())
  resetRuntime()
}

function encodeBase64(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}
function decodeBase64(b64: string): string {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export function exportSave(): string {
  const snap: State = {
    ...g,
    stock: round(g.stock, 100),
    comboT: round(Math.max(0, g.comboT), 100),
    bonus: round(Math.max(0, g.bonus), 100),
    garlic: round(Math.max(0, g.garlic), 100),
    time: round(g.time, 100),
    lv: { ...g.lv },
    bots: {
      place: { ...g.bots.place, x: round(g.bots.place.x, 10000), y: round(g.bots.place.y, 10000) },
      flip: { ...g.bots.flip, x: round(g.bots.flip.x, 10000), y: round(g.bots.flip.y, 10000) },
      grab: { ...g.bots.grab, x: round(g.bots.grab.x, 10000), y: round(g.bots.grab.y, 10000) },
    },
    meats: g.meats.map((m) => ({
      k: m.k,
      x: round(m.x, 1000),
      y: round(m.y, 1000),
      p: round(m.p, 1000),
      s: m.s,
      a: round(Math.min(m.a, 99), 1000),
      wob: round(Math.max(0, m.wob), 1000),
      fire: round(Math.max(0, m.fire), 1000),
    })),
  }
  return SAVE_PREFIX + encodeBase64(JSON.stringify(snap))
}

export function importSave(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  try {
    let json: string
    if (trimmed.startsWith(SAVE_PREFIX)) {
      json = decodeBase64(trimmed.slice(SAVE_PREFIX.length).replace(/\s+/g, ''))
    } else if (trimmed.startsWith('{')) {
      json = trimmed
    } else {
      return false
    }
    const next = parseState(JSON.parse(json))
    if (!next) return false
    Object.assign(g, next)
    resetRuntime()
    save()
    return true
  } catch {
    return false
  }
}

/** デバッグ用のずる */
export const cheat = { noBurn: false }

/** 焼き場の大きさ (描画ピクセル)。描画側がレイアウトのたびに書き換える */
export const area = { w: 300, h: 220 }

// ---- 派生値 ----
export const sauceGrade = () => g.lv.L1 + g.lv.L2 + g.lv.L3 + g.lv.L4
export const capacity = () => CAPACITY[g.lv.L5]
export const sauceMult = () => SAUCES[sauceGrade()].mult * (g.bonus > 0 ? 1.5 : 1)
export const comboMult = () => 1 + g.combo * COMBO_STEP
export const tongRadius = () => TONG_RADIUS[g.lv.R3]
export const price = (k: number) => Math.floor(MEATS[k].cost * (1 - 0.1 * g.lv.D4))
export const baseKcal = (k: number) => Math.round(MEATS[k].kcal * (1 + 0.2 * g.lv.D1))
export const limit = (k: number) => 1 + 0.9 * MEATS[k].window * WINDOW_EXT[g.lv.R5]
export const hasMeat = (k: number) => (k === LEGEND ? g.lv.D7 > 0 : k <= g.unlocked)
export const isReady = (m: Meat) => m.p >= 1 && m.p < limit(m.k)
export const isBurnt = (m: Meat) => m.p >= limit(m.k)
/** 0〜1: 食べ頃のうちどれだけ焦げに近づいたか */
export const overdone = (m: Meat) => Math.max(0, (m.p - 1) / (limit(m.k) - 1))
export const hotRadius = () => 0.2 + 0.07 * g.lv.U6
export const inHot = (x: number, y: number) =>
  Math.hypot((x - 0.5) / hotRadius(), (y - 0.5) / (hotRadius() * 1.15)) < 1

// ---- スキル ----
export const skillCost = (id: string) => SKILLS[id].costs[g.lv[id]] as number | undefined
export function skillOpen(id: string) {
  const s = SKILLS[id]
  return (s.req ?? []).every(([r, n]) => g.lv[r] >= n) && (s.meat === undefined || g.unlocked >= s.meat)
}
export const canBuySkill = (id: string) =>
  skillOpen(id) && skillCost(id) !== undefined && g.kcal >= skillCost(id)!
export function buySkill(id: string) {
  if (!canBuySkill(id)) return false
  g.kcal -= skillCost(id)!
  g.lv[id]++
  if (/^L[1-5]$/.test(id)) g.stock = capacity()
  if (id === 'D7') g.sel = LEGEND
  emit({ t: 'skill', id })
  save()
  return true
}
export function unlockMeat(k: number) {
  if (k !== g.unlocked + 1 || k >= LEGEND || g.kcal < MEATS[k].unlock) return false
  g.kcal -= MEATS[k].unlock
  g.unlocked = k
  g.sel = k
  emit({ t: 'unlock', k })
  save()
  return true
}

// ---- 配置 ----
/** 肉の半径 (px)。重なり判定と当たり判定に使う */
export const half = (k: number) => (k === LEGEND ? [13, 10] : [6.5, 5])
function free(k: number, x: number, y: number) {
  if (x < 0 || x > 1 || y < 0 || y > 1) return false
  const [ax, ay] = half(k)
  for (const m of g.meats) {
    const [bx, by] = half(m.k)
    const dx = ((m.x - x) * area.w) / (ax + bx)
    const dy = ((m.y - y) * area.h) / (ay + by)
    if (dx * dx + dy * dy < 1) return false
  }
  return true
}
/** (x, y) にいちばん近い空き場所を探す */
function spot(k: number, x: number, y: number, reach: number): [number, number] | null {
  x = Math.min(1, Math.max(0, x))
  y = Math.min(1, Math.max(0, y))
  if (free(k, x, y)) return [x, y]
  for (let r = 3; r <= reach; r += 3)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + r
      const px = x + (Math.cos(a) * r * 1.3) / area.w
      const py = y + (Math.sin(a) * r) / area.h
      if (free(k, px, py)) return [px, py]
    }
  return null
}

function put(k: number, x: number, y: number, auto: boolean) {
  const cost = price(k)
  const m: Meat = { k, x, y, p: 0, s: 0, a: 0, wob: 0, fire: 0 }
  g.kcal -= cost
  g.meats.push(m)
  g.started = true
  emit({ t: 'place', m, auto, paid: cost > 0 })
  return m
}

/**
 * 肉を仕入れて焼き場に置く。置けた枚数を返す。
 * nudge: 重なるときに近くの空きへずらす / brush: 「まとめ置き」ぶんも周りに置く
 */
export function place(k: number, x: number, y: number, nudge: boolean, brush: boolean): number {
  if (!hasMeat(k)) return 0
  const n = brush && k !== LEGEND ? BRUSH[g.lv.D2] : 1
  let placed = 0
  for (let i = 0; i < n; i++) {
    if (k === LEGEND && !g.won && g.meats.some((m) => m.k === LEGEND)) {
      emit({ t: 'deny', why: 'one', x, y })
      break
    }
    if (g.kcal < price(k)) {
      if (!placed && nudge) emit({ t: 'deny', why: 'kcal', x, y })
      break
    }
    // 黄金角のらせんで周りへ広げる
    const r = 8.5 * Math.sqrt(i)
    const tx = x + (Math.cos(i * 2.4) * r * 1.3) / area.w
    const ty = y + (Math.sin(i * 2.4) * r) / area.h
    const at = i === 0 && !nudge ? (free(k, tx, ty) ? [tx, ty] : null) : spot(k, tx, ty, i === 0 ? 30 : 8)
    if (!at) {
      // 押した場所のまわりに空きがない
      if (i === 0 && nudge && n === 1) emit({ t: 'deny', why: 'full', x, y })
      continue
    }
    put(k, at[0], at[1], false)
    placed++
  }
  return placed
}

// ---- 操作 ----
function remove(m: Meat) {
  const i = g.meats.indexOf(m)
  if (i >= 0) g.meats.splice(i, 1)
}

function collect(m: Meat, by: Actor) {
  const legend = m.k === LEGEND
  if (legend && (g.stock < 10 || !g.lv.L1)) {
    emit({ t: 'deny', why: 'sauce', x: m.x, y: m.y })
    return false
  }
  const dipped = g.lv.L1 > 0 && g.stock >= 1
  if (g.lv.L8) {
    const before = g.combo
    g.combo = Math.min(g.combo + 1, COMBO_CAP[g.lv.L8])
    g.comboT = 6
    g.best = Math.max(g.best, g.combo)
    if (g.combo !== before && [10, 25, 50, 100].includes(g.combo)) emit({ t: 'combo', n: g.combo })
  }
  const crit = dipped && !legend && Math.random() < SAUCES[sauceGrade()].crit
  const value = Math.round(
    baseKcal(m.k) * (legend ? 1 : comboMult() * (dipped ? sauceMult() : 1) * (crit ? 2 : 1)),
  )
  if (dipped) {
    g.stock = Math.max(0, g.stock - (legend ? 10 : 1))
    if (sauceGrade() >= 2) g.garlic = 3
  }
  g.kcal += value
  g.total += value
  g.served++
  income.push([g.time, value])
  remove(m)
  emit({ t: 'collect', m, value, crit, dipped, by })
  if (legend && !g.won) {
    g.won = true
    emit({ t: 'win' })
    save()
  }
  return true
}

/** クリック、またはトングで触れたときの処理 */
export function act(m: Meat, hover: boolean) {
  if (m.a < 0.12) return false
  if (isBurnt(m)) {
    if (hover && !g.lv.R4) return false
    remove(m)
    emit({ t: 'flick', m, by: hover ? 'hover' : 'click' })
    return true
  }
  if (m.p < 1) {
    if (!hover && m.wob <= 0) {
      m.wob = 0.3
      emit({ t: 'deny', why: 'raw', x: m.x, y: m.y })
    }
    return false
  }
  if (m.s === 0 && !g.lv.U5) {
    if (hover && !g.lv.R1) return false
    m.s = 1
    m.p = 0
    m.a = 0
    emit({ t: 'flip', m, by: hover ? 'hover' : 'click' })
    return true
  }
  if (hover && !g.lv.R2) return false
  return collect(m, hover ? 'hover' : 'click')
}

/** (x, y) にある肉。reach は当たり判定を広げる px */
export function meatAt(x: number, y: number, reach = 1): Meat | null {
  let best: Meat | null = null
  let bd = 1
  for (const m of g.meats) {
    const [hx, hy] = half(m.k)
    const d = Math.hypot(((m.x - x) * area.w) / (hx + reach), ((m.y - y) * area.h) / (hy + reach))
    if (d < bd) {
      bd = d
      best = m
    }
  }
  return best
}

/** トングの範囲に入っている肉をまとめて処理する */
export function sweep(x: number, y: number) {
  if (!g.lv.R1) return
  const r = tongRadius()
  for (const m of [...g.meats]) {
    const [hx, hy] = half(m.k)
    const d = Math.hypot(((m.x - x) * area.w) / (r + hx * 0.6), ((m.y - y) * area.h) / (r + hy * 0.6))
    if (d < 1) act(m, true)
  }
}

// ---- 焼きロボ ----
const def = (id: RobotId) => ROBOTS.find((r) => r.id === id)!
export const robotRate = (id: RobotId) => ROBOT_RATE[g.bots[id].speed]
export const robotReach = (id: RobotId) => ROBOT_REACH[g.bots[id].range]
/** 次の Lv の値段。最大 (または未購入で範囲を買おうとした) なら undefined */
export function robotCost(id: RobotId, part: 'speed' | 'range'): number | undefined {
  const b = g.bots[id]
  return part === 'speed' ? def(id).speed[b.speed] : b.speed ? def(id).range[b.range - 1] : undefined
}
export const canBuyRobot = (id: RobotId, part: 'speed' | 'range') =>
  robotCost(id, part) !== undefined && g.kcal >= robotCost(id, part)!
export function buyRobot(id: RobotId, part: 'speed' | 'range') {
  if (!canBuyRobot(id, part)) return false
  const b = g.bots[id]
  g.kcal -= robotCost(id, part)!
  if (part === 'range') b.range++
  else if (++b.speed === 1) b.range = 1
  emit({ t: 'robot', id })
  save()
  return true
}

/** 次の仕事までにたまった手数 (1 で 1 枚ぶん) */
const work: Record<RobotId, number> = { place: 0, flip: 0, grab: 0 }
/** 配膳ロボが次に試す置き場所の番号 */
let seat = 0
const inZone = (b: Bot, reach: number, m: { x: number; y: number }) =>
  Math.hypot((m.x - b.x) * area.w, (m.y - b.y) * area.h) <= reach

/** 持ち場の中で、いちばん焦げに近い肉 */
function ripest(b: Bot, reach: number, ok: (m: Meat) => boolean) {
  let best: Meat | null = null
  for (const m of g.meats)
    if (m.a >= 0.12 && ok(m) && inZone(b, reach, m) && (!best || m.p > best.p)) best = m
  return best
}

function robotPlace(b: Bot, reach: number) {
  const k = g.sel
  if (k === LEGEND || !hasMeat(k) || g.kcal < price(k)) return null
  const all = reach > 500
  // 持ち場の中心から外へ、らせん状に空きを探す (全面なら当てずっぽうに探す)
  const seats = all ? 24 : Math.ceil((reach / 7.5) ** 2)
  for (let n = 0; n < seats; n++) {
    let x: number
    let y: number
    if (all) {
      x = Math.random()
      y = Math.random()
    } else {
      const i = (seat + n) % seats
      const r = 7.5 * Math.sqrt(i)
      x = b.x + (Math.cos(i * 2.4) * r) / area.w
      y = b.y + (Math.sin(i * 2.4) * r) / area.h
    }
    if (!free(k, x, y)) continue
    seat = all ? 0 : (seat + n + 1) % seats
    return put(k, x, y, true)
  }
  return null
}

function robotFlip(b: Bot, reach: number) {
  const m = g.lv.U5 ? null : ripest(b, reach, (m) => m.s === 0 && isReady(m))
  if (m) {
    m.s = 1
    m.p = 0
    m.a = 0
    emit({ t: 'flip', m, by: 'robot' })
    return m
  }
  const burnt = ripest(b, reach, isBurnt)
  if (!burnt) return null
  remove(burnt)
  emit({ t: 'flick', m: burnt, by: 'robot' })
  return burnt
}

function robotGrab(b: Bot, reach: number) {
  const m = ripest(b, reach, (m) => m.k !== LEGEND && isReady(m) && (m.s === 1 || g.lv.U5 > 0))
  return m && collect(m, 'robot') ? m : null
}

function runRobots(dt: number) {
  for (const { id } of ROBOTS) {
    const b = g.bots[id]
    if (!b.speed || !b.on) continue
    const rate = robotRate(id)
    // 仕事がない間は 1 枚ぶんだけ手をあけて待つ
    work[id] = Math.min(work[id] + rate * dt, Math.max(1, rate * 0.2))
    while (work[id] >= 1) {
      const reach = robotReach(id)
      const m =
        id === 'place' ? robotPlace(b, reach) : id === 'flip' ? robotFlip(b, reach) : robotGrab(b, reach)
      if (!m) break
      work[id] -= 1
      emit({ t: 'work', id, x: m.x, y: m.y })
    }
  }
}

// ---- 進行 ----
const income: [number, number][] = []
/** 直近 5 秒の平均 kcal/秒 */
export const rate = () => income.reduce((a, b) => a + b[1], 0) / 5

let pouring = false
let pourFromLow = false
/** 「継ぎ足しの旨味」が狙える残量か */
export const lowSauce = () => g.lv.L7 > 0 && g.stock >= 1 && g.stock <= Math.max(1, capacity() * 0.2)

export interface Input {
  /** トングの位置 (0〜1)。焼き場の外なら null */
  at: [number, number] | null
  /** トングの速さ (px/秒) */
  speed: number
  /** ボトルを傾けているか */
  pour: boolean
}

export function tick(dt: number, input: Input) {
  if (!g.started) return
  g.time += dt
  g.bonus -= dt
  g.garlic -= dt
  if (g.combo && (g.comboT -= dt) <= 0) g.combo = 0
  while (income.length && income[0][0] < g.time - 5) income.shift()

  if (input.pour && g.lv.L1 && g.stock < capacity()) {
    if (!pouring) pourFromLow = lowSauce()
    pouring = true
    g.stock = Math.min(capacity(), g.stock + (capacity() * dt) / FILL_TIME[g.lv.L6])
    if (g.stock === capacity()) {
      g.fills++
      emit({ t: 'full' })
      if (pourFromLow) {
        g.bonus = 8
        emit({ t: 'bonus' })
      }
    }
  } else pouring = false

  const base = (1 + 0.15 * g.lv.U1) * (g.garlic > 0 ? 1.15 : 1)
  const fan = g.lv.U4 && input.at && input.speed > 50 ? FAN_MULT[g.lv.U4] : 1
  for (const m of g.meats) {
    m.a += dt
    m.wob -= dt
    m.fire -= dt
    const lim = limit(m.k)
    if (m.p >= lim) continue
    const def = MEATS[m.k]
    if (m.p < 1) {
      let speed = base * (inHot(m.x, m.y) ? HOT_MULT[g.lv.U6] : 1) * (m.fire > 0 ? 2 : 1)
      if (fan > 1 && Math.hypot((m.x - input.at![0]) * area.w, (m.y - input.at![1]) * area.h) < 34)
        speed *= fan
      m.p += (dt * speed) / def.time
      if (m.p >= 1) {
        m.p = 1
        emit({ t: 'ready', m })
        // ホルモンは焼き上がりに炎を上げて、周りの火力を上げる
        if (m.k === 4 && Math.random() < 0.35) {
          for (const o of g.meats) if (Math.hypot((o.x - m.x) * area.w, (o.y - m.y) * area.h) < 30) o.fire = 4
          emit({ t: 'fire', m })
        }
      }
    } else {
      // 食べ頃のあいだは火力に関係なく同じ速さで焦げへ向かう
      if (cheat.noBurn) continue
      m.p += dt / def.time
      if (m.p >= lim) {
        g.burnt++
        g.combo = Math.max(0, g.combo - 5)
        emit({ t: 'burnt', m })
      }
    }
  }
  runRobots(dt)
}
