import '@fontsource/dotgothic16'
import './style.css'
import { applyVolume, audioLoaded, audioPaused, opt, sizzleLevel, sound, unlockAudio } from './audio'
import { COMBO_CAP, COMBO_STEP, LEGEND, MEATS, ROBOTS, ROBOT_RATE, SKILLS, SKILL_IDS, fmt } from './data'
import type { RobotId } from './data'
import { dbg, initDebug, refreshDebug, setDebug } from './debug'
import * as G from './game'
import { g } from './game'
import { botAt, botCenter, botWork, cv, draw, fx, layout, toCook, view } from './render'
import { iconUrl, meatUrl, robotUrl } from './sprites'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const side = $('side')
const tree = $<HTMLDialogElement>('tree')
const menu = $<HTMLDialogElement>('menu')
const result = $<HTMLDialogElement>('result')
const carryImg = $<HTMLImageElement>('carry')
const tip = $('tip')
const setText = (el: HTMLElement, v: string) => {
  if (el.textContent !== v) el.textContent = v
}

// ---- レイアウト ----
const portrait = () => matchMedia('(max-aspect-ratio: 1/1)').matches
function resize() {
  const S = Math.max(2, Math.min(Math.round(innerHeight / 270), Math.floor(innerWidth / 200)))
  const f = S <= 3 ? 16 : S === 4 ? 24 : S <= 6 ? 32 : 48
  document.documentElement.style.setProperty('--s', S + 'px')
  document.documentElement.style.setProperty('--f', f + 'px')
  const box = side.getBoundingClientRect()
  layout(S, portrait() ? box.height : box.width, portrait())
  if (tree.open) centerTree()
}

// ---- ポインター ----
const ptr = { x: 0, y: 0, on: false, down: false, speed: 0, touch: false, moved: 0 }
/** お品書きからつまんで運んでいる肉 */
let carry: number | null = null
// スクロール中に仕入れや解禁をしないよう、タッチはタップとドラッグを区別する。
let press: { k: number; x: number; y: number; timer: number; preview: boolean } | null = null
/** 押したままなぞって肉を並べている */
let painting = false
/** 持ち場を動かしているロボ / カードに触れて目立たせているロボ */
let dragBot: RobotId | null = null
let focusBot: RobotId | null = null

function locate(e: PointerEvent) {
  const x = e.clientX / view.S
  const y = e.clientY / view.S
  const now = performance.now()
  const speed = (Math.hypot(x - ptr.x, y - ptr.y) / Math.max(4, now - ptr.moved)) * 1000
  Object.assign(ptr, {
    x,
    y,
    moved: now,
    touch: e.pointerType !== 'mouse',
    speed: ptr.speed * 0.7 + speed * 0.3,
  })
  if (carry !== null) {
    carryImg.style.left = e.clientX + 'px'
    carryImg.style.top = e.clientY + 'px'
  }
}
const overBottle = () =>
  g.lv.L1 > 0 &&
  Math.abs(ptr.x - view.bottle.x) < 12 &&
  ptr.y > view.bottle.y - 15 &&
  ptr.y < view.bottle.y + 15

function endCarry() {
  if (press) {
    clearTimeout(press.timer)
    tip.hidden = true
    press = null
  }
  carry = null
  carryImg.hidden = true
  document.body.style.cursor = ''
}

