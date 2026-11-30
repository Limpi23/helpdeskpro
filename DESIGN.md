# AppDesk — Design system ("Mesa de despacho")

Operate-mode desktop app. The UI reads like a support dispatch desk: graphite surfaces, one chartreuse signal accent, status as signal lamps, priority as a four-bar signal meter.

## Tokens (src/styles/tokens.css, consumed via tailwind.config.js)
Names are a shared contract — never rename. Dark is default; light via `<html data-theme="light">` (set before paint in index.html, persisted as `appdesk-theme`).
- Surfaces: `bg` < `surface` < `surface-2` < `surface-3`; lines `border`, `border-strong`.
- Text: `fg`, `fg-muted`, `fg-subtle` (all ≥4.5:1 on `bg`).
- Accent: `accent` (chartreuse dark / lime-700 light), `accent-fg` for text on accent, `accent-soft` for tints (`bg-accent-soft/15`).
- Status: `info` = abierto, `warning` = en progreso, `success` = resuelto, `fg-subtle` = cerrado, `danger` = crítica/errores.

## Rules
- Accent is for the primary action, active nav icon, focus ring and live indicators. Never decorate with it; no glow halos.
- Elevation: border OR shadow, not both. Cards radius 12px (`rounded-xl`); overlays 16px.
- Type: Inter Variable, 13–14px UI body, headings -0.025em tracking, tabular numbers for counts. JetBrains Mono only for ticket codes (`#A9F01`) and data.
- Status = `StatusDot` (pulses while abierto/en progreso). Priority = `PriorityMeter` (1–4 bars). Never colored left borders.
- Motion: 150–280ms, ease `[0.16, 1, 0.3, 1]`; route enter fade/rise; everything collapses to opacity under `prefers-reduced-motion`.
- Copy in Spanish, controls name their action, errors say what failed and how to recover.

## Components (src/components/ui)
Button/buttonVariants, Card(+Header/Body), Badge/EstadoBadge/PrioridadBadge/PriorityMeter/StatusDot, Input/Textarea/Select/Label/FieldError/FieldHint, Avatar, Dialog/Sheet, Tabs, Skeleton, EmptyState, Kbd, Tooltip, StatCard. Domain labels/icons live in src/lib/ticketMeta.ts.
