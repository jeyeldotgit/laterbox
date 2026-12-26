import { useRef, useState } from 'react'
import { answer, extraction, hits, questions, suggestions } from '../../tests/fixtures/ai'
import memo from '../../tests/fixtures/ai/memo.ogg'
import whiteboard from '../../tests/fixtures/ai/whiteboard.png'

const keyOf = ({ ref }) => [ref.table, ref.id, ref.revision].join('/')
const board = keyOf(extraction)
const voiceHit = hits.find((hit) => hit.title === 'memo.ogg')

function Result({ hit, open, selected }) {
  return (
    <button className="result" aria-pressed={selected} onClick={() => open(hit)}>
      {hit.title}
      <span>{hit.excerpt}</span>
    </button>
  )
}

function ExtractedText({ status, voice = false, extraction }) {
  const [text, setText] = useState(extraction.correctedText ?? extraction.text)
  const [editing, setEditing] = useState(false)
  return (
    <section>
      <h3>{voice ? 'Transcript' : 'Text in this image'}</h3>
      {status === 'failed' ? (
        <p>Couldn’t extract text. You can still open the original.</p>
      ) : status !== 'succeeded' ? (
        <p>{voice ? 'Transcribing…' : 'Reading the image…'}</p>
      ) : editing ? (
        <form onSubmit={(event) => {
          event.preventDefault()
          setText(new FormData(event.currentTarget).get('text'))
          setEditing(false)
        }}>
          <textarea aria-label="Extracted text" name="text" rows={3} defaultValue={text} required />
          <div className="line">
            <button className="confirm">Save correction</button>
            <button type="button" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="line">
          <p>{text}</p>
          <button onClick={() => setEditing(true)}>Correct text</button>
        </div>
      )}
    </section>
  )
}

function Suggestions() {
  const [choices, setChoices] = useState({})
  return (
    <section>
      <h3>Suggested organization</h3>
      {suggestions.map(({ kind, value, label }) => {
        const id = kind + '/' + value
        return (
          <div className="line" key={id}>
            <strong>{kind === 'tag' ? '#' : 'Collection · '}{label}</strong>
            {choices[id] ? (
              <button onClick={() => setChoices({ ...choices, [id]: null })}>{choices[id]} · Undo</button>
            ) : (
              <>
                <button className="confirm" onClick={() => setChoices({ ...choices, [id]: 'Accepted' })}>Accept</button>
                <button onClick={() => setChoices({ ...choices, [id]: 'Dismissed' })}>Dismiss</button>
              </>
            )}
          </div>
        )
      })}
    </section>
  )
}

function Related({ results, open }) {
  if (!results.length) return null
  return (
    <section>
      <h3>Related saves</h3>
      {results.map((hit) => <Result key={keyOf(hit)} hit={hit} open={open} />)}
    </section>
  )
}

function Ask({ open }) {
  const [selection, setSelection] = useState('supported')
  return (
    <section>
      <h2>Ask My Box</h2>
      <select aria-label="Sample question or state" value={selection} onChange={(e) => setSelection(e.target.value)}>
        {questions.map(({ question, expected }) => (
          <option key={expected} value={expected}>{question}</option>
        ))}
        <option value="loading">Preview loading</option>
        <option value="unavailable">Preview outage</option>
      </select>
      <div role="status">
        {selection === 'loading' && 'Looking through your saves…'}
        {selection === 'unavailable' && 'Answers are unavailable. You can still search.'}
        {selection === 'missing' && 'Your saves don’t have enough information to answer this.'}
        {selection === 'conflicting' && (
          <>
            <p>Your saves disagree on this.</p>
            {questions.find((entry) => entry.expected === selection).passages.map((hit) => (
              <Result key={keyOf(hit)} hit={hit} open={open} />
            ))}
          </>
        )}
        {selection === 'supported' && answer.claims.map(({ text, citations }) => (
          <p key={text}>
            {text}{' '}
            {citations.map((hit) => (
              <button className="citation" key={keyOf(hit)} onClick={() => open(hit)}>{hit.title}</button>
            ))}
          </p>
        ))}
      </div>
    </section>
  )
}

export default function Preview() {
  const [current, setCurrent] = useState(hits[0])
  const [status, setStatus] = useState('succeeded')
  const [weak, setWeak] = useState(false)
  const detail = useRef()
  const isMemo = keyOf(current) === keyOf(voiceHit)
  const isBoard = keyOf(current) === board

  function open(hit) {
    setCurrent(hit)
    detail.current.focus()
  }

  return (
    <main className="preview">
      <small>Laterbox · Development preview · Sample data only. Changes reset on reload.</small>
      <h1>Find a save</h1>
      <div className="columns">
        <div className="sheet">
          <section>
            <h2>Search results</h2>
            <small>Sample query · Design review</small>
            {hits.map((hit) => (
              <Result key={keyOf(hit)} hit={hit} open={open} selected={keyOf(hit) === keyOf(current)} />
            ))}
          </section>
          <Ask open={open} />
          <section>
            <h3>Preview controls</h3>
            <label>Media text
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="succeeded">Ready</option>
                <option value="running">Processing</option>
                <option value="failed">Failed</option>
              </select>
            </label>
            <label className="line">
              <input type="checkbox" checked={weak} onChange={(e) => setWeak(e.target.checked)} />
              Only weak matches
            </label>
          </section>
        </div>
        <div className="sheet" tabIndex={-1} ref={detail}>
          <section>
            <h2>{current.title}</h2>
            {isBoard ? (
              <a href={whiteboard} target="_blank" rel="noreferrer">
                <img className="source" src={whiteboard} alt="Open original whiteboard photo" />
              </a>
            ) : isMemo ? (
              <audio controls className="source" src={memo} aria-label="Original voice memo" />
            ) : <p>{current.excerpt}</p>}
          </section>
          <div hidden={!isBoard}>
            <ExtractedText status={status} extraction={extraction} />
            <Suggestions />
          </div>
          <div hidden={!isMemo}>
            <ExtractedText status={status} voice extraction={{ text: voiceHit.excerpt }} />
          </div>
          <Related results={weak ? [] : hits.filter((hit) => keyOf(hit) !== keyOf(current))} open={open} />
        </div>
      </div>
    </main>
  )
}
