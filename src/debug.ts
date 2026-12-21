// デバッグモード。F2・URL の ?debug・メニューの「デバッグ」で開く小さな操作盤。
import { LEGEND, MEATS, ROBOTS, SKILLS, SKILL_IDS, fmt } from './data'
import * as G from './game'
import { g } from './game'

const KEY = 'kcal-grill-debug'
/** speed: ゲームの進む速さ (倍) / fps: メインループが書き込む実測値 */
export const dbg = { on: false, speed: 1, fps: 0 }

const maxSkills = () => {
  for (const id of SKILL_IDS) g.lv[id] = SKILLS[id].costs.length
  g.stock = G.capacity()
}
const maxRobots = () => {
  for (const r of ROBOTS)
    Object.assign(g.bots[r.id], { speed: r.speed.length, range: r.range.length + 1, on: true })
}
/** 選んでいる肉を、代金なしで網いっぱいに並べる */
function fill() {
  const k = g.sel === LEGEND ? g.unlocked : g.sel
  for (let y = 0.02; y < 1; y += 9 / G.area.h)
    for (let x = 0.02; x < 1; x += 13 / G.area.w) {
      g.kcal += G.price(k)
      if (!G.place(k, x, y, false, false)) g.kcal -= G.price(k)
    }
}

/** [見出し, [ボタン名, 処理][]][] */
const GROUPS: [string, [string, () => void][]][] = [
  ['速さ', [1, 2, 5, 20].map((n) => [`×${n}`, () => (dbg.speed = n)] as [string, () => void])],
  [
    'kcal',
    [
      ['+1K', () => (g.kcal += 1000)],
      ['×10', () => (g.kcal = Math.max(100, g.kcal * 10))],
      ['×1000', () => (g.kcal = Math.max(1000, g.kcal * 1000))],
      ['0', () => (g.kcal = 0)],
    ],
  ],
  [
    '肉',
    [
      ['次を解禁', () => (g.sel = g.unlocked = Math.min(LEGEND - 1, g.unlocked + 1))],
      ['全部', () => (g.unlocked = LEGEND - 1)],
    ],
  ],
  [
    '強化',
    [
      [
        '買える分',
        () => {
          for (let again = true; again;) {
            again = false
            for (const id of SKILL_IDS) again = G.buySkill(id) || again
          }
        },
      ],
      ['全MAX', maxSkills],
      ['ロボMAX', maxRobots],
    ],
  ],
  [
    '網',
    [
      ['埋める', fill],
      ['食べ頃', () => g.meats.forEach((m) => (m.p = Math.max(m.p, 1)))],
      ['焦がす', () => g.meats.forEach((m) => (m.p = 99))],
      ['片付け', () => (g.meats.length = 0)],
    ],
  ],
  [
    'タレ',
    [
      ['満タン', () => (g.stock = G.capacity())],
      ['空', () => (g.stock = 0)],
    ],
  ],
  [
    'ほか',
    [
      ['焦げない', () => (G.cheat.noBurn = !G.cheat.noBurn)],
      [
        'クリア直前',
        () => {
          maxSkills()
          maxRobots()
          g.unlocked = LEGEND - 1
          g.kcal = Math.max(g.kcal, MEATS[LEGEND].cost * 10)
          g.sel = LEGEND
        },
      ],
    ],
  ],
]

let panel: HTMLElement | undefined
let stats: HTMLElement
const marks: [HTMLElement, () => boolean][] = []

function build() {
  panel = document.createElement('div')
  panel.id = 'debug'
  const head = document.createElement('header')
  head.innerHTML = '<b>DEBUG</b><span></span>'
  stats = head.querySelector('span')!
  const close = document.createElement('button')
  close.textContent = '×'
  close.onclick = () => setDebug(false)
  head.append(close)
  panel.append(head)
  for (const [title, buttons] of GROUPS) {
    const row = document.createElement('div')
    row.innerHTML = `<i>${title}</i>`
    for (const [name, run] of buttons) {
      const b = document.createElement('button')
      b.textContent = name
      b.onclick = () => {
        run()
        g.started = true
        G.save()
        refreshDebug()
      }
      if (title === '速さ') marks.push([b, () => `×${dbg.speed}` === name])
      if (name === '焦げない') marks.push([b, () => G.cheat.noBurn])
      row.append(b)
    }
    panel.append(row)
  }
  document.body.append(panel)
}

export function setDebug(on: boolean) {
  dbg.on = on
  if (!on) {
    dbg.speed = 1
    G.cheat.noBurn = false
  }
  localStorage.setItem(KEY, on ? '1' : '')
  if (on && !panel) build()
  if (panel) panel.hidden = !on
  if (on) Object.assign(window, { G })
  refreshDebug()
}

/** 表示を今の状態に合わせる (HUD と同じ間隔で呼ぶ) */
export function refreshDebug() {
  if (!dbg.on || !panel) return
  const time = `${Math.floor(g.time / 60)}:${String(Math.floor(g.time % 60)).padStart(2, '0')}`
  stats.textContent = `${dbg.fps}fps 肉${g.meats.length} ${time} 計${fmt(g.total)}`
  for (const [b, lit] of marks) b.classList.toggle('lit', lit())
}

export function initDebug() {
  addEventListener('keydown', (e) => {
    if (e.key !== 'F2') return
    e.preventDefault()
    setDebug(!dbg.on)
  })
  if (new URLSearchParams(location.search).has('debug') || localStorage.getItem(KEY)) setDebug(true)
}
