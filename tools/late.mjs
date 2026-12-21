// 開発用: 終盤の状態を作って、なぞり回収・ツリー・クリア演出を撮る
import { chromium } from 'playwright-core'
const dir = process.argv[2] ?? '.'
const [w, h] = (process.argv[3] ?? '1366x768').split('x').map(Number)
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: w, height: h } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`))
await p.goto(process.env.URL ?? 'http://127.0.0.1:5183')
await p.evaluate(() => localStorage.clear())
await p.reload()
await p.waitForTimeout(600)
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => [(view.cook.x + x * view.cook.w) * view.S, (view.cook.y + y * view.cook.h) * view.S],
    [x, y],
  )
const shot = (name) => p.screenshot({ path: `${dir}/${name}.png` })
await p.mouse.click(...(await at(0.5, 0.5))) // 音を有効にする
await p.evaluate(() => {
  const { g } = G
  Object.assign(g.lv, {
    L1: 1,
    L2: 1,
    L3: 1,
    L5: 3,
    L6: 2,
    L7: 1,
    L8: 3,
    R1: 1,
    R2: 1,
    R3: 3,
    R4: 1,
    R5: 2,
    U1: 4,
    U4: 2,
    U5: 1,
    U6: 1,
    D1: 3,
    D2: 3,
    D4: 1,
  })
  g.unlocked = 6
  g.kcal = 4e9
  g.stock = 100
  g.sel = 5
  g.meats.length = 0
})
// なぞって並べる
for (let row = 0; row < 9; row++) {
  const y = 0.08 + row * 0.105
  await p.mouse.move(...(await at(0.04, y)))
  await p.mouse.down()
  await p.mouse.move(...(await at(0.96, y)), { steps: 30 })
  await p.mouse.up()
}
console.log('meats', await p.evaluate(() => G.g.meats.length))
await p.mouse.move(...(await at(0.5, 1.2)))
await p.waitForFunction(() => G.g.meats.filter(G.isReady).length > 150, null, { timeout: 15000 })
await shot('20-all-ready')
// なぞって回収しながら fps を測る
await p.evaluate(() => {
  window.frames = 0
  const f = () => {
    window.frames++
    requestAnimationFrame(f)
  }
  f()
  window.t0 = performance.now()
})
for (let row = 0; row < 4; row++) {
  const y = 0.12 + row * 0.25
  await p.mouse.move(...(await at(row % 2 ? 0.98 : 0.02, y)), { steps: 3 })
  await p.mouse.move(...(await at(row % 2 ? 0.02 : 0.98, y)), { steps: 24 })
  if (row === 1) await shot('21-sweep')
}
console.log(
  'fps',
  await p.evaluate(() => Math.round(window.frames / ((performance.now() - window.t0) / 1000))),
  'kcal',
  await p.evaluate(() => G.g.kcal),
  'combo',
  await p.evaluate(() => G.g.combo),
)
await shot('22-after-sweep')
await p.keyboard.press('Space')
await p.waitForTimeout(300)
await p.hover('button[data-id=D7]')
await shot('23-tree')
await p.keyboard.press('Space')
// 焼きロボ: 持ち場を決めて任せる
await p.evaluate(() => {
  const { g } = G
  g.meats.length = 0
  g.stock = 150
  g.sel = 5
  for (const id of ['place', 'flip', 'grab'])
    Object.assign(g.bots[id], { speed: 6, range: 4, x: 0.5, y: 0.5 })
  g.lv.U5 = 0
})
await p.click('#tabs button[data-tab=bots]')
// 回収ロボのつまみをつかんで右へ動かす
const [gx, gy] = await at(0.5, 0.5)
await p.mouse.move(gx + 10 * 3, gy)
await p.mouse.down()
await p.mouse.move(gx + 10 * 3 + 120, gy - 40, { steps: 8 })
await p.mouse.up()
const grab = await p.evaluate(() => G.g.bots.grab)
if (!(grab.x > 0.55 && grab.y < 0.5)) throw new Error('ロボの持ち場を動かせない ' + JSON.stringify(grab))
await p.mouse.move(...(await at(0.9, 1.2)))
await p.waitForTimeout(7000)
const served = await p.evaluate(() => G.g.served)
await shot('27-robots')
await p.waitForTimeout(3000)
if (!((await p.evaluate(() => G.g.served)) > served)) throw new Error('ロボが回収していない')
await p.evaluate(() => {
  for (const id of ['place', 'flip', 'grab']) G.g.bots[id].on = false
})
await p.click('#tabs button[data-tab=shop]')
// 伝説の和牛
await p.evaluate(() => {
  const { g } = G
  g.lv.L4 = 1
  g.lv.D7 = 1
  g.kcal = 1e14
  g.meats.length = 0
  g.stock = 100
  g.sel = 7
})
await p.waitForTimeout(200)
await p.mouse.click(...(await at(0.5, 0.25)))
await p.mouse.move(...(await at(0.8, 0.8)))
await p.evaluate(() => {
  G.g.meats[0].p = 0.9
})
await p.waitForTimeout(900)
await shot('24-legend')
await p.mouse.move(...(await at(0.5, 0.25)), { steps: 5 })
await p.waitForTimeout(350)
await shot('25-win')
await p.waitForTimeout(1900)
await shot('26-result')
console.log('OK', errors)
await b.close()
