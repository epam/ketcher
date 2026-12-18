import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';
import type { Settings } from 'application/settings';

/**
The one seam every live `SettingsService` read in macro mode goes through.
Falls back to `undefined` when no ketcher instance/settings service is
registered (e.g. in unit tests), so callers must supply their own defaults.
`getKetcherId` defaults to the currently active editor's id.
*/
export function getLiveSettings(
  getKetcherId: () => string | undefined = () =>
    provideEditorInstance().ketcherId,
): Settings | undefined {
  try {
    return ketcherProvider
      .getKetcher(getKetcherId())
      .settingsService?.getSettings();
  } catch {
    return undefined;
  }
}

/**
Mirrors micro mode's `resetToSelect` behavior: `true` always resets after
placing a monomer/preset; `'paste'` only resets a paste action, which
placement via `MonomerTool`/`RnaPresetTool` is not, so it behaves like
`false` here.
*/
export function shouldResetToSelect(
  getKetcherId?: () => string | undefined,
): boolean {
  return getLiveSettings(getKetcherId)?.resetToSelect === true;
}
