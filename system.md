# **LEARN II DRIVE — Technical System Design**

**Parent platform:** II LEARN ACADEMY\
**Architecture:** Modular monolith\
**Application type:** Full-stack web application\
**Technology:** Next.js + TypeScript\
**AI integration:** OpenAI Realtime API + WebRTC\
**Development scope:** Current MVP only

## **1. System design objectives**

The system should deliver a functional, maintainable AI-powered driving education platform while establishing a reusable foundation for II LEARN ACADEMY.

The architecture will prioritize:

- Natural two-way AI voice conversations.
- Realistic static photo-based AI coaching.
- Reusable educational scenarios.
- Context-aware educational conversations.
- Secure AI service integration.
- Low-latency audio communication.
- Controlled infrastructure and operational costs.
- Future extensibility without overengineering.

The entire application can be developed using TypeScript. No separate Python backend, custom AI model, or video processing infrastructure is required.

## **2. High-level system architecture**

**Student / Learner**

Desktop, tablet or mobile browser

## **Next.js Application**

LEARN II DRIVE

**Presentation layer**

Branded interface

AI coach interface

Scenario selection

Voice controls

**Application layer**

Scenario service

Coaching service

Session management

AI provider adapter

Input validation

Usage controls

**Data and configuration layer**

Educational content

Coach configuration

Session state

Environment settings

**OpenAI Realtime API**

External managed AI infrastructure

Speech understanding

AI reasoning

Voice generation

Conversation context

The browser connects directly to the AI provider for live audio. The Next.js backend controls session initialization and application business logic.

The application remains a single deployable codebase, with internally separated business modules.

## **3. Technology stack**

| Layer                | Technology                             |
| -------------------- | -------------------------------------- |
| Full-stack framework | Next.js App Router                     |
| Language             | TypeScript — strict mode               |
| Runtime              | Node.js                                |
| Frontend             | React                                  |
| Styling              | Tailwind CSS                           |
| Component library    | shadcn/ui                              |
| Backend APIs         | Next.js Route Handlers                 |
| Validation           | Zod                                    |
| Real-time AI         | OpenAI Realtime API                    |
| Audio transport      | WebRTC                                 |
| Microphone           | Browser MediaDevices API               |
| Client state         | React hooks                            |
| Server state         | TanStack Query, where necessary        |
| Educational content  | Typed TypeScript or JSON configuration |
| Persistent database  | PostgreSQL + Prisma, only if required  |
| Unit testing         | Vitest                                 |
| End-to-end testing   | Playwright                             |
| Version control      | GitHub private repository              |
| Hosting              | Vercel or compatible Node.js hosting   |

## **4. Detailed communication architecture**

There are two separate communication channels in the application:

- **Control channel:** HTTPS requests between the browser and Next.js backend.
- **Media channel:** Direct WebRTC audio communication between the browser and OpenAI.

This separation is essential for achieving natural voice interaction without introducing an unnecessary audio streaming backend.

Application communication

Live audio

OpenAI supports both a unified WebRTC session initialization interface and ephemeral client credentials. For this MVP, I recommend starting with the **unified interface**, where Next.js exchanges the initial SDP and session configuration with OpenAI, without exposing the permanent API key to the browser.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developers.openai.com\&sz=32)

OpenAI API+1



## **5. Application user flow**

**Open LEARN II DRIVE**

Branded application entry point

**Select educational scenario**

Choose from approved driving topics

**Open AI coach**

Display realistic static coach photograph

**Start voice conversation**

Request microphone permission

**Initialize AI session**

Load scenario context and coaching instructions

**Interactive learning**

Natural two-way voice conversation

**End conversation**

Release microphone and connection resources

**Return to scenarios**

Continue learning another topic

Registration, onboarding, subscriptions, student dashboards and progress tracking are intentionally not added to this flow because their contractual inclusion remains unverified.

## **6. Low-level architecture**

### **6.1 Domain modules**