cv.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return
  unlockAudio()
  locate(e)
  ptr.on = ptr.down = true
  if ((dragBot = botAt(ptr.x, ptr.y, ptr.touch && tab === 'bots' ? 10 : 5))) return void sound('pickup', 1.2)
  const at = toCook(ptr.x, ptr.y)
  if (!at || overBottle()) return
  const m = G.meatAt(at[0], at[1], ptr.touch ? 5 : 2)
  if (m) G.act(m, false)
  else {
    painting = true
    G.place(g.sel, at[0], at[1], true, true)
  }
})
addEventListener('pointermove', (e) => {
  if (!e.isPrimary) return
  if (press) {
    const dx = Math.abs(e.clientX - press.x)
    const dy = Math.abs(e.clientY - press.y)
    if (Math.max(dx, dy) > 9) {
      const k = press.k
      endCarry()
      if ((portrait() ? dy > dx : dx > dy) && G.hasMeat(k)) pickUp(k)
    }
  }
  locate(e)
  ptr.on = e.target === cv && (!ptr.touch || ptr.down)
  if (!ptr.down || carry !== null) return
  if (dragBot) {
    // ほかのロボの持ち場に近づけたら、ぴったり重ねる
    let [x, y] = botCenter(dragBot, ptr.x, ptr.y)
    for (const { id } of ROBOTS) {
      const o = g.bots[id]
      if (id !== dragBot && o.speed && Math.hypot((o.x - x) * view.cook.w, (o.y - y) * view.cook.h) < 5)
        [x, y] = [o.x, o.y]
    }
    Object.assign(g.bots[dragBot], { x, y })
    return
  }
  const at = toCook(ptr.x, ptr.y)
  if (!at) return
  if (painting) G.place(g.sel, at[0], at[1], false, true)
  else {
    // 押したままなぞると、焦げだけは払い落とせる
    const m = G.meatAt(at[0], at[1], 2)
    if (m && G.isBurnt(m)) G.act(m, false)
  }
})
addEventListener('pointerup', (e) => {
  if (!e.isPrimary) return
  // タッチを離したタイミングで初めて音声再生が許可されるブラウザにも対応
  if (e.pointerType === 'touch' && (ptr.down || press || carry !== null)) unlockAudio()
  locate(e)
  if (press) {
    const { k, preview } = press
    endCarry()
    if (!preview && rows[k].row.contains(document.elementFromPoint(e.clientX, e.clientY))) {
      if (G.hasMeat(k)) {
        g.sel = k
        sound('pickup')
        refreshShop()
      } else unlock(k)
    }
  }
  if (carry !== null) {
    const at = document.elementFromPoint(e.clientX, e.clientY) === cv ? toCook(ptr.x, ptr.y) : null
    if (at) G.place(carry, at[0], at[1], true, true)
    endCarry()
  }
  ptr.down = painting = false
  if (dragBot) G.save()
  dragBot = null
  if (ptr.touch) ptr.on = false
})
function cancelInput() {
  ptr.down = painting = ptr.on = false
  dragBot = null
  endCarry()
}
addEventListener('pointercancel', (e) => e.isPrimary && cancelInput())
document.documentElement.addEventListener('pointerleave', () => (ptr.on = false))
addEventListener('blur', cancelInput)
addEventListener('contextmenu', (e) => {
  if (e.target !== saveText) e.preventDefault()
})
addEventListener('dragstart', (e) => e.preventDefault())

// ---- お品書き ----
const shop = $('shop')
function pickUp(k: number) {
  g.sel = carry = k
  carryImg.src = meatUrl[k]
  carryImg.style.width = (k === LEGEND ? 28 : 16) * view.S + 'px'
  carryImg.hidden = false
  document.body.style.cursor = 'grabbing'
  sound('pickup', 0.9 + Math.random() * 0.3)
  refreshShop()
}
function unlock(k: number) {
  if (k === g.unlocked + 1 && k < LEGEND && !G.unlockMeat(k)) nope(rows[k].row)
}
const rows = MEATS.map((_, k) => {
  const row = document.createElement('button')
  row.className = 'row'
  row.innerHTML = `<span class="pic"><img alt=""></span><span><span class="nm"></span><span class="pr"></span></span><kbd>${k + 1}</kbd>`
  row.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return
    unlockAudio()
    if (e.pointerType !== 'mouse') {
      const timer = window.setTimeout(() => {
        if (!press) return
        press.preview = true
        showTip(k)
      }, 450)
      press = { k, x: e.clientX, y: e.clientY, timer, preview: false }
      return
    }
    if (G.hasMeat(k)) {
      pickUp(k)
      locate(e)
    } else unlock(k)
  })
  row.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && showTip(k))
  row.addEventListener('pointerleave', () => tipFor === k && (tip.hidden = true))
  row.addEventListener('focus', () => row.matches(':focus-visible') && showTip(k))
  row.addEventListener('blur', () => tipFor === k && (tip.hidden = true))
  shop.append(row)
  return {
    row,
    img: row.querySelector('img')!,
    nm: row.querySelector<HTMLElement>('.nm')!,
    pr: row.querySelector<HTMLElement>('.pr')!,
    sig: '',
  }
})

function nope(el: HTMLElement) {
  sound('error_nope')
  el.classList.remove('shake')
  void el.offsetWidth
  el.classList.add('shake')
}

