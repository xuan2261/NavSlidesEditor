# Testing Guide — NavSlides Editor (Vitest + Playwright + k6)

NavSlides Editor uses three testing layers: Vitest (unit/integration JS), Playwright (e2e), and k6 (load).

## Quick reference

| Command                                             | Purpose                                                                                                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                                          | Vitest unit/integration suite                                                                                                                 |
| `npm run test:coverage`                             | Vitest with v8 coverage → `coverage/`                                                                                                         |
| `npm run test:coverage:summary`                     | Markdown summary into `plans/.../reports/coverage-baseline-{date}.md`                                                                         |
| `npm run test:e2e`                                  | Playwright e2e (auto-starts production server; dev servers require `PLAYWRIGHT_USE_DEV_SERVERS=1`)                                            |
| `npm run test:e2e:report`                           | Open last Playwright HTML report                                                                                                              |
| `npm run test:e2e:shard 1/4`                        | Run shard 1 of 4                                                                                                                              |
| `npm run test:audit`                                | Targeted ribbon audit suite                                                                                                                   |
| `npm run test:load:api`                             | k6 REST load test (smoke profile by default)                                                                                                  |
| `npm run test:load:api:smoke` / `:load` / `:stress` | k6 REST with explicit profile                                                                                                                 |
| `npm run test:load:ws`                              | k6 Socket.IO load test (smoke profile by default)                                                                                             |
| `npm run test:load:ws:smoke` / `:load` / `:stress`  | k6 Socket.IO with explicit profile                                                                                                            |
| `npm run test:pptx:corpus-metrics`                  | Parser-relative PPTX semantic/round-trip metrics (`test:corpus` is the compatibility alias)                                                   |
| `npm run test:pptx:importer-qualification`          | Manifest-bound two-pass importer-native strict gate                                                                                           |
| `npm run test:pptx:browser-audit:full`              | Full real-browser PPTX layout audit                                                                                                           |
| `npm run test:pptx:oracle:integrity` / `:qualify`   | PowerPoint evidence-integrity and fixed-policy visual gates                                                                                   |
| `npm run test:deep`                                 | Run only the `tier:deep` behavior tests (`*.deep.test.*`)                                                                                     |
| `npm run inventory`                                 | Regenerate the capability inventory (`scripts/feature-inventory/inventory.json`)                                                              |
| `npm run matrix`                                    | Regenerate the feature-coverage matrix → `docs/feature-coverage-matrix.md` + `scripts/feature-inventory/reports/feature-coverage-matrix.json` |
| `npm run matrix:baseline-report`                    | Regenerate matrix and Phase 1 baseline gap reports                                                                                            |
| `npm run matrix:gate`                               | Regenerate matrix, then run the coverage gate + manifest-completeness drift guard                                                             |

## Feature coverage matrix (capability traceability)

A separate, capability-level signal from line coverage: it tracks whether each
editor-core capability's _behavior is asserted_, not just whether code ran. See
`docs/feature-coverage-matrix.md` for the live map.

- **What it covers**: every `ELEMENT_DEFAULTS` element type, every
  `DEFAULT_SHORTCUTS` id, and hand-maintained canvas-op / control / command /
  flow capabilities (`scripts/feature-inventory/feature-manifest.json`).
- **How a capability becomes PASS**: a test title carries a `[cap:<id>]` tag AND
  that test actually ran green (joined against vitest `--reporter=json`). A
  skipped or unrun tagged test shows `SKIP`/`TAGGED`, never PASS — no false
  green. High-risk caps need a `[cap:<id> tier:deep]` test to clear `DEEP-GAP`.
- **Coverage depth labels**: optional `depth:*` labels describe what the passing
  assertion proves beyond traceability. Inline form applies to one cap
  (`[cap:control.format.position depth:behavior]`); standalone form applies to
  every cap in the title (`[depth:persistence]`). The parser accepts only
  `trace`, `behavior`, `persistence`, `export`, `sync`, `visual`, `a11y`, and
  `perf`; matching evidence definitions live in
  `scripts/feature-inventory/coverage-depth-policy.json`.
  Missing required depth is warn-first (`DEPTH-WARN`) until Phase 7 records
  promotion evidence.