| Module    | Responsibility                                            |
| --------- | --------------------------------------------------------- |
| Academy   | Parent platform identity and configuration                |
| Education | Educational module definitions                            |
| Scenarios | Approved curriculum and scenario retrieval                |
| Coach     | Coach identity, instructions and presentation             |
| Voice     | WebRTC connection and microphone management               |
| Session   | Conversation lifecycle and state                          |
| AI        | External AI provider communication                        |
| Security  | Request validation, access restrictions and rate limiting |
| Shared    | Reusable components, types and utilities                  |

### **6.2 Module dependency diagram**

\#chatgpt-mermaid-\_r_9k7\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_9k7\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_9k7\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_9k7\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_9k7\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_9k7\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_9k7\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_9k7\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_9k7\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_9k7\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9k7\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9k7\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_9k7\_ p{margin:0;}#chatgpt-mermaid-\_r_9k7\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_9k7\_ .label text,#chatgpt-mermaid-\_r_9k7\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ .node rect,#chatgpt-mermaid-\_r_9k7\_ .node circle,#chatgpt-mermaid-\_r_9k7\_ .node ellipse,#chatgpt-mermaid-\_r_9k7\_ .node polygon,#chatgpt-mermaid-\_r_9k7\_ .node path{fill:rgb(19, 33, 54);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ .rough-node .label text,#chatgpt-mermaid-\_r_9k7\_ .node .label text,#chatgpt-mermaid-\_r_9k7\_ .image-shape .label,#chatgpt-mermaid-\_r_9k7\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_9k7\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ .rough-node .label,#chatgpt-mermaid-\_r_9k7\_ .node .label,#chatgpt-mermaid-\_r_9k7\_ .image-shape .label,#chatgpt-mermaid-\_r_9k7\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_9k7\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_9k7\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9k7\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9k7\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_9k7\_ .edgeLabel{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_9k7\_ .edgeLabel p{background-color:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_9k7\_ .edgeLabel rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_9k7\_ .labelBkg{background-color:rgba(14, 14, 14, 0.5);}#chatgpt-mermaid-\_r_9k7\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_9k7\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9k7\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_9k7\_ .icon-shape,#chatgpt-mermaid-\_r_9k7\_ .image-shape{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_9k7\_ .icon-shape p,#chatgpt-mermaid-\_r_9k7\_ .image-shape p{background-color:rgb(14, 14, 14);padding:2px;}#chatgpt-mermaid-\_r_9k7\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_9k7\_ .image-shape .label rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_9k7\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_9k7\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_9k7\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_9k7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_9k7\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_9k7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_9k7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9k7\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_9k7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9k7\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_9k7\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_9k7\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_9k7\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_9k7\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ .node rect,#chatgpt-mermaid-\_r_9k7\_ .node circle,#chatgpt-mermaid-\_r_9k7\_ .node ellipse,#chatgpt-mermaid-\_r_9k7\_ .node polygon,#chatgpt-mermaid-\_r_9k7\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_9k7\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_9k7\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_9k7\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_9k7\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9k7\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Application UIScenario ModuleCoach ModuleVoice ModuleSession APICoaching ServiceSecurity ValidationCoach ConfigurationAI Provider AdapterEducational ContentOpenAI Realtime APIDirect WebRTC audio

The AI provider adapter should isolate provider-specific implementation details. The scenario module should not directly depend on OpenAI.

## **7. Recommended project folder structure**

