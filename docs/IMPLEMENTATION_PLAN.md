# LEARN II DRIVE — Implementation

The December 9, 2026 *Complete Feature Flow & System Orchestration* brief defines the current milestone: one complete, reusable Road Rage lesson with a photo-based AI coach and two-way voice. Phase 2 (December 30) adds the [animated coach](ANIMATED_COACH.md), driver logins and the [LearnWorlds link and quiz](LEARNWORLDS_SETUP.md). See [scope](PROJECT_SCOPE.md), [user flow](USER_FLOW.md) and [design system](DESIGN_SYSTEM.md).

## Architecture

```text
LearnWorlds ──signed launch──▶ /launch ──NextAuth──▶ /learn/[scenarioId] (server: access check + session init/resume)
                                                        │
Browser (LessonExperience) ──requests transitions──▶ /api/lessons/sessions/** ──▶ orchestrator.ts
                                                        ├─ lesson-machine.ts   state machine (shared, pure)
                                                        ├─ scenarios/*         scenario engine + deterministic resolver
                                                        ├─ coach-engine.ts     grounded prompts ─▶ openai.ts (chat)
                                                        ├─ openai.ts           speech-to-text / text-to-speech
                                                        ├─ live-call.ts        live voice call lifecycle (lease, limits, transcript saves)
                                                        ├─ realtime.ts         OpenAI Realtime WebRTC call setup (server-relayed SDP)
                                                        ├─ lesson-store.ts     Postgres persistence (Neon; sessions, decisions, turns)
                                                        └─ learnworlds.ts      enrollment check + completion sync
```

| Layer | Files (`src/features/learn-ii-drive/`) |
| --- | --- |
| Scenario engine | `scenarios/schema.ts` (Zod schema), `scenarios/road-rage.ts` (content), `scenarios/index.ts` (registry, `resolveChoice`) |
| State machine | `lesson-machine.ts` — persisted, transient and error states; transitions; methodology step mapping |
| Orchestration | `server/orchestrator.ts` — every rule: transitions, decision, explanation, coach turns, speech, completion, restart |
| AI coaching | `server/coach-engine.ts` (instructions grounded in approved content, last 12 turns of context), `server/openai.ts` |
| Live voice | Browser WebRTC (`ui/use-realtime-call.ts`) ↔ OpenAI Realtime. The browser posts its SDP offer to `POST …/live`; the server adds the permanent key, the approved lesson grounding and fixed session settings, relays the offer to `POST /v1/realtime/calls` and returns the answer. The browser never receives a credential. Finished spoken turns are saved as text (`via: "live"`) through `POST …/live/turns`; raw audio is never stored. |
| Voice (tap-to-talk fallback) | Browser `MediaRecorder` → `POST …/coach` (multipart) → transcription → coach reply → `POST …/speech` (MP3). Raw audio is never stored. |
| Persistence | Neon Postgres via `@neondatabase/serverless` (HTTP). `server/store.ts` (connection, schema created on first use, rate limits), `server/lesson-store.ts` (each write is one guarded SQL statement, so retries, double clicks and parallel server functions cannot skip or repeat a step). Tests run the same SQL on in-process PGlite. |
| LearnWorlds | `server/learnworlds.ts` (enrollment v2 API, completion webhook), `server/launch.ts` (signed launch tokens) |
| Coach configuration | `server/coach-config.ts` — designated coach name/photo/voice from environment |
| UI | `ui/lesson-experience.tsx` (stateful view), `ui/scenario-player.tsx`, `ui/lesson-panels.tsx`, `ui/coach-panel.tsx`, hooks `use-voice-recorder.ts`, `use-coach-audio.ts` |

### Lesson API (all require a signed-in, enrolled student; mutations require same origin)

