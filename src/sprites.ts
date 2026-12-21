// コード内ドット絵。文字 1 つが 1 ピクセルで、パレットを差し替えて焼き色を作る。
import { LEGEND, ROBOTS } from './data'

export type Sprite = HTMLCanvasElement

function canvas(w: number, h: number): [Sprite, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

export function bake(rows: string[], pal: Record<string, string>): Sprite {
  const [c, x] = canvas(Math.max(...rows.map((r) => r.length)), rows.length)
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (!pal[ch]) return
      x.fillStyle = pal[ch]
      x.fillRect(i, j, 1, 1)
    }),
  )
  return c
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
/** 2 色を t (0〜1) で混ぜる */
export function mix(a: string, b: string, t: number) {
  const [x, y] = [hex(a), hex(b)]
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v + (y[i] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

// ---- 肉 ----
// o: 輪郭 / a: 赤身 / b: 影 / h: ハイライト / f: 脂 / g: 薬味
const MEAT_ART: string[][] = [
  [
    // 豚バラ: 赤身と脂の縞
    '..oooooooooo..',
    '.offffffffffo.',
    'ofaahaaaaaaafo',
    'oaaaaaaaaaaaao',
    'offffffffffffo',
    'oaahaaaaaaaaao',
    'obaaaaaaaaaabo',
    'offffffffffffo',
    'obbaaaaaaaabbo',
    '.obbbbbbbbbbo.',
    '..oooooooooo..',
  ],
  [
    // カルビ: 斜めにサシ
    '...ooooooooo..',
    '..oaaafaaaaao.',
    '.oahfaaaafaaao',
    'oahfaaafaaafao',
    'oafaaafaaafaao',
    'ofaaafaaafaaao',
    'oaaafaaafaaabo',
    'oaafaaafaaabbo',
    '.obaaafaaabbo.',
    '..obbbbbbbbo..',
    '...oooooooo...',
  ],
  [
    // タン塩: 丸くて、ネギと塩
    '....oooooo....',
    '..ooaaaaaaoo..',
    '.oaahaaaaaaao.',
    '.oahaafaaaaao.',
    'oaaaaaaagaaaao',
    'oaafaaaaaafaao',
    'oaaaagaaaaaaao',
    '.oaaaaaafaabo.',
    '.obaaaaaaabbo.',
    '..oobbbbbboo..',
    '....oooooo....',
  ],
  [
    // ハラミ: 細長く、繊維が走る
    '.....ooooooo..',
    '...ooaabaaabo.',
    '..oahabaaabaao',
    '.oaaabaaabaaao',
    'oaaabaaabaaabo',
    'oaabaaabaaabbo',
    'oabaaabaaabbo.',
    'obaaabaaabbo..',
    '.obbbbbbbbo...',
    '..oooooooo....',
  ],
  [
    // ホルモン: ぷりっと丸まった白モツ
    '...ooo..ooo...',
    '..ohaaooaaao..',
    '.ohaaaaaaaaao.',
    'oaaafaaaafaaao',
    'oaafbaaafbaaao',
    'oaaabaaaabaaao',
    '.oaaaaaaaaaao.',
    '.obaaaoaaaabo.',
    '..obbo.obbbo..',
    '...oo...ooo...',
  ],
  [
    // 特上ロース: 脂のふちどり
    '...oooooooo...',
    '.ooffffffffoo.',
    'offaaaaaaaaffo',
    'ofaahaaaaaaafo',
    'oaahaaafaaaaao',
    'oaaaaafaaaaaao',
    'oaaaaaaaaafaao',
    'oaaafaaaaaaabo',
    '.oaaaaaaaabbo.',
    '..obbbbbbbbo..',
    '...oooooooo...',
  ],
  [
    // A5霜降り: 細かいサシ
    '..oooooooooo..',
    '.oafaafafaaao.',
    'oafafaafafafao',
    'ofahfafaafaafo',
    'oafafafafafaao',
    'oaafafafaafafo',
    'ofafaafafafaao',
    'oafafafaafafbo',
    '.oafaafafaabo.',
    '..oobbbbbboo..',
    '....oooooo....',
  ],
]

/** 伝説の黄金A5和牛: 大きな霜降りを手続きで描く */
function legendArt(): string[] {
  const rows: string[] = []
  const inside = (x: number, y: number) => ((x - 12.5) / 12.6) ** 4 + ((y - 9.5) / 9.6) ** 4 < 1
  for (let y = 0; y < 20; y++) {
    let row = ''
    for (let x = 0; x < 26; x++) {
      if (!inside(x, y)) row += '.'
      else if (![-1, 1].every((d) => inside(x + d, y) && inside(x, y + d))) row += 'o'
      else {
        const web = Math.sin(x * 1.1 + Math.sin(y * 0.9) * 2.2) + Math.cos(y * 1.3 - x * 0.35)
        const edge = !inside(x + 2, y + 2)
        row += web > 0.75 ? 'f' : edge ? 'b' : x + y < 13 && (x + y) % 5 === 0 ? 'h' : 'a'
      }
    }
    rows.push(row)
  }
  return rows
}

const OUTLINE = '#2a1218'
const RAW: Record<string, string>[] = [
  { a: '#f08a8a', b: '#d86a72', h: '#ffb0a8', f: '#fff0e0' },
  { a: '#d8343f', b: '#a8212f', h: '#f0606a', f: '#ffd9cf' },
  { a: '#e86478', b: '#c04460', h: '#ff94a0', f: '#fff6ee', g: '#7ccb4d' },
  { a: '#b02838', b: '#801a2a', h: '#d04858', f: '#e8a8a0' },
  { a: '#f2d7b0', b: '#d9a986', h: '#fff3dc', f: '#ffffff' },
  { a: '#e04452', b: '#b02a3c', h: '#f87680', f: '#fff0e4' },
  { a: '#ff8f9a', b: '#e0607a', h: '#ffffff', f: '#ffe9e4' },
  { a: '#ffc93a', b: '#d98a14', h: '#fff7c0', f: '#fff2a0' },
]
const COOKED = { a: '#b5653a', b: '#864224', h: '#d58a52', f: '#edc98f', g: '#5f8f3a' }
const DARK = { a: '#7c4022', b: '#582810', h: '#96562e', f: '#c79a60', g: '#4a6a2c' }
const BURNT = { a: '#2c2428', b: '#1c161a', h: '#463c42', f: '#3c3238', g: '#2c2428' }

/** 焼き色の段階 */
export const enum Frame {
  Raw,
  /** ふちから色が変わりはじめる */
  Edge,
  /** 片面が焼けて、上面も白っぽくなる */
  Half,
  /** 焼き目のついた面 */
  Cooked,
  /** 焦げる寸前 */
  Dark,
  Burnt,
}

export interface MeatSprites {
  frames: Sprite[]
  /** 輪郭より 1px 外側のふちどり (左上に 1px ずれた原点) */
  glow: Sprite
  hot: Sprite
  shadow: Sprite
  w: number
  h: number
}

function ring(rows: string[], color: string): Sprite {
  const w = rows[0].length
  const [c, x] = canvas(w + 2, rows.length + 2)
  const solid = (i: number, j: number) => rows[j]?.[i] !== undefined && rows[j][i] !== '.'
  x.fillStyle = color
  for (let j = -1; j <= rows.length; j++)
    for (let i = -1; i <= w; i++)
      if (!solid(i, j) && (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)))
        x.fillRect(i + 1, j + 1, 1, 1)
  return c
}

function meatSprites(k: number): MeatSprites {
  const rows = (k === LEGEND ? legendArt() : MEAT_ART[k]).map((r) => r.padEnd(k === LEGEND ? 26 : 14, '.'))
  const raw = RAW[k]
  // 肉ごとの色味を少し残したまま焼き色へ寄せる
  const tone = (to: Record<string, string>, t: number) =>
    Object.fromEntries(Object.keys(raw).map((c) => [c, mix(raw[c], to[c as keyof typeof to] ?? to.a, t)]))
  const at = (i: number, j: number) => rows[j]?.[i] ?? '.'
  const rim = (i: number, j: number) =>
    [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)].some((c) => c === 'o' || c === '.')

  const paint = (
    pal: Record<string, string>,
    outline: string,
    extra?: (i: number, j: number, ch: string) => string | undefined,
  ) => {
    const [c, x] = canvas(rows[0].length, rows.length)
    rows.forEach((row, j) =>
      [...row].forEach((ch, i) => {
        if (ch === '.') return
        x.fillStyle = ch === 'o' ? outline : (extra?.(i, j, ch) ?? pal[ch])
        x.fillRect(i, j, 1, 1)
      }),
    )
    return c
  }
  const gold = k === LEGEND
  const cooked = tone(COOKED, gold ? 0.35 : 0.86)
  const dark = tone(DARK, gold ? 0.6 : 0.92)
  const burnt = tone(BURNT, 0.97)
  // 網の焼き目 (斜めの線)
  const marks = (color: string) => (i: number, j: number, ch: string) =>
    ch !== 'g' && (i + j) % 5 === 0 ? color : undefined
  const frames = [
    paint(raw, OUTLINE),
    paint(raw, OUTLINE, (i, j, ch) => (ch !== 'g' && rim(i, j) ? mix(raw[ch], COOKED.h, 0.6) : undefined)),
    paint(
      tone({ ...COOKED, a: '#d9a58c', b: '#b87a62', h: '#f0c4ae', f: '#f6e2cc' }, gold ? 0.3 : 0.75),
      OUTLINE,
      (i, j, ch) => (ch !== 'g' && rim(i, j) ? cooked[ch] : undefined),
    ),
    paint(cooked, '#2a140c', marks(gold ? '#a85a10' : '#5a2a16')),
    paint(dark, '#1e0e08', marks('#2e140a')),
    paint(burnt, '#0d0a0e', (i, j) =>
      (i * 5 + j * 3) % 11 === 0 ? '#5a4e56' : (i * 3 + j * 7) % 23 === 0 ? '#8a3a20' : undefined,
    ),
  ]
  return {
    frames,
    glow: ring(rows, '#ffe27a'),
    hot: ring(rows, '#ff5a2e'),
    shadow: paint({}, '#000000', () => '#000000'),
    w: rows[0].length,
    h: rows.length,
  }
}

