import { useRef } from 'react'
import { checklistRows } from '../../utils/items'
import Icon from '../Icon'

export default function ChecklistEditor({ rows, setRows }) {
  const list = useRef(null)
  function update(index, patch) {
    setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }
  function add(index) {
    setRows([...rows.slice(0, index), ...checklistRows(''), ...rows.slice(index)])
    requestAnimationFrame(() => list.current?.querySelectorAll('input[type=text]')[index]?.focus())
  }
  return (
    <div ref={list}>
      {rows.map((row, index) => (
        <div className="check-row" key={row.id}>
          <input
            type="checkbox"
            aria-label={'Complete item ' + (index + 1)}
            checked={row.checked}
            onChange={(e) => update(index, { checked: e.target.checked })}
          />
          <input
            type="text"
            aria-label={'Item ' + (index + 1)}
            placeholder="List item"
            autoFocus={!index}
            data-focus={!index || undefined}
            value={row.text}
            onChange={(e) => update(index, { text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.metaKey && !e.ctrlKey) {
                e.preventDefault()
                add(index + 1)
              }
            }}
          />
          <button
            type="button"
            aria-label={'Remove item ' + (index + 1)}
            onClick={() =>
              setRows(rows.length === 1 ? checklistRows('') : rows.filter((r) => r.id !== row.id))
            }
          >
            <Icon name="close" />
          </button>
        </div>
      ))}
      <button className="mt-3" type="button" onClick={() => add(rows.length)}>
        <Icon name="plus" />
        Add row
      </button>
    </div>
  )
}
