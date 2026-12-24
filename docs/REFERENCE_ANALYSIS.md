# Treemendous — Reference Analysis & Architecture Specification

## 1. Visual & Design System Tokens

Extracted directly from `https://treemendous.pages.dev/`:

| Token | Value | Usage |
| --- | --- | --- |
| `--ink` | `#1b1f22` | Primary text, CTA buttons, active outlines |
| `--soft` | `#6a7278` | Secondary labels, goal copy, metadata |
| `--line` | `#e6e8ea` | Progress bar and growth ruler track |
| `--wash` | `#f4f5f6` | Secondary button hover, active shape/brush pill |
| `--pine` | `#1f6f4d` | Owner accent (`It's yours. Drag it to move it.`) |
| `--gold` | `#e8ac3e` | Progress bar fill, growth ruler sap & star tip, canvas focus ring |
| `--lift` | `0 1px 2px rgb(27 31 34 / .06), 0 8px 24px rgb(27 31 34 / .09)` | Floating HUD/tool surfaces |
| `--pop` | `cubic-bezier(.3, 1.6, .5, 1)` | Playful spring/bounce easing |
| Typeface | `Instrument Sans` (400, 500, 600, 700) | Single-family typographic system |
| Breakpoint | `759px` (mobile layout), `520px` height (hide growth ruler) | Responsive transition |

## 2. Interaction Matrix

| Component | Initial State | User Action | Expected Result |
| --- | --- | --- | --- |
| `#tree` Canvas | Home full-tree orbit | Drag / Scroll / Pinch / Arrow keys | Rotates and zooms 3D WebGL tree smoothly; HUD shrinks into floating pill on zoom-in |
| `#tree` Canvas | Resting | Tap ornament | Camera flies to ornament, plays bell chime, rings ornament, opens `#card` |
| `#sound` | Active or muted (persisted) | Click | Toggles Web Audio API bell synthesizer & updates SVG icon / `aria-label` |
| `#snow` | Off | Click | Toggles falling snow particles, adds `.snowing` theme class, plays descending chime |
| `#home` | Hidden when zoomed out | Click | Smoothly flies camera back to full-tree view |
| `#hang` | Bottom dock CTA | Click | Opens `#studio` with 3D ornament preview and 12 shape drafts |
| `#studio` Stage | Painting mode | Pointer drag on ornament | Draws smooth quadratic brush strokes (optional mirror symmetry) directly onto 3D surface |
| `#studio` Stage | Painting mode | Pointer drag off ornament | Rotates the 3D ornament to inspect or paint sides |
| `#fill` / `#mirror` / `#undo` | Ready | Click / `Cmd/Ctrl+Z` | Dips base color, toggles horizontal symmetry, or undoes last step |
| `#next` / `#tag` | Painting mode | Click / Submit | Slides ornament left (or up on mobile), opens hanging tag form, validates name, persists ornament, flies camera to new ornament, fires ripple + fanfare + confetti |
| `#placing` | After hanging | Drag own ornament | Updates `[a, y]` position on tree and persists it |
| `#card` | Open on ornament | Click Jingle / Share / Report | Rings bell + ripple + increments jingles / copies or shares URL / submits report |
| `#done` Dialog | Opened from `#placing` | Share / Save picture | Renders `1080×1350` PNG poster, supports native share, clipboard fallback, and PNG download |

## 3. Architecture Decisions

- **Frontend Shell**: React 18 + TypeScript + Vite for strict typing, modular components, and maintainable state boundaries.
- **3D Rendering & Audio Engine**: Original pure ES module Three.js WebGL renderer (`scene.js`, `glass.js`, `tree.js`, `art.js`, `shapes.js`, `sound.js`) mounted cleanly to `#tree` via a single `useEffect` ref lifecycle with zero re-renders per frame.
- **Dual-Mode Persistence**:
  - **Standalone local mode (default)**: Persists all ornaments, positions, jingles, reports, user name, muted state, and device ID in `localStorage`, pre-seeded with 40 diverse hand-crafted ornaments spanning all 12 shapes and countries. Multi-tab real-time updates run via `BroadcastChannel`.
  - **Optional Supabase mode**: When `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are supplied via environment variables, the API adapter switches to Supabase RPC (`tree_count`, `tree_pick`, `tree_hang`, `tree_move`, `tree_jingle`, `tree_report`, `tree_mine`, `tree_moved`) and WebSocket Realtime sync.
- **Accessibility**: Semantic landmarks (`<header>`, `<nav>`, `<aside>`, `<footer>`, `<section>`, `<dialog>`), `aria-label` / `aria-pressed` / `role="progressbar"` / `role="status"` / `role="alert"`, keyboard `Escape` and `Cmd/Ctrl+Z` shortcuts, visible focus rings, and `prefers-reduced-motion` support.