export const meatArt: MeatSprites[] = RAW.map((_, k) => meatSprites(k))

// ---- 小物 ----
const TOOL = { o: '#15121a', w: '#eef2f8', g: '#aab4c4', d: '#6a7386', r: '#e5483b' }
export const tongsOpen = bake(
  [
    'oo.....oo',
    'owo...owo',
    'ogo...ogo',
    '.owo.owo.',
    '.ogo.ogo.',
    '.owo.owo.',
    '..owowo..',
    '..ogowo..',
    '..owowo..',
    '..ogdgo..',
    '...odo...',
    '...oro...',
    '...oro...',
    '...ooo...',
  ],
  TOOL,
)
export const tongsShut = bake(
  [
    '..oo.oo..',
    '..owowo..',
    '..ogogo..',
    '..owowo..',
    '..ogogo..',
    '..owowo..',
    '..owowo..',
    '..ogowo..',
    '..owowo..',
    '..ogdgo..',
    '...odo...',
    '...oro...',
    '...oro...',
    '...ooo...',
  ],
  TOOL,
)

const BOTTLE = [
  '....ooooooo....',
  '....orrrrro....',
  '....orrrrro....',
  '....ooooooo....',
  '.....ohsso.....',
  '.....ohsso.....',
  '....ohsssso....',
  '..oohssssssoo..',
  '.ohhsssssssoso.',
  'ohsssssssssssbo',
  'ohsssssssssssbo',
  'olllllllllllllo',
  'olllllllllllllo',
  'ollllrrrrrllllo',
  'olllrrrrrrrlllo',
  'ollllrrrrrllllo',
  'olllllllllllllo',
  'olllllllllllllo',
  'ohsssssssssssbo',
  'ohsssssssssssbo',
  'osssssssssssbbo',
  'obbbbbbbbbbbbbo',
  '.ooooooooooooo.',
]
/** タレの色 (0: 素焼き 〜 4: 黄金) */
export const SAUCE_COLOR = ['#000000', '#5a2416', '#8a4a1c', '#a9bd4a', '#ffbe2e']
export const SAUCE_LIGHT = ['#000000', '#8a4428', '#c07a34', '#d8e88a', '#fff0a0']
export const bottles: Sprite[] = SAUCE_COLOR.map((s, i) =>
  bake(BOTTLE, {
    o: '#15121a',
    r: '#e5483b',
    s,
    h: SAUCE_LIGHT[i],
    b: mix(s, '#000000', 0.35),
    l: '#fff3dc',
  }),
)

