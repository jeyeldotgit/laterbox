import { Link } from 'react-router'
import { exportBookmarks } from '../../utils/export'
import Icon from '../Icon'

export default function Account({ user, logout, signedIn, links, collections, base }) {
  const bookmarks = links.filter(item => item.url)
  return (
    <div className="account-settings">
      <h2>Export bookmarks</h2>
      <p>Download all saved links, including archived links, tags and notes.</p>
      <div className="flex flex-wrap gap-3">
        {['json', 'csv'].map((format) => (
          <button
            className="btn"
            key={format}
            disabled={!bookmarks.length}
            onClick={() => exportBookmarks(bookmarks, collections, format)}
          >
            <Icon name="download" />
            {format.toUpperCase()}
          </button>
        ))}
      </div>
      <hr />
      <h2>Help</h2>
      <div className="flex flex-wrap gap-5">
        <Link to={'/onboarding?replay=' + base.slice(1)}>Replay onboarding</Link>
        <a target="_blank" rel="noreferrer" href="https://github.com/jeyeldotgit/laterbox/issues/new">
          Give feedback on GitHub
        </a>
      </div>
      <hr />
      <h2>Account</h2>
      {user ? (
        <>
          <p>
            {user.email} · {user.app_metadata?.provider === 'google' ? 'Google' : 'Email magic link'}
          </p>
          <div className="flex flex-wrap gap-4">
            <button className="btn dark" onClick={() => logout()}>
              <Icon name="logout" />
              Log out
            </button>
            <button onClick={() => logout('global')}>Log out of all devices</button>
          </div>
        </>
      ) : (
        <>
          <p>This library is saved in your browser on this device.</p>
          <Link to={signedIn ? '/box' : '/auth'}>
            {signedIn ? 'Open my account' : 'Sign in to sync your box'}
          </Link>
        </>
      )}
    </div>
  )
}
