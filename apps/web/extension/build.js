import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { zipSync } from 'fflate'
import { loadEnv } from 'vite'

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url))
const env = loadEnv('production', repoRoot, 'VITE_LATERBOX_URL')
const url = new URL(env.VITE_LATERBOX_URL || 'http://127.0.0.1:5173')
if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Expected a web origin')
const origin = url.origin
const pattern = url.protocol + '//' + url.hostname + '/*'
const manifest = JSON.parse(await readFile(new URL('./manifest.json', import.meta.url), 'utf8'))
manifest.host_permissions = [pattern]
manifest.content_scripts = [{ matches: [pattern], js: ['bridge.js'] }]
manifest.icons = {}
const files = {}
for (const name of ['worker.js', 'popup.html', 'popup.css', 'popup.js']) {
  files[name] = await readFile(new URL(name, import.meta.url))
}
files['config.js'] = Buffer.from(
  'export const {origin,pattern} = ' + JSON.stringify({ origin, pattern }),
)
files['bridge.js'] = Buffer.from(
  'const APP_ORIGIN = ' +
    JSON.stringify(origin) +
    ';\n' +
    (await readFile(new URL('./bridge.js', import.meta.url), 'utf8')),
)
files['box.svg'] = await readFile(new URL('../public/box.svg', import.meta.url))
for (const size of [16, 32, 48, 128]) {
  const icon = 'box-' + size + '.png'
  manifest.icons[size] = icon
  files[icon] = new Resvg(files['box.svg'], { fitTo: { mode: 'width', value: size } }).render().asPng()
}
for (const font of ['dm-sans', 'bricolage-grotesque']) {
  const pkg = '@fontsource-variable/' + font
  const fontFile = import.meta.resolve(pkg + '/files/' + font + '-latin-wght-normal.woff2')
  files[font + '.woff2'] = await readFile(new URL(fontFile))
  files[font + '-LICENSE.txt'] = await readFile(new URL(import.meta.resolve(pkg + '/LICENSE')))
}
files['manifest.json'] = Buffer.from(JSON.stringify(manifest, null, 2))
const unpacked = new URL('./unpacked/', import.meta.url)
await mkdir(unpacked, { recursive: true })
for (const [name, data] of Object.entries(files)) await writeFile(new URL(name, unpacked), data)
await writeFile(new URL('./laterbox.zip', import.meta.url), zipSync(files))
console.log('Built Laterbox extension for ' + origin)
