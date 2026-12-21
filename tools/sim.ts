// バランス確認用の自動プレイ。人の手数を「1 秒あたりの行動回数」で近似する。
//   npm run sim            … いまの価格表でクリアまでの流れを表示
//   npm run sim -- tune    … 想定した購入順と間隔から価格表を逆算して表示
import {
  BRUSH,
  COMBO_CAP,
  COMBO_STEP,
  FILL_TIME,
  LEGEND,
  MEATS,
  ROBOTS,
  SKILLS,
  SKILL_IDS,
  fmt,
} from '../src/data'
import * as G from '../src/game'

const { g } = G
const TUNE = process.argv[2] === 'tune'
const APS = +(process.argv[TUNE ? 3 : 2] ?? 3.5) // 1 秒あたりのクリック数 (人は 2.5〜5 くらい)
const USE_ROBOTS = process.env.ROBOTS !== '0'
const log: string[] = []
const stamp = () => `${Math.floor(g.time / 60)}:${String(Math.floor(g.time % 60)).padStart(2, '0')}`
G.on((e) => {
  if (e.t === 'robot') {
    const b = g.bots[e.id]
    log.push(`${stamp()} ${ROBOTS.find((r) => r.id === e.id)!.name} 速さLv${b.speed} 範囲Lv${b.range}`)
  }
  if (e.t === 'unlock')
    log.push(`${stamp()} 解禁 ${MEATS[e.k].name}  (肉${g.meats.length}枚 ${fmt(G.rate())}/秒)`)
  if (e.t === 'skill')
    log.push(`${stamp()} ${SKILLS[e.id].name} Lv${g.lv[e.id]}  (肉${g.meats.length}枚 ${fmt(G.rate())}/秒)`)
})

const slots: [number, number][] = []
for (let y = 0; y < 19; y++)
  for (let x = 0; x < 21; x++) slots.push([(x + 0.5 + (y % 2) * 0.4) / 21.5, (y + 0.5) / 19])
slots.sort((a, b) => Math.hypot(a[0] - 0.5, a[1] - 0.5) - Math.hypot(b[0] - 0.5, b[1] - 0.5))

let ap = 0
let pour = 0 // 注ぎ終わるまでの残り時間
let think = 0
// トングでなぞる 1 枚あたりの手間。範囲が広いほど軽い
const hoverCost = () => Math.max(0.015, 0.16 * (9 / G.tongRadius()) ** 1.2)

// ---- 価格の逆算 ----
// 想定する購入順。M1〜M6 は肉の解禁、END は伝説の和牛の仕入れ
const ORDER = `L1 U1 M1 R1 D1 L8 L5 R2 L6 U1
  M2 D2 R3 U4 D1 R4 L2 L5 R5
  M3 U1 L7 L8 L6 D4 R3 U6 D2
  M4 D1 L3 L5 U1 R5 U4 U6
  M5 L8 L6 D4 R3 D2 D1 U5 U1 L5
  M6 L4 R5 U6 D4 R3 D1 D7 END`.split(/s+/)
const nice = (n: number) => {
  const e = 10 ** Math.floor(Math.log10(n))
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * e >= n * 0.92)! * e
}
let next = 0
let peak = 0 // これまでに同時に焼いた最大枚数
let due = 8
function tune() {
  if (g.time < due || next >= ORDER.length) return
  const id = ORDER[next]
  if (id === 'END') {
    MEATS[LEGEND].cost = nice(g.kcal * 0.6)
    MEATS[LEGEND].kcal = MEATS[LEGEND].cost * 20
  } else if (id[0] === 'M') {
    const k = +id[1]
    if (k > 1) {
      // 解禁料は手持ちの 6 割。解禁直後に網の 1/4 ほどを買える仕入れ値にして、
      // いまのタレ・肉質・コンボ (上限の 6 割) で 1.5 倍が返る kcal にする
      MEATS[k].unlock = nice(g.kcal * 0.6)
      MEATS[k].cost = nice(MEATS[k].unlock / Math.max(12, peak * 0.4))
      const mult = G.sauceMult() * (1 + 0.2 * g.lv.D1) * (1 + COMBO_CAP[g.lv.L8] * COMBO_STEP * 0.6)
      MEATS[k].kcal = +((MEATS[k].cost * 1.5) / mult).toPrecision(2)
    }
    if (!G.unlockMeat(k)) return
  } else {
    const prev = SKILLS[id].costs[g.lv[id] - 1] ?? 0
    const p = Math.max(30, nice(prev * 1.6), nice(g.kcal * 0.6))
    if (g.kcal < p) return
    SKILLS[id].costs[g.lv[id]] = p
    if (!G.buySkill(id)) throw new Error(`${id} を買えない (前提不足)`)
  }
  next++
  due = g.time + 9 + 0.28 * next
}

