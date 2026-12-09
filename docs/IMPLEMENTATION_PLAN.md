# LEARN II DRIVE — Implementation

The December 9, 2026 *Complete Feature Flow & System Orchestration* brief defines the current milestone: one complete, reusable Road Rage lesson with a photo-based AI coach and two-way voice. See [scope](PROJECT_SCOPE.md), [user flow](USER_FLOW.md) and [design system](DESIGN_SYSTEM.md).

## Architecture

```text
LearnWorlds ──signed launch──▶ /launch ──NextAuth──▶ /learn/[scenarioId] (server: access check + session init/resume)
                                                        │
Browser (LessonExperience) ──requests transitions──▶ /api/lessons/sessions/** ──▶ orchestrator.ts
                                                        ├─ lesson-machine.ts   state machine (shared, pure)
                                                        ├─ scenarios/*         scenario engine + deterministic resolver
                                                        ├─ coach-engine.ts     grounded prompts ─▶ openai.ts (chat)
                                                        ├─ openai.ts           speech-to-text / text-to-speech
                                                        ├─ lesson-store.ts     Postgres persistence (Neon; sessions, decisions, turns)
                                                        └─ learnworlds.ts      enrollment check + completion sync
```

| Layer | Files (`src/features/learn-ii-drive/`) |
| --- | --- |
| Scenario engine | `scenarios/schema.ts` (Zod schema), `scenarios/road-rage.ts` (content), `scenarios/index.ts` (registry, `resolveChoice`) |
| State machine | `lesson-machine.ts` — persisted, transient and error states; transitions; methodology step mapping |
| Orchestration | `server/orchestrator.ts` — every rule: transitions, decision, explanation, coach turns, speech, completion, restart |
| AI coaching | `server/coach-engine.ts` (instructions grounded in approved content, last 12 turns of context), `server/openai.ts` |
| Voice | Browser `MediaRecorder` → `POST …/coach` (multipart) → transcription → coach reply → `POST …/speech` (MP3). Raw audio is never stored. |
| Persistence | Neon Postgres via `@neondatabase/serverless` (HTTP). `server/store.ts` (connection, schema created on first use, rate limits), `server/lesson-store.ts` (each write is one guarded SQL statement, so retries, double clicks and parallel server functions cannot skip or repeat a step). Tests run the same SQL on in-process PGlite. |
| LearnWorlds | `server/learnworlds.ts` (enrollment v2 API, completion webhook), `server/launch.ts` (signed launch tokens) |
| Coach configuration | `server/coach-config.ts` — designated coach name/photo/voice from environment |
| UI | `ui/lesson-experience.tsx` (stateful view), `ui/scenario-player.tsx`, `ui/lesson-panels.tsx`, `ui/coach-panel.tsx`, hooks `use-voice-recorder.ts`, `use-coach-audio.ts` |

### Lesson API (all require a signed-in, enrolled student; mutations require same origin)

| Method & path | Purpose |
| --- | --- |
| `POST /api/lessons/sessions` `{scenarioId}` | Initialize or resume the active session |
| `GET /api/lessons/sessions/:id` | Snapshot (recovery after refresh/network loss) |
| `POST …/:id/events` `{type}` | `START_LESSON`, `REACHED_CHECKPOINT`, `WATCH_AGAIN`, `CONTINUE_TO_REPLAY`, `REPLAY_FINISHED`, `REPLAY_AGAIN` |
| `POST …/:id/decision` `{choiceId}` | Validate, resolve consequence, store once, generate explanation |
| `POST …/:id/explanation` | Retry the personalized explanation after an AI failure |
| `POST …/:id/coach` | Text `{text}`, retry `{retry:true}`, or multipart with any of `text`, `audio` (transcribed, discarded) and `image` (re-encoded, used for one reply, not stored). Available at every lesson step. |
| `POST …/:id/speech` `{messageId}` | Spoken audio for a saved coach message (safe to retry) |
| `POST …/:id/complete` | Complete (idempotent) and sync; repeat to retry a failed sync |
| `POST …/:id/restart` | Set the attempt aside / start a new attempt |

