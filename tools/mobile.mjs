// 開発サーバーでタッチ操作を通す。URL 環境変数で接続先を指定できる。
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  const cdp = await p.context().newCDPSession(p)
  p.setDefaultTimeout(8000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => { if (!r.ok() && r.status() >= 400) errors.push(r.url()) })
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
  })
  const swipe = async (x, y, dx, dy) => {
    await touch('touchStart', x, y)
    for (let i = 1; i <= 12; i++) await touch('touchMove', x + dx * i / 12, y + dy * i / 12)
    await touch('touchEnd')
  }
  const center = async (selector) => {
    const b = await p.locator(selector).boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }
  const shot = async (name) => {
    if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/${name}.png` })
  }
  await p.goto(process.env.URL ?? 'http://localhost:5173')
  await p.evaluate(() => document.fonts.ready)
  await shot('portrait')
  const [x, y] = await p.evaluate(() => {
    const { cook, S } = view
    return [(cook.x + cook.w / 2) * S, (cook.y + cook.h / 2) * S]
  })
  const [sx, sy] = await center('.row:first-child')
  await swipe(sx, sy, x - sx, y - sy)
  assert.equal(await p.evaluate(() => G.g.meats.length), 1)
  for (const side of [0, 1]) {
    await p.waitForFunction((s) => G.g.meats.some((m) => m.s === s && G.isReady(m)), side)
    await p.touchscreen.tap(x, y)
  }
  assert.equal(await p.evaluate(() => G.g.served), 1)
  // 空の網から指を離さず、置く → 裏返し → 回収。移動先でも同じ強化が効く。
  await p.evaluate(() => { G.g.lv.R1 = G.g.lv.R2 = 1 })
  await touch('touchStart', x, y)
  await p.waitForFunction(() => G.g.meats[0]?.s === 1)
  await p.waitForFunction(() => G.g.served === 2)
  await touch('touchMove', x + 70, y)
  await p.waitForFunction(() => G.g.meats.length === 1)
  await p.evaluate(() => { G.g.meats[0].p = 1 })
  await p.waitForFunction(() => G.g.meats[0]?.s === 1)
  await p.evaluate(() => { G.g.meats[0].p = 1 })
  await p.waitForFunction(() => G.g.served === 3)
  await touch('touchEnd')
  await p.evaluate(() => { G.g.lv.R1 = G.g.lv.R2 = 0 })
  await swipe(50, y, 200, 0)
  assert.ok(await p.evaluate(() => G.g.meats.length >= 5))
  await p.evaluate(() => { G.g.kcal = 1000 })
  const [kx, ky] = await center('.row:nth-child(2)')
  await touch('touchStart', kx, ky)
  await p.locator('#tip').waitFor({ state: 'visible' })
  await touch('touchEnd')
  await swipe(kx, ky, -120, 0)
  await p.waitForTimeout(850) // 慣性スクロールが止まってから次のタップ
  assert.ok(await p.locator('#shop').evaluate((el) => el.scrollLeft > 0))
  assert.equal(await p.evaluate(() => G.g.unlocked), 0)
  await p.tap('.row:nth-child(2)')
  assert.equal(await p.evaluate(() => G.g.unlocked), 1)
  await p.tap('.row:first-child')
  assert.equal(await p.evaluate(() => G.g.sel), 0)
  await p.tap('#treeBtn')
  await p.tap('button[data-id=L1]')
  assert.equal(await p.evaluate(() => G.g.lv.L1), 0)
  await p.tap('#info button')
  assert.equal(await p.evaluate(() => G.g.lv.L1), 1)
  await p.tap('#tree [data-close]')
  const bottle = await p.evaluate(() => {
    G.g.stock = 0
    return [view.bottle.x * view.S, view.bottle.y * view.S]
  })
  await touch('touchStart', ...bottle)
  await p.waitForFunction(() => G.g.stock === G.capacity())
  await touch('touchEnd')
  await p.tap('[data-tab=bots]')
  await p.tap('.bot:first-child .up:first-of-type')
  await swipe(x - 20, y, 70, -80)
  assert.ok(await p.evaluate(() => G.g.bots.place.x > 0.6))
  await shot('robots')
  await p.tap('[data-tab=shop]')
  for (const [width, height] of [[320, 568], [844, 390], [667, 320], [390, 844]]) {
    await p.setViewportSize({ width, height })
    await p.tap('#treeBtn')
    await p.tap('button[data-id=D7]')
    await shot('tree-' + width)
    assert.ok(await p.locator('#map').evaluate((map) =>
      map.scrollWidth <= map.clientWidth + 1 && map.scrollHeight <= map.clientHeight + 1))
    await p.tap('#tree [data-close]')
    await p.tap('#menuBtn')
    await p.tap('#muteBtn')
    await p.tap('#menu [data-close]')
  }
  await p.evaluate(() => {
    G.g.meats.length = 0
    G.g.bots.place.on = false
    G.g.lv.D7 = G.g.lv.U5 = 1
    G.g.kcal = 1e14
    G.g.stock = 12
    G.g.sel = 7
  })
  await p.touchscreen.tap(x, y)
  await p.evaluate(() => { G.g.meats[0].p = 1 })
  await p.waitForTimeout(200)
  await p.touchscreen.tap(x, y)
  await p.locator('#result').waitFor({ state: 'visible' })
  await shot('win')
  await p.tap('#endless')
  assert.deepEqual(errors, [])
  console.log('OK mobile')
} finally {
  await browser.close()
}
