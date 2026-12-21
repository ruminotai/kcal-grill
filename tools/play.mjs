// 開発用: 実際のマウス操作で序盤を遊び、要所でスクリーンショットを撮る
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const dir = process.argv[2] ?? '.'
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`))
await p.goto(process.env.URL ?? 'http://127.0.0.1:5183')
await p.evaluate(() => localStorage.clear())
await p.reload()
await p.waitForTimeout(700)
const st = () => p.evaluate(() => JSON.parse(JSON.stringify(G.g)))
// 焼き場の座標 (0〜1) → 画面 px
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => [(view.cook.x + x * view.cook.w) * view.S, (view.cook.y + y * view.cook.h) * view.S],
    [x, y],
  )
const shot = (name) => p.screenshot({ path: `${dir}/${name}.png` })

await shot('01-start')
// 1. お品書きから網へドラッグ＆ドロップ
const row = await p.locator('#shop .row').first().boundingBox()
await p.mouse.move(row.x + 30, row.y + 20)
await p.mouse.down()
const [cx, cy] = await at(0.5, 0.5)
await p.mouse.move(cx + 200, cy - 80, { steps: 6 })
await shot('02-carry')
await p.mouse.move(cx, cy, { steps: 6 })
await p.mouse.up()
assert.equal((await st()).meats.length, 1, 'ドラッグ＆ドロップで 1 枚置ける')

// 2. 押したままなぞって並べる
const [ax, ay] = await at(0.2, 0.3)
const [bx] = await at(0.8, 0.3)
await p.mouse.move(ax, ay)
await p.mouse.down()
await p.mouse.move(bx, ay, { steps: 40 })
await p.mouse.up()
const n = (await st()).meats.length
assert.ok(n > 12, `なぞって並べられる (${n} 枚)`)
await p.mouse.move(cx, cy + 150)
await p.waitForTimeout(400)
await shot('03-placed')

// 3. 生肉は押しても動かない。食べ頃で裏返し → 回収
await p.mouse.click(cx, cy)
assert.equal((await st()).meats.length, n)
await p.waitForFunction(() => G.g.meats.some((m) => m.p >= 1))
await shot('04-ready')
const clickReady = async () => {
  const list = await p.evaluate(() => G.g.meats.filter(G.isReady).map((m) => [m.x, m.y]))
  for (const [x, y] of list) await p.mouse.click(...(await at(x, y)))
  return list.length
}
await clickReady()
assert.ok(
  (await st()).meats.some((m) => m.s === 1),
  '裏返せる',
)
for (let i = 0; i < 40 && (await st()).kcal < 34; i++) {
  await p.waitForTimeout(300)
  await clickReady()
}
await shot('05-collected')
assert.ok((await st()).kcal >= 30, 'kcal が貯まる')

// 4. 強化ツリーで醤油ダレ
await p.keyboard.press('Space')
await p.waitForTimeout(300)
await shot('06-tree')
await p.click('button[data-id=L1]')
assert.equal((await st()).lv.L1, 1)
await shot('07-tree-bought')
await p.keyboard.press('Space')
await p.waitForTimeout(300)
assert.equal((await st()).stock, 12)

// 5. タレを使い切ってボトルで継ぎ足す
await p.evaluate(() => {
  G.g.stock = 0
})
const [bxp, byp] = await p.evaluate(() => [view.bottle.x * view.S, view.bottle.y * view.S])
await p.mouse.move(bxp, byp)
await p.waitForTimeout(700)
await shot('08-pour')
await p.waitForTimeout(1000)
assert.equal((await st()).stock, 12, 'ボトルに乗せるだけで満タン')

// 6. 放っておいた肉は焦げる → 押してどかす
await p.mouse.move(ax, ay + 60)
await p.mouse.down()
await p.mouse.move(bx, ay + 60, { steps: 30 })
await p.mouse.up()
await p.waitForFunction(() => G.g.meats.some(G.isBurnt), null, { timeout: 20000 })
await shot('09-burnt')
const burnt = await p.evaluate(() => G.g.meats.filter(G.isBurnt).map((m) => [m.x, m.y]))
await p.mouse.click(...(await at(...burnt[0])))
await p.waitForTimeout(250)
await shot('10-flick')

// 7. 買えない肉は置けない / 解禁
await p.evaluate(() => {
  G.g.kcal = 60
})
await p.locator('#shop .row').nth(1).click()
assert.equal((await st()).unlocked, 1, 'カルビを解禁')
assert.equal((await st()).kcal, 0)
await p.mouse.click(...(await at(0.5, 0.8)))
assert.ok(!(await st()).meats.some((m) => m.k === 1), 'kcal が足りないと置けない')
await p.waitForTimeout(150)
await shot('11-deny')
await p.locator('#shop .row').nth(1).hover()
await p.waitForTimeout(200)
await shot('12-tip')
await p.keyboard.press('Escape')
await p.waitForTimeout(200)
assert.ok(await p.locator('#menu').isVisible(), 'ESC でメニューが開く')
await p.click('#saveCopyBtn')
const savedCode = await p.locator('#saveText').inputValue()
assert.ok(savedCode.startsWith('KCAL1:'), 'セーブ文字列をコピーできる')
await shot('13-menu')
await p.evaluate(() => {
  G.g.kcal = 99999
})
await p.fill('#saveText', savedCode)
await p.click('#saveLoadBtn')
assert.equal((await st()).kcal, 0, 'セーブ文字列からロードできる')
await p.keyboard.press('Escape')
assert.ok(await p.locator('#menu').isHidden(), 'ESC でメニューが閉じる')

// 8. デバッグモード (F2)
await p.keyboard.press('F2')
assert.ok(await p.locator('#debug').isVisible(), 'F2 でデバッグ盤が開く')
await p.locator('#debug button', { hasText: '×1000' }).click()
assert.ok((await st()).kcal >= 1000)
await p.locator('#debug button', { hasText: '埋める' }).click()
assert.ok((await st()).meats.length > 150, 'デバッグで網を埋められる')
await p.locator('#debug button', { hasText: '×5' }).click()
await p.waitForTimeout(300)
await shot('14-debug')
await p.locator('#debug button', { hasText: '×1' }).first().click()
await p.locator('#debug button', { hasText: '片付け' }).click()

// 9. 焼きロボ: 配膳と返しを買うと、勝手に並べて裏返す
await p.click('#tabs button[data-tab=bots]')
await p.locator('.bot').nth(0).locator('.up').first().click()
await p.locator('.bot').nth(1).locator('.up').first().click()
assert.deepEqual([(await st()).bots.place.speed, (await st()).bots.flip.speed], [1, 1], 'ロボを買える')
await p.keyboard.press('1')
await p.mouse.move(cx + 300, cy + 200)
await p.waitForFunction(() => G.g.meats.some((m) => m.s === 1), null, { timeout: 20000 })
await shot('15-robots')
await p.keyboard.press('F2')
assert.ok(await p.locator('#debug').isHidden())
console.log('OK', errors)
await b.close()
