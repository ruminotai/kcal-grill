// 焼き場の描画。低解像度のキャンバスへ描き、CSS で整数倍に拡大する。
import { LEGEND, ROBOTS, fmt } from './data'
import type { RobotId } from './data'
import {
  area,
  capacity,
  g,
  hotRadius,
  isBurnt,
  isReady,
  lowSauce,
  robotReach,
  overdone,
  sauceGrade,
  tongRadius,
} from './game'
import type { Meat } from './game'
import {
  Frame,
  SAUCE_COLOR,
  SAUCE_LIGHT,
  bottles,
  meatArt,
  mix,
  robotArt,
  text,
  tongsOpen,
  tongsShut,
} from './sprites'
import type { Sprite } from './sprites'

export const cv = document.querySelector('canvas')!
const c = cv.getContext('2d')!

interface Rect {
  x: number
  y: number
  w: number
  h: number
}
export const view = {
  /** 1 ドットを画面の何 px で表示するか */
  S: 3,
  W: 0,
  H: 0,
  /** ロースターの外枠 / 炭の見える範囲 / 肉を置ける範囲 */
  outer: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  bed: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  cook: { x: 0, y: 0, w: 0, h: 0 } as Rect,
  bottle: { x: 0, y: 0 },
  dish: { x: 0, y: 0 },
}

let table: Sprite
let mesh: Sprite
let coalLayer: Sprite
let coalCtx: CanvasRenderingContext2D
let coals: { x: number; y: number; w: number; h: number; ph: number; bias: number }[] = []

function sheet(w: number, h: number): [Sprite, CanvasRenderingContext2D] {
  const s = document.createElement('canvas')
  s.width = Math.max(1, w)
  s.height = Math.max(1, h)
  return [s, s.getContext('2d')!]
}
function rng(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function box(x: CanvasRenderingContext2D, color: string, px: number, py: number, w: number, h: number) {
  x.fillStyle = color
  x.fillRect(Math.round(px), Math.round(py), Math.round(w), Math.round(h))
}
/** 角を階段状に落とした四角 */
function plate(x: CanvasRenderingContext2D, color: string, r: Rect, radius: number) {
  x.fillStyle = color
  for (let j = 0; j < r.h; j++) {
    const d = Math.min(j, r.h - 1 - j)
    const inset = d < radius ? Math.ceil(radius - Math.sqrt(radius * radius - (radius - d - 0.5) ** 2)) : 0
    x.fillRect(r.x + inset, r.y + j, r.w - inset * 2, 1)
  }
}
function oval(x: CanvasRenderingContext2D, color: string, cx: number, cy: number, rx: number, ry: number) {
  x.fillStyle = color
  for (let j = -ry; j <= ry; j++) {
    const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2))
    x.fillRect(Math.round(cx) - w, Math.round(cy) + j, w * 2, 1)
  }
}
const grow = (r: Rect, n: number): Rect => ({ x: r.x - n, y: r.y - n, w: r.w + n * 2, h: r.h + n * 2 })

function drawTable(x: CanvasRenderingContext2D, w: number, h: number) {
  const rnd = rng(11)
  const PLANK = 26
  for (let y = 0; y < h; y += PLANK) {
    const tone = ['#49312a', '#4e352c', '#453028', '#4b332b'][Math.floor(rnd() * 4)]
    box(x, tone, 0, y, w, PLANK)
    for (let i = 0; i < (w * PLANK) / 110; i++) {
      const gy = y + 2 + Math.floor(rnd() * (PLANK - 3))
      box(x, rnd() < 0.55 ? '#3f2a24' : '#573b31', rnd() * w, gy, 5 + rnd() * 46, 1)
    }
    // 板の継ぎ目
    for (let jx = rnd() * 180; jx < w; jx += 120 + rnd() * 200) box(x, '#35231e', jx, y, 1, PLANK)
    box(x, '#35231e', 0, y, w, 1)
    box(x, '#5a3e33', 0, y + 1, w, 1)
  }
}