function shop() {
  const up = g.unlocked + 1
  if (up < LEGEND && g.kcal >= MEATS[up].unlock) return void G.unlockMeat(up)
  const reserve = G.price(g.sel) * 6
  const cheap = SKILL_IDS.filter((id) => G.skillOpen(id) && G.skillCost(id) !== undefined).sort(
    (a, b) => G.skillCost(a)! - G.skillCost(b)!,
  )[0]
  // ロボの部品も、安いものから買う (ROBOTS=0 で買わない)
  const parts = ROBOTS.flatMap((r) =>
    (['speed', 'range'] as const).map((p) => [r.id, p, G.robotCost(r.id, p)] as const),
  )
    .filter((p) => USE_ROBOTS && p[2] !== undefined)
    .sort((x, y) => x[2]! - y[2]!)[0]
  const skill = cheap ? G.skillCost(cheap)! : Infinity
  if (parts && parts[2]! < skill) {
    if (g.kcal >= parts[2]! + reserve) G.buyRobot(parts[0], parts[1])
  } else if (cheap && g.kcal >= skill + reserve) G.buySkill(cheap)
}

function pick() {
  if (g.lv.D7 && !g.won && !g.meats.some((m) => m.k === LEGEND) && g.kcal >= G.price(LEGEND)) return LEGEND
  for (let k = g.unlocked; k > 0; k--) if (g.kcal >= G.price(k) * 4) return k
  return 0
}

function step(dt: number) {
  peak = Math.max(peak, g.meats.length)
  ap = Math.min(3, ap + APS * dt)
  if (TUNE) tune()
  else if ((think -= dt) <= 0) {
    think = 1
    shop()
  }
  if (pour > 0) {
    pour -= dt
    G.tick(dt, { at: null, speed: 0, pour: pour < FILL_TIME[g.lv.L6] + 0.1 })
    return
  }
  const ready = g.meats.filter(G.isReady).sort((a, b) => G.overdone(b) - G.overdone(a))
  const legendReady = g.meats.some((m) => m.k === LEGEND && G.isReady(m))
  if (g.lv.L1 && (legendReady ? g.stock < 10 : g.stock < 1 && ready.length)) {
    pour = FILL_TIME[g.lv.L6] + 0.6 // 移動ぶん
    return
  }
  for (const m of ready) {
    const flip = m.s === 0 && !g.lv.U5
    const hover = flip ? g.lv.R1 > 0 : g.lv.R2 > 0
    const cost = hover ? hoverCost() : 1
    if (ap < cost) break
    if (G.act(m, hover)) ap -= cost
  }
  for (const m of g.meats.filter(G.isBurnt)) {
    const cost = g.lv.R4 ? hoverCost() : 0.3 // 焦げは押したままなぞって払える
    if (ap < cost) break
    G.act(m, g.lv.R4 > 0)
    ap -= cost
  }
  // 面倒を見きれる枚数まで肉を足す
  const k = pick()
  const perMeat =
    (g.lv.U5 ? 0 : g.lv.R1 ? hoverCost() : 1) + (g.lv.R2 ? hoverCost() : 1) + 0.15 / BRUSH[g.lv.D2]
  const cycle = ((g.lv.U5 ? 1 : 2) * MEATS[k].time) / (1 + 0.15 * g.lv.U1) + 1
  // ロボが面倒を見てくれるぶん (速さと持ち場の広さの小さいほう) も足す
  const rate = (id: 'flip' | 'grab') => (g.bots[id].speed && g.bots[id].on ? G.robotRate(id) : 0)
  const room = (id: 'flip' | 'grab') =>
    G.robotReach(id) > 500 ? 400 : (Math.PI * G.robotReach(id) ** 2) / 150
  const robo = Math.min(
    rate('grab') * cycle * 0.8,
    room('grab'),
    g.lv.U5 ? 999 : Math.min(rate('flip') * cycle * 0.8, room('flip')),
  )
  const target = k === LEGEND ? 999 : Math.min(300, Math.floor((0.75 * APS * cycle) / perMeat + robo))
  // 配膳ロボは選んでいる肉を並べるので、伝説の和牛を置くときは止めておく
  g.bots.place.on = k !== LEGEND
  if (k !== LEGEND) g.sel = k
  while (ap >= 0.15 && g.meats.length < target) {
    const s = slots.find(([x, y]) => !G.meatAt(x, y, k === LEGEND ? 18 : 6))
    if (!s || !G.place(k, s[0], s[1], true, true)) break
    ap -= 0.15
  }
  G.tick(dt, { at: [0.5, 0.5], speed: g.lv.U4 ? 200 : 0, pour: false })
}

g.started = true
if (TUNE) MEATS[LEGEND].cost = Infinity
while (!g.won && g.time < 3600) step(0.1)
console.log(log.join('\n'))
if (TUNE) {
  for (const m of MEATS) console.log(`${m.name}: cost ${m.cost} kcal ${m.kcal} unlock ${m.unlock}`)
  for (const id of SKILL_IDS) console.log(`${id}: [${SKILLS[id].costs.join(', ')}]`)
}
console.log(
  `\nAPS=${APS} → クリア ${stamp()}  累計 ${fmt(g.total)}  回収 ${g.served}  焦げ ${g.burnt}  最高コンボ ${g.best}`,
)
