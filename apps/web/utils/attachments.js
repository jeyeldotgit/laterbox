export const maxBytes = 10 * 1024 * 1024
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
export const attachmentTypes = [...imageTypes, 'application/pdf']
export const recordingTypes = ['audio/webm', 'audio/mp4', 'audio/ogg']
export const formats = 'JPEG, PNG, WebP or PDF · 10 MB max'

export async function preparePdf(file) {
  if (!file.size || file.size > maxBytes || (await file.slice(0, 5).text()) !== '%PDF-')
    throw new Error('Choose a valid PDF up to 10 MB.')
  return {
    type: 'pdf',
    original:
      file.type === 'application/pdf'
        ? file
        : new File([file], file.name, { type: 'application/pdf' }),
  }
}

export function duration(ms) {
  const seconds = Math.floor(ms / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function fileSize(bytes) {
  return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.ceil(bytes / 1024) + ' KB'
}
