import { Link } from 'react-router'
import Brand from '../components/Brand'
import { useSession } from '../hooks/session'

function Arrow({ diagonal = false }) {
  return (
    <svg
      aria-hidden="true"
      width="1.35em"
      height="1.35em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={diagonal ? 'M5 19 19 5M6 5h13v13' : 'M3 12h18m-8-8 8 8-8 8'} />
    </svg>
  )
}

const steps = [
  [
    'Save',
    'Paste a link to an article, video, or anything else you want to revisit.',
    <path d="m12 8 46 26-21 4-11 19Z M44 45l11 13M35 12l4-8M48 20l10-6" />,
  ],
  [
    'Organize',
    'Add your own tags so you can find links by topic, project, or mood.',
    <>
      <path d="M6 14 34 5l27 27-28 28L6 33Z" />
      <circle cx="22" cy="21" r="5" fill="#171412" />
    </>,
  ],
  [
    'Rediscover',
    'Search your collection or browse unread links when you have time.',
    <>
      <circle cx="26" cy="26" r="21" />
      <path d="M39 43 54 59q8 3 6-6L44 38ZM26 13q2 11 11 13-9 2-11 13-2-11-11-13 9-2 11-13Z" />
    </>,
  ],
]
const questions = [
  [
    'What can I save?',
    'Any public web link, from a long read to a recipe, video, or playlist. Paste its address into your box and add optional tags.',
  ],
  [
    'Where are my links stored?',
    'Sign in to access your links on any device. Device-only links stay in this browser until you import them into your account.',
  ],
  [
    'Do I need an account?',
    'You can save on this device without signing up. Create an account to sync your box.',
  ],
]

export default function Home() {
  const user = useSession()
  return (
    <>
      <header className="wrap flex justify-between items-center">
        <Brand />
        <nav className="flex items-center gap-3 md:gap-8 font-bold">
          <a className="hidden md:block" href="#how">
            How it works
          </a>
          <a className="hidden md:block" href="#faq">
            FAQ
          </a>
          <Link className="btn dark" to={user ? '/box' : '/auth'}>
            {user ? 'My Box' : 'Get Started'} <Arrow diagonal />
          </Link>
        </nav>
      </header>
      <main>
        <section className="wrap hero grid items-center">
          <div>
            <h1>
              Save now.
              <br />
              Enjoy{' '}
              <span>
                later.
                <svg aria-hidden="true" viewBox="0 0 250 24">
                  <path
                    d="M4 18Q114-10 246 12Q120 7 6 23Z"
                    fill="currentColor"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </h1>
            <p>
              One cozy home for all your links. Save articles, videos, and more, then come back when you
              have time.
            </p>
            <Link to={user ? '/box' : '/auth'} className="btn primary">
              {user ? 'Open My Box' : 'Start saving'} <Arrow />
            </Link>
          </div>
          <img
            className="mascot"
            src="/mascot.svg"
            alt="A smiling Laterbox catching a photo, an article, a link and a video"
          />
        </section>
        <section id="how">
          <div className="wrap">
            <h2 className="flex items-center justify-center gap-4">
              <Rays />
              How it works
              <Rays />
            </h2>
            <div className="grid md:grid-cols-3 gap-6">
              {steps.map(([title, body, icon]) => (
                <article key={title}>
                  <svg
                    width="60"
                    height="60"
                    aria-hidden="true"
                    viewBox="0 0 66 66"
                    stroke="#171412"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    fill="#fff6e5"
                  >
                    {icon}
                  </svg>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="faq" className="max-w-3xl mx-auto px-6 py-20">
          <h2>FAQ</h2>
          {questions.map(([question, answer]) => (
            <details key={question} className="border-t-2 last:border-b-2 py-5">
              <summary className="cursor-pointer font-bold text-xl">{question}</summary>
              <p className="pt-3">{answer}</p>
            </details>
          ))}
        </section>
      </main>
      <footer className="wrap flex justify-between items-center py-8 border-t-2">
        <Brand />
        <a href="#how">How it works</a>
      </footer>
    </>
  )
}

function Rays() {
  return (
    <svg width="0.8em" height="0.9em" viewBox="0 0 40 46" aria-hidden="true">
      <path d="m6 6 17 10M3 28l18-1M15 43l12-8" stroke="#ff5a36" strokeWidth="6" strokeLinecap="round" />
    </svg>
  )
}
