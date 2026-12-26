import { copyFile, cp } from 'node:fs/promises'

await import('../apps/web/extension/build.js')

const workspaceOutput = new URL('../apps/web/extension/', import.meta.url)
await cp(new URL('unpacked/', workspaceOutput), new URL('./unpacked/', import.meta.url), { recursive: true })
await copyFile(new URL('laterbox.zip', workspaceOutput), new URL('./laterbox.zip', import.meta.url))
