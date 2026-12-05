# LEARN II DRIVE — Implementation plan and status

Prepared 2026-12-05. This is a proposed plan, not a repository audit or completed work report. No application repository, dependency manifest, schema, deployment environment or test output was supplied with this documentation package. Developer reports having begun work, but individual feature status is unverified.

## 1. Inspect and establish baseline
- Read AGENTS.md, scope, design and flow documents. Inspect actual files and existing code conventions; identify project package manager, routes, component library, theme, auth, data access, provider integration, test scripts, and deployment setup.
- Create a gap assessment with actual paths and symbols; mark each requirement verified implemented, partial, missing, blocked, or out of scope.
- Propose a minimal file-level change plan. Do not invent existing paths. For the initial planning task, wait for approval before application code edits.

## 2. Critical feasibility gate (before building a large UI around a provider)
| Check | Evidence required |
|---|---|
| Photo-to-live avatar | Create from a newly uploaded, authorized photo using the intended API and plan; confirm consent/verification requirements, processing time, creation charges and avatar limits |
| Live voice | Genuine two-way interaction with unexpected spoken questions; confirm supported platform voice selection and behavior |
| Avatar output | Demonstrate provider-supported personalized live facial animation/lip sync if available; verify exact image likeness workflow, not just stock avatar |
| Educational control | Inject approved scenario context, receive response, support clarification and capture necessary structured events |
| Browser behavior | Test target desktop and mobile browser microphone permissions, playback, latency and cleanup |
| Usage and limits | Confirm credits, per-minute fees, concurrent sessions, idle timeout and plan constraints |
| Privacy | Confirm consent process, data handling, deletion, storage and age-related considerations |

OpenAI and HeyGen LiveAvatar are candidate services, not confirmed installed or tested. Check current official documentation and account entitlements before coding. Evaluate an alternative provider only if necessary. No paid subscription or alternative experience without authorization. Static authorized photo plus live voice is a potential client-approved fallback, not an automatic substitute.

