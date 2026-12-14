# Testing

> What is the project's testing strategy?

## Testing Levels

The project uses three levels of testing:

### 1. Unit Tests (Vitest)

Each package runs unit tests with Vitest using a `vitest.config.mjs` that merges the package's
Vite configuration. This keeps test transforms and path aliases aligned with production. Core,
React, and macromolecules use the `happy-dom` environment; standalone uses `node`. jsdom is not
a dependency: if it were installed, Paper.js would build a canvas-less jsdom window on the server
and break the `example-ssr` prerender. `packages/vitest.happy-dom.setup.mjs` runs first in those
three packages and corrects happy-dom where tests depend on it: it removes happy-dom's `getBBox`,
so stubs on `SVGElement.prototype.getBBox` apply, and makes `MutationObserver`'s `attributeFilter`
case-sensitive.

- **ketcher-core**: `packages/ketcher-core/__tests__/` and
  `packages/ketcher-core/src/**/__tests__/` (the former Jest `testMatch` also required
  `*.spec`/`*.test` filenames with `.ts` or `.js` extensions)
- **ketcher-react**: `packages/ketcher-react/src/**`
- **ketcher-macromolecules**: `packages/ketcher-macromolecules/src/**`
- **ketcher-standalone**: `packages/ketcher-standalone/__tests__/`

Mocking: mock only system boundaries. Ketcher exception: in a component test, a hook that is the only way the component reaches a boundary counts as the boundary. Example: `useSettings` in `ketcher-react` is the only way components reach browser storage. Mock that hook at the top of the test file and keep every other module of the package real.

Build core before testing the other packages: `npm run build:core`.

Run the package test scripts for all four packages: `npm run test` (from root).
Run one package's unit tests: `npm run test:unit --workspace=packages/<package-name>`.
Run type checks: `npm run test:types` (from root).

### 2. End-to-End Tests (Playwright)

All E2E tests live in `ketcher-autotests/`. This is a separate npm workspace.

- **Framework**: Playwright (`@playwright/test` ^1.59.1)
- **Browser**: Chromium only (headless)
- **Config**: `ketcher-autotests/playwright.config.ts`
- **Test file naming**: `*.spec.ts`; a spec written for a specific ticket is prefixed with the ticket id — `9370-edit-library-monomer.spec.ts`, `8852-preset-structure-additions.spec.ts`. Specs covering general (non-ticket) behavior keep a plain descriptive name.

### 3. Type Checking

TypeScript type checks run separately per package: `npm run test:types --workspaces`

### 4. Published Package Metadata

After `npm run build`, run `npm run check:package-metadata` to pack all four publishable
workspaces and check each tarball with `publint` (errors) and Are The Types Wrong. The CI build job
runs the same check, so it validates packed files rather than workspace links.

`ketcher-core` currently has no `exports` map, so this check cannot catch problems in a future
core exports map. Add a packed-consumer type-resolution assertion if one is introduced.

ATW's `unexpected-module-syntax` rule is ignored for the ESM `.js` entries in standalone,
macromolecules, and react: all declare Node 24.20+ (which detects their module syntax), while
ATW's Node 16 profile flags the ambiguous extensions. The macromolecules `Editor.d.ts` also
imports an unshipped `theme.less`; its `internal-resolution-error` is a separate declaration
packaging defect. The two packages' CSS export paths are excluded from
ATW's JS/type analysis; `publint` still checks their packed tarballs. The packed Vite/webpack
consumer check covers the standalone entries.

---

## E2E Test Architecture

### Directory Layout

| Path                                               | Purpose                                                                                                   |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `ketcher-autotests/constants/`                     | Top-level constants: URLs, mode names, env key names                                                      |
| `tests/fixtures/fixtures.ts`                       | Merged root fixture — always import `test`/`expect` from `@fixtures`                                      |
| `tests/fixtures/coreFixtures.ts`                   | Page lifecycle: `createPage`, `closePage`, `ketcher` worker state                                         |
| `tests/fixtures/commonPageObjectFixtures.ts`       | Toolbar POMs injected as worker fixtures                                                                  |
| `tests/fixtures/utilsFixtures.ts`                  | Utility helpers (`clearLocalStorage`, `resetZoomLevelToDefault`, …) as fixtures                           |
| `tests/fixtures/canvas/moleculesCanvasFixtures.ts` | `MoleculesCanvas` (beforeEach cleanup) + `initMoleculesCanvas` (beforeAll init)                           |
| `tests/fixtures/canvas/flexCanvasFixtures.ts`      | `FlexCanvas` + `initFlexCanvas`                                                                           |
| `tests/fixtures/canvas/snakeCanvasFixtures.ts`     | `SnakeCanvas` + `initSnakeCanvas`                                                                         |
| `tests/fixtures/canvas/sequenceCanvasFixtures.ts`  | `SequenceCanvas` + `initSequenceCanvas`                                                                   |
| `tests/pages/common/`                              | Shared toolbar and dialog POMs (`CommonTopLeftToolbar`, `SaveStructureDialog`, …)                         |
| `tests/pages/macromolecules/`                      | Macromolecule editor POMs (`Library`, `MacromoleculesTopToolbar`, …)                                      |
| `tests/pages/molecules/`                           | Micromolecule editor POMs (`BottomToolbar`, `TopRightToolbar`, …)                                         |
| `tests/pages/constants/`                           | Typed enum constants per UI area (monomer names, layout modes, file formats, …)                           |
| `tests/utils/canvas/`                              | Canvas interactions: screenshots, drag-select, atom/bond locators                                         |
| `tests/utils/canvas/createMonomer/`                | Monomer-creation-wizard canvas utilities (e.g. `markAtomAsConnectionPoint`) — wizard-only actions live here, not in the generic `canvas/atoms/` dir |
| `tests/utils/clicks/`                              | Mouse helpers: `clickOnCanvas`, `dragMouseTo`, coordinate utilities                                       |
| `tests/utils/common/loaders/`                      | Async wait helpers: `waitForRender`, `waitForPageInit`, `waitForIndigoToLoad`, `waitForSpinnerFinishedWork` |
| `tests/utils/files/`                               | File I/O: `openFile`, `verifyFileExport`, `saveToFile`, `receiveFileComparisonData`                       |
| `tests/utils/formats/`                             | Ketcher API wrappers: `getKet`, `getMolfile`, `getSmiles`, `setMode`, …                                   |
| `tests/utils/keyboard/`                            | Keyboard helpers: `deleteByKeyboard`, `undoByKeyboard`, `resetZoomLevelToDefault`                         |
| `tests/utils/macromolecules/`                      | Monomer/bond helpers: `getMonomerLocator`, `bondTwoMonomers`, `connectMonomersWithBonds`                  |
| `tests/utils/selectors/`                           | Structure selection utilities                                                                             |
| `tests/utils/testAnnotations/`                     | `markResetToDefaultState` / `processResetToDefaultState`                                                  |
| `tests/specs/`                                     | All test files (`*.spec.ts`)                                            |
| `tests/test-data/`                                 | Test fixture files (`.ket`, `.mol`, `.rxn`, `.png`, …); paths are relative to this dir                    |
| `tests/typings.d.ts`                               | Global type augmentation: `window.ketcher: Ketcher`                                                       |