| Method & path | Purpose |
| --- | --- |
| `POST /api/lessons/sessions` `{scenarioId}` | Initialize or resume the active session |
| `GET /api/lessons/sessions/:id` | Snapshot (recovery after refresh/network loss) |
| `POST …/:id/events` `{type}` | `START_LESSON`, `REACHED_CHECKPOINT`, `WATCH_AGAIN`, `CONTINUE_TO_REPLAY`, `REPLAY_FINISHED` (→ `PRACTICE_CHECK`), `PRACTICE_FINISHED` (needs ≥ 1 practice try, else 409 `practice-required`), `REPLAY_AGAIN` |
| `POST …/:id/decision` `{choiceId}` | Validate, resolve consequence, store once, generate explanation |
| `POST …/:id/practice` `{choiceId}` | One try at the practice question or the harder version (only in `PRACTICE_CHECK`; the choice id resolves in either set, outcome fixed by the scenario; max 12 per attempt) |
| `POST …/:id/plan` `{text}` | The student's one-sentence plan (3–400 characters, only in `LEARNING_SUMMARY`, 10 per 10 min); saved, then the coach reflects it. Returns `{session, coachMessageId, coachError}`; repeating the same text never duplicates the plan or the reply |
| `POST …/:id/explanation` | Write the personalized explanation. The lesson calls it right after a decision (the decision itself saves only the approved text and returns at once); also the retry after an AI failure. Stored once, so double requests add one coach message |
| `POST …/:id/coach` | Text `{text}`, retry `{retry:true}`, or multipart with any of `text`, `audio` (transcribed, discarded) and `image` (re-encoded, used for one reply, not stored). Available at every lesson step. With `Accept: application/x-ndjson` the reply streams as `{"type":"delta","text"}` lines, then `{"type":"done","result"}` (or `{"type":"error",…}`); a refusal before the first word is an ordinary error status |
| `GET …/:id/speech?messageId=…` or `?cue=…&v=…` (also `POST` with `{messageId}`/`{cueId}`) | Streamed audio for a saved coach message, or for any scripted line of the lesson by id (unknown id → 404 `cue-not-found`; the text always comes from the lesson, never from the browser). Scripted lines are cached: `Cache-Control: private, max-age=604800, immutable` (the `v` in the URL versions text + voice) plus a 40-entry in-memory cache on the server. The GET refuses cross-site requests (`Sec-Fetch-Site`) |
| `POST …/:id/live` `{sdp}` / `DELETE …/:id/live` `{lease}` | Start a live voice call (returns the answer SDP, lease and expiry) / end it (idempotent) |
| `POST …/:id/live/turns` `{lease,itemId,role,text}` | Save one finished spoken turn once (idempotent per lease + item) |
| `POST …/:id/live/context` `{lease}` | Fresh coach instructions after the lesson changes mid-call (step, a practice try, the plan), plus `announce`: one line the call turns into a spoken reaction (sent as a system item, never as per-response `instructions`, which would replace the grounding) |
| `POST …/:id/live/photo` multipart `lease`, `image` | Re-encode a photo to share during a live call (rate limited; not stored) |
| `POST …/:id/live/avatar` `{lease}` | A two-minute Anam token to show this student's coach as video in their open call (6 per student per day) |
| `GET /api/drive/coach-profile` | The student's coach, polled while a photo is being animated |
| `PUT /api/drive/coach-profile` multipart `name`, `voice` (`male`/`female`), and `preset` or `photo` + `consent` | Create or update the student's own coach (`DELETE` removes it). Animation continues after the response |
| `GET /api/drive/coach-profile/photo` | The student's own coach picture (owner only, private cache) |
| `POST /api/drive/coach-profile/voice-sample` `{voice}` | Short spoken sample of a coach voice (cached, rate limited) |
| `POST …/:id/complete` | Complete (idempotent) and sync; repeat to retry a failed sync |
| `POST …/:id/restart` | Set the attempt aside / start a new attempt |