function drawRoaster(x: CanvasRenderingContext2D) {
  const o = view.outer
  plate(x, 'rgba(0,0,0,0.38)', { x: o.x, y: o.y + 2, w: o.w + 2, h: o.h + 1 }, 6)
  plate(x, '#120f15', grow(o, 1), 6)
  plate(x, '#dfe4ec', o, 5)
  plate(x, '#565c69', { x: o.x + 1, y: o.y + 1, w: o.w - 1, h: o.h - 1 }, 5)
  plate(x, '#989fac', grow(o, -1), 4)
  // ステンレスのヘアライン
  const rnd = rng(5)
  for (let i = 0; i < o.w / 3; i++)
    box(
      x,
      rnd() < 0.5 ? '#a6adb9' : '#8c93a0',
      o.x + 3 + rnd() * (o.w - 20),
      o.y + 1 + Math.floor(rnd() * 3),
      4 + rnd() * 10,
      1,
    )
  for (let i = 0; i < o.w / 3; i++)
    box(
      x,
      rnd() < 0.5 ? '#a6adb9' : '#8c93a0',
      o.x + 3 + rnd() * (o.w - 20),
      o.y + o.h - 4 + Math.floor(rnd() * 3),
      4 + rnd() * 10,
      1,
    )
  plate(x, '#3a3d48', grow(o, -4), 3)
  plate(x, '#0b090d', grow(o, -5), 3)
}

function buildCoals() {
  const b = view.bed
  const rnd = rng(23)
  coals = []
  for (let y = 0; y < b.h; y += 6) {
    let x = -Math.floor(rnd() * 12)
    while (x < b.w) {
      const w = 8 + Math.floor(rnd() * 15)
      // ところどころ隙間を空けて、積んだ炭らしくする
      if (rnd() > 0.08)
        coals.push({
          x,
          y: y + Math.floor(rnd() * 2),
          w,
          h: 4 + Math.floor(rnd() * 2),
          ph: rnd() * 6.28,
          bias: rnd() * 0.36 - 0.18,
        })
      x += w + 1
    }
  }
  ;[coalLayer, coalCtx] = sheet(b.w, b.h)
  const [m, mx] = sheet(b.w, b.h)
  for (let x = 2; x < b.w; x += 4) box(mx, '#1f1c24', x, 0, 1, b.h)
  for (let y = 2; y < b.h; y += 4) {
    box(mx, 'rgba(0,0,0,0.22)', 0, y + 1, b.w, 1)
    box(mx, '#2e2b36', 0, y, b.w, 1)
  }
  for (let y = 2; y < b.h; y += 4) for (let x = 2; x < b.w; x += 4) box(mx, '#47434f', x, y, 1, 1)
  // 枠の落とす影
  box(mx, 'rgba(0,0,0,0.5)', 0, 0, b.w, 1)
  box(mx, 'rgba(0,0,0,0.3)', 0, 1, b.w, 1)
  box(mx, 'rgba(0,0,0,0.35)', 0, 0, 1, b.h)
  mesh = m
}

const EMBER = [
  '#1a1418',
  '#241a1c',
  '#35191a',
  '#551c12',
  '#82280f',
  '#b84212',
  '#e87218',
  '#ffab32',
  '#ffe07a',
]
let fanAt: [number, number] | null = null
function paintCoals(t: number) {
  const b = view.bed
  coalCtx.fillStyle = '#120a0b'
  coalCtx.fillRect(0, 0, b.w, b.h)
  const hr = hotRadius()
  // 炭の隙間からのぞく熾火
  const cx = view.cook.x - b.x + view.cook.w / 2
  const cy = view.cook.y - b.y + view.cook.h / 2
  const glow = ['#2a0f0c', '#4a150d', '#7a2410', '#b84212']
  glow.forEach((color, n) => {
    const f = (1.5 - n * 0.3) * (g.started ? 1 : 0.9)
    oval(coalCtx, color, cx, cy, Math.round(hr * view.cook.w * f), Math.round(hr * 1.15 * view.cook.h * f))
  })
  const lit = g.started ? 1 : 0.8
  for (const k of coals) {
    const mx = k.x + k.w / 2
    const u = (mx - (view.cook.x - b.x)) / view.cook.w
    const v = (k.y + 2 - (view.cook.y - b.y)) / view.cook.h
    const d = Math.hypot((u - 0.5) / hr, (v - 0.5) / (hr * 1.15))
    let heat =
      d < 1 ? 0.68 + 0.04 * g.lv.U6 + 0.12 * (1 - d) : 0.34 + 0.03 * g.lv.U1 + 0.22 * Math.max(0, 1.45 - d)
    heat = (heat + k.bias) * lit + 0.05 * Math.sin(t * 1.9 + k.ph) + 0.03 * Math.sin(t * 6.3 + k.ph * 3)
    if (fanAt) heat += 0.3 * Math.max(0, 1 - Math.hypot(mx - fanAt[0], k.y - fanAt[1]) / 34)
    const i = Math.max(1, Math.min(EMBER.length - 2, Math.floor(heat * EMBER.length)))
    coalCtx.fillStyle = EMBER[i]
    coalCtx.fillRect(k.x + 1, k.y, k.w - 2, k.h)
    coalCtx.fillRect(k.x, k.y + 1, k.w, k.h - 2)
    coalCtx.fillStyle = EMBER[i + 1]
    coalCtx.fillRect(k.x + 1, k.y, k.w - 3, 1)
    coalCtx.fillStyle = EMBER[i - 1]
    coalCtx.fillRect(k.x + 1, k.y + k.h - 1, k.w - 2, 1)
    coalCtx.fillRect(k.x + k.w - 1, k.y + 1, 1, k.h - 2)
    if (i >= 5) {
      // 赤く熾きた芯
      coalCtx.fillStyle = EMBER[i + 1]
      coalCtx.fillRect(k.x + 2 + Math.floor(k.ph), k.y + 2, Math.max(2, k.w - 6 - Math.floor(k.ph)), 1)
    } else if (i <= 2) {
      // 灰
      coalCtx.fillStyle = '#4a4046'
      coalCtx.fillRect(k.x + 2 + Math.floor(k.ph * 1.3), k.y + 1 + (Math.floor(k.ph * 5) % 3), 2, 1)
    }
  }
}

