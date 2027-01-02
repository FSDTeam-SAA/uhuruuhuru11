# LEARN II DRIVE — Project scope and evidence

Last prepared: 2026-12-05. This document distinguishes the accepted custom offer from later client direction and engineering recommendations. It is not a contract amendment.

## Evidence priority
1. [Accepted Fiverr order page, page 1](https://drive.google.com/file/d/13x0eu1WxesWPo2cu1JVCj_VlFGYTnw0l/view): Phase 1 offer, price, duration, nine scope items, deliverables and Phase 2 gate. Order placed December 1, 2026; original Phase 1 delivery date December 6, 2026. Screenshot status was in progress, not a live status check.
2. Fiverr inbox PDF `screencapture-fiverr-inbox-uhuruuhuru11-2026-12-03-16_04_08.pdf` (provided separately): pages 4–6, pre-order discussion and conditional confirmation; pages 7–10, later creative and technical direction dated December 2; page 11, sample images. [Client-shared Drive folder](https://drive.google.com/drive/folders/1XHEZjSgVFzN4YsnL8TywUpXmFfp545uj).
3. [Original visual references](references/README.md): illustrative student flow and report; not independent scope expansion or approved production assets.
4. Engineering design proposal and generated mockup: guidance only. If conflict or ambiguity, do not silently reconcile it; ask for approval.

## Commercial boundaries
| Item | Recorded agreement |
|---|---|
| Current order | Phase 1 Development, $400, 5 days |
| Phase 2 | $500; remaining development, course content integration, LearnWorlds and Stripe integration, student management, testing, deployment, ownership transfer |
| Total | $900 |
| Overall original timeline | 10 days discussed; Phase 2 begins after successful completion and approval of Phase 1 |
| Timeline adjustment | Developer requested a draft message seeking 5 additional days for the current milestone due to API validation and testing. Acceptance, revised deadline and any revised total schedule are unverified. |

## Accepted Phase 1 scope
Transcribed from the accepted order page:
1. Develop a working AI Coach demonstration.
2. Implement student photo upload from mobile devices.
3. Add photo authorization and consent functionality.
4. Create a personalized AI coach using the student's uploaded photo.
5. Implement personalized coach naming and male/female voice selection.
6. Integrate real-time, two-way AI voice conversations.
7. Develop a simple interactive defensive-driving teaching experience.
8. Establish the initial application architecture for future expansion.
9. Provide a working demonstration for client testing and approval.

Deliverables: working AI Coach demonstration; initial application foundation; demonstration of real-time voice interaction; client review and approval before proceeding.

## December 9 feature-flow direction
The client's *Complete Feature Flow & System Orchestration* brief (December 9, 2026) sets the current milestone: one complete Road Rage lesson, a **designated** coach shown with an approved photograph, and natural two-way voice. It explicitly places real-time animated avatars, lip sync and photo-to-avatar generation outside the baseline, and leaves the LearnWorlds launch/progress mechanism, OpenAI account and voice provider pending confirmation. Student photo upload and LiveAvatar creation from the earlier prototype were removed accordingly (recoverable from git). Real-time two-way voice is delivered through OpenAI Realtime (WebRTC) with the designated coach shown as a photo; LiveAvatar is paused pending client direction. Rows below that conflict with this brief are superseded by it.

## December 30 direction: animated photo coach (Phase 2)
The client approved **Anam** as the avatar provider, which brings animation and lip sync back into scope and replaces LiveAvatar. Direction: up to 20 adult drivers, at most three animated calls at once, up to 10 minutes each; a photo coach made with consent, or a ready-made coach; the LearnWorlds Pro Trainer plan. When animation is unavailable the coach continues by voice with a still picture. Not included: automatic LearnWorlds sign-in or completion (needs a higher plan), new or taxi-specific lessons, and outfit styles. A small read-only results page for the academy was added on January 2, 2027; a lesson-content editor is still not included. See [ANIMATED_COACH.md](ANIMATED_COACH.md) and [LEARNWORLDS_SETUP.md](LEARNWORLDS_SETUP.md). Where the December 9 brief conflicts, this direction applies.

## Requirement classification
| Capability | Status / implementation boundary |
|---|---|
| Responsive browser app | Client direction; mobile and desktop browser experience; native apps not specified |
| Authorized photo and consent | Explicit Phase 1; server-side authorization and access isolation |
| Coach name and male/female platform voices | Explicit Phase 1; no cloning |
| Real-time two-way AI voice | Explicit Phase 1; genuine responsive session, not prerecorded |
| Personalized live animated avatar | Live avatar discussed before order; exact capability subject to technical validation. December 2 client explicitly asks for realistic facial movement and lip synchronization resembling uploaded likeness. Accepted offer does not separately list video streaming/lip synchronization. Validate and obtain approval before any substitution. |
| Student webcam / two-way video | Not explicitly agreed; exclude |
| Simple interactive driving lesson | Explicit Phase 1; use predefined scenes, approved materials and live guidance |
| Road Rage flagship scenario | Later client direction; implement bounded demonstration with approved script/assets |
| Realistic driving imagery | Later client direction; still images or short licensed videos acceptable; scene visuals change with progression |
| Full 3D driving simulation | Client expressly says not required (December 2 visual direction) |
| Assessment and feedback | Client direction; use straightforward rubric and educational feedback; no clinical or biometric inference |
| Student registration and progress | Overall project direction; basic records and agreed enrollment/student-management flows; avoid duplicating LMS |
| LearnWorlds and Stripe | Phase 2 explicitly; exact API and workflow depend on account access and supported plans |
| Content management | Structured agreed content and reusable schema; not a promise of enterprise authoring UI |
| Testing/deployment/ownership transfer | Phase 2 explicitly; test the demonstration as part of Phase 1 |
| Additional educational programs | Future vision; architecture only now |

## Practical alternatives (approval where experience changes)
| High-complexity feature | Bounded approach |
|---|---|
| Unsupported photo-to-live-avatar pipeline | Authorized photo as visual identity + genuine live voice; explicitly disclose limitation and obtain written client approval before substituting. Do not describe this as animated video. |
| Driving simulation | Original/authorized stills or short licensed clips plus predefined scene decisions; no game engine |
| Dynamic branches | Fixed scene order with corrective feedback and limited configured retries |
| Advanced assessment | Approved rubric, constrained AI interpretation and deterministic score calculation |
| Enterprise LMS | Reuse supported LearnWorlds functions and a minimal custom practice interface |
| Advanced payments | Use existing supported payment/enrollment workflow; avoid duplicate charging or custom ledger |

## Explicit exclusions / future scope
No native app stores, live two-way webcam conferencing, facial recognition, student emotion detection via camera, custom avatar editor, voice cloning, autonomous content generation, custom 3D/physics simulator, custom enterprise LMS/CMS, detailed behavioral analytics, gamification, unlimited content or AI usage, or additional educational programs unless separately scoped and approved.

## Acceptance boundaries
- Demo: demonstrate a genuine end-to-end authorized coach creation and live voice experience using validated provider capabilities; approved fallback if necessary; one bounded teaching experience; reliable progress and feedback where agreed; client review.
- Overall MVP: deliver agreed remaining integrations, student management, testing, deployment and ownership transfer after Phase 1 approval; no invented number of courses, exact SSO/payment protocol, or unapproved acceptance guarantees.
- Client supplies approved curriculum, correct/unsafe decisions, assessment criteria, assets and permissions. Do not treat generated example scores, portraits or road images as validated teaching content.

## Open decisions / dependencies
- Exact provider, API plan, photo-based generation, consent workflow, processing latency, usage charges, voice selection, real-time transport, and supported mobile browsers.
- Client approval of fallback or any change to the agreed coaching experience.
- LearnWorlds plan, identity/enrollment flow, APIs; Stripe ownership and whether LearnWorlds handles checkout or a separately agreed direct Stripe flow is necessary.
- Approved logos, photo rights, scenario script, assessment rubric, asset licenses, audience age, retention/privacy policies, and launch usage budget.
- Actual codebase status, approved extension, current order status and deployment environment are unverified.
