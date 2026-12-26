// Explicit download step. No user input is ever included in these URLs.
import { mkdir, rename, access, copyFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import english from '@tesseract.js-data/eng'
import tagalog from '@tesseract.js-data/tgl'

const directory = new URL('./models/', import.meta.url)
await mkdir(directory, { recursive: true })
for (const {code, langPath} of [english,tagalog]) {
  const file = code + '.traineddata.gz'
  await copyFile(langPath + '/' + file, new URL(file, directory))
}
const download = promisify(execFile)
const shared = ['config.json','tokenizer.json','tokenizer_config.json']
for (const [model, files] of Object.entries({
  'Xenova/whisper-tiny.en': ['preprocessor_config.json','generation_config.json',
    'onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx'],
  'Xenova/all-MiniLM-L6-v2': ['onnx/model_quantized.onnx'],
})) {
  const folder = fileURLToPath(new URL('./models/' + model, import.meta.url))
  await mkdir(folder + '/onnx', { recursive: true })
  for (const file of [...shared,...files]) {
    const target = folder + '/' + file
    if (await access(target).then(() => true, () => false)) continue
    console.log('Downloading', model, file)
    await download('curl', ['-fsSL','--retry','2','--max-time','180','--proto','=https',
      'https://huggingface.co/' + model + '/resolve/main/' + file, '-o', target + '.part'])
    await rename(target + '.part',target)
  }
}