/** panel: 右 (縦画面では下) に重ねるお品書きの大きさ (CSS px) */
export function layout(S: number, panel: number, portrait: boolean) {
  const W = Math.ceil(innerWidth / S)
  const H = Math.ceil(innerHeight / S)
  Object.assign(view, { S, W, H })
  cv.width = W
  cv.height = H
  cv.style.width = W * S + 'px'
  cv.style.height = H * S + 'px'
  c.imageSmoothingEnabled = false

  const p = Math.ceil(panel / S)
  const rw = portrait ? W : W - p
  const rh = portrait ? H - p : H
  const station = 40
  view.outer = { x: 5, y: 5, w: rw - station - 8, h: rh - 11 }
  view.bed = grow(view.outer, -6)
  view.cook = { x: view.bed.x + 9, y: view.bed.y + 8, w: view.bed.w - 18, h: view.bed.h - 16 }
  area.w = view.cook.w
  area.h = view.cook.h
  const sx = Math.round(view.outer.x + view.outer.w + (rw - view.outer.x - view.outer.w) / 2) + 1
  view.bottle = { x: sx, y: Math.round(rh * 0.3) }
  view.dish = { x: sx, y: Math.round(rh * 0.62) }

  let tx: CanvasRenderingContext2D
  ;[table, tx] = sheet(W, H)
  drawTable(tx, W, H)
  drawRoaster(tx)
  buildCoals()
  coalClock = 0
}

// ---- エフェクト ----
const enum P {
  Smoke,
  Soot,
  Spark,
  Drop,
  Flame,
  Confetti,
}
interface Particle {
  kind: P
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
}
const parts: Particle[] = []
const fliers: {
  art: Sprite
  x: number
  y: number
  tx: number
  ty: number
  t: number
  dur: number
  sauce: number
  flick: boolean
  vx: number
}[] = []
const pops: { art: Sprite; x: number; y: number; t: number; dur: number }[] = []
let flash = 0
/** まとめて表示する回収ぶんの合計と、次に表示するまでの時間 */
let haul = 0
let haulWait = 0
let cursor: [number, number] | null = null
let ripple = 0
const CONFETTI = ['#ffd84a', '#ff6a5a', '#5fe3ff', '#7be05a', '#ff8fd0', '#ffffff']

function emit(kind: P, x: number, y: number, vx: number, vy: number, life: number, color = '') {
  if (parts.length > 900) return
  parts.push({ kind, x, y, vx, vy, life, max: life, color })
}

export const px = (m: { x: number; y: number }): [number, number] => [
  view.cook.x + m.x * view.cook.w,
  view.cook.y + m.y * view.cook.h,
]
/** 画面上の位置を焼き場の座標 (0〜1) へ。網の外なら null */
export function toCook(x: number, y: number): [number, number] | null {
  const b = view.bed
  if (x < b.x || y < b.y || x >= b.x + b.w || y >= b.y + b.h) return null
  const k = view.cook
  return [Math.min(1, Math.max(0, (x - k.x) / k.w)), Math.min(1, Math.max(0, (y - k.y) / k.h))]
}

function frameOf(m: Meat): Frame {
  if (isBurnt(m)) return Frame.Burnt
  if (m.s === 1 || (g.lv.U5 && m.p >= 1)) return overdone(m) > 0.62 ? Frame.Dark : Frame.Cooked
  return m.p >= 1 ? Frame.Half : m.p > 0.35 ? Frame.Edge : Frame.Raw
}

