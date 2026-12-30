# Tasks

## 1. Dependency

- [x] 1.1 Add `react-error-boundary` (`^6.0.0`) to `dependencies` in `packages/ketcher-react/package.json` and update `package-lock.json` without reinstalling (`npm install --package-lock-only`). Verify the lockfile lists it under `packages/ketcher-react` and still resolves `node_modules/react-error-boundary` to one version.

## 2. Boundary component and fallback

- [x] 2.1 Add `ErrorFallback` (translated title and message, `role="alert"`, `data-testid="ketcher-error-fallback"`, plain `.module.less` styles) under `packages/ketcher-react/src/components/ErrorBoundary/`. Verify a unit test renders the English text.
- [x] 2.2 Add `KetcherErrorBoundary` in the same folder: wraps `react-error-boundary`, logs through `KetcherLogger.error`, calls `onError(message)` once, and survives a throwing or missing handler. Verify unit tests with a throwing child cover: fallback shown, handler called once with the message, no handler, and a handler that throws.
- [x] 2.3 Add `errorBoundary.title` and `errorBoundary.message` to `components.json` in `en`, `es`, and `zh-CN`. Verify the keys exist in all three files and the unit test from 2.1 passes.
- [x] 2.4 Keep the boundary internal: do not export it from `packages/ketcher-react/src/components/index.ts`, which the package entry re-exports. Call sites import it by path. Verify `npm run test:types` passes for `ketcher-react`.

## 3. Placement

- [x] 3.1 Wrap `ModalContent` in `Modal.tsx` with a boundary that resets on `modal.name` (`resetKeys`, not a `key`), renders nothing, and calls the `ErrorsContext` handler and then `onCancel` on error. Verify unit tests: a dialog component that throws is closed (`onCancel` called) and the handler gets the message; either callback throwing does not skip the other; a nested dialog switch does not move focus to the canvas.
- [x] 3.2 Wrap `App` in `initApp.tsx` with a boundary that uses `options.errorHandler`. Verify a unit test or a manual run shows the fallback when `App` throws.
- [x] 3.3 Wrap the macromolecules `Suspense` in `Editor.tsx` with a boundary that uses `props.errorHandler`. Verify a unit test in `Editor.errorBoundary.test.tsx`: when the macromolecules editor throws, the fallback shows and the molecules wrapper is still rendered.
- [x] 3.4 Make the macromolecules fallback recoverable (design Decision 3a): keep the mode toggler in it, let the host's `onInit` fire without the macromolecules editor, render it again on the next switch to macromolecules mode (retry inside `togglePolymerEditor`), and drop every reference to the destroyed editor. Verify unit tests in `Editor.errorBoundary.test.tsx` for each, including a crash after the editor started (no call reaches the destroyed editor; the retry converts into the fresh one), and that a non-function `errorHandler` is never called (nothing logged under `::onError`).
- [x] 3.5 Keep the callback guard in `KetcherErrorBoundary` (`onCaught` runs after `onError`, each guarded) and route every use of the host's `errorHandler` through `toErrorHandler`. Verify unit tests in `KetcherErrorBoundary.test.tsx` and `Modal.test.tsx`.

## 4. Integration checks

- [x] 4.1 Run `npm run test:types` and `cd packages/ketcher-react && npm run test:unit`. Verify both pass.
- [x] 4.2 Run `verify-ketcher`: force a dialog to throw (temporary local edit, not committed) and confirm the dialog closes, the structure stays on the canvas, and the example app's error handler fires. Record the result for the PR's "Verified in the app" section.

## Memory Bank (at archive)

- `.memory-bank/features/error-recovery.md` (new): the feature file this change's spec deltas fold into. Title, problem, behavior, and limitations: only render errors are caught; the molecules root has no retry; a failed macromolecules chunk load needs a page reload.
- `.memory-bank/modules/ketcher-react.md`: the three boundaries, `KetcherErrorBoundary` (`onError` / `onCaught` / `resetKeys`), and `toErrorHandler` as the one place that accepts the host's `errorHandler`.
- No change expected to `domain.md`, `glossary.md`, `invariants.md`, `formats/`, or an ADR. The archive re-checks this against the diff.
- The PR description names the memory-bank files it updated.
