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
  AttachmentPointName,
  type CoreEditor,
  type IRnaPreset,
  type MonomerItemType,
  type RnaPhosphatePosition,
  BaseMonomer,
  isNaturalMonomerItem,
  isNaturalRnaPreset,
} from 'ketcher-core';
import type { PresetPhosphateFilter } from 'state/rna-builder';
import {
  type AttachmentPointFilterOption,
  AttachmentPointTerminalOption,
  MonomerLibraryFilterPropertyKind,
  type MonomerLibraryFilterState,
} from './monomerLibraryFilterState';

// What the combined "Filter library" panel predicate needs to know about a
// single monomer or preset. The caller (the real list-building selectors)
// derives this shape from a live `MonomerItemType`/`IRnaPreset` plus
// whatever editor-held origin lookups it has on hand - this module itself
// stays a pure function of plain data, so every dimension (and their
// AND-combination) is directly unit-testable without a Redux store, a
// `CoreEditor` instance, or React.
export interface MonomerLibraryFilterableItem {
  isDefaultLibrary: boolean;
  isNaturalMonomer: boolean;
  isCustomLibrary: boolean;
  isRecentlyCreated: boolean;
  tags?: string[];
  hasHelmAlias: boolean;
  hasBilnAlias: boolean;
  hasIdtAlias: boolean;
  hasAxoLabsAlias: boolean;
  hasModificationType: boolean;
  // `undefined` means the attachment-points dimension does not apply to this
  // item kind (per spec, it is monomer-only - a preset always passes it),
  // as opposed to `[]`, a monomer that genuinely has none.
  attachmentPointNames: AttachmentPointName[] | undefined;
  // `undefined` means "no phosphate component" (e.g. a lone monomer, or a
  // preset built without one) - matches `getRnaPresetPhosphatePosition`'s
  // own `undefined` return for that case.
  phosphatePosition: RnaPhosphatePosition | undefined;
  hasPhosphateComponent: boolean;
}

const PROPERTY_PRESENCE_KEY: Record<
  MonomerLibraryFilterPropertyKind,
  keyof MonomerLibraryFilterableItem
> = {
  [MonomerLibraryFilterPropertyKind.HelmAlias]: 'hasHelmAlias',
  [MonomerLibraryFilterPropertyKind.BilnAlias]: 'hasBilnAlias',
  [MonomerLibraryFilterPropertyKind.IdtAlias]: 'hasIdtAlias',
  [MonomerLibraryFilterPropertyKind.AxoLabsAlias]: 'hasAxoLabsAlias',
  [MonomerLibraryFilterPropertyKind.ModificationType]: 'hasModificationType',
};

// Per issue epam/ketcher#12607 requirement 1.1/1.2, the origin checkboxes
// (Default library/Natural monomers/Custom library/Recently created) AND
// together, same as every other filter dimension - not OR. Checking both
// Default library and Custom library deliberately yields an empty result
// (the issue's own example), since every monomer/preset matches exactly one
// of the two; Natural/Recently created only narrow further within their
// required parent (Default library/Custom library respectively).
function matchesOriginFilter(
  item: MonomerLibraryFilterableItem,
  filter: MonomerLibraryFilterState,
): boolean {
  if (filter.defaultLibrary && !item.isDefaultLibrary) {
    return false;
  }
  if (filter.naturalMonomers && !item.isNaturalMonomer) {
    return false;
  }
  if (filter.customLibrary && !item.isCustomLibrary) {
    return false;
  }
  if (filter.recentlyCreated && !item.isRecentlyCreated) {
    return false;
  }
  return true;
}

function matchesTagFilter(
  item: MonomerLibraryFilterableItem,
  filter: MonomerLibraryFilterState,
): boolean {
  if (filter.tags.length === 0) {
    return true;
  }

  return Boolean(item.tags?.some((tag) => filter.tags.includes(tag)));
}

