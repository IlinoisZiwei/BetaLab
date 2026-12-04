export function RouteBookmark({
  marked,
  name,
  onToggle,
  inDetail = false,
}: {
  marked: boolean
  name: string
  onToggle: () => void
  inDetail?: boolean
}) {
  return (
    <button
      className={`bookmark-button${marked ? " marked" : ""}${inDetail ? " route-detail-bookmark" : ""}`}
      type="button"
      aria-label={`${marked ? "Remove bookmark for" : "Bookmark"} ${name}`}
      aria-pressed={marked}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.5 3.5h11v17l-5.5-3.8-5.5 3.8z" />
      </svg>
    </button>
  )
}
