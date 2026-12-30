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

import {
  createSelector,
  createSlice,
  PayloadAction,
  Slice,
} from '@reduxjs/toolkit';
import { Group } from 'components/monomerLibrary/monomerLibraryList/types';

import { IRnaPreset } from 'components/monomerLibrary/RnaBuilder/types';
import {
  AttachmentPointName,
  KetMonomerClass,
  MonomerItemType,
  MonomerOrAmbiguousType,
  SdfItem,
  AmbiguousMonomer,
  MonomerGroups,
  AmbiguousMonomerType,
  IKetIdtAliases,
  IKetMonomerGroupTemplate,
  isAmbiguousMonomerLibraryItem,
} from 'ketcher-core';
import {
  LibraryNameType,
  FAVORITE_ITEMS_UNIQUE_KEYS,
  NoNaturalAnalogueGroupCode,
  DNA_TEMPLATE_NAME_PART,
  RNA_TEMPLATE_NAME_PART,
  LIBRARY_TAB_INDEX,
  AMINO_ACID_ONE_TO_THREE_LETTER_CODE,
} from 'src/constants';
import { RootState } from 'state';
import { selectEditor } from 'state/common';
import { localStorageWrapper } from 'helpers/localStorage';
import {
  buildMonomerFilterableItem,
  getAttachmentPointNames,
  matchesMonomerLibraryFilter,
} from './monomerLibraryFilterPredicate';
import {
  defaultMonomerLibraryFilter,
  type MonomerLibraryFilterState,
} from './monomerLibraryFilterState';

export * from './monomerLibraryFilterState';

interface LibraryState {
  monomers: Group[];
  defaultRnaPresets: IKetMonomerGroupTemplate[];
  favorites: { [key: string]: Group };
  searchFilter: string;
  selectedTabIndex: number;
  monomerLibraryFilter: MonomerLibraryFilterState;
}

export type GroupedAmbiguousMonomerLibraryItemType = {
  groupTitle: string;
  groupItems: AmbiguousMonomerType[];
};

const LIBRARY_GROUP_NAME_TO_MONOMER_CLASS = {
  [MonomerGroups.PEPTIDES]: KetMonomerClass.AminoAcid,
  [MonomerGroups.BASES]: KetMonomerClass.Base,
};

type MonomerMatchData = {
  idtAliases?: IKetIdtAliases;
  name?: string;
  fullName?: string;
  helmAlias?: string;
  bilnAlias?: string;
  axoLabsAlias?: string;
  modificationTypes?: string[];
  oneLetterCode?: string;
  isAminoAcid: boolean;
};

const isAminoAcidThreeLetterCodeMatch = (
  oneLetterCode: string | undefined,
  isAminoAcid: boolean,
  searchFilter: string,
): boolean => {
  if (!isAminoAcid || !oneLetterCode) return false;
  const code = AMINO_ACID_ONE_TO_THREE_LETTER_CODE[oneLetterCode.toUpperCase()];
  return code ? code.toLowerCase().includes(searchFilter) : false;
};

// Exact '-' and '_' queries bypass normal multi-field matching because internal
// IDT/HELM/BILN-related fields can otherwise create results for characters not
// visible on the card.
const SHORT_NAME_ONLY_SEARCH_CHARACTERS: readonly string[] = ['-', '_'];

export function isShortNameOnlySearch(text: string): boolean {
  return SHORT_NAME_ONLY_SEARCH_CHARACTERS.includes(text);
}

const initialState: LibraryState = {
  monomers: [],
  defaultRnaPresets: [],
  favorites: {},
  searchFilter: '',
  selectedTabIndex: LIBRARY_TAB_INDEX.RNA,
  monomerLibraryFilter: defaultMonomerLibraryFilter,
};

export function getMonomerUniqueKey(monomer: MonomerOrAmbiguousType) {
  if (isAmbiguousMonomerLibraryItem(monomer)) {
    const ambiguousMonomer = monomer as AmbiguousMonomerType;
    return ambiguousMonomer.id || ambiguousMonomer.label;
  }

  const monomerItem = monomer as MonomerItemType;

  return `${monomerItem.props.MonomerName}___${monomerItem.props?.Name}`;
}

