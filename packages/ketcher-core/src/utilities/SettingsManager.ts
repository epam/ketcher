/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { KetcherLogger } from './KetcherLogger';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ketcherProvider } from 'application/ketcherProvider';
import type { LayoutMode } from 'application/editor/modes/types';
import type { Settings } from 'application/settings';
import type { ValenceMode } from 'application/settings/types';

export const KETCHER_SAVED_SETTINGS_KEY = 'ketcher_editor_saved_settings';
export const KETCHER_SAVED_OPTIONS_KEY = 'ketcher-opts';

export type EditorLineLength = Record<
  Exclude<LayoutMode, 'flex-layout-mode'>,
  number
>;

const DefaultEditorLineLength: EditorLineLength = {
  'sequence-layout-mode': 30,
  'snake-layout-mode': 0,
};

export const SetEditorLineLengthAction = 'SetEditorLineLength';

/**
Shape of the selection tool persisted in local storage.
Mirrors the `ActionObj` used by the UI reducer that assigns it,
but is kept minimal here to avoid coupling `ketcher-core` to
UI-layer action types.
*/
export interface PersistedSelectionTool {
  tool: 'select';
  opts?: unknown;
}

/**
Editor mode for selection tool persistence.
- 'macro': Macromolecules mode (ketcher-macromolecules package)
- 'micro': Micromolecules mode (ketcher-react package)
*/
export type EditorMode = 'macro' | 'micro';

interface SavedSettings {
  selectionToolMacro?: PersistedSelectionTool;
  selectionToolMicro?: PersistedSelectionTool;
  disableCustomQuery?: boolean;
  editorLineLength?: EditorLineLength;
  monomerLibraryUpdates?: string[];
}

interface SavedOptions {
  ignoreChiralFlag?: boolean;
  disableQueryElements?: string[] | null;
}

export class SettingsManager {
  private static disableCustomQueryValue?: boolean;
  private static persistMonomerLibraryUpdatesValue = true;
  private static valenceModeValue: ValenceMode = 'default';

  static getSettings(): SavedSettings {
    try {
      const settings = JSON.parse(
        localStorage.getItem(KETCHER_SAVED_SETTINGS_KEY) ?? '{}',
      );
      delete settings.selectionTool;
      return settings;
    } catch (error) {
      KetcherLogger.error(
        'settingsManager.ts::SettingsManager::getSettings',
        error,
      );
      return {} as SavedSettings;
    }
  }

  static saveSettings(settings: SavedSettings) {
    if (!settings) {
      return;
    }

    localStorage.setItem(KETCHER_SAVED_SETTINGS_KEY, JSON.stringify(settings));
  }

  static getOptions(): SavedOptions {
    try {
      const optionsFromLocalStorage = JSON.parse(
        localStorage.getItem(KETCHER_SAVED_OPTIONS_KEY) ?? '{}',
      );

      // In 2.25 default bondLength was set to 2.1 by mistake.
      // Current code reset it to 40px
      // Can be removed in future versions
      if (
        optionsFromLocalStorage.bondLength === 2.1 &&
        optionsFromLocalStorage.bondLengthUnit === 'px'
      ) {
        optionsFromLocalStorage.bondLength = 40;
      }

      return optionsFromLocalStorage;
    } catch (error) {
      KetcherLogger.error(
        'SettingsManager.ts::SettingsManager::getOptions',
        error,
      );
      return {} as SavedOptions;
    }
  }

  static saveOptions(options: SavedOptions) {
    if (!options) {
      return;
    }
    localStorage.setItem(KETCHER_SAVED_OPTIONS_KEY, JSON.stringify(options));
  }

  /**
  Get the persisted selection tool for the specified editor mode.
  @param mode - 'macro' for macromolecules editor, 'micro' for micro editor
  */
  static getSelectionTool(mode: EditorMode) {
    const settings = this.getSettings();
    const key = mode === 'macro' ? 'selectionToolMacro' : 'selectionToolMicro';
    return settings[key];
  }

  /**
  Save the selection tool for the specified editor mode.
  @param mode - 'macro' for macromolecules editor, 'micro' for micro editor
  @param selectionTool - The selection tool to persist
  */
  static setSelectionTool(
    mode: EditorMode,
    selectionTool: PersistedSelectionTool | undefined,
  ) {
    const settings = this.getSettings();
    const key = mode === 'macro' ? 'selectionToolMacro' : 'selectionToolMicro';

    this.saveSettings({
      ...settings,
      [key]: selectionTool,
    });
  }

  static get editorLineLength(): EditorLineLength {
    const { editorLineLength } = this.getSettings();
    return { ...DefaultEditorLineLength, ...editorLineLength };
  }

  static set editorLineLength(newEditorLineLength: Partial<EditorLineLength>) {
    const settings = this.getSettings();
    const previousEditorLineLength =
      settings.editorLineLength ?? DefaultEditorLineLength;
    const editorLineLength = {
      ...previousEditorLineLength,
      ...newEditorLineLength,
    };

    globalThis.dispatchEvent(
      new CustomEvent<EditorLineLength>(SetEditorLineLengthAction, {
        detail: editorLineLength,
      }),
    );

    this.saveSettings({
      ...settings,
      editorLineLength,
    });
  }

  static get disableCustomQuery() {
    return this.disableCustomQueryValue;
  }

  static set disableCustomQuery(disableCustomQuery: boolean | undefined) {
    this.disableCustomQueryValue = disableCustomQuery;
  }

  static get ignoreChiralFlag() {
    const { ignoreChiralFlag } = this.getOptions();
    return ignoreChiralFlag;
  }

  static set ignoreChiralFlag(ignoreChiralFlag: boolean | undefined) {
    const options = this.getOptions();

    this.saveOptions({
      ...options,
      ignoreChiralFlag,
    });
  }

  /**
  The one seam every live `SettingsService` read in macro mode goes through.
  Falls back to `undefined` when no ketcher instance/settings service is
  registered (e.g. in unit tests), so callers must supply their own
  defaults. `getKetcherId` defaults to the currently active editor's id.
  */
  static getLiveSettings(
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
  static shouldResetToSelect(getKetcherId?: () => string | undefined): boolean {
    return this.getLiveSettings(getKetcherId)?.resetToSelect === true;
  }

  static get monomerLibraryUpdates() {
    const { monomerLibraryUpdates } = this.getSettings();
    return monomerLibraryUpdates ?? [];
  }

  static set monomerLibraryUpdates(monomerLibraryUpdates: string[]) {
    const settings = this.getSettings();

    this.saveSettings({
      ...settings,
      monomerLibraryUpdates,
    });
  }

  static addMonomerLibraryUpdate(newUpdate: string) {
    const updates = this.monomerLibraryUpdates;
    if (updates.includes(newUpdate)) {
      return;
    }

    updates.push(newUpdate);
    this.monomerLibraryUpdates = updates;
  }

  static get persistMonomerLibraryUpdates(): boolean {
    return this.persistMonomerLibraryUpdatesValue;
  }

  static set persistMonomerLibraryUpdates(value: boolean | undefined) {
    this.persistMonomerLibraryUpdatesValue = value ?? true;
  }

  static get valenceMode(): ValenceMode {
    return this.valenceModeValue;
  }

  static set valenceMode(valenceMode: ValenceMode | undefined) {
    this.valenceModeValue = valenceMode ?? 'default';
  }
}
