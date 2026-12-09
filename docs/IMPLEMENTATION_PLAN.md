# LEARN II DRIVE — MVP implementation

The accepted order, pre-order requirements, and [project scope](PROJECT_SCOPE.md) define the feature boundaries. The [design system](DESIGN_SYSTEM.md), [user flow](USER_FLOW.md), and [visual references](references/README.md) guide the interface.

## Development and delivery

1. Build the agreed Phase 1 and Phase 2 application functionality incrementally in the existing private development workflow. Prioritize coach creation, live practice, and a bounded Road Rage lesson for the first review.
2. Present the Phase 1 demonstration on an authorized private test host. Obtain written client approval of the experience, including any change to personalized animation or voice.
3. Use Phase 2 for remaining account integration, approved course content, client testing, fixes, production validation, documentation, and handover. Confirm deployment and transfer separately before taking either action.

## Implementation status

| Area | Current state |
| --- | --- |
| Responsive student journey | Public welcome and sample at `/`. Signed-in learning, coach setup, practice, and decision review under `/learn`. The private review lesson and its result are clearly labeled. |
| Authentication and onboarding | The existing NextAuth credentials adapter supports the academy backend. Named, expiring review codes offer an opt-in private test path and may be revoked by removing the entry or rotating its hash. Review accounts never receive an admin role. The academy backend's live login and account lifecycle still require account validation. |
| Photo, consent, and coach settings | The signed-in form previews JPEG/PNG, requires consent, and lets students choose a name and voice. The server bounds and decodes uploads, checks LiveAvatar dimensions, strips metadata during re-encoding, and stores consent version/time and the owner-scoped provider ID without saving the original file. Creation, polling, and removal use the documented LiveAvatar adapter and remain gated pending account tests. |
| Voice coaching | The current practice screen uses audio-only OpenAI Realtime over WebRTC. Students can choose a voice, start a call, mute, and end it. The app keeps the API key server-side and requests microphone access after a click. Live conversation still requires authorized provider testing. Video and lip sync are deferred. |
| Road Rage and assessment | The supplied first-scene decision is implemented, with one original illustrative road still. The student chooses an answer to submit, so the decision result is deterministic and distinct from the live conversation. The final scene sequence, teaching media, rubric, category scores, and agreed course materials await client inputs. |
| Progress and student management | Signed-in decision results are saved idempotently per account and appear in recent practice history. The existing admin-role boundary at `/dashboard` guards a basic practice roster. Enrollment, account management, and course administration stay in LearnWorlds. |
| LearnWorlds and Stripe | The server checks LearnWorlds v2 identity, suspension, and valid enrollment for the configured course. The app uses the academy's hosted course and checkout URLs. Stripe is connected in LearnWorlds, which owns checkout, refunds, and enrollment. Real identity matching, checkout and post-purchase access are pending account and sandbox tests. |
| Hosting and ownership | The production build and private test configuration are documented below. An external test host, production deployment, repository transfer, and ownership changes have not been initiated. |

## Provider validation

- The current phase uses audio-only OpenAI Realtime over WebRTC. Set `DRIVE_VOICE_ENABLED=true` and a server-side `OPENAI_API_KEY` with Realtime access on the authorized test environment. Students can choose a voice, start or end the call, and mute their microphone. This path needs no photo, LiveAvatar account, or LiveKit configuration. The LiveAvatar guidance below applies to any later approved video phase. Live audio still needs testing with authorized OpenAI access.
- The Road Rage coach panel also supports typed messages and optional JPEG or PNG road-scene attachments. Message mode connects without microphone permission and keeps replies in the current practice view. Provider chat remains separate from the submitted decision and saved assessment.