function refreshShop() {
  rows.forEach((r, k) => {
    const open = G.hasMeat(k)
    const next = !open && k === g.unlocked + 1 && k < LEGEND
    const cost = open ? G.price(k) : MEATS[k].unlock
    const poor = g.kcal < cost
    const sig = `${open}${next}${cost}${poor}${g.sel === k}`
    if (sig === r.sig) return
    r.sig = sig
    r.row.className =
      'row' +
      (open
        ? (cost ? '' : ' free') + (g.sel === k ? ' sel' : '') + (poor ? ' poor' : '')
        : next
          ? ' locked' + (poor ? ' poor' : ' can')
          : ' hidden') +
      (k === LEGEND ? ' legend' : '')
    r.img.src = next ? iconUrl.lock : meatUrl[k]
    setText(r.nm, open || next ? MEATS[k].name : '？？？')
    setText(r.pr, open ? (cost ? fmt(cost) : '無料') : next ? `解禁 ${fmt(cost)}` : '　')
  })
}

let tipFor = -1
function showTip(k: number) {
  const open = G.hasMeat(k)
  if (!open && k !== g.unlocked + 1) {
    tip.hidden = true
    return
  }
  tipFor = k
  if (!open && k === LEGEND) {
    const s = SKILLS.D7
    const cost = G.skillCost('D7')!
    const reqs = (s.req ?? [])
      .map(([r, n]) => {
        const ok = g.lv[r] >= n
        const label = SKILLS[r].name + (n > 1 ? ` Lv${n}` : '')
        return `<dt>${label}</dt><dd class="${ok ? 'ok' : 'bad'}">${ok ? '済' : '未'}</dd>`
      })
      .join('')
    tip.innerHTML =
      `<b>？？？</b><p>強化「${s.name}」の購入で解禁</p><dl>` +
      reqs +
      `<dt>解禁</dt><dd class="${g.kcal >= cost ? 'ok' : 'bad'}">${fmt(cost)}</dd></dl>`
  } else {
    const def = MEATS[k]
    const dipped = g.lv.L1 > 0 && k !== LEGEND
    const lo = G.baseKcal(k) * (dipped ? G.sauceMult() : 1)
    const hi = k === LEGEND ? lo : lo * (1 + COMBO_CAP[g.lv.L8] * COMBO_STEP)
    const gain = hi > lo ? `+${fmt(lo)}〜${fmt(hi)}` : `+${fmt(lo)}`
    tip.innerHTML =
      `<b>${def.name}</b><p>${def.note}</p><dl>` +
      (open ? '' : `<dt>解禁</dt><dd>${fmt(def.unlock)}</dd>`) +
      `<dt>仕入れ</dt><dd>${G.price(k) ? fmt(G.price(k)) : '無料'}</dd>` +
      `<dt>回収</dt><dd class="${hi >= G.price(k) ? 'ok' : 'bad'}">${gain}</dd>` +
      `<dt>焼き時間</dt><dd>${def.time.toFixed(1)}秒${g.lv.U5 ? '' : ' ×両面'}</dd></dl>`
  }
  const box = rows[k].row.getBoundingClientRect()
  tip.hidden = false
  if (portrait()) {
    const x = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, box.left + (box.width - tip.offsetWidth) / 2))
    tip.style.left = x + 'px'
    tip.style.top = Math.max(8, side.getBoundingClientRect().top - tip.offsetHeight - 8) + 'px'
    return
  }
  const halfH = tip.offsetHeight / 2 + view.S * 4
  tip.style.left = box.left - view.S * 4 + 'px'
  tip.style.top = Math.max(halfH, Math.min(innerHeight - halfH, box.top + box.height / 2)) + 'px'
}

// ---- 焼きロボ ----
const botsEl = $('bots')
const tabs = [...document.querySelectorAll<HTMLElement>('#tabs button')]
let tab = 'shop'
function setTab(name: string) {
  tab = name
  shop.hidden = name !== 'shop'
  botsEl.hidden = name !== 'bots'
  tabs.forEach((b) => b.classList.toggle('on', b.dataset.tab === name))
  tip.hidden = true
}
tabs.forEach(
  (b) =>
    (b.onclick = () => {
      unlockAudio()
      setTab(b.dataset.tab!)
      sound('pickup', 0.8)
    }),
)

