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

import { buildRnaPresetConnections, IRnaPreset } from 'ketcher-core';
import {
  rnaBuilderReducer,
  isRnaBaseModificationBlocked,
  selectFilteredPresets,
  selectIsBaseModificationBlocked,
  selectCurrentMonomerGroup,
  selectPresetFullName,
  setActivePreset,
  startPresetDuplication,
} from './rnaBuilderSlice';
import { RootState } from 'state';
import { defaultMonomerLibraryFilter } from 'state/library';

const presetMonomers = {
  sugar: { label: '5formD', props: { id: 'sugar-template-id' } } as never,
  base: { label: 'baA', props: { id: 'base-template-id' } } as never,
  phosphate: { label: 'cm', props: { id: 'phosphate-template-id' } } as never,
};

const buildPresetState = (
  searchFilter: string,
  presets: IRnaPreset[],
): RootState =>
  ({
    library: {
      searchFilter,
      monomers: [],
      favorites: {},
      defaultRnaPresets: [],
      selectedTabIndex: 0,
      monomerLibraryFilter: defaultMonomerLibraryFilter,
    },
    rnaBuilder: {
      presetsDefault: presets,
      presetsCustom: [],
      presetPhosphateFilter: {
        fivePrime: false,
        threePrime: false,
        noPhosphate: false,
      },
    },
    editor: { editor: undefined },
  }) as unknown as RootState;

const makePreset = (
  name: string,
  overrides?: Partial<IRnaPreset>,
): IRnaPreset => ({
  name,
  nameInList: name,
  ...overrides,
});

describe('base modification selectors', () => {
  it.each([
    [[], false],
    [[{ isInSelectedAntisensePair: false }], false],
    [
      [
        { isInSelectedAntisensePair: false },
        { isInSelectedAntisensePair: true },
      ],
      true,
    ],
  ])('returns the same blocking state for %o', (sequenceSelection, blocked) => {
    const state = { rnaBuilder: { sequenceSelection } } as RootState;

    expect(isRnaBaseModificationBlocked(state)).toBe(blocked);
    expect(selectIsBaseModificationBlocked(state)).toBe(blocked);
  });
});

describe('selectCurrentMonomerGroup', () => {
  it.each(['constructor', 'toString', '__proto__'])(
    'ignores inherited group name %s',
    (name) => {
      expect(selectCurrentMonomerGroup(presetMonomers, name)).toBeUndefined();
    },
  );

  it('returns a monomer for a known group', () => {
    expect(selectCurrentMonomerGroup(presetMonomers, 'Bases')).toBe(
      presetMonomers.base,
    );
  });
});

describe('selectPresetFullName', () => {
  it("appends the phosphate for a preset with the phosphate on 3'", () => {
    expect(
      selectPresetFullName({
        ...presetMonomers,
        connections: buildRnaPresetConnections(presetMonomers, 'right'),
      }),
    ).toBe('5formD(baA)cm');
  });

  it("keeps the same name when the phosphate is moved to 5'", () => {
    expect(
      selectPresetFullName({
        ...presetMonomers,
        connections: buildRnaPresetConnections(presetMonomers, 'left'),
      }),
    ).toBe('5formD(baA)cm');
  });
});

describe('selectFilteredPresets — hyphen and underscore', () => {
  it.each(['-', '_'])('filters on preset name only for "%s"', (char) => {
    const presets = [
      makePreset(`name${char}match`), // name → matches
      makePreset('noMatchSugar', {
        sugar: { label: `sugar${char}only` } as never,
      }), // sugar only → no match
      makePreset('noMatchBase', {
        base: { label: `base${char}only` } as never,
      }), // base only → no match
      makePreset('noMatchPhosphate', {
        phosphate: { label: `phosphate${char}only` } as never,
      }), // phosphate only → no match
      makePreset('noMatchAlias', { aliasAxoLabs: `alias${char}only` }), // aliasAxoLabs only → no match
    ];
    expect(
      selectFilteredPresets(buildPresetState(char, presets)).map((p) => p.name),
    ).toEqual([`name${char}match`]);
  });
});

describe('selectFilteredPresets — structured filter combines with free-text search', () => {
  it('excludes a preset that matches the search text but fails the structured filter', () => {
    const preset = makePreset('Zorbonine');
    const state = buildPresetState('Zorbonine', [preset]);
    state.library.monomerLibraryFilter = {
      ...defaultMonomerLibraryFilter,
      tags: ['RequiredTag'],
    };

    expect(selectFilteredPresets(state)).toHaveLength(0);
  });

  it('excludes a preset that passes the structured filter but fails the search text', () => {
    const preset = makePreset('Zorbonine', { tags: ['RequiredTag'] });
    const state = buildPresetState('NoSuchPreset', [preset]);
    state.library.monomerLibraryFilter = {
      ...defaultMonomerLibraryFilter,
      tags: ['RequiredTag'],
    };

    expect(selectFilteredPresets(state)).toHaveLength(0);
  });

  it('includes a preset that matches both the search text and the structured filter', () => {
    const preset = makePreset('Zorbonine', { tags: ['RequiredTag'] });
    const state = buildPresetState('Zorbonine', [preset]);
    state.library.monomerLibraryFilter = {
      ...defaultMonomerLibraryFilter,
      tags: ['RequiredTag'],
    };

    expect(selectFilteredPresets(state)).toHaveLength(1);
  });
});

describe('preset duplication', () => {
  const original = { name: 'A', ...presetMonomers } as IRnaPreset;
  const copy = { ...original, name: 'A_Copy' } as IRnaPreset;
  const stateWithActive = (preset: IRnaPreset) =>
    rnaBuilderReducer(undefined, setActivePreset(preset));

  it('remembers the active preset when a duplicate starts', () => {
    const state = rnaBuilderReducer(
      stateWithActive(original),
      startPresetDuplication(copy),
    );

    expect(state.activePreset?.name).toBe('A_Copy');
    expect(state.activePreset?.nameInList).toBe('A_Copy');
    expect(state.presetBeforeDuplicate?.name).toBe('A');
  });

  it('forgets the remembered preset once another preset becomes active', () => {
    const duplicating = rnaBuilderReducer(
      stateWithActive(original),
      startPresetDuplication(copy),
    );

    const state = rnaBuilderReducer(duplicating, setActivePreset(copy));

    expect(state.presetBeforeDuplicate).toBeNull();
  });
});