```
learn-ii-drive/
├── public/
│   ├── branding/
│   └── coaches/
│
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── globals.css
│   │   │
│   │   ├── learn/
│   │   │   ├── page.tsx
│   │   │   └── [scenarioId]/
│   │   │       ├── page.tsx
│   │   │       ├── loading.tsx
│   │   │       └── error.tsx
│   │   │
│   │   └── api/
│   │       └── realtime/
│   │           └── session/
│   │               └── route.ts
│   │
│   ├── components/
│   │   ├── ui/
│   │   └── layout/
│   │
│   ├── features/
│   │   ├── academy/
│   │   ├── education/
│   │   ├── scenarios/
│   │   │   ├── components/
│   │   │   ├── scenario.schema.ts
│   │   │   └── scenario.types.ts
│   │   │
│   │   ├── coach/
│   │   │   ├── components/
│   │   │   │   ├── coach-interface.tsx
│   │   │   │   ├── coach-photo.tsx
│   │   │   │   ├── coach-status.tsx
│   │   │   │   └── coach-controls.tsx
│   │   │   └── coach.types.ts
│   │   │
│   │   └── voice/
│   │       ├── hooks/
│   │       │   └── use-voice-session.ts
│   │       ├── services/
│   │       │   ├── microphone.ts
│   │       │   └── webrtc.ts
│   │       ├── voice.reducer.ts
│   │       └── voice.types.ts
│   │
│   ├── server/
│   │   ├── ai/
│   │   │   ├── provider.ts
│   │   │   └── openai-realtime.ts
│   │   ├── services/
│   │   │   ├── coaching.service.ts
│   │   │   ├── scenario.service.ts
│   │   │   └── session.service.ts
│   │   └── security/
│   │
│   ├── content/
│   │   ├── modules/
│   │   │   └── learn-ii-drive/
│   │   │       ├── module.ts
│   │   │       └── scenarios/
│   │   └── coaches/
│   │
│   ├── config/
│   ├── lib/
│   └── types/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── .github/
│   └── workflows/
│       └── ci.yml
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

This is a proposed target structure. Create files incrementally rather than generating empty services and folders prematurely.

## **8. Data architecture**

### **8.1 Database decision**

For the currently confirmed MVP, I would **not introduce PostgreSQL immediately**.

The application primarily requires structured educational content and temporary voice session state. Both can be handled without a persistent database.

| Data                           | Recommended storage                        |
| ------------------------------ | ------------------------------------------ |
| Brand configuration            | TypeScript configuration                   |
| Educational modules            | Structured TypeScript or JSON              |
| Educational scenarios          | Structured TypeScript or JSON              |
| Coach photograph               | Static application assets                  |
| Coaching instructions          | Server-side configuration                  |
| Active conversation            | Runtime session state                      |
| Audio recordings               | Not stored                                 |
| Permanent conversation history | Not stored                                 |
| API usage                      | Provider dashboard and operational metrics |

If student accounts, persistent progress or session history are confirmed as original requirements, introduce Prisma and PostgreSQL at that stage.

### **8.2 Logical data model**

#### **Academy**

id: string

name: string

brand: BrandConfig

1 ── N

#### **EducationalModule**

id: string

academyId: string

slug: string

name: string

description: string

coachId: string

1 ── N

#### **EducationalScenario**

id: string

moduleId: string

title: string

learningObjectives: string[]

referenceContent: string

coachingInstructions: string

1 ── N (runtime)

#### **ConversationSession**

id: string

scenarioId: string

coachId: string

status: SessionStatus

startedAt: timestamp

endedAt: timestamp | null

Logical entities, not a requirement to create database tables.

### **8.3 Core TypeScript contracts**

```
export interface EducationalModule {
  id: string;
  slug: string;
  name: string;
  description: string;
  coachId: string;
}

export interface EducationalScenario {
  id: string;
  moduleId: string;
  title: string;
  description: string;
  learningObjectives: string[];
  referenceContent: string;
  coachingInstructions: string;
}

export interface CoachConfig {
  id: string;
  name: string;
  imageUrl: string;
  voice: string;
  instructions: string;
}

export type SessionStatus =
  | "idle"
  | "requesting-permission"
  | "connecting"
  | "connected"
  | "disconnecting"
  | "ended"
  | "error";