### Path Aliases (tsconfig.json)

| Alias                         | Resolves to                  |
| ----------------------------- | ---------------------------- |
| `@fixtures`                   | `tests/fixtures/fixtures.ts` |
| `@utils`                      | `tests/utils/index.ts`       |
| `@utils/*`                    | `tests/utils/*`              |
| `@tests/*`                    | `tests/*`                    |
| `@constants` / `@constants/*` | `constants/`                 |

Always use these aliases. Never use relative `../../` paths from test files.

The keyboard clipboard helpers wait for `copyOrCutComplete` or `pasteComplete`
when operating on the editor canvas in micro and macro modes. Native editing
fields use the browser's clipboard handling instead. These events report that
the handler finished, not that the pasted structure was valid.

---

## How to Run E2E Tests

### Prerequisites

1. Build and serve Ketcher from repo root:
   ```sh
   npm ci
   npm run build
   npm run serve        # default port 4002
   ```

### Run Commands (from `ketcher-autotests/`)

```sh
# Run in debug mode (opens Playwright UI)
npm run test:debug -- /path-to-test-file.spec.ts
or
npm run test:debug -- /path-to-test-file.spec.ts:line-number

```

### Docker (snapshot generation)

Snapshots are OS-specific. Always generate and commit Linux snapshots via Docker:

```sh
npm run docker:build         # Build images
npm run docker:test          # Run chromium project
npm run docker:test-popup    # Run chromium-popup project
npm run docker:update file_name:N   # Regenerate single test snapshot
npm run docker:update-popup file_name:N   # Regenerate single test snapshot
```

Install Docker Desktop for the host OS as the [autotests README](../../ketcher-autotests/README.md) says (macOS, Windows, Linux), and create `ketcher-autotests/.env` from `.env.example`, which has `DOCKER=true`. Where Docker Desktop cannot run (it needs an admin password and a window, and a headless agent session has neither), Colima gives the same Docker on macOS: `brew install colima docker docker-compose`, then `colima start --vm-type vz --cpu 6 --memory 12 --disk 60`. The scripts call the `docker-compose` binary.

Containers run on the host's architecture, and Chromium does not survive amd64 emulation on an arm64 host: QEMU crashes it (`rcu_read_unlock` assertion), and Rosetta may be missing (`arch -x86_64` fails with "Bad CPU type"). CI runners are amd64. Leave `DOCKER_DEFAULT_PLATFORM` unset.

- On an amd64 host the images should match CI's.
- On an arm64 host (Apple Silicon) the images are arm64. On the spec checked they drew the same differing-pixel counts as CI (36 and 19 pixels). Run one failing spec on `<base>` and on the branch before you regenerate a batch.

`npm run docker:update file_name:N` regenerates one spec. To regenerate a list, call `docker-compose run --rm autotests bash /app/test_run.sh --project=<project> --update-snapshots=changed` with the specs as arguments, and check the count first with `--list`. This avoids `GENERATE_DATA=true`, which `npm run docker:update` sets and which rewrites files under `tests/test-data/`.

Docker tests use the standalone build served inside the container at
`http://127.0.0.1:4002`, a secure context for clipboard access. Set
`DOCKER_KETCHER_URL` to test an external deployment instead; clipboard tests
require an HTTPS URL.

### Local run caveats

