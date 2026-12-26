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

function ProcessingPreference({ user, profile, save }) {
  const provider = import.meta.env.VITE_AI_PROVIDER_NAME?.trim()
  const enabled = !!user && profile.ai_processing
  return (
    <section className="processing-preference">
      <h3>AI processing</h3>
      <p id="processing-details">
        {!user
          ? 'Device-only saves stay here. Only saves you import into an account can use AI processing.'
          : provider
            ? `If you turn this on, Laterbox may send images, voice memos, saved text, tags, collection names and queries from this account to ${provider} for text recognition, English transcription, organization suggestions, search and Ask My Box. Questions use excerpts from your active saves. This includes existing active saves. Device-only saves stay local until you import them.`
            : 'AI processing is unavailable. No AI provider is configured for this app.'}
      </p>
      {user && (provider || enabled) && (
        <>
          <p id="processing-opt-out">
            Turning this off stops new requests and deletes extracted text, corrections and pending suggestions. Your original saves stay intact.
            Saving and keyword search still work.
          </p>
          <button
            className="read-switch"
            role="switch"
            aria-checked={enabled}
            aria-describedby="processing-details processing-opt-out"
            onClick={() => save({ ai_processing: !enabled })}
          >
            Allow AI processing for this account
            <span />
          </button>
        </>
      )}
    </section>
  )
}

export default function Preferences({ profile, user, collections, save }) {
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
      <ProcessingPreference {...{ user, profile, save }} />
    </>
  )
}
