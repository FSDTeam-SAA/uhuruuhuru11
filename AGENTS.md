# AGENTS.md — LEARN II DRIVE

## Mission
Build a scope-conscious, mobile-first MVP of LEARN II DRIVE, an interactive driving education web application under II LEARN ACADEMY. Deliver the agreed experience, not an enterprise LMS or a driving simulator. Keep the core coaching, scenario and assessment architecture reusable for later programs.

## Read before working
- [Project scope](docs/PROJECT_SCOPE.md): accepted order, later expectations, approval gates and exclusions.
- [Design system](docs/DESIGN_SYSTEM.md): visual rules, tokens and illustrative implementation code.
- [User flow](docs/USER_FLOW.md): screens, states and expected behavior.
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md): sequencing, technical feasibility, tests and status.
- [Visual references](docs/references/README.md): original client references and generated concept.

## Codebase Memory MCP
- For repository questions and changes, start with the Codebase Memory MCP graph. Use `search_graph` for symbols, `trace_path` for callers or dependencies, and `get_architecture` for an overview.
- Verify relevant findings in source. Use `rg` for literal searches and when the MCP index is unavailable or misses a path.

## Inspect → plan → implement → verify
1. Inspect the existing repository, nested AGENTS.md files, package manager and lockfile, scripts, routes, layouts, components, styles, API contracts, auth, database schema, config and tests. Use the actual files as the source of truth for implementation details.
2. Map existing work to requirements. Mark items as verified implemented, partial, missing, blocked or out of scope; include evidence paths and relevant symbols.
3. Propose a narrow plan and candidate file changes. For the initial UI/UX planning task, stop for user approval before application edits. For approved implementation work, proceed incrementally.
4. Prefer surgical changes; reuse existing abstractions. Preserve routes, exports, API shapes, database compatibility and working integrations.
5. Run available type checks, lint, tests and build; exercise relevant browser flows. Record exact commands and outcomes. Never claim checks that were not run.

## Engineering defaults
- Preferred stack (not verified installed): Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn/ui, PostgreSQL and Prisma. Follow the existing stack first; do not migrate merely to match preferences.
- Server Components by default if using App Router; isolate browser-only microphone, upload previews and live media within small Client Components.
- Use local state for ephemeral UI state; prefer existing server-state tools. Do not introduce global state or a new query library without demonstrated need.
- Validate input and external responses at trust boundaries. Use existing validation/auth utilities. Prefer Zod and React Hook Form when already present and appropriate.
- Separate presentation, scenario content, assessment logic, session orchestration, provider integrations and persistence. Avoid microservices and additional dependencies until justified.
- Do not invent API routes, environment variable names, package APIs, model names, database entities, webhook shapes, or installed tooling. Inspect or consult official provider docs before adding them. Example code in these docs is a proposal, not existing repository code.
- Use strict types; avoid `any`, dead code, duplicated logic, magic constants and speculative abstractions. Comments explain why.

## Scope guardrails
- Real-time two-way AI **voice** conversation and photo-based coach personalization are core requirements.
- Live personalized facial animation/lip synchronization is requested in later client messages and expected from LiveAvatar, but exact photo-to-live-avatar support must be validated. The pre-order confirmation was conditional. Do not guarantee provider support or silently substitute a stock avatar, prerecorded video or static portrait. A personalized static portrait with genuine live voice is a fallback requiring explicit client approval.
- Do not add two-way webcam video, student facial analysis, native apps, 3D simulations, autonomous scenario generation, advanced analytics, full custom LMS/CMS, voice cloning, gamification, or additional programs unless separately approved.
- Use predefined scenes, authorized visual assets, approved educational content, and straightforward scoring. Do not invent California driving rules or certify driving competence. Emotional-control assessment refers to expressed decisions, not biometric or psychological inference.
- Keep Phase 1 demonstration distinct from Phase 2 integrations; approval of the demonstration is a gate, not automatic authorization for all work.
- No production charges, paid upgrades, external account creation, deployment, or secret changes without appropriate authorization. Do not promise timeline or completion on behalf of the developer.

## Security and reliability
- Permanent provider keys stay server-side; issue scoped short-lived session credentials only if the selected provider supports them. Never commit secrets, log tokens or include secrets in client bundles.
- Enforce server-side authentication, authorization and ownership checks, including provider session IDs and media resources. Validate uploads, size/type limits, and content; prevent cross-student access.
- Require photo authorization and consent before sending likenesses to providers. Use a consented test image; never use reference portraits as actual avatar inputs without rights.
- Request microphone access only on a student action. Handle permission denial, connectivity loss, expiry and cleanup; stop microphone tracks and terminate provider sessions on exit. No webcam access by default.
- Use licensed/original/authorized media; never ship watermarked screenshot imagery or generated sample portraits as approved production assets.
- Do not retain raw audio/video unless approved and necessary. Agree on retention, deletion, age-related privacy and provider data handling before launch.
- Validate structured AI assessments; apply deterministic scoring and scenario progression server-side. Make completion/idempotent writes safe on retry. Never display fabricated AI success or progress.

## Reporting
After each task, report what changed, why, important file paths, verification results, remaining blockers, and unapproved decisions. Keep documentation consistent with actual findings. Never mark a feature done based only on a mockup.