- **Verify the served build contains the change under test** before running bug-fix E2E specs — rebase onto latest master, rebuild and re-serve. A control that is enabled but does nothing can mask a fix that isn't actually in the build.
- **Screenshot/snapshot tests only pass where Linux baselines exist.** On macOS they fail with `A snapshot doesn't exist … -darwin.png` because baselines are generated via Docker. Run the screenshot suite through Docker (or CI); don't treat local `-darwin.png` misses as real regressions.
- **`GENERATE_DATA=true` rewrites many expected files** under `tests/test-data/`. If that was unintended, restore them with `git checkout`.

### Playwright Projects

| Project name     | Test match                               | Viewport | Base URL       |
| ---------------- | ---------------------------------------- | -------- | -------------- |
| `chromium`       | everything except `**/Chromium-popup/**` | 1280×720 | full-scale URL |
| `chromium-popup` | `**/Chromium-popup/**` only              | 1280×720 | popup URL      |

Important! Always create new tests in chromium-popup project. chromium project is for legacy tests only.

---

## Fixture System

All tests import `test` and `expect` from `@fixtures`, not from `@playwright/test` directly.

```ts
import { test, expect, Page } from '@fixtures';
```

### Two Page-Sharing Patterns

#### Pattern A — shared page per suite (recommended for speed)

Uses `initFlexCanvas` / `initMoleculesCanvas` etc. to create one page for the whole `describe` block. Canvas cleanup happens inside the canvas fixture's `afterEach`-equivalent.

```ts
let page: Page;

test.beforeAll(async ({ initFlexCanvas }) => {
  page = await initFlexCanvas();
});

test.beforeEach(async ({ FlexCanvas: _ }) => {
  // _ triggers canvas fixture: clear canvas, reset zoom, clear localStorage
});

test.afterAll(async ({ closePage }) => {
  await closePage();
});

test('some test', async () => {
  // use outer `page` variable — no page argument
});
```

**When to use**: The default for every suite, also for small ones.

#### Pattern B — per-test page (simpler, but slower)

Uses `{ page }` from Playwright fixture directly with `waitForPageInit` in `beforeEach`.

```ts
test.beforeEach(async ({ page }) => {
  await waitForPageInit(page);
  await CommonTopRightToolbar(page).turnOnMacromoleculesEditor();
});

test('some test', async ({ page }) => {
  // page argument used directly
});
```

**When to use**: Only for API tests and low-level cases without a canvas preset, and for tests that assert on undo/redo stack depth or boundaries or otherwise need a fully clean editor state (see below).

**Choosing between A and B.** Pattern A reuses one page for the whole suite, so it is fast — but the canvas fixtures only reset the canvas, zoom, localStorage and settings; they do **not** fully reset the undo/redo history (some cleanup steps leave entries behind), and other subtle editor state can persist across tests. Use Pattern B when a test asserts on undo/redo stack depth or boundaries, or otherwise depends on a fully clean editor state — the extra per-test page-init cost is worth the isolation.

### Canvas Fixtures (what they do)

Flex-mode import and clipboard helpers must finish placement before tests interact with imported structures. `PasteFromClipboardDialog.addToCanvas()` confirms the structure preview at the canvas center by default; `pasteFromClipboardByKeyboard()` confirms it at its current position. Both accept `commitPreview: false` for tests that exercise the ghost itself. In Flex mode they wait for the preview to appear, because it can be created asynchronously after a clipboard read or format conversion; checking visibility only once leaves the ghost to be committed by the test's next click. Neither adds a placement click in Snake, Sequence, molecules mode, or when no structure preview appears. Do not use the Add to Canvas button alone to prepare a committed Flex structure.

The preview contains monomer and atom elements too, so finding a matching SVG element does not prove that import has been committed. Wait for the preview to be removed before dragging, bonding, exporting, or asserting undo/redo. Visual baselines may also depend on the old import placement; inspect differences rather than increasing snapshot tolerances.

For deterministic placement in Flex, use `moveMonomerToPosition(page, monomer, x, y)`. It grips the center of the monomer's `shape`, not the surrounding group whose bounds include labels and hover decorations. Coordinates are absolute page pixels and specify the center of the body bounding box. The helper rejects pending previews and verifies the final center within half a CSS pixel (browser mouse-coordinate rounding). It is intended for free placement, not snapping or dragging a connected chain to an approximate position; the existing `moveMonomer` gesture helper remains unchanged for those interactions.

| Fixture           | `beforeEach` setup                                                                   | `afterEach` teardown                                                   |
| ----------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `MoleculesCanvas` | Switch to micro editor, clear canvas, reset zoom, reset settings, clear localStorage | —                                                                      |
| `FlexCanvas`      | Switch to macro editor, select Flex layout                                           | Clear canvas, Escape, wait for banners, reset zoom, clear localStorage |
| `SnakeCanvas`     | Switch to macro editor, select Snake layout                                          | (similar to Flex)                                                      |
| `SequenceCanvas`  | Switch to macro editor, select Sequence layout                                       | (similar to Flex)                                                      |

**Caveat — history entries from fixture cleanup:** the `resetSettingsValuesToDefault` step of the canvas fixtures leaves **one entry in the undo/redo stack** (verified 2026-10-09: `clearCanvas` and `resetZoomLevelToDefault` leave none). Tests that assert undo/redo stack boundaries (e.g. "undo button disabled at history start") must account for this extra entry — loop until the button is disabled rather than hardcoding the expected undo count.

### `initXxxCanvas` Worker Fixtures

Each canvas fixture also provides an `initXxxCanvas` worker fixture that creates a fresh page already initialized in the right mode. Used only in `test.beforeAll`.

### Choosing a Canvas Fixture