// ---- 文字 (3x5) ----
const GLYPHS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
  '.': ['0', '0', '0', '0', '1'],
  ',': ['0', '0', '0', '1', '1'],
  '/': ['001', '001', '010', '100', '100'],
  x: ['000', '101', '010', '101', '000'],
  K: ['101', '101', '110', '101', '101'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  B: ['110', '101', '110', '101', '110'],
  T: ['111', '010', '010', '010', '010'],
  Q: ['0110', '1001', '1001', '1010', '0101'],
  a: ['000', '011', '101', '101', '011'],
  e: ['111', '101', '111', '100', '111'],
  i: ['1', '0', '1', '1', '1'],
  '∞': ['00000', '11011', '10101', '11011', '00000'],
  ' ': ['00', '00', '00', '00', '00'],
}
const textCache = new Map<string, Sprite>()
/** ふちどり付きの小さな文字。同じ内容は使い回す */
export function text(str: string, color: string, scale = 1): Sprite {
  const key = `${str}|${color}|${scale}`
  let hit = textCache.get(key)
  if (hit) return hit
  const glyphs = [...str].map((ch) => GLYPHS[ch] ?? GLYPHS[' '])
  const width = glyphs.reduce((a, gl) => a + gl[0].length + 1, 1)
  const [c, x] = canvas((width + 1) * scale, 7 * scale)
  const stamp = (dx: number, dy: number, fill: string) => {
    x.fillStyle = fill
    let cx = 1
    for (const gl of glyphs) {
      gl.forEach((row, j) =>
        [...row].forEach(
          (bit, i) => bit === '1' && x.fillRect((cx + i + dx) * scale, (1 + j + dy) * scale, scale, scale),
        ),
      )
      cx += gl[0].length + 1
    }
  }
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ])
    stamp(dx, dy, '#1a0f14')
  stamp(0, 0, color)
  if (textCache.size > 600) textCache.clear()
  textCache.set(key, (hit = c))
  return hit
}