- **Drift guards**: `client/src/data/element-defaults.test.js` fails if a new
  element/shortcut has no tag or allowlist entry; `check-manifest-completeness.mjs`
  fails if a new EditorPage command is not in the manifest.
- **Allowlist**: `scripts/feature-inventory/coverage-gate-allowlist.json` holds
  dated, owned entries for acknowledged gaps (warn-first). Each entry needs a
  reason, target layer, resolution phase, and debt date so gap reports are
  actionable. It should shrink.
- **Baseline reports**: `npm run matrix:baseline-report` writes generated plan
  artifacts for review provenance. The evergreen contract lives in
  `docs/feature-coverage-matrix.md` and this testing guide, so archived plan
  folders are not required as the only source of release evidence. The command
  refuses stale or missing run-results, so refresh
  `scripts/feature-inventory/run-results-vitest.json` with
  `npx vitest run --reporter=json --outputFile=scripts/feature-inventory/run-results-vitest.json`
  before capturing a release baseline.
- **CI**: a non-required `feature-coverage-gate` job runs `matrix:gate` + a
  freshness check on the committed `docs/feature-coverage-matrix.md`.

## Vitest coverage (v8)

`vitest.config.mjs` enables c8 via `@vitest/coverage-v8`:

- Reporters: `text`, `html`, `lcov`, `json-summary`
- Output: `coverage/` (gitignored)
- Scope: `client/src/**/*.{js,jsx}`, `server/**/*.js`, `shared/src/**/*.js`
- Excludes: tests, node_modules, dist, vendor, uploads, data, electron, pptx-import fidelity tester

Run `npm run test:coverage` then `npm run test:coverage:summary` for a markdown digest of totals + 20 lowest-covered files. The summary lands in `plans/260519-1200-comprehensive-test-coverage-expansion/reports/coverage-baseline-{YYYYMMDD}.md`.

Open the HTML report at `coverage/index.html` for line-by-line drilldown.

## Playwright e2e

`playwright.config.js` is the single source of truth for e2e infra (any further consolidation belongs here):

- `workers: 4` (local) / `2` (CI), `fullyParallel: false`
- Trace: `retain-on-failure` (CI) / `on-first-retry` (local)
- Screenshots: `only-on-failure`; videos: `retain-on-failure`
- `expect.toHaveScreenshot` defaults: `threshold 0.2`, `maxDiffPixels 100`, `animations: 'disabled'`
- Reporter: `html` + `github` annotations on CI
- Projects (6): `chromium` (default), `tablet-touch`, `chromium-live` (`workers: 1`), `chromium-pptx-import` (`workers: 1`), `chromium-visual`, and `mobile-chromium` (Pixel 7, env-gated by `PLAYWRIGHT_MOBILE_CHROMIUM=1`)

### Per-RUN data isolation

Every `playwright test` invocation derives a unique `runId` (`{ISO timestamp}-{pid}`) and uses `.playwright/runs/{runId}/data` and `.../uploads` as the server's data root for that run. No two parallel runs share state; each is fully torn down by deleting `.playwright/runs/{runId}` on cleanup.

**Per-WORKER isolation is deferred.** The current setup gives each _run_ its own data dir but workers within a run share it. Tests mitigate this by creating presentations with unique IDs via `apiCreatePresentation`, so CRUD is naturally namespaced. Workflows touching shared state (templates list, settings) should run with `workers: 1` (Phase 4 live presentation specs already do).

If parallelism causes flakes on shared state in the future, upgrade `tests/e2e/global-setup.js` to spawn one dev/server pair per worker on `PORT=3202+i`. Documented as future work — not blocking the coverage expansion plan.

### baseURL loopback guard (security R-07)