- Start a suite with the `init<Mode>Canvas` fixture for the mode it begins in: `initMoleculesCanvas` (Molecules), `initFlexCanvas` (Macromolecules Flex), `initSnakeCanvas` (Snake), or `initSequenceCanvas` (Sequence).
- Do not call `waitForPageInit(page)` in a suite that uses an `init*Canvas` fixture. The fixture already opens the app and sets the mode.
- For API tests and low-level cases that should not use a canvas preset, take the `page` fixture and call `waitForPageInit(page)` (Pattern B).
- Prefer one `test.describe()` per file, with `let page: Page;` at file scope.
- If a test changes the mode, restore the default with the matching canvas fixture in `test.afterEach`, for example `test.afterEach(async ({ SnakeCanvas: _ }) => {});`.
- If a test must run on a canvas other than the suite's default, pass that canvas fixture as a test parameter, for example `async ({ FlexCanvas: _ })`. Do not switch the mode by hand at the start of the test.

**Good**

```ts
let page: Page;

test.describe('Snake layout', () => {
  test.beforeAll(async ({ initSnakeCanvas }) => {
    page = await initSnakeCanvas();
  });

  test.afterAll(async ({ closePage }) => {
    await closePage();
  });

  test('Case 1 - Example title', async () => {
    // test steps
  });
});
```

**Bad**

```ts
test.beforeAll(async ({ initSnakeCanvas }) => {
  page = await initSnakeCanvas();
  await waitForPageInit(page);
});
```

---

## Page Object Model (POM)

