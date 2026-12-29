/**
Settings module exports
Centralized settings management for Ketcher
*/

// Types and interfaces
export type {
  Settings,
  CssLengthUnit,
  ValenceMode,
  ValidationResult,
  ValidationError,
  SettingsListener,
  Unsubscribe,
  SettingsServiceOptions,
  ISettingsStorage,
  ISettingsValidator,
  DeepPartial,
} from './types';

export { SettingsValidationError } from './types';

export type { ISettingsService } from './ISettingsService';

// Main service
export { SettingsService } from './SettingsService';

// Storage adapters
export { LocalStorageAdapter } from './LocalStorageAdapter';
export { MemoryStorageAdapter } from './MemoryStorageAdapter';

// Validator
export { SchemaValidator } from './SchemaValidator';

// Migration
export { SettingsMigration } from './SettingsMigration';

// Schema and defaults
export {
  DEFAULT_SETTINGS,
  getDefaultSettings,
  PRESETS,
  SCHEMA,
} from './schema';
export type { PresetName } from './schema';

// Format adapters
export {
  normalizeSettingsForCore,
  normalizeSettingsForForm,
} from './settingsFormatters';
export type {
  SettingsFormValue,
  NormalizeSettingsFromCoreOptions,
} from './settingsFormatters';