`tests/e2e/fixtures/test-fixtures.js` validates `PLAYWRIGHT_TEST_BASE_URL` matches `^https?://(127\.0\.0\.1|localhost)(:\d+)?(/|$)` before any destructive API call (`apiCreatePresentation`, `apiUpdatePresentation`, `apiDeletePresentation`, `apiCreateShareLink`, `apiCreateSnapshot`). This blocks accidental writes against shared/prod servers when env is misconfigured.

Unit-tested in `tests/unit/test-fixtures-loopback.test.js` (loopback allowed; production and private-network URLs rejected across create/get/update/share/snapshot/delete).

## Page Object Model

E2E specs use POM helpers under `tests/e2e/pages/`:

| Helper                                               | Responsibility                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| `editor-page.js`                                     | Top-level page wrapper (`EditorPage` class); delegates to specialised helpers |
| `canvas-helper.js`                                   | Slide canvas DOM (drag, zoom, element queries)                                |
| `ribbon-insert-helper.js`                            | Insert tab (text/shape/image/table/chart)                                     |
| `properties-panel-helper.js`                         | Right-side properties panel                                                   |
| `slide-panel-helper.js`                              | Left slide thumbnails + reorder                                               |
| `ribbon-tab-toolbar-helper.js`                       | Tab switching, main toolbar buttons, overflow metrics                         |
| `menu-bar-dropdown-helper.js`                        | File / AI / Share menu dropdowns (Radix `[role=menuitem]`)                    |
| `text-editor-prosemirror-and-find-replace-helper.js` | TipTap editing + find/replace bar                                             |

Helper files are kebab-case (file-naming hook); the exported page-object classes stay PascalCase (`EditorPage`, `HomePage`).

## Common selectors

Post-v1.9.0 ribbon refactor uses Radix UI primitives. Prefer:

- Menu items: `getByRole('menuitem', { name: 'Foo' })` (not `.dropdown-item`)
- Menu triggers: `[aria-label="File menu"]`, `[aria-label="AI"]`, `[aria-label="Share"]`
- Tabs: `getByRole('tab', { name: 'Insert' })`
- Toolbar buttons: `getByRole('button', { name: 'Bold', exact: true })`
- Insert table cells: `getByRole('button', { name: 'Insert ${rows} by ${cols} table', exact: true }).dispatchEvent('click')` (avoids hover overlap)

Visual baselines live in `tests/e2e/visual-regression.spec.js-snapshots/`. Regenerate with `--update-snapshots` only when intentional UI changes land. Phase 6 owns Docker-based snapshotting (`mcr.microsoft.com/playwright:v1.63.0-jammy`) to eliminate platform drift.

## Visual baseline regeneration (Phase 6)

The expanded visual suite under `tests/e2e/visual/` covers 7 ribbon tabs, editor canvas states, present/speaker/share/live viewer, and a DPR-pinned mobile editor. Baselines **must** be generated inside the pinned Playwright Docker image to prevent OS-level pixel drift.

```bash
docker run --rm -v "${PWD}:/work" -w /work \
  mcr.microsoft.com/playwright:v1.63.0-jammy \
  bash -lc "npm ci && npx playwright test tests/e2e/visual/ tests/e2e/visual-regression.spec.js --update-snapshots"
```

Then commit only files under `tests/e2e/visual/*-snapshots/` and `tests/e2e/visual-regression.spec.js-snapshots/`. Regeneration on a Windows or macOS host produces drift that the CI gate rejects.

The mobile spec uses an explicit `deviceScaleFactor: 2` (Patch-09) instead of relying on `devices['Pixel 5']` defaults, so version updates to `@playwright/test` do not silently shift the baseline.

### GitHub Actions fallback for baseline regeneration

If local Docker is unavailable, use the manual workflow on `main`:

```bash
gh workflow run manual-update-playwright-visual-baselines.yml --ref <branch>
gh run list --workflow manual-update-playwright-visual-baselines.yml --branch <branch> --limit 3
gh run download <run-id> --name linux-playwright-visual-baseline-snapshots --dir .tmp/visual-baselines
```

