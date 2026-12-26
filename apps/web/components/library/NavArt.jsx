import Icon from '../Icon'
export function Box() {
  return (
    <svg
      aria-hidden="true"
      className="parcel"
      viewBox="0 0 50 48"
      stroke="#171412"
      strokeWidth="2.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="#ff5a36"
    >
      <path d="M6 15 25 8 44 15 44 36 25 44 6 37Z" />
      <path fill="#171412" d="m6 15 19-7 19 7-19 7Z" />
      <path className="flap" d="m6 15-4-7 18-6 5 6 5-6 18 6-4 7-19-7Z" />
      <path className="slip" fill="#fff" d="M14 17V4H35V17L25 22Z M19 10H30" />
      <path d="M6 15l19 7 19-7 4 7-18 7-5-7-5 7-18-7Z" />
      <g className="smile" fill="none" strokeWidth="2.3">
        <path d="M13 30v2m8-1v2m-7 2q2 4 5 1" />
        <path d="M25 25v18" />
      </g>
    </svg>
  )
}
export function NavArt({ id, color, icon }) {
  if (id === 'box') return <Box />
  if (id === 'favorites')
    return (
      <span aria-hidden="true" className="spark">
        <Icon name="star" fill="#ffd25e" />
      </span>
    )
  if (id === 'archive')
    return (
      <svg
        aria-hidden="true"
        className="bin"
        viewBox="0 0 30 30"
        stroke="#171412"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path fill="#b9c4ff" d="M5 10H25V26H5Z M12 16H18" />
        <path className="lid" fill="#dbdfff" d="M3 5H27V11H3Z" />
      </svg>
    )
  return (
    <span className="folder-art" style={{ '--file': color }}>
      <i />
      <b>
        <Icon name={icon} />
      </b>
    </span>
  )
}
