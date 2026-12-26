import { useState } from 'react'
import { useOutletContext } from 'react-router'
import Icon from '../components/Icon'
import Avatar, { avatars } from '../components/settings/Avatar'
import InterestPicker from '../components/InterestPicker'
import Preferences from '../components/settings/Preferences'
import Account from '../components/settings/Account'
import Extension from '../components/settings/Extension'
import { interests } from '../utils/interests'
import '../styles/settings.css'

const sections = [
  ['Profile', 'person'],
  ['Preferences', 'settings'],
  ['App & extension', 'browser'],
  ['Account & data', 'box'],
]

export default function Settings() {
  const context = useOutletContext()
  const { profile, user, links, collections, saving, updateSettings } = context
  const [tab, setTab] = useState('Profile')
  const [name, setName] = useState(profile.display_name)
  const [avatar, setAvatar] = useState(profile.avatar)
  const [choices, setChoices] = useState(() =>
    interests.filter((topic) => profile.interests.includes(topic.name)),
  )
  const [createGroups, setCreateGroups] = useState(false)
  const [saved, setSaved] = useState(false)
  const photo = user?.user_metadata?.avatar_url
  const labels = photo ? { ...avatars, google: 'Google photo' } : avatars
  const stats = [
    ['Saved', links.length],
    ['Favorites', links.filter((item) => item.favorite).length],
    ['Read', links.filter((item) => item.read).length],
  ]
  const newTopics = choices.filter(
    (topic) =>
      !profile.interests.includes(topic.name) &&
      !collections.some((group) => group.name.toLowerCase() === topic.name.toLowerCase()),
  )
  const dirty =
    name.trim() !== profile.display_name ||
    avatar !== profile.avatar ||
    choices.length !== profile.interests.length ||
    choices.some((topic) => !profile.interests.includes(topic.name))
  const memberSince =
    user && new Date(user.created_at).toLocaleDateString('en', { month: 'long', year: 'numeric' })

  async function save(patch, topics, create) {
    setSaved(false)
    const success = await updateSettings(patch, topics, create)
    if (success) setSaved(true)
    return success
  }

  async function submit(event) {
    event.preventDefault()
    if (await save({ display_name: name.trim(), avatar }, choices, createGroups && !!newTopics.length)) {
      setName(name.trim())
      setCreateGroups(false)
    }
  }

  return (
    <div className="settings-page">
      <div className="box-heading">
        <h1>
          <div>
            Profile &amp; <b>Settings</b>
          </div>
        </h1>
      </div>
      <div className="profile-banner">
        <Avatar key={avatar} kind={avatar} photo={photo} />
        <div className="identity">
          <h2>{name.trim() || user?.email?.split('@')[0] || 'Guest'}</h2>
          <p>{user ? 'Member since ' + memberSince : 'This device only'}</p>
        </div>
        <dl>
          {stats.map(([label, count]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="settings-tabs" role="group" aria-label="Settings sections">
        {sections.map(([label, icon]) => (
          <button
            key={label}
            aria-pressed={tab === label}
            onClick={() => {
              setTab(label)
              setSaved(false)
            }}
          >
            <Icon name={icon} />
            {label}
          </button>
        ))}
      </div>
      <fieldset className="settings-panel" key={tab} disabled={saving}>
        {tab === 'Profile' && (
          <form onSubmit={submit}>
            <div className="profile-fields">
              <label>
                Display name
                <input
                  maxLength={40}
                  value={name}
                  autoComplete="nickname"
                  placeholder="Your nickname"
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <fieldset>
                <legend>Avatar</legend>
                <div className="avatars">
                  {Object.entries(labels).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      title={label}
                      aria-label={label}
                      aria-pressed={key === avatar}
                      onClick={() => setAvatar(key)}
                    >
                      <Avatar kind={key} photo={photo} />
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            <hr />
            <h2>Interests</h2>
            <InterestPicker choices={choices} setSelected={setChoices} />
            {newTopics.length > 0 && (
              <label className="make-collections">
                <input
                  type="checkbox"
                  checked={createGroups}
                  onChange={(e) => setCreateGroups(e.target.checked)}
                />
                Create collections for new interests
              </label>
            )}
            <div className="settings-save">
              <span role="status">{saving ? 'Saving…' : saved && !dirty ? 'Profile saved' : ''}</span>
              <button className="btn primary" disabled={!dirty || saving}>
                Save changes
              </button>
            </div>
          </form>
        )}
        {tab === 'Preferences' && (
          <>
            <Preferences {...{ profile, user, collections, save }} />
            <span className="preference-status" role="status">
              {saving ? 'Saving…' : saved ? 'Preferences saved' : ''}
            </span>
          </>
        )}
        {tab === 'App & extension' && <Extension />}
        {tab === 'Account & data' && <Account {...context} />}
      </fieldset>
    </div>
  )
}