### Performance (December 21, 2026)
The hosted database is the main cost: one Neon query takes about 245 ms from the development machine (the first about 1 s), and several statements in one `sql.transaction` cost the same as one. So speed is mostly *round trips*.
- **Batching.** `store.batch()` runs many statements in one round trip; `lesson-store.ts` builds the lesson as statements (`loadLesson`, `applyWrites`, `openActive`) and `orchestrator.ts` uses them. Every action is at most two round trips: read + rate limits, then write + fresh state (a coach turn adds the AI call between them). Before: about 5 for a step, 12 for a typed question, 4–5 for speech.
- **Rate limits** are one statement per bucket (`limitStatement`) in the first batch, and the error priority is unchanged (`enforce()` runs where the check used to be). A request that is refused by validation still counts toward its limit.
- **`Server-Timing`** on every lesson response: `db;dur=…;desc="N round trips"`, `ai`, `tts`. `src/tests/performance.test.ts` fails if an action exceeds its round-trip budget.
- **Optimistic UI.** The browser shows steps whose result the lesson already knows (start, checkpoint, replay, practice feedback, the approved consequence after a decision) at once; the server's answer replaces them, a failure restores the last confirmed state and shows the message, and requests are sent one at a time in order. Spinners appear only after 400 ms.
- **Voice.** Audio is a plain URL (`audio.src`), so sound starts with the first bytes; scripted lines are cached in the browser and on the server, and the lines the student is likely to hear next are prefetched.
- **Coach chat.** The question appears in the chat the moment it is sent; the reply streams in as it is written.
- **Media.** Storyboard moments advance on tap/click/Space; unless a moment sets `durationMs`, it lasts 2.5–6 s depending on caption length.
- **Measured** against the shared Neon database from the development machine (`next start`, real OpenAI): open/read 1 round trip ≈ 0.27 s; every step, decision and explanation request 2 round trips ≈ 0.58 s (the screen itself changes in about 2 ms, optimistically); coach reply first words ≈ 1.7 s after sending (full reply ≈ 3.1 s); a scripted line's audio: first play ≈ 2.5 s to first byte, repeat ≈ 0.27 s (0 s from the browser cache).
- **Hosting recommendation (not changed):** run the app in the same region as the database (Neon `us-east-1` → Vercel `iad1`) so a round trip costs a few milliseconds instead of ~250 ms, and keep Neon from suspending during lesson hours (autosuspend adds roughly 0.5–1 s to the first request after idle).

### Reliability rules
- Transitions are guarded in SQL (`UPDATE … WHERE state IN (…)`), so double clicks, retries and two tabs cannot skip or repeat steps; repeated events return the current state.
- A decision is stored once per session; the same choice again is a no-op, a different one is a 409.
- Completion is saved locally before syncing; sync status is `synced`, `pending`, `failed` or `not_configured` and never faked.
- If the AI fails, the student sees the approved lesson text labelled "Lesson explanation" and can request the personalized one; a failed coach reply keeps the student's question and offers Retry.
- Every API call re-validates identity and enrollment (successful LearnWorlds checks cached 5 minutes); session recovery never bypasses access checks.
- Rate limits: coach 40 turns/10 min per student, voice 30/10 min, speech 100/10 min, plus global hourly caps.
- Live calls: one open call per student (database lease that expires with the call), 10 minutes per call, 6 starts per student and 120 in total per hour, 200 saved turns per 10 minutes. OpenAI documents no server-side hang-up for WebRTC calls, so the browser timer ends a call; the lease and start limits bound spend. A student could keep their own call open from the browser console up to OpenAI's 60-minute session maximum; a server-side sideband monitor would be needed to prevent that.

## Status