export const fx = {
  /** 回収した肉がタレ皿へ飛ぶ */
  collect(m: Meat, value: number, crit: boolean, dipped: boolean) {
    const [x, y] = px(m)
    const legend = m.k === LEGEND
    const label = '+' + fmt(value)
    fliers.push({
      art: meatArt[m.k].frames[Frame.Cooked],
      x,
      y,
      tx: view.dish.x,
      ty: view.dish.y,
      t: 0,
      dur: 0.3 + Math.random() * 0.1,
      sauce: dipped ? sauceGrade() : 0,
      flick: false,
      vx: 0,
    })
    // たくさん回収しているときは 1 枚ずつ出さず、まとめた合計をトングのそばに出す
    if (legend || pops.length < 8)
      pops.push({
        art: text(
          label,
          legend || crit ? '#ffe27a' : dipped ? '#fff3dc' : '#c9bfb4',
          legend ? 3 : crit && pops.length < 4 ? 2 : 1,
        ),
        x,
        y: y - 6,
        t: 0,
        dur: crit || legend ? 1.1 : 0.75,
      })
    else haul += value
    if (crit || legend)
      for (let i = 0; i < (legend ? 60 : 8); i++)
        emit(
          P.Spark,
          x,
          y,
          (Math.random() - 0.5) * 90,
          -Math.random() * 80,
          0.5 + Math.random() * 0.5,
          '#ffe27a',
        )
  },
  flick(m: Meat) {
    const [x, y] = px(m)
    fliers.push({
      art: meatArt[m.k].frames[Frame.Burnt],
      x,
      y,
      tx: 0,
      ty: 0,
      t: 0,
      dur: 1.2,
      sauce: 0,
      flick: true,
      vx: (Math.random() - 0.5) * 160,
    })
    for (let i = 0; i < 4; i++) emit(P.Soot, x, y, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.5)
  },
  place(m: Meat) {
    const [x, y] = px(m)
    for (let i = 0; i < 3; i++)
      emit(
        P.Smoke,
        x + (Math.random() - 0.5) * 8,
        y,
        (Math.random() - 0.5) * 10,
        -14 - Math.random() * 10,
        0.5,
      )
    for (let i = 0; i < 2; i++)
      emit(P.Spark, x, y + 2, (Math.random() - 0.5) * 50, -20 - Math.random() * 30, 0.25, '#ffb04a')
  },
  ready(m: Meat) {
    const [x, y] = px(m)
    for (let i = 0; i < 4; i++)
      emit(
        P.Spark,
        x + (Math.random() - 0.5) * 10,
        y + (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 24,
        -12 - Math.random() * 16,
        0.45,
        '#fff0a0',
      )
  },
  fire(m: Meat) {
    const [x, y] = px(m)
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.28
      const r = Math.random() * 26
      emit(
        P.Flame,
        x + Math.cos(a) * r,
        y + Math.sin(a) * r * 0.8,
        (Math.random() - 0.5) * 10,
        -30 - Math.random() * 40,
        0.4 + Math.random() * 0.4,
      )
    }
  },
  /** タレ皿や焼き場の上で光らせる */
  sparkle(x: number, y: number, n: number, color = '#ffe27a') {
    for (let i = 0; i < n; i++)
      emit(
        P.Spark,
        x + (Math.random() - 0.5) * 24,
        y + (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 50,
        -20 - Math.random() * 50,
        0.4 + Math.random() * 0.5,
        color,
      )
  },
  nope(x: number, y: number) {
    pops.push({ art: text('x', '#ff6a5a', 2), x, y: y - 4, t: 0, dur: 0.5 })
  },
  win() {
    flash = 1
    for (let i = 0; i < 220; i++)
      emit(
        P.Confetti,
        Math.random() * view.W,
        -Math.random() * 60,
        (Math.random() - 0.5) * 30,
        40 + Math.random() * 60,
        2.5 + Math.random() * 2,
        CONFETTI[i % CONFETTI.length],
      )
  },
  clear() {
    parts.length = fliers.length = pops.length = 0
    haul = haulWait = flash = ripple = 0
  },
}

function stepFx(dt: number) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]
    p.life -= dt
    if (p.life <= 0) {
      parts[i] = parts[parts.length - 1]
      parts.pop()
      continue
    }
    p.x += p.vx * dt
    p.y += p.vy * dt
    if (p.kind === P.Drop || p.kind === P.Spark) p.vy += 220 * dt
    if (p.kind === P.Smoke || p.kind === P.Soot) p.vx += (Math.random() - 0.5) * 40 * dt
    if (p.kind === P.Confetti) p.vx += Math.sin(p.life * 9 + p.max * 40) * 60 * dt
  }
  for (let i = fliers.length - 1; i >= 0; i--) {
    const f = fliers[i]
    f.t += dt
    if (f.t < f.dur) continue
    if (!f.flick) {
      ripple = 0.25
      const color = f.sauce ? SAUCE_LIGHT[f.sauce] : '#fff3dc'
      for (let n = 0; n < (f.sauce ? 4 : 2); n++)
        emit(
          P.Drop,
          f.tx + (Math.random() - 0.5) * 10,
          f.ty,
          (Math.random() - 0.5) * 70,
          -40 - Math.random() * 50,
          0.35,
          color,
        )
    }
    fliers.splice(i, 1)
  }
  for (let i = pops.length - 1; i >= 0; i--) if ((pops[i].t += dt) >= pops[i].dur) pops.splice(i, 1)
  flash -= dt * 1.4
  if ((haulWait -= dt) <= 0 && haul > 0) {
    const [x, y] = cursor ?? [view.dish.x, view.dish.y - 16]
    pops.push({ art: text('+' + fmt(haul), '#ffe27a', 2), x, y: Math.max(22, y - 12), t: 0, dur: 0.9 })
    haul = 0
    haulWait = 0.3
  }
  ripple -= dt
}

