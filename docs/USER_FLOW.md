# LEARN II DRIVE — User flow and interaction specification

## Scope
This is a proposed screen flow for the agreed MVP. The client's four named primary screens are Welcome, Coach Creation, Interactive Learning and Performance Summary. Authentication, dashboard, introduction and history are lightweight supporting views as needed, not promises of separate routes or a custom LMS. See [scope](PROJECT_SCOPE.md) for phase boundaries and [visual direction](DESIGN_SYSTEM.md).

## Journey
```mermaid
flowchart TD
    A[Welcome] --> B[Agreed student access or demo entry]
    B --> C{Coach ready?}
    C -->|No| D[Photo, consent, name, voice]
    D --> E[Provider creation and preview]
    E -->|Success| F[Available learning scenario]
    E -->|Error or unsupported| D
    C -->|Yes| F
    F --> G[Scenario introduction and microphone permission]
    G --> H[Live voice practice with approved scene media]
    H --> I[Evaluate response against approved criteria]
    I -->|Clarify or retry| H
    I -->|Next predefined scene| H
    I -->|Complete| J[Performance summary]
    J --> K[Return to learning or practice again]
    K --> F
```

Phase 1 may use a controlled demo entry rather than completing every production enrollment flow. Final authentication and enrollment mechanism is unresolved; reuse the existing system if present. Do not bypass access isolation for real students.

## Screen and behavior specification

### 1. Welcome and access
- Preserve approved brand logos and exact welcome copy in [Design system](DESIGN_SYSTEM.md).
- Primary CTA starts coach setup or takes the returning student to the relevant existing view.
- Use the agreed authentication/enrollment workflow when integrated. Handle unauthorized, unavailable enrollment and loading states; do not invent SSO endpoints.

### 2. Coach creation and preview
- Select an authorized image from the device; show local preview and clear change/remove action. A file picker must work on mobile and desktop. Supported file types and size limits come from actual validation, not the mockup.
- Ask for photo authorization and consent before submission to any external service. Consent starts unchecked. Explain permitted use, privacy and deletion based on approved policy; do not invent legal copy.
- Enter coach name and choose a supported male/female voice. Use actual provider voice IDs after discovery; optionally preview a voice if supported.
- Submit once; show processing, error/retry, or ready based on real provider state. Do not fake processing durations. Persist only necessary provider references and consent information with ownership checks.
- Verify creation from a newly uploaded authorized photo, not merely selecting a stock avatar. If exact live animation is unsupported, report the limitation and stop before substituting. Client-approved fallback may use the authorized portrait plus live voice.
- Ready view can show the coach preview and a simple introduction. It need not be a standalone route.

### 3. Learning dashboard and scenario introduction
- Show coach identity, available agreed scenarios and basic progress if available. No gamification, leaderboards, broad course marketplace or advanced analytics.
- Show the selected scenario title, approved visual, description, learning objectives and start action.
- Flagship: **ROAD RAGE: The Decision That Changes Everything**. Client's tagline: “One moment. One decision. A lifetime of consequences.”
- Do not imply the student is driving a simulated vehicle. Present predefined road scenes and educational decisions.

### 4. Interactive Practice Lab
- On start, establish an authorized live session and request microphone permission from a user action. Show current connection and interaction status.
- Road scene and coach appear side by side on desktop; stack on mobile. Scene title, current index, progress, guidance and prominent microphone controls should be visible and understandable.
- Present the current approved scene image or short licensed clip and the coach's contextual prompt. Use actual audio/video state from the provider. A static image is not a live video feed.
- Student speaks naturally; coach understands the response in scenario context, asks clarification when unclear, explains why decisions are safe or unsafe using approved educational materials, and offers relevant follow-up or configured retry.
- Use existing supported controls for pause, replay and continue where appropriate. Do not create fake buttons or promise capabilities unsupported by the SDK. Provide a clear exit action and terminate microphone/provider resources.
- Advance only after validated scenario progression rules permit it. Fixed scene order with bounded clarification/retry is sufficient; no fully autonomous branching engine.
- If connection expires or is interrupted, show an actionable error/reconnect or exit state. Prevent multiple concurrent sessions or duplicated progression.

