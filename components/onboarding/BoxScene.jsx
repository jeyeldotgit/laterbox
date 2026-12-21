import Icon from '../Icon'

function Demo() {
  return (
    <div className="demo">
      <div className="demo-bar">
        <i />
        <i />
        <i />
        <span />
        <img src="/box.svg" alt="" />
      </div>
      <div className="demo-body">
        <div />
        <div />
      </div>
      <svg className="demo-cursor" viewBox="0 0 36 42">
        <path
          d="M3 3 32 23 18 25 10 37Z"
          fill="#fff6e5"
          stroke="#171412"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </svg>
      <div className="demo-ticket">
        <Icon name="link" />
      </div>
      <div className="demo-toast">
        <Icon name="check" />
        Saved to My Box
      </div>
    </div>
  )
}

export default function BoxScene({ step, choices, catching }) {
  return (
    <div className={'box-scene scene-' + step} aria-hidden="true">
      {step === 4 && <Demo />}
      <div className={'buddy' + (catching ? ' catch' : '')}>
        {step === 5 ? (
          <img src="/mascot.svg" alt="" />
        ) : (
          <>
            <svg
              viewBox="0 0 400 330"
              fill="#ff5a36"
              stroke="#171412"
              strokeWidth="4"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              {step === 4 && <path fill="#2f4bff" d="M91 186Q25 160 5 216q40-12 55 42l89-9Z" />}
              <ellipse cx="200" cy="298" rx="126" ry="12" fill="#171412" />
              <path d="m71 145 36-45 118-29 74 24 33 50-104 39Z" />
              <path fill="#171412" d="m71 145 130-39 131 39-105 44Z" />
              <g className="box-arm">
                <path d="M295 230q70-4 60-80" fill="none" strokeWidth="8" />
                <g className="mitten" fill="#fffdf8">
                  <path d="M348 155q-14-4-20-22c-4-14 6-18 13-8l-6-25q-1-12 10-6l7 21-2-28c0-10 12-11 13 0l2 27 6-23c4-10 14-5 12 4l-6 31q-1 17-11 27Z" />
                  <path d="M341 125q14 1 15 11m-11 15 23-4 2 12-23 4Z" />
                  <path d="m324 105-10-8m15-15-6-12m52-1 8-11" />
                </g>
              </g>
              <path d="m71 145 156 30 105-30-9 120-105 33-138-24Z" />
              <path fill="#eb4323" d="m227 175 105-30-9 120-105 33Z" />
              <path fill="#171412" d="m79 158 148 17 99-23-4 51-64 25-32-40-29 35-116-22Z" />
              <path d="m71 145 156 30-32 40-154-34Zm156 30 105-30 31 43-103 33Z" />
              <path fill="#fff6e5" d="m268 252 37-12-1 20-37 12Z" />
              <path d="m275 255-.4 11m7-14-.5 11m5-13-.5 11m9-13-.5 11" strokeWidth="2.6" />
              <g transform="translate(151 245) rotate(9)" fill="#171412">
                <g className="eyes">
                  <ellipse cx="-32" cy="-9" rx="4" ry="10" />
                  <ellipse cx="32" cy="-9" rx="4" ry="10" />
                </g>
                <path d="M-21 0Q0 36 21 0" fill="none" strokeWidth="5" />
              </g>
              <path fill="#cff45e" d="M61 56q3 23 19 25-17 2-19 24-3-22-19-24 16-3 19-25Z" />
              <path fill="#2f4bff" d="M32 219q3 17 16 20-13 2-16 20-2-18-16-20 14-3 16-20Z" />
              <path d="m70 128-21-9m22 19-33-1" strokeWidth="5" />
            </svg>
            <div className="box-contents">
              {step > 1 &&
                choices.map((choice, i) => (
                  <span
                    key={choice.icon}
                    style={{
                      background: choice.color,
                      '--angle': ((i % 3) - 1) * 16 + 'deg',
                      '--rise': (i % 2) * 18 + '%',
                    }}
                  >
                    <Icon name={choice.icon} />
                  </span>
                ))}
            </div>
            {catching && (
              <div className="incoming">
                <Icon name="link" />
              </div>
            )}
          </>
        )}
      </div>
      {step === 5 &&
        Array.from({ length: 24 }, (_, i) => (
          <i
            key={i}
            className="confetti"
            style={{
              '--x': ((i * 37) % 98) + '%',
              '--delay': (i % 8) * 0.11 + 's',
              '--shade': ['#ff5a36', '#cff45e', '#2f4bff', '#ffd25e'][i % 4],
            }}
          />
        ))}
    </div>
  )
}
