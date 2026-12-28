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

import { AttachmentPointName } from 'ketcher-core';
import type { PresetPhosphateFilter } from 'state/rna-builder';
import {
  AttachmentPointTerminalOption,
  defaultMonomerLibraryFilter,
  MonomerLibraryFilterPropertyKind,
  type MonomerLibraryFilterState,
} from './librarySlice';
import {
  matchesMonomerLibraryFilter,
  matchesPresetPhosphateFilter,
  type MonomerLibraryFilterableItem,
} from './monomerLibraryFilterPredicate';

const noPhosphateFilter: PresetPhosphateFilter = {
  fivePrime: false,
  threePrime: false,
  noPhosphate: false,
};

const buildItem = (
  overrides: Partial<MonomerLibraryFilterableItem> = {},
): MonomerLibraryFilterableItem => ({
  isDefaultLibrary: false,
  isNaturalMonomer: false,
  isCustomLibrary: false,
  isRecentlyCreated: false,
  tags: [],
  hasHelmAlias: false,
  hasBilnAlias: false,
  hasIdtAlias: false,
  hasAxoLabsAlias: false,
  hasModificationType: false,
  attachmentPointNames: [],
  phosphatePosition: undefined,
  hasPhosphateComponent: false,
  ...overrides,
});

const matches = (
  item: MonomerLibraryFilterableItem,
  filter: Partial<MonomerLibraryFilterState>,
  phosphateFilter: PresetPhosphateFilter = noPhosphateFilter,
) =>
  matchesMonomerLibraryFilter(
    item,
    { ...defaultMonomerLibraryFilter, ...filter },
    phosphateFilter,
  );

describe('matchesMonomerLibraryFilter: no filter applied', () => {
  it('matches everything when every dimension is at its default (off/empty)', () => {
    expect(matches(buildItem(), {})).toBe(true);
  });
});

describe('matchesMonomerLibraryFilter: origin dimension in isolation', () => {
  it('matches only items in the default library when Default library is checked', () => {
    expect(
      matches(buildItem({ isDefaultLibrary: true }), { defaultLibrary: true }),
    ).toBe(true);
    expect(
      matches(buildItem({ isDefaultLibrary: false }), { defaultLibrary: true }),
    ).toBe(false);
  });

  it('matches only natural monomers when Natural monomers is checked', () => {
    expect(
      matches(buildItem({ isNaturalMonomer: true }), { naturalMonomers: true }),
    ).toBe(true);
    expect(
      matches(buildItem({ isNaturalMonomer: false }), {
        naturalMonomers: true,
      }),
    ).toBe(false);
  });

  it('matches only items in the custom library when Custom library is checked', () => {
    expect(
      matches(buildItem({ isCustomLibrary: true }), { customLibrary: true }),
    ).toBe(true);
    expect(
      matches(buildItem({ isCustomLibrary: false }), { customLibrary: true }),
    ).toBe(false);
  });

  it('matches only recently created items when Recently created is checked', () => {
    expect(
      matches(buildItem({ isRecentlyCreated: true }), {
        recentlyCreated: true,
      }),
    ).toBe(true);
    expect(
      matches(buildItem({ isRecentlyCreated: false }), {
        recentlyCreated: true,
      }),
    ).toBe(false);
  });

  it('ANDs origin checkboxes together: every checked condition must hold', () => {
    const item = buildItem({
      isDefaultLibrary: false,
      isRecentlyCreated: true,
    });
    expect(matches(item, { defaultLibrary: true, recentlyCreated: true })).toBe(
      false,
    );
  });

  it('checking both Default library and Custom library yields no matches, since no item has both', () => {
    const defaultItem = buildItem({
      isDefaultLibrary: true,
      isCustomLibrary: false,
    });
    const customItem = buildItem({
      isDefaultLibrary: false,
      isCustomLibrary: true,
    });
    const filter = { defaultLibrary: true, customLibrary: true };

    expect(matches(defaultItem, filter)).toBe(false);
    expect(matches(customItem, filter)).toBe(false);
  });
});

describe('matchesMonomerLibraryFilter: tag dimension in isolation', () => {
  it('matches an item carrying at least one of the selected tags', () => {
    expect(
      matches(buildItem({ tags: ['My Library'] }), { tags: ['My Library'] }),
    ).toBe(true);
    expect(
      matches(buildItem({ tags: ['Other'] }), { tags: ['My Library'] }),
    ).toBe(false);
  });

  it('ORs within the tag multi-select', () => {
    expect(matches(buildItem({ tags: ['B'] }), { tags: ['A', 'B'] })).toBe(
      true,
    );
  });
});

describe('matchesMonomerLibraryFilter: properties-assigned dimension in isolation', () => {
  it('matches an item with a non-empty value for the selected property kind', () => {
    expect(
      matches(buildItem({ hasIdtAlias: true }), {
        properties: [MonomerLibraryFilterPropertyKind.IdtAlias],
      }),
    ).toBe(true);
    expect(
      matches(buildItem({ hasIdtAlias: false }), {
        properties: [MonomerLibraryFilterPropertyKind.IdtAlias],
      }),
    ).toBe(false);
  });

  it('ANDs multiple selected property kinds', () => {
    const item = buildItem({ hasIdtAlias: true, hasModificationType: false });
    expect(
      matches(item, {
        properties: [
          MonomerLibraryFilterPropertyKind.IdtAlias,
          MonomerLibraryFilterPropertyKind.ModificationType,
        ],
      }),
    ).toBe(false);
  });
});