Official starting points (verify current documentation and actual account plan): [OpenAI API](https://platform.openai.com/docs/), [LiveAvatar](https://docs.liveavatar.com/), [LearnWorlds](https://www.learnworlds.com/), [Stripe](https://docs.stripe.com/).

## 3. Proposed architecture
```mermaid
flowchart TD
  U[Responsive student UI] --> A[Application auth and session orchestration]
  A --> C[Coach / provider adapter]
  A --> S[Predefined scenario controller]
  A --> R[Assessment and progress service]
  C --> P[Validated avatar and voice provider]
  S --> M[Approved content and media]
  R --> D[Application persistence]
  A --> D
  A -. Phase 2 .-> L[LearnWorlds]
  L -. agreed payment flow .-> T[Stripe]
  A -. direct payment only if agreed .-> T
```

Browser real-time media path depends on the selected provider SDK; it may connect directly to the provider with short-lived scoped credentials. Do not proxy large continuous audio/video through serverless handlers unless justified and supported. The application backend controls ownership, session lifecycle, scenario progress, persistence, and assessment validation. Use one suitable real-time voice pipeline, not overlapping paid voice systems without reason.

Prefer a modular monolith and existing infrastructure. Candidate stack: Next.js, TypeScript, Tailwind, shadcn/ui, PostgreSQL/Prisma, secure object storage; use actual repository choices where present. Redis/queues, vector databases and separate services are not defaults. No specific database schema is imposed; identify existing user, coach, consent, scenario, session, response, assessment and progress representations and extend only as required.

## 4. Delivery sequence
| Order | Work package | Phase | Status |
|---|---|---|---|
| 1 | Baseline repository inspection and gap analysis | 1 | Not verified |
| 2 | Provider feasibility, consent and authorized test photo | 1 | Not verified; access may block |
| 3 | Theme tokens, minimal reusable UI, welcome and coach setup | 1 | Not verified |
| 4 | Genuine voice session and coach presentation | 1 | Not verified; provider validation gate |
| 5 | One bounded defensive-driving practice scenario and feedback | 1 | Not verified; approved content needed |
| 6 | Basic demonstration performance summary and demo QA | 1 | Not verified; rubric/approval needed |
| 7 | Client demonstration and written review/approval | 1 | Pending confirmation |
| 8 | Remaining agreed course content, student management and progress | 2 | Gated by Phase 1 approval |
| 9 | LearnWorlds and Stripe integration | 2 | Gated; account plan/access needed |
| 10 | End-to-end QA, deployment, documentation and ownership transfer | 2 | Gated |

Phase 1 accepted order is $400 / 5 days with original delivery December 6, 2026. Phase 2 is $500; original combined plan was 10 days. Developer requested a draft for a five-day extension to the current milestone due to technical validation and testing. No confirmed revised deadline or extension acceptance is available. Do not claim the original or revised schedule is guaranteed.

## 5. Access and inputs
| Dependency | Request | Timing |
|---|---|---|
| AI intelligence / voice | Client-owned OpenAI project access with API billing and agreed usage budget, if chosen | Feasibility |
| Live avatar | Client-owned LiveAvatar account with API plan, avatar creation/session permissions, test credits, agreed cost limits | Feasibility |
| Approved assets | Approved logos, authorized instructor photo and consent, scenario script, licensed road media, scoring rubric | Feasibility/demo |
| Repository | Existing private repo invitation with least privilege, or client-approved repository setup | Development |
| Test hosting and storage | Existing environment or approved project access; scoped credentials for authorized media | Demo as needed |
| LearnWorlds | Relevant admin/developer access, API entitlements, test users, existing enrollment and authentication configuration | Phase 2 |
| Stripe | Appropriate developer/team access and sandbox credentials, payment flow ownership, webhook configuration if needed | Phase 2 |
| Production hosting/domain | Deployment access, DNS delegation, database/storage environment and approved billing | Phase 2 |

Prefer delegated invitations, not passwords. Keep permanent API keys in server-side secrets and out of Markdown, source code, browser bundles and logs. Do not request native app-store accounts for a browser-only MVP. Confirm actual service plan and cost before purchases. Client approval needed for material changes to provider, cost or expected interaction.

## 6. Verification matrix
| Area | Minimum checks |
|---|---|
| Build quality | Available lint, type checks, tests and production build, using repository scripts; record results |
| Coach form | Mobile photo selection, invalid upload, mandatory consent, voice/name validation, processing/retry |
| Authorization | Cross-user record/media/session requests denied; expired or invalid session credentials rejected |
| Real-time interaction | Live spoken question and contextual response, interruption/disconnect behavior where supported, denied microphone, session cleanup |
| Scenario | Correct/incorrect/equivalent/unclear answers, bounded retries, deterministic scene progression, progress from actual state |
| Assessment | Approved rubric boundaries, invalid AI outputs rejected, unknown results not fabricated, completion idempotency |
| Responsive | Actual screenshots, mobile and desktop layouts, accessibility and keyboard/focus; target browser tests |
| Phase 2 | Test enrollment, payment success/failure/cancel, webhook verification/idempotency if applicable, no duplicate payments, end-to-end authorized access |
| Handover | Setup docs, environment variable names without values, deployment procedure, owner access, verified transfer per agreement |

Use actual repository scripts. For example, inspect `package.json` before selecting npm/pnpm/yarn commands. If a test environment or credential is unavailable, explicitly mark the check blocked; do not claim it passed. No actual application test has been run for this package.

## 7. Completion record template
Update after each approved work package:

```md
### Task: [actual task]
- Status: verified implemented / partial / blocked / out of scope
- Requirement: [scope reference]
- Files and symbols: [actual paths]
- Decision and reason: [why]
- Verification: [exact command or browser test, result]
- Remaining dependencies: [actual blocker]
- Approval needed: [if any]
```

## 8. Stop conditions
Stop and report if authorized photo-to-live avatar creation is unsupported, the provider plan requires unapproved charges, the final curriculum or scoring rules are missing, a security/privacy requirement is unresolved, or the client requests a feature materially outside scope. Offer the simplest practical alternative and obtain approval where the agreed experience would change. Do not use mock success to pass acceptance.
