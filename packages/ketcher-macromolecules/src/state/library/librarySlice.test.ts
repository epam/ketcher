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
  AmbiguousMonomerType,
  KetAmbiguousMonomerTemplateSubType,
  KetMonomerClass,
  MonomerItemType,
  MonomerOrAmbiguousType,
} from 'ketcher-core';
import { AMINO_ACID_ONE_TO_THREE_LETTER_CODE } from 'src/constants';
import { RootState } from 'state';
import {
  defaultMonomerLibraryFilter,
  libraryReducer,
  loadMonomerLibrary,
  MonomerLibraryFilterPropertyKind,
  resetMonomerLibraryFilter,
  selectAvailableAttachmentPointNames,
  selectAvailableMonomerTags,
  selectFilteredMonomers,
  selectMonomerGroups,
  selectMonomerLibraryFilter,
  setMonomerLibraryFilter,
} from './librarySlice';

const sortLabels = (labels: string[]) =>
  labels.sort((firstLabel, secondLabel) =>
    firstLabel.localeCompare(secondLabel),
  );

const createAminoAcid = (oneLetter: string, name: string): MonomerItemType => ({
  label: oneLetter,
  struct: {} as MonomerItemType['struct'],
  props: {
    MonomerName: oneLetter,
    Name: name,
    MonomerNaturalAnalogCode: oneLetter,
    MonomerType: 'PEPTIDE',
    MonomerClass: KetMonomerClass.AminoAcid,
  },
});

const createNonAminoAcid = (
  oneLetter: string,
  name: string,
  monomerClass: KetMonomerClass,
  monomerType: string,
): MonomerItemType => ({
  label: oneLetter,
  struct: {} as MonomerItemType['struct'],
  props: {
    MonomerName: oneLetter,
    Name: name,
    MonomerNaturalAnalogCode: oneLetter,
    MonomerType: monomerType,
    MonomerClass: monomerClass,
  },
});

const createComponent = (
  oneLetter: string,
  name: string,
  monomerClass: KetMonomerClass = KetMonomerClass.AminoAcid,
) => ({
  monomerItem: {
    props: { MonomerName: oneLetter, Name: name, MonomerClass: monomerClass },
  },
});

const createAmbiguous = (
  label: string,
  components: ReturnType<typeof createComponent>[],
): AmbiguousMonomerType =>
  ({
    label,
    id: `ambiguous-${label}`,
    isAmbiguous: true,
    subtype: KetAmbiguousMonomerTemplateSubType.ALTERNATIVES,
    options: [],
    monomers: components,
  }) as unknown as AmbiguousMonomerType;

const aminoAcids: MonomerItemType[] = [
  createAminoAcid('A', 'Alanine'),
  createAminoAcid('W', 'Tryptophan'),
  createAminoAcid('I', 'Isoleucine'),
  createAminoAcid('N', 'Asparagine'),
  createAminoAcid('Q', 'Glutamine'),
  createAminoAcid('P', 'Proline'),
  createAminoAcid('R', 'Arginine'),
];

const collisionMonomers: MonomerItemType[] = [
  createNonAminoAcid('A', 'Adenine', KetMonomerClass.Base, 'RNA'),
  createNonAminoAcid('P', 'Phosphate', KetMonomerClass.Phosphate, 'RNA'),
  createNonAminoAcid('R', 'Ribose', KetMonomerClass.Sugar, 'RNA'),
];

const ambiguousAminoAcidB = createAmbiguous('B', [
  createComponent('D', 'Aspartic acid'),
  createComponent('N', 'Asparagine'),
]);
const ambiguousAminoAcidJ = createAmbiguous('J', [
  createComponent('L', 'Leucine'),
  createComponent('I', 'Isoleucine'),
]);
const ambiguousAminoAcidX = createAmbiguous('X', [
  createComponent('A', 'Alanine'),
  createComponent('W', 'Tryptophan'),
  createComponent('I', 'Isoleucine'),
  createComponent('N', 'Asparagine'),
  createComponent('Q', 'Glutamine'),
]);
const ambiguousAminoAcidZ = createAmbiguous('Z', [
  createComponent('E', 'Glutamic acid'),
  createComponent('Q', 'Glutamine'),
]);
const ambiguousNucleotideB = createAmbiguous('B', [
  createComponent('C', 'C base', KetMonomerClass.Base),
  createComponent('G', 'G base', KetMonomerClass.Base),
  createComponent('T', 'T base', KetMonomerClass.Base),
]);

