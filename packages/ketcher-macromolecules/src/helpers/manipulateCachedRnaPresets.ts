import { IRnaLabeledPreset } from 'ketcher-core';
import { localStorageWrapper } from './localStorage';
import { CUSTOM_PRESETS } from '../constants';
import { getRnaPresetKey } from './getPreset';

// Get custom presets from LocalStorage
export const getCachedCustomRnaPresets = (): IRnaLabeledPreset[] | undefined =>
  localStorageWrapper.getItem(CUSTOM_PRESETS);

const getPresetIndexInList = (name?: string, presetId?: string): number => {
  const presets = getCachedCustomRnaPresets();
  return (
    presets?.findIndex(
      (cachedPreset) =>
        getRnaPresetKey(cachedPreset) ===
        getRnaPresetKey({ name, id: presetId }),
    ) ?? -1
  );
};

// Save or update custom preset in LocalStorage
export const setCachedCustomRnaPreset = (preset: IRnaLabeledPreset) => {
  const presetToSet = { ...preset };
  const cachedPresets = getCachedCustomRnaPresets() ?? [];

  const presetIndexInCachedList = getPresetIndexInList(
    presetToSet.nameInList,
    presetToSet.id,
  );

  presetToSet.nameInList = presetToSet.name;

  if (presetIndexInCachedList > -1) {
    cachedPresets.splice(presetIndexInCachedList, 1, presetToSet);
    localStorageWrapper.setItem(CUSTOM_PRESETS, cachedPresets);
  } else {
    localStorageWrapper.setItem(CUSTOM_PRESETS, [
      ...cachedPresets,
      presetToSet,
    ]);
  }
};

// Delete custom preset from LocalStorage
export const deleteCachedCustomRnaPreset = (
  presetName?: string,
  presetId?: string,
) => {
  if (!presetName && !presetId) return;

  const cachedPresets = getCachedCustomRnaPresets();
  const presetIndexInCachedList = getPresetIndexInList(presetName, presetId);

  if (!cachedPresets || presetIndexInCachedList < 0) {
    return;
  }

  cachedPresets.splice(presetIndexInCachedList, 1);

  if (cachedPresets.length > 0)
    localStorageWrapper.setItem(CUSTOM_PRESETS, cachedPresets);
  else localStorageWrapper.removeItem(CUSTOM_PRESETS);
};

// Toggle 'favorite' field in custom preset from LocalStorage
export const toggleCachedCustomRnaPresetFavorites = (
  presetName?: string,
  presetId?: string,
) => {
  if (!presetName && !presetId) return;

  const cachedPresets = getCachedCustomRnaPresets();
  const presetIndexInCachedList = getPresetIndexInList(presetName, presetId);

  if (!cachedPresets || presetIndexInCachedList <= -1) {
    return;
  }

  cachedPresets[presetIndexInCachedList].favorite =
    !cachedPresets[presetIndexInCachedList].favorite;
  localStorageWrapper.setItem(CUSTOM_PRESETS, cachedPresets);
};
