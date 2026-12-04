# SignalDesk - design system

**World: the wire desk.** A newsroom desk at dawn: warm newsprint paper, ink-navy
furniture, and one signal-orange marker pen used only for what needs attention.
The world lends type, palette, density and one signature move. Navigation and
controls stay standard web controls.

**Signature move - the coverage strip.** Every story shows *who else ran it* as a
compact row of source marks (favicons/initials) with a count, e.g. "5 outlets".
Corroboration is the product's core truth, so it is drawn, not hidden in a badge.
The Trending view sorts by it.

## Type
* **Newsreader** (variable serif, self-hosted in `web/fonts/`) - story headlines and
  reader-view body. Optical size on.
* **Instrument Sans** (self-hosted) - all UI: navigation, labels, buttons, metadata, data.
* Fixed rem scale, ratio ~1.2: 0.75, 0.8125, 0.875, 1, 1.125, 1.375, 1.75 rem.
* Reader body measure 68ch, line-height 1.6. Tabular numerals for counts and times.

## Colour (tokens in `web/css/tokens.css`)
* Paper ground, ink-navy rail (sidebar / bottom bar), signal orange accent for
  primary action, current selection and unread markers only.
* State colours carry meaning only: credible = green, caution = amber, doubtful = red,
  info = blue. Always paired with a text label or icon, never colour alone.
* Light and dark themes; dark is "night desk", not inverted paper. Theme follows the
  system with a manual override.

## Layout
* Phone (< 700px): single column list, bottom tab bar (Briefing, Feeds, Search, Saved,
  Listen), reader opens as a full-screen sheet with swipe-back.
* Tablet (700-1100px): rail + list, reader replaces list or splits in landscape.
* Desktop (> 1100px): rail (folders, tags, saved searches) + list + reader pane.
* 44px minimum touch targets. Safe-area insets respected.

## Components (base.css)
`.btn`, `.btn--primary`, `.btn--ghost`, `.icon-btn`, `.chip` (toggle with
`aria-pressed`), `.input`, `.select`, `.badge` (`--ok`, `--warn`, `--bad`, `--info`),
`.sheet` (dialog / bottom sheet), `.toast`, `.skeleton`, `.kbd`.
Icons: inline SVG sprite (`web/icons.svg`), 1.75px stroke, 24px grid. No emoji as icons.

## Motion
150-220ms, ease-out-expo. Motion shows state changes only (sheet open, item marked
read, toast). `prefers-reduced-motion` turns it off.
