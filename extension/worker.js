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
    if (connected?.ready) return chrome.tabs.sendMessage(tabId, request, { frameId: 0 })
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