### 5. Road Rage content model
The supplied conversation describes a multi-scene road rage demonstration and the screenshots show different illustrative scene totals (three and four). Use the final approved script as the canonical sequence; do not derive the total from the images. The first two named scenes in references are “The pressure begins” and “Escalation.” Later content includes avoiding confrontation and reflection. Final scene labels, prompts, accepted answers, visual assets and scoring must come from approved instructional materials.

Scenario content should be separate from UI and provider prompts, using the existing content representation or a small validated structured file/data model. Proposed fields: scenario identifier, title, objectives, ordered scenes, media references, prompt, decision point, approved safe and unsafe responses, evaluation criteria, feedback instructions, optional follow-up and completion rule. Do not build a separate content authoring application merely for these fields.

The reference first-scene multiple choice example identifies remaining calm, increasing space ahead, and allowing the driver to pass when safe as the correct response. Use this as a supplied example, not a substitute for a full approved curriculum. Do not invent California driving laws. Never encourage graphic violence or reward unsafe decisions.

### 6. Performance summary
- Show completion, actual computed overall score if the rubric supports one, category scores, concise educational feedback and improvement recommendations.
- Reference categories: hazard recognition, safe decision-making, emotional control based on answers, and avoidance of confrontation.
- The client's illustrative 90% overall score with 100/90/80/90 categories is visual example data only. Never hard-code it into actual results.
- Use approved scoring weights or rules. If rubric or assessment unavailable, label the result pending/unavailable, rather than inventing a percentage. Emotional control is assessed only from expressed reasoning; no camera or biometric inference.
- Provide return-to-learning and practice-again actions if supported. Save the result once with ownership and retry safety.

### 7. Basic learning progress and management
- Show agreed completed activities and basic assessment results. Reuse LearnWorlds where supported and avoid duplicating student/course administration.
- The approved overall project includes LearnWorlds, Stripe, student management, testing, deployment and ownership transfer in Phase 2. Their exact access, payment and enrollment behavior must be validated against the client's accounts.

## Proposed TypeScript UI state example
Illustrative only; inspect existing session types first. Keep provider-specific events in an adapter and map real events to UI states. This does not implement audio, video or networking.

```ts
export type CoachConnectionState =
  | { status: 'disconnected' }
  | { status: 'connecting' }
  | { status: 'ready' }
  | { status: 'listening' }
  | { status: 'processing' }
  | { status: 'speaking' }
  | { status: 'error'; message: string; retryable: boolean };

export const coachStatusLabels = {
  disconnected: 'Coach disconnected',
  connecting: 'Connecting to your coach…',
  ready: 'Ready to listen',
  listening: 'Listening…',
  processing: 'Preparing a response…',
  speaking: 'Coach is speaking',
  error: 'Connection issue',
} satisfies Record<CoachConnectionState['status'], string>;
```

## Required state coverage
| Area | States |
|---|---|
| Access | loading, authorized, unauthorized, enrollment issue |
| Upload | empty, preview, invalid file, consent missing, submitting, failed |
| Avatar | not created, processing, ready, rejected/failed, unsupported |
| Voice | disconnected, connecting, ready, listening, processing, speaking, permission denied, expired/error |
| Scenario | not started, active, clarification/retry, complete, interrupted |
| Assessment | calculating, available, unavailable/error; no fictional score |
| History | loading, empty, populated, error |

## Accessibility and completion checks
Real microphone and provider connection must be verified before marking voice flow complete. Controls have accessible labels, focus visibility and state text; educational media has meaningful descriptions; progress is textual as well as visual. Handle errors without blocking exit. Check that students cannot access other students' coach, consent, media or assessment records.
