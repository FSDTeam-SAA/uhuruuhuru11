# LEARN II DRIVE — Design system

## Direction
Premium, cinematic, professional automotive education; not a generic LMS/chatbot or a driving game. The client requests midnight black/dark charcoal, emerald green, metallic gold and pearl white; clean typography, readable text, smooth transitions, realistic imagery, and intuitive navigation. Preserve approved LEARN II DRIVE and II LEARN logos, original colors and proportions. The exact tokens below are proposed, not supplied brand specifications.

See [client references and concept](references/README.md). Client screenshots define direction; generated art illustrates composition only. Do not recreate placeholder people, watermarks, decorative phone frames or sample scores as production assets.

## Color and semantic roles
| Token | Hex | Role |
|---|---|---|
| Background | `#0B1010` | Midnight black canvas |
| Surface | `#151E1B` | Panels and controls |
| Gold | `#D4B45F` | Primary CTA, titles and selected state |
| Emerald | `#34B985` | Positive feedback, active/listening state |
| Text | `#F4F3ED` | Primary text |
| Muted | `#A3AEAA` | Secondary text |
| Border | `#303C37` | Decorative separators |
| Warning | `#E8AB46` | Caution |
| Danger | `#EF6464` | Unsafe decision, errors |

Never rely on color alone for status. Use text and icons. Gold buttons use dark text. Borders used as the sole visible control boundary and focus indicators must meet appropriate contrast; decorative separators need not serve as control boundaries. Verify actual foreground/background pairs, including hover, focus and disabled states.

## Typography, spacing and layout
- Proposed headings: Plus Jakarta Sans, 600–700; body: Inter, 400–500. Reuse existing appropriate fonts and approved assets; do not add font dependencies solely to match the concept.
- Mobile body around 16px with comfortable line height; labels around 14px; headings approximately 24–32px on mobile, 32–48px on desktop depending on hierarchy. Do not shrink important instructions to fit a fixed viewport.
- Spacing scale: 4/8/12/16/24/32/48px. Typical page padding 16px mobile, 24–32px wider screens. Cards 12–16px radius; controls 8–12px; button/form height approximately 48–52px.
- Keep touch targets comfortable (aim for 44×44px or larger); provide visible focus, semantic labels, keyboard navigation, and reduced-motion support.
- Dark surfaces, understated borders, sparing use of gold; avoid excessive gradients, glows, animation and dense cards. Use 150–250ms transitions for nonessential effects.
- Use realistic California road scenes approved by client; natural lighting, plausible traffic and lane markings, no unsafe action rewarded. No unlicensed or graphic content.

## Proposed code reference — CSS tokens
Adapt to the existing theme file and installed Tailwind version; do not overwrite working styles. This is plain CSS, intentionally independent of Tailwind version and shadcn theme conventions. Namespaced values avoid collisions; map to existing semantic tokens as appropriate. No repository changes have been applied.

```css
:root {
  --lid-bg: #0b1010;
  --lid-surface: #151e1b;
  --lid-primary: #d4b45f;
  --lid-primary-foreground: #0b1010;
  --lid-success: #34b985;
  --lid-text: #f4f3ed;
  --lid-muted: #a3aeaa;
  --lid-border: #303c37;
  --lid-control-border: #75827b;
  --lid-warning: #e8ab46;
  --lid-danger: #ef6464;
  --lid-radius-control: 10px;
  --lid-radius-card: 16px;
  --lid-motion: 200ms;
}

/* Example scoped styles; reuse existing components rather than duplicating them. */
.lid-primary-action {
  min-height: 48px;
  padding: 12px 20px;
  border: 1px solid var(--lid-primary);
  border-radius: var(--lid-radius-control);
  background: var(--lid-primary);
  color: var(--lid-primary-foreground);
  font: inherit;
  font-weight: 600;
}
.lid-primary-action:focus-visible {
  outline: 2px solid var(--lid-text);
  outline-offset: 4px;
}
.lid-practice-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
@media (min-width: 1024px) {
  .lid-practice-layout {
    grid-template-columns: minmax(0, 65fr) minmax(0, 35fr);
    gap: 24px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .lid-primary-action { transition: none; }
}
```

Use established component variants, CSS variables and theme configuration in the actual repo. Check the installed Tailwind and shadcn version before changing configuration. Do not introduce a parallel styling system.

## Component direction
| Responsibility | Design and behavior |
|---|---|
| App shell | Brand header, minimal navigation, clear back/exit affordance; no dashboard shell during immersive practice unless required |
| Primary action | Gold surface, dark label, loading and disabled behavior; one primary action per view |
| Secondary action | Transparent/dark surface with readable border and label |
| Photo uploader | Preview, change/remove, accessible file input, supported format/limit text based on actual validation |
| Consent | Unchecked by default, clear authorization text, actual policy link only if available |
| Voice selector | Male/female supported platform voices; preview only if provider supports it |
| Coach visual | Stable portrait/video aspect ratio; same container for validated live avatar and approved fallback; accurate live/connection labels |
| Scenario media | Responsive 16:9-ish visual region; object-fit as appropriate without obscuring safety-relevant details; descriptive alternatives |
| Progress | Scene index and labeled progress bar, computed from real session state |
| Voice controls | Large labeled microphone control, listening/processing/speaking states, disconnect/error handling |
| Feedback | Concise contextual guidance; safe/caution/unsafe text and icons |
| Assessment | Overall score, category bars, feedback, practice again and return action if available |
| Loading/empty/error | Accessible status, retry or exit as appropriate; never show mock success |

## Screen-specific hierarchy
- Welcome: approved logo, headline “Learn Smarter. Drive Safer.”, subheading “Your personal AI coach. Real-world situations. Better decisions.”, primary CTA “Create Your AI Coach.” Use cinematic imagery without harming readability.
- Coach creation: preview, upload, consent, name, voice, clear create action. Do not add elaborate avatar customization.
- Dashboard: coach identity + available scenario + basic progress; lightweight view only when needed.
- Practice: header, scenario title, scene progress, road image, coach visual, instructions, voice controls, feedback, progression/exit. Desktop split approx. 65/35; mobile road scene above coach. Keep voice control readily accessible; if sticky, avoid hiding content and respect safe areas.
- Performance summary: overall score, approved category labels, feedback and next steps. Client's 90% report is illustrative only. Do not hard-code results.

## Visual QA
Compare actual browser screenshots at representative mobile and desktop widths (e.g., 360, 390, 768, 1024, 1440 CSS px). Check wrapping, overflow, keyboard/focus, screen-reader labels, error/empty states, media loading and controls. Test the actual app on target mobile browsers before claiming compatibility. Do not ship generated mockup as UI or copy unapproved images into public assets.
