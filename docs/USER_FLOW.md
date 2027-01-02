# LEARN II DRIVE — User flow

Follows the December 9, 2026 *Complete Feature Flow* brief. Methodology: **See it. Learn it. Experience it. Practice it. Master it.**

```mermaid
flowchart TD
    LW[LearnWorlds course] -->|signed launch link| L[/launch/]
    S[Sign in /login] -->|driver| H[/learn — My progress/]
    S -->|admin| A[/dashboard — Results/]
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
| `LESSON_INTRODUCTION` | Watch | **The coach's welcome line first** (by first name when known; spoken automatically after the student's first tap, Listen on demand) with a "Make it yours" button for the student's own coach, then title, introduction, objectives, the five steps (one line each on phones), how to talk to the coach, Start lesson |
| `SCENARIO_PLAYING` | Watch | Captioned storyboard/video with play/pause/restart; pauses at the decision point. |
| `AWAITING_STUDENT_DECISION` | Decide | Coach line "This is the moment…". The trigger is the caption on the picture; two cards (what's happening, how you feel); four choices, Lock in, Watch again. Coach can help think it through without picking. |
| `CONSEQUENCE_EXPLANATION`, `AI_COACH_CONVERSATION` | Understand | Safer/Risky badge, headline, a three-beat "what could happen next" sequence for risky choices (same player as the scenario), the approved explanation **immediately**, replaced by the coach's personalized one ("<coach> is putting this in your words…", then spoken automatically) when it arrives, the safer response, and "See the full breakdown" (consequences, risks, escalation) folded away. The personalized explanation never blocks the step; if it fails the approved text stays with a "Get a personalized explanation" button. Sending the first coach message does not change the step: the page stays where it is, the stage is not remounted and a spoken reply is not cut off. In the chat panel the coach's explanation is shown as a short pointer (it is already in full beside the decision); its Listen button still plays it. |
| `SAFER_REPLAY_PLAYING` | Practice | Coach line (different after a risky or a safer first choice), safer-response replay, your decision vs safer response (one card when the student already chose the safer response), key difference, behaviours; the button reads "Your turn to practice" |
| `PRACTICE_CHECK` | Practice | Two questions, derived from what the server stored so a refresh returns to the right one. **Round 1 "Your turn"** (skipped when the first decision was already the safer response): the same situation and the same options in a different order. **Round 2 "A harder version"**: the SUV follows the student over and flashes its lights, with three new options. A safer answer in round 1 opens round 2 ("Try a harder version"); a safer answer in round 2 ends practice. The coach says a line for each round and a different one after a wrong try.  "Check my answer" shows the lesson's own wording for the chosen response — green "That's the safer response", or "Not quite" with what could happen and the safer response, with Try again / Continue anyway. The student can try as many times as they like (12 per attempt) and must try at least once before Continue to summary; "Skip to summary" appears after the first try. Nothing is scored against the student and no AI is involved in the feedback. |
| `LEARNING_SUMMARY` | Master | **"Your plan for next time"** first: one sentence in the student's own words (3–400 characters, optional), which the coach answers in two or three spoken sentences against the approved safer response (never a grade; a failed reply keeps the plan and offers Ask again; the plan can be changed). Then the recap: situation, first decision, learning outcome, practice result ("Safer on try 2 · harder version: safer on the first try"), safer alternative, a "What this shows" line, "Remember in real traffic" behaviours, key takeaway, Finish lesson |
| `COMPLETED` | Master ✓ | Confirmation, key takeaway, **lesson at a glance** (first instinct, practice result, number of coach questions, one sentence of reflection), honest course-sync status with Retry, Return to course, Practice a different decision, "Still unsure? Ask <coach>" |

The reflection is chosen by fixed rules from the first decision and the practice tries (`recap.ts`): transferred (safer in the harder version), steady (safer both times), wavered (safer first, another in practice, then safer), improved (risky first, safer in practice), needs practice (never safer in practice), not practiced. It is not a score or a certification of driving competence.

## Navigation
Drivers see **My progress** (`/learn`) and **AI Coach** (`/learn/coach`); admins see **Results** (`/dashboard`) and **Lesson**. The current page is highlighted. Sign out appears only when login is enabled. Everyone signs in on the same page and lands on their own one.

## My progress (`/learn`, drivers)
- **Lesson:** not started, in progress or completed, with one button.
- **My coach:** picture, name, voice, and buttons to use their own photo or a ready-made coach and to talk to the coach. The "Coach speaks automatically" switch is saved to the account.
- **My results:** first choice, practice, harder version, their plan and earlier attempts.

## Results (`/dashboard`, admins)
Totals (drivers, started, completed, safer choice first time) and one row per driver; a row opens to show each attempt. Drivers who haven't started are listed. Opening a lesson without deciding is not an attempt. Conversations, written plans and coach photos are never shown. Quiz results stay in LearnWorlds.

## Dedicated coach page (`/learn/coach`)
Full-height conversation with the same voice / text / photo composer. Desktop sidebar: coach profile, what the coach can do, and "Where you are" (current lesson step + Continue/Start/Practice again). Phones: one slim strip with the coach and a lesson button, so the message box stays on screen. It continues the student's latest lesson attempt, so the conversation is shared with the in-lesson panel and the coach knows the current step. First visit shows a greeting and four starter questions. The in-lesson panel has a full-screen button that opens this page.

## Coach lines and voice
At each step the coach shows one **scripted, approved line** above the lesson (`cues.ts`, text in the scenario's `coachCues`). The same text is shown even when the AI is off. It is spoken automatically once the student has tapped something on the page (browsers do not allow sound before that), never during a live call, and a link under the line turns automatic voice off for the student's account. "Listen" plays it on demand. The browser asks for a line by id and the server speaks only that line's approved lesson text, so the browser cannot ask for arbitrary text to be voiced. Audio plays as it arrives, scripted lines are cached, and the next likely line is fetched while the student reads, so voice starts at once. On the first screen the Listen button gently pulses (not with reduced motion) because browsers need a tap before sound. The AI coach is told which line was just said and does not repeat it.

## Coach chat (every step)
The chat panel sits beside the lesson from the introduction onward (desktop). **On phones** (below 1024 px) the coach is a bottom sheet: a bar pinned to the bottom of every lesson screen ("Ask <coach> · Talk, type or share a photo", with a "New" badge for unseen replies) opens a sheet over the lesson (90 % of the visible height, lesson still visible above it). Close it with the chevron, a tap outside or Escape; the page underneath does not scroll while it is open. The sheet follows the visible viewport so the message box stays above the on-screen keyboard. The sheet stays mounted when closed, so a live call, a recording or a half-typed message survive closing it; during a call the bar turns green ("On a call with <coach> · Tap to open the call"). Each step's main action ("Lock in my decision", "Watch the safer response", "Continue to summary", "Finish lesson") is pinned just above the bar; secondary actions (Watch again, Watch the safer response again) become icon-only next to it. In the sheet the long AI/privacy notice is folded behind "Privacy details". The lesson header on phones is one line (title plus icon-only Restart and Exit). One composer: share photo, type, "Talk live" (always labelled) or tap the mic to record a voice message. Photos are accepted in any common format (iPhone HEIC, JPEG, PNG, WebP, AVIF, GIF, BMP, TIFF, EXIF-rotated, transparent) and chosen, pasted or dropped; they are converted to JPEG on the device (HEIC decoder loaded only when needed), re-encoded on the server and never stored. After a photo is shared the coach keeps it in view for up to 8 follow-up questions (typed, recorded or spoken) until the student taps Done; PDFs, videos and RAW files get a clear refusal. A photo can also be shared during a live call (Show photo on the call card). Voice is transcribed and discarded. When the AI is not configured the composer is shown disabled with an explanation.

## Speed and feedback
- Steps respond at once: the next screen (or the practice feedback, or the approved consequence after a decision) shows immediately and the server confirms it a moment later; if the connection fails the screen goes back to the last confirmed step and says so. Buttons never wait on the network; a spinner appears only if the server takes longer than about 0.4 s.
- Scenario moments move on when the student taps (or clicks, or presses Space); a "Tap to continue" hint shows on the first moment. Without a tap each moment stays up for a reading time based on its caption (2.5–6 s). Skip stays hidden on the first watch.
- A question to the coach appears in the chat the moment it is sent (a spoken one shows "Transcribing…"), and the reply appears word by word.
- The lesson page shows a skeleton immediately while the saved attempt loads.

## Live voice call
"Start video call with [coach]" above the message box ("Start voice call" when the coach has no video) starts a real-time spoken conversation after the student taps it; the browser asks for the microphone then, never earlier. A live card replaces the message box: the top row shows the coach and its state (Connecting → Your turn / Hearing you / Coach thinking / Coach speaking, with a voice indicator) and the time left (10 minutes, with a warning in the last one); a second row of three equal, labelled buttons (Photo, Mute/Unmute, End call) always fits, even on a 320 px phone. Recording a voice message uses the same two-row card (Cancel / Send). In the idle composer the live-call button is outlined green and the record button is the solid gold one. The student can interrupt the coach at any time. Each turn appears in the conversation while it is spoken: the student's words once transcribed, the coach's words as live captions revealed at speaking pace; when a turn finishes it is saved in spoken order. A reply the student interrupts, or that is cut off by hanging up, is kept only as far as it was heard and ends with "…". The call ends on End call, timer expiry, leaving the page or a lost connection (microphone and connection are released each time). If live voice is unavailable, blocked or fails, the student is told why and can use tap-to-talk or typing. The call opens with the student's first name (when known) and one question that fits the current step. A mid-call lesson change (deciding, a practice try, reaching the summary) updates the coach's context, and the coach reacts once out loud when nobody is speaking.

## Animated coach
When the coach can be animated, the call card shows it as live video whose lips follow the voice. The coach waits up to 8 seconds for the video before its first words. If the video is busy, fails or ends early, the card shows the still picture and one plain sentence ("... is talking by voice"), and the call carries on.

## Choose or create a coach
The coach button in the panel header (or "Create your own coach" on the coach page) opens a dialog with two choices. **Choose a coach**: six ready-made coaches. **Use my photo**: any image format, with a consent checkbox (18 or older, permission to use the photo, sent to Anam). Both then take a name (up to 40 characters) and a **male** (`cedar`) or **female** (`marin`) voice with a play-sample button.

A photo coach is saved at once and works by voice while it is animated in the background. The dialog and the coach page show the elapsed time, then that it is ready, or why it failed. The picture is shown only to its owner. "Use the academy coach" removes the coach and erases the photo at Anam. The button is disabled during a live call.

## Returning to the course
With a course link configured, the completion screen says the lesson is saved and asks the driver to go back and take the short quiz, which is what records completion in LearnWorlds.

## Coach panel states
Ready · Listening (with timer, 60 s max) · Thinking · Speaking · Needs attention (with Retry) · Microphone blocked (instructions + typing fallback + retry mic) · Microphone unavailable (typing) · Coach offline (not configured).

## Recovery
Refresh resumes the saved step. Offline banner and automatic refetch on reconnect. Expired session → "Sign in again" (or relaunch from course). Not enrolled / enrollment check unavailable → explanation and next action. Media load failure → Retry inside the player.