The workflow runs in `mcr.microsoft.com/playwright:v1.63.0-jammy`, updates and verifies both `tests/e2e/visual/` and `tests/e2e/visual-regression.spec.js`, then uploads only:

```text
tests/e2e/visual/**/*-snapshots/*.png
tests/e2e/visual-regression.spec.js-snapshots/*.png
```

The workflow is already registered on the default branch, so branch dispatch works now. The successful fallback run for the icon consistency branch was `26262072930`: update, verify, snapshot upload, and report upload all passed. Do not regenerate or commit visual snapshots from Windows/macOS hosts.

## k6 load testing (Phase 8)

Two scenarios live under `tests/load/`:

| Script                                                                    | Target                                         | Custom metrics                                             |
| ------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------- |
| `k6-load-test-api-presentations-post-endpoint-with-profiles.js`           | `POST /api/presentations` with ~1.5 MB payload | http standard                                              |
| `k6-load-test-socketio-websocket-room-join-and-slide-change-broadcast.js` | Socket.IO presenter/viewer rooms               | `room_join_success_rate`, `slide_change_messages_received` |

### Profiles

Profiles are selected via `PROFILE` env (default: `smoke`):

| Profile  | VUs | Duration | Use case                  |
| -------- | --- | -------- | ------------------------- |
| `smoke`  | 1   | 30s      | CI sanity check; <1 min   |
| `load`   | 20  | 5m       | Sustained typical traffic |
| `stress` | 100 | 2m       | Peak / breakage discovery |

### Thresholds

REST (`http_req_duration p(95)<2000`, `http_req_failed rate<0.01`, `iteration_duration p(95)<5000`).
WebSocket (`ws_connecting p(95)<200`, `ws_msgs_received count>100`, `room_join_success_rate rate>0.99`).

Threshold breach → k6 exits non-zero → CI fails.

### Local install

- Windows: `winget install k6` (or `choco install k6`)
- macOS: `brew install k6`
- Linux: see `https://k6.io/docs/get-started/installation/`

Minimum k6 version: **0.50.0** (WebSocket v2 API).

### CI install (Patch-10)

Phase 9 wires `grafana/setup-k6-action@v1` into `.github/workflows/github-actions-ci-pipeline-lint-unit-coverage-e2e-load-smoke.yml`. Pinned to `@v1` (semver-stable); bumps to `@v2` go through a dedicated PR.

## CI integration (Phase 9)

The pipeline lives in `.github/workflows/github-actions-ci-pipeline-lint-unit-coverage-e2e-load-smoke.yml` and runs on PRs + pushes to `master`/`main` (including the 768px ribbon responsive specs inside `e2e-chromium` shards).

| Job                         | Tool / Command                                                                 | Notes / Scope                                       | Gate?                               |
| --------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------- | ----------------------------------- |
| `lint`                      | `eslint` + `npm run docs:verify`                                               | Workspace lint + fact-check                         | yes                                 |
| `unit-coverage`             | `vitest` + v8 (`npm run test:coverage`)                                        | Coverage thresholds                                 | yes — coverage thresholds           |
| `vitest-performance-budget` | `npm run test:ci-budget`                                                       | CI budget (`config/vitest/performance-budget.json`) | yes                                 |
| `build`                     | `npm run build` (Vite client build)                                            | Produces attested `client-dist-v1-<sha>`            | yes                                 |
| `e2e-chromium` (×4 shards)  | Playwright in `mcr.microsoft.com/playwright:v1.63.0-jammy`                     | `--project=chromium --shard=N/4`                    | yes — 0 fail                        |
| `e2e-pptx-import`           | Playwright `--project=chromium-pptx-import`                                    | `workers: 1`                                        | yes                                 |
| `e2e-live`                  | Playwright `--project=chromium-live`                                           | `workers: 1`                                        | yes                                 |
| `e2e-mobile`                | Playwright `--project=mobile-chromium`                                         | Tablet/mobile touch a11y spec                       | yes                                 |
| `e2e-visual`                | Playwright `--project=chromium-visual`                                         | Linux baseline only                                 | yes — snapshot drift                |
| `pptx-corpus-metrics`       | `npm run test:pptx:corpus-metrics`                                             | PPTX semantic + round-trip corpus                   | yes                                 |
| `load-smoke`                | `grafana/setup-k6-action@v1`                                                   | k6 REST + WebSocket smoke (`127.0.0.1`)             | yes                                 |
| `docker-artifact`           | Docker `production-prebuilt` + `scripts/ci/qualify-docker-runtime.sh`          | Image runtime qualification + attestation           | yes                                 |
| `container-supply-chain`    | Syft `1.52.0` + Trivy `0.74.0` + `verify-container-supply-chain.js`            | SBOM + vulnerability receipt                        | yes                                 |
| `required-checks`           | `scripts/ci/required-checks.mjs`                                               | Fan-in summary across 13 blocking jobs              | yes — fan-in gate                   |
| `feature-coverage-gate`     | `npm run matrix:gate` + `git diff --exit-code docs/feature-coverage-matrix.md` | Matrix & drift check                                | no — warn-first                     |
| `linux-ci-receipt`          | `scripts/ci/release-receipt-workflow.mjs`                                      | Push-only qualification receipt upload              | push-only (after `required-checks`) |