const allMonomers: MonomerOrAmbiguousType[] = [
  ...aminoAcids,
  ...collisionMonomers,
  ambiguousAminoAcidB,
  ambiguousAminoAcidJ,
  ambiguousAminoAcidX,
  ambiguousAminoAcidZ,
  ambiguousNucleotideB,
];

const buildState = (
  searchFilter: string,
  monomers: MonomerOrAmbiguousType[] = allMonomers,
): RootState =>
  ({
    library: {
      searchFilter,
      monomers,
      favorites: {},
      defaultRnaPresets: [],
      selectedTabIndex: 0,
      monomerLibraryFilter: defaultMonomerLibraryFilter,
    },
    editor: { editor: undefined },
  }) as unknown as RootState;

const getMatchedLabels = (searchFilter: string) =>
  selectFilteredMonomers(buildState(searchFilter)).map((item) =>
    item.isAmbiguous
      ? (item as AmbiguousMonomerType).label
      : (item as MonomerItemType).props.MonomerName,
  );

const getMatchedAminoAcidLabels = (searchFilter: string) =>
  selectFilteredMonomers(buildState(searchFilter))
    .filter((item) => {
      if (item.isAmbiguous) {
        const ambiguous = item as AmbiguousMonomerType;
        return (
          ambiguous.monomers.length > 0 &&
          ambiguous.monomers.every(
            (c) =>
              c.monomerItem.props.MonomerClass === KetMonomerClass.AminoAcid,
          )
        );
      }
      return (
        (item as MonomerItemType).props.MonomerClass ===
        KetMonomerClass.AminoAcid
      );
    })
    .map((item) =>
      item.isAmbiguous
        ? (item as AmbiguousMonomerType).label
        : (item as MonomerItemType).props.MonomerName,
    );

describe('monomer dictionary lookups', () => {
  it.each(['constructor', 'toString', '__proto__'])(
    'groups monomers with the natural analogue code %s',
    (code) => {
      const monomer = createAminoAcid(code, 'Test');
      expect(selectMonomerGroups([monomer])).toMatchObject([
        { groupTitle: code, groupItems: [{ label: code }] },
      ]);
    },
  );

  it.each(['constructor', 'toString', '__proto__'])(
    'does not treat an inherited favorite key %s as a favorite',
    (id) => {
      const monomer = { ...ambiguousAminoAcidB, id };
      expect(
        selectFilteredMonomers(buildState('', [monomer]))[0].favorite,
      ).toBe(false);
    },
  );

  it('does not treat a falsy own favorite value as a favorite', () => {
    const state = buildState('', [ambiguousAminoAcidB]);
    state.library.favorites[ambiguousAminoAcidB.id] = undefined as never;
    expect(selectFilteredMonomers(state)[0].favorite).toBe(false);
  });
});

