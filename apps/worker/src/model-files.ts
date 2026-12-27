import { execFile } from 'node:child_process'
import { access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const commonFiles = ['config.json', 'tokenizer.json', 'tokenizer_config.json']
export const modelFiles = {
  'Xenova/whisper-tiny.en': [...commonFiles, 'preprocessor_config.json', 'generation_config.json',
    'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'],
  'Xenova/all-MiniLM-L6-v2': [...commonFiles, 'onnx/model_quantized.onnx'],
}

export const ocrFiles = ['eng.traineddata.gz', 'tgl.traineddata.gz']

export function workerModelDirectory(env = process.env) {
  return env.WORKER_MODEL_PATH
    ? resolve(env.WORKER_MODEL_PATH)
    : fileURLToPath(new URL('../models/', import.meta.url))
}

export async function checkWorkerModels(directory: string) {
  await promisify(execFile)('ffmpeg', ['-version'])
  const files = [...ocrFiles, ...Object.entries(modelFiles).flatMap(([model, assets]) =>
    assets.map(file => join(model, file)))]
  await Promise.all(files.map(async file => {
    try {
      await access(join(directory, file))
    } catch (cause) {
      throw new Error('Missing worker model ' + file + '. Run npm run models -w @laterbox/worker.', { cause })
    }
  }))
}