The fail-closed fan-in contract belongs to [`scripts/ci/required-checks.mjs`](../scripts/ci/required-checks.mjs). Prefer requiring `Required checks summary` instead of every shard context so branch protection does not drift when shards are renamed.

### Release-confidence lanes

Current lane ownership is maintained here as evergreen release evidence. Archived plan reports can provide provenance, but they are not the only contract source.

| Lane                | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Promotion rule                                                                                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR fast lane        | lint, focused unit/contract checks, matrix gate signal                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Keep practical for PR feedback; new gates start warn-first                                                                                                                   |
| Merge full lane     | coverage, build, Playwright shards, visual, PPTX corpus, k6 smoke                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Promote after two consecutive green CI runs                                                                                                                                  |
| Release strict lane | `release-target-policy-v5`: Linux CI receipt (7 gates incl. Docker + supply-chain advisory + attestation), automated Linux PPTX importer corpus & full browser audit, GitHub-hosted Windows NSIS/portable packaging (`electron-runtime-closure`, optional Authenticode or disclosed `authenticode-unsigned` + SHA-256, GitHub Actions SLSA `attestation`), load profile, manual checklist; physical Windows OfficeCLI (`officecli-physical`) and PowerPoint visual-oracle G5 (`fidelity-powerpoint`) are not selected for v1.19.0 | Blocks release signoff, not every PR; PPTX import/export is qualified by the automated Linux corpus and browser suite only (no pixel-perfect PowerPoint compatibility claim) |

#### Non-functional gate ownership

| Gate                    | Lane                | Local reproduction                                                                                                                                        |
| ----------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visual snapshots        | Merge full lane     | `npx playwright test tests/e2e/visual/ tests/e2e/visual-regression.spec.js --project=chromium-visual` in the pinned Linux Playwright container            |
| Keyboard/axe/touch a11y | Merge full lane     | `npx playwright test tests/e2e/a11y/ --project=chromium` and `PLAYWRIGHT_MOBILE_CHROMIUM=1 npx playwright test tests/e2e/a11y/ --project=mobile-chromium` |
| k6 smoke                | Merge full lane     | `npm run test:load:api:smoke` and `npm run test:load:ws:smoke` against loopback only                                                                      |
| k6 load/stress profiles | Release strict lane | `npm run test:load:api:load`, `npm run test:load:ws:load`, and stress variants after operator approval                                                    |

#### Branch protection mapping

Branch protection changes are operator-only. Prefer requiring `Required checks summary`; avoid pinning every shard context unless there is a deliberate repository policy change.

Operator action required: do not require `Feature coverage gate (warn-first, non-required)` until two consecutive green CI runs are recorded. Treat adding any job to `required-checks.needs` as an operator-approved required-check behavior change, even when the protected context name stays `Required checks summary`.

