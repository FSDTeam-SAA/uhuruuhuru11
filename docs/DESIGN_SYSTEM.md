# LEARN II DRIVE — Design system

Source of truth: the supplied logos in `public/Logo/` (cropped, transparent versions in `public/brand/`). The look is **black, metallic gold, deep emerald green and white/silver**, with a bold Roman serif for display type, a speech-bubble/ribbon shape language and gold hairline borders. Tokens live in `src/app/globals.css` under `.drive-theme`; do not hard-code colours in components.

| Token | Value | Use |
|---|---|---|
| `--background` | `#030704` | Page (with soft emerald and gold glows) |
| `--card` / surface | `#09130b` / `#0f1d12` | Panels, inputs |
| `--drive-gold` / light / dark | `#f1bd2a` / `#ffe08a` / `#b87a0a` | Primary actions, eyebrows, borders (22% alpha), `gold-text` gradient |
| `--drive-green` / deep | `#0f7a25` / `#06260e` | Brand fills, positive washes |
| `--drive-emerald` | `#46d15a` | Success text and progress |
| `--drive-danger` / warning | `#ff6b6b` / `#ff9f43` | Risky choice, errors / caution |
| `--foreground` / muted | `#f6f4ec` / `#b6c2b8` | Text |
| `--primary-foreground` | `#06240d` | Text on gold (dark green, as on the "Drive safer." ribbon) |

**Type:** Playfair Display (headings, 600–900) and Inter (body). **Shared utilities:** `panel`, `panel-green`, `panel-gold`, `panel-danger` (every card/callout), `eyebrow` (section labels), `gold-text` (metallic display type), `bg-gold-metal` (gold fills), `gold-rule` (diamond divider). **Buttons** (`components/ui/button.tsx`): default = metallic gold with dark-green text; outline = gold border; secondary = emerald; ghost = gold hover. Touch targets are at least 44 px, focus rings use gold-light, and motion respects `prefers-reduced-motion`.

**Logo usage:** `Logo` in `drive-shell.tsx` (header, hero, sign-in) and `/brand/academy-emblem.webp` (footer). Replace the files in `public/brand/` if the academy supplies final vector artwork; keep the same file names.
