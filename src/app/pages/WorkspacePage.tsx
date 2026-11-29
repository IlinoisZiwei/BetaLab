import { BetaVideoCard } from "../../features/community/BetaVideoCard"
import { VideoLikeSaveButtons } from "../../features/community/VideoLikeSaveButtons"
import { isSocialVideoId, socialVideoKey } from "../../features/community/social"
import { EditVideoForm } from "../../features/videos/EditVideoForm"
import { ResultInsights } from "../../compute/ResultInsights"

import { UploadAnalysis } from "../../compute/UploadAnalysis"

import { similarClimbers, betaCards, AppButton, signedDifference, MediaImage, MediaVideo, VideoThumbnail } from "../shared"
import type { AppController } from "../useAppController"

type Props = AppController["pages"]["workspaceScreen"]

export function WorkspacePage({
  selectedGym,
  selectedRoute,
  hasAttempt,
  isOwnUploadedVideo,
  setManageMode,
  manageMode,
  isPresetSample,
  activeAttempt,
  workspaceSource,
  jobs,
  activeAttemptId,
  workspaceEntry,
  communityBetaVideo,
  changeVideo,
  activeVideo,
  myVideos,
  deleteActiveVideo,
  session,
  setSourceResultTask,
  analysisPendingVideoId,
  setJobs,
  setComputeVideo,
  uploadState,
  setUploadState,
  uploadInputRef,
  chooseUpload,
  back,
  selectedUploadUrl,
  selectedUpload,
  uploadError,
  generationMessage,
  uploadTitle,
  setUploadTitle,
  uploadDescription,
  setUploadDescription,
  uploadPrivacy,
  setUploadPrivacy,
  setShareAsBeta,
  shareAsBeta,
  saveUploadedAttempt,
  uploadProgress,
  uploadController,
  showOthersBeta,
  setBetaVisible,
  setSuggestionsVisible,
  setActiveTerm,
  sourceResultTask,
  routeBetaVideos,
  routeBetaLoading,
  routeBetaError,
  retryRouteBeta,
  setActiveAttemptId,
  setHasAttempt,
  setWorkspaceEntry,
  setWorkspaceSource,
  profile,
  setWorkspaceBetaId,
  go,
  following,
  toggleFollow,
  social,
  toggleSocial,
  renderComments,
}: Props) {
  const browsingBeta = workspaceEntry === "community"
  const otherRouteBeta = routeBetaVideos.filter((video) => !hasAttempt || video.id !== activeAttemptId)
  const canFollowAuthor = activeVideo?.visibility === "public" && activeVideo?.owner_id !== session?.user.id
  const author = activeVideo?.display_name || activeVideo?.username || "Community member"
  const socialId = socialVideoKey(activeAttemptId)
  const publicVideo =
    hasAttempt && activeAttempt?.status.startsWith("Public") && isSocialVideoId(socialId)
  const presetBeta = similarClimbers
    .filter((climber) => betaCards.some((card) =>
      card.id === climber.id && card.route === selectedRoute.name && card.gym === selectedGym,
    ))
    .sort((a, b) =>
      profile.height && profile.wingspan
        ? Math.abs(a.height - Number(profile.height)) + Math.abs(a.wingspan - Number(profile.wingspan))
          - (Math.abs(b.height - Number(profile.height)) + Math.abs(b.wingspan - Number(profile.wingspan)))
        : 0,
    )

  return (
    <main className="screen with-header workspace workspace-flow">
      <header className="workspace-video-header">
        <div className="workspace-title-row">
          <h1>
            {selectedGym}{" "}
            <span className="workspace-title-grade">{selectedRoute.grade}</span>
          </h1>
          {hasAttempt && isOwnUploadedVideo && (
            <>
              <button
                type="button"
                className="workspace-more"
                aria-label="Manage my video"
                aria-haspopup="menu"
                aria-expanded={manageMode === "menu"}
                onClick={() => setManageMode(manageMode ? null : "menu")}
              >
                ⋯
              </button>
              {manageMode === "menu" && (
                <div className="workspace-menu" role="menu" aria-label="Video options">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setManageMode("edit")}
                  >
                    Edit video
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setManageMode("delete")}
                  >
                    Delete video
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        {browsingBeta && <p>{selectedRoute.name}</p>}
        <div className="workspace-info-line">
          {hasAttempt && (
            <p className="workspace-attempt-date">
              {isOwnUploadedVideo
                ? "My attempt"
                : isPresetSample
                  ? "Preset sample"
                  : "Community video"}{" "}
              <span aria-hidden="true">·</span>{" "}
              {activeAttempt?.date ?? workspaceSource.split(" · ")[0]}
            </p>
          )}
          {hasAttempt && activeAttempt && (
            <span className="video-status-inline" role="status">
              <span>
                {isPresetSample
                  ? "Public · Preset sample"
                  : activeAttempt.status.split(" · ")[0]}
              </span>
              {(!jobs[activeAttemptId] ||
                jobs[activeAttemptId] === "Ready") && (
                <>
                  <span className="status-divider" aria-hidden="true">
                    ·
                  </span>
                  <span className="video-ready">
                    <i aria-hidden="true" />
                    Video saved
                  </span>
                </>
              )}
            </span>
          )}
        </div>
      </header>
      {hasAttempt && isPresetSample && (
        <p className="sample-video-note">
          This is a preset sample. Upload your own video to edit its details or
          share it with the community.
        </p>
      )}
      {hasAttempt && activeVideo && (
        <section className="workspace-video-details" aria-label="Video details">
          <div className="beta-author-line">
            <h2>{activeVideo.title}</h2>
            {publicVideo && (
              <div className="beta-icon-actions">
                <VideoLikeSaveButtons
                  summary={social[socialId]}
                  onToggle={(field) => void toggleSocial(socialId, field)}
                />
              </div>
            )}
          </div>
          {canFollowAuthor && (
            <div className="beta-climber-follow">
              <span>{author}</span>
              <button className="btn btn-outline" type="button"
                aria-pressed={following.includes(activeVideo.owner_id)}
                aria-label={`${following.includes(activeVideo.owner_id) ? "Unfollow" : "Follow"} ${author}`}
                onClick={() => void toggleFollow(activeVideo.owner_id)}>
                {following.includes(activeVideo.owner_id) ? "Following" : "+ Follow"}
              </button>
            </div>
          )}
          {activeVideo.description && <p>{activeVideo.description}</p>}
        </section>
      )}

      {hasAttempt && activeAttempt && (
        <>
          {isOwnUploadedVideo && manageMode && (
            <section className="video-management">
              {manageMode === "edit" && activeVideo && (
                <EditVideoForm key={activeVideo.id} video={activeVideo} save={changeVideo} close={() => setManageMode(null)} />
              )}
              {manageMode === "delete" && (
                <>
                  <strong>Delete this video?</strong>
                  <p>
                    This removes this attempt and its comments. Other attempts
                    remain.
                  </p>
                  <button
                    className="btn btn-outline"
                    onClick={() => setManageMode(null)}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn btn-solid"
                    onClick={() => void deleteActiveVideo()}
                  >
                    Delete video
                  </button>
                </>
              )}
            </section>
          )}
          {isOwnUploadedVideo && activeVideo && session && (
            <UploadAnalysis
              key={`${session.user.id}:${activeVideo.id}`}
              video={activeVideo}
              session={session}
              onTask={setSourceResultTask}
              submissionPending={analysisPendingVideoId === activeVideo.id}
              onStatus={(label) =>
                setJobs((old) =>
                  old[activeVideo.id] === label
                    ? old
                    : { ...old, [activeVideo.id]: label },
                )
              }
            />
          )}
        </>
      )}
      {activeVideo && (
        <button
          className="btn btn-outline"
          onClick={() => setComputeVideo(activeVideo)}
        >
          Generate my skeleton
        </button>
      )}
      {!browsingBeta && <section className="workspace-section video-section">
        {workspaceEntry === "upload" &&
          !hasAttempt &&
          uploadState !== "loading" && (
            <div className="section-heading">
              <h2>Add my video</h2>
            </div>
          )}
        {hasAttempt && activeAttempt && (
          <div className="video-frame">
            <MediaVideo
              key={activeAttemptId}
              routeId={selectedRoute.id}
              sourceUrl={activeAttempt.contentUrl}
            />
          </div>
        )}

        {uploadState !== "hidden" && uploadState !== "saved" && (
          <div className="inline-upload">
            {uploadState === "empty" && (
              <>
                <p className="upload-intro">
                  Choose a climbing video to review.
                </p>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="video/mp4,video/quicktime,.mp4,.mov"
                  hidden
                  onChange={(event) => chooseUpload(event.target.files?.[0])}
                />
                <AppButton onClick={() => uploadInputRef.current?.click()}>
                  Upload from device
                </AppButton>
                <AppButton
                  variant="text"
                  onClick={() => {
                    if (workspaceEntry === "upload" && !hasAttempt) back()
                    else setUploadState("hidden")
                  }}
                >
                  Cancel
                </AppButton>
              </>
            )}
            {uploadState === "preview" && (
              <>
                {selectedUploadUrl && (
                  <video
                    className="real-media-video"
                    src={selectedUploadUrl}
                    controls
                    playsInline
                  />
                )}
                {selectedUpload && (
                  <p>
                    {selectedUpload.name} ·{" "}
                    {(selectedUpload.size / 1024 / 1024).toFixed(1)} MB
                  </p>
                )}
                {uploadError && (
                  <p role="alert">
                    {generationMessage ||
                      "Upload failed. Your selection is preserved. Try again."}
                  </p>
                )}
                <label className="field">
                  <span>Title</span>
                  <input
                    maxLength={120}
                    value={uploadTitle}
                    onChange={(event) => setUploadTitle(event.target.value)}
                    placeholder={
                      selectedUpload?.name.replace(/\.[^.]+$/, "") ||
                      "My climbing attempt"
                    }
                  />
                </label>
                <label className="field">
                  <span>Description (optional)</span>
                  <textarea
                    maxLength={500}
                    rows={3}
                    value={uploadDescription}
                    onChange={(event) =>
                      setUploadDescription(event.target.value)
                    }
                    placeholder="Add a note about this attempt"
                  />
                </label>
                <fieldset className="upload-privacy">
                  <legend>Visibility</legend>
                  <div className="privacy-options">
                    {(["Private", "Public"] as const).map((option) => (
                      <label
                        key={option}
                        className={uploadPrivacy === option ? "selected" : ""}
                      >
                        <input
                          type="radio"
                          name="video-privacy"
                          value={option}
                          checked={uploadPrivacy === option}
                          onChange={() => {
                            setUploadPrivacy(option)
                            if (option === "Private") setShareAsBeta(false)
                          }}
                        />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                  {uploadPrivacy && (
                    <p>
                      {uploadPrivacy === "Public"
                        ? "Shared with the community."
                        : "Only you can view it."}
                    </p>
                  )}
                  {uploadPrivacy === "Public" && (
                    <label className="share-beta-choice">
                      <input
                        type="checkbox"
                        checked={shareAsBeta}
                        onChange={(event) =>
                          setShareAsBeta(event.target.checked)
                        }
                      />
                      <span>
                        <strong>Share as beta</strong>
                        <small>
                          Also show this video in Community Beta for{" "}
                          {selectedGym} · {selectedRoute.grade}, and share your
                          height and wingspan for comparison.
                        </small>
                      </span>
                    </label>
                  )}
                </fieldset>
                <div className="inline-buttons">
                  <AppButton
                    variant="outline"
                    onClick={() => setUploadState("empty")}
                  >
                    Cancel
                  </AppButton>
                  <button
                    className="btn btn-solid"
                    type="button"
                    disabled={!uploadPrivacy || !selectedUpload}
                    onClick={saveUploadedAttempt}
                  >
                    {uploadError ? "Retry upload" : "Upload video"}
                  </button>
                </div>
                <p className="muted small">
                  MP4 or MOV · up to 90 seconds · 200 MB maximum. Stored on this
                  BetaLab server.
                </p>
              </>
            )}
            {uploadState === "loading" && (
              <p>
                <strong>
                  {uploadProgress < 100
                    ? `Uploading ${uploadProgress}%`
                    : "Checking video…"}
                </strong>{" "}
                {uploadProgress < 100
                  ? "Keep this browser tab open until transfer finishes."
                  : "Transfer complete. The server is verifying and saving your video."}{" "}
                <button
                  type="button"
                  onClick={() => uploadController.current?.abort()}
                >
                  Cancel upload
                </button>
              </p>
            )}
          </div>
        )}
      </section>}
      {publicVideo && renderComments(`attempt:${activeAttemptId}`)}

      {(hasAttempt || workspaceEntry !== "upload") && (
        <section className="workspace-section analysis-tools">
          {browsingBeta ? <h2 id="others-tab">Community Beta</h2> : <div
            className="workspace-mode-tabs"
            role="tablist"
            aria-label="Video tools"
          >
            <button
              type="button"
              role="tab"
              id="suggestions-tab"
              aria-controls="suggestions-panel"
              aria-selected={!showOthersBeta}
              disabled={!isOwnUploadedVideo || !hasAttempt}
              onClick={() => {
                setBetaVisible(false)
                setSuggestionsVisible(true)
              }}
            >
              Results & diagnostics
            </button>
            <button
              type="button"
              role="tab"
              id="others-tab"
              aria-controls="others-panel"
              aria-selected={showOthersBeta}
              onClick={() => {
                setBetaVisible(true)
                setSuggestionsVisible(false)
                setActiveTerm(null)
              }}
            >
              Community Beta
            </button>
          </div>}
          {!showOthersBeta && isOwnUploadedVideo && hasAttempt && (
            <div
              className="suggestion-text compact-suggestions"
              id="suggestions-panel"
              role="tabpanel"
              aria-labelledby="suggestions-tab"
            >
              <ResultInsights
                csrf={session?.csrf_token}
                key={activeAttemptId}
                task={
                  sourceResultTask?.source_video_id === activeAttemptId
                    ? sourceResultTask
                    : null
                }
              />
            </div>
          )}
          {showOthersBeta && (
            <div
              className="beta-list-simple"
              id="others-panel"
              role={browsingBeta ? "region" : "tabpanel"}
              aria-labelledby="others-tab"
            >
              {routeBetaLoading && <p role="status">Loading community beta…</p>}
              {routeBetaError && (
                <div className="empty-state" role="alert">
                  <p>Could not load community beta. {routeBetaError}</p>
                  <AppButton variant="outline" onClick={retryRouteBeta}>Retry</AppButton>
                </div>
              )}
              {!routeBetaLoading && !routeBetaError && !otherRouteBeta.length && !presetBeta.length && (
                <div className="empty-state">
                  <strong>{browsingBeta ? "No community beta yet" : "No other community beta yet"}</strong>
                  <p>Public videos shared as beta for this route will appear here.</p>
                </div>
              )}
              {otherRouteBeta.map((video) => (
                <BetaVideoCard
                  key={video.id}
                  title={video.title}
                  summary={social[video.id]}
                  onToggle={(field) => void toggleSocial(video.id, field)}
                  renderComments={() => renderComments(`attempt:${video.id}`)}
                  onOpen={() => {
                    setActiveAttemptId(video.id)
                    setHasAttempt(true)
                    setWorkspaceEntry("attempt")
                    setWorkspaceSource(video.title)
                    setBetaVisible(false)
                    setSuggestionsVisible(false)
                    document.querySelector(".phone-content")?.scrollTo(0, 0)
                  }}
                  thumbnail={<>
                    <VideoThumbnail src={video.content_url} alt={`${video.title} first frame`} />
                    <span className="beta-card-duration">
                      {Math.floor(video.duration_seconds / 60)}:
                      {String(Math.floor(video.duration_seconds % 60)).padStart(2, "0")}
                    </span>
                  </>}
                >
                  <span className="beta-card-measurements">By {video.display_name || video.username}</span>
                  <span className="beta-card-measurements">
                    <span>Height <strong>{video.height_cm == null ? "Not provided" : `${Math.round(video.height_cm)} cm`}</strong></span>
                    <span>Wingspan <strong>{video.arm_span_cm == null ? "Not provided" : `${Math.round(video.arm_span_cm)} cm`}</strong></span>
                  </span>
                  {(profile.height || profile.wingspan) && (
                    <small className="beta-card-difference">
                      {[
                        video.height_cm != null && profile.height
                          ? `Height ${signedDifference(Math.round(video.height_cm - Number(profile.height)))} cm`
                          : null,
                        video.arm_span_cm != null && profile.wingspan
                          ? `Wingspan ${signedDifference(Math.round(video.arm_span_cm - Number(profile.wingspan)))} cm`
                          : null,
                      ].filter(Boolean).join(" · ") || "Add your measurements to compare"}
                    </small>
                  )}
                </BetaVideoCard>
              ))}
              {presetBeta.map((climber) => {
                const id = socialVideoKey(climber.id)
                return (
                  <BetaVideoCard
                    key={id}
                    title={climber.name}
                    summary={social[id]}
                    onToggle={(field) => void toggleSocial(id, field)}
                    renderComments={() => renderComments(`beta:${climber.id}`)}
                    onOpen={() => {
                      setWorkspaceBetaId(climber.id)
                      go("beta")
                    }}
                    thumbnail={<>
                      <MediaImage routeId={selectedRoute.id} />
                      <span className="beta-card-duration">{climber.time}</span>
                    </>}
                  >
                    <span className="beta-card-measurements">
                      <span>Height <strong>{climber.height} cm</strong></span>
                      <span>Arm span <strong>{climber.wingspan} cm</strong></span>
                    </span>
                    {profile.height && profile.wingspan && (
                      <small className="beta-card-difference">
                        Height {signedDifference(climber.height - Number(profile.height))} cm · Arm span{" "}
                        {signedDifference(climber.wingspan - Number(profile.wingspan))} cm
                      </small>
                    )}
                  </BetaVideoCard>
                )
              })}
            </div>
          )}
        </section>
      )}
    </main>
  )
}
