# Design

## Context

See proposal.md for motivation. Two integration seams already exist and this change reuses both rather than inventing a third:

1. **Render-time live read**: `ketcherProvider.getKetcher(ketcherId).settingsService?.getSettings()`, already called from `AtomRenderer.shouldDisplayStereoLabel()` and `StereoFlagRenderer.shouldDisplayStereoFlag()` (both in `packages/ketcher-core/src/application/render/renderers/`). Every D3 renderer extends `BaseRenderer`, which already exposes `this.editor` (giving `ketcherId`), so any renderer can reach `SettingsService` the same way. `provideEditorSettings()`/`editorSettings.ts` is a separate, unrelated hardcoded 2-field object (`microModeScale`/`macroModeScale`) and is not part of this seam — don't confuse the two.
2. **Options-bag forwarding**: micro mode merges `editor.serverSettings` (a `Record<string, unknown>` populated from the Redux options state) into every `structService` call that accepts a `StructServiceOptions` bag (`generateImage`, `calculate`, `layout`, …). Macro mode has no equivalent "current settings as a plain options bag" helper yet; `useRecalculateMacromoleculeProperties` builds its `calculateMacromoleculeProperties` options object by hand (`{ upc, nac }`) with no settings in it.

A third relevant fact: `Ketcher.#onSettingsChanged` (`application/ketcher.ts`) is a literal no-op already labeled "placeholder for Phase 2 integration" in a comment. This change is that Phase 2, but scoped to specific renderers/call sites reading settings live rather than a push-based update mechanism — see Decisions.

One setting has no macro-mode concept to attach to today and is explicitly out of scope (see proposal.md): `imageResolution` (macro has no image export). `rotationStep` was initially assumed to belong in the same out-of-scope bucket ("macro has no free-rotation feature"), but macro mode already has a rotation-handle drag feature for selections (`SelectBase.handleRotationMove()` in `packages/ketcher-core/src/application/editor/tools/select/SelectBase.ts`), which snapped to a hardcoded 15° constant (`ROTATION_SNAP_ANGLE`) instead of reading `rotationStep`. That was a bug, not an out-of-scope gap, and is fixed in this change: `SelectBase` now reads `rotationStep` live via the same settings seam described below, and the field is enabled (not disabled) in macro mode's Settings panel.

## Goals / Non-Goals

**Goals:**
- Make every settings-group change in proposal.md behave identically between micro and macro mode, reusing the two existing seams above.
- Disable, with an explanatory tooltip, every setting that genuinely has no macro-mode meaning, so the UI never looks broken.
- Fix the one outright bug found during investigation: macro's auto-layout call hardcodes `'smart-layout': false` regardless of the setting.

**Non-Goals:**
- No new settings, no changes to `Settings` schema/types, no changes to the Settings window's layout (that is `redesign-settings-window`, an unrelated in-progress change).
- No push-based settings propagation (subscribing renderers to `SettingsService.subscribe` and re-rendering automatically). Every renderer already redraws on its own Command-driven update cycle (see `.memory-bank/modules/rendering.md`); reading the live setting value at that point is enough, and building a push mechanism is unnecessary extra surface for this change.
- No change to how `colorStereogenicCenters`'s `BondsOnly`/`LabelsAndBonds` modes color stereo *bonds* in micro mode.

## Decisions

