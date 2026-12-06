# Game Mode

Turn any deck into an audience-interaction activity. Game Mode reuses the slide engine to render the game while a separate Socket.IO room collects player input, tracks scoring, and shows a leaderboard.

## Game types

NavSlides ships **20 interactive game element types** registered in `shared/src/education/game-registry.js` — **11 live multiplayer-capable subtypes** (all of which also run locally) and **9 local-only subtypes**:

### Live multiplayer-capable subtypes (11)

All 11 subtypes below run both locally and with live Socket.IO rooms:

| Subtype         | Game                | What it does                                                                 |
| --------------- | ------------------- | ---------------------------------------------------------------------------- |
| `name-picker`   | Name Picker         | Local-first wheel- or dice-style random picker with live spectator broadcast |
| `hot-potato`    | Hot Potato Quiz     | Timed question relay with an optional leaderboard                            |
| `jeopardy`      | Jeopardy            | Team-based category board with point values and Daily Double wagers          |
| `four-corners`  | Four Corners        | Players commit to one of four answer corners                                 |
| `relay-race`    | Relay Race          | Round-based team race through a question set                                 |
| `trivia-champ`  | Trivia Championship | Multi-round trivia with optional lightning and jackpot rounds                |
| `scattergories` | Scattergories       | Timed category brainstorm scored on unique answers                           |
| `poll`          | Live Poll           | Presenter-driven polls with public aggregate results                         |
| `word-cloud`    | Word Cloud          | Audience responses summarized into a word cloud                              |
| `matching`      | Matching            | Drag-and-drop pair matching activity                                         |
| `quiz`          | Quiz                | Multi-question quiz with attempt limits and feedback modes                   |

### Local-only classroom subtypes (9)

| Subtype       | Game        | What it does                                                       |
| ------------- | ----------- | ------------------------------------------------------------------ |
| `lucky-wheel` | Lucky Wheel | Weighted or unweighted spin wheel with optional removal after pick |
| `countdown`   | Countdown   | Standalone classroom timer with configurable expiry message        |
| `scoreboard`  | Scoreboard  | Multi-team score counter with optional bound interaction variables |
| `memory`      | Memory      | Card-flip pair matching board                                      |
| `flashcards`  | Flashcards  | Flippable study card deck                                          |
| `sorting`     | Sorting     | Drag items into category buckets with answer-key validation        |
| `crossword`   | Crossword   | Generated crossword puzzle grid from clue entries                  |
| `word-search` | Word Search | Generated word-search grid across configurable directions          |
| `duel-quiz`   | Duel Quiz   | 2-team HP battle quiz (new in `v1.18.0`)                           |

### Duel Quiz (`duel-quiz`, new in `v1.18.0`)

**Duel Quiz** is a local 2-team turn-based HP battle quiz designed for classroom review:

- **Question contract**: 4–20 4-option single-choice questions, each with a mandatory explanation shown during the `REVEAL` phase, plus up to 5 optional reserve questions for sudden-death tiebreakers.
- **Damage & combos**: optional hard questions deal `×1.5` base damage, and consecutive correct answers trigger streak combos (`Double Strike` at 2, `Triple Strike` at 3, `Nx Strike` beyond).
- **Teams & presentation**: 2 customizable teams with 4 SVG avatars (`svg:knight-a`, `svg:knight-b`, `svg:mech-a`, `svg:mech-b`), `blueprint` or `neutral` theme, a 3-step authoring wizard, and the built-in template `digi-logic-gates-duel-quiz`.
- **Keyboard controls**: `1`–`4` select an option during `QUESTION`, `Space` pauses/resumes the turn timer, `Enter` advances phases (`SETUP` → `INTRO` → `TURN_START` → `QUESTION` → `REVEAL` → `ATTACK` → `GAME_OVER` / `SUMMARY`), and `Escape` exits focus.
- **Printable appendix**: enable `includeAppendix` to append formatted question slides to PDF and reconstructed PPTX exports (with **Include answers in PDF / reconstructed PPTX** revealing the correct choice and explanation).

A game is just another **element type** you insert on a slide, so an existing presentation can include interactive activities without authoring a separate file.

## Roles & transport

- **Host / presenter**: runs the deck and drives the game with presenter shortcuts (HUD, timer, reveal, leaderboard, pause, ±10s/30s).
- **Player**: joins via `/player/:slideId/:elementId` or `/game/join` with a game code and nickname, then submits answers from their own device.

Game state and scoring are handled by `server/services/game-socket-handler.js` on the **`/games` Socket.IO namespace** over **path `/ws`**, separate from the live-presentation rooms on `/`.