function matchesPropertiesFilter(
  item: MonomerLibraryFilterableItem,
  filter: MonomerLibraryFilterState,
): boolean {
  return filter.properties.every(
    (propertyKind) => item[PROPERTY_PRESENCE_KEY[propertyKind]],
  );
}

const TERMINAL_OPTION_ATTACHMENT_POINT_NAME: Record<
  AttachmentPointTerminalOption,
  AttachmentPointName
> = {
  [AttachmentPointTerminalOption.R1Terminal]: AttachmentPointName.R1,
  [AttachmentPointTerminalOption.R2Terminal]: AttachmentPointName.R2,
};

function isAttachmentPointTerminalOption(
  option: AttachmentPointFilterOption,
): option is AttachmentPointTerminalOption {
  return option in TERMINAL_OPTION_ATTACHMENT_POINT_NAME;
}

// Per issue epam/ketcher#12607 requirement 4.1/4.3: "R1 (terminal)"/"R2
// (terminal)" each mean "this item's attachment-point set is exactly this
// one AP", independent of the contains/only toggle (which only governs the
// plain Rn selections below) - every selected terminal option is its own
// AND-ed condition, so selecting both together correctly yields no matches
// (an item can't have exactly one AP that is both R1 and R2).
function matchesAttachmentPointsFilter(
  item: MonomerLibraryFilterableItem,
  filter: MonomerLibraryFilterState,
): boolean {
  const { names: selectedOptions, mode } = filter.attachmentPoints;

  if (selectedOptions.length === 0 || item.attachmentPointNames === undefined) {
    return true;
  }

  const itemNames = new Set(item.attachmentPointNames);

  const matchesEveryTerminalOption = selectedOptions
    .filter(isAttachmentPointTerminalOption)
    .every(
      (option) =>
        itemNames.size === 1 &&
        itemNames.has(TERMINAL_OPTION_ATTACHMENT_POINT_NAME[option]),
    );
  if (!matchesEveryTerminalOption) {
    return false;
  }

  const selectedNames = selectedOptions.filter(
    (option): option is AttachmentPointName =>
      !isAttachmentPointTerminalOption(option),
  );
  if (selectedNames.length === 0) {
    return true;
  }

  const isSuperset = selectedNames.every((name) => itemNames.has(name));

  if (mode === 'contains') {
    return isSuperset;
  }

  return isSuperset && itemNames.size === selectedNames.length;
}

// Per spec 7.4: "all on" and "all off" are equivalent - both mean "no
// filtering". Extracted from the presets-only filter this change folds
// into the unified panel, so `selectFilteredPresets` (`state/rna-builder`)
// and this combined predicate apply the exact same rule rather than two
// copies that could drift apart.
export function matchesPresetPhosphateFilter(
  hasPhosphateComponent: boolean,
  phosphatePosition: RnaPhosphatePosition | undefined,
  phosphateFilter: PresetPhosphateFilter | undefined,
): boolean {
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

  if (!hasPhosphateComponent) {
    return shouldIncludeNoPhosphate;
  }

  return phosphatePosition === 'left'
    ? shouldIncludeFivePrime
    : shouldIncludeThreePrime;
}

// The "Filter library" panel's full combined predicate: every selected
// dimension (origin, tags, properties assigned, attachment points,
// phosphate) must match - AND across dimensions, OR within the tag
// multi-select (see `matchesTagFilter`) and within the origin checkboxes
// (see `matchesOriginFilter`).
export function matchesMonomerLibraryFilter(
  item: MonomerLibraryFilterableItem,
  filter: MonomerLibraryFilterState,
  phosphateFilter: PresetPhosphateFilter | undefined,
): boolean {
  return (
    matchesOriginFilter(item, filter) &&
    matchesTagFilter(item, filter) &&
    matchesPropertiesFilter(item, filter) &&
    matchesAttachmentPointsFilter(item, filter) &&
    matchesPresetPhosphateFilter(
      item.hasPhosphateComponent,
      item.phosphatePosition,
      phosphateFilter,
    )
  );
}

