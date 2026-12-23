import Icon from '../Icon'

function Options({ label, options, value, choose }) {
  return (
    <fieldset className="preference">
      <legend>{label}</legend>
      <div className="option-row">
        {options.map(([key, name, icon]) => (
          <button key={key} aria-pressed={key === value} onClick={() => choose(key)}>
            <Icon name={icon} />
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export default function Preferences({ profile, collections, save }) {
  return (
    <>
      <Options
        label="Theme"
        options={[
          ['light', 'Light', 'sun'],
          ['dark', 'Dark', 'moon'],
          ['system', 'System', 'browser'],
        ]}
        value={profile.theme}
        choose={(theme) => save({ theme })}
      />
      <Options
        label="Default view"
        options={[
          ['grid', 'Grid', 'grid'],
          ['list', 'Shelf', 'list'],
        ]}
        value={profile.library_view}
        choose={(library_view) => save({ library_view })}
      />
      <div className="settings-fields">
        <label>
          Default sorting
          <select value={profile.sort_order} onChange={(e) => save({ sort_order: e.target.value })}>
            <option>Newest first</option>
            <option>Oldest first</option>
            <option>Alphabetical</option>
          </select>
        </label>
        <label>
          Default collection
          <select
            value={profile.default_collection_id || ''}
            onChange={(e) => save({ default_collection_id: e.target.value || null })}
          >
            <option value="">No collection</option>
            {collections.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        className="read-switch"
        role="switch"
        aria-checked={profile.auto_read}
        onClick={() => save({ auto_read: !profile.auto_read })}
      >
        Mark links as read when I open them
        <span />
      </button>
    </>
  )
}
