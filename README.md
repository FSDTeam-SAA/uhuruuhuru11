# LEARN II DRIVE — Codex project context package

Copy this package into your existing application repository after inspecting the current docs. This is a documentation and visual-reference handoff, not a working application or a patch to existing source code.

## Setup
1. Extract the ZIP. Merge the root `AGENTS.md` with any existing instructions instead of overwriting them blindly; respect any nested agent instructions.
2. Copy `docs/` and `CODEX_START_PROMPT.md` to your repository, preserving relative paths. If files already exist, reconcile them with the actual codebase and accepted scope.
3. Keep client references private. Do not put them in the application's public asset directory or a public repo.
4. Open the repository in Codex and paste the instructions in [CODEX_START_PROMPT.md](CODEX_START_PROMPT.md) for the first planning task. Approve the plan before implementation.
5. Maintain verified implementation status in `docs/IMPLEMENTATION_PLAN.md`.

## Files
- [AGENTS.md](AGENTS.md) — engineering rules, security, scope guardrails and workflow.
- [PROJECT_SCOPE.md](docs/PROJECT_SCOPE.md) — accepted order and later expectations, approval gates, exclusions.
- [DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — design tokens, responsive layout, components, illustrative CSS.
- [USER_FLOW.md](docs/USER_FLOW.md) — proposed screens, interactions and illustrative TypeScript state model.
- [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — architecture, milestones, feasibility, access, testing and status template.
- [CODEX_START_PROMPT.md](CODEX_START_PROMPT.md) — copyable initial planning instruction.
- [Visual reference index](docs/references/README.md) — four client screenshots and one generated concept.

The source repository was not supplied, so application code has not been edited, compiled, or tested. The proposed CSS/TypeScript snippets are illustrative and must be adapted to actual repository conventions. Provider capability, account access, the requested deadline extension, and final instructional content are not verified. The accepted order and conversation remain the authority for scope; the design concept does not add contractual obligations.
