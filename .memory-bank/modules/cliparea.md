# ClipArea (browser clipboard bridge)

> The hidden `<textarea>` component in `ketcher-react` that bridges native browser clipboard events to the editor's copy / cut / paste callbacks, choosing between the async Clipboard API and legacy synchronous fallbacks per browser capability.

Lives in `packages/ketcher-react/src/script/ui/component/cliparea/cliparea.tsx`. It is the transport layer of the [clipboard feature](../features/clipboard.md): it moves `ClipboardData` between the browser clipboard and the editor, but never serializes or parses chemistry itself. A co-located [README](../../packages/ketcher-react/src/script/ui/component/cliparea/README.md) holds the detailed flow diagrams.

## Responsibility

- Keep an invisible, focusable `<textarea data-cliparea>` inside the editor so that native `copy` / `cut` / `paste` events fire while the canvas appears focused (a `mouseup` listener auto-selects a placeholder space inside it).
- Intercept those events on the target element and route them to the editor callbacks, guarded so that events are ignored when the editor is not focused, the user is typing in a real input, or the DOM selection is outside the cliparea.
- Pick a clipboard strategy per capability:
  - **Async write** (secure context, not Safari, `ClipboardItem` + `navigator.clipboard.write`): multi-format write with `web `-prefixed custom MIME types, falling back to `writeText` when the `ClipboardItem` constructor or Safari's `presentationStyle` quirk fails.
  - **Legacy synchronous** (any other *trusted* event — Safari, older Firefox, insecure contexts): `event.clipboardData.setData` inside the event handler, via the `onLegacyCopy` / `onLegacyCut` callbacks.
  - **Text-only `writeText` fallback** (synthetic events dispatched by `canExecuteClipboardCommand`, which carry no `clipboardData`): the synchronous `onLegacy*` data is written via `navigator.clipboard.writeText`, `text/plain` only.
  - **Async read** (secure context + `navigator.clipboard.read`): hands `ClipboardItem[]` to `onPaste`; otherwise reads `event.clipboardData` for the requested formats and calls `onLegacyPaste`.
- Handle the `Ctrl/Cmd+Alt+V` shortcut as a SMARTS paste (`onPaste(data, true)`), with a user-facing error when async read is unavailable.
- Let other UI (toolbar buttons, hotkeys) trigger clipboard actions programmatically via `canExecuteClipboardCommand`, which dispatches a synthetic `ClipboardEvent` on the active element in secure contexts and falls back to `document.execCommand` only in insecure ones.

## Public interfaces

- **`ClipArea`** (default export) — React class component. Props (`ClipAreaProps`): `formats`, `focused()`, async `onCopy` / `onCut` / `onPaste`, sync `onLegacyCopy` / `onLegacyCut` / `onLegacyPaste`, optional `target` element for the listeners.
- **`ClipboardData`** — `{ 'text/plain': string; [mime: string]: string }`, the format-keyed payload exchanged with the editor callbacks.
- **`canExecuteClipboardCommand(action)`** — reports support for and simultaneously triggers `'cut' | 'copy' | 'paste'`.
- **`actions`** — the `['cut', 'copy', 'paste']` list, used by hotkey routing to tell clipboard shortcuts from tool shortcuts.
- **`CLIP_AREA_BASE_CLASS`** — the `'cliparea'` class name, used by dialogs for focus management.

## Dependencies

- **ketcher-core utilities**: `isClipboardAPIAvailable`, `isControlKey`, `isSelectionOutsideElement`, `KetcherLogger`, and the `notifyCopyCut` / `notifyPasteCompleted` / `notifyRequestCompleted` notifications.
- **Browser APIs**: async Clipboard API (`navigator.clipboard`, `ClipboardItem`), `ClipboardEvent`, `window.isSecureContext`, legacy `window.clipboardData` (IE) and `document.execCommand` (insecure contexts only).

## Dependents

- **`AppClipArea`** (`ui/views/AppClipArea.tsx`) mounts it, wired to `initClipboard` in `ui/state/hotkeys.ts`, which supplies the callbacks that serialize/deserialize structures through the editor and `ketcher-core`.
- **Toolbar actions** (`ui/action/index.ts`): Cut / Copy / Paste enablement and triggering go through `canExecuteClipboardCommand`.
- **Hotkeys** (`ui/state/hotkeys.ts`): routes clipboard shortcuts past tool shortcuts via `actions`, and IE shortcuts through `canExecuteClipboardCommand`.
- **Open dialog** (`Open.container.ts`): "Add to Canvas" copies the fragment via `canExecuteClipboardCommand('copy')`.
- **`Dialog`** and **`AbbreviationLookup`** use `CLIP_AREA_BASE_CLASS` to return focus to the cliparea.

## Assumptions & constraints

- The async Clipboard API only exists in **secure contexts** (HTTPS / localhost); every async path checks `isSecureClipboardContext()` first, and insecure contexts always use the synchronous legacy path.
- Safari is excluded from async multi-format writes by user-agent sniffing; its trusted events copy synchronously via `event.clipboardData`.
- Legacy (synchronous) handlers must produce data **inside the event handler** — that is why the editor provides separate sync `onLegacy*` callbacks next to the async ones.
- Custom MIME types written through `ClipboardItem` must carry the `web ` prefix (Chromium web-custom-format rule).
- The text-only `writeText` fallback loses all formats except `text/plain`.
- `canExecuteClipboardCommand` is **not a pure predicate**: it performs the action (synthetic event dispatch or `execCommand`) as part of answering.
- The component never re-renders (`shouldComponentUpdate` returns `false`); listeners are attached once on mount and removed on unmount.