function meatSmoke(dt: number) {
  // 枚数が増えても煙の総量が増えすぎないよう、1 枚あたりの量を絞る
  const thin = Math.min(1, 50 / (g.meats.length + 1))
  for (const m of g.meats) {
    const burnt = isBurnt(m)
    const ready = !burnt && m.p >= 1
    const rate = (burnt ? 1.2 : ready ? 2.2 : 0.5) * thin
    if (Math.random() < rate * dt) {
      const [x, y] = px(m)
      emit(
        burnt ? P.Soot : P.Smoke,
        x + (Math.random() - 0.5) * 8,
        y - 3,
        (Math.random() - 0.5) * 8,
        -12 - Math.random() * 12,
        0.6 + Math.random() * 0.5,
      )
    }
    if (m.fire > 0 && Math.random() < 12 * dt) {
      const [x, y] = px(m)
      emit(P.Flame, x + (Math.random() - 0.5) * 12, y + 3, 0, -24 - Math.random() * 20, 0.35)
    }
    if (m.k === LEGEND && Math.random() < 14 * dt) {
      const [x, y] = px(m)
      emit(P.Spark, x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 18, 0, -30, 0.5, '#fff0a0')
    }
  }
}

const SMOKE = ['#fff6ea', '#e9dccd', '#cbbcae']
const FLAME = ['#fff2a0', '#ffc247', '#ff8a1f', '#e5483b', '#8a280e']
function drawParts() {
  for (const p of parts) {
    const u = 1 - p.life / p.max
    if (p.kind === P.Smoke || p.kind === P.Soot) {
      c.globalAlpha = (p.kind === P.Soot ? 0.7 : 0.42) * (1 - u)
      const s = 1 + Math.floor(u * 2.4)
      box(c, p.kind === P.Soot ? '#241c22' : SMOKE[Math.floor(u * 3)], p.x, p.y, s, s)
    } else if (p.kind === P.Flame) {
      c.globalAlpha = 1
      const s = u < 0.35 ? 3 : u < 0.7 ? 2 : 1
      box(c, FLAME[Math.min(4, Math.floor(u * 5))], p.x - s / 2, p.y - s / 2, s, s)
    } else if (p.kind === P.Confetti) {
      c.globalAlpha = 1
      box(c, p.color, p.x, p.y, 2, Math.sin(p.life * 12) > 0 ? 2 : 1)
    } else {
      c.globalAlpha = u > 0.7 ? 0.5 : 1
      box(c, p.color, p.x, p.y, 1, 1)
      if (p.kind === P.Spark && u < 0.4) {
        box(c, p.color, p.x - 1, p.y, 3, 1)
        box(c, p.color, p.x, p.y - 1, 1, 3)
      }
    }
  }
  c.globalAlpha = 1
}