```

These are application-level domain contracts. Provider-specific event and session types should follow the selected API version rather than being manually guessed.

## **9. API design**

The MVP does not require dozens of REST endpoints. Next.js Server Components can retrieve educational content directly from server-side services.

| Method | Proposed endpoint       | Purpose                              |
| ------ | ----------------------- | ------------------------------------ |
| POST   | `/api/realtime/session` | Initialize a WebRTC session securely |

Additional endpoints should only be introduced when actual functionality requires them.

Next.js recommends accessing data sources directly from Server Components rather than adding unnecessary internal HTTP calls through Route Handlers.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://nextjs.org\&sz=32)

Next.js+1



### **Session initialization contract**

Request:

```
{
  "scenarioId": "approved-scenario-id",
  "sdp": "browser-generated-sdp-offer"
}
```

Response:

```
{
  "sessionId": "application-session-id",
  "sdp": "provider-generated-sdp-answer"
}
```

Proposed server responsibilities:

- Validate request size and shape.
- Check access permission and rate limits.
- Resolve the requested scenario from approved server-side content.
- Construct the coaching instructions.
- Apply approved AI model and voice settings.
- Initialize the external AI session.
- Return the SDP answer without exposing credentials.
- Handle upstream errors safely.

### **Standard error response**

```
{
  "error": {
    "code": "SESSION_INITIALIZATION_FAILED",
    "message": "Unable to start the voice session."
  }
}
```

| HTTP status | Meaning                                |
| ----------- | -------------------------------------- |
| 400         | Invalid request                        |
| 401         | Authentication required, if applicable |
| 403         | Access denied                          |
| 404         | Scenario not found                     |
| 429         | Session or rate limit exceeded         |
| 502         | AI provider failure                    |
| 503         | Service temporarily unavailable        |

These routes and contracts are proposed designs, not existing application APIs.

## **10. AI voice session sequence**

OpenAI RealtimeScenario ServiceNext.js BackendWebRTC ClientBrowser UIOpenAI RealtimeScenario ServiceNext.js BackendWebRTC ClientBrowser UI#chatgpt-mermaid-\_r_9lc\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_9lc\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_9lc\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_9lc\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_9lc\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9lc\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_9lc\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_9lc\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_9lc\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_9lc\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_9lc\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_9lc\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9lc\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9lc\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_9lc\_ p{margin:0;}#chatgpt-mermaid-\_r_9lc\_ .actor{stroke:rgb(31, 78, 148);fill:rgb(19, 33, 54);stroke-width:1;}#chatgpt-mermaid-\_r_9lc\_ rect.actor.outer-path[data-look="neo"]{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9lc\_ rect.note[data-look="neo"]{stroke:rgb(58, 132, 63);fill:rgb(48, 48, 48);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9lc\_ text.actor>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_9lc\_ .actor-line{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9lc\_ .innerArc{stroke-width:1.5;stroke-dasharray:none;}#chatgpt-mermaid-\_r_9lc\_ .messageLine0{stroke-width:1.5;stroke-dasharray:none;stroke:rgb(159, 159, 159);}#chatgpt-mermaid-\_r_9lc\_ .messageLine1{stroke-width:1.5;stroke-dasharray:2,2;stroke:rgb(159, 159, 159);}#chatgpt-mermaid-\_r_9lc\_ [id$="-arrowhead"] path{fill:rgb(159, 159, 159);stroke:rgb(159, 159, 159);}#chatgpt-mermaid-\_r_9lc\_ .sequenceNumber{fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_9lc\_ [id$="-sequencenumber"]{fill:rgb(159, 159, 159);}#chatgpt-mermaid-\_r_9lc\_ [id$="-crosshead"] path{fill:rgb(159, 159, 159);stroke:rgb(159, 159, 159);}#chatgpt-mermaid-\_r_9lc\_ .messageText{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_9lc\_ .labelBox{stroke:rgba(255, 255, 255, 0.15);fill:rgb(14, 14, 14);filter:none;}#chatgpt-mermaid-\_r_9lc\_ .labelText,#chatgpt-mermaid-\_r_9lc\_ .labelText>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_9lc\_ .loopText,#chatgpt-mermaid-\_r_9lc\_ .loopText>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_9lc\_ .sectionTitle,#chatgpt-mermaid-\_r_9lc\_ .sectionTitle>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_9lc\_ .loopLine{stroke-width:2px;stroke-dasharray:2,2;stroke:rgba(255, 255, 255, 0.15);fill:rgba(255, 255, 255, 0.15);}#chatgpt-mermaid-\_r_9lc\_ .note{stroke:rgb(58, 132, 63);fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_9lc\_ .noteText,#chatgpt-mermaid-\_r_9lc\_ .noteText>tspan{fill:rgb(237, 237, 237);stroke:none;font-weight:normal;}#chatgpt-mermaid-\_r_9lc\_ .activation0{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-\_r_9lc\_ .activation1{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-\_r_9lc\_ .activation2{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-\_r_9lc\_ .actorPopupMenu{position:absolute;}#chatgpt-mermaid-\_r_9lc\_ .actorPopupMenuPanel{position:absolute;fill:rgb(19, 33, 54);box-shadow:0px 8px 16px 0px rgba(0,0,0,0.2);filter:drop-shadow(3px 5px 2px rgb(0 0 0 / 0.4));}#chatgpt-mermaid-\_r_9lc\_ .actor-man circle,#chatgpt-mermaid-\_r_9lc\_ line{fill:rgb(19, 33, 54);stroke-width:2px;}#chatgpt-mermaid-\_r_9lc\_ g rect.rect{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_9lc\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_9lc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_9lc\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_9lc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_9lc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9lc\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_9lc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9lc\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}loop[Voice conversation]StudentSelect scenarioStart conversationRequest microphoneCreate SDP offerPOST scenarioId and SDPValidate access and requestLoad approved scenarioEducational contentBuild coaching instructionsInitialize realtime callSDP answerSession responseEstablish WebRTC connectionSpeakStream audioStream AI speechPlay responseEnd conversationDisconnectStop microphone tracksStudent

The backend initializes the session, while the browser and AI provider handle the continuous media transport.

## **11. Voice session state machine**

Connection lifecycle and conversation activity should be modeled separately to avoid conflicting states.

Select a state to inspect its responsibility.IdleThe coach interface is ready.

Permission

Connecting

Connected

Ended

Error / Recovery

Conversation activity can be represented independently:

```
type ConversationActivity =
  | "waiting"
  | "listening"
  | "processing"
  | "speaking";
