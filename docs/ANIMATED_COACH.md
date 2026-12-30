# Animated coach (Anam)

During a live call the coach appears as video whose lips follow the voice. The coach is a ready-made one or is made from the driver's own photo. The client approved Anam on December 30, 2026.

## How it works
The live voice call (OpenAI Realtime) stays the backbone; the video is a layer on top.

1. The call starts as before. The browser asks `POST /api/lessons/sessions/:id/live/avatar` for a two-minute Anam token.
2. The browser converts the coach's voice to 24 kHz audio (`public/audio/pcm-worklet.js`) and sends it to Anam.
3. Anam returns matching video and sound. The original voice is muted while the video plays.
4. If the video is busy, fails or reaches its limit, the original voice is unmuted and the still picture is shown. **The call never drops.**

The driver's own voice and shared photos are never sent to Anam. Anam receives the coach's voice and, for a photo coach, the uploaded photo under a random name.

| Part | File |
| --- | --- |
| Anam requests (server only) | `src/features/learn-ii-drive/server/anam.ts` |
| Saving, animating and erasing a coach | `src/features/learn-ii-drive/server/voice-coach.ts` |
| Token for one call | `liveAvatar` in `src/features/learn-ii-drive/server/live-call.ts` |
| Video in the browser | `src/features/learn-ii-drive/ui/live-avatar.ts`, `use-realtime-call.ts` |
| Ready-made coaches | `src/features/learn-ii-drive/coach-library.ts`, pictures in `public/coach/library/` |

## Setup
Set `ANAM_API_KEY` on the server. Without it every coach is voice only. No other setting is needed, and changing plan needs no code change.

| | Free (now) | Explorer, for the pilot |
| --- | --- | --- |
| Calls with video at once | 1 | 3 |
| Longest video | 3 minutes, then voice | 10 minutes |
| Included minutes a month | 30 | 250 |
| Commercial use | No | Check Anam's current terms |

Plan figures were read on December 30, 2026. Check [Anam's pricing](https://anam.ai/pricing) before buying.

## Photo coaches
- The driver confirms the person is 18 or older, that they may use the photo, and that it goes to Anam (consent version `coach-picture-v2`). Without that nothing is uploaded.
- A coach made under the earlier consent stays voice only until the driver uploads a photo again.
- Animation runs in the background; the driver can close the page. The coach works by voice meanwhile.
- Replacing or removing the coach erases the old avatar and its photo at Anam. A failed erasure stays in the table `drive_avatar_deletions` and is retried after the next photo, library or remove action by any driver.
- Limits per driver per day: 5 photo animations, 6 calls with video.
- Anam is told to keep no recording and no transcript.

## Add a ready-made coach
Pick a stock avatar in Anam, save a 640 px WebP picture in `public/coach/library/`, and add an entry to `coach-library.ts`.

## Checked on December 30, 2026
Real OpenAI and Anam calls in headless Chrome against a production build, at 1440×900 and 390×844, on the free plan with a recorded voice as the microphone:
- The coach talks with moving lips. The synced voice runs about 1 second behind the original.
- Interrupting silences the coach within about 0.6 seconds, and follow-up questions are answered and saved in order.
- A second call at the same time shows the "in use" notice and continues by voice.
- After the free plan's 3 minutes the video ends and the call continues by voice.
- A picture without a person was refused by Anam and explained to the driver in about 10 seconds.
- No Anam session stays open after a call.

Anam sometimes reported "Congestion detected" and lowered the video quality; judge the picture on a real phone and network.

## Still to check
- **iPhone Safari.** Anam's documentation names only Chromium and Firefox browsers.
- A real photo upload from start to finish, with its timing.
- Three calls at once, which needs the Explorer plan.
