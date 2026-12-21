import { Link } from 'react-router'

export default function Brand({ to = '/' }) {
  return (
    <Link className="brand inline-flex items-center gap-2" to={to} aria-label="Laterbox">
      <img src="/box.svg" alt="" />
      <span>Laterbox</span>
    </Link>
  )
}
