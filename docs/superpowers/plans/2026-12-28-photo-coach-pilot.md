# Photo coach for every pilot driver: plan

Prepared 2026-12-28 from the Fiverr thread (15–25 December), this repository and vendor documentation. **No provider has been tested yet.** Step 1 decides whether the rest goes ahead.

It replaces the LearnWorlds LTI/API tasks (3–5) in [2026-12-23-phase-2.md](2026-12-23-phase-2.md) for the pilot, because the client was advised to use LearnWorlds Pro Trainer, which has no API or LTI. It also replaces "avatar out of scope" in that file and the LiveAvatar route in [LIVE_AVATAR_DEMO.md](../../LIVE_AVATAR_DEMO.md).

## What changed

On 23–24 December the client made this the core requirement: each of 20 drivers uploads a photo, gives consent, names the coach, picks a male or female voice, and talks live with that animated coach in the Road Rage lesson **on the first visit**. Ready-made coaches stay as an option. Development stays within $1,400; the client pays subscriptions.

The offer explained on 23 December covered one photo coach for the client and ready-made coaches for the drivers.

## Provider decision: Anam, with Runway Characters as backup

Usage assumption: 20 drivers × 20 minutes = 400 minutes a month.

| Provider | Photo to coach | 20 photo coaches, 400 min/month | At the same time | Fit with our app |
|---|---|---|---|---|
| **Anam** Explorer | Under 2 min (vendor figure) | **$70** ($49 with 250 min, then $0.14/min) | 3 | Accepts our OpenAI audio in the browser; no extra server |
| Runway Characters | "Immediately, no training" | About $80 ($0.20/min, no subscription found) | 5 after buying $100 credit | 5-minute sessions; our own voice needs an always-on LiveKit worker |
| D-ID | "A minute or two" | About $198 (third-party figure; official page did not load) | Not published | Works from a photo; the newest V4 avatars have no documented self-serve photo route |
| Simli | Creations start at least 10 min apart | $49–249 | 10–50 | Pro allows only 5 custom avatars a month, Scale 25 |
| LemonSlice | No training step | Tier prices unclear | 3 on the listed API tier | Needs a LiveKit worker or its hosted pipeline |
| LiveAvatar | About 24 hours, cannot be sped up | $1,030 ($99 + 19 slots × $49) | Unlimited | Fails the first-visit requirement |

Anam limits that matter: 100 new avatars a month on Explorer (20 on Free), 10 minutes per conversation, and photos must clearly show an adult. Recording is on by default and must be switched off per session.

Sources: [Anam pricing](https://anam.ai/pricing), [avatar limits](https://anam.ai/docs/api-reference/avatars/create-avatar.md), [OpenAI Realtime with Anam](https://anam.ai/docs/integrations/openai-realtime.md), [photo rules](https://anam.ai/docs/personas/avatars/custom-avatars.md), [Runway pricing](https://docs.dev.runwayml.com/guides/pricing/), [Runway tiers](https://docs.dev.runwayml.com/usage/tiers/), [D-ID agents](https://docs.d-id.com/reference/agent-create.md), [Simli pricing](https://www.simli.com/pricing), [LemonSlice pricing](https://lemonslice.com/pricing), [LiveAvatar pricing](https://www.liveavatar.com/pricing), [LiveAvatar FAQ](https://help.heygen.com/en/articles/12758866-liveavatar-faq).

## What we already have

- Photo upload with iPhone HEIC support, consent, coach name, and male/female voice (`ui/coach-customizer.tsx`, `ui/prepare-photo.ts`).
- One coach stored per account (`drive_coaches`, keyed by `owner`) with creation limits (`server/avatar-coach.ts`).
- Live OpenAI voice with lesson context, captions and a 5-minute limit (`ui/use-realtime-call.ts`, `server/live-call.ts`).
- Login for up to 30 named accounts (`src/features/auth/review.ts`), and a "Return to course" link.

## Steps (engineering hours include QA)

1. **iPhone test, 4 h. Go/no-go.** Throwaway page on Anam's free plan (20 avatars, 30 minutes, 3-minute conversations, one at a time). Two accounts, two fresh photos, iPhone Safari.
   - Pass: upload to first live reply under 5 minutes; recognisable likeness; lips match the voice; the driver can interrupt; no echo on the phone speaker; each account sees only its own coach.
   - Main risk: Anam's FAQ names Chromium and Firefox as supported and gives only cautions for Safari.
   - Also decide how audio reaches Anam. Our call uses WebRTC, so either capture that track with an AudioWorklet, or switch avatar calls to OpenAI's WebSocket, which already sends the 24 kHz PCM Anam expects.
   - If it fails: test Runway, then D-ID. Do not ask the client to subscribe before a pass.
2. **Anam in the app, 16 h.** Replace `server/liveavatar.ts` with an Anam module (create, status, delete, session token). Crop square, at least 1152×1152, under 4.5 MB. Merge the avatar into the existing coach setup and lesson call instead of the separate `/learn/avatar` page. Set recording to `false`. Update the consent text to name the provider. Show clear messages for a rejected photo.
3. **20 driver accounts, 8 h.** Issue 20 logins and set `DRIVE_LOGIN_DISABLED=false`. Each coach is tied to `owner`. When all live slots are busy, continue with the current voice-only coach. Cap minutes per driver and set a spend cap.
4. **Already in the order.** Ready-made coach choice, LearnWorlds link, return link, completion quiz, pilot testing.

Definition of done: the client completes the full flow on an iPhone with two accounts, a third account cannot open either coach, and completion shows in LearnWorlds after the quiz.

## Not in the pilot

Outfit styles (Professional, Fun, Stunt), automatic LearnWorlds login or completion (needs Learning Center, $299/month), further lessons, admin dashboard, more than 3 avatar conversations at once.

## Open points

- Are all drivers 18 or older? A photo of a minor will be blocked, and consent rules differ.
- Do drivers take the lesson at different times or together? Together needs a different plan.
- Get written confirmation from Anam on how long source photos are kept.
