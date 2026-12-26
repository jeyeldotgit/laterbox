import { useEffect, useRef, useState } from 'react'
import { askMyBox } from '../../services/ai-search'
import { answerIsCurrent, resolveHit } from '../../utils/ai/sources'
import CardReader from './CardReader'
import Icon from '../Icon'
import '../../styles/ask-my-box.css'

export default function AskMyBox({ owner, consentVersion, links, open }) {
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState(null)
  const [citation, setCitation] = useState(null)
  const active = useRef(null)
  const input = useRef(null)
  useEffect(() => () => active.current?.abort(), [])

  const outdated = !!result?.claims && !answerIsCurrent(links, result)
  const source = !outdated && citation && resolveHit(links, citation)
  useEffect(() => {
    if (outdated) {
      setCitation(null)
      setResult({ status: 'changed' })
    }
  }, [outdated])

  function reset() {
    active.current?.abort()
    setResult(null)
    setCitation(null)
  }

  async function submit(event) {
    event.preventDefault()
    if (!question.trim()) return
    reset()
    const controller = new AbortController()
    active.current = controller
    setResult({ status: 'loading' })
    try {
      const answer = await askMyBox({ owner, consentVersion, question: question.trim() }, controller.signal)
      if (!controller.signal.aborted) setResult(answer)
    } catch (error) {
      if (!controller.signal.aborted)
        setResult({ status: error.status === 409 ? 'changed' : 'unavailable' })
    }
  }

  return (
    <details className="ask-box" onToggle={event => {
      if (event.currentTarget.open) input.current?.focus()
      else reset()
    }}>
      <summary><Icon name="box" /> Ask My Box <Icon name="down" /></summary>
      <form onSubmit={submit}>
        <label htmlFor="box-question">Find an answer in your active saves</label>
        <div>
          <input id="box-question" ref={input} maxLength={512} value={question}
            placeholder="What should I bring to the review?"
            onChange={event => { reset(); setQuestion(event.target.value) }} />
          <button disabled={!question.trim() || result?.status === 'loading'} type="submit">
            Ask <Icon name="send" />
          </button>
        </div>
      </form>
      <div role="status" aria-live="polite" className="box-answer">
        {result?.status === 'loading' && 'Checking your saves…'}
        {result?.status === 'unavailable' && 'Answers are unavailable. Try keyword search above.'}
        {result?.status === 'missing' && 'I couldn’t find enough evidence in your indexed saves.'}
        {(outdated || result?.status === 'changed') && 'A source changed. Ask again for an updated answer.'}
        {!outdated && result?.status === 'conflicting' && <strong>Your saves disagree. Check these sources.</strong>}
        {!outdated && result?.claims?.map(({ text, citations }, index) => (
          <div key={index}>
            <blockquote>{text}</blockquote>
            {citations.map(hit => (
              <button type="button" key={hit.ref.table + hit.ref.id} onClick={() => setCitation(hit)}>
                <Icon name="book" /> <span>{hit.title}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      {source && <CardReader item={source} owner={owner} initialPage={1} close={() => setCitation(null)}
        edit={() => open('link', source)} />}
    </details>
  )
}