```

This allows the interface to remain connected while displaying listening, speaking or processing states, without incorrectly creating new connections.

### **WebRTC resource management**

The voice module must handle microphone tracks, peer connections, remote audio, data channels, event listeners and cleanup when the component unmounts.

Use `useRef` for mutable WebRTC resources and a reducer for UI lifecycle state. Avoid storing peer connections in Zustand or React Query.

## **12. AI coaching and prompt architecture**

The AI coach should be configured dynamically using approved scenario data.

**Base educational instructions**

General teaching behavior and response boundaries

**Coach identity**

Approved personality, voice and communication style

**Educational module**

LEARN II DRIVE context

**Selected scenario**

Approved content and learning objectives

**Safety rules**

Accuracy, uncertainty and educational limitations

**Compiled AI Session Instructions**

Sent to the AI provider during initialization

### **Example coaching instructions**

ROLE\
You are the educational AI driving coach for LEARN II DRIVE.\
\
OBJECTIVE\
Help the student understand the selected driving topic using clear, conversational explanations.\
\
CONTEXT\
Use the approved educational module and scenario content provided by the application.\
\
TEACHING STYLE\
Be patient, professional and concise.\
Encourage the student to ask follow-up questions.\
Correct misunderstandings respectfully.\
\
BOUNDARIES\
Do not invent traffic laws.\
Acknowledge uncertainty when information is unavailable.\
Do not present educational coaching as a driving certification.\
Do not encourage interaction while the student is actively driving.\
\
CONVERSATION\
Maintain context within the active session.\
Keep spoken responses natural and easy to understand.

A vector database, RAG pipeline, AI agent orchestration framework and fine-tuned model are unnecessary for the currently identified MVP. Structured scenario content can be provided directly to the model, subject to its context limits.

Prompts are behavioral guidance, not a security or authorization boundary.

## **13. Frontend system design**

### **Proposed route structure**

| Route                 | Responsibility                 | Rendering                                    |
| --------------------- | ------------------------------ | -------------------------------------------- |
| `/`                   | Branded application entry      | Server Component                             |
| `/learn`              | Educational scenario selection | Server Component                             |
| `/learn/[scenarioId]` | AI coaching experience         | Server page with client-side voice interface |

### **Component hierarchy**

\#chatgpt-mermaid-\_r_9ma\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_9ma\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_9ma\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_9ma\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_9ma\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_9ma\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_9ma\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_9ma\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_9ma\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_9ma\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9ma\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9ma\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_9ma\_ p{margin:0;}#chatgpt-mermaid-\_r_9ma\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_9ma\_ .label text,#chatgpt-mermaid-\_r_9ma\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ .node rect,#chatgpt-mermaid-\_r_9ma\_ .node circle,#chatgpt-mermaid-\_r_9ma\_ .node ellipse,#chatgpt-mermaid-\_r_9ma\_ .node polygon,#chatgpt-mermaid-\_r_9ma\_ .node path{fill:rgb(19, 33, 54);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ .rough-node .label text,#chatgpt-mermaid-\_r_9ma\_ .node .label text,#chatgpt-mermaid-\_r_9ma\_ .image-shape .label,#chatgpt-mermaid-\_r_9ma\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_9ma\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ .rough-node .label,#chatgpt-mermaid-\_r_9ma\_ .node .label,#chatgpt-mermaid-\_r_9ma\_ .image-shape .label,#chatgpt-mermaid-\_r_9ma\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_9ma\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_9ma\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9ma\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9ma\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_9ma\_ .edgeLabel{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_9ma\_ .edgeLabel p{background-color:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_9ma\_ .edgeLabel rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_9ma\_ .labelBkg{background-color:rgba(14, 14, 14, 0.5);}#chatgpt-mermaid-\_r_9ma\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_9ma\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_9ma\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_9ma\_ .icon-shape,#chatgpt-mermaid-\_r_9ma\_ .image-shape{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_9ma\_ .icon-shape p,#chatgpt-mermaid-\_r_9ma\_ .image-shape p{background-color:rgb(14, 14, 14);padding:2px;}#chatgpt-mermaid-\_r_9ma\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_9ma\_ .image-shape .label rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_9ma\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_9ma\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_9ma\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_9ma\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_9ma\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_9ma\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_9ma\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9ma\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_9ma\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_9ma\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_9ma\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_9ma\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_9ma\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_9ma\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ .node rect,#chatgpt-mermaid-\_r_9ma\_ .node circle,#chatgpt-mermaid-\_r_9ma\_ .node ellipse,#chatgpt-mermaid-\_r_9ma\_ .node polygon,#chatgpt-mermaid-\_r_9ma\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_9ma\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_9ma\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_9ma\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_9ma\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_9ma\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Root LayoutApplication HeaderLearning PageScenario InformationCoach InterfaceCoach PhotoConnection StatusVoice Activity IndicatorVoice ControlsStart SessionMute MicrophoneEnd SessionSession Error State

### **Proposed AI coaching screen**

**II LEARN ACADEMY**

LEARN II DRIVE

Learning scenarios

## **Understanding stop signs**

**Your AI Driving Coach**

Ready to start

&#x20;Start conversation

Interactive UI wireframe only. The controls demonstrate interface states; no microphone or AI connection is active.

The final branding, coach photograph and visual design should follow client-approved assets.

## **14. Security architecture**

| Security concern           | Implementation                                                      |
| -------------------------- | ------------------------------------------------------------------- |
| API key exposure           | Store permanent credentials server-side                             |
| Unauthorized API usage     | Restrict session initialization                                     |
| Request abuse              | Server-side rate limiting                                           |
| Invalid scenario requests  | Zod validation and approved scenario lookup                         |
| Prompt injection           | Treat student input as untrusted                                    |
| XSS                        | Safe rendering and content security policy                          |
| CSRF                       | Origin and request validation for relevant endpoints                |
| Excessive session usage    | Provider-side controls and enforceable usage limits where available |
| Microphone privacy         | Request audio permission only                                       |
| Raw audio storage          | Do not persist by default                                           |
| Secret leakage through Git | Environment exclusions and secret scanning                          |
| Transport security         | HTTPS and secure WebRTC                                             |

### **Critical cost-control consideration**

A client-side session timer alone cannot enforce a billing limit because a modified browser client can bypass it.

For a restricted client demonstration, protect access and rate-limit session creation. Before exposing the application publicly, ensure adequate abuse prevention and evaluate enforceable session termination controls.

OpenAI also provides a server-side sideband connection for monitoring sessions and protecting sensitive tool execution. It can be introduced if required, but would add infrastructure complexity.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://developers.openai.com\&sz=32)

OpenAI API+1



## **15. Performance and scalability**

The architecture avoids building infrastructure for hypothetical demand.

| Component              | Scaling approach                  |
| ---------------------- | --------------------------------- |
| Static assets          | CDN delivery                      |
| Educational pages      | Static generation where suitable  |
| Session initialization | Stateless HTTP requests           |
| AI processing          | Managed AI provider               |
| Live audio             | Direct WebRTC connection          |
| Scenario content       | Lightweight server-side retrieval |
| Client state           | Local React state and refs        |

The main runtime bottlenecks will likely be external AI latency, provider rate limits, network quality and voice session costs—not computational performance inside Next.js.

### **Proposed performance targets**

| Metric                          | Initial engineering target                       |
| ------------------------------- | ------------------------------------------------ |
| AI session connection           | Within 5 seconds on a healthy connection         |
| AI spoken response start        | Preferably within 2 seconds after a student turn |
| Camera permission requests      | Zero                                             |
| Permanent API keys exposed      | Zero                                             |
| Audio retained by application   | Zero by default                                  |
| Browser audio processing server | None                                             |

These are development targets, not measured results or contractual SLA guarantees.

## **16. Deployment architecture**

**Private GitHub Repository**

Client-owned source code

**GitHub Actions CI**

Type checking · Lint · Tests · Build · Secret checks

**Preview**

Client demonstration and QA

**Production**

Approved live environment

**OpenAI Realtime API**

Client-owned API project and billing

### **Proposed environment variables**

```
# Server-side only
OPENAI_API_KEY=
OPENAI_REALTIME_MODEL=
OPENAI_REALTIME_VOICE=

