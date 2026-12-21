import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
import { zipSync } from 'fflate'
import { loadEnv } from 'vite'

const env = loadEnv('production', process.cwd(), 'VITE_LATERBOX_URL')
const url = new URL(env.VITE_LATERBOX_URL || 'http://127.0.0.1:5173')
if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Expected a web origin')
const origin = url.origin
const pattern = url.protocol + '//' + url.hostname + '/*'
const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'))
manifest.host_permissions = [pattern]
manifest.content_scripts = [{ matches: [pattern], js: ['bridge.js'] }]
manifest.icons = {}
const files = {}
for (const name of ['worker.js', 'popup.html', 'popup.css', 'popup.js']) {
  files[name] = await readFile('extension/' + name)
}
files['config.js'] = Buffer.from(
  'export const {origin,pattern} = ' + JSON.stringify({ origin, pattern }),
)
files['bridge.js'] = Buffer.from(
  'const APP_ORIGIN = ' +
    JSON.stringify(origin) +
    ';\n' +
    (await readFile('extension/bridge.js', 'utf8')),
)
files['box.svg'] = await readFile('public/box.svg')
for (const size of [16, 32, 48, 128]) {
  const icon = 'box-' + size + '.png'
  manifest.icons[size] = icon
  files[icon] = new Resvg(files['box.svg'], { fitTo: { mode: 'width', value: size } }).render().asPng()
}
for (const font of ['dm-sans', 'bricolage-grotesque']) {
  const dir = 'node_modules/@fontsource-variable/' + font
  files[font + '.woff2'] = await readFile(dir + '/files/' + font + '-latin-wght-normal.woff2')
  files[font + '-LICENSE.txt'] = await readFile(dir + '/LICENSE')
}
files['manifest.json'] = Buffer.from(JSON.stringify(manifest, null, 2))
await mkdir('extension/unpacked', { recursive: true })
for (const [name, data] of Object.entries(files)) await writeFile('extension/unpacked/' + name, data)
await writeFile('extension/laterbox.zip', zipSync(files))
console.log('Built Laterbox extension for ' + origin)