function drawMeat(m: Meat, t: number) {
  const art = meatArt[m.k]
  let [x, y] = px(m)
  let squash = 1
  let lift = 0
  if (m.s === 1 && m.a < 0.22) {
    const u = m.a / 0.22
    squash = Math.abs(Math.cos(u * Math.PI))
    lift = Math.sin(u * Math.PI) * 5
  } else if (m.a < 0.14) lift = (1 - m.a / 0.14) * 3
  if (m.wob > 0) x += Math.round(Math.sin(m.wob * 60)) * 1
  const left = Math.round(x - art.w / 2)
  const top = Math.round(y - art.h / 2)
  c.globalAlpha = 0.4
  c.drawImage(art.shadow, left, top + 1)
  c.globalAlpha = 1
  const h = Math.max(1, Math.round(art.h * squash))
  c.drawImage(art.frames[frameOf(m)], left, top - Math.round(lift) + Math.floor((art.h - h) / 2), art.w, h)
  if (isReady(m) && squash === 1) {
    const late = overdone(m) > 0.62
    const phase = t * (late ? 16 : 6) + m.x * 40
    c.globalAlpha = late ? (Math.sin(phase) > 0 ? 1 : 0.25) : 0.6 + 0.4 * Math.sin(phase)
    c.drawImage(late ? art.hot : art.glow, left - 1, top - 1 - Math.round(lift))
    c.globalAlpha = 1
  }
}

function drawStation(t: number, pouring: boolean) {
  const { x, y } = view.dish
  const grade = sauceGrade()
  const bonus = g.bonus > 0
  oval(c, 'rgba(0,0,0,0.35)', x + 1, y + 3, 16, 11)
  oval(c, '#15121a', x, y, 16, 11)
  oval(c, bonus && Math.sin(t * 14) > 0 ? '#ffe27a' : '#f6f1e8', x, y, 15, 10)
  oval(c, '#c9c1b8', x, y + 1, 12, 8)
  oval(c, '#e6dfd5', x, y + 1, 11, 7)
  if (grade && g.stock >= 1) {
    const f = Math.min(1, g.stock / capacity())
    const r = 3 + Math.round(8 * Math.sqrt(f))
    const ry = Math.max(2, Math.round(r * 0.64))
    oval(c, mix(SAUCE_COLOR[grade], '#000000', 0.25), x, y + 1, r, ry)
    oval(c, SAUCE_COLOR[grade], x, y + 1, r - 1, ry - 1)
    box(c, SAUCE_LIGHT[grade], x - r + 3, y - ry + 3, Math.max(1, r - 4), 1)
    if (ripple > 0) oval(c, SAUCE_LIGHT[grade], x, y + 1, Math.max(1, r - 3), Math.max(1, ry - 2))
    if (ripple > 0) oval(c, SAUCE_COLOR[grade], x, y + 1, Math.max(1, r - 4), Math.max(1, ry - 3))
  }
  if (!grade) return
  // 残量。空や「継ぎ足し」の狙い目は色で知らせる
  const empty = g.stock < 1
  const label = text(
    `${Math.floor(g.stock)}/${capacity()}`,
    bonus ? '#ffe27a' : empty ? '#ff6a5a' : lowSauce() ? '#ffc247' : '#fff3dc',
  )
  c.drawImage(label, Math.round(x - label.width / 2), y + 14)

  const art = bottles[grade]
  const b = view.bottle
  // 空になったらボトルが跳ねて知らせる
  const hop = !pouring && (empty || lowSauce()) ? Math.max(0, Math.sin(t * 7)) * (empty ? 3 : 1.5) : 0
  if (!pouring) {
    c.globalAlpha = 0.35
    oval(c, '#000000', b.x + 1, b.y + 12, 8, 2)
    c.globalAlpha = 1
    c.drawImage(art, b.x - 7, Math.round(b.y - 11 - hop))
    return
  }
  // 傾けて注ぐ
  const mx = b.x - 2
  const my = b.y + 17
  c.save()
  c.translate(b.x + 4, b.y + 4)
  c.rotate(Math.PI * 0.82)
  c.drawImage(art, -7, -11)
  c.restore()
  for (let sy = my; sy < y - 2; sy++)
    box(
      c,
      sy % 3 === Math.floor(t * 30) % 3 ? SAUCE_LIGHT[grade] : SAUCE_COLOR[grade],
      mx + Math.round(Math.sin(sy * 0.5 + t * 20) * 0.6),
      sy,
      2,
      1,
    )
  if (Math.random() < 0.5)
    emit(
      P.Drop,
      x + (Math.random() - 0.5) * 8,
      y,
      (Math.random() - 0.5) * 50,
      -30 - Math.random() * 30,
      0.3,
      SAUCE_LIGHT[grade],
    )
}

function drawRing(x: number, y: number, r: number, t: number) {
  const n = Math.max(24, Math.round(r * 3.2))
  c.fillStyle = '#ffe27a'
  for (let i = 0; i < n; i++) {
    if ((i + Math.floor(t * 10)) % 4 > 1) continue
    const a = (i / n) * Math.PI * 2
    c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1)
  }
}

