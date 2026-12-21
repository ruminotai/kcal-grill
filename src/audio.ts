// 効果音と BGM。Stable Audio 3 で生成した WAV (公開用は MP3) を Web Audio で鳴らす。

/** [音量, 再生開始位置(秒), 長さ(秒), 連打を防ぐ最短間隔(秒)] */
const CLIPS: Record<string, [number, number, number, number]> = {
  pickup: [0.34, 0, 0.11, 0.07],
  drop_sizzle: [0.42, 0.05, 0.5, 0.09],
  shop_buy: [0.38, 0, 0.25, 0.25],
  flip: [0.32, 0, 0.16, 0.08],
  sizzle: [0.35, 0.14, 0.45, 0.16],
  coin: [0.3, 0, 0.22, 0.08],
  hover_collect: [0.27, 0, 0.12, 0.075],
  splash: [0.4, 0.08, 0.22, 0.11],
  burn: [0.25, 0, 0.2, 0.09],
  pour: [0.32, 0, 0.69, 0.48],
  fire: [0.2, 0, 0.5, 0.25],
  fan_whoosh: [0.18, 0, 0.78, 0.9],
  error_nope: [0.31, 0, 0.28, 0.3],
  upgrade: [0.36, 0, 0.61, 0.2],
  sauce_bonus: [0.28, 0, 0.36, 0.5],
  combo_jackpot: [0.48, 0, 2.5, 2],
  win: [0.6, 0, 3.6, 1],
}
const LOOPS = { ambient_grill: [0.4, 5.0], bgm_yakiniku: [0, 30] } as const

const OPT_KEY = 'kcal-grill-opt'
export const opt: { sfx: number; bgm: number; mute: boolean } = {
  sfx: 0.8,
  bgm: 0.5,
  mute: false,
  ...JSON.parse(localStorage.getItem(OPT_KEY) || '{}'),
}

let ctx: AudioContext | undefined
let sfxBus: GainNode
let bgmBus: GainNode
let ambient: GainNode
const buffers: Record<string, AudioBuffer> = {}
const last: Record<string, number> = {}

export function applyVolume() {
  localStorage.setItem(OPT_KEY, JSON.stringify(opt))
  if (!ctx) return
  sfxBus.gain.setTargetAtTime(opt.mute ? 0 : opt.sfx, ctx.currentTime, 0.03)
  bgmBus.gain.setTargetAtTime(opt.mute ? 0 : opt.bgm * 0.32, ctx.currentTime, 0.03)
}

function loop(name: keyof typeof LOOPS, to: AudioNode) {
  const src = ctx!.createBufferSource()
  src.buffer = buffers[name]
  src.loop = true
  src.loopStart = LOOPS[name][0]
  src.loopEnd = LOOPS[name][1]
  src.connect(to)
  src.start(0, LOOPS[name][0])
}

/** 最初のクリックで呼ぶ (ブラウザの自動再生制限のため) */
export function unlockAudio() {
  if (ctx) return void ctx.resume()
  ctx = new AudioContext()
  sfxBus = ctx.createGain()
  bgmBus = ctx.createGain()
  ambient = ctx.createGain()
  sfxBus.gain.value = bgmBus.gain.value = ambient.gain.value = 0
  // 焼き音が重なっても高域が刺さらないように、BGM とは別に抑える。
  const shelf = ctx.createBiquadFilter()
  shelf.type = 'highshelf'
  shelf.frequency.value = 2400
  shelf.gain.value = -5
  sfxBus.connect(shelf).connect(ctx.destination)
  bgmBus.connect(ctx.destination)
  ambient.connect(sfxBus)
  applyVolume()
  for (const name of [...Object.keys(CLIPS), ...Object.keys(LOOPS)])
    fetch(`./audio/${name}.${import.meta.env.VITE_AUDIO_EXT ?? 'wav'}`)
      .then((r) => r.arrayBuffer())
      .then((b) => ctx!.decodeAudioData(b))
      .then((b) => {
        buffers[name] = b
        if (name === 'ambient_grill') loop(name, ambient)
        if (name === 'bgm_yakiniku') loop(name, bgmBus)
      })
      .catch(() => console.warn(`audio: ${name} を読み込めません`))
}

/** rate: 再生速度 (音の高さ) / vol: 音量の倍率 */
export function sound(name: keyof typeof CLIPS, rate = 1, vol = 1) {
  const b = buffers[name]
  if (!ctx || !b || opt.mute) return
  const [gain, from, len, gap] = CLIPS[name]
  const now = ctx.currentTime
  if (now - (last[name] ?? -9) < gap) return
  last[name] = now
  const src = ctx.createBufferSource()
  const env = ctx.createGain()
  src.buffer = b
  src.playbackRate.value = rate
  const dur = Math.min(len, b.duration - from) / rate
  env.gain.setValueAtTime(0, now)
  env.gain.linearRampToValueAtTime(gain * vol, now + 0.006)
  env.gain.setValueAtTime(gain * vol, now + dur * 0.6)
  env.gain.linearRampToValueAtTime(0, now + dur)
  src.connect(env).connect(sfxBus)
  src.start(now, from, dur * rate + 0.02)
}

/** 焼けている肉の量に合わせて、炭火のジュージュー音を上げ下げする (0〜1) */
export function sizzleLevel(level: number) {
  if (ctx) ambient.gain.setTargetAtTime(level * 2.8, ctx.currentTime, 0.4)
}
/** 読み込みが済んだ音の名前 (動作確認用) */
export const audioLoaded = () => Object.keys(buffers)
export const audioPaused = (paused: boolean) => ctx && (paused ? ctx.suspend() : ctx.resume())
