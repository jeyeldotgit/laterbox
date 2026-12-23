import { origin, pattern } from './config.js'

async function findApp() {
  const tabs = await chrome.tabs.query({ url: pattern })
  for (const tab of tabs) {
    if (!tab.url || new URL(tab.url).origin !== origin || tab.discarded) continue
    // Tabs opened before installation do not have the content script.
    const connected = await chrome.tabs
      .sendMessage(tab.id, { action: 'ping' }, { frameId: 0 })
      .catch(() => false)
    if (connected) return tab
  }
  return chrome.tabs.create({ url: origin + '/extension', active: false })
}

async function send(tabId, request) {
  // A newly opened app tab needs time to load and restore its session.
  for (let attempt = 0; attempt < 50; attempt++) {
    const connected = await chrome.tabs
      .sendMessage(tabId, { action: 'ping' }, { frameId: 0 })
      .catch(() => null)
    if (request.action === 'capture' ? connected?.capture : connected?.ready)
      return chrome.tabs.sendMessage(tabId, request, { frameId: 0 })
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error('App unavailable')
}

async function run(request) {
  if (request.action === 'save') {
    const [source] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!source?.url || !/^https?:\/\//.test(source.url)) {
      return { error: 'Open a web page first. Browser settings and new tabs can’t be saved.' }
    }
    request.url = source.url
    request.title = source.title
  }
  const app = await findApp()
  const result = await send(app.id, request)
  if (!result) throw new Error('No response')
  return { ...result, url: request.url, title: request.title }
}

chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.url !== chrome.runtime.getURL('popup.html')) return
  run(request).then(respond, () => respond({ error: 'Open or refresh Laterbox, then try again.' }))
  return true
})

chrome.runtime.onInstalled.addListener(() => {
  const documentUrlPatterns = ['http://*/*', 'https://*/*']
  chrome.contextMenus.create({
    id: 'save',
    title: 'Save to Laterbox',
    contexts: ['selection', 'image'],
    documentUrlPatterns,
  })
  chrome.contextMenus.create({
    id: 'screenshot',
    title: 'Save screenshot to Laterbox',
    contexts: ['page', 'action'],
    documentUrlPatterns,
  })
})

// Runs only after a context-menu click in the active tab. Prefer the image
// bytes when the page allows it. Otherwise crop its visible bounds locally.
async function inspectImage(src) {
  const element = Array.from(document.images).find(
    (img) => img.currentSrc === src || img.src === src,
  )
  try {
    if (!element) return null
    const canvas = document.createElement('canvas')
    canvas.width = element.naturalWidth
    canvas.height = element.naturalHeight
    if (!canvas.width || !canvas.height || canvas.width * canvas.height > 20000000)
      throw new Error()
    canvas.getContext('2d').drawImage(element, 0, 0)
    const image = canvas.toDataURL('image/png')
    if (image.length < 13981000) return { image }
  } catch {
    // Many third-party images cannot be read by canvas.
  }
  const { x, y, width, height } = element.getBoundingClientRect()
  if (x < 0 || y < 0 || x + width > innerWidth || y + height > innerHeight || !width || !height)
    return null
  return { rect: [x / innerWidth, y / innerHeight, width / innerWidth, height / innerHeight] }
}

async function screenshot(tab, rect) {
  const [active] = await chrome.tabs.query({ active: true, windowId: tab.windowId })
  if (active?.id !== tab.id) throw new Error()
  const data = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' })
  if (!rect) return data
  const bitmap = await createImageBitmap(await (await fetch(data)).blob())
  const [x, y, w, h] = rect.map((value, i) =>
    Math.round(value * (i % 2 ? bitmap.height : bitmap.width)),
  )
  const canvas = new OffscreenCanvas(w, h)
  canvas.getContext('2d').drawImage(bitmap, -x, -y)
  bitmap.close()
  const blob = await canvas.convertToBlob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

async function capture(info, tab) {
  if (info.menuItemId === 'screenshot')
    return { image: await screenshot(tab), filename: 'Screenshot.png' }
  if (info.selectionText) return { selection: info.selectionText, source: info.pageUrl }
  if (info.srcUrl) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: inspectImage,
      args: [info.srcUrl],
    })
    if (result?.image) return { image: result.image, filename: 'Image.png' }
    if (result?.rect)
      return {
        image: await screenshot(tab, result.rect),
        filename: 'Image.png',
        warning: 'Review the visible crop before saving.',
      }
  }
  throw new Error()
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let payload
  try {
    payload = await capture(info, tab)
  } catch {
    const source = /^https?:\/\//.test(info.srcUrl) ? info.srcUrl : info.pageUrl
    payload = { source, warning: 'Image unavailable. Save the link or paste a screenshot instead.' }
  }
  const app = await chrome.tabs.create({ url: origin + '/capture?extension' })
  // The review page displays a retry message if the bridge cannot connect.
  await send(app.id, { action: 'capture', payload }).catch(() => null)
})
