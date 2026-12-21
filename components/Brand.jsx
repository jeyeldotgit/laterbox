import { Link } from 'react-router'

export default function Brand() {
  return (
    <Link className="brand inline-flex items-center gap-2" to="/">
      <img src="/box.svg" alt="" />
      Laterbox
    </Link>
  )
}