// ---- 焼きロボ ----
/** 持ち場の中心から、つまみ (待機場所) までのずれ。重ねて置いてもつかめるように横へ並べる */
const DOCK: Record<RobotId, number> = { place: -10, flip: 0, grab: 10 }
const drones: Record<RobotId, { x: number; y: number; tx: number; ty: number; busy: number }> = {
  place: { x: 0, y: 0, tx: 0, ty: 0, busy: 0 },
  flip: { x: 0, y: 0, tx: 0, ty: 0, busy: 0 },
  grab: { x: 0, y: 0, tx: 0, ty: 0, busy: 0 },
}
const dock = (id: RobotId): [number, number] => {
  const [x, y] = px(g.bots[id])
  return [x + DOCK[id], y]
}
/** (x, y) にあるロボのつまみ */
export function botAt(x: number, y: number, radius = 5): RobotId | null {
  let nearest: RobotId | null = null
  let distance = Infinity
  for (const { id } of ROBOTS) {
    if (!g.bots[id].speed) continue
    const [dx, dy] = dock(id)
    const d = Math.hypot(x - dx, y - dy)
    if (Math.abs(x - dx) <= radius && Math.abs(y - dy) <= radius && d < distance) {
      nearest = id
      distance = d
    }
  }
  return nearest
}
/** つまみを (x, y) へ動かしたときの、持ち場の中心 (0〜1) */
export function botCenter(id: RobotId, x: number, y: number): [number, number] {
  const k = view.cook
  return [Math.min(1, Math.max(0, (x - DOCK[id] - k.x) / k.w)), Math.min(1, Math.max(0, (y - k.y) / k.h))]
}
/** ロボが仕事をした場所へ飛ばす */
export function botWork(id: RobotId, at: { x: number; y: number }) {
  const d = drones[id]
  ;[d.tx, d.ty] = px(at)
  d.busy = 0.3
}

function drawBots(t: number, dt: number, focus: RobotId | null, show: boolean) {
  const b = view.bed
  for (const { id, color } of ROBOTS) {
    if (!g.bots[id].speed) continue
    const [cx, cy] = px(g.bots[id])
    const [hx, hy] = dock(id)
    const d = drones[id]
    const lit = show || focus === id
    // 持ち場の円 (網からはみ出すぶんは描かない)
    const r = robotReach(id)
    if (r < 500 && g.bots[id].on) {
      c.globalAlpha = lit ? 0.95 : 0.3
      c.fillStyle = color
      const n = Math.max(20, Math.round(r * 2.6))
      for (let i = 0; i < n; i++) {
        if (lit && (i + Math.floor(t * 8)) % 4 > 2) continue
        if (!lit && i % 2) continue
        const a = (i / n) * Math.PI * 2
        const x = Math.round(cx + Math.cos(a) * r)
        const y = Math.round(cy + Math.sin(a) * r)
        if (x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h) c.fillRect(x, y, 1, 1)
      }
      c.globalAlpha = 1
    }
    // 待機場所
    oval(c, '#17131c', hx, hy + 1, 5, 3)
    oval(c, g.bots[id].on ? color : '#5d6677', hx, hy + 1, 4, 2)
    oval(c, '#17131c', hx, hy + 1, 3, 1)
    // 仕事のある場所へ飛んでいき、済んだら戻る
    if ((d.busy -= dt) <= 0 || !g.bots[id].on) [d.tx, d.ty] = [hx, hy]
    const k = Math.min(1, dt * 16)
    d.x += (d.tx - d.x) * k
    d.y += (d.ty - d.y) * k
    const home = Math.hypot(d.x - hx, d.y - hy) < 1.5
    const bob = home ? 0 : 2 + Math.round(Math.sin(t * 12 + hx))
    if (!home) {
      c.globalAlpha = 0.35
      oval(c, '#000000', d.x, d.y + 3, 3, 1)
      c.globalAlpha = 1
    }
    c.globalAlpha = g.bots[id].on ? 1 : 0.5
    c.drawImage(robotArt[id], Math.round(d.x - 4), Math.round(d.y - 5 - bob))
    c.globalAlpha = 1
  }
}

