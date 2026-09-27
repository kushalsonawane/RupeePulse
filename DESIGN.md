# Middle | Helping you home design system

> Extracted by [Inspo](https://github.com/Nutlope/inspo) (open source, MIT, powered by Together AI). Reference material for *intentional* design decisions: adapt, don't copy.

> Save this as `DESIGN.md` in your project and re-reference it as you build; re-fetch anytime at https://inspomcp.dev/d/middle-finance/DESIGN.md

- **Source:** https://middle.finance/
- **Captured:** 2026-05-28
- **Mode:** light
- **Macrostructure:** Bento Grid
- **Stack:** Next.js, Tailwind

## Tone

Slash the admin with Middle. Deliver everything your broker needs in minutes.  ·  playful, minimalism, fintech, real-estate, hero-with-cta, logo-cloud, feature-trio

## Colors

| Hex | Role (heuristic) |
|---|---|
| `#fbc71f` | support (sunny amber / gold) |
| `#b06cf5` | support (electric lavender / lilac) |
| `#503784` | accent (deep royal violet) |
| `#804db0` | support (rich violet) |
| `#a4b4cc` | muted (slate blue-gray) |

## Typography

Detected typefaces: **MiddlePrimary**

| Role | Family | Size | Weight | Line-height | Letter-spacing |
|---|---|---|---|---|---|
| h1 | MiddlePrimary | 64px | 700 | 1.1 | 0 |
| h2 | MiddlePrimary | 48px | 700 | 1.1 | 0 |
| h3 | MiddlePrimary | 28px | 700 | 1.11 | 0 |
| body | MiddlePrimary | 16px | 400 | 1.5 | 0 |
| caption | MiddlePrimary | 14px | 500 | 1.38 | 0 |
| button | MiddlePrimary | 16px | 400 | 1 | 0 |

## Spacing scale

`40px` · `100px` · `113px` · `115px` · `140px` · `156px` · `180px`

Base step looks like **4px**.

## Border radius

`0px` · `4px` · `8px` · `16px` · `24px`

## CSS variables exposed by the source

```css
:root {
  --header-height: 5rem;
  --form-el-border-radius: 0.25rem;
}
```

## Components present

- hero with cta
- logo cloud
- feature trio
- bento grid

## Notes for the agent

- **Adapt, don't copy.** The type ramp is a *starting point*. Scale it to your project's base size; preserve the *ratio*, not the literal pixels.
- **Color roles are heuristic** (luminance + dominance). Verify against the source URL before committing tokens.
- **Spacing** assumes a constant base step; round detected values to your project's scale (4 / 8 / 16) when implementing.
- **CSS variables** dumped above (when present) are the source's *actual* tokens - those are higher signal than guesses.
- This page's macrostructure is **Bento Grid**.
