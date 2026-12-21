// Cloudflare Workers Static Assets 用。開発用の WAV は変更しない。
import { execFileSync } from 'node:child_process'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { build } from 'vite'

const root = 'dist/site'
const base = '/kcal-grill/'
const outDir = root + base
await build({
  base,
  define: { 'import.meta.env.VITE_AUDIO_EXT': JSON.stringify('mp3') },
  build: { outDir, copyPublicDir: false },
})
await mkdir(outDir + 'audio', { recursive: true })
for (const file of await readdir('public/audio')) {
  if (!file.endsWith('.wav')) continue
  execFileSync('ffmpeg', [
    '-nostdin', '-loglevel', 'error', '-y', '-i', 'public/audio/' + file,
    '-codec:a', 'libmp3lame', '-b:a', '128k', outDir + 'audio/' + file.replace(/\.wav$/, '.mp3'),
  ])
}
await writeFile(root + '/_redirects', `/ ${base} 302\n/kcal-grill ${base} 301\n`)