| Area | State |
| --- | --- |
| Lesson journey (intro → watch → decide → consequence → coach → safer replay → summary → completion) | Implemented; verified end to end in a production build (API and headless Chrome, 390 px and 1440 px). |
| Scenario media | Storyboard player (captioned beats over approved stills, camera moves, pause at decision point). A `video` media kind is supported for licensed clips once supplied. |
| Road Rage content | Four decisions from the client reference; consequence/replay wording is **draft** and shown with a "pending academy review" note until `reviewStatus` is `approved`. |
| AI coach | Implemented against OpenAI Chat Completions. Verified December 19, 2026 with a real key in the browser: grounded reply and spoken (text-to-speech) playback; invalid key → recoverable error with Retry and a logged `invalid_api_key`. |
| Live two-way voice | Implemented against OpenAI Realtime over WebRTC (default `gpt-realtime-2.1-mini`, voice `marin`); server logic covered by `src/tests/live-call.test.ts`. **Verified December 19, 2026 with a real OpenAI key** in headless Chrome against `next start` (spoken question from a recorded file as fake microphone): greeting, student transcription, grounded answer, saved transcript in spoken order, status indicators, hang-up with in-flight turn saved, microphone released. `npm run check:ai` passes. December 20, 2026 fixes, re-verified the same way against `next dev` (two questions, a barge-in and a hang-up mid-reply): replies were cut off mid-sentence by a 400-token cap that counts audio (now 1,200 ≈ 40 s); turns are now ordered by the provider's conversation items and shown as live captions paced to the voice; interrupted replies are saved as heard. Caption pacing is an estimate (17 characters/s) because the provider sends no word timings. **Not yet tested on physical iOS/Android devices or with a real microphone in a noisy room.** |
| Two-way voice (tap-to-talk) | Implemented (tap-to-talk, transcription, TTS playback, permission-denied/unsupported fallbacks to typing); **not yet tested with a real key or physical mobile devices**. |
| Photo-based coach | Designated coach photo/name via `COACH_PHOTO_PATH`/`COACH_DISPLAY_NAME`; the first library coach until an approved photo is supplied. Students can also make their own coach (picture, name, male `cedar` / female `marin` voice) — table `drive_voice_coaches`, `server/voice-coach.ts`, `ui/coach-customizer.tsx`; **stored picture and consent are not covered by `PROJECT_SCOPE.md` and need client approval**. Animation and lip sync: [ANIMATED_COACH.md](ANIMATED_COACH.md). |
| Photos in the coach chat | Any common image format (HEIC via lazily loaded `heic-to`, LGPL-3.0 — **licence sign-off needed**); server re-encode with `sharp`; kept in view for up to 8 follow-ups, never stored; shareable during live calls. Tests: `src/tests/photo-sharing.test.ts`, `src/tests/voice-coach.test.ts`. Verified December 20, 2026 in headless Chrome with a real key (format matrix, real follow-up answer, photo mid-call, coach customizer). |
| Lesson flow polish (December 20, 2026) | Coach-driven consequence ↔ conversation changes no longer count as a step change (page stays put, spoken reply no longer aborted — verified: `/speech` 200 instead of `ERR_ABORTED`); floating coach button hides when redundant; one-line phone header; duplicate trigger card and duplicate explanation removed; composer buttons labelled. Phone layout (December 20, 2026): coach as a bottom sheet opened from a pinned bar (`lesson-experience.tsx`, `use-sheet-viewport.ts` for the on-screen keyboard) and pinned step actions (`.drive-cta` in `globals.css`); the lesson page is about 30 % shorter and the coach is one tap away at every step. Checked in headless Chrome at 390×844 and 1440×900; **not yet on physical iOS/Android (keyboard behaviour, safe areas)**. Practice and recap (December 20, 2026): new state `PRACTICE_CHECK` between the safer replay and the summary, table `lesson_practice`, `POST …/practice`, `recap.ts`; rules are deterministic and server-enforced (tries only in the step, capped, owner-checked). Tests: `src/tests/practice-recap.test.ts` plus updated `lesson-engine.test.ts`; verified in headless Chrome at 390×844 and 1440×900 against the dev server and database (risky try, retry with reordered options, safer try, summary, completion). Sessions already past the replay are unaffected; one sitting in the replay moves into practice next. Open from the audit: discoverability of coach creation; the hub's attempt list does not show the practice result yet. |
| Coach-led lesson (December 21, 2026) | **Phase A.** The coach now knows the student's first name (never the email), the practice tries and their plan; one helper (`coachContext` in `orchestrator.ts`) builds this for typed replies, the explanation, the plan reflection and live calls. **Before the decision the instructions no longer contain which option is safer, the takeaway or `coachGuidance`** (server-side gate in `coachInstructions`, not just a prompt rule); the harder version's answer is withheld until solved. Quick-question chips follow the student's choice. The consequence appears immediately with the approved text; the personalized explanation fills in afterwards and is spoken automatically. Scripted coach lines (`cues.ts`, `coachCues` in the scenario) appear and are spoken at each step; automatic voice starts only after a tap and never during a call, with an off switch remembered per device. Live calls greet in context and react once to a decision, a practice try or the summary. The intro leads with the coach and "Make it yours". **Phase B.** Three-beat "what could happen next" sequences for risky choices (existing `ScenarioPlayer`); a harder version of the situation after the repeat question (students who chose the safer response first go straight to it; both use `lesson_practice`); a one-sentence plan on the summary (table `lesson_plans`, `POST …/plan`) that the coach reflects without grading; recap and reflection count the harder version. Content is **draft** and listed for the academy in [LESSON_CONTENT.md](LESSON_CONTENT.md). Tests: `src/tests/coach-flow.test.ts` (new) and updated live-call, voice-coach and practice-recap tests. **Not yet verified in a browser or with a real key** (see below). |
| LearnWorlds access | Email/password sign-in + enrollment check (existing); signed launch link adapter (`/launch#token=…`) — **mechanism pending confirmation**. |
| LearnWorlds progress | Signed completion webhook adapter — **mechanism pending confirmation**; reports `not_configured` until set. |
| Admin | `/dashboard` (ADMIN role) shows each driver's status, first choice, practice results and attempts. |

