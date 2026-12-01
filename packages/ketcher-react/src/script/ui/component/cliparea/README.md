# ClipArea — how it works

`cliparea.tsx` is the browser-clipboard transport layer of the molecules editor. It owns a hidden `<textarea>` that captures native `copy` / `cut` / `paste` events and routes them to the editor callbacks, picking the best clipboard strategy the current browser allows.

This document describes the behavior after the deprecated-API refactor (branch `copilot/refactor-deprecated-apis-cliparea`) and summarizes what changed. The subsystem's place in the architecture is documented in [.memory-bank/modules/cliparea.md](../../../../../../../.memory-bank/modules/cliparea.md); the user-facing feature is in [.memory-bank/features/clipboard.md](../../../../../../../.memory-bank/features/clipboard.md).

## Anatomy

- **`ClipArea`** (default export) renders `<textarea data-cliparea contentEditable readOnly inputMode="none">` and, on mount, attaches `mouseup`, `mousedown`, `copy`, `cut`, `paste`, and `keydown` listeners to `props.target` (or the textarea's parent). It never re-renders; listeners are removed on unmount.
- **`mouseup`** auto-selects a placeholder space inside the textarea whenever the editor is focused, so the browser has a selection to fire clipboard events against.
- Every clipboard handler is guarded: it bails out when the editor is not `focused()`, when the user is typing in a real input/textarea/contenteditable (`isUserEditing`), or (for copy/cut) when the DOM selection is outside the cliparea.
- The editor supplies two callback families via `ClipAreaProps`:
  - **async**: `onCopy` / `onCut` / `onPaste` — may call the server (Indigo) and take time;
  - **sync**: `onLegacyCopy` / `onLegacyCut` / `onLegacyPaste` — must return immediately, because legacy `event.clipboardData` access is only valid inside the event handler.

## Capability detection

| Guard | Condition | Gates |
| --- | --- | --- |
| `isSecureClipboardContext()` | `window.isSecureContext` | every async Clipboard API path |
| `isAsyncClipboardWriteAvailable()` | secure + not Safari + `ClipboardItem` constructor + `navigator.clipboard.write` | multi-format async copy/cut |
| `isAsyncClipboardReadAvailable()` | `isClipboardAPIAvailable()` + secure + `navigator.clipboard.read` | async paste and `Ctrl+Alt+V` |
| `isSafariBrowser()` | user-agent sniff | forces Safari onto the synchronous legacy copy path |
| `ieCb` | `window.clipboardData` | IE-era fallback inside `legacyCopy` / `legacyPaste` |

## Copy

`handleCopyEvent` picks one of four tiers:

```mermaid
flowchart TD
    E["'copy' event on target"] --> G{"focused?<br/>not editing a form field?<br/>selection inside cliparea?"}
    G -- no --> X["ignore — let the browser handle it"]
    G -- yes --> W{"isAsyncClipboardWriteAvailable()?"}

    W -- yes --> A1["await onCopy()"]
    A1 --> A2["copy(): build ClipboardItem,<br/>custom MIME types get the 'web ' prefix"]
    A2 --> A3{"ClipboardItem usable?"}
    A3 -- yes --> A4["navigator.clipboard.write()"]
    A3 -- "ctor failed /<br/>Safari presentationStyle quirk" --> A5["navigator.clipboard.writeText(text/plain)"]
    A4 --> A6["notifyCopyCut()"]
    A5 --> A6

    W -- no --> D{"event.clipboardData present?<br/>(trusted event vs synthetic toolbar trigger)"}
    D -- yes --> L1["onLegacyCopy() →<br/>event.clipboardData.setData (sync, all formats)"]
    D -- no --> L2["onLegacyCopy() →<br/>navigator.clipboard.writeText(text/plain)<br/>(no-op where writeText is unavailable)"]
```

Tier summary:

1. **Full async** — multi-format `ClipboardItem` write, with an internal `writeText` fallback (secure context, not Safari, `ClipboardItem` + `clipboard.write` present).
2. **Trusted legacy** — every other *real* event (Safari, Firefox < 127, insecure contexts): synchronous write of all formats via `event.clipboardData`.
3. **Synthetic fallback** — toolbar-triggered events carry no `clipboardData`, so the synchronously produced `onLegacyCopy()` data is written via `navigator.clipboard.writeText` (text/plain only) while the click's user activation is still valid. On insecure contexts `writeText` does not exist, but toolbar triggers arrive there as *trusted* events via the `execCommand` fallback anyway.

**Cut** is the same decision at the top level: full-async tier uses `onCut` + the same `copy()` writer; everything else uses `onLegacyCut` + `legacyCopy`, with the same `writeText` fallback when the event has no `clipboardData` (otherwise a toolbar-triggered cut would erase the selection while writing nothing). The removal of the selection from the canvas happens inside the editor callbacks, not here.

## Paste

```mermaid
flowchart TD
    E["'paste' event / Mod+V"] --> G{"focused && !isUserEditing?"}
    G -- no --> X["ignore"]
    G -- yes --> R{"isAsyncClipboardReadAvailable()?"}
    R -- yes --> A1["navigator.clipboard.read()<br/>→ ClipboardItem[]"]
    A1 --> A2["onPaste(items)"]
    A2 --> A3["notifyRequestCompleted()<br/>notifyPasteCompleted()"]
    R -- no --> L1["legacyPaste(event.clipboardData):<br/>text/plain + each requested format"]
    L1 --> L2["onLegacyPaste(data)"]
```

**`Ctrl/Cmd+Alt+V` (paste as SMARTS)** is handled in the `keydown` listener: with async read available it reads the clipboard, extracts `text/plain` (`pasteByKeydown`), and calls `onPaste(data, isSmarts = true)`; otherwise it reports through the editor's `errorHandler` that the browser cannot support it.

> **Safari note:** the async paste reader (`getStructStringFromClipboardData` in ketcher-core) looks for Chromium's `web chemical/x-...` custom formats and falls back to `text/plain`. Safari never exposes custom MIME types through `clipboard.read()`, so in Safari a paste always parses `text/plain` (MOL) — KET-only content such as simple objects and text annotations does not survive copy→paste there (and did not before the refactor either). The working route for such structures in Safari is *Copy as KET*, which puts the KET text into `text/plain`.

## Programmatic trigger: `canExecuteClipboardCommand`

Toolbar buttons, hotkey routing, and the Open dialog don't touch the clipboard directly — they call `canExecuteClipboardCommand('cut' | 'copy' | 'paste')`, which *triggers* the action and reports support:

```mermaid
sequenceDiagram
    participant UI as Toolbar / hotkeys / Open dialog
    participant CMD as canExecuteClipboardCommand
    participant AE as document.activeElement
    participant CA as ClipArea listener
    participant ED as Editor callbacks

    UI->>CMD: canExecuteClipboardCommand('copy')
    alt insecure context, execCommand exists
        CMD->>AE: document.execCommand('copy')
    else secure / modern
        CMD->>AE: dispatchEvent(new ClipboardEvent('copy',<br/>{ bubbles: true, cancelable: true }))
    end
    AE-->>CA: event bubbles to the ClipArea target
    CA->>ED: onCopy() / onLegacyCopy()
    ED-->>CA: ClipboardData
    CA->>CA: write via async API or event.clipboardData
```

Note the function is **not a pure predicate** — answering "can I?" dispatches the event, so the action runs as a side effect. Its callers rely on that (e.g. the toolbar's Copy button *is* the trigger).

## What changed in the refactor ([issue 10349](https://github.com/epam/ketcher/issues/10349))

Goal: remove the deprecated `document.execCommand` / `document.queryCommandSupported` APIs from the main paths and gate every async Clipboard API use behind an explicit secure-context check.

| Area | Before | After |
| --- | --- | --- |
| `canExecuteClipboardCommand` | `queryCommandSupported(action)` then **unconditional** `execCommand(action)` as part of the support check | Dispatches a synthetic `ClipboardEvent` on `document.activeElement`; `execCommand` survives only as an insecure-context fallback, accessed defensively (it may not exist) |
| Non-Safari legacy copy | "Double event" hack: a module-level `shouldSkipCopyEvent` flag, a one-shot window `copy` listener, and a re-dispatched `execCommand('copy')` after the async server call (broke for operations > 5 s) | Gone. Replaced by the tiered `handleCopyEvent`: full async write, or synchronous legacy write for trusted events, or a `writeText` fallback for synthetic events |
| Write capability check | `isClipboardAPIAvailable() && !isSafariBrowser()` | Also requires `isSecureContext`, a `ClipboardItem` constructor, and `navigator.clipboard.write` |
| Read capability check | `isClipboardAPIAvailable()` (paste) / `navigator.clipboard?.read` (Ctrl+Alt+V) | Both unified behind `isAsyncClipboardReadAvailable()`, which adds the secure-context requirement |
| Helpers | Copy logic inlined in the listener | Extracted `handleCopyEvent` / `applyLegacyCopy`; `isSecureClipboardContext` / `isAsyncClipboardReadAvailable` introduced |

Behavioral consequences to be aware of:

- **No more hidden `execCommand` side effect** during toolbar enablement checks in secure contexts; the synthetic-event path is standards-based.
- **Synthetic events carry no `clipboardData`** (`event.clipboardData === null`). Legacy write paths must not rely on it when the event comes from `canExecuteClipboardCommand`; that is why both the copy and cut legacy branches switch on `event.clipboardData` and fall back to `onLegacyCopy`/`onLegacyCut` + `writeText`. Verified in Safari: without the fallback, toolbar Copy silently wrote nothing and toolbar Cut erased the selection while writing nothing.
- **Long copy operations no longer lose the clipboard**: the old non-Safari fallback depended on the browser's ~5 s transient-activation window; the async tiers don't.
- **Non-async copy data now comes from the local serializer**: wherever the full async write is unavailable (Safari, Firefox < 127, plain HTTP), `text/plain` is produced by `onLegacyCopy` (local `MolSerializer`) instead of the old hack's server-side `molAuto` conversion. Minor MOL fidelity differences are possible; trusted events still write all formats (including KET).
- **Remaining trade-off**: synthetic (toolbar-triggered) copies on those browsers write `text/plain` only, because there is no `clipboardData` to write into and those browsers lack multi-format async write.
- **Stricter gating**: an insecure deployment (plain HTTP) now deterministically uses the legacy synchronous path for everything instead of failing on an unavailable `navigator.clipboard`.
