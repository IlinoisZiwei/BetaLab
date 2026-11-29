import { AppButton, MediaVideo } from "../shared"
import { VideoLikeSaveButtons } from "../../features/community/VideoLikeSaveButtons"
import type { AppController } from "../useAppController"
import { socialVideoKey } from "../../features/community/social"

type Props = AppController["pages"]["betaDetailScreen"]

export function BetaPage({
  selectedBeta,
  social,
  workspaceBetaId,
  toggleSocial,
  selectedGym,
  selectedRoute,
  setComputeVideo,
  renderComments,
}: Props) {
  const socialId = socialVideoKey(workspaceBetaId)
  return (
    <main className="screen with-header beta-detail-page">
      <header className="beta-video-info">
        <div className="beta-author-line">
          <h1>{selectedBeta.name}</h1>
          <span>Original climber</span>
          <div className="beta-icon-actions">
            <VideoLikeSaveButtons
              summary={social[socialId]}
              onToggle={(field) => void toggleSocial(socialId, field)}
            />
          </div>
        </div>
        <p className="beta-route-line">
          {selectedGym} <span>{selectedRoute.grade}</span>
        </p>
        <p className="beta-climber-measurements">
          Original climber: {selectedBeta.height} cm height ·{" "}
          {selectedBeta.wingspan} cm arm span
        </p>
      </header>

      <section className="beta-detail-video">
        <div className="video-frame">
          <MediaVideo routeId={selectedRoute.id} />
        </div>
        <AppButton
          className="generate-entry"
          onClick={() => {
            setComputeVideo({
              id: workspaceBetaId,
              title: selectedBeta.name,
              is_preset_beta: true,
            })
          }}
        >
          Skeleton Preview
        </AppButton>
      </section>
      {renderComments(`beta:${workspaceBetaId}`)}
    </main>
  )
}
