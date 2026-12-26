import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../services/supabase'
import '../styles/auth.css'
import Brand from '../components/Brand'
import { useSession } from '../hooks/session'
import { Navigate } from 'react-router'

function Envelope() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      fill="#fff6e5"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinejoin="round"
    >
      <g transform="rotate(-9 16 16)">
        <rect x="2" y="7" width="27" height="20" rx="3" />
        <path d="m3 9 12.5 10L28 9M3 26l9-10m16 10-9-10" />
      </g>
      <path fill="#cff45e" strokeWidth="1.7" d="M25 1q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7Z" />
    </svg>
  )
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" strokeWidth="6">
      <path stroke="#ff5a36" d="M5.3 10.6A12 12 0 0 1 24.5 7.5" />
      <path stroke="#ffbe24" d="M5.4 21.6a12 12 0 0 1 0-11.2" />
      <path stroke="#48ab61" d="M5.3 21.4A12 12 0 0 0 24 25" />
      <path stroke="#2f4bff" d="M23.6 25.3Q28 22 28 16H16" />
    </svg>
  )
}

export default function Auth() {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const emailInput = useRef(null)

  function toggleEmail() {
    setError('')
    setExpanded(!expanded)
    if (!expanded) requestAnimationFrame(() => emailInput.current?.focus({ preventScroll: true }))
  }

  async function authenticate(provider) {
    if (!supabase)
      return setError('Account sync needs Supabase setup. You can still use this browser below.')
    setBusy(provider)
    setError('')
    const redirectTo = location.origin + '/box'
    try {
      if (provider === 'google') {
        const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } })
        if (error) setError(error.message)
      } else {
        const email = emailInput.current.value.trim()
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
        })
        if (error) setError(error.message)
        else setConfirmation(email)
      }
    } catch {
      setError('Could not connect. Try again in a moment.')
    } finally {
      setBusy('')
    }
  }

  const user = useSession()
  if (user) return <Navigate replace to="/box" />
  return (
    <div className="wrap auth">
      <header className="flex items-center">
        <Brand />
      </header>
      <main>
        <div className="poster">
          <img src="/mascot.svg" alt="" />
          <h2>
            One box.
            <br />
            Every device.
          </h2>
        </div>
        <section>
          {confirmation ? (
            <>
              <h1>
                Check your <b>inbox.</b>
              </h1>
              <p role="status">
                Open the magic link sent to <strong>{confirmation}</strong> to access My Box.
              </p>
              <button onClick={() => setConfirmation('')}>Use another email</button>
            </>
          ) : (
            <>
              <h1>
                Get <b>started.</b>
              </h1>
              <p>Sign in or create an account to sync your links across devices.</p>
              <button
                className="btn primary"
                disabled={!!busy}
                aria-controls="email-form"
                aria-expanded={expanded}
                onClick={toggleEmail}
              >
                <Envelope />
                Continue with Email
              </button>
              <div id="email-form" className="email-panel" inert={!expanded}>
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    authenticate('email')
                  }}
                >
                  <label>
                    Email address
                    <input
                      ref={emailInput}
                      type="email"
                      name="email"
                      autoComplete="email"
                      required
                      disabled={!expanded || !!busy}
                      placeholder="you@example.com"
                    />
                  </label>
                  <button className="btn send" disabled={!expanded || !!busy}>
                    {busy === 'email' ? 'Sending…' : 'Send magic link'}
                  </button>
                </form>
              </div>
              <button className="btn google" disabled={!!busy} onClick={() => authenticate('google')}>
                <GoogleMark />
                {busy === 'google' ? 'Connecting…' : 'Continue with Google'}
              </button>
              {error && (
                <div className="mt-5" role="alert">
                  {error}
                </div>
              )}
            </>
          )}
        </section>
      </main>
      <div className="py-7 text-center">
        <Link to="/onboarding">Continue on this device only</Link>
      </div>
    </div>
  )
}
