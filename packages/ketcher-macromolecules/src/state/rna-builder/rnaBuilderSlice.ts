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

import { createSelector, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { IRnaPreset } from 'components/monomerLibrary/RnaBuilder/types';
import { RootState } from 'state';
import {
  getRnaPresetPhosphatePosition,
  LabeledNodesWithPositionInSequence,
  MONOMER_CONST,
  MonomerOrAmbiguousType,
  RnaPhosphatePosition,
  RnaPresetWithOptionalFields,
} from 'ketcher-core';
import { localStorageWrapper } from 'helpers/localStorage';
import {
  FAVORITE_ITEMS_UNIQUE_KEYS,
  MonomerGroups,
  PRESET_PHOSPHATE_FILTER_STORAGE_KEY,
} from 'src/constants';
import {
  deleteCachedCustomRnaPreset,
  getCachedCustomRnaPresets,
  setCachedCustomRnaPreset,
  toggleCachedCustomRnaPresetFavorites,
} from 'helpers/manipulateCachedRnaPresets';
import { transformRnaPresetToRnaLabeledPreset } from './rnaBuilderSlice.helper';
import { getValidations } from 'helpers/rnaValidations';
import { getRnaPresetKey } from 'helpers/getPreset';
import {
  isShortNameOnlySearch,
  selectAxoLabsAliasesByPresetName,
  selectSearchFilter,
} from 'state/library';
import { castDraft } from 'immer';

export enum RnaBuilderPresetsItem {
  Presets = 'Presets',
}

export type RnaBuilderNucleotidesItem = 'Nucleotides';

export type RnaBuilderItem =
  RnaBuilderPresetsItem | MonomerGroups | RnaBuilderNucleotidesItem;

// Filter applied to RNA presets in the library based on the position of the
// phosphate group in the preset. Each flag enables one of three buckets:
// presets with phosphate on the 5' end, on the 3' end, or without phosphate.
// Per spec: the "all on" and "all off" states are semantically equivalent
// (both display every preset); the default state is "all off".
export interface PresetPhosphateFilter {
  fivePrime: boolean;
  threePrime: boolean;
  noPhosphate: boolean;
}

// Read the persisted filter (if any) from localStorage. Falls back to the
// default "all off" state defined by the spec.
const readPersistedPresetPhosphateFilter = (): PresetPhosphateFilter => {
  const stored: unknown = localStorageWrapper.getItem(
    PRESET_PHOSPHATE_FILTER_STORAGE_KEY,
  );
  return stored &&
    typeof stored === 'object' &&
    typeof (stored as PresetPhosphateFilter).fivePrime === 'boolean' &&
    typeof (stored as PresetPhosphateFilter).threePrime === 'boolean' &&
    typeof (stored as PresetPhosphateFilter).noPhosphate === 'boolean'
    ? (stored as PresetPhosphateFilter)
    : { fivePrime: false, threePrime: false, noPhosphate: false };
};

interface IRnaBuilderState {
  activePreset: IRnaPreset | null;
  sequenceSelection: LabeledNodesWithPositionInSequence[] | undefined;
  sequenceSelectionName: string | undefined;
  isSequenceFirstsOnlyNucleoelementsSelected: boolean | undefined;
  activePresetMonomerGroup: {
    groupName: MonomerGroups;
    groupItem: MonomerOrAmbiguousType;
  } | null;
  groupItemValidations: {
    [MonomerGroups.BASES]: string[];
    [MonomerGroups.SUGARS]: string[];
    [MonomerGroups.PHOSPHATES]: string[];
  };
  presetsDefault: IRnaPreset[];
  presetsCustom: IRnaPreset[];
  activeRnaBuilderItem?: RnaBuilderItem | null;
  activeMonomerKey: string | null;
  isEditMode: boolean;
  uniqueNameError: string;
  invalidPresetError: string;
  invalidPresetNameError: string;
  activePresetForContextMenu: IRnaPreset | null;
  presetPhosphateFilter: PresetPhosphateFilter;
  // The preset that was active when "Duplicate and Edit" started, so Cancel
  // can bring it back
  presetBeforeDuplicate: IRnaPreset | null;
}

const initialState: IRnaBuilderState = {
  activePreset: null,
  sequenceSelection: undefined,
  sequenceSelectionName: undefined,
  isSequenceFirstsOnlyNucleoelementsSelected: undefined,
  activePresetMonomerGroup: null,
  groupItemValidations: {
    [MonomerGroups.BASES]: [],
    [MonomerGroups.SUGARS]: [],
    [MonomerGroups.PHOSPHATES]: [],
  },
  presetsDefault: [],
  presetsCustom: [],
  activeRnaBuilderItem: null,
  activeMonomerKey: null,
  isEditMode: false,
  uniqueNameError: '',
  invalidPresetError: '',
  invalidPresetNameError: '',
  activePresetForContextMenu: null,
  presetPhosphateFilter: readPersistedPresetPhosphateFilter(),
  presetBeforeDuplicate: null,
};

const getPresetFavoriteKey = (preset: IRnaPreset) =>
  `${preset.id ? getRnaPresetKey(preset) : preset.name}_${MONOMER_CONST.RNA}`;

export const monomerGroupToPresetGroup = {
  [MonomerGroups.BASES]: 'base',
  [MonomerGroups.SUGARS]: 'sugar',
  [MonomerGroups.PHOSPHATES]: 'phosphate',
};

const toActivePreset = (preset: IRnaPreset): IRnaPreset => ({
  ...preset,
  nameInList: preset.name,
});

export const rnaBuilderSlice = createSlice({
  name: 'rna-builder',
  initialState,
  reducers: {
    createNewPreset: (state) => {
      state.activePreset = {
        base: undefined,
        sugar: undefined,
        phosphate: undefined,
        name: '',
        nameInList: '',
      };
      state.presetBeforeDuplicate = null;
    },
    setActivePreset: (state, action: PayloadAction<IRnaPreset>) => {
      state.activePreset = toActivePreset(action.payload);
      state.presetBeforeDuplicate = null;
    },
    startPresetDuplication: (state, action: PayloadAction<IRnaPreset>) => {
      state.presetBeforeDuplicate = state.activePreset;
      state.activePreset = toActivePreset(action.payload);
    },
    setSequenceSelection: (
      state: RootState,
      action: PayloadAction<LabeledNodesWithPositionInSequence[]>,
    ) => {
      state.sequenceSelection = [...action.payload];
    },
    setSequenceSelectionName: (state, action: PayloadAction<string>) => {
      state.sequenceSelectionName = action.payload;
    },
    setIsSequenceFirstsOnlyNucleoelementsSelected: (
      state,
      action: PayloadAction<boolean>,
    ) => {
      state.isSequenceFirstsOnlyNucleoelementsSelected = action.payload;
    },
    setActivePresetForContextMenu: (
      state,
      action: PayloadAction<IRnaPreset>,
    ) => {
      state.activePresetForContextMenu = action.payload;
    },
    setPresetPhosphateFilter: (
      state,
      action: PayloadAction<PresetPhosphateFilter>,
    ) => {
      state.presetPhosphateFilter = action.payload;
      // Persist the filter to localStorage so the user's choice survives
      // page reloads (spec 7.5).
      localStorageWrapper.setItem(
        PRESET_PHOSPHATE_FILTER_STORAGE_KEY,
        action.payload,
      );
    },
    setActivePresetName: (state, action: PayloadAction<string>) => {
      if (!state.activePreset) return;
      state.activePreset.name = action.payload;
    },
    setActiveRnaBuilderItem: (
      state,
      action: PayloadAction<RnaBuilderItem | null>,
    ) => {
      state.activeRnaBuilderItem = action.payload;
    },
    recalculateRnaBuilderValidations: (
      state,
      action: PayloadAction<{
        rnaPreset: IRnaPreset;
        isEditMode: boolean;
        selectedPhosphatePosition?: RnaPhosphatePosition;
      }>,
    ) => {
      const { sugarValidations, phosphateValidations, baseValidations } =
        getValidations(
          action.payload.rnaPreset,
          action.payload.isEditMode,
          action.payload.selectedPhosphatePosition ??
            getRnaPresetPhosphatePosition(
              action.payload.rnaPreset as Pick<
                IRnaPreset,
                'sugar' | 'phosphate' | 'connections'
              >,
            ),
        );

      state.groupItemValidations[MonomerGroups.SUGARS] = sugarValidations;
      state.groupItemValidations[MonomerGroups.BASES] = baseValidations;
      state.groupItemValidations[MonomerGroups.PHOSPHATES] =
        phosphateValidations;
    },
    setActivePresetMonomerGroup: (
      state,
      action: PayloadAction<{
        groupName: MonomerGroups;
        groupItem: MonomerOrAmbiguousType;
      } | null>,
    ) => {
      state.activePresetMonomerGroup = action.payload
        ? // use castDraft to bypass the Immer draft type checking, allowing us to assign a possibly non-draft value to the state. This is necessary because the groupItem can be either a MonomerItemType or an AmbiguousMonomerType, and Immer's type checking can be too strict in this case.
          castDraft(action.payload)
        : null;
    },
    savePreset: (state, action: PayloadAction<IRnaPreset>) => {
      const preset = action.payload;
      const newPreset = { ...preset };

      setCachedCustomRnaPreset(transformRnaPresetToRnaLabeledPreset(newPreset));

      // Save or update preset in Store
      if (newPreset.id || newPreset.nameInList) {
        const presetIndexInList = state.presetsCustom.findIndex(
          (presetInList) =>
            getRnaPresetKey(presetInList) ===
            getRnaPresetKey({
              id: newPreset.id,
              name: newPreset.nameInList,
            }),
        );
        newPreset.nameInList = newPreset.name;
        if (presetIndexInList === -1) {
          state.presetsCustom.push(newPreset);
        } else {
          state.presetsCustom.splice(presetIndexInList, 1, newPreset);
        }
      } else {
        state.presetsCustom.push(newPreset);
      }

      if (!state.activePreset) return;
      state.activePreset.nameInList = newPreset.name;
    },
    deletePreset: (state, action: PayloadAction<IRnaPreset>) => {
      const preset = action.payload;

      deleteCachedCustomRnaPreset(preset.name, preset.id);

      // Delete preset from Store
      const presetIndexInList = state.presetsCustom.findIndex(
        (presetInList) =>
          getRnaPresetKey(presetInList) === getRnaPresetKey(preset),
      );
      if (presetIndexInList >= 0) {
        state.presetsCustom.splice(presetIndexInList, 1);
      }
      state.presetsDefault = state.presetsDefault.filter(
        (item) => getRnaPresetKey(item) !== getRnaPresetKey(preset),
      );

      const favorites: string[] =
        localStorageWrapper.getItem(FAVORITE_ITEMS_UNIQUE_KEYS) ?? [];
      const hasLegacyPresetWithSameName = [
        ...state.presetsDefault,
        ...state.presetsCustom,
      ].some((item) => !item.id && item.name === preset.name);
      localStorageWrapper.setItem(
        FAVORITE_ITEMS_UNIQUE_KEYS,
        favorites.filter(
          (key) =>
            key !== getPresetFavoriteKey(preset) &&
            (hasLegacyPresetWithSameName ||
              key !== `${preset.name}_${MONOMER_CONST.RNA}`),
        ),
      );

      if (
        state.activePreset &&
        getRnaPresetKey(state.activePreset) === getRnaPresetKey(preset)
      ) {
        state.activePreset = null;
      }
    },
    setIsEditMode: (state, action: PayloadAction<boolean>) => {
      state.isEditMode = action.payload;
    },
    setUniqueNameError: (state, action: PayloadAction<string>) => {
      state.uniqueNameError = action.payload;
    },
    setInvalidPresetError: (state, action: PayloadAction<string>) => {
      state.invalidPresetError = action.payload;
    },
    setInvalidPresetNameError: (state, action: PayloadAction<string>) => {
      state.invalidPresetNameError = action.payload;
    },
    setDefaultPresets: (
      state: RootState,
      action: PayloadAction<IRnaPreset[]>,
    ) => {
      state.presetsDefault = action.payload;
    },
    setCustomPresets: (
      state: RootState,
      action: PayloadAction<IRnaPreset[]>,
    ) => {
      state.presetsCustom = action.payload;
    },

    setFavoritePresetsFromLocalStorage: (state: RootState) => {
      const favoritesInLocalStorage: unknown = localStorageWrapper.getItem(
        FAVORITE_ITEMS_UNIQUE_KEYS,
      );

      if (!favoritesInLocalStorage || !Array.isArray(favoritesInLocalStorage)) {
        return;
      }

      const favoriteKeys = new Set(favoritesInLocalStorage);
      const presetNameCounts = new Map<IRnaPreset['name'], number>();
      for (const { name } of [
        ...state.presetsDefault,
        ...state.presetsCustom,
      ]) {
        presetNameCounts.set(name, (presetNameCounts.get(name) ?? 0) + 1);
      }
      let migratedLegacyFavorite = false;
      state.presetsDefault = state.presetsDefault.map((preset) => {
        const uniqueKey = getPresetFavoriteKey(preset);
        const legacyKey = `${preset.name}_${MONOMER_CONST.RNA}`;
        const canUseLegacyKey = presetNameCounts.get(preset.name) === 1;

        if (preset.id && canUseLegacyKey && favoriteKeys.has(legacyKey)) {
          favoriteKeys.add(uniqueKey);
          favoriteKeys.delete(legacyKey);
          migratedLegacyFavorite = true;
        }

        if (favoriteKeys.has(uniqueKey)) {
          return {
            ...preset,
            favorite: true,
          };
        }

        return preset;
      });
      if (migratedLegacyFavorite) {
        localStorageWrapper.setItem(FAVORITE_ITEMS_UNIQUE_KEYS, [
          ...favoriteKeys,
        ]);
      }
    },

    clearFavorites: (state: RootState) => {
      state.presetsDefault = [];
    },

    setActiveMonomerKey: (state, action: PayloadAction<string>) => {
      state.activeMonomerKey = action.payload;
    },

    togglePresetFavorites: (state, action: PayloadAction<IRnaPreset>) => {
      // Find preset to update in default presets
      const presetIndex = state.presetsDefault.findIndex(
        (presetInList) =>
          getRnaPresetKey(presetInList) === getRnaPresetKey(action.payload),
      );
      // Find preset to update in custom presets
      const presetCustomIndex = state.presetsCustom.findIndex(
        (presetInList) =>
          getRnaPresetKey(presetInList) === getRnaPresetKey(action.payload),
      );

      // If updating default preset
      if (presetIndex >= 0) {
        const favorite = state.presetsDefault[presetIndex].favorite;
        state.presetsDefault[presetIndex].favorite = !favorite;
        const cachedSource = getCachedCustomRnaPresets()?.find(
          (preset) => preset.id && preset.id === action.payload.id,
        );
        if (cachedSource) {
          setCachedCustomRnaPreset({ ...cachedSource, favorite: !favorite });
        }
        // If updating custom preset
      } else if (presetCustomIndex >= 0) {
        toggleCachedCustomRnaPresetFavorites(
          state.presetsCustom[presetCustomIndex].name,
          state.presetsCustom[presetCustomIndex].id,
        );
        const favorite = state.presetsCustom[presetCustomIndex].favorite;
        state.presetsCustom[presetCustomIndex].favorite = !favorite;
        return;
      }

      const uniquePresetKey = getPresetFavoriteKey(action.payload);
      const legacyKey = `${action.payload.name}_${MONOMER_CONST.RNA}`;
      const hasLegacyPresetWithSameName = [
        ...state.presetsDefault,
        ...state.presetsCustom,
      ].some((item) => !item.id && item.name === action.payload.name);
      const favoriteItemsUniqueKeys = (
        (localStorageWrapper.getItem(FAVORITE_ITEMS_UNIQUE_KEYS) ??
          []) as string[]
      ).filter(
        (key) =>
          !action.payload.id ||
          hasLegacyPresetWithSameName ||
          key !== legacyKey,
      );

      const isKeyAlreadyExisted: boolean =
        !state.presetsDefault[presetIndex]?.favorite;

      if (isKeyAlreadyExisted) {
        localStorageWrapper.setItem(
          FAVORITE_ITEMS_UNIQUE_KEYS,
          favoriteItemsUniqueKeys.filter(
            (targetKey) => targetKey !== uniquePresetKey,
          ),
        );
      } else {
        favoriteItemsUniqueKeys.push(uniquePresetKey);
        localStorageWrapper.setItem(
          FAVORITE_ITEMS_UNIQUE_KEYS,
          favoriteItemsUniqueKeys,
        );
      }
    },
  },
});

export const selectRnaBuilderSlice = (state: RootState): IRnaBuilderState =>
  state.rnaBuilder;

export const selectActiveRnaBuilderItem = (state: RootState): RnaBuilderItem =>
  state.rnaBuilder.activeRnaBuilderItem;

export const selectGroupItemValidations = (state: RootState): RnaBuilderItem =>
  state.rnaBuilder.groupItemValidations;

export const selectActivePreset = (state: RootState): IRnaPreset =>
  state.rnaBuilder.activePreset;

export const selectPresetBeforeDuplicate = (
  state: RootState,
): IRnaPreset | null => state.rnaBuilder.presetBeforeDuplicate;

export const selectSequenceSelection = (
  state: RootState,
): LabeledNodesWithPositionInSequence[] => state.rnaBuilder.sequenceSelection;

export const selectSequenceSelectionName = (state: RootState): string =>
  state.rnaBuilder.sequenceSelectionName;

export const hasOnlyFirstNucleotidesSelected = (state: RootState): boolean =>
  state.rnaBuilder.isSequenceFirstsOnlyNucleoelementsSelected;

export const isRnaBaseModificationBlocked = (state: RootState): boolean =>
  Boolean(
    state.rnaBuilder.sequenceSelection?.some(
      (labeledNode) => labeledNode.isInSelectedAntisensePair,
    ),
  );

export const selectIsBaseModificationBlocked = (state: RootState): boolean =>
  Boolean(
    state.rnaBuilder.sequenceSelection?.some(
      (labeledNode) => labeledNode.isInSelectedAntisensePair,
    ),
  );

export const selectCurrentMonomerGroup = (
  preset: IRnaPreset,
  groupName: MonomerGroups | string,
) => {
  if (!preset || !Object.hasOwn(monomerGroupToPresetGroup, groupName)) return;

  return preset[monomerGroupToPresetGroup[groupName]];
};

export const selectActivePresetMonomerGroup = (state: RootState) =>
  state.rnaBuilder.activePresetMonomerGroup;

export const isRnaPresetReadyToSave = (preset: IRnaPreset): boolean => {
  return Boolean(
    preset.name && preset.sugar && (preset.base || preset.phosphate),
  );
};

export const isRnaBuilderEditMode = (state: RootState): boolean => {
  return state.rnaBuilder.isEditMode;
};

export const selectPresetFullName = (preset: IRnaPreset): string => {
  if (!preset) return '';
  const sugar = preset.sugar?.label ?? preset.sugar?.props.MonomerName ?? '';
  const base = preset.base?.label ?? preset.base?.props.MonomerName ?? '';
  const phosphate =
    preset.phosphate?.label ?? preset.phosphate?.props.MonomerName ?? '';
  let fullName = sugar;

  if (sugar && phosphate) {
    fullName += `(${base})`;
  } else if (base && (sugar || phosphate)) {
    fullName += `(${base})`;
  } else {
    fullName += base;
  }

  // The phosphate is always appended, whatever position the picker holds:
  // prefixing it for 5' leaves no cue where the phosphate label ends and the
  // sugar label begins, so the name would become ambiguous (#9693).
  if (phosphate) {
    fullName += phosphate;
  }

  return fullName;
};

export const selectUniqueNameError = (state: RootState) => {
  return state.rnaBuilder.uniqueNameError;
};

export const selectInvalidPresetError = (state: RootState) => {
  return state.rnaBuilder.invalidPresetError;
};

export const selectInvalidPresetNameError = (state: RootState) => {
  return state.rnaBuilder.invalidPresetNameError;
};

export const isActiveRnaPresetNewAndEmpty = (state: RootState): boolean => {
  const activePreset = state.rnaBuilder.activePreset;
  return (
    activePreset &&
    !activePreset.nameInList &&
    !activePreset.name &&
    !activePreset.sugar &&
    !activePreset.base &&
    !activePreset.phosphate
  );
};

export const selectActivePresetForContextMenu = (state: RootState) => {
  return state.rnaBuilder.activePresetForContextMenu;
};

export const selectPresetPhosphateFilter = (
  state: RootState,
): PresetPhosphateFilter => state.rnaBuilder.presetPhosphateFilter;

export const selectPresetsInFavorites = (items: IRnaPreset[]) =>
  items.filter((item) => item.favorite);

export const selectActiveMonomerKey = (state: RootState) =>
  state.rnaBuilder.activeMonomerKey;

// Return custom and default presets
export const selectAllPresets = createSelector(
  selectRnaBuilderSlice,
  (rnaBuilderSlice): Array<IRnaPreset & { favorite?: boolean }> => {
    const { presetsDefault = [], presetsCustom = [] } = rnaBuilderSlice;
    return [...presetsDefault, ...presetsCustom];
  },
);

export const selectFilteredPresets = createSelector(
  selectAllPresets,
  selectSearchFilter,
  selectAxoLabsAliasesByPresetName,
  selectPresetPhosphateFilter,
  (
    presetsAll,
    searchFilter,
    axoLabsAliasesByPresetName,
    phosphateFilter,
  ): Array<IRnaPreset & { favorite?: boolean }> => {
    const searchText = searchFilter.toLowerCase();
    // See isShortNameOnlySearch for why '-' and '_' bypass multi-field matching.
    const shortNameOnly = isShortNameOnlySearch(searchText);

    return presetsAll
      .filter((item: IRnaPreset) => {
        const name = item.name?.toLowerCase();
        if (shortNameOnly) {
          return name?.includes(searchText) ?? false;
        }
        const sugarName = item.sugar?.label?.toLowerCase();
        const phosphateName = item.phosphate?.label?.toLowerCase();
        const baseName = item.base?.label?.toLowerCase();
        const idtName = item.idtAliases?.base?.toLowerCase();
        const axoLabsAlias =
          item.aliasAxoLabs?.toLowerCase() ??
          (!item.id && name
            ? axoLabsAliasesByPresetName.get(name)
            : undefined) ??
          '';
        const modifications = item.idtAliases?.modifications;
        const modificationAliases = modifications
          ? Object.values(modifications).filter(
              (mod): mod is string => typeof mod === 'string',
            )
          : [];
        let transformedIdtText = idtName;

        if (idtName && item.name?.includes('MOE')) {
          const base = idtName;
          const endpoint5 = modifications?.endpoint5 ?? `5${base}`;
          const internal = modifications?.internal ?? `i${base}`;
          transformedIdtText = `${endpoint5}, ${internal}`;
        }
        const slashCount = (searchText.match(/\//g) ?? []).length;
        const parts = searchText.split('/');

        if (slashCount >= 2 && parts[2] !== undefined && parts[2] !== '') {
          return false;
        }

        if (searchText.startsWith('/') && searchText.length > 1) {
          const aliasRest = searchText.slice(1);
          return (
            transformedIdtText?.toLowerCase().startsWith(aliasRest) ||
            idtName?.startsWith(aliasRest) ||
            modificationAliases.some((mod) =>
              mod.toLowerCase().startsWith(aliasRest),
            )
          );
        }

        if (searchText.endsWith('/') && searchText.length > 1) {
          const aliasRest = searchText.slice(0, -1);
          const aliasLastSymbol = searchText.at(-2);

          return (
            (transformedIdtText?.toLowerCase().endsWith(aliasRest) &&
              transformedIdtText.at(-1) === aliasLastSymbol) ||
            (idtName?.endsWith(aliasRest) &&
              idtName.at(-1) === aliasLastSymbol) ||
            modificationAliases.some(
              (mod) =>
                mod.toLowerCase().endsWith(aliasRest) &&
                mod.at(-1) === aliasLastSymbol,
            )
          );
        }

        return searchText === '/'
          ? !!item.idtAliases
          : name?.includes(searchText) ||
              sugarName?.includes(searchText) ||
              phosphateName?.includes(searchText) ||
              baseName?.includes(searchText) ||
              transformedIdtText?.toLowerCase().includes(searchText) ||
              axoLabsAlias.includes(searchText);
      })
      .filter((item: IRnaPreset) => {
        // Apply the phosphate-position filter selected via the preset toolbar.
        // Per spec 7.4, "all on" and "all off" are equivalent: both states
        // mean "no filtering", so every preset passes. If the filter is not
        // present in the store (e.g. in tests with a partial initial state),
        // treat it as "no filtering" as well.
        if (!phosphateFilter) {
          return true;
        }
        const {
          fivePrime: shouldIncludeFivePrime,
          threePrime: shouldIncludeThreePrime,
          noPhosphate: shouldIncludeNoPhosphate,
        } = phosphateFilter;
        const isAllOn =
          shouldIncludeFivePrime &&
          shouldIncludeThreePrime &&
          shouldIncludeNoPhosphate;
        const isAllOff =
          !shouldIncludeFivePrime &&
          !shouldIncludeThreePrime &&
          !shouldIncludeNoPhosphate;
        if (isAllOn || isAllOff) {
          return true;
        }
        if (!item.phosphate) {
          return shouldIncludeNoPhosphate;
        }
        const position = getRnaPresetPhosphatePosition(
          item as RnaPresetWithOptionalFields,
        );
        return position === 'left'
          ? shouldIncludeFivePrime
          : shouldIncludeThreePrime;
      });
  },
);

export const {
  setActivePreset,
  setSequenceSelection,
  setSequenceSelectionName,
  setIsSequenceFirstsOnlyNucleoelementsSelected,
  setActivePresetName,
  setActiveRnaBuilderItem,
  setActiveMonomerKey,
  recalculateRnaBuilderValidations,
  setActivePresetMonomerGroup,
  savePreset,
  deletePreset,
  createNewPreset,
  startPresetDuplication,
  setIsEditMode,
  setUniqueNameError,
  setInvalidPresetError,
  setInvalidPresetNameError,
  setDefaultPresets,
  setCustomPresets,
  setActivePresetForContextMenu,
  setPresetPhosphateFilter,
  togglePresetFavorites,
  setFavoritePresetsFromLocalStorage,
  clearFavorites,
} = rnaBuilderSlice.actions;

export const rnaBuilderReducer = rnaBuilderSlice.reducer;
