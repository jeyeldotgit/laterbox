import { useEffect, useRef, useState } from 'react'
import { readAsset } from '../../services/attachments'
import { duration } from '../../utils/attachments'
import Icon from '../Icon'

const bars = Array.from({ length: 39 }, (_, i) => ({
  height: 10 + Math.abs(Math.sin(i * 1.4) * Math.cos(0.26 * i)) * 42,
  animationDelay: -i * 0.093 + 's',
}))

export default function VoicePlayer({ item, owner, shelf }) {
  const player = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [position, setPosition] = useState(0)
  const total = item.duration_ms / 1000
  const pending = useRef(0)

  useEffect(() => {
    const audio = player.current
    return () => {
      audio.pause()
      if (audio.src) URL.revokeObjectURL(audio.src)
    }
  }, [])

  async function toggle() {
    const audio = player.current
    if (!audio.paused) return audio.pause()
    setLoading(true)
    setFailed(false)
    try {
      if (!audio.src) {
        const blob = await readAsset(owner, item.asset, 'original')
        if (!audio.isConnected) return
        audio.src = URL.createObjectURL(blob)
      }
      if (pending.current) audio.currentTime = pending.current
      pending.current = 0
      await audio.play()
    } catch {
      if (audio.isConnected) setFailed(true)
    } finally {
      setLoading(false)
    }
  }
  const label = failed ? 'Retry audio' : playing ? 'Pause' : 'Play'
  return (
    <div className={'voice-player' + (playing ? ' playing' : '')}>
      <audio
        ref={player}
        onPlay={(e) => {
          document.querySelectorAll('audio').forEach((el) => {
            if (el !== e.currentTarget) el.pause()
          })
          setPlaying(true)
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPosition(0)}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
      />
      <button
        className="voice-toggle"
        disabled={loading}
        onClick={toggle}
        title={label}
        aria-label={label}
      >
        {loading ? (
          '…'
        ) : (
          <Icon
            name={failed ? 'restore' : playing ? 'pause' : 'start'}
            fill={failed ? 'none' : 'currentColor'}
          />
        )}
      </button>
      {!shelf && (
        <div className="voice-wave">
          {bars.map((style, i) => (
            <i
              key={i}
              style={style}
              className={i / bars.length < position / total ? 'played' : ''}
            />
          ))}
          <input
            aria-label="Seek audio"
            type="range"
            min="0"
            max={total}
            step=".01"
            value={Math.min(position, total)}
            onChange={(e) => {
              const sec = e.target.valueAsNumber
              setPosition(sec)
              if (player.current.src) player.current.currentTime = sec
              else pending.current = sec
            }}
          />
        </div>
      )}
      {!shelf && (
        <time>
          {failed
            ? 'Couldn’t play. Retry'
            : duration(position * 1000) + ' / ' + duration(item.duration_ms)}
        </time>
      )}
    </div>
  )
}