### Paused / removed from the previous prototype
LiveAvatar was replaced by Anam on December 30, 2026 and its code, routes and `livekit-client` were removed. Its database tables (`drive_coaches`, `drive_live`) were left in place. The older `/learn/practice` and `/learn/review` routes were removed earlier. Everything remains in git history.

### Operations
- `npm run check:ai` checks the OpenAI setup without starting the app: key accepted, billing works (one tiny completion), every configured model is available to the project, and the live-voice model, voice and transcription settings are accepted (creates a short-lived client secret; no call is opened). It never prints the key.
- Provider failures are logged as one JSON line (`event: "ai_provider_failure"`, operation, HTTP status, OpenAI error code such as `invalid_api_key`, `insufficient_quota`, `model_not_found`). The key, OpenAI's error message and student content are never logged. Students only see friendly messages.
- Live calls that cannot connect within 15 s (for example networks that block WebRTC) end with a message pointing to tap-to-talk and typing. Hanging up expires the lease but keeps a 30 s grace so the last spoken turns still save.
- An unknown `OPENAI_REALTIME_VOICE` falls back to `marin` instead of breaking every call.

## Configuration
Copy [example.env.local](../example.env.local). Placeholders of the form `__REPLACE_…__` are treated as not configured. Minimum for a local review: `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `DATABASE_URL` (Neon Postgres), and either `NEXT_PUBLIC_API_URL` or `DRIVE_REVIEW_ACCOUNTS` (`npm run review` creates a temporary review account). Add `OPENAI_API_KEY` to enable the coach and voice.

### Launch link format (pending confirmation)
`https://<app>/launch#token=v1.<base64url claims>.<base64url HMAC-SHA256>&lesson=road-rage` with claims `{sub, email, name, course, iat, exp, jti}`; lifetime ≤ 5 minutes, single use, `course` must equal `LEARNWORLDS_COURSE_ID`. `createLaunchToken` in `server/launch.ts` shows how to sign one.

