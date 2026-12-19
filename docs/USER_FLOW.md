# LEARN II DRIVE — User flow

Follows the December 9, 2026 *Complete Feature Flow* brief. Methodology: **See it. Learn it. Experience it. Practice it. Master it.**

```mermaid
flowchart TD
    LW[LearnWorlds course] -->|signed launch link| L[/launch/]
    S[Sign in /login] --> H[/learn — My lessons/]
    L --> R
    H --> R[/learn/road-rage/]
    R -->|access check + session init or resume| I[Introduction]
    I -->|Start lesson| P[Watch the situation]
    P -->|playback ends| D[Decision point]
    D -->|Watch again| P
    D -->|Lock in decision| C[Consequence + coach explanation]
    C <-->|voice or text| K[AI coach conversation]
    C -->|Watch the safer response| SR[Safer-response replay]
    SR --> SUM[Learning summary]
    SUM -->|Watch again| SR
    SUM -->|Finish lesson| DONE[Completion + course sync status]
    DONE -->|Practice a different decision| I
    DONE -->|Return to course| LW
```

| Step (server state) | Stepper | What the student sees |
| --- | --- | --- |
| `LESSON_INTRODUCTION` | Watch | Title, introduction, objectives, the five steps, how to talk to the coach, Start lesson |
| `SCENARIO_PLAYING` | Watch | Captioned storyboard/video with play/pause/restart; pauses at the decision point. |
| `AWAITING_STUDENT_DECISION` | Decide | What's happening / trigger / how you feel, four choices, Lock in, Watch again. Coach can help think it through without picking. |
| `CONSEQUENCE_EXPLANATION`, `AI_COACH_CONVERSATION` | Understand | Safer/Risky badge, headline, coach's personalized explanation (or approved lesson text), consequences, risks, escalation, safer response |
| `SAFER_REPLAY_PLAYING` | Practice | Safer-response replay, your decision vs safer response, key difference, behaviours |
| `LEARNING_SUMMARY` | Master | Situation, your decision, outcome, safer alternative, key takeaway, Finish lesson |
| `COMPLETED` | Master ✓ | Confirmation, honest course-sync status with Retry, Return to course, Practice again |

## Navigation
Header on every student page: **Lessons** (`/learn`) and **AI Coach** (`/learn/coach`), with the current page highlighted. Sign out appears only when login is enabled.

## Dedicated coach page (`/learn/coach`)
Full-height conversation with the same voice / text / photo composer. Desktop sidebar: coach profile, what the coach can do, and "Where you are" (current lesson step + Continue/Start/Practice again). Phones: one slim strip with the coach and a lesson button, so the message box stays on screen. It continues the student's latest lesson attempt, so the conversation is shared with the in-lesson panel and the coach knows the current step. First visit shows a greeting and four starter questions. The in-lesson panel has a full-screen button that opens this page.

## Coach chat (every step)
The chat panel sits beside the lesson from the introduction onward (mobile: floating "Ask coach" button). One composer: share photo, type, or tap the mic. Photos (JPEG/PNG/WebP, shrunk on the device and re-encoded on the server) are used for one reply and not stored; voice is transcribed and discarded. When the AI is not configured the composer is shown disabled with an explanation.

## Live voice call
"Talk live" (next to the microphone) starts a real-time spoken conversation after the student taps it; the browser asks for the microphone then, never earlier. A live bar replaces the message box: Connecting → Listening / Coach thinking / Coach speaking, with mute, End call and a time-left counter (5 minutes). The student can interrupt the coach. Finished turns appear in the same conversation as text. The call ends on End call, timer expiry, leaving the page or a lost connection (microphone and connection are released each time). If live voice is unavailable, blocked or fails, the student is told why and can use tap-to-talk or typing. A mid-call lesson step change updates the coach's context.

## Coach panel states
Ready · Listening (with timer, 60 s max) · Thinking · Speaking · Needs attention (with Retry) · Microphone blocked (instructions + typing fallback + retry mic) · Microphone unavailable (typing) · Coach offline (not configured).

## Recovery
Refresh resumes the saved step. Offline banner and automatic refetch on reconnect. Expired session → "Sign in again" (or relaunch from course). Not enrolled / enrollment check unavailable → explanation and next action. Media load failure → Retry inside the player.
