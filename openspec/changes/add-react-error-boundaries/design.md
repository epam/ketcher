# Design

## Context

See proposal.md (Why) for the motivation and `specs/error-recovery/spec.md` for the behavior.

Ketcher renders two React trees:

- `Editor.tsx` renders in the host application's tree. It holds the macromolecules editor, which is lazy-loaded inside a `Suspense`, and a wrapper for the molecules editor.
- `MicromoleculesEditor.tsx` creates a separate root with `createRoot`, and `initApp.tsx` renders the molecules `App` into it, inside `ErrorsContext`, which already carries the host's `errorHandler`.

React context does not cross roots, and a boundary only catches errors from its own subtree. Each tree needs its own boundary.

The molecules `Editor` instance (the canvas model) is created in `StructEditor.componentDidMount` and registered with `ketcher.addEditor`. The host's `errorHandler` is assigned to it in `KetcherBuilder.appendUiAsync`, but only after the first render resolves. A remount of `StructEditor` creates a new, empty `Editor` that does not have `errorHandler` and does not carry the structure over (`prevEditor` passes only the renderer). So a "try again" that remounts the whole molecules app would silently lose the user's structure.

Rule R12 (review-rules.md) requires function components in new UI code. React provides error boundaries only as class components.

## Goals / Non-Goals

**Goals:**

- Contain render errors at three points: the dialog container, the molecules app root, and the macromolecules editor.
- Keep the canvas and the structure intact when a dialog crashes.
- Report every contained error through the host's `errorHandler` and `KetcherLogger`.

**Non-Goals:**

- Catching errors from event handlers, promises, timers, or the `ketcher-core` SVG renderer. That is a separate change (global `error` and `unhandledrejection` listeners, or the React 19 `onUncaughtError` root option).
- A "try again" button at the root boundaries. See Decision 3.
- Finer boundaries inside the macromolecules editor (monomer library, its dialogs). They can follow once this lands.
- Resolving `onInit` when the very first render of the molecules app fails. The init promise keeps waiting, as it does today.

## Decisions

### 1. Use `react-error-boundary` instead of writing a class component

`react-error-boundary` (MIT, peer `react ^18 || ^19`) is already resolved in the lockfile and bundled, because `@lexical/react` depends on it and the text dialog uses `LexicalErrorBoundary`. Adding it as a direct dependency of `ketcher-react` costs no bundle size. It lets all of our code stay function components, which satisfies R12.

Alternative: our own ~40-line class component. It needs an R12 exception in `accepted-patterns.md` and duplicates a library we already ship.

### 2. One wrapper component, `KetcherErrorBoundary`

A function component in `packages/ketcher-react/src/components/ErrorBoundary/` wraps the library's `ErrorBoundary`. It takes:

- `onError?: (message: string) => void`: the host's handler.
- `fallback`: the element to render after a crash. The default is `ErrorFallback`.
- `scope`: a short string used in the log entry, such as `'molecules-app'`.

Its `onError` turns the error into a message (`error instanceof Error ? error.message : String(error)`), calls `KetcherLogger.error`, and then calls the handler. A handler that throws is caught and logged, so the fallback still renders.

`ErrorFallback` is a small function component. It shows a translated title and message from the `components` namespace (`errorBoundary.title`, `errorBoundary.message`) and has `role="alert"` and `data-testid="ketcher-error-fallback"`. It uses only plain CSS (a `.module.less` file) and no Redux or MUI theme, because those may be what failed. `useTranslation` works without a provider, because `react-i18next` registers its instance globally.

### 3. Root boundaries show a message only, without "try again"

As Context explains, remounting the molecules app replaces the `Editor` and loses the structure and the `errorHandler`. A retry that hides data loss is worse than an honest "reload the page". The macromolecules root has the same kind of imperative state in `CoreEditor`. Both root fallbacks therefore show the message without a button.

Alternative: save the structure as KET before resetting and load it after remount. This is possible, but the state that crashed may be corrupt, and the rewiring touches `KetcherBuilder` initialization. It is left for a follow-up if users need it.

### 4. The dialog boundary closes the dialog

`ModalContent` in `views/modal/Modal.tsx` is wrapped in `KetcherErrorBoundary`, keyed by `modal.name` so that each new dialog starts with a fresh boundary. The fallback renders nothing, and the boundary's `onError` also calls the existing `onCancel` prop, which dispatches `MODAL_CLOSE` and runs the dialog's own cancel callback. The canvas lives outside this subtree, so it is not touched.

The handler comes from `ErrorsContext`, which `initApp` already provides around `App`.

### 5. Placement

| Boundary              | File                              | Wraps                                                     | Handler source         |
| --------------------- | --------------------------------- | --------------------------------------------------------- | ---------------------- |
| Dialogs               | `script/ui/views/modal/Modal.tsx` | `ModalContent`                                            | `ErrorsContext`        |
| Molecules app root    | `script/ui/App/initApp.tsx`       | `App`, inside `ErrorsContext.Provider`                    | `options.errorHandler` |
| Macromolecules editor | `Editor.tsx`                      | the `Suspense` that holds `MacromoleculesEditorComponent` | `props.errorHandler`   |

The macromolecules boundary is placed inside its wrapper `div`, so the micro/macro display switch keeps working and the molecules editor stays untouched.

## Risks / Trade-offs

- [The host's `errorHandler` now also gets render errors, which it may not expect.] → It already receives errors from many paths, with the same `(message: string)` signature. Mention it in the release notes.
- [A dialog that throws on every render opens and closes at once, which may look like nothing happened.] → The host's handler and the log record it. The example app's handler shows an alert.
- [In development, React still logs the caught error to the console, which can look like a real crash in E2E logs.] → This is React's standard behavior. Tests that throw on purpose silence `console.error`.
- [Errors outside React rendering still fail as today.] → Stated as a non-goal. A follow-up handles them.

## Migration Plan

No migration. The change is additive and has no API change. Rollback is a revert of the PR.