#### Rollback path

If a newly promoted gate blocks unrelated work, remove only the new job from `required-checks.needs`, keep the job running as warn-first, document the failed context, and re-promote only after two consecutive green target-branch CI runs.

#### Quarantine policy

Flaky or infrastructure-bound checks stay non-required until they have a deterministic local reproduction path and a documented owner. Do not hide failures by deleting capability IDs or weakening assertions.

#### Secret and artifact scanning

Before publishing release artifacts or sharing reports, run:

```bash
rg --no-ignore --hidden -n "(api[_-]?key|secret|token|password|BEGIN (RSA|OPENSSH|PRIVATE) KEY)" plans/ playwright-report/ test-results/ coverage/ dist/ dist-electron/ server/data/ server/uploads/
```

The scan must report no real credentials. Redact or delete generated artifacts before sharing if it finds sensitive local data.

Manual release smoke lives in `docs/manual-smoke-checklist.md`. Keep it under 45 minutes and map every row to a capability ID or explicit manual-only risk.

#### Release evidence boundaries

Release-Blocking MVP coverage is the automated merge full lane plus the manual smoke checklist. Contract-Only Coverage remains explicit for external AI/sync/GitHub/rclone/provider behavior where real credentials are not allowed in CI. A full Playwright suite pass is required for release confidence, but feature-matrix PASS counts only prove capability-tagged behavior, not every user workflow.

History restore must remain authorable without reloading: a fresh GET can mask stale in-memory generation state. The restore lifecycle owner is [use-editor-server-state-controller.js](../client/src/hooks/editor-controller/use-editor-server-state-controller.js); native restore→edit→save and subsequent reload evidence are separate from backend restore success. Pending package-projection refusals must remain visible, not be bypassed to qualify edited export.

### Coverage gate

The enforced coverage floors belong to [`vitest.config.mjs`](../vitest.config.mjs). A failed gate is not repaired by lowering them; threshold changes require a dedicated review rather than a verification workaround.

E2E file-size and observable-wait policies are enforced by [`eslint.config.mjs`](../eslint.config.mjs), including the existing bounded status-polling exceptions.

### Node runtime options

The engine contract is owned by [`package.json`](../package.json). Its supported Node defaults permit synchronous ESM loading, required by the shared Markdown renderer. An inherited `NODE_OPTIONS=--no-experimental-require-module` disables that capability; an `ERR_REQUIRE_ESM` under that explicit opt-out is not evidence that the default runtime is incompatible.

Inspect `node -e "console.log(process.version, process.features.require_module, process.env.NODE_OPTIONS)"` before changing parser dependencies or synchronous export APIs. Isolate inherited options in the test process; do not silently rewrite user or machine environment settings.

### Visual baselines: Linux-only via Docker

The Playwright container pin in [`runtime-versions.json`](../runtime-versions.json) selects the Linux snapshot environment; Windows / macOS snapshots are not substitutes. Regenerate baselines with that pin:

```bash
docker run --rm -v "${PWD}:/work" -w /work \
  "$(node -p "require('./runtime-versions.json').playwrightImage")" \
  bash -lc "npm ci && npx playwright test tests/e2e/visual/ tests/e2e/visual-regression.spec.js --update-snapshots"
```

Then commit only files under `tests/e2e/visual/*-snapshots/` and `tests/e2e/visual-regression.spec.js-snapshots/`.

If Docker is unavailable, use the manual GitHub Actions fallback above after the workflow exists on the default branch.

### Local dev parity

```bash
npm run lint
npm run test:coverage
npm run build
npm run test:e2e          # default chromium project
npx playwright test --project=chromium-live
npx playwright test --project=mobile-chromium  # requires PLAYWRIGHT_MOBILE_CHROMIUM=1
npm run test:load:api:smoke
npm run test:load:ws:smoke
```

These commands map 1:1 to CI jobs so red builds are reproducible.