const cards = ROBOTS.map((def) => {
  const card = document.createElement('div')
  card.className = 'bot'
  card.style.setProperty('--c', def.color)
  card.innerHTML =
    `<div class="head"><img alt="" src="${robotUrl[def.id]}"><b>${def.name}</b><button class="tog"></button></div>` +
    `<p>${def.desc}</p><button class="up"><span></span><b></b></button><button class="up"><span></span><b></b></button>`
  const [tog, speed, range] = [...card.querySelectorAll('button')]
  tog.onclick = () => {
    g.bots[def.id].on = !g.bots[def.id].on
    G.save()
    sound('pickup')
    refreshBots()
  }
  for (const [btn, part] of [
    [speed, 'speed'],
    [range, 'range'],
  ] as const)
    btn.onclick = () => {
      unlockAudio()
      if (!G.buyRobot(def.id, part)) nope(btn)
      refreshBots()
    }
  card.addEventListener('pointerenter', () => (focusBot = def.id))
  card.addEventListener('pointerleave', () => (focusBot = null))
  botsEl.append(card)
  return { def, card, tog, speed, range, sig: '' }
})
botsEl.insertAdjacentHTML('beforeend', '<p class="hint">網の上の丸い印をドラッグして持ち場を決める</p>')

function refreshBots() {
  let can = false
  for (const c of cards) {
    const id = c.def.id
    const b = g.bots[id]
    const costs = [G.robotCost(id, 'speed'), G.robotCost(id, 'range')]
    can ||= G.canBuyRobot(id, 'speed') || G.canBuyRobot(id, 'range')
    const sig = `${b.speed}${b.range}${b.on}${costs.map((n) => g.kcal >= (n ?? Infinity))}`
    if (sig === c.sig) continue
    c.sig = sig
    c.card.classList.toggle('owned', b.speed > 0)
    c.tog.hidden = c.range.hidden = !b.speed
    c.tog.classList.toggle('off', !b.on)
    setText(c.tog, b.on ? 'ON' : 'OFF')
    const labels = [
      b.speed ? `速さ ${ROBOT_RATE[b.speed]}枚/秒` : '買う',
      G.robotReach(id) > 500 ? '範囲 全面' : `範囲 Lv${b.range}`,
    ]
    ;[c.speed, c.range].forEach((btn, i) => {
      setText(btn.querySelector('span')!, labels[i])
      setText(btn.querySelector('b')!, costs[i] === undefined ? 'MAX' : fmt(costs[i]))
      btn.classList.toggle('poor', costs[i] !== undefined && g.kcal < costs[i])
      btn.classList.toggle('max', costs[i] === undefined)
    })
  }
  tabs[1].classList.toggle('ready', can && tab !== 'bots')
}

// ---- 強化ツリー ----
const nodes = $('nodes')
const info = $('info')
let cur = 'L1'
const P = (n: number) => `calc(var(--p) * ${n})`

function buildTree() {
  nodes.replaceChildren()
  for (const id of SKILL_IDS) {
    const s = SKILLS[id]
    const from = SKILLS[s.from] ?? { x: 0, y: 0 }
    const line = document.createElement('i')
    line.dataset.id = id
    Object.assign(line.style, {
      left: P(Math.min(s.x, from.x)),
      top: P(Math.min(s.y, from.y)),
      width: `calc(${P(Math.abs(s.x - from.x))} + var(--s))`,
      height: `calc(${P(Math.abs(s.y - from.y))} + var(--s))`,
      margin: 'calc(var(--s) * -0.5)',
    })
    nodes.append(line)
  }
  const root = document.createElement('div')
  root.className = 'node root box'
  root.innerHTML = `<img alt="" src="${iconUrl.root}">`
  root.style.display = 'grid'
  root.style.placeItems = 'center'
  nodes.append(root)
  for (const id of SKILL_IDS) {
    const s = SKILLS[id]
    const btn = document.createElement('button')
    btn.dataset.id = id
    btn.innerHTML = `<img alt="" src="${iconUrl[s.icon]}"><small></small>`
    btn.style.left = P(s.x)
    btn.style.top = P(s.y)
    btn.setAttribute('aria-label', s.name)
    btn.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && select(id))
    btn.addEventListener('focus', () => btn.matches(':focus-visible') && select(id))
    btn.addEventListener('click', (e) => {
      select(id)
      // タッチでは説明を読んでから価格ボタンで購入する
      if ((e as PointerEvent).pointerType === 'mouse' || e.detail === 0) purchase(id)
    })
    nodes.append(btn)
  }
}

