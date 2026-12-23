// Installed only on the configured Laterbox site. Other tabs never run this script.
chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.id !== chrome.runtime.id || location.origin !== APP_ORIGIN) return
  if (request.action === 'ping') {
    respond({
      ready: document.documentElement.dataset.laterboxReady === 'true',
      capture: document.documentElement.dataset.captureReady === 'true',
    })
    return
  }
  if (request.action === 'capture') {
    if (location.pathname !== '/capture' || !document.documentElement.dataset.captureReady) return
    window.dispatchEvent(new CustomEvent('laterbox:capture', { detail: request.payload }))
    respond({ received: true })
    return
  }
  const id = crypto.randomUUID()
  function finish(result) {
    clearTimeout(timeout)
    window.removeEventListener('laterbox:response', receive)
    respond(result)
  }
  function receive(event) {
    if (event.detail?.id === id) finish(event.detail.result)
  }
  const timeout = setTimeout(
    () => finish({ error: 'My Box took too long to respond. Retry to check your save.' }),
    20000,
  )
  window.addEventListener('laterbox:response', receive)
  window.dispatchEvent(new CustomEvent('laterbox:request', { detail: { id, request } }))
  return true
})

if (location.origin === APP_ORIGIN) {
  function announce() {
    document.documentElement.dataset.laterboxInstalled = 'true'
    window.dispatchEvent(new Event('laterbox:installed'))
  }
  window.addEventListener('laterbox:detect', announce)
  announce()
}