All UI interactions **and assertions** go through POM objects and repo helpers. Test files never hold raw locators for reusable UI elements, including state checks. See [Selector Order](#selector-order) for how to pick a locator.

### POM Style: factory function, not class

POMs are plain factory functions that return objects with named locators and methods:

```ts
export const CommonTopLeftToolbar = (page: Page) => {
  const locators = {
    clearCanvasButton: page
      .getByTestId('clear-canvas')
      .filter({ has: page.locator(':visible') }),
    // …
  };

  return {
    ...locators,

    async clearCanvas() {
      await locators.clearCanvasButton.click();
    },
    // …
  };
};

export type CommonTopLeftToolbarType = ReturnType<typeof CommonTopLeftToolbar>;
```

### Selector Order

Pick the first option that exists:

1. A method or locator the page object already exposes, such as `CommonTopLeftToolbar(page).undoButton`.
2. A repo helper, such as `getAtomLocator`, `getMonomerLocator`, or `getAbbreviationLocator`.
3. A new locator in a page object file under `tests/pages/`, built with `getByTestId`.

`getByTestId` appears only inside page objects. Test files under `tests/specs/` do not use `page.getByTestId`, `page.locator`, or other raw locators for reusable UI, and helpers under `tests/utils/` reach the UI through page objects. Use `page.evaluate(...)` only for Ketcher API calls, localStorage checks, and browser APIs that no helper wraps.

**Good**

```ts
await expect(CommonTopLeftToolbar(page).undoButton).toBeDisabled();
```

**Bad**

```ts
await expect(page.getByTestId('undo')).toBeDisabled();
```

### Locator Best Practices

- **Inside POM files, prefer `getByTestId`** over CSS selectors, text, or role selectors where `data-testid` attributes exist.
- Filter for visible elements: `.filter({ has: page.locator(':visible') })` when a testId can match multiple elements (e.g. dual-mode toolbars).
- Use `.nth(index)` only when there is genuinely more than one expected match.
- Avoid `page.locator('.css-class')` in new POMs — CSS classes are unstable.

### POM File Locations

| Area                  | Path                                        |
| --------------------- | ------------------------------------------- |
| Shared toolbars       | `tests/pages/common/`                       |
| Macromolecule editor  | `tests/pages/macromolecules/`               |
| Micromolecule editor  | `tests/pages/molecules/`                    |
| Typed constants/enums | `tests/pages/constants/<area>/Constants.ts` |
| Monomer enum catalogs | `tests/pages/constants/monomers/`           |

### Page Objects and Helpers

- Reuse the page objects and helpers in `tests/pages` and `tests/utils` before writing new code. Do not copy a selector that a page object already has; call the page object.
- When one is missing, add a reusable file under `tests/pages/...` or `tests/utils/...`. Add a helper only when more than one test uses it; one-off steps stay in the test.
- Keep selector chains out of specs. Wrap them in a page object method and call the method.
- Canvas mode: switch with `CommonTopRightToolbar(page).turnOnMacromoleculesEditor()` or `turnOnMicromoleculesEditor()`, not raw mode-switcher clicks. Layout and polymer type: `MacromoleculesTopToolbar(page).selectLayoutModeTool(LayoutMode.Flex | Snake | Sequence)`, `rna()`, `dna()`, `peptides()`.
- Reload and state persistence: `pageReload(page)`, `pageReloadMicro(page)`, and `clearLocalStorage(page)` from `@utils/common/helpers`.
- Loading structures: `openFileAndAddToCanvasAsNewProject`, `openFileAndAddToCanvasAsNewProjectMacro`, `pasteFromClipboardAndAddToCanvas`, `pasteFromClipboardAndAddToMacromoleculesCanvas`.
- Selection and keyboard: `selectAllStructuresOnCanvas`, `copyToClipboardByKeyboard`, `pasteFromClipboardByKeyboard`, `undoByKeyboard`, and related helpers.
- Locating rendered objects: `getAtomLocator`, `getMonomerLocator`, `getAbbreviationLocator`.
- Dialogs, toolbars, context menus, and library interactions go through page objects under `tests/pages/...`.

**Good**

```ts
await ContextMenu(page, targetAtom).click(MonomerOption.Copy);
```

**Bad**

```ts
await page.getByTestId('context-menu').getByText('Copy').click();
```

---

## Key Utility Functions

### Initialization / Loading

| Function                               | Purpose                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------- |
| `waitForPageInit(page)`                | Navigate to `''`, wait for `window.ketcher`, wait for Indigo button enabled |
| `waitForKetcherInit(page)`             | Wait for `window.ketcher` to exist                                          |
| `waitForIndigoToLoad(page)`            | Wait for aromatize button to be enabled (Indigo WASM ready)                 |
| `waitForRender(page, cb)`              | Listen before `cb`, then wait up to 260 ms after `cb` for `renderComplete`  |
| `waitForCanvasModeSwitch(page, cb, mode, ketcherId)` | Listen before `cb`; wait for canvas switch completion for that editor and mode |
| `waitForLayoutModeSwitch(page, cb, mode, ketcherId)` | Listen before `cb`; wait for Flex/Snake/Sequence switch completion for that editor and mode |
| `waitForSpinnerFinishedWork(page, cb)` | Listen before `cb`; wait for `renderComplete` and all loading spinners to detach |

Canvas and layout switch helpers resolve on their dedicated completion events,
without a fixed render delay. They fail after 30 seconds if no matching event
arrives, and remove their listener when the action fails or the wait finishes.
The toolbar methods also wait for their dropdown to close after the switch.
Canvas mode completion alone does not mean the mode menu's backdrop has stopped
intercepting pointer events. Callers should not add a fixed delay or an outer
`waitForRender` for those switches.

### Canvas Screenshots

| Function                                                                  | Purpose                                  |
| ------------------------------------------------------------------------- | ---------------------------------------- |
| `takeEditorScreenshot(page)`                                              | Screenshot of the visible canvas element |
| `takePageScreenshot(page)`                                                | Full page screenshot                     |
| `takeElementScreenshot(page, locator)`                                    | Screenshot of a specific element         |
| `takeMonomerLibraryScreenshot(page)`                                      | Screenshot of the monomer library panel  |
| `takeEditorScreenshot(page, { hideMacromoleculeEditorScrollBars: true })` | Hides scrollbars before screenshotting   |

All screenshot functions accept `maxDiffPixelRatio` and `maxDiffPixels` options for tolerance.

`takeTopToolbarScreenshot(page)` captures the top toolbar. In macromolecule mode the screenshot helpers already handle padding, masking, hidden preview popups, and hidden scrollbars; do not re-implement those in a test.

### File I/O

| Function                                                       | Purpose                                                                      |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `openFileAndAddToCanvas(page, filename)`                       | Open file via dialog, add to canvas at center                                |
| `openFileAndAddToCanvasAsNewProject(page, filename)`           | Open file as new project                                                     |
| `openFileAndAddToCanvasMacro(page, filename, structureFormat)` | Open file with explicit format selection                                     |
| `verifyFileExport(page, expectedFilename, fileType)`           | Export from Ketcher API, compare to stored expected file                     |
| `receiveFileComparisonData(...)`                               | Low-level: get file content from Ketcher API + read expected file            |
| `saveToFile(filename, data)`                                   | Write expected file (only when `GENERATE_DATA=true`; `--update-snapshots` alone does not reach the Playwright workers) |

All test data files live in `tests/test-data/`. Paths passed to these helpers are **relative to that directory**.

### Mouse / Keyboard

| Function                              | Purpose                                                     |
| ------------------------------------- | ----------------------------------------------------------- |
| `clickOnCanvas(page, x, y, { from })` | Click at canvas-relative coordinates; wraps `waitForRender` |
| `clickInTheMiddleOfTheCanvas(page)`   | Click at canvas center                                      |
| `dragMouseTo(page, x, y)`             | Mouse down → move → up with `waitForRender`                 |
| `copyToClipboardByKeyboard(page)`     | Ctrl+C wrapped in `waitForSpinnerFinishedWork`              |
| `pasteFromClipboardByKeyboard(page)`  | Ctrl+V wrapped in `waitForSpinnerFinishedWork`              |
| `undoByKeyboard(page)`                | Ctrl+Z wrapped in `waitForRender`                           |
| `redoByKeyboard(page)`                | Ctrl+Shift+Z wrapped in `waitForRender`                     |
| `deleteByKeyboard(page)`              | Delete key wrapped in `waitForRender`                       |
| `keyboardPressOnCanvas(page, key)`    | Generic key press wrapped in `waitForRender`                |
| `resetZoomLevelToDefault(page)`       | Ctrl+0 wrapped in `waitForRender`                           |

### Macromolecule Utilities

| Function                                               | Purpose                                                           |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `Library(page).dragMonomerOnCanvas(monomer, { x, y })` | Drag monomer from library to canvas coordinates; navigates to the monomer's tab/section itself            |
| `getMonomerLocator(page, monomerOrOptions)`            | Locate monomer on canvas by alias, type, or ID                    |
| `bondTwoMonomers(page, m1, m2, ap1?, ap2?)`            | Draw a bond between two monomers; handles attachment point dialog |
| `bondTwoMonomersPointToPoint(page, m1, m2, ap1, ap2)`  | Bond with explicit attachment points                              |
| `connectMonomersWithBonds(page, names[], bondType)`    | Bond a sequence of monomers by alias                              |
| `moveMonomer(page, monomer, x, y)`                     | Select and drag a monomer                                         |

`Library` page-object methods that act on a monomer card (`dragMonomerOnCanvas`, `hoverMonomer`, `selectMonomer`, `openMonomerCardMenu`, …) navigate to the monomer's tab/section themselves via `goToMonomerLibraryLocation`. Tests must not pre-navigate with `switchToPeptidesTab()` / `goToMonomerLibraryLocation()` before calling them — that is redundant and hides which method owns the navigation. Navigate explicitly only when the test itself asserts on a library card (e.g. checking that a new entry appeared in a specific tab).

### Monomer Enum Catalogs

Monomers are defined as typed enum groups under `tests/pages/constants/monomers/`:

```ts
import { Peptide } from '@tests/pages/constants/monomers/Peptides';
import { Sugar } from '@tests/pages/constants/monomers/Sugars';
import { Base } from '@tests/pages/constants/monomers/Bases';
import { Chem } from '@tests/pages/constants/monomers/Chem';
import { Preset } from '@tests/pages/constants/monomers/Presets';

// Usage:
await Library(page).dragMonomerOnCanvas(Peptide.Tza, { x: 300, y: 300 });
const peptide1 = getMonomerLocator(page, Peptide.Tza).nth(0);
```

Each entry has `{ alias, testId }`. Always use these enums — never hardcode monomer strings.

### Editor-mode content-creation caveats

- **Micro mode — placing atoms:** use the `addAtoms(page, atom, points)` helper (`@utils/canvas/atoms/addAtoms`) — it selects the element tool once, clicks each point in turn (the tool stays active between clicks), then presses Escape and moves the mouse away. Note: typing an element symbol on the canvas does *not* place an atom; it only selects that element in the periodic-table panel.
- **Macro mode — adding monomers depends on the layout mode.** The way you place monomers/bases differs by the selected layout (`LayoutMode.Flex` / `Snake` / `Sequence`):
  - **Flex & Snake:** drag from the library with `Library(page).dragMonomerOnCanvas(monomer, { x, y })`.
  - **Sequence:** dragging from the library is not available. Add monomers by clicking on monomer card in library.

---

## Good Practices to Follow

### Async / Timing

1. **Wrap canvas-mutating actions in `waitForRender` only when they are expected to emit `renderComplete`** or use a higher-level utility that already does this. For actions with a different completion signal, such as a ghost element becoming visible, wait for that signal instead of using a no-op `waitForRender` as a barrier.
2. **Use `waitForSpinnerFinishedWork`** whenever the action triggers a loading spinner (file open, save, structure check).
3. **Use `waitFor({ state: 'visible' })`** or `waitFor({ state: 'detached' })` to assert element presence/absence. Avoid polling with `waitForTimeout`.

### Selectors

4. **Select through page objects and helpers.** Test files call their methods; `getByTestId` lives inside page objects. It is stable and maps to `data-testid` attributes in the source. See [Selector Order](#selector-order).
5. **Use monomer enum constants** (e.g. `Peptide.Tza`) and UI enum constants (e.g. `LayoutMode.Flex`) instead of raw strings.

### Test Structure

6. **Use the shared-page pattern (`initXxxCanvas`)** by default, whatever the number of tests — it significantly reduces test suite execution time. Use a per-test page (Pattern B) only when tests assert on undo/redo stack boundaries or need a fully clean editor state, since the shared canvas fixtures do not fully reset history.
7. **One behavior per test**. Do not pack multiple unrelated assertions into one test.
8. **Add a comment block** in each test following the standard pattern — issue link, description, numbered scenario steps, and the Ketcher version the test was written for:
   ```ts
   test('Case 1 - Copy stays enabled in Macro mode', async () => {
     /*
      * Test task: https://github.com/epam/ketcher/issues/9999
      * Description: Copy action stays enabled for selected microstructure after switching to Macro mode
      * Scenario:
      * 1. Draw a benzene ring in Molecules mode
      * 2. Switch to Macro mode
      * 3. Select the structure on the canvas
      * 4. Verify that Copy is enabled in the context menu
      *
      * Version 3.12.0
      */
   ```
   The `Version` line is the Ketcher release of the feature the test covers. Take it from the milestone of the feature issue (the source task linked from the autotest issue), dropping any `-rc.N` suffix: milestone `Ketcher 3.13.0-rc.1` gives `Version 3.13.0`. Do not take it from the autotest issue, whose milestone is `Autotests`, or from the current version in `package.json`.
   A test for a fixed bug (see "Naming") adds a `Bug:` line with the link to the bug after `Test task:`, and takes `Version` from the title of its autotest issue: `Autotests for Ketcher 3.15.0 bugs - Part 3` gives `Version 3.15.0`.
9. **Use `test.describe`** to group related tests. This enables parallel workers to efficiently schedule them.

### Naming

A spec file that covers a feature is named `<featureID>-<Feature-Name>.spec.ts`, where `featureID` is the number of the feature issue (the source task of the autotest issue, not the autotest issue itself) and `Feature-Name` is its title in kebab case, for example `8464-Preset-Creation-Success-Messages.spec.ts`. The `Test task:` line in the comment block still links the autotest issue. Store the file by the mode the feature is tested in:

- popup mode: `ketcher-autotests/tests/specs/Chromium-popup/Features/`;
- full-screen mode: `ketcher-autotests/tests/specs/Features/`.

Tests for the fixed bugs of one release, asked for by an autotest issue titled `Autotests for Ketcher <version> bugs - Part N`, go into one file per release: `ketcher-autotests/tests/specs/Chromium-popup/Bugs/ketcher-<version>-bugs.spec.ts`. A new test is numbered on from the highest case in the file, in the title style of the file, such as `Case 26 — <bug title>`. Its new test-data files go under `<Format>/Chromium-popup/Bugs/ketcher-<version>-bugs/`; the older tests keep their paths.

Each `test()` title is a plain English sentence that starts with the serial number from the checklist item, such as `Case 1 - ...` or `1. ...`, matching the style of the target file.

**Good**

```ts
test('Case 1 - Copy stays enabled in Macro mode', async () => {
```

**Bad**

```ts
test('Copy stays enabled in Macro mode', async () => {
```

### Screenshot Testing

Prefer **structural assertions over screenshots** for editor mode and content presence where possible: the canvas exposes `data-canvasmode` and, in the macromolecules editor, `data-canvaslayout` (`flex`, `snake`, or `sequence`). Atoms/monomers/bonds have stable test ids, and toolbar buttons expose disabled state. These are deterministic and don't depend on Docker-generated Linux snapshots — reserve screenshots for genuine visual-regression checks.

10. **Use `takeEditorScreenshot`** for canvas comparisons, not `takePageScreenshot`. Canvas screenshots are more stable across viewport changes.
11. **Add `hideMacromoleculeEditorScrollBars: true`** when macromolecule editor scroll bars might appear and affect snapshots.
12. **Add `hideMonomerPreview: true`** when monomer tooltips might appear over the screenshot area.
13. Use `maxDiffPixelRatio: 0.01` (or `maxDiffPixels`) sparingly, only for genuinely noisy UI elements.

### File Comparison

14. **Use `verifyFileExport`** for format round-trip tests. The first run (with `GENERATE_DATA=true`) generates the expected file; subsequent runs compare against it.
15. **Exclude metadata lines** via `metaDataIndexes` — lines with timestamps (`$DATM`, `-INDIGO-`, `Ketcher`) are auto-filtered.

### Reset / Teardown

16. **Use `markResetToDefaultState` + `processResetToDefaultState`** only when your test leaves the editor in a non-default state (e.g., wrong tab, open dialog, different layout mode). For simple cases, write teardown inline.
17. **Prefer `clearCanvas`** over `page.reload` in teardown — reload is much slower.

### TypeScript Discipline

18. **Use direct coordinate numbers inline** in tests — do not extract canvas coordinates into named constants (e.g. `const CARBON_1_X = 400`). Inline literals keep each test self-contained and readable, and a changed constant would silently move the setup of every test that shares it:
    ```ts
    await Library(page).dragMonomerOnCanvas(Peptide.Tza, { x: 300, y: 300 });
    ```
    (The codebase heavily uses `/* eslint-disable no-magic-numbers */` as a workaround; new tests should avoid needing it.)
19. **No `as any`** — use proper types or generics.
20. **Import `Page` and `Locator` from `@fixtures`**, not from `@playwright/test`.
21. **Do not share values between tests via module-level constants.** Values a test sets during its run (a new monomer's code or name, an edited display name), fixture file paths, and facts describing a fixture (e.g. its atom count) are defined inside the test that uses them. Hoisting them to the module level couples the tests and makes each one harder to read. The shared `page` of the shared-page pattern (rule 6) is the exception.

---

## Anti-Patterns to Avoid

### Timing Anti-Patterns

- **`await page.waitForTimeout(N)`** as a wait for an action to complete — fragile and slow. Use `waitForRender`, `waitFor({ state })`, or structural waits instead. Raw `waitForTimeout` is only acceptable in rare edge cases (e.g. after a spinner disappears, to allow animation to settle) and must have a comment explaining why.
- **Bare `await page.keyboard.press(key)`** for canvas actions — prefer the named helpers when one exists (`undoByKeyboard`, `deleteByKeyboard`, …); otherwise wrap in `waitForRender` or use `keyboardPressOnCanvas`.
- **Bare `await locator.click()`** without waiting for any result — use the POM method that wraps with the appropriate wait.
- **Asserting on a value that was read once**, such as `expect(await banner.getNotificationText()).toContain('...')` — it does not retry. Use a web-first assertion on a locator, such as `await expect(locator).toContainText('...')`, `toBeVisible()` or `toHaveAttribute()`.
- **Negative check right after an action**, such as `not.toBeVisible()` straight after opening a file — it can pass before the element has a chance to appear. First wait until the action has finished (`waitForSpinnerFinishedWork`, `waitForRender`, or a visible result of the action), then check the absence.
- **Clicking a disabled button via a POM method** — Playwright waits for the element to become enabled, and with `actionTimeout: 0` (no timeout) this hangs forever. To check that a control is disabled, assert `toBeDisabled()`;

### Selector Anti-Patterns

- **CSS class selectors** like `page.locator('.some-module_className__hash')` — classes are auto-generated and change with builds. Use `getByTestId` or `data-*` attributes.
- **Text-based selectors for dynamic content** — prefer `getByTestId` or attribute selectors.
- **Hardcoded monomer strings** like `page.getByTestId('A___Alanine')` — use `Peptide.A` from the constants file.
- **XPath selectors** — avoid entirely.

### Test Design Anti-Patterns

- **`beforeEach` that does too much** — in shared-page tests, `beforeEach` should only set up state that changes between tests. Heavy setup belongs in `beforeAll`.
- **`page.reload()` in `beforeEach` of a shared-page suite** — this resets the page context and loses the shared page, causing subsequent tests to fail.
- **Tests that depend on execution order** — each test in a suite must be independently executable. Use `beforeEach` / the canvas fixture for cleanup.
- **Commented-out tests or `test.skip`** left indefinitely — use `test.skip` with a comment and a tracking issue reference; do not comment out code.
- **Using an expected file as test input** — files named `*-expected.*` are outputs of other tests, and `GENERATE_DATA=true` can rewrite them. Add a separate input file.
- **Test data outside the feature folder** — every file a feature spec uses, inputs and expected files, lives in a folder named like the spec file: `<Format>/Chromium-popup/<featureID>-<Feature-Name>/` for popup specs, `<Format>/<featureID>-<Feature-Name>/` for full-scale specs (for example `Molfiles-V3000/Chromium-popup/3227-Introducing-Copolymer-S-group-type/`). Copy a file from another folder there; do not reference it in its old folder. The Claude Implement Autotests workflow does this with `scripts/autotests/move-test-data.mjs`.
- **Overly broad screenshots** — `takePageScreenshot` captures the entire page including the library panel, which is noisy. Prefer `takeEditorScreenshot` or `takeElementScreenshot`.
- **Single giant test file** (>500 lines) — split by feature or connection rule type. The `connection-rules-for-*.spec.ts` pattern is the right approach.

### Dependency Anti-Patterns

- **New libraries for E2E tests** — do not add a package to `ketcher-autotests` for one test. Use the helpers and Playwright APIs already in the repo.

### Import Anti-Patterns

- **Importing directly from `@playwright/test`** in test files — always import from `@fixtures` to get the extended test object.
- **Importing POM constructors into utils** — keep a clean boundary: `utils/` contains stateless functions, `pages/` contains POMs. Utils can import from `pages/`, but POMs should not import from test files.
- **Relative imports from test files** (`../../pages/...`) — use `@tests/pages/...` aliases.

---

## Regression Testing

- E2E tests use **screenshot comparison** (`toHaveScreenshot`) for visual regressions.
- File content comparison uses `verifyFileExport` with stored reference files.
- Snapshot files: `tests/**/*.spec.ts-snapshots/<name>-chromium-linux.png`
- Snapshots are platform-specific. Linux (Docker) snapshots are committed; macOS/Windows snapshots are git-ignored.
- All PRs should run the full E2E suite against the target build via CI.

---

## Visual Regression Testing

Playwright visual comparisons (`.toHaveScreenshot()`) are used for:

- Renderer output (bond types, atom labels, S-Groups)
- Macromolecule canvas layouts (flex, snake)
- Monomer library rendering
- Dialog/panel content

Reference screenshots are stored in `ketcher-autotests/tests/**/*.spec.ts-snapshots/` directories alongside their spec files.

**Snapshot path template** (from `playwright.config.ts`):

```
{testDir}/{testFilePath}-snapshots/{arg}-{projectName}-{platform}{ext}
```

---

## Expectations for New Features

Every new feature must have e2e tests that cover:
- Basic functionality
- Undo/redo behavior (if applicable)
- File format round-trip (if applicable)
- Switching between editor modes (if applicable)

### E2E Test Plans

- Before writing a **new spec file or folder** of E2E tests, draft an E2E test plan following [e2e-test-plan-template.md](./e2e-test-plan-template.md) and get user approval before writing spec code. The template covers structure (requirements table, verified codebase facts, infrastructure, per-file test case tables, verification strategy, fixtures, phased implementation with a spike phase, open questions) and lessons learned from past planning exercises.
- **Keep `.memory-bank/testing/` current:** when you learn a reusable lesson about E2E testing or planning (a gotcha, a new helper, a pattern trade-off), add it to the right file — `testing/testing.md` for how-to-write guidance, `testing/e2e-test-plan-template.md` for planning-process lessons. Do this as you go and again when you finish writing/planning tests, so future sessions inherit the knowledge.

## Other rules to follow
- Run tests after implementation to ensure they pass and do what they are supposed to do.

## Evaluating Generated Autotests

The evaluation in `scripts/autotests/eval/` measures the Claude Implement Autotests workflow with different models. Its eval set holds Autotest Request issues that a bot PR closed and a maintainer finished and merged. All entries run on one base commit. Before each generation the run deletes the merged spec, its snapshots and its test-data folder, so the model cannot copy them. Page objects that the merged PR added stay, so the model may get help from them.

`run-eval.mjs` builds the prompt from the workflow file and gives the model the workflow's tools. It then checks what the model wrote. The code must compile. The page objects and helpers it changed must pass lint (the ESLint config ignores spec files). The spec must have one numbered test per checklist item. It also runs the spec against the app several times, so a flaky test shows. The first run writes the screenshots that have no baseline. Later runs compare against them, so a pass says the steps run and stay stable, not that the picture is right. The `reference` configuration runs the merged spec on the same app with no model, as the control. `report.mjs` scores the results. Its scores include the hand judgements in `judgements.json`: a verdict for each checklist item, and how many conventions the spec breaks.
