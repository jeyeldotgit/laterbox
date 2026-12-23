import { supabase } from './supabase'
import { imageTypes, maxBytes, preparePdf } from '../utils/attachments'

export async function prepareAttachment(file) {
  if (file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name)))
    return preparePdf(file)
  if (!imageTypes.includes(file.type) || file.size > maxBytes)
    throw new Error('Choose a JPEG, PNG, WebP or PDF up to 10 MB.')
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const signature = String.fromCharCode(...header)
  const matches = {
    'image/png': signature.startsWith('\x89PNG\r\n\x1a\n'),
    'image/jpeg': signature.startsWith('\xff\xd8\xff'),
    'image/webp': signature.startsWith('RIFF') && signature.slice(8) === 'WEBP',
  }
  if (!matches[file.type]) throw new Error('This file does not match its image type.')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const thumb = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8))
  if (!thumb) throw new Error('Could not create a thumbnail.')
  return { type: 'image', original: file, thumb }
}

function localAsset(mode, run) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('laterbox-images', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('images')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('images', mode)
      const result = run(tx.objectStore('images'))
      tx.oncomplete = () => resolve(result.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}

const bucket = () => supabase.storage.from('inbox-images')
const parts = ['original', 'thumb']

export async function readAsset(owner, asset, part) {
  if (!owner) {
    const pair = await localAsset('readonly', (store) => store.get(asset))
    return pair[part]
  }
  const { data, error } = await bucket().download(owner + '/' + asset + '/' + part)
  if (error) throw error
  return data
}

export async function removeAsset(owner, asset) {
  if (!owner) return localAsset('readwrite', (store) => store.delete(asset))
  const { error } = await bucket().remove(parts.map((part) => owner + '/' + asset + '/' + part))
  if (error) throw error
}

export async function writeAsset(owner, asset, pair) {
  if (!owner) return localAsset('readwrite', (store) => store.put(pair, asset))
  for (const part of parts) {
    if (!pair[part]) continue
    const { error } = await bucket().upload(owner + '/' + asset + '/' + part, pair[part], {
      contentType: pair[part].type,
    })
    if (error) throw error
  }
}
