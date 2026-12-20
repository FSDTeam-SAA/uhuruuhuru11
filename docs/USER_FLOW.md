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
| `AWAITING_STUDENT_DECISION` | Decide | The trigger is the caption on the picture; two cards (what's happening, how you feel); four choices, Lock in, Watch again. Coach can help think it through without picking. |
| `CONSEQUENCE_EXPLANATION`, `AI_COACH_CONVERSATION` | Understand | Safer/Risky badge, headline, coach's personalized explanation (or approved lesson text), consequences, risks, escalation, safer response. Sending the first coach message does not change the step: the page stays where it is, the stage is not remounted and a spoken reply is not cut off. In the chat panel the coach's explanation is shown as a short pointer (it is already in full beside the decision); its Listen button still plays it. |
| `SAFER_REPLAY_PLAYING` | Practice | Safer-response replay, your decision vs safer response, key difference, behaviours; the button reads "Your turn to practice" |
| `PRACTICE_CHECK` | Practice | "Your turn": the same situation and the same options in a different order. "Check my answer" shows the lesson's own wording for the chosen response — green "That's the safer response", or "Not quite" with what could happen and the safer response, with Try again / Continue anyway. The student can try as many times as they like (12 per attempt) and must try at least once before Continue to summary; "Skip to summary" appears after the first try. Nothing is scored against the student and no AI is involved in the feedback. |
| `LEARNING_SUMMARY` | Master | Recap: situation, first decision, learning outcome, practice result ("Safer on try 2"), safer alternative, a "What this shows" line, "Remember in real traffic" behaviours, key takeaway, Finish lesson |
| `COMPLETED` | Master ✓ | Confirmation, key takeaway, **lesson at a glance** (first instinct, practice result, number of coach questions, one sentence of reflection), honest course-sync status with Retry, Return to course, Practice a different decision, "Still unsure? Ask <coach>" |

The reflection is chosen by fixed rules from the first decision and the practice tries (`recap.ts`): steady (safer both times), wavered (safer first, another in practice, then safer), improved (risky first, safer in practice), needs practice (never safer in practice), not practiced. It is not a score or a certification of driving competence.

## Navigation
Header on every student page: **Lessons** (`/learn`) and **AI Coach** (`/learn/coach`), with the current page highlighted. Sign out appears only when login is enabled.

## Dedicated coach page (`/learn/coach`)
Full-height conversation with the same voice / text / photo composer. Desktop sidebar: coach profile, what the coach can do, and "Where you are" (current lesson step + Continue/Start/Practice again). Phones: one slim strip with the coach and a lesson button, so the message box stays on screen. It continues the student's latest lesson attempt, so the conversation is shared with the in-lesson panel and the coach knows the current step. First visit shows a greeting and four starter questions. The in-lesson panel has a full-screen button that opens this page.

## Coach chat (every step)
The chat panel sits beside the lesson from the introduction onward (desktop). **On phones** (below 1024 px) the coach is a bottom sheet: a bar pinned to the bottom of every lesson screen ("Ask <coach> · Talk, type or share a photo", with a "New" badge for unseen replies) opens a sheet over the lesson (90 % of the visible height, lesson still visible above it). Close it with the chevron, a tap outside or Escape; the page underneath does not scroll while it is open. The sheet follows the visible viewport so the message box stays above the on-screen keyboard. The sheet stays mounted when closed, so a live call, a recording or a half-typed message survive closing it; during a call the bar turns green ("On a call with <coach> · Tap to open the call"). Each step's main action ("Lock in my decision", "Watch the safer response", "Continue to summary", "Finish lesson") is pinned just above the bar; secondary actions (Watch again, Watch the safer response again) become icon-only next to it. In the sheet the long AI/privacy notice is folded behind "Privacy details". The lesson header on phones is one line (title plus icon-only Restart and Exit). One composer: share photo, type, "Talk live" (always labelled) or tap the mic to record a voice message. Photos are accepted in any common format (iPhone HEIC, JPEG, PNG, WebP, AVIF, GIF, BMP, TIFF, EXIF-rotated, transparent) and chosen, pasted or dropped; they are converted to JPEG on the device (HEIC decoder loaded only when needed), re-encoded on the server and never stored. After a photo is shared the coach keeps it in view for up to 8 follow-up questions (typed, recorded or spoken) until the student taps Done; PDFs, videos and RAW files get a clear refusal. A photo can also be shared during a live call (Show photo on the call card). Voice is transcribed and discarded. When the AI is not configured the composer is shown disabled with an explanation.

## Live voice call
"Talk live" (next to the microphone) starts a real-time spoken conversation after the student taps it; the browser asks for the microphone then, never earlier. A live card replaces the message box: the top row shows the coach and its state (Connecting → Your turn / Hearing you / Coach thinking / Coach speaking, with a voice indicator) and the time left (5 minutes); a second row of three equal, labelled buttons (Photo, Mute/Unmute, End call) always fits, even on a 320 px phone. Recording a voice message uses the same two-row card (Cancel / Send). In the idle composer the live-call button is outlined green and the record button is the solid gold one. The student can interrupt the coach at any time. Each turn appears in the conversation while it is spoken: the student's words once transcribed, the coach's words as live captions revealed at speaking pace; when a turn finishes it is saved in spoken order. A reply the student interrupts, or that is cut off by hanging up, is kept only as far as it was heard and ends with "…". The call ends on End call, timer expiry, leaving the page or a lost connection (microphone and connection are released each time). If live voice is unavailable, blocked or fails, the student is told why and can use tap-to-talk or typing. A mid-call lesson step change updates the coach's context.

## Create your own coach
The coach button in the panel header (or "Create your own coach" on the coach page) opens a dialog: choose a picture (any image format), name the coach (up to 40 characters), choose a **male** (`cedar`) or **female** (`marin`) voice with a play-sample button, tick the consent checkbox and save. The picture is cropped to 512 px and stored for this student only (shown in the panel, the coach page and the lesson introduction); it is never sent to an AI provider. The name and voice drive text replies, spoken replies and live calls. "Use the academy coach" deletes the picture and restores the academy coach. The button is disabled during a live call. This is separate from the paused LiveAvatar flow: no animation or lip sync.

## Coach panel states
Ready · Listening (with timer, 60 s max) · Thinking · Speaking · Needs attention (with Retry) · Microphone blocked (instructions + typing fallback + retry mic) · Microphone unavailable (typing) · Coach offline (not configured).

## Recovery
Refresh resumes the saved step. Offline banner and automatic refetch on reconnect. Expired session → "Sign in again" (or relaunch from course). Not enrolled / enrollment check unavailable → explanation and next action. Media load failure → Retry inside the player.