export function getPresetUniqueKey(preset: IRnaPreset) {
  return `${preset.name}_${preset.base?.label ?? '.'}_${
    preset.sugar?.label ?? '.'
  }_${preset.phosphate?.label ?? '.'}`;
}

export const librarySlice: Slice = createSlice({
  name: 'library',
  initialState,
  reducers: {
    loadMonomerLibrary: (
      state: RootState,
      action: PayloadAction<SdfItem[]>,
    ) => {
      const clonedMonomers = action.payload.map((monomer) => {
        return {
          ...monomer,
          props: { ...monomer.props },
        };
      });

      state.monomers = clonedMonomers;
    },

    loadDefaultPresets: (
      state: RootState,
      action: PayloadAction<IKetMonomerGroupTemplate[]>,
    ) => {
      state.defaultRnaPresets = action.payload.map((groupTemplate) => {
        return {
          ...groupTemplate,
        };
      });
    },

    setFavoriteMonomersFromLocalStorage: (state: RootState) => {
      const localFavorites = {};

      const favoritesInLocalStorage: null | string =
        localStorageWrapper.getItem(FAVORITE_ITEMS_UNIQUE_KEYS);

      if (!favoritesInLocalStorage || !Array.isArray(favoritesInLocalStorage)) {
        return;
      }

      state.monomers.forEach((monomer: MonomerItemType) => {
        const uniqueKey: string = getMonomerUniqueKey(monomer);
        const favoriteItem = favoritesInLocalStorage.find(
          (key) => key === uniqueKey,
        );

        if (!favoriteItem) {
          return;
        }

        localFavorites[uniqueKey] = {
          ...monomer,
          favorite: true,
        };
      });

      state.favorites = localFavorites;
    },

    clearFavorites: (state: RootState) => {
      state.favorites = {};
    },

    toggleMonomerFavorites: (
      state: RootState,
      action: PayloadAction<MonomerItemType>,
    ) => {
      const key: string = getMonomerUniqueKey(action.payload);

      const favoriteItemsUniqueKeys = (localStorageWrapper.getItem(
        FAVORITE_ITEMS_UNIQUE_KEYS,
      ) ?? []) as string[];

      const favorite = Object.hasOwn(state.favorites, key)
        ? state.favorites[key]
        : undefined;
      if (favorite) {
        delete state.favorites[key];
        localStorageWrapper.setItem(
          FAVORITE_ITEMS_UNIQUE_KEYS,
          favoriteItemsUniqueKeys.filter((targetKey) => targetKey !== key),
        );
      } else {
        state.favorites[key] = { ...action.payload, favorite: true };
        favoriteItemsUniqueKeys.push(key);
        localStorageWrapper.setItem(
          FAVORITE_ITEMS_UNIQUE_KEYS,
          favoriteItemsUniqueKeys,
        );
      }
    },
    setSearchFilter: (state, action: PayloadAction<string>) => {
      state.searchFilter = action.payload;
    },
    setSelectedTabIndex: (state, action: PayloadAction<number>) => {
      state.selectedTabIndex = action.payload;
    },
    setMonomerLibraryFilter: (
      state,
      action: PayloadAction<MonomerLibraryFilterState>,
    ) => {
      state.monomerLibraryFilter = action.payload;
    },
    resetMonomerLibraryFilter: (state: RootState) => {
      state.monomerLibraryFilter = defaultMonomerLibraryFilter;
    },
  },
});

export const {
  loadMonomerLibrary,
  loadDefaultPresets,
  setFavoriteMonomersFromLocalStorage,
  clearFavorites,
  toggleMonomerFavorites,
  setSearchFilter,
  setSelectedTabIndex,
  setMonomerLibraryFilter,
  resetMonomerLibraryFilter,
} = librarySlice.actions;