export interface Pointer {
  /** キャンバス上の位置 (ドット単位)。タッチで指が離れているときは null */
  at: [number, number] | null
  down: boolean
  /** 置こうとしている肉。網の上で手が空いているときだけ */
  ghost: number | null
  /** ghost を買えるか */
  afford: boolean
  /** お品書きからつまんで運んでいる肉 */
  carry: number | null
  pour: boolean
  /** 速く動かしていて、うちわの効果が出ているか */
  fan: boolean
  /** つまんでいる (触れている) ロボ */
  bot: RobotId | null
  /** ロボの持ち場をはっきり見せる */
  bots: boolean
}

let coalClock = 0
export function draw(t: number, dt: number, ptr: Pointer) {
  cursor = ptr.at
  stepFx(dt)
  meatSmoke(dt)
  if ((coalClock -= dt) <= 0) {
    coalClock = 0.09
    fanAt = ptr.fan && ptr.at ? [ptr.at[0] - view.bed.x, ptr.at[1] - view.bed.y] : null
    paintCoals(t)
  }
  c.drawImage(table, 0, 0)
  c.drawImage(coalLayer, view.bed.x, view.bed.y)
  c.drawImage(mesh, view.bed.x, view.bed.y)

  // はじめての 1 枚: お品書きから網へ運ぶ様子を見せる
  if (!g.started && !g.meats.length && ptr.carry === null) {
    const u = (t % 2.2) / 1.6
    const [gx, gy] = px({ x: 0.5, y: 0.5 })
    if (u < 1) {
      const e = 1 - (1 - u) ** 3
      const portrait = view.W <= view.H
      const x = gx + ((portrait ? 24 : view.W - 20) - gx) * (1 - e)
      const y = gy + (portrait ? view.H - gy : -30) * (1 - e) - Math.sin(e * Math.PI) * 18
      c.globalAlpha = 0.75
      c.drawImage(meatArt[0].frames[Frame.Raw], Math.round(x - 7), Math.round(y - 5))
      c.drawImage(tongsShut, Math.round(x - 4), Math.round(y))
      c.globalAlpha = 1
    }
    c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6)
    c.drawImage(meatArt[0].glow, Math.round(gx - 8), Math.round(gy - 6.5))
    c.globalAlpha = 1
  }

  const sorted = g.meats.length > 1 ? [...g.meats].sort((a, b) => a.y - b.y) : g.meats
  for (const m of sorted) drawMeat(m, t)

  drawBots(t, dt, ptr.bot, ptr.bots)
  drawStation(t, ptr.pour)

  for (const f of fliers) {
    const u = f.t / f.dur
    let x: number
    let y: number
    if (f.flick) {
      x = f.x + f.vx * f.t
      y = f.y - 150 * f.t + 420 * f.t * f.t
    } else {
      x = f.x + (f.tx - f.x) * u
      y = f.y + (f.ty - f.y) * u - Math.sin(u * Math.PI) * 26
    }
    const s = f.flick ? 1 : 1 - u * 0.45
    const w = Math.max(2, Math.round(f.art.width * s))
    const h = Math.max(
      2,
      Math.round(f.art.height * s * (f.flick ? Math.abs(Math.cos(f.t * 14)) * 0.8 + 0.2 : 1)),
    )
    c.drawImage(f.art, Math.round(x - w / 2), Math.round(y - h / 2), w, h)
  }
  drawParts()
  for (const p of pops) {
    const u = p.t / p.dur
    c.globalAlpha = u > 0.75 ? 0.5 : 1
    const x = Math.max(0, Math.min(view.W - p.art.width, Math.round(p.x - p.art.width / 2)))
    c.drawImage(p.art, x, Math.round(p.y - 14 * (1 - (1 - u) ** 2)))
  }
  c.globalAlpha = 1

  if (ptr.at) {
    const [x, y] = ptr.at
    const onGrill = toCook(x, y) !== null
    if (onGrill && g.lv.R1) drawRing(x, y, tongRadius(), t)
    const held = ptr.carry ?? ptr.ghost
    if (held !== null) {
      const art = meatArt[held].frames[Frame.Raw]
      c.globalAlpha = ptr.carry !== null ? 1 : ptr.afford ? 0.7 : 0.25
      c.drawImage(
        art,
        Math.round(x - art.width / 2),
        Math.round(y - art.height / 2 - (ptr.carry !== null ? 3 : 0)),
      )
      c.globalAlpha = 1
    }
    c.drawImage(
      ptr.down || ptr.carry !== null || ptr.bot !== null ? tongsShut : tongsOpen,
      Math.round(x - 4),
      Math.round(y - 1),
    )
  }
  if (flash > 0) {
    c.globalAlpha = Math.min(1, flash)
    box(c, '#fff8d8', 0, 0, view.W, view.H)
    c.globalAlpha = 1
  }
}
