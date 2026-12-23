export default function TimeCapsule({ item }) {
  const saved = new Date(item.created_at)
  return (
    <span>
      <strong>Time Capsule</strong> · <span className="sr-only">Saved </span>
      <time dateTime={item.created_at}>
        {saved.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
      </time>
    </span>
  )
}