function centerTree() {
  const map = $('map')
  map.scrollLeft = (map.scrollWidth - map.clientWidth) / 2
  map.scrollTop = (map.scrollHeight - map.clientHeight) / 2
  nodes.querySelector('.cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function purchase(id: string) {
  if (G.buySkill(id)) refreshTree()
  else if (G.skillCost(id) !== undefined) nope(nodes.querySelector<HTMLElement>(`button[data-id=${id}]`)!)
}

function select(id: string) {
  cur = id
  refreshTree()
}

function refreshTree() {
  setText($('treeKcal'), `${fmt(g.kcal)} kcal`)
  for (const id of SKILL_IDS) {
    const s = SKILLS[id]
    const btn = nodes.querySelector<HTMLElement>(`button[data-id=${id}]`)!
    const lv = g.lv[id]
    const max = lv >= s.costs.length
    const open = G.skillOpen(id)
    btn.className =
      'node' +
      (lv ? ' own' : '') +
      (max ? ' max' : G.canBuySkill(id) ? ' can' : '') +
      (open ? '' : ' shut') +
      (cur === id ? ' cur' : '')
    setText(btn.querySelector('small')!, max ? 'MAX' : open ? `${lv}/${s.costs.length}` : '')
    nodes.querySelector<HTMLElement>(`i[data-id=${id}]`)!.className = lv ? 'on' : ''
  }
  const s = SKILLS[cur]
  const cost = G.skillCost(cur)
  const open = G.skillOpen(cur)
  const need = [
    ...(s.req ?? [])
      .filter(([r, n]) => g.lv[r] < n)
      .map(([r, n]) => SKILLS[r].name + (n > 1 ? ` Lv${n}` : '')),
    ...(s.meat !== undefined && g.unlocked < s.meat ? [`${MEATS[s.meat].name}の解禁`] : []),
  ]
  info.innerHTML =
    `<img alt="" src="${iconUrl[s.icon]}"><h3>${s.name}</h3>` +
    `<div class="lv">Lv ${g.lv[cur]} / ${s.costs.length}</div><p>${s.desc}</p>` +
    (need.length ? `<div class="need">必要: ${need.join('・')}</div>` : '') +
    `<button class="primary" ${G.canBuySkill(cur) ? '' : 'disabled'}>${cost === undefined ? 'MAX' : open ? `${fmt(cost)} kcal` : '未解放'}</button>`
  info.querySelector('button')!.onclick = () => purchase(cur)
}

function toggleTree() {
  if (menu.open || result.open) return
  if (tree.open) return tree.close()
  unlockAudio()
  tip.hidden = true
  cur = SKILL_IDS.find(G.canBuySkill) ?? cur
  tree.showModal()
  refreshTree()
  centerTree()
  sound('pickup', 0.8)
}
$('treeBtn').onclick = toggleTree
$('treeBtn').querySelector('img')!.src = iconUrl.tree
document
  .querySelectorAll<HTMLElement>('[data-close]')
  .forEach((b) => (b.onclick = () => b.closest('dialog')!.close()))

// ---- メニュー ----
const muteBtn = $('muteBtn')
const muteLabel = $('muteLabel')
function setMute(mute: boolean) {
  opt.mute = mute
  muteBtn.classList.toggle('off', mute)
  setText(muteLabel, mute ? 'OFF' : 'ON')
  applyVolume()
}
muteBtn.onclick = () => {
  unlockAudio()
  setMute(!opt.mute)
}
setMute(opt.mute)
const sfxVol = $<HTMLInputElement>('sfxVol')
const bgmVol = $<HTMLInputElement>('bgmVol')
sfxVol.value = String(opt.sfx)
bgmVol.value = String(opt.bgm)
sfxVol.oninput = bgmVol.oninput = () => {
  opt.sfx = +sfxVol.value
  opt.bgm = +bgmVol.value
  applyVolume()
}
sfxVol.onchange = () => sound('coin')

const saveText = $<HTMLTextAreaElement>('saveText')
const saveMsg = $('saveMsg')
const saveLoadBtn = $('saveLoadBtn')
let msgTimer = 0
function showSaveMsg(text: string, err = false) {
  clearTimeout(msgTimer)
  saveMsg.textContent = text
  saveMsg.classList.toggle('err', err)
  saveMsg.hidden = false
  msgTimer = window.setTimeout(() => (saveMsg.hidden = true), 3500)
}
function openMenu() {
  unlockAudio()
  endCarry()
  ptr.down = painting = false
  dragBot = null
  tip.hidden = true
  if (!resetting) G.save()
  saveText.value = ''
  saveMsg.hidden = true
  menu.showModal()
  menu.scrollTop = 0
  sound('pickup', 0.8)
}
$('menuBtn').onclick = openMenu
$('saveCopyBtn').onclick = async () => {
  unlockAudio()
  if (!resetting) G.save()
  const code = G.exportSave()
  saveText.value = code
  saveText.focus()
  saveText.select()
  saveText.scrollTop = 0
  let copied = false
  try {
    await navigator.clipboard.writeText(code)
    copied = true
  } catch {
    try {
      copied = document.execCommand('copy')
    } catch {
      copied = false
    }
  }
  sound('coin')
  showSaveMsg(copied ? 'セーブ文字列をコピーしました' : '選択したセーブ文字列をコピーしてください')
}
saveLoadBtn.onclick = () => {
  unlockAudio()
  const raw = saveText.value.trim()
  if (!raw) {
    nope(saveLoadBtn)
    showSaveMsg('セーブ文字列を貼り付けてください', true)
    return
  }
  if (!G.importSave(raw)) {
    nope(saveLoadBtn)
    showSaveMsg('無効なセーブ文字列です', true)
    return
  }
  fx.clear()
  endCarry()
  ptr.down = painting = false
  dragBot = null
  sizzleLevel(0)
  if (!G.hasMeat(g.sel)) g.sel = 0
  saveText.value = ''
  hud()
  draw(t, 0, {
    at: null,
    down: false,
    ghost: null,
    afford: g.kcal >= G.price(g.sel),
    carry: null,
    pour: false,
    fan: false,
    bot: null,
    bots: tab === 'bots',
  })
  sound('upgrade')
  showSaveMsg('ロードしました！')
}

function shareUrl() {
  const time = `${Math.floor(g.time / 60)}分${String(Math.floor(g.time % 60)).padStart(2, '0')}秒`
  const text = g.won
    ? `伝説の黄金A5和牛を焼き上げた！（${time} / 計${fmt(g.total)} kcal / ${g.served.toLocaleString()}枚）`
    : g.served > 0
      ? `計${fmt(g.total)} kcal 焼き上げ中！（${g.served.toLocaleString()}枚${g.best > 0 ? `・最高${g.best}コンボ` : ''}・${MEATS[g.unlocked].name}まで解禁）`
      : '焼肉インクリメンタル「KCAL GRILL」をプレイ中！'
  const params = new URLSearchParams({ text, hashtags: 'KCALGRILL' })
  if (
    location.protocol.startsWith('http') &&
    location.hostname !== 'localhost' &&
    location.hostname !== '127.0.0.1'
  ) {
    params.set('url', location.href)
  }
  return `https://x.com/intent/tweet?${params.toString()}`
}
function shareOnX() {
  unlockAudio()
  sound('pickup', 1.1)
  window.open(shareUrl(), '_blank', 'noopener,noreferrer')
}
$('shareBtn').onclick = shareOnX

let resetting = false
function restart() {
  if (!confirm('記録を消して、はじめから焼きますか？')) return
  resetting = true
  G.wipe()
  location.reload()
}
$('resetBtn').onclick = restart

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (e.repeat) return
    if (menu.open) {
      e.preventDefault()
      menu.close()
    } else if (!tree.open && !result.open) {
      e.preventDefault()
      openMenu()
    }
    return
  }
  if (menu.open || result.open) return
  if (e.code === 'Space' || e.key === 'Tab') {
    e.preventDefault()
    if (!e.repeat) toggleTree()
  } else if (tree.open) return
  else if (e.key >= '1' && e.key <= '8' && G.hasMeat(+e.key - 1)) {
    g.sel = +e.key - 1
    sound('pickup')
    refreshShop()
  } else if (e.key === 'm' || e.key === 'M') setMute(!opt.mute)
})

