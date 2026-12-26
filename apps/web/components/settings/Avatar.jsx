import { useState } from 'react'

export const avatars = {
  classic: 'Classic',
  shades: 'Sunglasses',
  headphones: 'Headphones',
  graduate: 'Graduation cap',
  coffee: 'Coffee',
}
const colors = {
  classic: '#cff45e',
  shades: '#ffd25e',
  headphones: '#ffb6db',
  graduate: '#92ceff',
  coffee: '#ffad93',
}

export default function Avatar({ kind = 'classic', photo }) {
  const [failed, setFailed] = useState(false)
  if (kind === 'google' && photo && !failed)
    return (
      <img
        className="avatar"
        src={photo}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    )
  return (
    <svg
      viewBox="0 0 100 100"
      className="avatar"
      aria-hidden="true"
      style={{ background: colors[kind] || colors.classic }}
      stroke="#171412"
      strokeWidth="3"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="#ff5a36"
    >
      <path d="m16 39 33-12 34 11-2 38-30 11-33-9Z" />
      <path fill="#171412" d="m16 39 33-12 34 11-31 10Z" />
      <path fill="#dd4325" d="m52 48 31-10-2 38-30 11Z" />
      <path d="m16 39 36 9 31-10 10 11-31 12-10-13-10 11-36-9Z" />
      <path d="m25 62v4m18 0v4m-14 1q4 8 10 2" fill="none" />
      {kind === 'shades' && (
        <g fill="#171412">
          <path d="m12 55 19 4q-6 20-18 6Zm19 4 7 2m0 0 18 4-4 9q-14 4-14-13ZM55 64l22-10" />
          <path stroke="#fff6e5" d="m23 60-4 4m28 1-3 3" />
        </g>
      )}
      {kind === 'headphones' && (
        <g fill="#2f4bff">
          <path d="M15 54C-1 2 85-7 77 53" strokeWidth="7" fill="none" />
          <rect x="6" y="49" width="12" height="21" rx="5" />
          <rect x="66" y="47" width="18" height="27" rx="7" />
        </g>
      )}
      {kind === 'graduate' && (
        <g fill="#171412">
          <path d="M28 24v15l25 7 20-10V21Z" />
          <path d="m8 22 44-14 40 12-39 15Z" />
          <path stroke="#ffd25e" d="m50 21 28 4v17m-2 4 2-5 2 5" />
        </g>
      )}
      {kind === 'coffee' && (
        <g fill="#fff6e5">
          <path d="M15 19h32l-4 24-23-6Zm31 5c16-6 13 14-1 10" />
          <path fill="none" d="M24 14q-4-3 1-7m9 8q5-3 1-7" />
        </g>
      )}
      {kind === 'classic' && (
        <path fill="#fff6e5" d="M33 10q0 10 9 11-9 2-9 12-2-10-10-12 9-1 10-11Zm34 6v9m-5-5h10" />
      )}
    </svg>
  )
}
