# Design Tokens — Outcometrik (Institutional Navy & Gold)

<!-- Always-loaded by the ui-craft skill. Synced with apps/web/app/globals.css and prototype tokens. -->

## Colors (OKLCH · Hue 254° Navy Neutral Ramp + Subordinate Hue 78° Academic Gold)

### Light Mode (Default)

- `--surface-canvas`: `oklch(97.8% 0.006 254)` (`#f6f8fb` fallback) — page canvas
- `--surface-sidebar`: `oklch(95.6% 0.010 254)` (`#eef2f8` fallback) — tinted sidebar & proof panel
- `--surface-raised`: `oklch(99.6% 0.002 254)` (`#ffffff` fallback) — cards, tables, panels
- `--surface-subtle`: `oklch(94.4% 0.011 254)` (`#e9eef6` fallback) — table headers, subtle wells
- `--text-primary`: `oklch(22.5% 0.045 254)` (`#0f213d` fallback) — Oxford navy ink
- `--text-secondary`: `oklch(40.5% 0.032 254)` (`#3b4e6b` fallback) — supporting labels & metadata
- `--text-muted`: `oklch(54.0% 0.024 254)` (`#64748b` fallback) — captions, deltas, timestamps
- `--accent-primary`: `oklch(34.5% 0.095 254)` (`#1a3a6c` fallback) — primary CTA, active nav, bars
- `--accent-hover`: `oklch(28.0% 0.090 254)` (`#122a50` fallback) — higher contrast on hover
- `--accent-soft`: `oklch(94.5% 0.022 254)` (`#e9f0fa` fallback) — hero card & active nav wash
- `--accent-border`: `oklch(82.0% 0.045 254)` (`#b9cce8` fallback) — accent-tinted borders
- `--brand-gold`: `oklch(74.5% 0.145 78)` (`#d99b1e` fallback) — subordinate crest & dark highlight
- `--border-hairline`: `color-mix(in oklch, var(--text-primary) 9%, transparent)` — subtle dividers
- `--border-strong`: `color-mix(in oklch, var(--text-primary) 18%, transparent)` — inputs & structural edges

### Dark Mode (`data-theme="dark"` / `.dark`)

- `--surface-canvas`: `oklch(14.5% 0.022 254)` (`#0a111d` fallback) — deep navy canvas (never `#000`)
- `--surface-sidebar`: `oklch(12.2% 0.020 254)` (`#070d17` fallback) — grounded rail
- `--surface-raised`: `oklch(18.5% 0.024 254)` (`#101a2b` fallback) — raised card surface
- `--surface-subtle`: `rgba(255, 255, 255, 0.05)` — translucent elevation step
- `--text-primary`: `oklch(95.5% 0.008 254)` (`#f1f5f9` fallback)
- `--text-secondary`: `oklch(77.0% 0.020 254)` (`#a9bad1` fallback)
- `--text-muted`: `oklch(60.0% 0.022 254)` (`#7489a6` fallback)
- `--accent-primary`: `oklch(79.5% 0.140 80)` (`#eab338` fallback) — warm academic gold focal accent on dark navy
- `--accent-hover`: `oklch(85.0% 0.130 82)` (`#f5c95d` fallback)
- `--accent-contrast`: `oklch(16.0% 0.030 254)` (`#0a1526` fallback)

### Semantic Status (Always paired with dot/icon + text label)

- Success / Published: `oklch(45% 0.12 152)` (light) / `oklch(78% 0.13 155)` (dark)
- Warning / Stale: `oklch(54% 0.13 72)` (light) / `oklch(82% 0.14 82)` (dark)
- Danger / Absent / Invalid: `oklch(50% 0.17 24)` (light) / `oklch(74% 0.16 22)` (dark)
- Info / Exempt: `oklch(46% 0.11 235)` (light) / `oklch(76% 0.12 235)` (dark)

### Score Bands (always paired with a number or label)

- `--band-1` `<50`: `#bf2f4d` (light) / `#e5566f` (dark)
- `--band-2` `50–69.9`: `#cf7a08` (light) / `#c9861a` (dark)
- `--band-3` `70–84.9`: `#12967c` (light) / `#1fa58a` (dark)
- `--band-4` `85–100`: `#2b62c4` (light) / `#5b8def` (dark)

## Typography (≤3 Weights per Viewport · Technical Sans + Tabular Mono)

- **Display & Headings**: `'Plus Jakarta Sans', system-ui, sans-serif` — weight `600` (never heavy `700`/`800`), `letter-spacing: -0.025em` above 20px, `line-height: 1.18`, `text-wrap: balance`, sentence case
- **Body & UI**: `'Plus Jakarta Sans', system-ui, sans-serif` — weights `400`, `500`, `600`, `14px/1.5`, sentence case on all nav, buttons, and table headers
- **Data / Monospace**: `'IBM Plex Mono', ui-monospace, monospace` — `font-variant-numeric: tabular-nums slashed-zero`, weight `500` / `600`
- **Ladder**: `12px` (meta/mono), `14px` (body/table), `16px` (section title), `24px` (page title), `34px` (hero KPI)

## Spacing

- 4px base grid: `4 / 8 / 12 / 16 / 24 / 32px`.
- Card padding: `16px 18px`; Table row height: `44px`; Sidebar width: `240px`; Topbar height: `56px`.

## Radius (Varied by Element Class)

- State tags: `4px`
- Inputs & buttons: `6px`
- Cards & panels: `10px`
- Modals & dialogs: `14px`
- Avatars & status dots: `9999px`

## Shadows (Layered Ambient + Direct Light; Border Tints in Dark)

- `--shadow-sm`: `0 1px 2px oklch(22% 0.04 254 / 0.06), 0 4px 12px oklch(22% 0.04 254 / 0.04)`
- `--shadow-lg`: `0 4px 12px oklch(22% 0.04 254 / 0.10), 0 20px 40px oklch(22% 0.04 254 / 0.16)`
- Dark mode: `box-shadow: none` on standard cards; crisp `1px solid rgba(255,255,255,0.09)` borders.