// ---- 出来事 → 音と演出 ----
const wallet = $('wallet')
const money = $('money')
/** kcal の数字を跳ねさせる終了時刻 */
let bumpUntil = 0
// 回収音はソ・ラ・ド・レの中で上げ、長いコンボでも完全5度までに収める。
const collectSteps = [0, 2, 5, 7]
function collectPitch() {
  const step = Math.min(2, Math.floor(g.combo / 5)) + Math.floor(Math.random() * 2)
  return 2 ** (collectSteps[step] / 12)
}
G.on((e) => {
  switch (e.t) {
    case 'place':
      fx.place(e.m)
      sound('drop_sizzle', 0.85 + Math.random() * 0.2, e.auto ? 0.5 : 1)
      if (e.paid && !e.auto) sound('shop_buy', 1, 0.5)
      break
    case 'deny':
      if (e.why === 'raw') sound('error_nope', 1.3, 0.45)
      else {
        sound('error_nope')
        const at =
          e.why === 'sauce'
            ? [view.bottle.x, view.bottle.y - 14]
            : [view.cook.x + e.x * view.cook.w, view.cook.y + e.y * view.cook.h]
        fx.nope(at[0], at[1])
        if (e.why === 'kcal') nope(wallet)
      }
      break
    case 'ready':
      fx.ready(e.m)
      break
    case 'flip':
      sound('flip', 0.9 + Math.random() * 0.3, e.by === 'robot' ? 0.45 : 1)
      if (e.by !== 'robot') sound('sizzle', 0.85 + Math.random() * 0.2, 0.6)
      break
    case 'collect':
      fx.collect(e.m, e.value, e.crit, e.dipped)
      bumpUntil = performance.now() + 90
      sound(e.by === 'click' ? 'coin' : 'hover_collect', collectPitch(), e.by === 'robot' ? 0.5 : 1)
      if (e.dipped) sound('splash', 0.9 + Math.random() * 0.2, e.by === 'robot' ? 0.5 : 1)
      if (e.crit) sound('sauce_bonus', 1, 0.7)
      break
    case 'flick':
      fx.flick(e.m)
      sound('burn', 0.85 + Math.random() * 0.3, e.by === 'robot' ? 0.5 : 1)
      break
    case 'work':
      botWork(e.id, e)
      break
    case 'robot':
      sound('upgrade', 1, 0.8)
      break
    case 'fire':
      fx.fire(e.m)
      sound('fire')
      break
    case 'bonus':
      fx.sparkle(view.dish.x, view.dish.y, 24)
      sound('sauce_bonus')
      break
    case 'combo':
      sound('combo_jackpot', 1, e.n >= 50 ? 1 : 0.7)
      break
    case 'unlock':
      sound('upgrade')
      break
    case 'skill':
      sound('upgrade')
      if (/^L[1-4]$/.test(e.id)) {
        fx.sparkle(view.dish.x, view.dish.y, 16, '#fff3dc')
      }
      break
    case 'win':
      fx.win()
      sound('win')
      setTimeout(showResult, 1800)
      break
  }
})

