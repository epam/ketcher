# Proposal

## Why

Ketcher has no React error boundary. An error thrown while React renders a Ketcher component unmounts the whole React tree it belongs to. For the molecules editor, that root is Ketcher's own, so the editor turns into an empty box. For the macromolecules editor, the tree belongs to the host application, so one bad render can blank the host's whole page. A crash in a single dialog also takes the canvas and the user's unsaved structure with it.

## What Changes

- A crash while a dialog renders in molecules mode closes only that dialog. The canvas, the structure, and the toolbars stay usable.
- A crash elsewhere in the molecules editor UI replaces the editor with a short translated message that asks the user to reload the page, instead of an empty area.
- A crash in the macromolecules editor replaces only the macromolecules editor area with the same message. The host page and everything outside Ketcher keep working.
- Each caught crash is reported through the host's existing `errorHandler` callback and written to the Ketcher log.
- New translated strings for the fallback message in every shipped locale (`en`, `es`, `zh-CN`).
- No change to the public API. The bundle grows only by the small boundary and fallback components; `react-error-boundary` is already shipped through `@lexical/react`. The boundaries wrap their subtrees on every render but do no work until something throws.

Out of scope: errors thrown in event handlers, promises, timers, or the imperative SVG rendering in `ketcher-core`. React error boundaries cannot catch those, and they keep today's behavior.

## Capabilities

### New Capabilities

- `error-recovery`: How the editor contains and reports an unexpected error thrown while its UI renders, so a failure in one part does not take down the rest of the editor or the host page.

### Modified Capabilities

None.

## Impact

- `packages/ketcher-react`: a new error boundary component and fallback view, used in the molecules app root (`initApp`), around the dialog container, and around the macromolecules editor in `Editor.tsx`.
- `packages/ketcher-react/package.json`: `react-error-boundary` becomes a direct dependency. It is already in the bundle through `@lexical/react`, so bundle size does not grow.
- `packages/ketcher-react/src/locales/*/components.json`: new keys for the fallback text.
- Host applications: the `errorHandler` they pass in may now also receive render errors.
