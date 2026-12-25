# Design package

Shared look of Practice Relay and MvEI: tokens, base styles, fonts, and marks. It
contains no scripts and imports nothing, so either product can use it without
depending on the other.

| File | Purpose |
|---|---|
| `tokens.css` | Colours for light and dark, type, spacing. `data-brand="mvei"` on `<html>` switches the accent. |
| `base.css` | Reset, controls, focus, and the permission states |
| `fonts/` | Archivo and Spline Sans Mono with their licences |
| `marks/` | Mark, lockup, reversed, one-colour, and social image for each brand |

## Rules

- Neutral surfaces, one accent per brand. The accent marks actions and nothing else.
- Every permission state has one colour and always appears with its icon and word.
  Granted is quiet; missing, denied, and withdrawn are solid.
- Text needs a contrast of at least 4.5:1, control outlines 3:1, in both themes.
- Practice Relay's mark shows two bars that overlap in the changeover zone of a
  relay. MvEI's mark turns the same geometry upright, like a staff with one symbol.
- Below 24 px use the mark without the name. Keep half the mark's height free around it.

Pages load the files under `/packages/design/`; the development servers mount the
folder and the static build copies it.