**Read settings live at render time, not cached on the renderer.** Each affected D3 renderer calls `ketcherProvider.getKetcher(this.editor.ketcherId).settingsService?.getSettings()` at the point it currently hardcodes a value, exactly like `AtomRenderer.shouldDisplayStereoLabel()` already does. Alternative considered: have `RenderersManager` push settings into renderer constructors once per settings change. Rejected because renderers are created/destroyed per `Command` execution (see rendering.md's update cycle), not persistently, so there is no stable instance to push updates into without a larger lifecycle change — the live-read seam that already works for stereo flags is proven and cheap (a `Map` lookup plus a getter) at this call frequency.

**Fix `smart-layout` at the call site, not by removing the override.** `Ketcher.circularLayoutMonomers()` currently passes `{ 'smart-layout': false }` unconditionally. Replace that literal with the value from `settingsService.getSettings()['smart-layout']`, falling back to the existing default if the service is absent (mirrors how `editor.serverSettings` falls back to `{}` in micro mode).

**Forward validation/calculation settings as a small, explicit allow-list, not the whole `Settings` object.** `useRecalculateMacromoleculeProperties` builds its own options bag today (`{ upc, nac }`). Extend it to also read `ignore-stereochemistry-errors`, `mass-skip-error-on-pseudoatoms`, `gross-formula-add-rsites`, `gross-formula-add-isotopes`, `valence-mode`, `aromatize-skip-superatoms` from `SettingsService` and merge them in, the same six keys micro mode forwards for the equivalent calculation. An explicit list (rather than spreading all of `Settings`) avoids accidentally forwarding macro-irrelevant or UI-only keys (`colorPickerCustomColors`, `monomerLibraryUpdates`, etc.) to Indigo.

**`resetToSelect` lives in macro's own Redux slice, not micro's.** Micro's reset logic reads `state.options.settings.resetToSelect` from `ketcher-react`'s Redux store; macro mode has a separate store (`ketcher-macromolecules`'s `editorSlice`) and does not share it. Add the reset check directly in macro's tool-switch dispatch path, reading `SettingsService` the same way the renderers do (not by trying to share Redux state across packages).

**Disable, don't hide, the macro-irrelevant settings.** `settingsFields.ts` (macromolecules Settings panel) gains a `disabled: true` + `hint` on the affected fields, conditioned on macro mode being active. Hiding them was considered but rejected: the fields already exist in the shared settings schema and are reachable via the public API regardless of UI mode, so showing them as disabled (with an explanation) is more honest than making them disappear, and matches how the issue itself asks for "disabled", not "removed".

## Risks / Trade-offs

- **[Risk]** Reading `SettingsService` on every atom/bond render call could add overhead in large macro structures with many atoms. → **Mitigation**: the existing `StereoFlagRenderer`/`AtomRenderer` calls already do this with no reported perf issue; `getSettings()` returns the service's in-memory object, not a deep clone, so the added cost is one map/property lookup per renderer per redraw — consistent with the existing seam's cost.
- **[Risk]** `bondLength`'s scope (real atom bonds only, not monomer spacing) may surprise users who expect it to space out monomers, since the issue's own list doesn't distinguish the two. → **Mitigation**: proposal.md and the spec delta call this out explicitly; the Settings hint text for `bondLength` in macro mode should say the same, decided during apply.
- **[Risk]** `reactionComponentMarginSize` has no client-side renderer code in either mode today — it's a pass-through `structService` layout option. If macro mode's own layout/auto-arrange call doesn't go through a code path that already merges in server settings, wiring it in requires finding (or creating) that merge point, which is more exploratory than the other groups. → **Mitigation**: scoped as its own task group in tasks.md so it can slip without blocking the rest of the change.

## Open Questions

- Does macro mode's own auto-arrange/layout call for reaction components on the macro canvas already accept a `StructServiceOptions`-shaped bag, or does it need one added? Left to be resolved during that task; whichever is true, the externally observable behavior (the spec's scenario) is the same.

## Resolved Questions

- `BondRenderer` had no natural place to apply `colorStereogenicCenters`'s `BondsOnly`/`LabelsAndBonds` bond-coloring behavior (bonds were colored `'black'`/selection-color only). Added `BondRenderer.getStereoBondColor()`, a seam parallel to `AtomRenderer.getStereoLabelColor()`: it mirrors micro mode's `getStereoBondColor` (`rebond.ts`), picking up the stereo-center color from whichever end atom carries a `stereoLabel`, gated on `colorStereogenicCenters` excluding `'Off'`/`'LabelsOnly'`. Wired into `createBondHoverablePath()` in place of the hardcoded `'black'` stroke/fill.
- `reactionComponentMarginSize` (and, it turned out, every other setting forwarded to a micro structService call) stopped reaching micromolecules mode's own `layout`/`clean`/`aromatize`/`dearomatize`/`automap`/`analyse`/`check` calls once it was last changed through macro's `SettingsPanelAdapter` rather than micro's own Settings dialog. `ketcher-react`'s `initOptionsState.getServerSettings()` built its options bag from the module-level `initOptionsState.settings` singleton, which only `saveSettings()` (micro's Settings-dialog thunk) kept fresh via a side-channel localStorage re-read; `syncSettingsFromCore` (the `SettingsService` subscription that both modes' UIs otherwise rely on for live values, wired in `App.tsx`) only ever updated the Redux store's `state.options.settings`, never that singleton. Fixed by having `getServerSettings()` read `this.settings` (the live state it's invoked on) instead, so it is no longer coupled to which UI path last wrote the setting. See tasks.md task 17.