describe('selectFilteredMonomers — three-letter amino-acid codes', () => {
  it.each([
    ['Trp', ['W', 'X']],
    ['Ile', ['I', 'J', 'X']],
    ['Asn', ['B', 'N', 'X']],
    ['Gln', ['Q', 'X', 'Z']],
    ['Asx', ['B']],
    ['Xle', ['J']],
    ['Xaa', ['X']],
    ['Glx', ['Z']],
  ])(
    'returns expected amino-acid monomers for code %s → %j',
    (code, expectedLabels) => {
      expect(sortLabels(getMatchedAminoAcidLabels(code))).toEqual(
        sortLabels([...expectedLabels]),
      );
    },
  );

  it.each(['ala', 'ALA', 'aLa'])(
    'matches alanine case-insensitively for %s (including ambiguous X)',
    (query) => {
      expect(sortLabels(getMatchedAminoAcidLabels(query))).toEqual(['A', 'X']);
    },
  );

  it('matches partial three-letter code Tr → Trp (including ambiguous X)', () => {
    expect(sortLabels(getMatchedAminoAcidLabels('Tr'))).toEqual(['W', 'X']);
  });

  it('Gln returns Q plus ambiguous monomers that contain glutamine', () => {
    expect(sortLabels(getMatchedAminoAcidLabels('Gln'))).toEqual([
      'Q',
      'X',
      'Z',
    ]);
  });

  it('Glx returns only Z, not Gln/Q', () => {
    expect(getMatchedAminoAcidLabels('Glx')).toEqual(['Z']);
  });

  it('Ala does not return Base/Phosphate/Sugar monomers (class gate)', () => {
    const results = selectFilteredMonomers(buildState('Ala'));
    expect(results.some((item) => !item.isAmbiguous)).toBe(true);
    expect(
      results.every((item) => {
        if (item.isAmbiguous) {
          const ambiguous = item as AmbiguousMonomerType;
          return (
            ambiguous.monomers.length > 0 &&
            ambiguous.monomers.every(
              (c) =>
                c.monomerItem.props.MonomerClass === KetMonomerClass.AminoAcid,
            )
          );
        }
        const monomerClass = (item as MonomerItemType).props.MonomerClass;
        return (
          monomerClass !== KetMonomerClass.Base &&
          monomerClass !== KetMonomerClass.Phosphate &&
          monomerClass !== KetMonomerClass.Sugar
        );
      }),
    ).toBe(true);
  });

  it('Pro does not return Phosphate (class gate)', () => {
    expect(getMatchedAminoAcidLabels('Pro')).toEqual(['P']);
    expect(
      selectFilteredMonomers(buildState('Pro')).some(
        (item) =>
          !item.isAmbiguous &&
          (item as MonomerItemType).props.MonomerClass ===
            KetMonomerClass.Phosphate,
      ),
    ).toBe(false);
  });

  it('Arg does not return Ribose (class gate)', () => {
    expect(getMatchedAminoAcidLabels('Arg')).toEqual(['R']);
    expect(
      selectFilteredMonomers(buildState('Arg')).some(
        (item) =>
          !item.isAmbiguous &&
          (item as MonomerItemType).props.MonomerClass ===
            KetMonomerClass.Sugar,
      ),
    ).toBe(false);
  });

  it('Asx returns amino-acid B, not nucleotide-B monomers', () => {
    const results = selectFilteredMonomers(buildState('Asx'));
    expect(results).toHaveLength(1);
    expect(results[0].isAmbiguous).toBe(true);
    expect((results[0] as AmbiguousMonomerType).label).toBe('B');
    expect(
      (results[0] as AmbiguousMonomerType).monomers.every(
        (c) => c.monomerItem.props.MonomerClass === KetMonomerClass.AminoAcid,
      ),
    ).toBe(true);
  });

  it('still matches single-letter A and full name Tryptophan', () => {
    expect(getMatchedAminoAcidLabels('A')).toContain('A');
    expect(sortLabels(getMatchedAminoAcidLabels('Tryptophan'))).toEqual([
      'W',
      'X',
    ]);
  });

  it.each(['Xyz', 'Al@', 'Al1'])(
    'returns nothing and does not throw for invalid query %s',
    (query) => {
      expect(() => getMatchedLabels(query)).not.toThrow();
      expect(getMatchedLabels(query)).toEqual([]);
    },
  );

  it('empty search returns the full listing', () => {
    expect(selectFilteredMonomers(buildState(''))).toHaveLength(
      allMonomers.length,
    );
  });

  it('nucleotide ambiguous B matches none of the 26 three-letter amino-acid codes', () => {
    const uniqueCodes = [
      ...new Set(Object.values(AMINO_ACID_ONE_TO_THREE_LETTER_CODE)),
    ];

    uniqueCodes.forEach((code) => {
      const results = selectFilteredMonomers(buildState(code));
      expect(
        results.some(
          (item) =>
            item.isAmbiguous &&
            (item as AmbiguousMonomerType).label === 'B' &&
            (item as AmbiguousMonomerType).monomers.every(
              (c) => c.monomerItem.props.MonomerClass === KetMonomerClass.Base,
            ),
        ),
      ).toBe(false);
    });
  });

  it('ambiguous X matches Trp via its tryptophan component', () => {
    expect(sortLabels(getMatchedAminoAcidLabels('Trp'))).toEqual(['W', 'X']);
  });
});

describe('selectFilteredMonomers — hyphen and underscore (isShortNameOnlySearch)', () => {
  const makeMonomer = (
    label: string,
    monomerName: string,
    name: string,
  ): MonomerItemType => ({
    label,
    struct: {} as MonomerItemType['struct'],
    props: {
      MonomerName: monomerName,
      Name: name,
      MonomerNaturalAnalogCode: '',
      MonomerType: 'RNA',
      MonomerClass: KetMonomerClass.Sugar,
    },
  });

  it.each(['-', '_'])('filters on label only for "%s"', (char) => {
    const monomers: MonomerOrAmbiguousType[] = [
      makeMonomer(`label${char}match`, 'noChar', 'No Char'), // label → matches
      makeMonomer('noChar', `name${char}only`, 'No Char'), // MonomerName only → no match
      makeMonomer('noChar2', 'testName', `full${char}name`), // Name only → no match
      createAmbiguous(`amb${char}match`, [createComponent('A', 'Alanine')]), // ambiguous label → matches
      createAmbiguous('ambNoMatch', [
        createComponent(`comp${char}name`, 'Alanine'),
      ]), // component only → no match
    ];
    expect(
      selectFilteredMonomers(buildState(char, monomers)).map((m) => m.label),
    ).toEqual([`label${char}match`, `amb${char}match`]);
  });
});

