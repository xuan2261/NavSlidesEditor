# Keyboard Shortcuts

A complete reference for keyboard shortcuts available in NavSlides Editor.

## Editing shortcuts

| Shortcut               | Action                                             |
| ---------------------- | -------------------------------------------------- |
| `Ctrl+Z`               | Undo                                               |
| `Ctrl+Y`               | Redo (editor / canvas)                             |
| `Ctrl+C`               | Copy selected element(s)                           |
| `Ctrl+X`               | Cut selected element(s)                            |
| `Ctrl+V`               | Paste element(s)                                   |
| `Ctrl+D`               | Duplicate selected element(s)                      |
| `Ctrl+A`               | Select all elements on the current slide           |
| `Ctrl+M`               | Insert slide                                       |
| `Ctrl+G`               | Group selected elements                            |
| `Ctrl+Shift+G`         | Ungroup selected group                             |
| `Ctrl+]`               | Bring forward                                      |
| `Ctrl+[`               | Send backward                                      |
| `Ctrl+F`               | Find & replace                                     |
| `Ctrl+S`               | Save now                                           |
| `Delete` / `Backspace` | Delete selected element(s)                         |
| `Escape`               | Deselect element / stop editing text / close panel |

## View shortcuts

| Shortcut            | Action                                                    |
| ------------------- | --------------------------------------------------------- |
| `Ctrl+K`            | Open Command Palette (also works while editing rich text) |
| `Ctrl+0`            | Fit slide to the workspace                                |
| `Ctrl++` / `Ctrl+=` | Zoom in                                                   |
| `Ctrl+-`            | Zoom out                                                  |

## Positioning & resizing

| Shortcut           | Action                               |
| ------------------ | ------------------------------------ |
| `Arrow keys`       | Nudge selected element by 1 px       |
| `Shift+Arrow keys` | Nudge selected element by 10 px      |
| `Shift+drag`       | Maintain aspect ratio while resizing |
| `Shift+rotate`     | Snap rotation to 15° increments      |

## Presentation mode

| Shortcut       | Action                                    |
| -------------- | ----------------------------------------- |
| `F5`           | Start presentation from the first slide   |
| `Shift+F5`     | Start presentation from the current slide |
| `←` / `→`      | Previous / next slide                     |
| `↑` / `↓`      | Navigate vertical slide stacks            |
| `Home` / `End` | Jump to first / last slide                |
| `Escape`       | Exit presentation mode                    |
| `S`            | Open speaker notes window                 |
| `B`            | Black screen overlay                      |
| `W`            | White screen overlay                      |
| `?`            | Show reveal.js shortcut help overlay      |

## Annotations (presentation mode)

| Shortcut       | Action                                     |
| -------------- | ------------------------------------------ |
| `Ctrl+Shift+O` | Pen tool                                   |
| `Ctrl+I`       | Laser pointer                              |
| `Y`            | Highlighter tool                           |
| `E`            | Erase all annotations on the current slide |

## Game Mode presenter (presentation mode)

Available when presenting a slide containing a matching game subtype:

| Shortcut  | Action                                                         |
| --------- | -------------------------------------------------------------- |
| `G`       | Toggle Game HUD                                                |
| `Space`   | Start / stop timer (or pause / resume turn timer in Duel Quiz) |
| `Enter`   | Next phase                                                     |
| `R`       | Reveal answer / refresh results                                |
| `L`       | Toggle leaderboard                                             |
| `P`       | Pause / resume game                                            |
| `+` / `-` | Add / subtract 10s (30s in Scattergories)                      |

In **Duel Quiz**, keys `1`–`4` select an answer option during the question phase, `Space` pauses or resumes the turn timer, `Enter` advances phases, and `Escape` exits focus on the game container.

## Text editing (inside a text element)

| Shortcut                  | Action                                                                     |
| ------------------------- | -------------------------------------------------------------------------- |
| `Ctrl+B`                  | Bold                                                                       |
| `Ctrl+I`                  | Italic                                                                     |
| `Ctrl+U`                  | Underline                                                                  |
| `Ctrl+Shift+X`            | Strikethrough                                                              |
| `Ctrl+Shift+H`            | Highlight                                                                  |
| `Ctrl+A`                  | Select all text in element                                                 |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo within TipTap rich text (`Ctrl+Y` triggers editor/canvas Redo) |
| `Ctrl+K`                  | Open Command Palette (choose **Insert Link** to add a hyperlink)           |

::: tip
Press `Escape` once to finish editing text while keeping the element selected. Press `Escape` again to fully deselect.
:::

## Keyboard-accessible teaching flows

Use `Tab` to reach the **Insert** ribbon controls, then press `Enter` or `Space` to open Mermaid, STEM simulation, LaTeX / TikZ, technical symbols, or Games. In teaching modals, `Escape` closes the dialog and validation messages are announced when required fields block insertion.
