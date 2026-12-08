# ketcher-react

> React UI package for the micromolecules (small molecule) editor.

## Responsibility

Provides the React component tree that hosts the Raphael-based 2D small molecule editor. Also acts as the **integration host** that lazily mounts `ketcher-macromolecules` alongside itself and manages the mode toggle between small-molecule and polymer editing.

## Public Interfaces

- `Editor` (default export from `src/index.tsx`) — top-level React component. Accepts:
  - `structServiceProvider` — remote or standalone chemistry backend
  - `errorHandler` — optional error callback
  - `onInit(ketcher: Ketcher)` — called after Ketcher is ready
  - `disableMacromoleculesEditor?: boolean` — opt out of macro mode; the macromolecules package
    is not requested and the molecule editor still reports readiness through `onInit`
  - `monomersLibraryUpdate?: string | JSON` — load/merge custom monomer library
  - `monomersLibraryReplace?: string | JSON` — replace entire monomer library
- `MicromoleculesEditor` — inner component that mounts the Raphael canvas and Redux store
- `EditorClassName` — CSS class name constant used by `ketcher-macromolecules` to find the editor root DOM node

## Internal Structure

| Path                             | Purpose                                                              |
| -------------------------------- | -------------------------------------------------------------------- |
| `src/Editor.tsx`                 | Top-level: toggles micro ↔ macro, imports macro package at startup   |
| `src/MicromoleculesEditor.tsx`   | Redux Provider + Raphael canvas mount                                |
| `src/script/api.ts`              | `ketcherBuilder` entry point (creates Ketcher + Editor instances)    |
| `src/script/editor/Editor.ts`    | Micromolecules editor controller (wraps Raphael, tools, selection)   |
| `src/script/editor/tool/`        | 30+ tool implementations (atom, bond, sgroup, template, erase, etc.) |
| `src/script/ui/views/toolbars/`  | LeftToolbar, TopToolbar, BottomToolbar, RightToolbar, FloatingTools  |
| `src/script/ui/views/modal/`     | All dialog windows (settings, templates, sgroup, etc.)               |
| `src/script/ui/views/Editor.jsx` | Legacy JSX editor view                                               |
| `src/script/ui/state/`           | Redux slices: editor, options, modal, server, templates, hotkeys, …  |
| `src/script/ui/dialog/`          | Dialog-specific logic                                                |
| `src/script/providers/`          | React context providers                                              |
| `src/components/`                | Shared React components (toolbar items, icons, etc.)                 |

## State Management

Uses **Redux** (via `react-redux`). Key slices in `src/script/ui/state/`:

- `editor/` — current tool, selection, view state
- `options/` — settings/options dialog state
- `modal/` — open dialogs
- `server/` — async request state (debounce/cancel on structure service calls)
- `templates/` — template library
- `toolbar/` — toolbar item enabled/disabled state

## Dependencies

- `ketcher-core` (domain + application layer)
- React, Redux, redux-toolkit
- Less (CSS preprocessor, compiled at build time)
- Vite 8 / Rolldown (build)
- `miew-react` embeds the Miew 3D viewer. This workspace pins `miew` to
  `0.13.0` at the root and applies `patches/miew+0.13.0.patch` during root
  `postinstall` to render non-loop aromatic bonds with dashed offset segments
  (#12382). Both the ES module and CommonJS/UMD entry points are patched; bond
  data is unchanged. Independent consumers of the published packages do not
  receive this workspace patch. See [DEVNOTES.md](../../DEVNOTES.md#dependency-patches).

## Dependents

- `ketcher-macromolecules` (imports `EditorClassName` and the `Ketcher` type)
- End-user applications (embed the `Editor` component)

## Assumptions & Constraints

- `AtomMenuItems` checks `queryProperties.customQuery` on every editable target atom using the same truthiness check as Atom Properties. Any custom-query target disables the Query properties submenu, including for mixed atom selections; unrelated menu actions keep their existing availability.

- The paste tool and S-Group dialog do not run a canvas-wide S-Group expansion pass. Non-SUP groups are always expanded according to `SGroup.isExpanded()`; these UI paths do not normalize the raw `data.expanded` flag of unrelated groups.

- The `Editor.tsx` file manages the `window.isPolymerEditorTurnedOn` global flag. This is used to turn on/off some functionality in ketcher (f.e. some api methods, events). It is bad practice and should be refactored in the future to get rid of this flag.
- `ketcher-macromolecules` is imported dynamically (`React.lazy`) to avoid a circular dependency. If changed to a static import, the circular dependency must be resolved first. `React.lazy` splits the code but does not defer it: the component mounts hidden as soon as the molecules editor has a Ketcher id, so the package downloads at startup even in molecules mode. When the integrator opts out of macromolecules, it is never mounted or downloaded and no macromolecules core editor is created. The default monomer library (`monomers.ket`) is a second, separate dynamic import that this component preloads at browser idle once the macromolecules core editor exists; with the opt-out nothing preloads it ([monomer-library](./monomer-library.md)).
- The Monomer Creation Wizard requires the macromolecules core editor. Its entry points are disabled and its UI stays unmounted while that editor is unavailable; sequence API requests reject with a clear unavailable-editor error.
- The Redux store in `ketcher-react` is **separate** from the Redux store in `ketcher-macromolecules` — they do not share state.
- `MicromoleculesEditor` ends the struct service its `KetcherBuilder` created when it unmounts (`KetcherBuilder.destroy()`), and `reinitializeApi` ends the service it replaces. A standalone service owns an Indigo worker that runs until then, so a host that shows and hides the editor leaks one worker per show without it. Each mount creates its own builder and service (React `StrictMode` mounts twice, so it creates two), so unmount ends only the service of its own mount.