function showResult() {
  const time = `${Math.floor(g.time / 60)}分${String(Math.floor(g.time % 60)).padStart(2, '0')}秒`
  result.innerHTML =
    `<img alt="" src="${meatUrl[LEGEND]}"><h2>伝説の黄金A5和牛、焼き上がり！</h2><dl>` +
    `<dt>クリアタイム</dt><dd>${time}</dd><dt>食べたカロリー</dt><dd>${fmt(g.total)} kcal</dd>` +
    `<dt>焼いた肉</dt><dd>${g.served.toLocaleString()} 枚</dd><dt>焦がした肉</dt><dd>${g.burnt.toLocaleString()} 枚</dd>` +
    `<dt>最高コンボ</dt><dd>${g.best}</dd><dt>タレの継ぎ足し</dt><dd>${g.fills} 回</dd></dl>` +
    `<div class="actions"><button id="again">はじめから</button><button id="shareResult" class="share"><svg viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="M0 1h3v1H0zM1 2h3v1H1zM2 3h3v1H2zM3 4h3v1H3zM4 5h4v2H4zM6 7h3v1H6zM7 8h3v1H7zM8 9h3v1H8zM9 10h3v1H9zM10 1h2v1h-2zM9 2h2v1H9zM8 3h2v1H8zM7 4h2v1H7zM3 7h2v1H3zM2 8h2v1H2zM1 9h2v1H1zM0 10h2v1H0z"/></svg><span>Xでシェア</span></button><button class="primary" id="endless">このまま焼く</button></div>`
  result.showModal()
  $('again').onclick = restart
  $('shareResult').onclick = shareOnX
  $('endless').onclick = () => result.close()
  result.onclose = () => {
    g.endless = true
    G.save()
  }
}

