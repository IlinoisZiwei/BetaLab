import { useState, type ReactNode } from "react"
import { VideoCommentButton, VideoLikeSaveButtons } from "./VideoLikeSaveButtons"
import type { SocialSummary } from "./social"

export function BetaVideoCard({
  title,
  thumbnail,
  onOpen,
  summary,
  onToggle,
  renderComments,
  children,
}: {
  title: string
  thumbnail: ReactNode
  onOpen: () => void
  summary?: SocialSummary
  onToggle: (field: "liked" | "saved") => void
  renderComments: () => ReactNode
  children: ReactNode
}) {
  const [commentsOpen, setCommentsOpen] = useState(false)
  return (
    <article className="beta-video-card">
      <button type="button" className="beta-card-main" onClick={onOpen}>
        <span className="beta-card-thumbnail">{thumbnail}</span>
        <span className="beta-card-details">
          <b>{title}</b>
          {children}
          <span className="beta-card-open">View beta <span aria-hidden="true">↗</span></span>
        </span>
      </button>
      <div className="beta-icon-actions beta-card-actions" aria-label={`Actions for ${title}`}>
        <VideoLikeSaveButtons summary={summary} onToggle={onToggle} />
        <VideoCommentButton summary={summary} expanded={commentsOpen} onClick={() => setCommentsOpen((open) => !open)} />
      </div>
      {commentsOpen && <div className="beta-card-comments">{renderComments()}</div>}
    </article>
  )
}
