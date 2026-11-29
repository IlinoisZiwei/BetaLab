import { type SocialSummary } from "./social"

export function VideoLikeSaveButtons({
  summary,
  onToggle,
}: {
  summary?: SocialSummary
  onToggle: (field: "liked" | "saved") => void
}) {
  return (
    <>
      <button
        type="button"
        aria-label={`Like video${summary ? ` (${summary.like_count} likes)` : ""}`}
        title={summary?.liked ? "Unlike video" : "Like video"}
        aria-pressed={!!summary?.liked}
        onClick={() => onToggle("liked")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
        </svg>
        {summary && <span className="action-count">{summary.like_count}</span>}
      </button>
      <button
        type="button"
        aria-label="Save video"
        title={summary?.saved ? "Remove from saved" : "Save video"}
        aria-pressed={!!summary?.saved}
        onClick={() => onToggle("saved")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
        </svg>
      </button>
    </>
  )
}

export function VideoCommentButton({
  summary,
  onClick,
  expanded,
}: {
  summary?: SocialSummary
  onClick: () => void
  expanded?: boolean
}) {
  return (
    <button
      type="button"
      className="comments-action"
      aria-label={`Comments${summary ? ` (${summary.comment_count})` : ""}`}
      aria-expanded={expanded}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 5h16v11H9l-5 4V5Z" />
      </svg>
      {summary && <span className="action-count">{summary.comment_count}</span>}
    </button>
  )
}