export const selectAxoLabsAliasesByPresetName = createSelector(
  (state: RootState) => state.library.defaultRnaPresets,
  (defaultPresets: IKetMonomerGroupTemplate[]): Map<string, string> => {
    const presets = defaultPresets ?? [];
    return presets.reduce(
      (aliases: Map<string, string>, preset: IKetMonomerGroupTemplate) => {
        if (preset.aliasAxoLabs && preset.name) {
          aliases.set(
            preset.name.toLowerCase(),
            preset.aliasAxoLabs.toLowerCase(),
          );
        }
        return aliases;
      },
      new Map<string, string>(),
    );
  },
);

export const selectLibrarySlice = (state: RootState): LibraryState =>
  state.library;

export const selectSearchFilter = (state: RootState): string => {
  return state.library.searchFilter;
};

export const selectMonomerLibraryFilter = (
  state: RootState,
): MonomerLibraryFilterState => state.library.monomerLibraryFilter;

export const selectMonomersInCategory = (
  items: MonomerOrAmbiguousType[],
  category: LibraryNameType,
) =>
  items.filter(
    (item) => !item.isAmbiguous && item.props?.MonomerType === category,
  ) as MonomerItemType[];

export const selectAmbiguousMonomersInCategory = (
  libraryItems: MonomerOrAmbiguousType[],
  libraryGroupName: MonomerGroups,
) => {
  const ambiguousMonomerLibraryItems = libraryItems.filter((libraryItem) => {
    if (!isAmbiguousMonomerLibraryItem(libraryItem)) {
      return false;
    }

    const ambiguousMonomer = new AmbiguousMonomer(
      libraryItem,
      undefined,
      false,
    );

    return (
      LIBRARY_GROUP_NAME_TO_MONOMER_CLASS[libraryGroupName] ===
      ambiguousMonomer.monomerClass
    );
  }) as AmbiguousMonomerType[];

  if (ambiguousMonomerLibraryItems.length === 0) {
    return [];
  }

  let groupedAmbiguousMonomerLibraryItems: GroupedAmbiguousMonomerLibraryItemType[] =
    [];

  const ambiguousGroupKeyByName: Partial<Record<MonomerGroups, string>> = {
    [MonomerGroups.SUGARS]: 'macromolecules:library.ambiguousGroup.sugars',
    [MonomerGroups.PHOSPHATES]:
      'macromolecules:library.ambiguousGroup.phosphates',
    [MonomerGroups.PEPTIDES]:
      'macromolecules:library.ambiguousGroup.aminoAcids',
    [MonomerGroups.NUCLEOTIDES]:
      'macromolecules:library.ambiguousGroup.nucleotides',
  };

  if (libraryGroupName === MonomerGroups.BASES) {
    groupedAmbiguousMonomerLibraryItems = [
      {
        groupTitle: 'macromolecules:library.ambiguousGroup.bases',
        groupItems: ambiguousMonomerLibraryItems.filter((libraryItem) => {
          return (
            isAmbiguousMonomerLibraryItem(libraryItem) &&
            libraryItem.options.every(
              (option) =>
                !option.templateId
                  .toLowerCase()
                  .includes(DNA_TEMPLATE_NAME_PART) &&
                !option.templateId
                  .toLowerCase()
                  .includes(RNA_TEMPLATE_NAME_PART),
            )
          );
        }),
      },
      {
        groupTitle: 'macromolecules:library.ambiguousGroup.dnaBases',
        groupItems: ambiguousMonomerLibraryItems.filter((libraryItem) => {
          return (
            isAmbiguousMonomerLibraryItem(libraryItem) &&
            libraryItem.options.find((option) =>
              option.templateId.toLowerCase().includes(DNA_TEMPLATE_NAME_PART),
            )
          );
        }),
      },
      {
        groupTitle: 'macromolecules:library.ambiguousGroup.rnaBases',
        groupItems: ambiguousMonomerLibraryItems.filter((libraryItem) => {
          return (
            isAmbiguousMonomerLibraryItem(libraryItem) &&
            libraryItem.options.find((option) =>
              option.templateId.toLowerCase().includes(RNA_TEMPLATE_NAME_PART),
            )
          );
        }),
      },
    ];
  } else {
    groupedAmbiguousMonomerLibraryItems.push({
      groupTitle:
        ambiguousGroupKeyByName[libraryGroupName] ??
        'macromolecules:library.ambiguousGroup.chem',
      groupItems: ambiguousMonomerLibraryItems,
    });
  }

  const firstAmbiguousMonomersInLibrary = new Set(['X', 'N']);

  groupedAmbiguousMonomerLibraryItems.forEach((group) => {
    group.groupItems.sort(
      (ambiguousMonomerLibraryItem, ambiguousMonomerLibraryItemToCompare) =>
        ambiguousMonomerLibraryItem.label.localeCompare(
          ambiguousMonomerLibraryItemToCompare.label,
        ),
    );

    group.groupItems.sort((ambiguousMonomerLibraryItem) =>
      firstAmbiguousMonomersInLibrary.has(ambiguousMonomerLibraryItem.label)
        ? -1
        : 1,
    );
  });

  return groupedAmbiguousMonomerLibraryItems;
};

