import { useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import Brand from '../components/Brand'
import Icon from '../components/Icon'
import BoxScene from '../components/onboarding/BoxScene'
import { ExtensionStep } from '../components/onboarding/ExtensionOffer'
import { useSession } from '../hooks/session'
import { useProfile } from '../hooks/useProfile'
import { useDraft } from '../hooks/usePreview'
import { advance } from '../services/onboarding'
import { normalize } from '../utils/links'
import { interests } from '../utils/interests'
import '../styles/onboarding.css'

export default function Onboarding() {
  const user = useSession()
  return <Setup key={user?.id || 'local'} user={user} />
}

function Setup({ user }) {
  const { profile, setProfile, failed } = useProfile(user)
  const [finished, setFinished] = useState(false)
  const [busy, setBusy] = useState(false)
  const [catching, setCatching] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState([])
  const panel = useRef(null)
  const previousHeight = useRef(0)
  const destination = user ? '/box' : '/local'
  const step = profile?.onboarding_step
  useLayoutEffect(() => {
    if (!panel.current) return
    const main = panel.current.closest('main')
    const height = main.offsetHeight
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (previousHeight.current && !reduceMotion) {
      main.animate([{ height: previousHeight.current + 'px' }, { height: height + 'px' }], {
        duration: 360,
        easing: 'cubic-bezier(.2,.8,.3,1)',
      })
    }
    panel.current.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' })
  }, [step])
  if (failed)
    return (
      <div className="wrap py-16 text-center">
        Couldn’t load your setup. <button onClick={() => location.reload()}>Retry</button>
      </div>
    )
  if (!profile) return <div className="wrap py-16 text-center">Opening Laterbox…</div>
  if (step === 5 && !finished) return <Navigate replace to={destination} />
  const choices =
    step === 2 ? selected : interests.filter((choice) => profile.interests?.includes(choice.name))

  async function next(values = {}) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await advance(user, profile, values)
      if (values.url && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setCatching(true)
        await new Promise((resolve) => setTimeout(resolve, 620))
        setCatching(false)
      }
      previousHeight.current = panel.current?.closest('main').offsetHeight
      if (updated.onboarding_step === 5) setFinished(true)
      setProfile(updated)
    } catch {
      setError('Couldn’t save your progress. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="welcome wrap">
      <header className="flex items-center justify-between">
        <Brand />
        {step < 5 && (
          <div
            className="steps"
            role="progressbar"
            aria-label="Setup"
            aria-valuemin="1"
            aria-valuemax="4"
            aria-valuenow={step}
          >
            {[1, 2, 3, 4].map((n) => (
              <i key={n} className={n <= step ? 'filled' : ''} />
            ))}
          </div>
        )}
      </header>
      <main>
        <BoxScene step={step} choices={choices} catching={catching} />
        <section>
          <fieldset key={step} disabled={busy} ref={panel} tabIndex="-1" aria-busy={busy}>
            {step === 1 && <NameStep initial={profile.display_name} next={next} />}
            {step === 2 && (
              <>
                <h1>
                  What do you <b>save?</b>
                </h1>
                <p>Pick a few topics. We’ll make a collection for each one.</p>
                <div className="interests">
                  {interests.map((choice) => {
                    const picked = choices.includes(choice)
                    return (
                      <button
                        key={choice.name}
                        style={{ '--shade': choice.color }}
                        aria-pressed={picked}
                        onClick={() =>
                          setSelected(
                            picked ? choices.filter((entry) => entry !== choice) : [...choices, choice],
                          )
                        }
                      >
                        <span>
                          <Icon name={picked ? 'check' : choice.icon} />
                        </span>
                        {choice.name}
                      </button>
                    )
                  })}
                </div>
                <button className="btn primary" onClick={() => next({ choices })}>
                  Continue
                </button>
              </>
            )}
            {step === 3 && <FirstSave next={next} />}
            {step === 4 && <ExtensionStep finish={next} />}
            {step === 5 && (
              <>
                <h1>
                  You’re all set
                  {profile.display_name && (
                    <>
                      , <b>{profile.display_name}</b>
                    </>
                  )}
                  !
                </h1>
                <p>Your little corner of the internet is ready.</p>
                <Link to={destination} replace className="btn primary">
                  Open My Box
                </Link>
              </>
            )}
            {step < 4 && (
              <button className="pass" onClick={() => next()}>
                Skip for now
              </button>
            )}
            {error && <p role="alert">{error}</p>}
          </fieldset>
        </section>
      </main>
    </div>
  )
}

function NameStep({ initial, next }) {
  const [name, setName] = useState(initial)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        next({ nickname: name.trim() })
      }}
    >
      <h1>
        What should we <b>call you?</b>
      </h1>
      <p aria-live="polite">
        {name.trim() ? 'Nice to meet you, ' + name.trim() + '!' : 'A first name or nickname works.'}
      </p>
      <input
        aria-label="Nickname"
        autoComplete="nickname"
        placeholder="Your name"
        value={name}
        maxLength={40}
        onChange={(event) => setName(event.target.value)}
      />
      <button className="btn primary">Continue</button>
    </form>
  )
}

function FirstSave({ next }) {
  const [address, setAddress] = useState('')
  const [invalid, setInvalid] = useState(false)
  const url = normalize(address)
  const preview = useDraft(url)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!url) return setInvalid(true)
        next({ url, preview })
      }}
    >
      <h1>
        Save your <b>first link.</b>
      </h1>
      <p>Try an article, a video, or a recipe you’ve been meaning to make.</p>
      <input
        aria-label="Link"
        inputMode="url"
        placeholder="Paste a link here…"
        value={address}
        onChange={(event) => {
          setInvalid(false)
          setAddress(event.target.value)
        }}
      />
      {invalid && <p role="alert">Enter a web address like example.com.</p>}
      {url && (
        <div className="first-preview" aria-live="polite">
          {preview?.image && (
            <img
              key={preview.image}
              src={preview.image}
              referrerPolicy="no-referrer"
              alt=""
              onError={(event) => (event.currentTarget.hidden = true)}
            />
          )}
          <div>
            <strong>{preview?.title || new URL(url).hostname}</strong>
            <p>{preview ? preview.description || url : 'Fetching preview…'}</p>
          </div>
        </div>
      )}
      <button className="btn primary">Save my first link</button>
    </form>
  )
}
