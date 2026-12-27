import { execFile } from 'node:child_process'
import { access, copyFile, mkdir, rename, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { modelFiles, workerModelDirectory } from './model-files.js'

const require = createRequire(import.meta.url)
const directory = workerModelDirectory()
await mkdir(directory, { recursive: true })
for (const language of ['eng', 'tgl']) {
  const { langPath } = require('@tesseract.js-data/' + language) as { langPath: string }
  const file = language + '.traineddata.gz'
  await copyFile(join(langPath, file), join(directory, file))
}

// Only request the fixed model files listed in model-files.ts.
const download = promisify(execFile)
for (const [model, files] of Object.entries(modelFiles)) {
  for (const file of files) {
    const target = join(directory, model, file)
    if (await access(target).then(() => true, () => false)) continue
    await mkdir(dirname(target), { recursive: true })
    const partial = target + '.' + process.pid + '.part'
    console.info('Downloading', model, file)
    try {
      await download('curl', ['-fsSL', '--retry', '2', '--max-time', '180', '--proto', '=https',
        'https://huggingface.co/' + model + '/resolve/main/' + file, '-o', partial])
      await rename(partial, target)
    } finally {
      await rm(partial, { force: true })
    }
  }
}
