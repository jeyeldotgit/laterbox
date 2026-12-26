import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const worker = readFileSync(new URL('../apps/web/extension/worker.js', import.meta.url), 'utf8').replace(
  "import { origin, pattern } from './config.js'",
  '',
)

function setup(imageResult) {
  const menus = []
  const drafts = []
  const origin = 'https://laterbox.example'
  const source = { id: 1, windowId: 1 }
  const chrome = {
    runtime: { onInstalled: { addListener: (fn) => fn() }, onMessage: { addListener() {} } },
    contextMenus: {
      create: (menu) => menus.push(menu),
      onClicked: {
        addListener: (fn) => {
          chrome.click = fn
        },
      },
    },
    scripting: { executeScript: async () => [{ result: imageResult }] },
    tabs: {
      query: async () => [source],
      captureVisibleTab: async () => 'data:image/png;base64,fixture',
      create: async ({ url }) => {
        assert.equal(url, origin + '/capture?extension')
        return { id: 2 }
      },
      sendMessage: async (id, message) => {
        assert.equal(id, 2)
        if (message.action === 'ping') return { capture: true }
        assert.equal(message.action, 'capture')
        drafts.push(message.payload)
        return { received: true }
      },
    },
  }
  runInNewContext(worker, { chrome, origin })
  return { menus, drafts, click: (info) => chrome.click(info, source) }
}

test('extension sends selected text with source to a new review tab', async () => {
  const { menus, click, drafts } = setup()
  assert.ok(menus.some((menu) => menu.contexts.includes('selection')))
  await click({
    menuItemId: 'save',
    selectionText: 'Read again',
    pageUrl: 'https://example.org/article',
  })
  assert.equal(drafts[0].selection, 'Read again')
  assert.equal(drafts[0].source, 'https://example.org/article')
})

test('screenshots and images arrive as drafts, unavailable images offer the original URL', async () => {
  const { click, drafts } = setup({ image: 'data:image/png;base64,image' })
  await click({ menuItemId: 'screenshot' })
  await click({ menuItemId: 'save', srcUrl: 'https://example.org/photo' })
  assert.equal(drafts[0].filename, 'Screenshot.png')
  assert.equal(drafts[1].filename, 'Image.png')
  const fallback = setup(null)
  await fallback.click({ menuItemId: 'save', srcUrl: 'https://example.org/photo' })
  assert.equal(fallback.drafts[0].source, 'https://example.org/photo')
  assert.ok(fallback.drafts[0].warning)
})
