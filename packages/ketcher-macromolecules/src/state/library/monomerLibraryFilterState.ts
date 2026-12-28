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

// Kept in its own leaf module (no imports from `librarySlice.ts` or
// `monomerLibraryFilterPredicate.ts`) so both can depend on these types
// without a circular import between them.

// Property kinds the "Properties assigned" multi-select can require presence
// of on a monomer/preset (a boolean "has this property" check, not a value
// search - value search already exists via the free-text search box).
export enum MonomerLibraryFilterPropertyKind {
  HelmAlias = 'helmAlias',
  BilnAlias = 'bilnAlias',
  IdtAlias = 'idtAlias',
  AxoLabsAlias = 'axoLabsAlias',
  ModificationType = 'modificationType',
}

export type AttachmentPointsFilterMode = 'contains' | 'only';

// Per issue epam/ketcher#12607 requirement 4.1, "R1 (terminal)"/"R2
// (terminal)" are two fixed options in the attachment-points multi-select,
// distinct from the plain R1/R2 checkboxes: they mean "this monomer's
// entire attachment-point set is exactly this one AP" regardless of the
// contains/only toggle, which only governs the plain Rn selections.
export enum AttachmentPointTerminalOption {
  R1Terminal = 'R1_TERMINAL',
  R2Terminal = 'R2_TERMINAL',
}

export type AttachmentPointFilterOption =
  | AttachmentPointName
  | AttachmentPointTerminalOption;

// The unified "Filter library" panel's applied state: origin (Default
// library/Natural monomers/Custom library/Recently created), tags,
// properties assigned, and attachment points. The existing presets-only
// phosphate filter (`PresetPhosphateFilter` in the `rna-builder` slice) is
// reused as-is rather than duplicated here - see `selectPresetPhosphateFilter`.
export interface MonomerLibraryFilterState {
  defaultLibrary: boolean;
  naturalMonomers: boolean;
  customLibrary: boolean;
  recentlyCreated: boolean;
  tags: string[];
  properties: MonomerLibraryFilterPropertyKind[];
  attachmentPoints: {
    names: AttachmentPointFilterOption[];
    mode: AttachmentPointsFilterMode;
  };
}

export const defaultMonomerLibraryFilter: MonomerLibraryFilterState = {
  defaultLibrary: false,
  naturalMonomers: false,
  customLibrary: false,
  recentlyCreated: false,
  tags: [],
  properties: [],
  attachmentPoints: { names: [], mode: 'contains' },
};

// Whether any control in the filter panel differs from its default - backs
// the filter icon's indicator dot (shown when a non-default filter is
// applied).
export function isMonomerLibraryFilterApplied(
  filter: MonomerLibraryFilterState,
): boolean {
  return (
    filter.defaultLibrary ||
    filter.naturalMonomers ||
    filter.customLibrary ||
    filter.recentlyCreated ||
    filter.tags.length > 0 ||
    filter.properties.length > 0 ||
    filter.attachmentPoints.names.length > 0 ||
    filter.attachmentPoints.mode !==
      defaultMonomerLibraryFilter.attachmentPoints.mode
  );
}