export const selectUnsplitNucleotides = (items: MonomerOrAmbiguousType[]) =>
  items.filter(
    (item) =>
      !item.isAmbiguous &&
      (item.props?.MonomerClass === KetMonomerClass.RNA ||
        item.props?.MonomerClass === KetMonomerClass.DNA),
  ) as MonomerItemType[];

export const selectMonomersInFavorites = (items: MonomerOrAmbiguousType[]) =>
  items.filter((item) => item.favorite && !item.isAmbiguous);

export const selectAmbiguousMonomersInFavorites = (
  items: MonomerOrAmbiguousType[],
) => {
  let favoritesAmbiguousMonomers: GroupedAmbiguousMonomerLibraryItemType[] = [];

  for (const groupName in MonomerGroups) {
    const ambiguousMonomers = selectAmbiguousMonomersInCategory(
      items,
      MonomerGroups[groupName],
    );

    favoritesAmbiguousMonomers = [
      ...favoritesAmbiguousMonomers,
      ...ambiguousMonomers,
    ];
  }

  favoritesAmbiguousMonomers.forEach((group) => {
    group.groupItems = group.groupItems.filter((item) => item.favorite);
  });

  return favoritesAmbiguousMonomers.filter((group) => group.groupItems.length);
};

export const selectFilteredMonomers = createSelector(
  (state: RootState) => state.library,
  selectEditor,
  (state, editor): Array<MonomerOrAmbiguousType & { favorite: boolean }> => {
    const { searchFilter, monomers, favorites, monomerLibraryFilter } = state;
    const normalizedSearchFilter = searchFilter.toLowerCase();
    const isShortNameOnly = isShortNameOnlySearch(normalizedSearchFilter);
    const checkMonomerMatch = (
      searchFilter: string,
      {
        idtAliases,
        name = '',
        fullName = '',
        helmAlias = '',
        bilnAlias = '',
        axoLabsAlias = '',
        modificationTypes = [],
        oneLetterCode,
        isAminoAcid,
      }: MonomerMatchData,
    ) => {
      const monomerName = name.toLowerCase();
      const monomerNameFull = fullName.toLowerCase();

      const idtBase = idtAliases?.base?.toLowerCase();

      const idtModifications = idtAliases?.modifications
        ? Object.values(idtAliases.modifications)
            .map((mod) => mod.toLowerCase())
            .join(' ')
        : '';

      const helmAliasLower = helmAlias?.toLowerCase() ?? '';
      const bilnAliasLower = bilnAlias?.toLowerCase() ?? '';
      const axoLabsAliasLower = axoLabsAlias?.toLowerCase() ?? '';
      const modificationTypesLower =
        modificationTypes && modificationTypes.length > 0
          ? modificationTypes.map((type) => type.toLowerCase()).join(' ')
          : '';

      if (searchFilter === '/') {
        return Boolean(idtBase || idtModifications);
      }

      if (searchFilter.includes('/')) {
        const parts = searchFilter.split('/');

        if (parts.length > 3 || (parts.length === 3 && parts[2] !== '')) {
          return false;
        }

        if (parts.length === 3 && parts[1] !== '') {
          const textBetweenSlashes = parts[1];

          const isIdtBaseMatch =
            idtBase?.length === textBetweenSlashes.length &&
            [...idtBase].every(
              (char, index) => char === textBetweenSlashes[index],
            );

          const hasIdtModificationMatch = idtModifications
            ? idtModifications
                .split(' ')
                .some(
                  (mod) =>
                    mod.length === textBetweenSlashes.length &&
                    [...mod].every(
                      (char, index) => char === textBetweenSlashes[index],
                    ),
                )
            : false;

          return isIdtBaseMatch || hasIdtModificationMatch;
        }

        const searchBeforeSlash = parts[0];
        const searchAfterSlash = parts[1];

        if (searchFilter.startsWith('/') && searchFilter.length > 1) {
          const positionIndicatorToModification: Record<
            string,
            'endpoint5' | 'endpoint3' | 'internal'
          > = {
            '5': 'endpoint5',
            '3': 'endpoint3',
            i: 'internal',
          };
          const modificationKey =
            positionIndicatorToModification[searchFilter[1]];

          if (!modificationKey) {
            const aliasRest = searchFilter.slice(1);
            return (
              idtBase?.startsWith(aliasRest) ||
              idtModifications
                ?.split(' ')
                .some((mod) => mod.startsWith(aliasRest))
            );
          }

          const modificationAlias =
            idtAliases?.modifications?.[modificationKey]?.toLowerCase();
          const aliasWithoutIndicator = searchFilter.slice(2);
          const isBaseMatch = aliasWithoutIndicator
            ? Boolean(idtBase?.startsWith(aliasWithoutIndicator))
            : Boolean(modificationAlias);
          const isModificationMatch = modificationAlias
            ? modificationAlias.includes(searchFilter)
            : false;

          return isBaseMatch || isModificationMatch;
        }

        if (searchFilter.endsWith('/') && searchFilter.length > 1) {
          const aliasRest = searchFilter.slice(0, -1);

          return (
            idtBase?.endsWith(aliasRest) ||
            idtModifications?.split(' ').some((mod) => mod.endsWith(aliasRest))
          );
        }

        const isIdtBaseMatch =
          idtBase?.startsWith(searchAfterSlash) &&
          idtBase?.endsWith(searchBeforeSlash);
        const hasIdtModificationMatch = idtModifications
          ? idtModifications
              .split(' ')
              .some(
                (mod) =>
                  mod.startsWith(searchAfterSlash) &&
                  mod.endsWith(searchBeforeSlash),
              )
          : false;

        return isIdtBaseMatch || hasIdtModificationMatch;
      }

      const isIdtBaseMatch = idtBase ? idtBase.includes(searchFilter) : false;
      const hasIdtModificationMatch = idtModifications
        ? idtModifications.includes(searchFilter)
        : false;

      const isHelmAliasMatch = helmAliasLower
        ? helmAliasLower.includes(searchFilter)
        : false;
      const isBilnAliasMatch = bilnAliasLower
        ? bilnAliasLower.includes(searchFilter)
        : false;
      const isAxoLabsAliasMatch = axoLabsAliasLower
        ? axoLabsAliasLower.includes(searchFilter)
        : false;
      const hasModificationTypeMatch = modificationTypesLower
        ? modificationTypesLower.includes(searchFilter)
        : false;

      const isThreeLetterCodeMatch = isAminoAcidThreeLetterCodeMatch(
        oneLetterCode,
        isAminoAcid,
        searchFilter,
      );

      const isMonomerMatch =
        monomerName.includes(searchFilter) ||
        monomerNameFull.includes(searchFilter) ||
        isIdtBaseMatch ||
        hasIdtModificationMatch ||
        isHelmAliasMatch ||
        isBilnAliasMatch ||
        isAxoLabsAliasMatch ||
        hasModificationTypeMatch ||
        isThreeLetterCodeMatch;

      return isMonomerMatch;
    };

    return monomers
      .filter((item: MonomerOrAmbiguousType) => {
        // Filter out hidden monomers - they are part of presets and should not be visible in the library
        if (!item.isAmbiguous && (item as MonomerItemType).props?.hidden) {
          return false;
        }
        if (isShortNameOnly) {
          return item.label.toLowerCase().includes(normalizedSearchFilter);
        }
        if (item.isAmbiguous) {
          const {
            label,
            id,
            idtAliases,
            monomers: components,
          } = item as AmbiguousMonomerType;

          const isAminoAcidAmbiguous =
            components.length > 0 &&
            components.every(
              (c) =>
                c.monomerItem.props.MonomerClass === KetMonomerClass.AminoAcid,
            );

          const matchesMonomer = checkMonomerMatch(normalizedSearchFilter, {
            idtAliases,
            name: label,
            fullName: id,
            oneLetterCode: label,
            isAminoAcid: isAminoAcidAmbiguous,
          });

          return (
            matchesMonomer ||
            components.some((monomer) => {
              const {
                Name,
                MonomerName,
                MonomerClass,
                idtAliases,
                aliasHELM,
                aliasBILN,
                aliasAxoLabs,
                modificationTypes,
              } = monomer.monomerItem.props;

              return checkMonomerMatch(normalizedSearchFilter, {
                idtAliases,
                name: Name,
                fullName: MonomerName,
                helmAlias: aliasHELM,
                bilnAlias: aliasBILN,
                axoLabsAlias: aliasAxoLabs,
                modificationTypes,
                oneLetterCode: MonomerName,
                isAminoAcid: MonomerClass === KetMonomerClass.AminoAcid,
              });
            })
          );
        } else {
          const {
            Name,
            MonomerName,
            MonomerClass,
            idtAliases,
            aliasHELM,
            aliasBILN,
            aliasAxoLabs,
            modificationTypes,
          } = (item as MonomerItemType).props;

          return checkMonomerMatch(normalizedSearchFilter, {
            idtAliases,
            name: Name,
            fullName: MonomerName,
            helmAlias: aliasHELM,
            bilnAlias: aliasBILN,
            axoLabsAlias: aliasAxoLabs,
            modificationTypes,
            oneLetterCode: MonomerName,
            isAminoAcid: MonomerClass === KetMonomerClass.AminoAcid,
          });
        }
      })
      .filter((item: MonomerOrAmbiguousType) => {
        // The "Filter library" panel's structured filter narrows the result
        // alongside the free-text search above. An ambiguous (variant)
        // monomer matches if any of its component monomers does, mirroring
        // the OR-across-components convention the search filter above
        // already uses for ambiguous monomers.
        if (item.isAmbiguous) {
          // Natural monomers requires a single, unambiguous natural
          // analogue; an ambiguous (variant) monomer represents a mix of
          // options by definition, so it can never itself be "natural" -
          // excluded outright rather than falling back to the
          // any-component-matches rule used by every other dimension.
          if (monomerLibraryFilter.naturalMonomers) {
            return false;
          }
          const { monomers: components } = item as AmbiguousMonomerType;
          return components.some((component) =>
            matchesMonomerLibraryFilter(
              buildMonomerFilterableItem(component.monomerItem, editor),
              monomerLibraryFilter,
              undefined,
            ),
          );
        }
        return matchesMonomerLibraryFilter(
          buildMonomerFilterableItem(item as MonomerItemType, editor),
          monomerLibraryFilter,
          undefined,
        );
      })
      .map((item: MonomerOrAmbiguousType) => {
        const key = getMonomerUniqueKey(item);
        const favorite = Object.hasOwn(favorites, key)
          ? favorites[key]
          : undefined;
        return {
          ...item,
          favorite: Boolean(favorite),
        };
      });
  },
);

