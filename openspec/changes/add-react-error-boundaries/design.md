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
- A "try again" button at the root boundaries. See Decisions 3 and 3a.
- Finer boundaries inside the macromolecules editor (monomer library, its dialogs). They can follow once this lands.
- Resolving `onInit` when the very first render of the molecules app fails. The init promise keeps waiting, as it does today.

## Decisions

### 1. Use `react-error-boundary` instead of writing a class component

`react-error-boundary` (MIT, peer `react ^18 || ^19`) is already resolved in the lockfile and bundled, because `@lexical/react` depends on it and the text dialog uses `LexicalErrorBoundary`. Adding it as a direct dependency of `ketcher-react` costs no bundle size. It lets all of our code stay function components, which satisfies R12.

Alternative: our own ~40-line class component. It needs an R12 exception in `accepted-patterns.md` and duplicates a library we already ship.

Rule R4 asks for a manual review of every new dependency. The evidence for that review, which the PR description repeats for the reviewer to sign off: version 6.1.1 in the lockfile, MIT, maintained, no dependencies of its own, an ESM build of about 3 KB, one copy at `node_modules/react-error-boundary`, already required by `@lexical/react` (`^6.0.0`). `ketcher-react` marks its `dependencies` as external (`build-config/external-predicate.mjs`), so it keeps a bare import rather than bundling a second copy.

### 2. One wrapper component, `KetcherErrorBoundary`

A function component in `packages/ketcher-react/src/components/ErrorBoundary/` wraps the library's `ErrorBoundary`. It takes:

- `onError?: (message: string) => void`: the host's handler.
- `onCaught?: () => void`: Ketcher's own recovery step at that call site, such as closing the crashed dialog.
- `fallback`: the element to render after a crash. The default is `ErrorFallback`.
- `resetKeys?: unknown[]`: when a value changes after a crash, the boundary clears the error and renders its children again, without remounting healthy children the way a `key` would.
- `scope`: a short string used in the log entry, such as `'molecules-app'`.

When it catches an error, it turns the error into a message (`error instanceof Error ? error.message : String(error)`), calls `KetcherLogger.error`, calls `onError`, and then calls `onCaught`. Each callback runs in its own guard: a throw is logged under `KetcherErrorBoundary::<scope>::<callback>` and does not stop the other callback or the fallback. Keeping the guard here means a call site never wraps the host handler in its own `try`/`finally`.

Every place that calls the host's `errorHandler` (`KetcherBuilder`, `initApp` for `ErrorsContext` and its root boundary, and `Editor.tsx`) passes it through one helper, `toErrorHandler` in `contexts/errorsContext.tsx`, which returns `undefined` for a value that is not a function. So all of them accept and reject the same values.

`ErrorFallback` is a small function component. It shows a translated title and message from the `components` namespace (`errorBoundary.title`, `errorBoundary.message`) and has `role="alert"` and `data-testid="ketcher-error-fallback"`. It uses only plain CSS (a `.module.less` file) and no Redux or MUI theme, because those may be what failed. `useTranslation` works without a provider, because `react-i18next` registers its instance globally.

### 3. Root boundaries show a message only, without "try again"

As Context explains, remounting the molecules app replaces the `Editor` and loses the structure and the `errorHandler`. A retry that hides data loss is worse than an honest "reload the page". The molecules root fallback therefore shows the message without a button.

Alternative: save the structure as KET before resetting and load it after remount. This is possible, but the state that crashed may be corrupt, and the rewiring touches `KetcherBuilder` initialization. It is left for a follow-up if users need it.

### 3a. The macromolecules fallback keeps the mode toggler, unblocks onInit, and retries on the next switch

The macromolecules editor renders the micro/macro mode toggler itself (`togglerComponent`), and it renders even while hidden in molecules mode. Without extra handling, a crash there would leave a user in macromolecules mode with no way back, and would keep the host's `onInit` waiting forever, because `notifyInitIfReady` waits for the macromolecules editor's own `onInit`. So `Editor.tsx`:

- renders `togglerComponent` above `ErrorFallback` in this boundary's fallback;
- in the boundary's `onCaught`, drops every reference to the macromolecules editor (`macromoleculesEditorRef` and the `macromoleculesEditor` state). Unmounting the crashed subtree runs the editor's cleanup, which destroys the `CoreEditor`; a kept reference would let the mode switch call `switchToMicromolecules` or `switchToMacromolecules` on the destroyed instance, which can throw outside every boundary or empty the molecules canvas. The mode switch effect also returns when the ref and the state disagree, which covers the commit in which the crash happens, before the state update lands;
- in the same `onCaught`, sets a "macromolecules failed" ref and calls `notifyInitIfReady`, which treats a failed macromolecules editor like a disabled one; `initializedKetcherRef` already stops a second `onInit` if a later retry succeeds;
- retries inside `togglePolymerEditor`: every switch to macromolecules mode after a crash (the toggler, the monomer wizard finishing) bumps an attempt counter that the boundary takes as `resetKeys`, so it renders a fresh editor, which then converts the molecules structure as on first use. Switching back to molecules mode does not retry, so a hidden editor that keeps failing does not report the error on every toggle. The host's `ketcher.switchToMacromoleculesMode()` goes through the macromolecules editor's own events, so it cannot reach a crashed editor and does not retry.

The retry helps after a render error that does not repeat. A failed chunk load does not recover: `React.lazy` and the browser's module map keep the failed import until the page reloads, so the retry shows the fallback again and reports the error once more. Whatever was only on the macromolecules canvas when it crashed is lost; switching back shows the molecules canvas as it was before the switch to macromolecules mode, which the fallback's "unsaved changes may be lost" covers.

### 4. The dialog boundary closes the dialog

`ModalContent` in `views/modal/Modal.tsx` is wrapped in `KetcherErrorBoundary` with `resetKeys={[modal.name]}`. The fallback renders nothing. The boundary gets the host handler as `onError` and the existing `onCancel` prop as `onCaught`, so the host is told first and the dialog closes even if the host's handler throws (and the host is still told if closing throws). `onCancel` dispatches `MODAL_CLOSE` and runs the dialog's own cancel callback. The canvas lives outside this subtree, so it is not touched.

The boundary is not keyed by `modal.name`. A key would remount `ModalContent` on every nested dialog switch (atom properties → periodic table → atom properties), and its unmount cleanup moves focus to the canvas one tick after the new dialog has taken it. Closing a crashed nested dialog restores its parent under another name while the modal stays open, and `resetKeys` clears the caught error for that case; any other close leaves the modal empty and unmounts the boundary.

The handler comes from `ErrorsContext`, which `initApp` already provides around `App`, filtered by `toErrorHandler` (Decision 2).

A crashed nested dialog whose restored parent had the same `modal.name` would keep the boundary in its error state. No dialog nests itself today; a dialog that does must close to an empty modal first.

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
- [When the macromolecules editor crashes before it starts, the host's `onInit` still fires, but macromolecules APIs (for example setting HELM or a sequence) have no editor and fail as when the macromolecules editor is disabled.] → The host's `errorHandler` received the crash just before `onInit`. Signalling "macromolecules unavailable" through the public API is a follow-up.

## Migration Plan

No migration. The change is additive and has no API change. Rollback is a revert of the PR.
