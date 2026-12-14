# Tasks

## 1. Dependency

- [x] 1.1 Add `react-error-boundary` (`^6.0.0`) to `dependencies` in `packages/ketcher-react/package.json` and update `package-lock.json` without reinstalling (`npm install --package-lock-only`). Verify the lockfile lists it under `packages/ketcher-react` and still resolves `node_modules/react-error-boundary` to one version.

## 2. Boundary component and fallback

- [x] 2.1 Add `ErrorFallback` (translated title and message, `role="alert"`, `data-testid="ketcher-error-fallback"`, plain `.module.less` styles) under `packages/ketcher-react/src/components/ErrorBoundary/`. Verify a unit test renders the English text.
- [x] 2.2 Add `KetcherErrorBoundary` in the same folder: wraps `react-error-boundary`, logs through `KetcherLogger.error`, calls `onError(message)` once, and survives a throwing or missing handler. Verify unit tests with a throwing child cover: fallback shown, handler called once with the message, no handler, and a handler that throws.
- [x] 2.3 Add `errorBoundary.title` and `errorBoundary.message` to `components.json` in `en`, `es`, and `zh-CN`. Verify the keys exist in all three files and the unit test from 2.1 passes.
- [x] 2.4 Keep the boundary internal: do not export it from `packages/ketcher-react/src/components/index.ts`, which the package entry re-exports. Call sites import it by path. Verify `npm run test:types` passes for `ketcher-react`.

## 3. Placement

- [x] 3.1 Wrap `ModalContent` in `Modal.tsx` with a boundary keyed by `modal.name` that renders nothing and calls `onCancel` and the `ErrorsContext` handler on error. Verify a unit test: a dialog component that throws is closed (`onCancel` called), and the handler gets the message.
- [ ] 3.2 Wrap `App` in `initApp.tsx` with a boundary that uses `options.errorHandler`. Verify a unit test or a manual run shows the fallback when `App` throws.
- [x] 3.3 Wrap the macromolecules `Suspense` in `Editor.tsx` with a boundary that uses `props.errorHandler`. Verify a unit test in `Editor.errorBoundary.test.tsx`: when the macromolecules editor throws, the fallback shows and the molecules wrapper is still rendered.

## 4. Integration checks

- [ ] 4.1 Run `npm run test:types` and `cd packages/ketcher-react && npm run test:unit`. Verify both pass.
- [ ] 4.2 Run `verify-ketcher`: force a dialog to throw (temporary local edit, not committed) and confirm the dialog closes, the structure stays on the canvas, and the example app's error handler fires. Record the result for the PR's "Verified in the app" section.

## Workflow follow-up

- On archive, add `.memory-bank/features/error-recovery.md` (title, problem, link to the spec, limitations: only render errors, no retry at the root) and note the boundaries in the `ketcher-react` module file.
- PR description names the memory-bank files it updated.
