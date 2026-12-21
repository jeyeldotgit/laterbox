import { origin } from './config.js'

const form = document.querySelector('form')
const tags = form.elements.tags
const collection = form.elements.collection
const status = document.querySelector('#status')
const error = document.querySelector('[role=alert]')
const box = document.querySelector('#box')
const submit = document.querySelector('#submit')
const retry = document.querySelector('#retry')
const tick = document.querySelector('#tick')
let saved

box.href = origin + '/extension'
document.querySelector('#close').onclick = () => window.close()

async function send(request) {
  error.hidden = true
  const result = await chrome.runtime.sendMessage(request).catch(() => null)
  if (result && !result.error) return result
  error.textContent = result?.error || 'Laterbox could not connect. Try again.'
  error.hidden = false
}

async function save() {
  retry.hidden = true
  status.textContent = 'Saving…'
  saved = await send({ action: 'save' })
  if (!saved) {
    status.textContent = 'Couldn’t save'
    retry.hidden = false
    return
  }
  tick.hidden = false
  status.textContent = saved.existing ? 'Already saved' : 'Saved to My Box'
  document.querySelector('#destination').textContent = saved.owner
    ? 'Saved to your account'
    : 'Saved on this device only'
  document.querySelector('#title').textContent = saved.title || saved.url
  document.querySelector('#domain').textContent = new URL(saved.url).hostname
  document.querySelector('#page').hidden = false
  document.querySelector('#restore').hidden = !saved.archived
  box.href = origin + (saved.owner ? '/box' : '/local') + (saved.archived ? '/archive' : '')
  tags.value = saved.tags.join(', ')
  if (!saved.collections) {
    collection.disabled = true
    collection.add(new Option('Collections unavailable', saved.collection))
  } else collection.add(new Option('No collection', ''))
  for (const group of saved.collections || []) collection.add(new Option(group.name, group.id))
  collection.value = saved.collection
  form.hidden = false
}

function changes() {
  const patch = {}
  if (tags.value !== saved.tags.join(', ')) patch.tags = tags.value
  if (saved.collections && collection.value !== saved.collection) patch.collection = collection.value
  if (form.elements.restore.checked) patch.restore = true
  return patch
}

form.oninput = () => {
  submit.textContent = Object.keys(changes()).length ? 'Save changes' : 'Done'
}
form.onsubmit = async (event) => {
  event.preventDefault()
  const patch = changes()
  if (!Object.keys(patch).length) return window.close()
  for (const field of form.elements) field.disabled = true
  submit.textContent = 'Saving…'
  const result = await send({ action: 'edit', url: saved.url, owner: saved.owner, ...patch })
  if (result) return window.close()
  for (const field of form.elements) field.disabled = false
  collection.disabled = !saved.collections
  submit.textContent = 'Save changes'
}
retry.onclick = save
save()
