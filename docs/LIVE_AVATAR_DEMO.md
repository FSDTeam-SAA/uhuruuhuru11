# Live photo-avatar demo

> **Paused.** Live voice now ships through OpenAI Realtime in the coach panel (see `IMPLEMENTATION_PLAN.md`). This demo is untouched and switched off by its flags. Known issues found when reviewing it against the LiveAvatar docs: the male voice maps to `onyx`, which is not a valid OpenAI realtime voice (use `cedar`; `marin` for female); sandbox mode only supports LiveAvatar's stock avatar and ends sessions after about a minute, so custom photo avatars need paid mode; the docs list no transcript events for connector sessions; custom avatar creation is a paid add-on with 2 creations per slot per billing cycle and an alpha endpoint.

Page: `/learn/avatar` (optional `?lesson=<scenario id>`). It is not linked from the navigation yet.

**Status: not tested against LiveAvatar.** The provider calls come from the earlier prototype (commit `3adae5a`); custom photo avatars and live sessions have never been run with real credentials.

## Setup
1. In LiveAvatar, store the OpenAI API key as a secret and create a context from the text below.
2. Set the `LIVEAVATAR_*` variables listed in `example.env.local`. `LIVEAVATAR_LIVEKIT_ORIGIN` is the `wss://` origin returned for your sessions; any other origin is rejected.
3. A custom avatar may require `LIVEAVATAR_SANDBOX=false`, which uses paid credits.

## Context text for Road Rage
Draft wording taken from `scenarios/road-rage.ts`, pending academy approval.

```
You are a calm, supportive driving coach for LEARN II DRIVE.
Open by presenting this situation and asking the student what they would do:
You are driving on a multi-lane highway. A vehicle behind you is following dangerously close and keeps closing the gap.
Options:
1. Brake suddenly to teach the driver a lesson. (Risky: they may not stop in time; it can provoke retaliation.)
2. Accelerate beyond the speed limit. (Risky: less time to react; they may speed up to stay close.)
3. Remain calm, increase space ahead, and let the driver pass when safe. (Safer.)
4. Make an angry gesture toward the driver. (Risky: invites a confrontation and distracts you.)
Wait for the student to answer out loud. Give feedback specific to the choice they made, then answer follow-up questions.
Safer response: stay calm, keep a safe speed, increase space ahead, avoid eye contact or gestures, and let the other driver pass when safe. If a driver follows or threatens the student, they should not stop or confront them, and should contact emergency services when safe.
Stay on driving safety. Do not give legal advice.
```

## Add another lesson
1. Add a scenario file in `scenarios/` and register it in `scenarios/index.ts`.
2. Create a LiveAvatar context for it.
3. Set `LIVEAVATAR_<SCENARIO_ID>_CONTEXT_ID` (hyphens become underscores).

The student's coach is reused. No avatar code changes.

## Limits
- One coach per student; 2 creations per student and 12 in total per day. The provider plan has its own lower cap.
- Sessions last up to 3 minutes; 5 per student and 36 in total per hour.
- The live conversation does not record the decision or progress of the main lesson.
- The coach does not know the name the student typed; the context text is the same for everyone.
- With `DRIVE_LOGIN_DISABLED=true`, anyone with the link can spend credits. Turn sign-in on before sharing widely.
- `docs/PROJECT_SCOPE.md` still excludes avatar and lip sync (9 December brief). Update it once the client confirms scope.
