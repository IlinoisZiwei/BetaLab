# BetaLab

**Public, no-login demo:** [Watch all three skeleton studies](https://ilinoisziwei.github.io/BetaLab/demo.html). This separate static page plays approved pre-generated videos; it does not provide accounts, uploads, saved collections or live computation.

[English](README.md) · [简体中文](README.zh-CN.md)

A mobile-first climbing prototype built with React, TypeScript, Vite, FastAPI and PostgreSQL. This handbook describes the **implementation and local integration notes updated December 5, 2026**; this does not imply that the deployed site includes every feature. It replaces the separate phase reports and handoff guides; their originals remain in a local-only archive, excluded from Git commits and pushes.

## Contents

1. [Project overview](#overview)
2. [Current implementation status](#status)
3. [Repository structure](#structure)
4. [Local setup and startup](#setup)
5. [Product workflows](#workflows)
6. [Backend and API contracts](#api)
7. [Video and skeleton pipeline](#pipeline)
8. [Data and assets](#data)
9. [Results and known limitations](#results)
10. [Testing and performance](#testing)
11. [Demo and troubleshooting](#demo)
12. [Responsibilities and next steps](#next)
13. [References and version history](#history)
14. [Local prepared-case generation](#local-generation)
15. [Interactive climbing playground](#climbing-playground)
16. [Portable algorithm and resource packs](#portable-runtime)

<a id="overview"></a>
## 1. Project overview

BetaLab connects route browsing, climbing videos and body-proportion-based skeleton previews. The intended workflow is to analyze an uploader's movement, adapt it to another user's height and arm span while preserving contact order and timing, then compare a small number of applicable techniques after validation.

The local application includes authenticated accounts, persistent uploads, private media, background tasks and notifications. Algorithm coverage is bounded: the three prepared cases support local personalized diagnostic generation (§14); arbitrary uploads support input extraction and calibration review, not complete skeleton adaptation yet.

The [GitHub Pages site](https://ilinoisziwei.github.io/BetaLab/) is a static frontend deployment. It does not host the local API, database, private uploads or worker. A Git push does not transfer local user data or scientific model assets.

<a id="status"></a>
## 2. Current implementation status

| Area | Available locally | Remaining work |
| --- | --- | --- |
| Accounts and videos | Authentication, profile, route-linked upload, playback, visibility and deletion; verified backup/restore of database, uploads and compute storage | Deployment hardening and broader device testing |
| Catalog | Movement Fishtown and 73 highlighted route-photo entries, plus r1 | Review uncertain photo annotations; additional catalog data |
| Tasks and notifications | Persistent queue, one worker, retries, notifications, protected artifacts | Broader operational/performance testing |
| Upload analysis | Automatic submission, submission recovery, failure/retry and refresh recovery | More real-video failure cases and clearer corrective guidance |
| Community → My Library | Source-bound generation request, body inputs, task state and diagnostic playback | Arbitrary-video reconstruction; validate physical feasibility |
| New-video inputs | Extraction, contact versions, local calibration; measured-input panel assembly/camera alignment and unified export | Real handheld calibration data, automatic moving-camera recovery, body depth/source reconstruction and adaptation |
| Trial2 geometry | v5 source and target diagnostic previews | Baselines still fail; source-motion investigation is currently paused |
| Result presentation | Separate examples, geometry/full-model diagnostics and gated technique results | Validate model feasibility; real technique comparison remains deferred |
| Social interactions | Persistent comments with one level of replies, comment likes, timestamped live comments (danmaku), video likes/saves/shares, want-to-try routes and follow, on uploads and bundled samples alike; author page from a tap or right swipe (N2.8); All / Following public-video feeds; draggable short-video timeline; explicit attempt visibility controls; real My Page social statistics; Community feed paging; share links | Private-account follow approval, public liked/saved collections and real-device rehearsal; see `docs/SOCIAL_API.md` |

Task completion means computation and storage finished. It does not mean the climbing movement passed geometric or physical validation.

<a id="structure"></a>
## 3. Repository structure

```text
BetaLab-github/
├── README.md / README.zh-CN.md   English handbook and matching Chinese edition
├── src/                         Main React application and shared API client
│   ├── app/                     Pages, session/navigation hooks and coordination
│   ├── features/                Catalog, comments, videos and isolated climbing playground
│   ├── components/              Shared controls and media components
│   ├── styles/                  Main UI styles in preserved cascade order
│   ├── compute/                 Task, upload, input review and results UI
│   └── data/                    Route-photo catalog metadata
├── backend/
│   ├── app.py                   Assembly, middleware and health check
│   ├── auth.py / database.py    Session authentication and database connections
│   ├── routes/                  Account, catalog and video endpoints
│   ├── media.py                 Shared byte-range file transport
│   ├── db/                      Versioned migrations and catalog seed
│   └── compute/                 Task service, worker and scientific adapters
├── algorithm_runtime/           Pinned Beta Translator source, manifest and dependency lists
│   └── videos/outputs/models/    Separately installed resources; ignored by Git
├── public/media/                Bundled public demonstration media
├── vite/plugins/                Five preview/build plugins
├── tests/build/                 Plugin contracts and live dev-server regression
├── scripts/                     Asset preparation/import utilities
├── tests/frontend/              Frontend classification tests
├── tests/compute/               Contracts, API, scientific and browser tests
│   └── support/                 Disposable database and browser environment helpers
├── docs/compute/examples/       Machine-readable schemas and example payloads
├── local-server/                Historical unauthenticated Trial2 experiment
├── compute.html                 Separate authenticated compute review page
└── compose.yaml / .env.example  Local database and environment configuration
```

`backend/README.md` is a compatibility symlink to the English handbook, not a separately maintained document. Existing source comments referring to it still resolve.

The normal entry is `/`; `/compute.html` is a developer review tool. `local-server/` and `/api/skeleton-jobs` belong to the old experiment on port 8787; the current main-page compute flow uses `/api/tasks` through port 8788. Keep legacy timings and outputs separate from v5.

Within `backend/compute/`: `api`, `service`, `storage`, `runner`, `worker` and `media` handle execution and access; `real_job` and the fitting/geometry modules handle Trial2; `input_job`, `input_schema`, `input_calibration` and `input_review` handle new-video inputs; `contact_schema` and `contact_review` handle manual contact versions and dense exports; `world_schema`, `world_geometry`, `world_job` and `world_review` handle versioned global geometry; `preflight` and `standby` support demonstrations. `mock` is explicitly synthetic. File locations and algorithm logic were not changed during documentation consolidation.

Generated `dist/`, private `data/`, virtual environments and `backend/compute/runs/` are not source documentation. Historical `before-*.css` backups are preserved outside the repository and excluded from source/commits.

The first deduplication pass shares `src/api.ts` between the main UI and compute review page, including JSON/multipart requests and explicit CSRF. Both use Task/Result/Moment/Note definitions in `src/compute/results.ts`; the review page keeps CSRF in component state. Upload progress still uses its existing XHR path. Shared `backend/media.py` handles byte ranges only: callers keep their authorization, path checks and artifact checksums, plus existing endpoint-specific headers/range policies. Test cases use `tests/compute/support/` helpers instead of invoking another test class's lifecycle methods. Helpers isolate in-memory login throttling per disposable test environment; production throttling is unchanged. No solver, engine version, evidence or legacy algorithm code changed. The second pass completes App/page and business-router separation; the third pass organizes CSS and extracts Vite plugins.

In the second pass, `src/App.tsx` selects pages and renders navigation/global dialogs; `src/app/pages/` holds page presentation, and `useAppController.tsx` coordinates cross-page actions and supplies page-specific data/callbacks. Session/navigation hooks live in `app/hooks/`; catalog loading, example comments and upload/video lists live in `features/`. One video reducer updates owned, public and route-Beta collections on upload, visibility changes and deletion. History display records derive from owned videos; account changes reset state and cancel old list requests. Samples remain separate from actual videos. Backend `auth.py` provides shared authentication; `routes/accounts.py`, `catalog.py` and `videos.py` own business endpoints. Endpoints, authorization, CSRF, upload rules and algorithm logic are preserved.

In the third pass, `src/index.css` contains only font/Tailwind imports and 12 ordered stylesheet imports. `src/styles/01–05` preserve the existing foundation, typography/motion, workspace, theme and community-control layers; `06–12` retain subsequent navigation/media, home, catalog, shared polish, route/upload, inner-page and community/viewport overrides. Numbers encode cascade order: do not alphabetically reorder imports. Apparently repeated declarations with context-dependent effects are retained. `src/compute/*.css` remain loaded by their existing components.

`vite.config.ts` retains build entries, plugin order, aliases, proxies and private-directory denial. Site metadata, error replay, React refresh fallback, Make kit and linked-package sourcemaps each live in `vite/plugins/`; the sourcemap plugin receives the project root explicitly so moving its file does not change path resolution. No dependencies, Figma settings, business code or algorithms changed.

<a id="setup"></a>
## 4. Local setup and startup

Run commands from the repository root. Requirements: Node.js 22.12+, Python for the API, Docker Desktop/Compose or an existing PostgreSQL server, and FFmpeg/ffprobe. Real computation additionally requires the bundled Python 3.12 runtime and separate model/case packs (§16); an external pinned CIS5810 checkout is optional. A fresh independent venv was validated on this Mac; other operating systems remain untested.

### Install and configure

```sh
npm ci
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
cp .env.example .env
```

Copy `.env.example` only when creating a new configuration; preserve an existing `.env`. Set the local database password, then configure:

| Variable | Required setting |
| --- | --- |
| `POSTGRES_HOST/PORT/DB/USER/PASSWORD` | Same database for API and worker; Compose defaults to host 127.0.0.1, port 5433 |
| `APP_ORIGINS` | Exact browser origins; add `http://127.0.0.1:5173` for the commands below |
| `UPLOAD_DIR` | Private upload directory; default `./data/uploads` |
| `COMPUTE_MODE` | `real`; use `mock` only for explicitly synthetic development/testing |
| `COMPUTE_STORAGE_DIR` | Private artifact directory; default `./data/compute`, never inside `public/` |
| `BETA_TRANSLATOR_ROOT` | Optional pinned external checkout; empty uses `algorithm_runtime/` |
| `BETA_TRANSLATOR_PYTHON` | Optional override; defaults to the selected runtime's `.venv/bin/python` |
| `COMPUTE_TIMEOUT_SECONDS` | Default 1800; per-job timeout, not a latency promise |
| `REGISTRATION_ENABLED` / `COOKIE_SECURE` | Local registration policy; secure cookies for an HTTPS deployment |

`.env.example` includes the common localhost ports. Add the exact LAN origin or any other frontend port you use. Keep secrets and private data out of Git.

### Database

```sh
docker compose up -d db
backend/.venv/bin/python -m backend.db.manage migrate
backend/.venv/bin/python -m backend.db.manage seed
```

For an existing host PostgreSQL server, configure `POSTGRES_*` and use `migrate --direct` / `seed --direct` instead. Do not edit applied migration files; add a new numbered migration. Catalog seed and migrations are repeatable.

### Start services in separate terminals

```sh
# API
backend/.venv/bin/python -m uvicorn backend.app:app --host 127.0.0.1 --port 8788
```

```sh
# Preflight followed by the single persistent worker
backend/.venv/bin/python -m backend.compute.preflight run
```

```sh
# Frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173`; API reference is `http://127.0.0.1:8788/docs`. Preflight checks scientific inputs and dependencies; add `--vision` for fresh-video extraction. The separate installer and resource-pack steps are in §16. API and worker must share database and storage settings. Environment variables already exported in the shell can override `.env`.

Build with `npm run build`; `npm run preview` previews static output and does not replace the API/worker development setup. To stop/start the Compose database without deleting its volume, use `docker compose stop` / `docker compose start`.

For LAN testing, bind Vite to `0.0.0.0`, add the exact LAN origin to `APP_ORIGINS`, and keep the API behind the same-origin proxy. The host must remain running. HTTPS, tunnels, physical-phone acceptance and database/media backup recovery still need coordinated validation.

<a id="workflows"></a>
## 5. Product workflows

- **Upload:** choose a route → Add my video → title and Private/Public → upload. Saving and analysis submission are separate operations: an analysis failure does not delete the video. Refresh can recover the task or offer Start analysis if submission never reached the server. Retry creates a new attempt.
- **Community:** open a public video, then select its route chip to see the wall, mark the route Want to Try, or open Watch Community Beta. The same video keeps its likes, comments, and saved state in both places. Community Beta lists public uploads with `share_as_beta=true` and designated preset beta clips. Opting in exposes the uploader measurements for comparison.
My Page contains the My Library collections, including the My Skeletons tab. The notification bell opens task notifications; Community generation opens the selected skeleton task automatically. Background polling does not add a toolbar to the home layout.

- **Personal skeleton:** open an actual Community video → Generate beta → retrieve its source analysis → enter height and arm span → submit → My Library / My skeletons → notification or saved result. Requests bind to the actual video and analysis version, never a substitute from the same route. The supported Trial2 analysis and the three pinned prepared cases (§14) can seed this diagnostic flow; arbitrary uploads cannot yet do so.
- **New-video review:** after input preparation, open New video inputs → inspect candidates and reference image → review calibration → save. Input completion does not unlock personal generation.
- **Results:** example suggestions are isolated; real diagnostic moments seek within their own task video. Personal outputs stay private and continue to depend on access to the source video.
- **Calendar:** My Page records climbing activity; manually recorded climbing dates are separate from video upload dates.

<a id="api"></a>
## 6. Backend and API contracts

Browser requests use same-origin `/api`, session cookies and `X-CSRF-Token` on authenticated mutations. Mutation origins must match `APP_ORIGINS`, including registration/login. Ownership comes from the session. Sessions use HttpOnly cookies; restore CSRF state through `/api/auth/me` after refresh.

| API group | Routes and purpose |
| --- | --- |
| Account | `POST /auth/register`, `/auth/login`, `/auth/logout`; `GET /auth/me`; `PUT /profile` |
| Catalog/health | `GET /health`, `/gyms`, `/routes`, `/routes/{id}` |
| Uploads | `POST /videos`; `GET /videos`, `/videos/{id}`, `/videos/{id}/content`; `PATCH` / `DELETE /videos/{id}` |
| Upload orchestration | `GET` / `POST /tasks/upload-analysis/{video_id}`; uploader-only |
| Tasks | `POST /tasks/analyze`, `/tasks/generate`; `GET /tasks`, `/tasks/{id}`, `/tasks/{id}/result` |
| Retry | `POST /tasks/{id}/retry`; new attempt, original failure retained |
| Source reference | `GET /tasks/source-analysis/{video_id}`; returns usable source ID/version and quality, not another user's private task |
| Artifacts | `GET /tasks/{id}/artifacts/{name}`; shared source preview via `/tasks/source-analysis/{video_id}/artifacts/{name}` limited to allowed preview types |
| Input review | `GET` / `POST /tasks/{id}/input-review`; owner-only, versioned calibration |
| Contact review | `GET` / `POST /tasks/{id}/contact-review`; optional GET `version`; owner-only |
| Contact computation input | `GET /tasks/{id}/contact-review/export?version=...`; confirmed version required |
| Global geometry | `GET` / `POST /tasks/{id}/world-review`; owner-only, optional GET version |
| Global computation input | `GET /tasks/{id}/world-review/export?version=...`; pinned version, unresolved states retained |
| Notifications | `GET /notifications`; `PATCH /notifications/{id}/read` |
| Comments | `GET` / `POST /videos/{id}/comments` (top level, paged; `total_with_replies`); `GET /comments/{id}/replies`; `DELETE /comments/{id}` (author only); `PUT` / `DELETE /comments/{id}/like` |
| Video reactions | `PUT` / `DELETE /videos/{id}/like` and `/videos/{id}/save`; `POST /videos/{id}/share`; `GET /videos/{id}/danmaku`; `GET /social/videos?ids=` (counts and own state for up to 100 ids); `GET /me/saved-videos` |
| Routes and people | `GET /me/wanted-routes`; `PUT` / `DELETE /routes/{id}/want`; `PUT` / `DELETE` / `GET /users/{id}/follow`; `GET /me/following`; `GET /users/{id}/profile` (author page: public view only) |

All routes above have the `/api` prefix. Interactive OpenAPI describes exact payloads. Compute [schemas and fixtures](docs/compute/examples/) remain machine-readable examples; authoritative models are `contracts.py` and `input_schema.py`. Exporting examples uses `python -m backend.compute.export_examples` in the API environment.

Upload defaults: MP4/MOV, at most 90 seconds and 200 MiB, verified by ffprobe. Multipart fields include route, visibility, optional Beta-sharing flag, title, description and video. Private videos cannot be shared as Beta. Unsupported browser codecs in an otherwise accepted MOV are not automatically transcoded on upload.

Profile height is 100–230 cm and arm span 80–260 cm. Missing values may stay null; `PUT /profile` is a full update, so omitted/null measurements clear them. Generation requires user-entered or manually corrected target measurements.

Task states are `queued → running → succeeded / failed`. Stages describe actual work, not invented percentages. An algorithm can finish with insufficient evidence. Idempotency keys for analyze/generate/retry prevent duplicate acceptance; reusing a key with different input returns 409. Notifications and terminal results are committed together. A single-worker lock protects execution; interrupted running tasks become retryable failures on recovery.

Errors use `{"error":{"message":"..."}}`; task failures additionally carry structured `Task.error`. Typical statuses: 401 login, 403 Origin/CSRF, 404 missing/inaccessible resource, 409 conflict/stale/not ready, 422 invalid input. Upload and task lists use their documented pagination parameters.

Artifacts remain private and checksum-verified. Source visibility/deletion is checked during task handling and reads; a viewer loses access to derived outputs when source access is withdrawn. Access revocation is not a complete disk-retention/garbage-collection policy. Personal tasks and notifications are owner-only.

<a id="pipeline"></a>
## 7. Video and skeleton pipeline

### Trial2 diagnostic path

The original recording is matched by SHA-256, uses route `r1`, engine `trial2-source-fit-v5`, calibration `trial2-grid143-v2` and reference frame 450. It has 976 frames at 30 fps. A different upload on the same route cannot inherit its evidence.

Confirmed inputs: adjacent hole centers are 14.3 cm apart on both axes; upper wall is 70° and middle/start wall 28° relative to horizontal; upper/lower folds and the ground image line are confirmed. Height is approximately 173 cm; arm span 176 cm is an allowed assumption, not a measured fact. Bottom-wall geometry, camera assumptions and ground contacts are not fully established.

Source fitting and target adaptation preserve declared contact order/timing. Their outputs remain diagnostic because the current baseline fails. No automatic full-physics continuation or real technique comparison runs after preview generation.

### Independent new-video path

`video-inputs-v1` prepares a fresh task directory, samples up to 15 fps at width 720 with an explicit original-frame/timestamp map, extracts RTMW whole-body pose and MediaPipe tracking, builds wall/hold candidates, predicts contacts, and publishes review inputs. It records source/model/code hashes and does not reuse upstream Trial2 output caches.

Artifacts include sampled video, reference image, numbered holds, masks, pose, identity/alignment data, frame map, contact rows/events, summary and provenance. The video is the sampled input recording, **not a generated skeleton**. Detector scores and `accepted_model` contacts are not human confirmation; missing observations and homography/parallax limitations remain relevant.

The calibration editor provides guided panel/grid inputs and an advanced JSON view. Select hold IDs; supply each convex wall polygon, four grid corners ordered top-left → top-right → bottom-right → bottom-left in wall-grid coordinates, horizontal/vertical interval counts, angle from horizontal (null if unknown), and measurement notes. Click the reference image for pixel coordinates. Count hole intervals, not holes.

Saved reviews have immutable versions and reject stale updates, unknown holds, wrong reference frames or invalid geometry. Coordinates are plane-local centimeters. Holds outside all panels or in overlapping panels remain unassigned/ambiguous. Confirm identity only after review; calibration JSON keeps `contact_reviewed=false`, with contact confirmation tracked in a separate version. Global wall/camera review now has a separate entry, but real footage lacks measured inputs and source adaptation is not integrated; new videos retain `generation_ready=false`.

### Manual contact review

Open a completed new-video input task in My skeletons → New video inputs → Contact and release review. Load automatic candidates, change limb/hold assignments and contact/release frames, add/remove intervals, mark hold/free/unknown, and record observations. Use the numbered hold image and dedicated video player to inspect contact/release moments. Candidates are not automatically human-confirmed; edits require confirmation again, and drafts can be saved.

Times use sampled analysis frames with half-open intervals `[start_frame, release_frame)`. At 15 fps, [3,9) covers frames 3–8 and 0.2–0.6 seconds; release may equal frame count. Beta Translator's inclusive `end_frame` converts to `release_frame=end_frame+1`, with attribution in code. Gaps and unresolved wall/ground contact remain unknown; mark free only when visibly off the wall. Different limbs may share a hold; intervals for one limb cannot overlap. Holds must come from this task's candidates or an explicitly pinned human hold-review version; missed holds can be added in the reference-image editor.

Saving binds the task, source video and five original artifact SHA-256 values into an immutable version in private `COMPUTE_STORAGE_DIR/contact-reviews/{task_id}/`. Predictions, calibration and Trial2 evidence are not overwritten. Stale concurrent updates return409; the UI retains unsaved edits and offers reload. Current/previous versions can be inspected; historical versions remain addressable. Confirmation means the intervals were reviewed, not that unknown gaps are resolved or geometry/mechanics passed.

Future consumers use `GET /api/tasks/{id}/contact-review/export?version={full hash}` or `contact_review.export(task_id, owner_id, version)`. An explicit confirmed version is required; drafts return409. The export contains normalized intervals, per-frame states and hold IDs for all four limbs, original source-frame/time mapping and input hashes. Every read rechecks ownership, source access and content integrity. This input interface is ready for downstream use; the worker does not yet reconstruct new-video source motion or start adaptation from an export.

### Global wall and camera review

Open a completed new-video input task → Global wall and camera alignment. First save wall calibration with confirmed identity and a confirmed contact version, then enter geometry JSON. Blank templates keep unknown values null and cannot be saved as valid calibration. A separate scientific process handles this step; Trial2 diagnostics and technique comparison are not invoked.

- **Panel assembly:** centimeters, right-handed coordinates, Y up. Supply a root origin and orthogonal unit u/v axes matching its local grid; an arbitrary origin does not establish ground height. Each parent/child join supplies corresponding ordered local seam endpoints and a signed fold angle (right-hand rotation along the parent edge). Panels must form a connected tree, edge lengths must agree within 0.1 cm, and resulting inclination must agree with separately supplied wall angles within 2°.
- **Camera:** supply fx/fy/cx/cy, [k1,k2,p1,p2,k3] distortion and provenance for the exact sampled image resolution/crop, not the original phone resolution. Each camera frame needs at least six well-spread noncoplanar fit points across folded panels and two distinct independently observed check points, pairing local wall centimeters with image pixels. PnP solves extrinsics only; it does not guess intrinsics. Fit RMSE must be ≤5 px, check maximum ≤8 px, and all controls must lie in front of the camera. The UI shows reference-frame observation/projection overlays and errors.
- **Handheld video:** the reference camera is not reused by default. Supply controls per aligned frame; missing frames stay unaligned. No camera interpolation or multi-plane homography-as-3D inference occurs. Only explicitly confirmed fixed-camera recordings may reuse the reference camera, gated by valid tracking and maximum image displacement ≤3 px. This is a conservative screen, not independent calibration accuracy.
- **Unified output:** undistorted hold rays intersect assigned world planes to form wall-surface anchors. Two-dimensional body observations produce world-space ray origins/directions and original scores, never invented depth. Unobserved identity, low scores (<0.3), invalid points and uncalibrated frames retain nulls. Contacts retain the pinned manual review's source frame/time mapping and bind to world hold targets; these targets are not actual joint locations or measured hold protrusion. Body depth, full motion and physical feasibility still require reconstruction.

Versions live separately under `world-reviews/{task_id}/{version}.json`, binding wall/contact versions, input artifacts and implementation hashes without overwriting predictions. GET supports historical versions; exports require an explicit full version and recheck access/dependency integrity. Exports include panel frames, camera extrinsics, per-frame camera indices, holds, pose rays, contact targets and missing-camera frames. Calibration does not unlock generation: `generation_ready=false`.

**Real-data status, confirmed by the user:** footage is handheld; no acceptance video has been selected, wall inclinations/seams are unmeasured, and camera intrinsics are unavailable. Only 14.3 cm grid spacing is confirmed. Code and synthetic acceptance are complete; real-video global calibration is not. Next collect a chosen recording, measured seam/grid correspondences and wall angles, camera calibration matching resolution/focal length/crop, and controls at target frames. Grid spacing alone does not validate the camera/wall geometry used by this implementation. Trial2's 28°/70° measurements are not transferred to other videos.

<a id="data"></a>
## 8. Data and assets

Movement Fishtown retains gym ID `gym-a`. Its photo import adds 73 entries from IMG_7518–IMG_7544; with r1 this gives 74 catalog entries. Long Reach (`r2`) is removed from browsing; migration 009 preserves referenced uploads by archiving the route when needed. Different photographs may show the same physical route; the import does not deduplicate physical routes.

- Catalog: `src/data/movementRoutes.json`; import migration 008 and removal migration 009.
- Images: `public/media/movement-facetime/`. The historical directory spelling remains for compatibility; the displayed gym name is Movement Fishtown.
- Original media attribution: [MEDIA-SOURCES.txt](MEDIA-SOURCES.txt).
- Highlighted photos are visual edits, not exact segmentation masks or calibrated algorithm inputs. Unspecified grades are Unrated; white routes in IMG_7536 and small teal holds in IMG_7539 need review.
- `scripts/import-route-photos.py` prepares assets from the separate full-quality delivery folder; it is not a startup step. Gym B has no supplied route footage.

Private uploads use `UPLOAD_DIR`; task work, published artifacts and immutable reviews use `COMPUTE_STORAGE_DIR`. Local test reports and standby packages live under ignored `backend/compute/runs/`. They are machine-local evidence, not files guaranteed to exist in a fresh clone. Database records, upload files and compute storage are backed up together; see Backup and restore below.

### Backup and restore

Back up all three together, or upload and artifact records stop matching their files. From the repository root, with the API environment (Docker by default; add `--direct` for host PostgreSQL tools, as with `manage`):

```sh
python3 -m backend.db.backup backup                  # writes backups/<UTC time>/
python3 -m backend.db.backup verify backups/<folder>  # restore into a scratch database and compare
python3 -m backend.db.backup restore backups/<folder> --yes
```

A backup holds `db.dump`, `uploads.tar.gz`, `compute.tar.gz` and `manifest.json` (row count per table, every upload and published artifact key the database references, SHA-256 of each file). **Run `verify` after every backup**: it restores into `<POSTGRES_DB>_restore_check`, compares every table's row count and checks each referenced file is archived, then drops the scratch database; a damaged file or a missing video/artifact fails with a non-zero exit. `restore` needs `--yes`; stop the API and worker first. It moves the current upload and compute folders to `<folder>.before-restore-<time>` instead of deleting them. `backups/` is git-ignored: it contains user data and password hashes, so keep copies off the repository and on another disk or machine.

<a id="results"></a>
## 9. Results and known limitations

| Result class | Meaning |
| --- | --- |
| Example | Interface illustration or mock content, not an observation of this upload |
| Diagnostic | Real model error or insufficient evidence, with source-bound time links |
| Technique result | Only promoted with non-mock evidence, passed baseline, compared candidates and `full_model` checks; no such comparison currently runs |

Latest v5 geometry evidence:

| Metric | Source, 173/176 cm | Target, 170/175 cm |
| --- | ---: | ---: |
| Maximum known-wall contact gap | 16.74 cm | 16.66 cm |
| Frames above the 5 cm diagnostic threshold | 6 | 4 |
| Rate violations | 0 | 0 |
| Frames with known-wall joint-center penetration above 1 cm | 0 | 0 |
| Overall baseline | failed | failed |

The remaining source segments are left hand H137 at frames 175–178 (5.833–5.933 s), and right foot H149 → H163 at frames 298–299 (9.933–9.967 s). Review release/switch timing and actual foot contact mode before revising evidence. Previously confirmed wall angles/folds do not need repeated confirmation. Ground has 78 unverified candidate samples; H109 right-foot frames 239–253 retain insufficient-evidence labels.

Joint-center checks do not establish whole-body collision avoidance, balance, contact forces or physical feasibility. Global 3D reconstruction for new videos, reliable automatic body measurements, full-model physics and technique optimization remain incomplete. Trial1's 2D technique constraints cannot be directly treated as validated constraints for the Trial2 3D model.

<a id="testing"></a>
## 10. Testing and performance

### Reproducible checks

```sh
npx tsc --noEmit
npm run build
node --test tests/frontend/*.test.ts tests/build/*.test.ts
backend/.venv/bin/pip install -r backend/requirements-test.txt
backend/.venv/bin/python -m unittest discover -s tests/compute -v
```

Database tests require an explicitly configured disposable test database via `POSTGRES_*`; do not point them at application data. Then enable `BETALAB_TEST_DB=1`. Tests create isolated schemas; some worker locks are database-wide, so run worker/browser suites sequentially.

Browser tests additionally need `backend/requirements-browser.txt` and `backend/.venv/bin/python -m playwright install chromium`. Scientific tests use the verified Beta Translator Python environment. Opt-in examples:

Browser tests resolve Node from PATH by default; set `BETALAB_NODE` to an absolute executable path for another installation. Tests do not depend on a personal machine path.

| Test file | Additional opt-in |
| --- | --- |
| `test_community_browser.py` | `BETALAB_COMMUNITY_TEST=1` |
| `test_upload_browser.py` | `BETALAB_UPLOAD_BROWSER_TEST=1` |
| `test_result_browser.py` | `BETALAB_RESULT_BROWSER_TEST=1` |
| `test_input_browser.py` | `BETALAB_INPUT_BROWSER=1` |
| `test_world_review.py` | `BETALAB_WORLD_TEST=1` |
| `test_world_browser.py` | `BETALAB_WORLD_BROWSER=1` |
| `test_world_geometry.py` | Scientific Python (OpenCV/NumPy) |
| `test_review_client_browser.py` | `BETALAB_REVIEW_CLIENT_TEST=1` |
| `test_video_management_browser.py` | `BETALAB_VIDEO_BROWSER_TEST=1` |
| `test_new_inputs.py` | `BETALAB_TEST_INPUTS=1` |
| `test_phase5_rehearsal.py` | `BETALAB_REHEARSAL_TEST=1` |
| `test_social_browser.py` | `BETALAB_SOCIAL_BROWSER=1` (no recordings needed; touch gestures, samples, failure states, account switching; `BETALAB_CHROME` may point at a Chrome binary) |

These suites also require their documented local recordings/reports and source environment; inspect their setup prerequisites before running in a fresh clone. Several browser tests deliberately import verified precomputed artifacts and do not rerun source fitting.

### Mock notification and result fixtures

Run the isolated mock executor with either terminal outcome. It writes JSON files to a local directory without using the database.

```sh
backend/.venv/bin/python -m backend.compute.mock docs/compute/examples/analysis-request.json --out /tmp/betalab-fixtures/success --outcome success
backend/.venv/bin/python -m backend.compute.mock docs/compute/examples/analysis-request.json --out /tmp/betalab-fixtures/failure --outcome failure
```

Use `notifications-empty.json` for an empty inbox and `notifications-page.json` for the notification linked to the final task in `history.json`. The latter file also contains the queued and running snapshots. Delay the response to exercise loading, or return `api-error.json` with HTTP 503 to exercise retry. `result.json` contains the successful mock payload and is `null` for a failed task. Tasks, notifications, and results from these commands are marked as mock.

### Latest regression and historical algorithm evidence

Global-alignment acceptance passed 41 ordinary backend tests (74 discovered, 33 environment-gated skips), two separately enabled scientific API tests, four known-truth scientific geometry tests, 15 frontend/build tests and six browser cases (three further browser cases skipped). Type checking and production build passed. Tests cover joined seams, camera/hold truth, world pose rays/contact anchors, handheld missing-frame behavior, fixed-camera motion rejection, invalid calibration, pinned versions, stale conflicts, access/integrity, UI errors, reprojection overlay and refresh. Geometry and GUI success use explicitly synthetic measured inputs; real handheld calibration remains blocked by missing data. Existing compute files other than API route registration are byte-identical; no Trial2 refit or technique comparison ran. Evidence: `backend/compute/runs/world-alignment-acceptance/`.

Manual-contact acceptance passed 41 backend tests (67 discovered, 26 environment-gated skips), 15 frontend/build tests and five enabled browser cases (three additional cases skipped), plus type checking and production build. Six contact-specific tests cover interval boundaries, overlap/hold validation, unknown coverage, versions, draft export rejection, concurrent conflicts, source/review tampering and access control. The input browser case edits limb, hold and contact/release frames, saves, seeks, exports and verifies refresh recovery on mobile/desktop viewports. Synthetic corrections test the workflow; they are not reviewed climbing evidence. Existing Trial2/scientific compute modules are unchanged; no source fitting or technique comparison was rerun. Evidence: `backend/compute/runs/contact-review-acceptance/`.

The third structural pass passed 15 frontend/build tests (nine existing frontend cases, five plugin contracts and one live dev-server test), five enabled browser cases, and 35 backend tests (61 discovered, 26 environment-gated skips). Browser discovery skipped three additional opt-in cases. Type checking, production build and diff checks passed. All eight generated JS/CSS/HTML/robots files matched the pre-refactor build byte for byte; concatenated CSS declarations and order matched exactly. The other 88 snapshotted source files, including compute and legacy code, were unchanged. Plugin regression covers metadata, error replay, refresh fallback, Make kit, linked sourcemaps, API proxies and private-file denial. No source fitting or technique comparison was rerun. Local evidence: `backend/compute/runs/refactor-round3/`.

The second structural pass passed 35 API/contract/operations tests (61 discovered, 26 environment-gated skips), nine frontend tests, and six separately enabled browser cases: upload/retry, result playback, input review, compute review, video visibility/deletion/refresh, and Community retry/account isolation. Type checking and production build passed. The pre/post-extraction OpenAPI schemas are identical; all 31 snapshotted compute Python files and the main CSS file are byte-identical. No source fitting or technique comparison was rerun. Local records: `backend/compute/runs/refactor-round2/`.

The first deduplication regression passed 33 API/contract/operations tests (58 discovered, 25 environment-gated skips), seven frontend tests, four separately enabled browser cases (upload/retry, result playback, input review and compute-review login/upload/notifications/playback), and one calibration/provenance test in the scientific environment. Type checking, production build and diff whitespace checks passed. Media tests cover byte-exact partial/open-ended/suffix responses, invalid ranges, endpoint-specific compatibility, private access and integrity. The 39 snapshotted compute/legacy modules outside media were byte-identical. Scientific source fitting and technique comparison were not rerun. Local records: `backend/compute/runs/refactor-round1/`.

Run ordinary API tests without enabling scientific prerequisites; use the Beta Translator Python environment for scientific tests. Browser suites require the source checkout but do not need scientific imports in the API interpreter. The shared fixture gives each schema its own login-throttle state to avoid unrelated suites exhausting the same in-memory limit.

The earlier new-input update recorded 56 discovered tests: 32 passed, 24 environment-gated skips. Separately, two real new-input worker tests, a scientific plane-calibration test, input-review and upload browser suites, and four frontend classification tests passed. Type checking and production build passed. Skips are not passes; these figures are historical execution evidence, not a new algorithm run during refactoring.

| Run | Input | Measured time and scope |
| --- | --- | --- |
| v5 source | Trial2, 32.533 s, 976 frames | 371.44 s analysis |
| v5 target | Same source, 170/175 cm | 93.93 s generation |
| New-video extraction | 4 s Trial3 clip starting at original 5 s; 720×1280, 60 analysis frames | 34.07 s initial direct run; approximately 22–24 s scientific processing in queue acceptance |

The new-video clip produced 50 hold candidates and 240 limb observations; it is not full-length Trial3 acceptance. The recorded local machine is Apple M5 with 16 GiB RAM. CPU contention, warm files/models and queue delay affect measurements. No phone latency or stable preview-time target is established.

Local evidence paths: `backend/compute/runs/phase3-real-62fc330f/validation.json`, `new-inputs-acceptance/validation.json`, `new-inputs-suite.log`, and `community-v5-*/` under the same runs directory. Chromium viewport tests are not physical iOS/Safari or multi-phone acceptance.

<a id="demo"></a>
## 11. Demo and troubleshooting

The step-by-step demo, demo accounts and sample-versus-user content rules are in `docs/DEMO_SCRIPT.md`. Demo accounts are created from a Git-ignored `demo/accounts.local.json` with `backend/.venv/bin/python -m backend.db.demo_accounts demo/accounts.local.json [--upload]`; passwords never enter the repository.

Start the local stack, log in, and use an actual uploaded video to demonstrate permissions. For Trial2, upload the unchanged original to r1, run analysis, then use another account for personal generation. Show baseline labels alongside playback and diagnostic jumps. For a new video, demonstrate extracted inputs and calibration review without claiming completed adaptation.

The existing offline v5 fallback is `backend/compute/runs/standby-v5-community/index.html`, packaged as `standby-v5-community.zip` alongside it. It contains real precomputed source/target diagnostic results with failed baselines, not a live task. Verify with:

```sh
backend/.venv/bin/python -m backend.compute.standby verify backend/compute/runs/standby-v5-community
```

ZIP SHA-256: `64dcfe608ee71f8e92457991708e17ce065c94cb380ea072ef913337f654de67`. Copy it separately to another machine; it is Git-ignored. This is an artifact fallback, not a full database/application backup. Old v2 standby packages remain historical.

| Symptom | Action |
| --- | --- |
| Login/mutation rejected | Check exact origin, session and CSRF; restart API after configuration changes |
| Queue does not progress | Check database/storage settings and the single worker; a second worker is intentionally rejected |
| Worker interrupted | Restart with the same configuration; retry the failed attempt explicitly |
| Source/version mismatch | Use the correct recording and current analysis; never relabel old artifacts |
| Input extraction fails | Inspect private `work/<task-id>/worker.log`; the saved upload remains available |
| Calibration conflict | Reload the saved review before editing; supply measured geometry, not guessed pass-producing values |
| Artifact access denied | Check current source visibility and account; do not bypass protection with static URLs |
| Baseline fails | Show diagnostics and preserve the failed status; do not claim a feasible technique |

<a id="next"></a>
## 12. Responsibilities and next steps

A owns account/video foundations, storage, deployment and backup recovery. B owns catalog/community experience, persistent social interactions and shared visual polish. C owns algorithm adapters, task execution, result contracts and notification services. C has also connected the main-page compute workflows; this supersedes older plans that described that integration as wholly pending for B.

Prepared-case web generation is now integrated (§14). Remaining C work:

1. Manual contact correction is implemented; review real recordings and bind an explicit contact version when future reconstruction tasks consume these inputs.
2. Global alignment code passes synthetic known-truth acceptance; collect real handheld wall/camera measurements and per-frame controls for real-data validation. Automatic camera self-calibration/SfM is not implemented.
3. Integrate arbitrary new-video source reconstruction and target-body adaptation; prepared Trial1/3 generation does not establish this general capability.
4. When source investigation resumes, resolve the two remaining Trial2 contact segments without weakening thresholds or deleting failures.
5. Validate the existing full-model diagnostic checks and establish a valid baseline before limited applicable technique comparisons, with reproducible scoring and explanations. Initial scope preserves contact order/timing and compares at most three candidates; ties retain the baseline.
6. Measure full-length latency, test real devices, improve the developer calibration editor with B, and update standby/handoff evidence after algorithm changes.

Source-motion diagnostics and real technique comparison remain paused by the current project decision. Social persistence, deployment and device rehearsal need A/B collaboration. Email recovery, operating-system push notifications, user-created gyms/routes, cloud scaling and automatic backup tooling are outside the completed prototype.

### C readiness round — 2026-11-21

Based on main `2185169`. Trial2 source fitting, its failed baseline and real technique comparison were not changed or rerun. Implementation and final acceptance are tracked separately in `docs/DEMO_IMPLEMENTATION_PLAN.md`.

| Item | Delivered in this round | Remaining acceptance |
| --- | --- | --- |
| 1. Status reconciliation | C checklist corrected against code and test evidence | Team sign-off is not implied by an implementation checkbox |
| 2. Latest UI integration | My Page / My Skeletons test navigation, notification routing, refresh recovery; fixed Want to Try content leaking into Skeletons | Fresh real Trial2 source→target run is paused; latest lifecycle test uses explicit mocks, playback uses immutable historical real output |
| 3. Two-account access | API access matrix and browser source-privacy revocation | Physical cross-device rehearsal |
| 4. Operational recovery | Idempotency, singleton worker, process-crash recovery, restart persistence and atomic result/notification tests | Final 3–5-person live exercise |
| 5. Progress and errors | Real stage names, elapsed time, last update, queue/processing split, actionable retry guidance | No invented percentage or ETA |
| 6. Timing | Full Trial3 input extraction: 73.94 s and 71.95 s, 251 frames at 15 fps, 720×1280 | Provisional ≤120 s input-preparation target applies only to this recording/Mac; no general preview SLA or controlled cold-start/device benchmark |
| 7. Full-video input audit | Structural audit, visual overview, candidate review and persistent contact draft in isolated acceptance DB | Exact contact/release boundaries remain unconfirmed; draft is not ground truth |
| 8. Hold correction | Add missed holds or correct centers on reference image; immutable versions, bounds, provenance and access checks | No invented masks/hold size; inspect every correction |
| 9. Guided calibration | Panel boundary/grid clicks, point undo, interval counts, unknown angle fields, identity and notes; advanced JSON remains | Global seam/camera numerical review still uses the advanced editor; real measured validation remains pending |
| 10. Pinned reconstruction inputs | Calibration/contact hold-version agreement and immutable reconstruction input packages | Not a reconstruction worker, depth solver or skeleton-generation result |
| 11. Demo readiness | Local preflight, verified historical v5 fallback, isolated DB/upload/compute backup and scratch restore, handoff script | Confirm presentation machine, real phone and 3–5 participants |

**New input workflow:** open a completed new-video task → Correct or add holds → save → recheck contacts and explicitly confirm only supported intervals → save wall calibration → global alignment. Hold IDs for additions start with `manual-`; coordinates use the original sampled reference image. A correction changes a center, not a segmentation mask. Automatic files remain untouched. Contact and calibration documents pin `hold_review_version`; their versions must agree before global alignment. Historical exports remain addressable. New hold versions do not silently revise old contacts or geometry. Unsaved contact edits are retained when hold inputs change; reload explicitly to adopt the new version.

API additions (authenticated, owner-only): `GET/POST /api/tasks/{id}/hold-review`, `POST /api/tasks/{id}/reconstruction-inputs` with `world_version` and optional provenance-tagged `source_body`, and `GET /api/tasks/{id}/reconstruction-inputs/{version}`. Packages bind the source, calibration, contacts, world review, code/input hashes and coverage. They retain `generation_ready=false`; new-video depth reconstruction/adaptation is not implemented. Migrate **015_compute_timing.sql** before restarting the API/worker. Historical `started_at`/`finished_at` stay null, so the UI does not fabricate a queue/processing split.

**Actual Trial3 finding:** the initial left-foot H056 candidate spans a floor-to-wall transition and is unsupported as one confirmed hold interval. The review draft changes it to unknown; other candidates remain unconfirmed, including low-acceptance right-hand events around 10.8–13.7 s. Both extraction runs structurally produced 57 holds and 1,004 limb observations. Model acceptance and alignment flags are not independent accuracy evidence. No Trial2 angles were transferred. Historical Trial2 timings from the 2026-11-19 live walkthrough remain 353.62 s source and 88.22 s target, both diagnostic; they were not remeasured in this round.

**Validation:** 84 ordinary backend tests passed (120 discovered, 36 environment-gated skips), three separately enabled scientific API tests, five scientific geometry tests, 16 frontend/build tests and four browser cases passed. TypeScript and production build passed. Browser cases cover the latest two-account mock lifecycle/revocation, immutable historical real playback, new hold/contact editing and synthetic global alignment. The historical fixture accepts only the known localization and renderer-file differences, verifies their recorded `73a8daa` hashes, and never relabels old provenance or enables real solver reuse. Backup verification restored the isolated acceptance database to a scratch database: 18 tables, one original video and 13 compute artifacts matched. This is not a restore of the user's live preview database.

Evidence stays local and Git-ignored under `backend/compute/runs/c-readiness/`: `acceptance-summary.json`, `full-trial3/audit.json`, `trial3-review-receipt.json`, test logs, `preview-preflight.json`, backup and fallback verification. Local test credentials and raw media must stay there. The standalone read-only audit is `python -m backend.compute.input_audit <extracted-output-folder>`. The existing v5 fallback is unchanged, checksum-verified and explicitly historical; it must not be repackaged as a fresh run merely to match current code hashes.


### November 22: clearer comparison playback

Diagnostic previews now show the skeleton above the original recording, each at 960×540 within a 960×1180 synchronized video. Only holds present in supported wall-contact records are drawn; this is a display filter, not new contact validation. Existing local results use separately hashed `display_video` / `display_poster` / `display_provenance` artifacts, preserving original videos and scientific provenance. Source fitting, diagnostics and technique comparison are not rerun. A presentation regression checks panel order, dimensions, frame count and exclusion of unused/untrusted holds.

The skeleton pane uses a fixed, aspect-preserving crop enclosing the full projected motion and supported contact holds, with 12% padding on each side. The original recording remains uncropped; timestamps and diagnostics are unchanged.

### November 23: three-case local showcase

The `betalab_showcase` account has three **saved, pre-generated demonstrations**. Two demo routes were added under Movement Fishtown, explicitly marked `Demo case · venue unverified`; this is catalog placement, not a verified venue attribution. Originals are public within the local Community; the account's saved collection is private. Credentials are in ignored `demo/showcase.local.json` (never committed or served by Vite).

| Case | Prepared result | Scope |
| --- | --- | --- |
| Trial1 · Demo Study | 417 frames / 13.90 s, model height 180 cm | Existing refined-support 2D trajectory; original body unknown; arm span not independently specified |
| Corner Study · Demo | 976 frames / 32.53 s, saved target measurements shown in UI | Historical focused Trial2 diagnostic; failed baseline unchanged |
| Trial3 · Demo Study | 503 frames / 16.77 s, model height 180 cm | Existing full-sequence 2D trajectory; original body unknown; arm span not independently specified |

Community → **Generate beta / Use skeleton** → **View pre-generated example** → **Save demo to My Skeletons** → My Page → My Skeletons → Saved demonstrations. Saving is idempotent and never queues computation or changes the demo's body measurements. Saved demos retain original diagnostics and limitations. The upper pane is a focused planar skeleton/contact schematic; the lower pane preserves the complete original frame with letterboxing. Wall thumbnails are extracted from each original recording, not synthesized geometry.

Migration `016_demo_previews.sql` separates prepared demos and per-user saves from compute tasks. Authenticated `/api/demo-previews` endpoints recheck source visibility for metadata, saved listings, wall images and byte-range video delivery; checksums protect media integrity. A source made private/deleted ceases to be accessible to other users. Demo sources reject analysis submissions; ordinary upload/Trial2 workflows retain their existing behavior.

**Historical offline adapter (local web generation is now described in §14):** `backend.compute.demo_algorithm` is an offline adapter to the pinned CIS5810 `trial1_refinement_pipeline` and `full_sequence_pipeline`. It is not a new web-generation worker. Both input loaders passed local validation without solving. Default operation checks inputs only; execution additionally requires `--execute` and `BETALAB_DEMO_COMPUTE_ENABLED=1`, writes a separate upstream output run, and never calls Trial2 or technique comparison. These entry points support height/template proportions, not independently entered arm span; this legacy CLI remains separate from the new local web worker in §14.

```sh
# Use the scientific Python; these commands validate inputs without running solvers.
"$BETA_TRANSLATOR_ROOT/.venv/bin/python" -m backend.compute.demo_algorithm trial1 --source "$BETA_TRANSLATOR_ROOT"
"$BETA_TRANSLATOR_ROOT/.venv/bin/python" -m backend.compute.demo_algorithm trial3 --source "$BETA_TRANSLATOR_ROOT"
# Apply schema before starting/restarting the API.
backend/.venv/bin/python -m backend.db.manage migrate --direct
# After preparing local artifacts and filling the ignored config:
backend/.venv/bin/python -m backend.db.demo_catalog demo/showcase.local.json
```

`demo/showcase.example.json` contains no credentials; replace its password and `<BETA_TRANSLATOR_ROOT>` placeholders in a local copy. `backend.compute.demo_render SOURCE RUN DESTINATION` validates original/trajectory/video hashes before producing a separate presentation from saved joints (no fit). Current source runs: `outputs/trial1/refined_support/target_180cm_f1456408fd1d` and `outputs/trial3/full_sequence/target_180cm_787124fd4c70`. Preserve summary, presentation provenance and artifact hashes. Rendering destinations must be new directories. The Corner Study import retains the historical result provenance. Seed reruns reuse originals and saved entries; no credential reset occurs. All video/artifact data remains under ignored `data/uploads/` and `data/compute/`; this does not deploy a public backend.

Validation: 88 ordinary backend tests passed (125 discovered, 37 gated skips in that run); four new cases cover saves, isolation/revocation, range/integrity/CSRF and the default algorithm gate. Separately, the local browser showcase test passed Community → save → refresh/reopen, all three videos and both wall image endpoints. The renderer regression, 16 frontend/build tests, TypeScript and production build passed. Browser test requires `BETALAB_DEMO_BROWSER=1`; local screenshots are in `backend/compute/runs/showcase-check/`. Input validation logs distinguish `algorithm_run=false` from a successful fit.

<a id="history"></a>
## 13. References and version history

Algorithm source: CIS5810 **Beta_Translator**, commit `ff85726da2fbbd2616c409b01d6c03833ab62ce9`. Attribution remains in the code. Referenced modules include `trials`, `trial2_scene3d`, `body_regions`, `body_legs`, notebook section 8D / `trial1_technique_pipeline`, and the new-video `trial_pipeline` / `wholebody_pose` entry points. Borrowed ideas are distinguished from new BetaLab validation and orchestration; the original project was not modified by this documentation cleanup.

Original Trial2 video SHA-256: `9964d27ca051953d77cf10ee94a1772bd73e30d7e23fa09a54983c3630e8a068`. Versions, hashes and actual confidence belong with each artifact, not just its display name.

| History | Current interpretation |
| --- | --- |
| Frontend-only / local-server experiments | Historical; their session-only claims and quick/detailed timings do not describe the current authenticated stack |
| A's foundation and Yiru engineering log | Accounts, catalog, private uploads and sharing decisions retained; later task implementation supersedes old pending-task notes |
| B's Sonia implementation log | Consolidates persistent social work, author pages, gestures, demo preparation, PR verification and remaining integration boundaries; see `docs/SONIA_IMPLEMENTATION_LOG.md` |
| C phases 1–5 | Contracts → persistence → real artifacts → diagnostics → operational rehearsal; completion of a stage did not establish algorithm feasibility |
| v3/v4 source studies | Historical geometry assumptions/results; not current wall measurements or performance |
| v5 geometry repair | Confirmed wall angles/boundaries, improved source/target fit; baseline still failed |
| Subsequent product work | Community generation, upload/retry, result classification and independent new-video inputs integrated |
| Documentation consolidation | Two synchronized language editions, original documents archived; code, algorithms and output paths unchanged |
| First deduplication pass | Shared frontend client/types, shared media transport and independent test helpers; algorithm behavior and source fingerprints retained |
| Second structural pass | Pages and feature hooks, unified video mutations, and backend auth/catalog/video modules; API contracts and algorithms retained |
| Third structural pass | CSS split in original cascade order and five extracted Vite plugins; production assets remain byte-identical |
| Manual contact review | Separate immutable human corrections and pinned dense exports; new-video reconstruction remains pending |
| Global geometry review | Measured hinge/camera workflow and pinned world export; synthetic acceptance only, real handheld data pending |

The local-only, Git-ignored `docs/archive/documentation-2026-11-19.zip` archive contains all 23 prior documentation files, including README.txt, the implementation plan, Yiru's log, backend/local-server guides and 15 compute documents. `MANIFEST.json` inside the ZIP records each original path and SHA-256. Archive SHA-256: `1288612b30634c28fe4189432c341cd8e97dd16712a9cb6f8e265455cc4b469a`. Extract it into a separate directory to inspect history without overwriting this handbook. Original text and authorship are preserved; historical claims are not current instructions.

Maintain both language editions together. Keep operational explanations here, schemas in their existing machine-readable directory, and detailed run evidence in private/local artifact storage. Do not create another phase-specific README for each update.

<a id="local-generation"></a>
## 14. Local personalized generation for the three prepared cases

The local Generate flow now calls **[CIS5810 Beta_Translator](https://github.com/IlinoisZiwei/Beta_Translator)** (`ff85726da2fbbd2616c409b01d6c03833ab62ce9`) rather than copying a saved demo. Trial1, Corner Study / Trial2 and Trial3 are identified by the original recording's SHA-256. The public GitHub Pages demo remains pre-generated, login-free playback only. Existing prepared videos remain separately viewable/saveable.

### Scope and execution

- `live_cases.py` validates the three loaders and records immutable input hashes, source revision, calibration and iteration budget in private `data/compute/live-cases.json`. It does not solve anything. Prepare again after changing scientific inputs; old requests are rejected as stale.
- `prepared_job.py` calls the upstream `BodyModel` on **all native frames**, with a single `steady` candidate. This is a new solve, not a technique comparison. Trial2 uses a separate project via the existing `fit_trial2` adapter: 14.3 cm grid, 62°/20° relative to vertical (the confirmed 28°/70° relative to horizontal). Historical Trial2 diagnostics and upstream files are not overwritten. Trial1/3 retain their own declared scene assumptions.
- Height scales template dimensions; arm span separately scales the upper arms, forearms and hand dimensions. Shoulder width plus both complete arms must equal the submitted arm span. Other proportions, mass and capability parameters remain assumptions, not a scan or calibrated personal strength.
- The existing queue, singleton worker, idempotency, live source permissions, retries, notifications, private artifact hashes and media checks are reused. A prepared observation reference is explicitly `prepared:trialN`, not a fabricated completed analysis task. Case manifests do not authorize access: every request still checks the source video.
- Every click on Generate starts a fresh task. Already completed results can be reopened from My Skeletons without recomputation; automatic result caching is not enabled. Pre-generated demos are independent of both operations.
- A successful task means the computation/export finished. Nonconvergence and constraint failures remain diagnostic results, never a validated climbing recommendation. Physical validation is always false. Results include the newly computed video, trajectory, exact body profile, metrics, constraints, solver diagnostics, clickable diagnostic moments and provenance.

### Local startup

1. Install the bundled runtime and separate resource packs using §16. An existing pinned CIS5810 checkout remains an optional override. The portable setup creates its own Python 3.12 environment and does not borrow another project's site-packages.
2. In local `.env`, leave `BETA_TRANSLATOR_ROOT` and `BETA_TRANSLATOR_PYTHON` empty for the bundled runtime; set `COMPUTE_MODE=real` and `BETALAB_DEMO_COMPUTE_ENABLED=1`; configure the database and actual frontend origin. Apply migrations and prepare the existing demo catalog using the local showcase config. Credentials and media remain ignored by Git.
3. Prepare the registry with the configured scientific interpreter (substitute the configured absolute paths):

   ```sh
   algorithm_runtime/.venv/bin/python -m backend.compute.live_cases --iterations 15
   backend/.venv/bin/python -m backend.compute.preflight run
   ```

   `preflight run` validates dependencies, source files, registry and migrations before becoming the worker. In separate terminals start the API (`python -m uvicorn backend.app:app --host 127.0.0.1 --port 8788`) using the backend environment, and `npm run dev -- --host 127.0.0.1 --port 5173`.
4. Sign in, open a prepared case through Community / its route, choose Generate beta, enter height and arm span, and choose Generate my skeleton. View pre-generated example and Save demo remain separate. My Skeletons shows queue/processing times and the new result after notification.

Prepared full-body tasks use `PREPARED_COMPUTE_TIMEOUT_SECONDS` (default 14,400 seconds); the existing Trial2 diagnostic timeout is unchanged. The registry's iteration budget controls work, not correctness. Changing it while jobs are queued/running invalidates their input version, so drain the queue first. Two-iteration runs are useful for integration acceptance but are explicitly limited diagnostic runs, not quality acceptance. Do not promise the historical solver timings for a different budget or machine.

### Verification and remaining work

Full-video acceptance on this Mac (2026-11-29) used **165 cm height / 168 cm arm span and two optimizer iterations**. These are new solver outputs, not the saved demos. Processing times include solving and export, excluding queue time:

| Case | Native frames / fps | Processing time | Browser acceptance | Model quality |
| --- | --- | --- | --- | --- |
| Trial1 | 417 / 30 | 256.8 s (4m 17s) | Playback, refresh/reopen and notification pass | Not converged; baseline failed |
| Corner Study / Trial2 | 976 / 30 | 946.6 s (15m 47s) | Retry, playback, refresh/reopen and notification pass | Not converged; baseline failed |
| Trial3 | 503 / 30 | 505.5 s (8m 26s) | Playback, refresh/reopen and notification pass | Not converged; baseline failed |

Trial2 initially failed because the upstream loader limits the middle wall to 55° from vertical. The prepared worker now uses BetaLab's existing confirmed-angle scene adapter for 62°/20°, without changing upstream guards or historical diagnostics. The failed task remains in history; its retry completed. After the queue drained, the local registry was restored to **15 iterations for future requests**. That budget has not been timed or quality-validated by this acceptance run; the three saved results remain the two-iteration diagnostics above.

Regression evidence: 94 ordinary backend tests passed (43 environment-gated tests skipped in the November 30 recheck), 16 frontend/build tests, TypeScript and production build passed. Separate checks passed for two real scientific tests, the renderer, the saved-demo browser flow and the intercepted UI retry flow. The latter confirms a lost response reuses its idempotency key, while a later deliberate Generate creates a new request; enable it with `BETALAB_TEST_LIVE_UI=1` to run `test_live_ui_requests.py`. It starts no solver. Full-video acceptance receipts are in ignored `backend/compute/runs/live-check/acceptance.json`.

`npm run check` runs TypeScript and the frontend/build regression tests. Backend tests: `BETALAB_TEST_DB=1 backend/.venv/bin/python -m unittest discover -s tests/compute -v`. Use a separate database from the running demo worker because its advisory lock is database-wide, even when test schemas differ.

The opt-in `test_live_science.py` uses actual short CIS5810 solves to compare 165/168, 165/180 and 175/180 cm profiles, verifies upper-arm lengths in output joints and verifies changed trajectories. Run with `BETALAB_TEST_LIVE_SCIENCE=1`, `BETA_TRANSLATOR_ROOT`, and the scientific Python. These short tests are distinct from full-video browser acceptance. For a fresh full-video browser run, set `BETALAB_TEST_LIVE_BROWSER=1` and `BETALAB_LIVE_CASE_INDEX=0`, `1` or `2`, then run `test_live_browser.py` with the backend test environment. This starts a real new task and may take a long time. Local acceptance receipts, logs and screenshots are under `backend/compute/runs/live-check/`, outside Git.

### Diagnostic moments and B4 handoff — November 30

Open **My Page → My Skeletons → a completed computation → Diagnostic issues → View moment**. The player pauses at the recorded native-frame time; its stacked skeleton and original recording stay synchronized. The interval label shows the full affected span; the button selects a representative frame within it. Examples remain unlinked illustrations. Model diagnostics do not assess the original climber's technique, strength or fatigue.

`prepared_moments.py` reads actual `trajectory.npz` contact gaps and `metrics.csv` failure flags from the pinned Beta_Translator `body_pipeline` / `body_report` exports. It selects up to eight largest wall-contact episodes (split when the assigned hold changes), plus the longest failing interval per model check. Contact links target the largest offset; other checks use their recorded severity metric or first failing frame. Free limbs and ground candidates are excluded from wall-contact gaps. The **0.1 cm** threshold belongs to the pinned full-body model; the historical Trial2 geometry preview's **5 cm** threshold and source diagnostics are unchanged. Nonconvergence, unknown constraints and unselected issues remain in the full reports, not fabricated time links.

The result contract adds `model_constraint`, optional `start_frame`, `check_id`, and nullable `limb` for whole-model checks. All moments retain `frame`, `end_frame`, `at_seconds=frame/fps` and `media=video`. Only real full-model results can expose model-check moments; they never enter Technique results. `suggestions=[]` and `technique_status=not_requested` remain unchanged. The authenticated `moments` artifact records source video/version, timeline, input hashes, selection policy and extractor hash.

New Generate tasks export these moments automatically. Existing prepared tasks can be updated explicitly with the scientific interpreter; this postprocessing does **not** rerun or relabel the solve:

```sh
/path/to/scientific/python -m backend.compute.refresh_moments TASK_ID [TASK_ID ...]
```

The command rechecks access and artifact integrity, preserves original media/trajectory/diagnostics/provenance byte-for-byte, retains the previous result manifest privately, and attaches an immutable report version in one database transaction. Repeating it with unchanged inputs has no further effect. Saved pre-generated demos and public Pages are unchanged.

The three existing two-iteration results now each contain **14 selected moments**. All 42 links passed desktop and mobile-viewport browser checks, including unloaded metadata, repeated clicks, case changes and refresh/reopen (84 links across both viewport sizes). This is browser automation, not physical-phone acceptance. Five scientific postprocessing tests verify thresholds, native frames, hold changes, invalid evidence and actual saved arrays; 97 ordinary backend tests, 17 frontend/build tests, TypeScript and the production build passed. Local receipts/screenshots are in ignored `backend/compute/runs/moments-check/`.

To reproduce: run `test_prepared_moments.py` with the scientific interpreter and `BETALAB_MOMENTS_SCIENCE=1`; add `BETALAB_MOMENTS_REAL=1` and `BETA_TRANSLATOR_ROOT` to check the three local results. `BETALAB_MOMENTS_BROWSER=1` enables `test_prepared_moments_browser.py` against the running local showcase; it never submits computation. Database mutation/access tests remain in the ordinary isolated-database suite.

| Team item | Current delivery | Still deferred |
| --- | --- | --- |
| B4.2 timestamp navigation | Real saved diagnostic data → current UI → correct video/frame, verified for all three cases | Team/physical-device acceptance |
| B4.1 result presentation | Examples, real model diagnostics, provenance and timestamp contracts connected | Real technique suggestions/comparison; not claimed complete |

Arbitrary new uploads still require their own reviewed/calibrated inputs and a reconstruction adapter. True technique comparison, physical validity and cross-device human evaluation remain outside this integration. Shared product redesign and social/calendar changes belong with the team, not this algorithm patch.

<a id="climbing-playground"></a>
## 15. Interactive climbing playground — December 3

Open **Go Climbing → either gym → All routes → a route marked Playground → Try this climb**. The route opens a full-screen phone playground or a larger desktop dialog. Drag a hand/foot to a marked hold, or select a limb and tap a hold (Enter/Space also works). Other grips stay attached while the body follows. A reachable grip snaps into place; an unreachable one restores the previous pose. Undo, reset, release, falling/recovery and a hand reaching the finish flag are supported. Closing returns to the same route. Progress lasts only while this playground is open.

The first **ten route cards in each gym’s current default catalog order** are playable, plus the original Blue · 7520: **21 levels total**. Filtering grades does not reassign levels. The supported cards are:

| Gym | First ten cards |
| --- | --- |
| Movement Fishtown | Trial 1 and Trial 3 Demo Studies; 7518 Black Rails, Blue, Green, Red, Teal and Yellow; 7519 Black and Green |
| Gym B | 7759 Blue, Maroon, Orange, Pink, Red and Yellow; 7760 Blue, Green, Maroon and Pink |

Each level reuses its existing wall image with manually reviewed contact locations, starting grips and a camera framing that fits the line. Large rails/volumes can have multiple marked contact locations. The two demo cases use their existing authenticated wall-image endpoints; private photos are not copied into public assets. A missing/denied image disables play and shows a retry explanation. Image coordinates and radii are scaled together, so markers remain on the photographed holds; the game scale is selected per level, not inferred from physical measurements. Some images show only part of a route, so the flag marks a **practice finish**, not a verified real-world top. Unmarked routes have no playground entry.

Start/finish and character proportions remain **game settings**, not verified route rules or the user’s body profile. The route page retains its full photo. This 2D model has fixed segment lengths, joint-angle/bend-direction limits, gravity and a mild supported-posture bias; it does not assess physical feasibility or climbing technique. Beta Translator, upload analysis, the three prepared demonstrations and real generation are unchanged.

The game uses elbow interior angles of **30–170°** and knee interior angles of **40–170°** (180° means straight). A cosine-rule reach bound and a consistent two-bone IK branch enforce both angle and bend direction; they replace the earlier minimum-extension check. The torso has twice the endpoint mass for constraint corrections. Gentle downward acceleration is 0.55 game units per fixed 60 Hz step squared, with 0.95 velocity damping; these are game units, not a calibrated acceleration. Attached grips remain pinned, free limbs fall, and unsupported bodies receive no upright bias. Grip acceptance checks angles as well as segment lengths. Some reaches now require moving a foot first. Settings are centralized in `physics.ts`; no scientific solver or user measurements are involved.

Implementation lives in `src/features/playground/`: `level.ts` defines shared types; `levels.ts` contains the 21 image/contact configurations; one position-based solver and React/SVG dialog serve all levels. Styles stay scoped. Every scene/snapshot holds its own level, and the dialog is keyed by route to prevent state leaking between walls. The dialog is lazy-loaded from `RoutePage`; no new dependency, copied photo, API, database table or account setting is added. Interaction inspiration: [Klifur by Torfi](https://torfi.itch.io/klifur). General solver reference: [Müller et al., Position Based Dynamics](https://matthias-research.github.io/pages/publications/posBasedDyn.pdf). Character graphics and game code are original; no Klifur code/assets are bundled.

Validation covers pinned grips, bounded limb lengths, angle limits and bend sides (including folded, overstretched and reversed inputs), gravity/free fall, unreachable moves, a complete solution for every level, falls, independent undo snapshots, invalid inputs and hand-only finishes. The opt-in browser check covers desktop and phone viewports, actual mouse/touch drags, keyboard control, undo/reset, completion, all 20 requested route entries at both viewport sizes, correct images/markers, cross-route reset, private-image errors, focus restoration and zero gameplay API writes:

```sh
node --test tests/frontend/playground*.test.ts
BETALAB_PLAYGROUND_BROWSER=1 python -m unittest tests.compute.test_playground_browser -v
```

Run the browser check from an environment with Playwright against the local app and ignored showcase account config; optional `BETALAB_REHEARSAL_URL` selects the local/LAN origin and `BETALAB_PLAYGROUND_ACCOUNT` selects an existing local account-config path. Screenshots stay in ignored `backend/compute/runs/ta-rehearsal/playground/`. Viewport/touch-emulation tests do not replace a physical-phone playtest. Game code is included in this repository. Account configuration, backups, private wall images and local test artifacts are excluded from this commit.

Verified locally: 50 frontend/build tests, TypeScript and the production build pass. The level suite checks all 21 starts and complete solutions, angle/length limits, independent resets, catalog coverage and image paths. Browser regression passes for all 20 requested cards at 1280 px and 390 px, including missing/private-image errors, and for the original Blue · 7520 mouse/touch solution and keyboard controls. No gameplay API writes were observed.

<a id="portable-runtime"></a>
## 16. Portable algorithm and resource packs

The algorithm now lives in `algorithm_runtime/`. No complete CIS5810 checkout is required. The 98 shared Python modules (about 0.9 MB), small configs and reference JSON remain byte-identical to **Beta_Translator `ff85726d`**. Keeping the small library intact preserves dynamic imports and scientific provenance checks; notebooks, training data and unrelated experiments are excluded. Attribution is in `algorithm_runtime/NOTICE.md` and existing adapter docstrings.

| Part | Contents | Distribution |
| --- | --- | --- |
| Source | Algorithm modules, configs, reference data, dependency lists and SHA-256 manifest | Included in this repository |
| `betalab-cases-ff85726d.zip` | Three original recordings, required observations/initializers, three historical skeleton videos, wall thumbnails and offline viewer | Separate resource archive; about 60 MiB |
| `betalab-models-ff85726d.zip` | Hold detector, pose and contact weights, ONNX caches and contact model card | Separate resource archive; about 635 MiB |

Both packs are required to **run** the three prepared cases: their loaders verify original model hashes even when observations are reused. The cases pack alone supports offline playback: unzip and open `showcase/index.html`. Historical preview profiles remain 180 cm / unspecified span for Trial1 and Trial3, and 170/175 cm for Corner Study. They are not the 165/168 cm personalized results or new computations.

### Where to read the algorithm

| Step | Code | Purpose |
| --- | --- | --- |
| Video → observations | `algorithm_runtime/beta_translator/trial_pipeline.py`, `wholebody_pose.py`, `automatic_contacts.py` | Detect holds/body landmarks and propose contacts; manual review remains required |
| Body proportions → new trajectory | `backend/compute/fit_trial2.py` → `algorithm_runtime/beta_translator/body_model.py`, `body_user.py`, `body_pipeline.py` | Convert height/span to segment lengths, preserve contact order/timing, optimize a new trajectory |
| Constraints and reporting | `algorithm_runtime/beta_translator/body_articulation.py`, `body_constraints.py`; `backend/compute/prepared_job.py` | Apply and audit constraints, export video plus diagnostic moments; failures are not technique advice |

The prepared-case path starts at the second step using verified observations. This is why prepared generation can run without the optional vision Python packages, while fresh-upload analysis needs them.

Download the packs and `SHA256SUMS.txt` from the [matching GitHub Release](https://github.com/IlinoisZiwei/BetaLab/releases/tag/algorithm-runtime-v1). The release also includes the manifest and source notice.

### Install without the original project

Commands below run from the BetaLab root. Python 3.12, FFmpeg/ffprobe and the normal backend/database setup (§4) are required. This installation is tested on Apple Silicon macOS; the teammate's OS is pending. The current worker uses POSIX process controls, so native Windows is not supported; a WSL2/Linux installation needs separate validation.

```sh
python3.12 -m scripts.setup_algorithm
# Optional: fresh-video hold/pose/contact extraction; also needs Git and a C++ compiler.
python3.12 -m scripts.setup_algorithm --vision

# Install the matching archives downloaded from the release above.
python3.12 -m backend.compute.runtime_assets cases /absolute/path/betalab-cases-ff85726d.zip
python3.12 -m backend.compute.runtime_assets models /absolute/path/betalab-models-ff85726d.zip
```

The installer builds a separate `.venv`; it never copies the author's environment or adds a `.pth` link. Core dependency versions match the source environment. Vision dependencies include the pinned Detectron2 source revision and compiled extension. RTMLib and MediaPipe require both OpenCV distribution names; both are pinned to the same version to prevent a newer shared `cv2` binary replacing the verified version. Installer `pip check` validates dependencies.

In your **local** `.env`, leave `BETA_TRANSLATOR_ROOT` and `BETA_TRANSLATOR_PYTHON` empty, set `COMPUTE_MODE=real`, and explicitly enable `BETALAB_DEMO_COMPUTE_ENABLED=1`. Nonempty legacy paths take precedence; clear stale paths if using the bundle. Your existing settings are not automatically changed.

```sh
algorithm_runtime/.venv/bin/python -m backend.compute.live_cases --iterations 15
backend/.venv/bin/python -m backend.compute.preflight check --database --vision
backend/.venv/bin/python -m backend.compute.preflight run --vision
```

Omit `--vision` for prepared-case generation only. It must pass before claiming fresh-upload analysis is ready. `live_cases` validates evidence without solving; Generate runs the real solver. Source/pack hashes are checked locally without requiring the original `.git`. Missing, edited, corrupt, duplicate or unsafe archive entries fail clearly; installation does not overwrite changed local resources. Installed binaries and outputs remain Git-ignored.

### Put the three cases into a teammate's app

After database migration/catalog seed and API startup (§4), copy `demo/accounts.example.json` to `demo/accounts.local.json` and choose your own local password. Then:

```sh
backend/.venv/bin/python -m backend.db.portable_demo demo/accounts.local.json
backend/.venv/bin/python -m backend.db.demo_catalog demo/portable-showcase.local.json
```

The first command copies verified previews into private storage and prepares a local config. Custom config output must be in `demo/*.local.json` or outside the repository; password files are created with owner-only permissions. The second uses the existing account/upload/catalog flow and preserves the existing case titles so reusing an account does not duplicate Corner Study. It does not copy another user's account or database. Route-linked originals and previews appear in the app; enabling and preparing the registry above also enables real Generate for these exact recordings. Refresh/reopen remains supported by the existing task flow. Arbitrary uploaded videos still stop at reviewable inputs until calibration/source reconstruction is completed. Real technique comparison remains deferred.

### Local verification and release preparation

Reproducible tests: `test_runtime.py` checks resolution, provenance, corruption, traversal, symlinks and safe repeated installation. Run the ordinary backend/DB suite as in §10. With the scientific interpreter, `BETALAB_RUNTIME_SCIENCE=1` enables `test_runtime_science.py`: nine actual short solves across all three cases independently vary height and arm span. This is an integration check, not a feasibility certificate. Source diagnostics and solver equations are unchanged.

The maintainer command below builds both archives and checksums from the pinned source. It has no upload step and refuses to overwrite an existing output folder:

```sh
python3.12 -m scripts.package_algorithm /absolute/path/Beta_Translator /absolute/path/new-release-folder
```

The two ZIPs and `SHA256SUMS.txt` are distributed through the matching GitHub Release, separate from Git history. Detailed acceptance logs remain local under `backend/compute/runs/portable-runtime/`. Do not distribute `.env`, accounts, `.venv`, databases, backups or generated test runs. Other operating systems still need validation.

**December 4 acceptance:** 170 ordinary backend tests discovered, 113 passed and 57 environment-gated tests skipped. A fresh core-only venv loaded all three cases and solved a short interval; the independent full runtime passed nine measurement-effect solves and all three full-duration, two-iteration exports at 165/168 cm. The outputs retain 417/976/503 frames and 14 diagnostic moments per case; artifact hashes, decoded frame counts and exact frame-to-time mapping passed. All three baselines remain failed, with no technique comparison. The isolated worker passed all 16 launch checks. A newly uploaded 3-second clip produced 45 analysis frames, 50 hold candidates and 180 contact rows in about 35 seconds; it remains unreviewed and not generation-ready. Catalog import, private media byte ranges and saved-preview reopening passed for all three cases; all six packaged videos decoded fully. Solver report times are in the local acceptance record; the full Trial2 attempt took about 17 minutes. Trial1 required a test-harness video-path correction before export; its newly computed trajectory was reused for that export retry. This is not a new physical validation or a real-device/browser UI re-test.

**December 5 review:** Fixed the Corner Study import title to match the existing catalog and restricted custom account-config paths. All 17 targeted runtime/import tests passed; both archive inventories and file hashes passed, and all 112 vendored source/config files matched the pinned upstream Git commit. No solver or packaged media changed; the December 4 scientific acceptance above remains the relevant run evidence.

**Publication check on latest main (December 5):** 167 backend tests discovered, 115 passed and 52 environment-gated tests skipped in an isolated database. The release packs installed successfully in a separate worktree, all three input loaders and nine fresh short solves passed, and pinned source/resource hashes matched. The short solves independently verified height and arm-span effects. Accounts, backups and local test outputs are excluded.