export const selectMonomers = (state: RootState) => {
  return state.library.monomers;
};

// Distinct tag values across the currently loaded monomers, for the filter
// panel's tag multi-select. Not a separate registry - scanning the loaded
// library directly means a tag that no longer appears on any monomer simply
// disappears from the options on the next recompute.
export const selectAvailableMonomerTags = createSelector(
  (state: RootState) =>
    state.library.monomers as unknown as MonomerOrAmbiguousType[],
  (monomers): string[] => {
    const tags = new Set<string>();
    monomers.forEach((item) => {
      if (item.isAmbiguous) {
        (item as AmbiguousMonomerType).monomers.forEach((component) => {
          component.monomerItem.props.tags?.forEach((tag) => tags.add(tag));
        });
      } else {
        (item as MonomerItemType).props.tags?.forEach((tag) => tags.add(tag));
      }
    });
    return Array.from(tags).sort();
  },
);

// Every Rn attachment-point name the enum defines, in ascending order -
// `HYDROGEN` isn't a selectable Rn and is excluded.
const ALL_ATTACHMENT_POINT_NAMES_IN_ORDER: AttachmentPointName[] = [
  AttachmentPointName.R1,
  AttachmentPointName.R2,
  AttachmentPointName.R3,
  AttachmentPointName.R4,
  AttachmentPointName.R5,
  AttachmentPointName.R6,
  AttachmentPointName.R7,
  AttachmentPointName.R8,
];