describe('selectMonomerGroups', () => {
  it('groups a monomer with no natural analogue under X', () => {
    const monomer = createNonAminoAcid(
      'Y88',
      'Y88',
      KetMonomerClass.Base,
      'RNA',
    );
    monomer.props.MonomerNaturalAnalogCode = '';

    const groups = selectMonomerGroups([monomer]);

    expect(groups.map(({ groupTitle }) => groupTitle)).toEqual(['X']);
    expect(groups[0].groupItems.map(({ props }) => props.MonomerName)).toEqual([
      'Y88',
    ]);
  });
});

describe('monomerLibraryFilter reducers/selectors', () => {
  it('defaults every field to off/empty', () => {
    const state = libraryReducer(undefined, { type: '@@INIT' });

    expect(selectMonomerLibraryFilter({ library: state } as RootState)).toEqual(
      defaultMonomerLibraryFilter,
    );
  });

  it('sets every field via setMonomerLibraryFilter', () => {
    const applied = {
      defaultLibrary: true,
      naturalMonomers: true,
      customLibrary: true,
      recentlyCreated: true,
      tags: ['My Library'],
      properties: [MonomerLibraryFilterPropertyKind.IdtAlias],
      attachmentPoints: { names: ['R1', 'R2'], mode: 'only' as const },
    };

    const state = libraryReducer(undefined, setMonomerLibraryFilter(applied));

    expect(selectMonomerLibraryFilter({ library: state } as RootState)).toEqual(
      applied,
    );
  });

  it('resets every field back to off/empty via resetMonomerLibraryFilter', () => {
    const applied = {
      defaultLibrary: true,
      naturalMonomers: true,
      customLibrary: true,
      recentlyCreated: true,
      tags: ['My Library'],
      properties: [MonomerLibraryFilterPropertyKind.IdtAlias],
      attachmentPoints: { names: ['R1', 'R2'], mode: 'only' as const },
    };
    const withFilterApplied = libraryReducer(
      undefined,
      setMonomerLibraryFilter(applied),
    );

    const state = libraryReducer(
      withFilterApplied,
      resetMonomerLibraryFilter(undefined),
    );

    expect(selectMonomerLibraryFilter({ library: state } as RootState)).toEqual(
      defaultMonomerLibraryFilter,
    );
  });
});

describe('selectFilteredMonomers — structured filter combines with free-text search', () => {
  it('excludes a monomer that matches the search text but fails the structured filter', () => {
    const monomer = createAminoAcid('Z', 'Zorbonine');
    const state = buildState('Zorbonine', [monomer]);
    state.library.monomerLibraryFilter = {
      ...defaultMonomerLibraryFilter,
      tags: ['RequiredTag'],
    };

    expect(selectFilteredMonomers(state)).toHaveLength(0);
  });

  it('excludes a monomer that passes the structured filter but fails the search text', () => {
    const monomer = createAminoAcid('Z', 'Zorbonine');
    monomer.props = { ...monomer.props, tags: ['RequiredTag'] };
    const state = buildState('NoSuchMonomer', [monomer]);
    state.library.monomerLibraryFilter = {
      ...defaultMonomerLibraryFilter,
      tags: ['RequiredTag'],
    };

    expect(selectFilteredMonomers(state)).toHaveLength(0);
  });

  it('includes a monomer that matches both the search text and the structured filter', () => {
    const monomer = createAminoAcid('Z', 'Zorbonine');
    monomer.props = { ...monomer.props, tags: ['RequiredTag'] };
    const state = buildState('Zorbonine', [monomer]);
    state.library.monomerLibraryFilter = {
      ...defaultMonomerLibraryFilter,
      tags: ['RequiredTag'],
    };

    expect(selectFilteredMonomers(state)).toHaveLength(1);
  });
});