// ---- HUD ----
function hud() {
  setText($('kcal'), fmt(g.kcal))
  const r = G.rate()
  let rate = r >= 1 ? `+${fmt(r)} / 秒` : ''
  if (matchMedia('(pointer: coarse)').matches) {
    if (g.lv.L1 && g.stock < 1) rate = 'ボトル長押し'
    else if (!g.served) {
      if (!g.meats.length) rate = '網をタップして置く'
      else if (g.meats.every(G.isBurnt)) rate = '焦げをタップ'
      else rate = g.meats.some((m) => m.s === 1) ? '光ったら回収' : '光ったら裏返す'
    }
  }
  setText($('rate'), rate)
  const combo = $('combo')
  combo.hidden = !g.combo
  wallet.classList.toggle('activeCombo', !!g.combo)
  if (g.combo) {
    setText($('comboN'), `${g.combo} コンボ`)
    setText($('comboX'), `×${G.comboMult().toFixed(2)}`)
    $('comboBar').style.width = `${Math.max(0, (g.comboT / 6) * 100)}%`
  }
  const buyable = SKILL_IDS.filter(G.canBuySkill).length
  setText($('badge'), buyable ? String(buyable) : '')
  $('treeBtn').classList.toggle('ready', buyable > 0)
  refreshShop()
  refreshBots()
  refreshDebug()
  if (!tip.hidden) showTip(tipFor)
}

// ---- メインループ ----
let last = performance.now()
let t = 0
let hudAt = 0
let wasPaused = false
let frames = 0
let fpsAt = 0
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  const paused = tree.open || menu.open || result.open || document.hidden
  if (paused !== wasPaused && (wasPaused = paused)) sizzleLevel(0)
  if (!paused) {
    t += dt
    if (now - ptr.moved > 80) ptr.speed *= 0.8
    const at = ptr.on ? toCook(ptr.x, ptr.y) : null
    const free = carry === null && !painting && dragBot === null
    const bot = dragBot ?? (ptr.on && free ? botAt(ptr.x, ptr.y) : null)
    const pour = ptr.on && free && overBottle() && (!ptr.touch || ptr.down)
    // タッチは肉を並べている間も、指を止めた位置でホバー強化を効かせる。
    if (at && (free || (ptr.touch && painting))) G.sweep(at[0], at[1])
    const fan = g.lv.U4 > 0 && at !== null && ptr.speed > 50
    // デバッグの早送りは、同じ 1 コマを何度も進める
    for (let i = 0; i < dbg.speed; i++) G.tick(dt, { at, speed: ptr.speed, pour })
    if (pour && g.stock < G.capacity()) sound('pour', 0.95 + Math.random() * 0.2)
    if (fan && ptr.speed > 240) sound('fan_whoosh', 1, Math.min(1, ptr.speed / 700))
    const hovering = at && free && !bot && !ptr.touch && !pour && !G.meatAt(at[0], at[1], 1)
    draw(t, dt, {
      at: ptr.on ? [ptr.x, ptr.y] : null,
      down: ptr.down,
      ghost: hovering ? g.sel : null,
      afford: g.kcal >= G.price(g.sel),
      carry,
      pour,
      fan,
      bot: bot ?? focusBot,
      bots: tab === 'bots',
    })
    money.classList.toggle('bump', now < bumpUntil)
    frames++
    if (now > fpsAt) {
      dbg.fps = frames
      frames = 0
      fpsAt = now + 1000
    }
    if (now > hudAt) {
      hudAt = now + 100
      hud()
      sizzleLevel(Math.min(1, Math.sqrt(g.meats.filter((m) => !G.isBurnt(m)).length / 80)))
    }
  }
  requestAnimationFrame(frame)
}

setInterval(() => !resetting && G.save(), 5000)
addEventListener('pagehide', () => !resetting && G.save())
addEventListener('resize', resize)
document.addEventListener('visibilitychange', () => {
  audioPaused(document.hidden)
  if (document.hidden && !resetting) G.save()
})
if (!G.hasMeat(g.sel)) g.sel = 0
buildTree()
if (import.meta.env.DEV) {
  $('debugBtn').hidden = $('debugKey').hidden = false
  $('debugBtn').onclick = () => {
    setDebug(!dbg.on)
    menu.close()
  }
  initDebug()
}
hud()
document.fonts.ready.then(resize)
resize()
requestAnimationFrame(frame)
if (g.won && !g.endless) showResult()
if (import.meta.env.DEV) Object.assign(window, { G, view, audioLoaded })
