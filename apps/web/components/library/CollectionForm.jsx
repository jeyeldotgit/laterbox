import { useState } from 'react'
import { useNavigate } from 'react-router'
import { collectionIcons, colors } from '../../utils/links'
import Icon from '../Icon'

export default function CollectionForm({ item, collections, busy, change, setError, close, base }) {
  const [color, setColor] = useState(item?.color || colors.Lime)
  const [icon, setIcon] = useState(item?.icon || 'folder')
  const navigate = useNavigate()

  async function submit(event) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name').trim()
    if (!name) return setError('Enter a collection name.')
    if (
      collections.some(
        (group) => group.id !== item?.id && group.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return setError('Choose a different collection name.')
    }
    const fields = { name, icon, color }
    const id = item?.id || crypto.randomUUID()
    const saved = item
      ? await change('collections', 'update', item, fields)
      : await change('collections', 'add', { id, ...fields })
    if (saved) {
      close()
      navigate(base + '/collections/' + id)
    }
  }

  async function remove() {
    if (!confirm('Delete this collection? All saved items will be kept.')) return
    if (await change('collections', 'delete', item)) {
      close()
      navigate(base, { replace: true })
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-5">
        <label>
          Name
          <input
            autoFocus
            required
            name="name"
            maxLength="60"
            defaultValue={item?.name}
            placeholder="Weekend reads"
          />
        </label>
        <fieldset className="choices">
          <legend>Color</legend>
          {Object.entries(colors).map(([name, value]) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              aria-pressed={color === value}
              style={{ background: value }}
              onClick={() => setColor(value)}
            >
              {color === value && <Icon name="check" />}
            </button>
          ))}
        </fieldset>
        <fieldset className="choices">
          <legend>Icon</legend>
          {collectionIcons.map((name) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              aria-pressed={icon === name}
              style={{ background: name === icon ? color : 'white' }}
              onClick={() => setIcon(name)}
            >
              <Icon name={name} />
            </button>
          ))}
        </fieldset>
        <button className="btn primary">{item ? 'Save changes' : 'Create collection'}</button>
        {item && (
          <button type="button" onClick={remove}>
            <Icon name="trash" />
            Delete collection
          </button>
        )}
      </fieldset>
    </form>
  )
}