// ---- スキルのアイコン (16x16) ----
const ICON_PAL: Record<string, string> = {
  o: '#17131c',
  w: '#fff3dc',
  g: '#aab4c4',
  d: '#5d6677',
  r: '#e5483b',
  R: '#a02a2e',
  y: '#ffd84a',
  Y: '#f29b1d',
  n: '#9a6240',
  N: '#5c3826',
  p: '#ff8f9a',
  P: '#d93a4c',
  G: '#7ccb4d',
  s: '#6a2a1c',
  c: '#f1d7a8',
  b: '#5fb4ff',
  k: '#342c36',
  K: '#221c26',
  l: '#fff3dc',
  a: '#8a4a1c',
  e: '#a9bd4a',
  u: '#ffbe2e',
  m: '#b5653a',
  M: '#5a2a16',
}
const sauceIcon = (c: string, mark: string) =>
  [
    '................',
    '.....ooooo......',
    '.....orrro......',
    '.....ooooo......',
    '......oCo.......',
    '.....owCCo......',
    '....owCCCCo.....',
    '...owCCCCCCo....',
    '...owCCCCCCo....',
    '...olllllllo....',
    `...oll${mark}llo....`,
    '...olllllllo....',
    '...owCCCCCCo....',
    '...oCCCCCCCo....',
    '....ooooooo.....',
    '................',
  ].map((r) => r.replace(/C/g, c))