# Public application configuration
NEXT_PUBLIC_APP_NAME="LEARN II DRIVE"
NEXT_PUBLIC_APP_URL=
```

These are proposed application configuration names. Only variables actually consumed by the implementation should be introduced.

Vercel or another compatible Next.js hosting provider should be sufficient for the unified WebRTC initialization approach. If persistent server-side WebSocket connections become necessary, a long-running Node.js deployment may be more suitable than serverless Route Handlers.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://nextjs.org\&sz=32)

Next.js+1



## **17. Testing architecture**

| Test category       | Coverage                                                |
| ------------------- | ------------------------------------------------------- |
| Unit tests          | Scenario validation, prompt generation, session reducer |
| Integration tests   | Session API, provider adapter, request validation       |
| Component tests     | Coach interface, microphone controls, error states      |
| End-to-end tests    | Scenario selection, session lifecycle                   |
| Manual AI tests     | Natural voice conversations and educational accuracy    |
| Compatibility tests | Chrome, Edge, Safari and supported mobile browsers      |
| Security tests      | Key exposure, invalid requests and usage restrictions   |
| Performance tests   | Session connection time and response latency            |

The automated test suite should mock the external AI provider wherever practical. Real AI API testing should be limited to controlled integration tests to avoid unnecessary operating expenses.

## **18. Development implementation order**

## **Engineering implementation checklist**

0/31

# **0%**

**Phase 1 — Foundation**

Initialize Next.js and strict TypeScript

Configure Tailwind and reusable UI

Configure environment validation

Set up private repository and CI

**Phase 2 — Critical AI prototype**

Implement microphone access

Implement WebRTC connection

Build secure session initialization endpoint

Validate natural two-way voice

Demonstrate a static photo-based AI coach

**Phase 3 — Educational architecture**

Define educational module contracts

Define scenario schema

Implement scenario retrieval

Build coaching instruction generator

Integrate approved scenario content

**Phase 4 — Application interface**

Apply approved branding

Implement scenario selection

Implement AI coach interface

Implement voice controls and activity states

Handle permission and connection errors

Ensure responsive and accessible design

**Phase 5 — Integration and security**

Integrate scenario-specific AI sessions

Implement access and usage restrictions

Implement session cleanup

Review secret management

Validate AI coaching behavior

**Phase 6 — QA and delivery**

Execute unit and integration tests

Complete browser compatibility testing

Verify production build

Deploy approved application

Conduct client demonstration

Prepare documentation and handover

&#x20;Copy implementation checklist

## **19. Architecture decision records**

| Decision | Selected approach           | Reason                                               |
| -------- | --------------------------- | ---------------------------------------------------- |
| ADR-001  | Full-stack Next.js          | Single application and deployment                    |
| ADR-002  | TypeScript throughout       | Consistent typing and maintainability                |
| ADR-003  | Modular monolith            | Appropriate for MVP complexity                       |
| ADR-004  | OpenAI Realtime             | Native voice conversation                            |
| ADR-005  | Direct WebRTC               | Low-latency audio without an application audio proxy |
| ADR-006  | Static coach photograph     | Matches current scope                                |
| ADR-007  | Structured scenario content | Reusability without a CMS                            |
| ADR-008  | Defer database              | No confirmed persistent data requirement             |
| ADR-009  | React local state           | Avoid unnecessary global state                       |
| ADR-010  | No permanent audio storage  | Privacy and reduced complexity                       |
| ADR-011  | Client-owned infrastructure | Ownership and billing transparency                   |
| ADR-012  | No custom AI training       | Unnecessary complexity                               |

## **20. Scope enforcement**

The following capabilities are intentionally absent from the system architecture and active implementation backlog.

| Excluded feature                | Implementation |
| ------------------------------- | -------------- |
| Animated AI avatar              | None           |
| Lip-synchronized animation      | None           |
| Live video conversations        | None           |
| Student camera access           | None           |
| Driving simulation              | None           |
| Realistic visual demonstrations | None           |
| Additional educational modules  | None           |
| Custom AI model training        | None           |
| Advanced performance assessment | Not authorized |
| Full LMS infrastructure         | Not authorized |

The reusable architecture will allow future features to be integrated, but no additional functionality will be implemented under the current scope merely to anticipate future requirements.

## **21. Final architecture summary**

# **LEARN II DRIVE**

Recommended MVP architecture

Frontend

**Next.js + React**

Backend

**Next.js + TypeScript**

AI engine

**OpenAI Realtime**

Voice transport

**WebRTC**

Styling

**Tailwind + shadcn/ui**

Content

**Typed configurations**

Database

**Deferred until required**

Deployment

**Single application**

# **1**

Codebase

# **1**

AI provider

# **0**

Python services

**My recommendation is to begin development with the AI voice prototype before building the complete application.** Once the microphone-to-AI-to-speaker workflow is validated, the remaining work is primarily conventional full-stack web development.

### **Technical references**

- [OpenAI Realtime WebRTC integration](https://developers.openai.com/api/docs/guides/voice-webrtc?utm_source=chatgpt.com)
- [OpenAI Realtime server-side controls](https://developers.openai.com/api/docs/guides/voice-server-controls?utm_source=chatgpt.com)
- [Next.js Backend for Frontend](https://nextjs.org/docs/app/guides/backend-for-frontend?utm_source=chatgpt.com)
- [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers?utm_source=chatgpt.com)
- [Next.js Production Checklist](https://nextjs.org/docs/app/guides/production-checklist?utm_source=chatgpt.com)

### **Remaining assumptions and limitations**

- The web application delivery format is now established by your instruction.
- Database persistence, authentication, admin dashboards and other unverified features are not included.
- The original contractual feature list has not been fully independently verified.
- The exact AI model, voice, hosting provider, usage limits and operational budget remain subject to validation and client approval.
- The proposed routes, types, folder structure and architecture are design decisions, not existing implementations.
- No code has been implemented, built or tested yet.

This system design is intended to serve as the engineering blueprint for the current MVP without expanding the agreed scope of work.