describe('matchesMonomerLibraryFilter: attachment-points dimension in isolation', () => {
  it('contains: matches a superset of the selected attachment points', () => {
    const item = buildItem({
      attachmentPointNames: [
        AttachmentPointName.R1,
        AttachmentPointName.R2,
        AttachmentPointName.R3,
      ],
    });
    expect(
      matches(item, {
        attachmentPoints: {
          names: [AttachmentPointName.R1, AttachmentPointName.R2],
          mode: 'contains',
        },
      }),
    ).toBe(true);
  });

  it('only: matches exactly the selected attachment points, excluding a superset', () => {
    const exactItem = buildItem({
      attachmentPointNames: [AttachmentPointName.R1, AttachmentPointName.R2],
    });
    const supersetItem = buildItem({
      attachmentPointNames: [
        AttachmentPointName.R1,
        AttachmentPointName.R2,
        AttachmentPointName.R3,
      ],
    });
    const filter = {
      attachmentPoints: {
        names: [AttachmentPointName.R1, AttachmentPointName.R2],
        mode: 'only' as const,
      },
    };

    expect(matches(exactItem, filter)).toBe(true);
    expect(matches(supersetItem, filter)).toBe(false);
  });

  it('R1 (terminal): matches only an item whose sole attachment point is R1', () => {
    const terminalItem = buildItem({
      attachmentPointNames: [AttachmentPointName.R1],
    });
    const nonTerminalItem = buildItem({
      attachmentPointNames: [AttachmentPointName.R1, AttachmentPointName.R2],
    });
    const otherTerminalItem = buildItem({
      attachmentPointNames: [AttachmentPointName.R2],
    });
    const filter = {
      attachmentPoints: {
        names: [AttachmentPointTerminalOption.R1Terminal],
        mode: 'contains' as const,
      },
    };

    expect(matches(terminalItem, filter)).toBe(true);
    expect(matches(nonTerminalItem, filter)).toBe(false);
    expect(matches(otherTerminalItem, filter)).toBe(false);
  });

  it('selecting both R1 (terminal) and R2 (terminal) together yields no matches', () => {
    const item = buildItem({ attachmentPointNames: [AttachmentPointName.R1] });
    const filter = {
      attachmentPoints: {
        names: [
          AttachmentPointTerminalOption.R1Terminal,
          AttachmentPointTerminalOption.R2Terminal,
        ],
        mode: 'contains' as const,
      },
    };

    expect(matches(item, filter)).toBe(false);
  });

  it('ANDs a terminal option with a plain Rn selection', () => {
    const item = buildItem({
      attachmentPointNames: [AttachmentPointName.R1, AttachmentPointName.R3],
    });
    const filter = {
      attachmentPoints: {
        names: [
          AttachmentPointTerminalOption.R1Terminal,
          AttachmentPointName.R3,
        ],
        mode: 'contains' as const,
      },
    };

    // The item has two APs, so it can't be R1-terminal (exactly one AP)
    // even though it does contain both R1 and R3.
    expect(matches(item, filter)).toBe(false);
  });
});

describe('matchesPresetPhosphateFilter', () => {
  it('treats all-on and all-off as equivalent (no filtering)', () => {
    expect(
      matchesPresetPhosphateFilter(false, undefined, {
        fivePrime: true,
        threePrime: true,
        noPhosphate: true,
      }),
    ).toBe(true);
    expect(
      matchesPresetPhosphateFilter(false, undefined, noPhosphateFilter),
    ).toBe(true);
  });

  it('matches by phosphate position when only one side is selected', () => {
    const fivePrimeOnly: PresetPhosphateFilter = {
      fivePrime: true,
      threePrime: false,
      noPhosphate: false,
    };
    expect(matchesPresetPhosphateFilter(true, 'left', fivePrimeOnly)).toBe(
      true,
    );
    expect(matchesPresetPhosphateFilter(true, 'right', fivePrimeOnly)).toBe(
      false,
    );
  });

  it('matches a phosphate-less item only when noPhosphate is selected', () => {
    const noPhosphateOnly: PresetPhosphateFilter = {
      fivePrime: false,
      threePrime: true,
      noPhosphate: true,
    };
    expect(
      matchesPresetPhosphateFilter(false, undefined, noPhosphateOnly),
    ).toBe(true);
  });
});

describe('matchesMonomerLibraryFilter: combining dimensions with AND', () => {
  it('requires both Natural monomers and the selected property to match', () => {
    const matchesBoth = buildItem({
      isNaturalMonomer: true,
      hasIdtAlias: true,
    });
    const matchesOnlyOne = buildItem({
      isNaturalMonomer: true,
      hasIdtAlias: false,
    });
    const filter = {
      naturalMonomers: true,
      properties: [MonomerLibraryFilterPropertyKind.IdtAlias],
    };

    expect(matches(matchesBoth, filter)).toBe(true);
    expect(matches(matchesOnlyOne, filter)).toBe(false);
  });
});
