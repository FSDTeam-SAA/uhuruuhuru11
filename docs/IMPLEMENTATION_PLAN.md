# LEARN II DRIVE — Phase 1 implementation

The accepted Fiverr order, agreed pre-order requirements, and [project scope](PROJECT_SCOPE.md) set the development ceiling. The [design system](DESIGN_SYSTEM.md), [user flow](USER_FLOW.md), and visual references guide the experience.

## Phase 1 delivery

1. Build one responsive student journey for welcome, coach setup, Road Rage practice, and a basic performance summary. Reuse existing theme variables and controls. Cover upload, consent, coach name, male/female voice selection, and unavailable or interrupted states.
2. Validate the authorized photo-to-LiveAvatar workflow and genuine two-way OpenAI voice on the client’s account. Confirm personalized lip sync, voice selection, scenario context, usable turn data, limits, and deletion. Keep live provider access gated until these checks pass. A different coaching experience requires written client approval.
3. Use the existing NextAuth credentials flow with named test accounts once the backend is available. If it cannot serve the demo, propose individual expiring access for approval. Check ownership on the server, validate photos before transfer, and use only scoped session credentials in the browser. Request microphone access after student action and release tracks and sessions on exit.
4. Run one Road Rage lesson from approved prompts, fixed scene order, licensed stills, and simple approved assessment criteria. Offer contextual feedback and a basic summary from actual results. Limit persistence to the owner-scoped records needed for the demonstration.
5. Verify the demo and present it for written client approval. Phase 2 starts after acceptance and includes remaining course content, LearnWorlds, Stripe, student management, progress tracking, final testing, production deployment, and ownership transfer.

## Baseline and dependencies

- The npm-locked Next.js App Router starter includes React, Tailwind/shadcn primitives, NextAuth, and Jest. The initial audit passed lint, type-check, all 24 existing tests, and the production build. The local production smoke test found a placeholder home, a missing login page, missing auth configuration, and a policy that denies microphone access.
- No LiveAvatar or OpenAI test credentials, verified auth backend, consented likeness, approved final script/rubric, or licensed lesson stills were available when implementation began. Independent UI work can proceed. A provider sandbox session or local UI preview is insufficient for live demo acceptance.
- Confirm the exact account contract and allowed usage before adding provider-facing configuration. The [LiveAvatar image API](https://docs.liveavatar.com/api-reference/avatar/create-image-avatar-alpha) is alpha. The [OpenAI Realtime connector](https://docs.liveavatar.com/docs/lite-mode/connectors/openai-realtime) is the first path to validate.

## Verification

Run `npm run lint`, `npm run type-check`, `npm test -- --runInBand`, and `npm run build`. Use the repo-pinned toolchain for handoff. Verify the student journey in desktop Chrome, iOS Safari, and Android Chrome, including small-screen layout, keyboard controls, invalid upload, consent, denied microphone, session exit, reconnect, ownership, and the real scenario summary.

## Implementation record

| Work package | Status |
|---|---|
| Student UI | Implemented on `/` in `src/features/learn-ii-drive`. The public preview covers welcome, coach setup, one Road Rage sample, and a decision review. It reuses the shared components and puts the driving palette behind a scoped theme. |
| Photo, consent, and coach settings | Local UI implemented. The picker checks the preview size and JPEG/PNG signatures, displays a temporary browser URL, and releases it on replacement, removal, or exit from setup. Consent resets with each photo. Name and voice are local form inputs. Upload and coach creation require the authenticated provider path. |
| Road Rage and feedback | The sample implements the single decision documented in the supplied references. Its result comes from the selected answer and its takeaway is instructional copy. The final scene sequence, training media, assessment criteria, and live feedback still need approved inputs. |
| Demo access and live coaching | Blocked by access and validation. Use named accounts from the existing backend. If needed, seek approval for a privately hosted demo with individually expiring credentials through NextAuth. Validate the LiveAvatar photo, stream and consent flow on the client account, then confirm that the connector can supply the context and turn data needed for the lesson. If animation is unsupported, submit the portrait-plus-live-voice alternative for written approval. |

### Verification results

- Node 22.22.2 and npm 10.9.7 with the workspace’s installed dependencies. `npm run lint`, `npm run type-check`, `npm test -- --runInBand` (24 tests in four suites), and `npm run build` passed.
- Built app started with `npm run start -- --hostname 127.0.0.1 --port 3417`. Chrome DevTools verified layout at 360, 390, 768, 1024, and 1440 CSS pixels, keyboard activation and heading focus, reduced motion, and photo selection in mobile emulation. Valid PNG preview, invalid/corrupt/oversized file rejection, consent reset, safe and unsafe decision feedback, and retry reset passed. The public preview loaded with zero HTTP errors when auth was unconfigured. Camera and microphone were denied in the preview.
- Physical mobile browsers, authenticated access, personalized live avatar and voice, live assessment, and cross-account isolation await the client test environment and approved lesson inputs.

### Welcome artwork

`public/images/learn-ii-drive-welcome.webp` is original decorative welcome artwork from the built-in imagegen tool. Official marks and approved lesson media are still needed for the client demo.

> Photorealistic editorial welcome banner for LEARN II DRIVE, a professional defensive-driving education web app. Wide landscape aerial-oblique view of a two-lane coastal California road curving gently around dark forest-green coastal hills above the Pacific at late gold-hour. Road and a single small everyday charcoal car concentrated on the right two-thirds, soft hazy tree shadows and land texture on the left, deep emerald charcoal, muted warm amber sunlight, subdued slate blue water. Premium cinematic real-world transportation photography, authentic roadway and proportions, quiet and safety-oriented, softly shadowed, clean crop at portrait or landscape. No text, watermarks, people, signs, logos, city skyline, graphic overlays, or stylized simulation.
