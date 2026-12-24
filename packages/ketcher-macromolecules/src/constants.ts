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

import type { MonomerLibraryTab } from 'ketcher-core';

export const MONOMER_LIBRARY_FAVORITES = 'FAVORITES';
export const MONOMER_LIBRARY_PEPTIDES = 'PEPTIDE';

export const MONOMER_TYPES = {
  PEPTIDE: 'PEPTIDE',
  CHEM: 'CHEM',
  RNA: 'RNA',
} as const;
export type LibraryNameType =
  | typeof MONOMER_LIBRARY_FAVORITES
  | keyof typeof MONOMER_TYPES;

export enum MonomerGroups {
  SUGARS = 'Sugars',
  BASES = 'Bases',
  PHOSPHATES = 'Phosphates',
  PEPTIDES = 'Amino Acids',
  NUCLEOTIDES = 'Nucleotides',
}

export enum MonomerGroupCodes {
  R = 'R',
  A = 'A',
  C = 'C',
  G = 'G',
  T = 'T',
  U = 'U',
  X = 'X',
  P = 'P',
}

export const MonomerCodeToGroup: Record<MonomerGroupCodes, MonomerGroups> = {
  R: MonomerGroups.SUGARS,
  A: MonomerGroups.BASES,
  C: MonomerGroups.BASES,
  G: MonomerGroups.BASES,
  T: MonomerGroups.BASES,
  U: MonomerGroups.BASES,
  X: MonomerGroups.BASES,
  P: MonomerGroups.PHOSPHATES,
} as const;

export const AMINO_ACID_ONE_TO_THREE_LETTER_CODE: Record<string, string> = {
  A: 'Ala',
  B: 'Asx',
  C: 'Cys',
  D: 'Asp',
  E: 'Glu',
  F: 'Phe',
  G: 'Gly',
  H: 'His',
  I: 'Ile',
  J: 'Xle',
  K: 'Lys',
  L: 'Leu',
  M: 'Met',
  N: 'Asn',
  O: 'Pyl',
  P: 'Pro',
  Q: 'Gln',
  R: 'Arg',
  S: 'Ser',
  T: 'Thr',
  U: 'Sec',
  V: 'Val',
  W: 'Trp',
  X: 'Xaa',
  Y: 'Tyr',
  Z: 'Glx',
} as const;

export const FAVORITE_ITEMS_UNIQUE_KEYS = 'favoriteItemsUniqueKeys';
export const CUSTOM_PRESETS = 'ketcher_custom_presets';
export const PRESET_PHOSPHATE_FILTER_STORAGE_KEY =
  'ketcher_preset_phosphate_filter';
export const SEQUENCE_TYPE_STORAGE_KEY = 'ketcher_polymer_sequence_type';

export const NoNaturalAnalogueGroupCode = 'X';

export const DNA_TEMPLATE_NAME_PART = 'thymine';
export const RNA_TEMPLATE_NAME_PART = 'uracil';

export const LIBRARY_TAB_INDEX = {
  FAVORITES: 0,
  PEPTIDES: 1,
  RNA: 2,
  CHEM: 3,
} as const;

export const LIBRARY_TAB_INDEX_BY_NAME: Record<MonomerLibraryTab, number> = {
  Favorites: LIBRARY_TAB_INDEX.FAVORITES,
  Peptide: LIBRARY_TAB_INDEX.PEPTIDES,
  RNA: LIBRARY_TAB_INDEX.RNA,
  CHEM: LIBRARY_TAB_INDEX.CHEM,
};

export const FavoriteStarSymbol = '★';