// Exported for `selectAvailableAttachmentPointNames` (`librarySlice.ts`),
// which scans every loaded monomer's attachment points the same way to
// bound the filter panel's Rn options to what the library actually
// contains (issue #12607 4.2).
export function getAttachmentPointNames(
  monomerItem: MonomerItemType,
): AttachmentPointName[] {
  if (!monomerItem.attachmentPoints) {
    return [];
  }

  return BaseMonomer.getAttachmentPointDictFromMonomerDefinition(
    monomerItem.attachmentPoints,
  ).attachmentPointsList;
}

// Derives a `MonomerLibraryFilterableItem` for a library monomer. `editor`
// may be absent in contexts with no live `CoreEditor` (e.g. storybook/tests);
// the origin dimension then simply never matches, matching the "no filtering
// possible" default of those contexts.
export function buildMonomerFilterableItem(
  monomerItem: MonomerItemType,
  editor: CoreEditor | undefined,
): MonomerLibraryFilterableItem {
  const { props } = monomerItem;
  const isDefaultLibrary = Boolean(
    editor?.isMonomerItemInDefaultLibrary(monomerItem),
  );

  return {
    isDefaultLibrary,
    isNaturalMonomer: isNaturalMonomerItem(monomerItem),
    // Custom is the complement of Default (per spec - there is no separate
    // per-monomer "origin" flag to read): anything not bundled with Ketcher
    // or merged into the default-library snapshot arrived through a
    // custom-library call.
    isCustomLibrary: Boolean(editor) && !isDefaultLibrary,
    isRecentlyCreated: Boolean(editor?.isMonomerItemRecentlyAdded(monomerItem)),
    tags: props.tags,
    hasHelmAlias: Boolean(props.aliasHELM),
    hasBilnAlias: Boolean(props.aliasBILN),
    hasIdtAlias: Boolean(props.idtAliases),
    hasAxoLabsAlias: Boolean(props.aliasAxoLabs),
    hasModificationType: Boolean(props.modificationTypes?.length),
    attachmentPointNames: getAttachmentPointNames(monomerItem),
    // The phosphate dimension is presets-only (per spec); a lone monomer
    // never has a "phosphate component" in that sense.
    phosphatePosition: undefined,
    hasPhosphateComponent: false,
  };
}

// Derives a `MonomerLibraryFilterableItem` for an RNA preset. The
// attachment-points dimension does not apply to presets (per spec, it is
// monomer-only), hence `undefined` rather than a computed set.
export function buildPresetFilterableItem(
  preset: IRnaPreset,
  editor: CoreEditor | undefined,
): MonomerLibraryFilterableItem {
  const presetTemplateId = preset.id;
  const isDefaultLibrary = Boolean(
    presetTemplateId &&
    editor?.isPresetTemplateInDefaultLibrary(presetTemplateId),
  );

  return {
    isDefaultLibrary,
    isNaturalMonomer: isNaturalRnaPreset(preset),
    isCustomLibrary: Boolean(editor) && !isDefaultLibrary,
    isRecentlyCreated: Boolean(
      presetTemplateId &&
      editor?.isPresetTemplateRecentlyAdded(presetTemplateId),
    ),
    tags: preset.tags,
    // HELM/BILN alias and modification type are not modeled at the preset
    // level in this codebase today - only on individual monomers.
    hasHelmAlias: false,
    hasBilnAlias: false,
    hasIdtAlias: Boolean(preset.idtAliases),
    hasAxoLabsAlias: Boolean(preset.aliasAxoLabs),
    hasModificationType: false,
    attachmentPointNames: undefined,
    phosphatePosition: preset.phosphatePosition,
    hasPhosphateComponent: Boolean(preset.phosphate),
  };
}