const ICONS: Record<string, string[]> = {
  root: [
    '................',
    '.......oo.......',
    '......orro......',
    '......orro..o...',
    '..o..orrrro.oo..',
    '..oo.orYYrooro..',
    '.oroorYYYrrrro..',
    '.orrrYYyYYrrro..',
    '.orrYYyyyYYrro..',
    '.orrYyyyyyYrro..',
    '.orrYyywyyYrro..',
    '..orYyywwyYro...',
    '..orrYywwyrro...',
    '...orrYyyrro....',
    '....oooooooo....',
    '................',
  ],
  coal: [
    '................',
    '................',
    '.....ooooo......',
    '...ookkkkkoo....',
    '..okkkYkkkkko...',
    '..okkYyYkkkKoooo',
    '.okkkkYkkkKokkko',
    '.okkkkkkkKokkYko',
    '.okYkkkkkKokYyYo',
    '.oYyYkkkkKokkYKo',
    '.okYkkkKKKokkkKo',
    '..okKKKKKKoKKKo.',
    '...oooooooooooo.',
    '................',
    '................',
    '................',
  ],
  fan: [
    '................',
    '....oooooo......',
    '..oowwwwwwoo....',
    '.owwrwwwwwwwo...',
    '.owwwrwwwrwwo...',
    'owwwwwrwrwwwwo..',
    'owwrrrrrrrrwwo..',
    'owwwwwrwrwwwwo..',
    '.owwwrwwwrwwo...',
    '.owwrwwwwwwwo...',
    '..oowwwwwwoo....',
    '....ooonnoo.....',
    '.......onno.....',
    '........onno....',
    '.........onno...',
    '..........ooo...',
  ],
  infra: [
    '................',
    '..r...r...r.....',
    '.r...r...r......',
    '..r...r...r.....',
    '................',
    '...ooooooooo....',
    '..ommmmmmmmmo...',
    '.ommMmmmMmmmmo..',
    '.ommmMmmmMmmmo..',
    '..ommmmmmmmmo...',
    '...ooooooooo....',
    '................',
    '..r...r...r.....',
    '.r...r...r......',
    '..r...r...r.....',
    '................',
  ],
  burner: [
    '................',
    '.......o........',
    '......oyo.......',
    '..o...oyo...o...',
    '.oyo.oyYyo.oyo..',
    '.oyo.oyYyo.oyo..',
    'oyYyooYrYooyYyo.',
    'oyYyoyYrYyoyYyo.',
    'oYrYoyYrYyoYrYo.',
    'oYrYooYrYooYrYo.',
    '.ooo..ooo..ooo..',
    'oddddddddddddddo',
    'ogggggggggggggdo',
    'oddddddddddddddo',
    '.oooooooooooooo.',
    '................',
  ],
  flip: [
    '................',
    '.....oooooo.....',
    '...oobbbbbboo...',
    '..obboooooobbo..',
    '..obo......obo..',
    '..ooo......obo..',
    '...........obo..',
    '.ooooooooo.obo..',
    'opppppppppoooooo',
    'opPpppPpppoobbbo',
    'oppppppppppoobo.',
    '.ooooooooo..oo..',
    '................',
    '................',
    '................',
    '................',
  ],
  grab: [
    '................',
    '..oo.....oo.....',
    '..ogo...ogo.....',
    '..owo...owo.....',
    '...ogo.ogo......',
    '...owo.owo......',
    '..oooooooooo....',
    '.ommmmmmmmmmo...',
    '.ommMmmmMmmmo...',
    '.ommmMmmmMmmo...',
    '..oooooooooo....',
    '....ogowo.......',
    '....owowo.......',
    '.....odo...oyo..',
    '.....oro..oyyyo.',
    '.....ooo...oyo..',
  ],
  ring: [
    '................',
    '.....yy.yy......',
    '...yy.....yy....',
    '..y.........y...',
    '..y..oo.oo..y...',
    '.y...owowo...y..',
    '.y...owowo...y..',
    '.....owowo......',
    '.y...owowo...y..',
    '.y...ogdgo...y..',
    '..y...odo...y...',
    '..y...oro...y...',
    '...yy.ooo.yy....',
    '.....yy.yy......',
    '................',
    '................',
  ],
  swipe: [
    '................',
    '............w...',
    '..........ww....',
    '........ww..w...',
    '..........ww....',
    '...ooooooo......',
    '..okkkkkkko.....',
    '.okkKkkgkkko....',
    '.okkkkKkkkko....',
    '.okgkkkkkKko....',
    '..okkkKkkko.....',
    '...ooooooo......',
    '................',
    '................',
    '................',
    '................',
  ],
  timer: [
    '................',
    '......oooo......',
    '......orro......',
    '.......oo.......',
    '....oooooooo....',
    '...owwwwwwwwo...',
    '..owwwwowwwwwo..',
    '..owwwwowwwwwo..',
    '..owwwwowwwwwo..',
    '..owwwwooooGwo..',
    '..owwwwwwGGGwo..',
    '..owwwwwGGGGwo..',
    '...owwwwwwwwo...',
    '....oooooooo....',
    '................',
    '................',
  ],
  star: [
    '................',
    '...........o....',
    '..........oyo...',
    '........oooyooo.',
    '........oyyyyyo.',
    '..ooooooooyyyo..',
    '.oppppppoyyoyyo.',
    'opPppPppoooooo..',
    'oppPppPppppppo..',
    'opppPppPpppppo..',
    'oppppPppPppppo..',
    '.oppppppppppo...',
    '..oooooooooo....',
    '................',
    '................',
    '................',
  ],
  multi: [
    '................',
    '....oooooo......',
    '...oppppppo.....',
    '...opPppPpo.....',
    '...oppppppo.....',
    '....oooooo......',
    '.oooooo.oooooo..',
    'oppppppoppppppo.',
    'opPppPpopPppPpo.',
    'oppppppoppppppo.',
    '.oooooo.oooooo..',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  sale: [
    '................',
    '....ooooooo.....',
    '...oyyyyyyyo....',
    '..oyyoyyyoyyo...',
    '..oyoyoyoyyyo...',
    '..oyyoyoyyyyo...',
    '..oyyyoyoyyyo...',
    '..oyyoyoyoyyo...',
    '..oyoyyyoyyyo...',
    '...oyyyyyyyo....',
    '....ooooooo.....',
    '......oGo.......',
    '....ooGGGoo.....',
    '.....oGGGo......',
    '......oGo.......',
    '.......o........',
  ],
  loop: [
    '................',
    '.....oooooo.....',
    '...ooGGGGGGoo...',
    '..oGGooooooGGo..',
    '..oGo......oGo..',
    '.oooooo....oGo..',
    '.oGGGGo.........',
    '..oGGo.ooooo....',
    '...oo.oppppo....',
    '......opPppo.oo.',
    '......oppppooGGo',
    '..oGo..oooooGGGG',
    '..oGGooooooGGooo',
    '...ooGGGGGGoo...',
    '.....oooooo.....',
    '................',
  ],
  legend: [
    '................',
    '..o...oo...o....',
    '.oyo.oyyo.oyo...',
    '.oyyoyyyyoyyo...',
    '.oyyyyryyyyyo...',
    '.oooooooooooo...',
    '..oooooooooo....',
    '.oyyyyyyyyyyo...',
    'oyywyywyywyyyo..',
    'oywyywyywyyyYo..',
    'oyyywyywyyyYYo..',
    'oyywyywyyyYYYo..',
    '.oyyyyyyyYYYo...',
    '..oooooooooo....',
    '................',
    '................',
  ],
  sauce1: sauceIcon('s', 'r'),
  sauce2: sauceIcon('a', 'w'),
  sauce3: sauceIcon('e', 'G'),
  sauce4: sauceIcon('u', 'y'),
  dish: [
    '................',
    '................',
    '................',
    '....oooooooo....',
    '..oowwwwwwwwoo..',
    '.owwssssssssswo.',
    'owwsssassssssswo',
    'owssssssssasssgo',
    'owwsssssssssswgo',
    '.owwsssssssswgo.',
    '..ooggggggggoo..',
    '....oooooooo....',
    '................',
    '................',
    '................',
    '................',
  ],
  bottle: [
    '................',
    '...ooooooo......',
    '...orrrrro......',
    '...ooooooo......',
    '..owsssssso.....',
    '.owsssssssso....',
    '.owsssssssso....',
    '.olllllllllo....',
    '.olllrrrlllo..o.',
    '.olllllllllo.oso',
    '.owsssssssso.oso',
    '.osssssssssoosso',
    '..ooooooooo..oo.',
    '................',
    '................',
    '................',
  ],
  umami: [
    '................',
    '......o.........',
    '.....oyo....o...',
    '....oyyyo..oyo..',
    '.....oyo....o...',
    '......o.........',
    '....oooooooo....',
    '..oowwwwwwwwoo..',
    '.owwuuuuuuuuuwo.',
    'owwuuuyuuuuuuuwo',
    'owuuuuuuuuyuuugo',
    'owwuuuuuuuuuuwgo',
    '.owwuuuuuuuuwgo.',
    '..ooggggggggoo..',
    '....oooooooo....',
    '................',
  ],
  combo: [
    '................',
    '................',
    '..o...o.oooo....',
    '.oyo.oyooyyyo...',
    '..oyoyo.oooyo...',
    '...oyo...oyyo...',
    '..oyoyo.oyooo...',
    '.oyo.oyooyyyyo..',
    '..o...o.ooooo...',
    '................',
    '.oooooooooooooo.',
    'orrrrrrYYYYyyyyo',
    'orrrrrrYYYYyyyyo',
    '.oooooooooooooo.',
    '................',
    '................',
  ],
  tree: [
    '................',
    '......oooo......',
    '.....oyyyyo.....',
    '.....oyyyyo.....',
    '.....oyyyyo.....',
    '......oooo......',
    '.......oo.......',
    '...oooooooooo...',
    '...oo......oo...',
    '..oooo....oooo..',
    '.owwwwo..owwwwo.',
    '.owwwwo..owwwwo.',
    '.owwwwo..owwwwo.',
    '..oooo....oooo..',
    '................',
    '................',
  ],
  lock: [
    '................',
    '.....oooooo.....',
    '....oggggggo....',
    '...oggoooggdo...',
    '...ogo...ogdo...',
    '...ogo...ogdo...',
    '..oooooooooooo..',
    '..oyyyyyyyyyYo..',
    '..oyyyyooyyyYo..',
    '..oyyyyooyyyYo..',
    '..oyyyyyoyyyYo..',
    '..oyyyyyyyyyYo..',
    '..oYYYYYYYYYYo..',
    '..oooooooooooo..',
    '................',
    '................',
  ],
}

function dataUrl(sprite: Sprite) {
  return sprite.toDataURL()
}
export const iconUrl: Record<string, string> = Object.fromEntries(
  Object.entries(ICONS).map(([k, rows]) => [k, dataUrl(bake(rows, ICON_PAL))]),
)
/** お品書きに並べる肉の絵 (16x16 の皿のせ) */
export const meatUrl: string[] = meatArt.map((art, k) => {
  const [c, x] = canvas(k === LEGEND ? 28 : 16, k === LEGEND ? 22 : 13)
  x.drawImage(art.frames[Frame.Raw], 1, 1)
  return dataUrl(c)
})

// ---- 焼きロボ (9x9) ----
const ROBOT_ART: Record<string, string[]> = {
  place: [
    '..ooooo..',
    '.occccco.',
    'occcwccco',
    'occcwccco',
    'ocwwwwwco',
    'occcwccco',
    'occcwccdo',
    '.occcddo.',
    '..ooooo..',
  ],
  flip: [
    '..ooooo..',
    '.occccco.',
    'occwccwco',
    'ocwwwcwco',
    'occwccwco',
    'occwcwwwo',
    'occwccwdo',
    '.occcddo.',
    '..ooooo..',
  ],
  grab: [
    '..ooooo..',
    '.occccco.',
    'occcwccco',
    'occcwccco',
    'ocwwwwwco',
    'occwwwcco',
    'occcwccdo',
    '.occcddo.',
    '..ooooo..',
  ],
}
export const robotArt: Record<string, Sprite> = Object.fromEntries(
  ROBOTS.map((r) => [
    r.id,
    bake(ROBOT_ART[r.id], { o: '#17131c', c: r.color, d: mix(r.color, '#000000', 0.3), w: '#fff8e8' }),
  ]),
)
export const robotUrl: Record<string, string> = Object.fromEntries(
  ROBOTS.map((r) => [r.id, robotArt[r.id].toDataURL()]),
)