- LiveAvatar documents a [single-image creation endpoint in alpha](https://docs.liveavatar.com/api-reference/avatar/create-image-avatar-alpha). Validate account support, slot limits, photo requirements, status transitions, deletion behavior, and an agent session that successfully uses the resulting avatar ID. Verify the OpenAI voice and avatar stream together using the [Realtime connector](https://docs.liveavatar.com/docs/lite-mode/connectors/openai-realtime). The male and female choices currently map to the documented Onyx and Shimmer voice IDs. Let the client confirm the voices and approve any substitute experience in writing.
- Configure an academy-controlled LiveAvatar context for the Road Rage scene and pass its ID. The context should ask what the student would do and why, clarify ambiguity, and use the approved safe-response guidance. Restrict it to the supplied scenario and avoid legal claims or competency judgments. Verify the context, voice availability, language, and provider data retention with the client account. The app does not save raw session audio, video, or transcripts.
- Register the OpenAI key as a LiveAvatar secret only on the authorized test account. Store the secret reference in the app's private environment. Configure the exact LiveKit WebSocket origin supplied by the account. Validate the host and participant token permissions before enabling voice. Sandbox mode is the default, but provider restrictions may prevent testing a personalized image there and OpenAI usage may be metered separately.
- Verify the academy plan supports the [LearnWorlds API](https://support.learnworlds.com/support/solutions/articles/12000017230-learnworlds-api-documentation). Confirm the provider's response shapes, configured course ID, real identity matching, API token scope, expiry, and suspended-account behavior. Test the [hosted Stripe checkout](https://support.learnworlds.com/support/solutions/articles/12000030238-stripe-payment-gateway) through LearnWorlds sandbox, including canceled checkout, test purchase, and returned enrollment. The app grants access after verifying enrollment server-side.

## Private review environment

- For local review, run `npm run review`. It builds and starts the app at `http://localhost:3418/login`, generates a 24-hour review code in a temporary local file, and saves practice history in the Git-ignored `.data/local-review.sqlite`. The command prints the sign-in file path and uses no live provider accounts. The separate `npm run dev` process uses its own environment.
- Use the Node and npm versions pinned by the repository. Install from the lockfile, run `npm run build`, and start with `npm run start`. Use a single Node process and an HTTPS private preview host with a writable persistent volume. Set the public HTTPS origin in `NEXTAUTH_URL` and set `DRIVE_DB_PATH` to an absolute SQLite file on the private volume. Keep this database and backups out of the checkout and web root. Coordinate durable storage and backups before any multi-instance production deployment.
- Populate the private environment using [example.env.local](../example.env.local). Keep live creation and voice disabled until the provider, photo, privacy, and billing conditions are agreed. For an authorized review without the academy backend, set `DRIVE_REVIEW_ACCOUNTS` to a JSON array of named entries with `email`, `name`, `codeSha256`, and an ISO UTC `expiresAt`. Use one random code per reviewer and share it through the agreed private channel. The account list and NextAuth secret belong in the host's private environment.
- Generate a review code and its hash using `node -e "const c=require('node:crypto');const s='review_'+c.randomBytes(24).toString('hex');console.log(s);console.log(c.createHash('sha256').update(s).digest('hex'))"`. Give the reviewer the code and store only the hash in the environment. Remove review entries after acceptance. The SQLite store contains identifiable progress and consent references. Agree on retention, backups and deletion of app and provider data before collecting real student data.
- For a private staging review, verify guest restrictions, access for two named reviewers, photo validation and consent, microphone permission and session teardown, protected history, and the public welcome and sample. Use the signed-in learning entry at `/learn`.

## Verification

- The student journey opens at the learning dashboard. Coach setup offers a direct route into practice. The Road Rage flow presents a briefing, the decision, and saved feedback with a link to practice history. Voice still requires a separate microphone action and an available personalized coach.

Run `npm run lint`, `npm run type-check`, `npm test -- --runInBand`, and `npm run build`. Verify desktop and mobile layouts, keyboard focus, reduced motion, failed sign-in, invalid upload, consent reset, safe and unsafe decisions, retry, sign-out, unauthorized requests, and cross-account isolation. Test the live coach, LearnWorlds and Stripe with separate authorized staging accounts before client acceptance.

### Local verification results

- Node 22.22.2 and npm 10.9.7 passed `npm run lint`, `npm run type-check`, `npm test -- --runInBand` (31 tests in five suites), and `npm run build`. Node 22 reports its built-in SQLite module as experimental.
- A later re-run on Node 26.7.0 and npm 11.19.0 (not the pinned versions) also passed lint, type-check, the same 31 tests and the production build. Lint now ignores `.claude/**` (installed agent skills). No browser flow was re-run in that pass.
- Chrome tested a production build on localhost with two temporary named review accounts. The browser checks passed at 375 × 760, 760 × 375, and 1440 × 900. They covered guest restrictions, failed and successful sign-in, keyboard focus, reduced motion, invalid photo and valid local preview, consent reset, safe and unsafe decisions, duplicate submission, sign-out, account isolation, and the microphone/camera permission headers. Real microphone and media streaming remain pending provider validation.
- `npm audit --omit=dev` passed after updating the existing DOMPurify lock entry. `npm run security:audit` still reports 24 inherited development-tool findings, including one critical.
- LearnWorlds enrollment responses and LiveAvatar token handling were tested with fixtures. Testing against live accounts, a consented likeness, physical mobile browsers, and hosted review remains pending.

## Art and delivery dependencies

- `public/images/learn-ii-drive-welcome.webp` is the existing original decorative welcome artwork. `public/images/learn-ii-drive-road-rage.webp` is an original road-scene illustration generated with the built-in ImageGen tool for the review lesson. The prompt called for a believable driver's-eye highway view with open space ahead and a close-following SUV in the rearview mirror, with natural daylight and no branding, text or watermark.
- Official logos, approved instructional assets and rubric, the academy identity and paid enrollment contract, authorized provider test access, and an approved private hosting destination are pending.
- Additional programs and features outside the agreed MVP remain in [Project scope](PROJECT_SCOPE.md#explicit-exclusions--future-scope).
