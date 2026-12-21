// 開発用: 画面を撮る。 node tools/shot.mjs <out.png> [幅] [高さ] [ページ内で実行する JS] [待ち時間ms]
import { chromium } from 'playwright-core'
const [out, w = '1366', h = '768', js = '', wait = '600'] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: +w, height: +h } })
p.on('pageerror', (e) => console.error('PAGE ERROR', e.message))
p.on('response', (r) => r.status() >= 400 && console.error(r.status(), r.url()))
await p.goto(process.env.URL ?? 'http://127.0.0.1:5183')
await p.waitForTimeout(500)
if (js) await p.evaluate(js)
await p.waitForTimeout(+wait)
await p.screenshot({ path: out })
await b.close()
