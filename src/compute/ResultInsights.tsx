import { InputReview } from './InputReview'
import { useEffect, useRef, useState } from 'react'
import { classifyResult, type Task } from './results'
import { seekToMoment } from './seek'

export function ResultInsights({ task, csrf, compact = false }: { task: Task | null; csrf?: string; compact?: boolean }) {
  const result = task?.state === 'succeeded' ? task.result : undefined
  const groups = result ? classifyResult(result) : null
  const diagnosticPlayer = useRef<HTMLVideoElement>(null)
  const originalPlayer = useRef<HTMLVideoElement>(null)
  const pending = useRef<AbortController | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    setMessage('')
    setError('')
    return () => pending.current?.abort()
  }, [task?.id, result?.source_video_id])

  async function jump(seconds: number, media: 'diagnostic' | 'original') {
    const player = media === 'original' ? originalPlayer.current : diagnosticPlayer.current
    if (!player || !result) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setError('')
    setMessage('Loading video moment…')
    try {
      const reached = await seekToMoment(player, seconds, (result.frame_count - 1) / result.fps, controller.signal)
      if (controller.signal.aborted) return
      setMessage(`${media === 'original' ? 'Original video' : 'Diagnostic preview'} paused at ${reached.toFixed(2)}s`)
      player.scrollIntoView({ block: 'nearest' })
    } catch (e) {
      if (controller.signal.aborted) return
      setMessage('')
      setError((e as Error).message)
    }
  }
  const inputOnly = result?.algorithm_version === 'video-inputs-v1'
  const playable = !!result && !result.is_mock && !!result.artifacts.video
  const originalUrl = result ? '/api/videos/' + encodeURIComponent(result.source_video_id) + '/content' : undefined
  const hasOriginalMoments = !!groups && (groups.insufficient.length > 0 || groups.techniques.length > 0)
  return <section className="result-insights" aria-label="Result categories">
    {result && <>
      <p className="compute-warning">{inputOnly ? 'Input preparation complete — review required' : result.is_mock ? 'Mock result' : 'Diagnostic preview'} · Baseline: {result.baseline_status}. This is not a verified climbing recommendation.</p>
      <a href={originalUrl} target="_blank" rel="noreferrer">Open original video</a>
      {hasOriginalMoments && <video key={originalUrl} ref={originalPlayer} src={originalUrl} controls playsInline
        preload="none" aria-label="Original video for suggestion timestamps" />}
      {playable && <video key={task!.id} ref={diagnosticPlayer} controls playsInline preload="metadata" aria-label={inputOnly ? 'Input reference video' : task!.kind === 'analyze' ? 'Source analysis video' : 'Personal skeleton video'}
        src={'/api/tasks/' + task!.id + '/artifacts/' + (result.artifacts.display_video ? 'display_video' : 'video')}
        poster={result.artifacts.poster ? '/api/tasks/' + task!.id + '/artifacts/poster' : undefined} onError={() => setError('Video unavailable. Check source access or reopen the result.')} />}
      <details><summary>Result provenance and quality</summary><p>Source recording: {result.source_video_id}</p><p>Algorithm: {result.algorithm_version}</p>
        <p>Source analysis version: {result.source_analysis_version}</p><p>Checks performed: {result.quality.check_scope}</p>
        {result.quality.warnings.map(w => <p key={w}>{w}</p>)}
        {!!result.artifacts.diagnostics && <p><a href={'/api/tasks/' + task!.id + '/artifacts/diagnostics'} target="_blank" rel="noreferrer">View computation checks</a></p>}
        {!!result.artifacts.moments && <p><a href={'/api/tasks/' + task!.id + '/artifacts/moments'} target="_blank" rel="noreferrer">View diagnostic time points and source evidence</a></p>}
        {!!result.artifacts['body-profile'] && <p><a href={'/api/tasks/' + task!.id + '/artifacts/body-profile'} target="_blank" rel="noreferrer">View body proportions used</a></p>}
      </details>
    </>}
    {inputOnly && <InputReview key={task!.id} taskId={task!.id} csrf={csrf} />}
    {error && <p role="alert">{error}</p>}<p role="status" aria-live="polite">{message}</p>
    {(!compact || !!groups?.diagnostics.length || !!groups?.insufficient.length) && <section aria-label="Diagnostic issues"><h3>Diagnostic issues</h3><p>Model checks and missing evidence, not technique recommendations or judgments of the original climber. Time links pause the diagnostic video above at a relevant frame.</p>
      {!!result?.artifacts.moments && <p>Selected review moments from the saved calculation. Other issues may remain; an empty list does not mean validation passed. In comparison videos, the skeleton and original recording share the same timeline.</p>}
      {!result ? <p>No completed analysis is available yet. Start or retry analysis above, or check My Library.</p>
        : result.is_mock ? <p>This is a mock result. No real diagnostic issues are reported.</p>
        : !groups?.diagnostics.length && !groups?.insufficient.length ? <p>No diagnostic entries were returned. This does not mean the movement passed validation.</p> : null}
      {groups?.diagnostics.map(moment => <article className="result-issue" key={moment.id}>
        <strong>{moment.kind === 'contact_gap' ? 'Contact mismatch' : moment.kind === 'model_constraint' ? 'Model check' : 'Unconfirmed evidence'} · {moment.title}</strong>
        <p>{moment.limb ? moment.limb.replace(/_/g, ' ') : 'Whole model'} · {(moment.start_frame ?? moment.frame) === moment.end_frame
          ? `${(moment.frame / result!.fps).toFixed(2)}s`
          : `${((moment.start_frame ?? moment.frame) / result!.fps).toFixed(2)}–${(moment.end_frame / result!.fps).toFixed(2)}s`}</p>
        <p>{moment.explanation}</p>{moment.gap_cm != null && <p>Reported gap: {moment.gap_cm.toFixed(2)} cm</p>}
        <button type="button" disabled={!playable} data-moment={moment.id} onClick={() => void jump(moment.at_seconds, 'diagnostic')}>View moment · {moment.at_seconds.toFixed(2)}s</button>
      </article>)}
      {groups?.insufficient.map((suggestion, index) => <article className="result-issue" key={index}><strong>Insufficient evidence</strong>
        <p>{suggestion.observed_movement}</p><p>{suggestion.explanation}</p><p>No technique recommendation is supported.</p>
        {/* Suggestion timestamps belong to their source video, not an arbitrary task artifact. */}
        <button type="button" onClick={() => void jump(suggestion.at_seconds, 'original')}>View original moment · {suggestion.at_seconds.toFixed(2)}s</button>
      </article>)}
      {!!groups?.invalidEntries && <p role="status">Some entries were withheld because their source or time information is inconsistent.</p>}
    </section>}
    {(!compact || !!groups?.techniques.length) && <section aria-label="Technique results"><h3>Technique results</h3>
      {!groups?.techniques.length && <p>{result?.technique_status === 'blocked' ? 'Technique comparison is blocked.' : result?.technique_status === 'no_improvement' ? 'No improved technique was reported.' : 'No real technique comparison results are available.'} This flow does not run technique comparison.</p>}
      {!!groups?.pendingCandidates && <p>Uncompared candidates were not promoted to technique results.</p>}
      {groups?.techniques.map((s, index) => <article className="result-issue" key={index}><strong>Model comparison result · {s.technique}</strong>
        <p>{s.observed_movement}</p><p>{s.explanation}</p><p>A model candidate, not verified climbing advice.</p>
        <button type="button" onClick={() => void jump(s.at_seconds, 'original')}>View original moment · {s.at_seconds.toFixed(2)}s</button>
      </article>)}
    </section>}
    {!compact && <details className="result-examples"><summary>Example suggestions · illustration only</summary>
      <p>These examples explain the interface. They are not observations or advice for your uploaded video, and are not linked to its timeline.</p>
      <article><strong>Example · Drop knee</strong><p>Illustrative observation: hips move away from the wall during a reach.</p><p>Illustrative suggestion: turning the hip inward may reduce the reach distance.</p></article>
      {groups?.examples.map((s, index) => <article key={index}><strong>{result?.is_mock ? 'Mock example' : 'Example'} · {s.technique}</strong><p>{s.observed_movement}</p><p>{s.explanation}</p></article>)}
    </details>}
  </section>
}
