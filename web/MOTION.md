# Motion contract (SIGNAL·TH)

Every animation in the app follows this file. Primitives: `src/styles/motion.css` (classes, keyframes) and
`src/lib/motion.ts` (`glide`, `prefersReducedMotion`, `useCountUp`, `replay`). Use them; add a new primitive only
in those two files.

## Look (Glyph / Nothing)
- No new colors. Motion uses `--fg`, the greys and `currentColor`. Red `--accent` stays on at most one *live* thing.
  Carrier colors (`--c` from `src/lib/carriers.ts`) may animate only on carrier data (meters, map, package edge).
- Character: calm glide (`--glide`, ease-out-quart, no overshoot, no bounce, no spring), and dot-matrix steps
  (`--dotsteps`) for digits and headings. Nothing wobbles, nothing loops forever except a loading state or the live red.
- Animate only `transform`, `opacity`, `filter`, `clip-path`, `background-position`. Never width/height/top/left.

## Timing
| token | value | use |
|---|---|---|
| `--t-fast` | 160 ms | press feedback, hover |
| `--t` | 350 ms | state changes (chips, tabs, panels) |
| `--t-slow` | 600 ms | entrances (`m-rise`, `m-dots`), count-ups |
| `--stagger` | 45 ms | per item in a list: `style={{ '--i': index }}`, cap the index at 8 |

- An intro / splash: at most 1.6 s total, skippable by any click or key, shown once per browser session
  (sessionStorage `signal-th.intro`), skipped with `?nointro`, with reduced motion, and on `?at=` shared links.
  It must not block input: the app underneath loads and becomes usable at the same time.

## Accessibility
- `prefers-reduced-motion: reduce` → every `.m-*` animation is off and tokens are 0 (motion.css does it). JS
  animations call `prefersReducedMotion()` and jump to the end state. Never hide content until an animation ends:
  the end state must be the default state (use `animation-fill-mode: both` with a `from` keyframe only).
- Loading states keep `aria-busy="true"`; animated numbers keep the final value in the DOM text for screen readers
  (render the animated value with `aria-hidden` and the real value in a visually hidden span, or set `aria-label`).

## Tests
- `pnpm build` passes (tsc + vite) and `npx playwright test` (e2e/smoke.spec.ts) passes. In a worktree run with your
  own port: `PW_PORT=<port> npx playwright test`.
- E2E selectors use roles and visible text: keep button names, tab names and the dialog name "Find a package".