### Reliability rules
- Transitions are guarded in SQL (`UPDATE … WHERE state IN (…)`), so double clicks, retries and two tabs cannot skip or repeat steps; repeated events return the current state.
- A decision is stored once per session; the same choice again is a no-op, a different one is a 409.
- Completion is saved locally before syncing; sync status is `synced`, `pending`, `failed` or `not_configured` and never faked.
- If the AI fails, the student sees the approved lesson text labelled "Lesson explanation" and can request the personalized one; a failed coach reply keeps the student's question and offers Retry.
- Every API call re-validates identity and enrollment (successful LearnWorlds checks cached 5 minutes); session recovery never bypasses access checks.
- Rate limits: coach 40 turns/10 min per student, voice 30/10 min, speech 60/10 min, plus global hourly caps.

## Status

| Area | State |
| --- | --- |
| Lesson journey (intro → watch → decide → consequence → coach → safer replay → summary → completion) | Implemented; verified end to end in a production build (API and headless Chrome, 390 px and 1440 px). |
| Scenario media | Storyboard player (captioned beats over approved stills, camera moves, pause at decision point). A `video` media kind is supported for licensed clips once supplied. |
| Road Rage content | Four decisions from the client reference; consequence/replay wording is **draft** and shown with a "pending academy review" note until `reviewStatus` is `approved`. |
| AI coach | Implemented against OpenAI Chat Completions; **not yet tested with a real key**. Verified failure path (invalid key → recoverable errors). |
| Two-way voice | Implemented (tap-to-talk, transcription, TTS playback, permission-denied/unsupported fallbacks to typing); **not yet tested with a real key or physical mobile devices**. |
| Photo-based coach | Designated coach photo/name via `COACH_PHOTO_PATH`/`COACH_DISPLAY_NAME`; placeholder art until an approved photo is supplied. No animation or lip sync (out of baseline). |
| LearnWorlds access | Email/password sign-in + enrollment check (existing); signed launch link adapter (`/launch#token=…`) — **mechanism pending confirmation**. |
| LearnWorlds progress | Signed completion webhook adapter — **mechanism pending confirmation**; reports `not_configured` until set. |
| Admin | `/dashboard` (ADMIN role) shows attempts, completions and pending syncs per student. |

### Removed from the previous prototype
Student photo upload / LiveAvatar coach creation, Realtime-WebRTC voice calls and the old `/api/drive/*`, `/learn/coach`, `/learn/practice`, `/learn/review` routes. They remain in git history (commit `3adae5a`). The unused `livekit-client` dependency is still in `package.json`.

## Configuration
Copy [example.env.local](../example.env.local). Placeholders of the form `__REPLACE_…__` are treated as not configured. Minimum for a local review: `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `DATABASE_URL` (Neon Postgres), and either `NEXT_PUBLIC_API_URL` or `DRIVE_REVIEW_ACCOUNTS` (`npm run review` creates a temporary review account). Add `OPENAI_API_KEY` to enable the coach and voice.

### Launch link format (pending confirmation)
`https://<app>/launch#token=v1.<base64url claims>.<base64url HMAC-SHA256>&lesson=road-rage` with claims `{sub, email, name, course, iat, exp, jti}`; lifetime ≤ 5 minutes, single use, `course` must equal `LEARNWORLDS_COURSE_ID`. `createLaunchToken` in `server/launch.ts` shows how to sign one.

## Verification (December 9, 2026, Node 26.7.0 — not the pinned Node 22)
- `npx tsc --noEmit`, `npx eslint src`, `npx jest` (43 tests in 6 suites) and `npm run build` pass.
- API journey against `next start` with a review account: all transitions, early/invalid decisions rejected, completion idempotent, cross-origin and anonymous requests rejected, new attempt after completion.
- Headless Chrome at 1440×900 and 390×844: full journey, no console exceptions, no horizontal overflow (one mobile overflow bug found and fixed).
- Not verified: real OpenAI responses and audio, microphone on physical iOS/Android, LearnWorlds live accounts, screen-reader pass.

## Open items for the client
LearnWorlds launch and progress mechanism; OpenAI account, models and usage limits; approved coach photo, name and voice; approved Road Rage consequence/replay wording and media (video clips if desired); hosting; retention policy for conversation transcripts.