## Verification (December 9, 2026, Node 26.7.0 — not the pinned Node 22)
- `npx tsc --noEmit`, `npx eslint src`, `npx jest` (43 tests in 6 suites) and `npm run build` pass.
- API journey against `next start` with a review account: all transitions, early/invalid decisions rejected, completion idempotent, cross-origin and anonymous requests rejected, new attempt after completion.
- Headless Chrome at 1440×900 and 390×844: full journey, no console exceptions, no horizontal overflow (one mobile overflow bug found and fixed).
- Not verified: real OpenAI responses and audio, microphone on physical iOS/Android, LearnWorlds live accounts, screen-reader pass.

## Verification (December 21, 2026, coach-led lesson)
- `npm run type-check`, `npm run lint`, `npm test` (12 suites, 116 tests) and `npm run build` pass.
- **Not run:** a browser walk-through of the new flow and a real OpenAI check (explanation personalization, plan reflection, spoken lines, a live call reacting to a decision). The local `.env` points at the shared Neon database and a real key; the first run creates `lesson_plans` there and spends credit, so it waits for approval. Physical iOS/Android devices are still untested.
- The per-response `instructions` override in the Realtime API replaces the session instructions, so the call's reactions use a system conversation item instead ([Realtime client events](https://developers.openai.com/api/reference/resources/realtime/client-events/)); this behaviour is not yet confirmed against a live call.

## Verification (December 21, 2026, speed work)
- `npx tsc --noEmit`, `npm run lint`, `npm test` (13 suites, 121 tests, including `performance.test.ts`) and `npm run build` pass.
- Local `next start` against the shared Neon database in guest mode (`DRIVE_LOGIN_DISABLED`) with a few real OpenAI calls: the timings in *Performance* above; the streamed coach reply, personalized explanation and cue audio (miss then hit) worked; a cross-site audio GET was refused (403); an unknown cue returned 404. This added a few guest attempts and `ALTER TABLE lesson_plans ADD COLUMN reflection_id` to that database (no existing rows changed).
- Headless Chrome through the DevTools protocol at 390×844 (touch, device scale 2) and 1440×900: no horizontal overflow; Start lesson showed the next screen in about 2 ms; tap-to-advance worked; the decision showed its consequence at once; with the network switched off a step was rolled back and the offline message appeared; online again it advanced.
- **Not run:** physical iOS/Android devices, a live call reacting to a decision, a screen-reader pass, and the plan/harder-version columns in the hub attempt list and admin dashboard (not built).

## Verification (December 30, 2026, animated coach and driver logins)
- `npm run type-check`, `npm run lint`, `npm test` (13 suites, 137 tests) and `npm run build` pass on Node 22.
- Real calls in headless Chrome: see [ANIMATED_COACH.md](ANIMATED_COACH.md). Also checked there: sign-in with a generated driver code, the coach picker, and the completion screen with its quiz message and course link.
- Fixed while testing: a reply that arrives in two parts lost its second part in the captions and the saved conversation; the coach dialog rendered without the app's theme.
- The first run added the nullable avatar columns and `drive_avatar_deletions` to the shared Neon database. No existing row was changed, and the test drivers' rows were removed.
- **Not run:** a real person's photo, iPhone or Android devices, three animated calls at once, and the steps inside LearnWorlds.

## Open items for the client
LearnWorlds launch and progress mechanism; OpenAI account, models and usage limits; approved coach photo, name and voice; approval of the new coach lines, consequence sequences, harder version and student plan ([LESSON_CONTENT.md](LESSON_CONTENT.md)) and the retention period for the plan; approved Road Rage consequence/replay wording and media (video clips if desired); hosting; retention policy for conversation transcripts.