// Distinct Rn attachment-point names across the currently loaded monomers
// (an ambiguous monomer contributes each of its components' names), sorted
// R1..Rmax. Bounds the "Attachment points" filter's plain Rn options to
// what the library actually contains, per issue epam/ketcher#12607
// requirement 4.2: the default library stops at R6; a host's custom library
// can extend it further.
export const selectAvailableAttachmentPointNames = createSelector(
  (state: RootState) =>
    state.library.monomers as unknown as MonomerOrAmbiguousType[],
  (monomers): AttachmentPointName[] => {
    const names = new Set<AttachmentPointName>();
    const collect = (monomerItem: MonomerItemType) => {
      getAttachmentPointNames(monomerItem).forEach((name) => names.add(name));
    };
    monomers.forEach((item) => {
      if (item.isAmbiguous) {
        (item as AmbiguousMonomerType).monomers.forEach((component) =>
          collect(component.monomerItem),
        );
      } else {
        collect(item as MonomerItemType);
      }
    });
    return ALL_ATTACHMENT_POINT_NAMES_IN_ORDER.filter((name) =>
      names.has(name),
    );
  },
);

export const selectMonomerGroups = (monomers: MonomerItemType[]) => {
  const preparedData: Record<string, MonomerItemType[]> = monomers.reduce(
    (result, monomerItem) => {
      // separate monomers by NaturalAnalogCode
      const code =
        monomerItem.props.MonomerNaturalAnalogCode ||
        NoNaturalAnalogueGroupCode;
      if (!Object.hasOwn(result, code)) {
        result[code] = [];
      }
      result[code].push({
        ...monomerItem,
        label: monomerItem.props.MonomerName,
      });
      return result;
    },
    Object.create(null),
  );

  const sortedPreparedData = Object.entries(preparedData).reduce(
    (result, [code, monomers]) => {
      const sortedMonomers = [...monomers];
      sortedMonomers.sort((a, b) => a.label.localeCompare(b.label));
      const baseIndex = sortedMonomers.findIndex(
        (monomer) => monomer.label === code,
      );
      if (baseIndex !== -1) {
        const base = sortedMonomers.splice(baseIndex, 1);
        sortedMonomers.unshift(base[0]);
      }
      result[code] = sortedMonomers;
      return result;
    },
    Object.create(null),
  );

  // generate list of monomer groups
  const preparedGroups: Group[] = [];
  const sortedGroupCodes = Object.keys(sortedPreparedData);
  sortedGroupCodes.sort((a, b) => a.localeCompare(b));

  return sortedGroupCodes.reduce((result, code) => {
    const group: Group = {
      groupTitle: code,
      groupItems: [],
    };
    sortedPreparedData[code].forEach((item: MonomerItemType) => {
      group.groupItems.push({
        ...item,
        props: { ...item.props },
      });
    });
    if (group.groupItems.length > 0) {
      result.push(group);
    }
    return result;
  }, preparedGroups);
};

export const selectCurrentTabIndex = (state) => state.library.selectedTabIndex;

export const libraryReducer = librarySlice.reducer;

export const selectDefaultRnaPresets = (state) =>
  state.library.defaultRnaPresets;