describe('selectFilteredMonomers — Natural monomers excludes ambiguous monomers', () => {
  const naturalComponent = (oneLetter: string, name: string) => ({
    monomerItem: {
      label: oneLetter,
      props: {
        MonomerName: oneLetter,
        Name: name,
        MonomerNaturalAnalogCode: oneLetter,
        MonomerClass: KetMonomerClass.AminoAcid,
      },
    },
  });

  it('excludes an ambiguous monomer even when every component is natural', () => {
    const ambiguousOfNaturalComponents = createAmbiguous('X2', [
      naturalComponent('A', 'Alanine'),
      naturalComponent('W', 'Tryptophan'),
    ]);
    const state = buildState('', [ambiguousOfNaturalComponents]);
    state.library.monomerLibraryFilter = {
      ...defaultMonomerLibraryFilter,
      naturalMonomers: true,
    };

    expect(selectFilteredMonomers(state)).toHaveLength(0);
  });

  it('still shows that ambiguous monomer when Natural monomers is not checked', () => {
    const ambiguousOfNaturalComponents = createAmbiguous('X2', [
      naturalComponent('A', 'Alanine'),
      naturalComponent('W', 'Tryptophan'),
    ]);
    const state = buildState('', [ambiguousOfNaturalComponents]);

    expect(selectFilteredMonomers(state)).toHaveLength(1);
  });
});

describe('selectAvailableMonomerTags', () => {
  it('includes a newly added tag after loading the library', () => {
    const monomer = createAminoAcid('Z', 'Zorbonine');
    monomer.props = { ...monomer.props, tags: ['My Library'] };

    const state = libraryReducer(undefined, loadMonomerLibrary([monomer]));

    expect(selectAvailableMonomerTags({ library: state } as RootState)).toEqual(
      ['My Library'],
    );
  });

  it('removes a tag once the only monomer carrying it is gone from the next library update', () => {
    const tagged = createAminoAcid('Z', 'Zorbonine');
    tagged.props = { ...tagged.props, tags: ['My Library'] };
    const withTag = libraryReducer(undefined, loadMonomerLibrary([tagged]));
    expect(
      selectAvailableMonomerTags({ library: withTag } as RootState),
    ).toEqual(['My Library']);

    const untagged = createAminoAcid('Y', 'Yttrine');
    const withoutTag = libraryReducer(withTag, loadMonomerLibrary([untagged]));

    expect(
      selectAvailableMonomerTags({ library: withoutTag } as RootState),
    ).toEqual([]);
  });
});

describe('selectAvailableAttachmentPointNames', () => {
  const withAttachmentPoints = (
    monomer: MonomerItemType,
    labels: string[],
  ): MonomerItemType => ({
    ...monomer,
    attachmentPoints: labels.map((label) => ({
      attachmentAtom: 0,
      leavingGroup: { atoms: [] },
      label,
    })),
  });

  it('is empty when no loaded monomer has attachment points', () => {
    const monomer = createAminoAcid('Z', 'Zorbonine');
    const state = libraryReducer(undefined, loadMonomerLibrary([monomer]));

    expect(
      selectAvailableAttachmentPointNames({ library: state } as RootState),
    ).toEqual([]);
  });

  it('returns only the Rn names present across the loaded monomers, sorted R1..Rmax (per issue #12607 4.2)', () => {
    const monomerWithR1R3 = withAttachmentPoints(
      createAminoAcid('Z', 'Zorbonine'),
      ['R1', 'R3'],
    );
    const monomerWithR6 = withAttachmentPoints(
      createAminoAcid('Y', 'Yttrine'),
      ['R6'],
    );
    const state = libraryReducer(
      undefined,
      loadMonomerLibrary([monomerWithR1R3, monomerWithR6]),
    );

    expect(
      selectAvailableAttachmentPointNames({ library: state } as RootState),
    ).toEqual(['R1', 'R3', 'R6']);
  });

  it('recomputes after a library update removes the only monomer with a given Rn', () => {
    const monomerWithR6 = withAttachmentPoints(
      createAminoAcid('Z', 'Zorbonine'),
      ['R6'],
    );
    const withR6 = libraryReducer(
      undefined,
      loadMonomerLibrary([monomerWithR6]),
    );
    expect(
      selectAvailableAttachmentPointNames({ library: withR6 } as RootState),
    ).toEqual(['R6']);

    const monomerWithR1 = withAttachmentPoints(
      createAminoAcid('Y', 'Yttrine'),
      ['R1'],
    );
    const withoutR6 = libraryReducer(
      withR6,
      loadMonomerLibrary([monomerWithR1]),
    );

    expect(
      selectAvailableAttachmentPointNames({
        library: withoutR6,
      } as RootState),
    ).toEqual(['R1']);
  });
});
