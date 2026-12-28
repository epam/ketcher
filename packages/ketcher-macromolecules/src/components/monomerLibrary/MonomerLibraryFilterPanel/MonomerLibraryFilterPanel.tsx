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

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useAppSelector } from 'hooks';
import {
  AttachmentPointFilterOption,
  AttachmentPointsFilterMode,
  AttachmentPointTerminalOption,
  defaultMonomerLibraryFilter,
  MonomerLibraryFilterPropertyKind,
  MonomerLibraryFilterState,
  selectAvailableAttachmentPointNames,
  selectAvailableMonomerTags,
  selectMonomerLibraryFilter,
  setMonomerLibraryFilter,
} from 'state/library';
import {
  PresetPhosphateFilter,
  selectAvailablePresetTags,
  selectPresetPhosphateFilter,
  setPresetPhosphateFilter,
} from 'state/rna-builder';
import { FilterMultiSelectDropdown } from './FilterMultiSelectDropdown';
import {
  FilterPopup,
  FilterPopupActionButton,
  FilterPopupActions,
  FilterPopupBody,
  FilterPopupCloseIcon,
  FilterPopupFooter,
  FilterPopupHeader,
  FilterPopupHeaderTitle,
  FilterPopupOption,
  FilterPopupResetButton,
  FilterPopupSeparator,
  FilterSectionTitle,
  StyledCheckboxInput,
  ToggleButton,
  ToggleGroup,
} from './styles';

type Props = {
  onClose: () => void;
};

// Gap kept between the panel's bottom edge and the viewport's, so the
// dynamic max-height below (which otherwise uses all the room down to the
// window edge) doesn't let the panel touch it.
const VIEWPORT_BOTTOM_GAP_PX = 16;

const DEFAULT_PHOSPHATE_FILTER: PresetPhosphateFilter = {
  fivePrime: false,
  threePrime: false,
  noPhosphate: false,
};

// Per issue epam/ketcher#12607 requirement 4.1, these two fixed options come
// before the library's plain Rn options in the multi-select, and mean
// "exactly one AP total, and it's R1/R2" - not a shorthand for the
// contains/only toggle applied to a single name.
const ATTACHMENT_POINT_TERMINAL_OPTIONS: Array<{
  value: AttachmentPointTerminalOption;
  labelKey: string;
}> = [
  {
    value: AttachmentPointTerminalOption.R1Terminal,
    labelKey: 'monomerLibrary.filterAttachmentPointR1Terminal',
  },
  {
    value: AttachmentPointTerminalOption.R2Terminal,
    labelKey: 'monomerLibrary.filterAttachmentPointR2Terminal',
  },
];

const PROPERTY_OPTIONS: Array<{
  kind: MonomerLibraryFilterPropertyKind;
  labelKey: string;
}> = [
  {
    kind: MonomerLibraryFilterPropertyKind.HelmAlias,
    labelKey: 'monomerLibrary.filterPropertyHelmAlias',
  },
  {
    kind: MonomerLibraryFilterPropertyKind.BilnAlias,
    labelKey: 'monomerLibrary.filterPropertyBilnAlias',
  },
  {
    kind: MonomerLibraryFilterPropertyKind.IdtAlias,
    labelKey: 'monomerLibrary.filterPropertyIdtAlias',
  },
  {
    kind: MonomerLibraryFilterPropertyKind.AxoLabsAlias,
    labelKey: 'monomerLibrary.filterPropertyAxoLabsAlias',
  },
  {
    kind: MonomerLibraryFilterPropertyKind.ModificationType,
    labelKey: 'monomerLibrary.filterPropertyModificationType',
  },
];

export const MonomerLibraryFilterPanel: React.FC<Props> = ({ onClose }) => {
  const { t } = useTranslation('macromoleculesDialogs');
  const dispatch = useDispatch();
  const currentFilter = useAppSelector(selectMonomerLibraryFilter);
  const currentPhosphateFilter = useAppSelector(selectPresetPhosphateFilter);
  const availableMonomerTags = useAppSelector(selectAvailableMonomerTags);
  const availablePresetTags = useAppSelector(selectAvailablePresetTags);
  const availableTags = useMemo(
    () =>
      Array.from(
        new Set([...availableMonomerTags, ...availablePresetTags]),
      ).sort(),
    [availableMonomerTags, availablePresetTags],
  );
  const availableAttachmentPointNames = useAppSelector(
    selectAvailableAttachmentPointNames,
  );
  const attachmentPointOptions = useMemo(
    () => [
      ...ATTACHMENT_POINT_TERMINAL_OPTIONS.map(({ value, labelKey }) => ({
        value,
        label: t(labelKey),
      })),
      ...availableAttachmentPointNames.map((name) => ({
        value: name,
        label: name,
      })),
    ],
    [availableAttachmentPointNames, t],
  );

  const [draftFilter, setDraftFilter] =
    useState<MonomerLibraryFilterState>(currentFilter);
  const [draftPhosphateFilter, setDraftPhosphateFilter] =
    useState<PresetPhosphateFilter>(currentPhosphateFilter);
  const popupRef = useRef<HTMLDivElement>(null);

  // CSS alone (e.g. a fixed max-height: 70vh) either cuts the panel off
  // before it needs to scroll, wasting the room below it, or stops short of
  // the window edge. Measuring the actual gap from the panel's anchored top
  // to the viewport bottom lets it use all the space it actually has.
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const updateMaxHeight = () => {
      if (!popupRef.current) {
        return;
      }
      const { top } = popupRef.current.getBoundingClientRect();
      setMaxHeight(
        Math.max(0, window.innerHeight - top - VIEWPORT_BOTTOM_GAP_PX),
      );
    };
    updateMaxHeight();
    window.addEventListener('resize', updateMaxHeight);
    return () => window.removeEventListener('resize', updateMaxHeight);
  }, []);

  // Close on outside click / Escape, mirroring common popover patterns in the
  // codebase without introducing new dependencies.
  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && popupRef.current && popupRef.current.contains(target)) {
        return;
      }
      // Ignore clicks on the trigger button so its own onClick can toggle the
      // panel closed; otherwise this handler would close it first and the
      // subsequent click would immediately reopen it.
      if (
        target instanceof Element &&
        target.closest('[data-testid="monomer-library-filter-button"]')
      ) {
        return;
      }
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const toggleDefaultLibrary = () => {
    setDraftFilter((prev) => ({
      ...prev,
      defaultLibrary: !prev.defaultLibrary,
      // Natural monomers is only selectable while Default library is
      // checked; unchecking Default library also clears it (per spec).
      naturalMonomers: !prev.defaultLibrary ? prev.naturalMonomers : false,
    }));
  };

  const toggleNaturalMonomers = () => {
    setDraftFilter((prev) => ({
      ...prev,
      naturalMonomers: !prev.naturalMonomers,
    }));
  };

  const toggleCustomLibrary = () => {
    setDraftFilter((prev) => ({
      ...prev,
      customLibrary: !prev.customLibrary,
      // Recently created is only selectable while Custom library is
      // checked; unchecking Custom library also clears it (per spec).
      recentlyCreated: !prev.customLibrary ? prev.recentlyCreated : false,
    }));
  };

  const toggleRecentlyCreated = () => {
    setDraftFilter((prev) => ({
      ...prev,
      recentlyCreated: !prev.recentlyCreated,
    }));
  };

  const toggleTag = (tag: string) => () => {
    setDraftFilter((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter((selectedTag) => selectedTag !== tag)
        : [...prev.tags, tag],
    }));
  };

  const toggleProperty = (kind: MonomerLibraryFilterPropertyKind) => () => {
    setDraftFilter((prev) => ({
      ...prev,
      properties: prev.properties.includes(kind)
        ? prev.properties.filter((selectedKind) => selectedKind !== kind)
        : [...prev.properties, kind],
    }));
  };

  const toggleAttachmentPoint = (name: AttachmentPointFilterOption) => () => {
    setDraftFilter((prev) => ({
      ...prev,
      attachmentPoints: {
        ...prev.attachmentPoints,
        names: prev.attachmentPoints.names.includes(name)
          ? prev.attachmentPoints.names.filter(
              (selectedName) => selectedName !== name,
            )
          : [...prev.attachmentPoints.names, name],
      },
    }));
  };

  const setAttachmentPointsMode = (mode: AttachmentPointsFilterMode) => () => {
    setDraftFilter((prev) => ({
      ...prev,
      attachmentPoints: { ...prev.attachmentPoints, mode },
    }));
  };

  const togglePhosphate = (key: keyof PresetPhosphateFilter) => () => {
    setDraftPhosphateFilter((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleResetAll = () => {
    // Reset immediately applies the all-defaults state (per spec) so the
    // user sees the unfiltered library without clicking "Apply filters"
    // afterwards, and closes the panel.
    setDraftFilter(defaultMonomerLibraryFilter);
    setDraftPhosphateFilter(DEFAULT_PHOSPHATE_FILTER);
    dispatch(setMonomerLibraryFilter(defaultMonomerLibraryFilter));
    dispatch(setPresetPhosphateFilter(DEFAULT_PHOSPHATE_FILTER));
    onClose();
  };

  const handleApply = () => {
    dispatch(setMonomerLibraryFilter(draftFilter));
    dispatch(setPresetPhosphateFilter(draftPhosphateFilter));
    onClose();
  };

  return (
    <FilterPopup
      ref={popupRef}
      data-testid="monomer-library-filter-panel"
      onClick={(event) => event.stopPropagation()}
      style={maxHeight === undefined ? undefined : { maxHeight }}
    >
      <FilterPopupHeader>
        <FilterPopupHeaderTitle>
          {t('monomerLibrary.filterLibraryTitle')}
        </FilterPopupHeaderTitle>
        <FilterPopupCloseIcon
          name="close"
          onClick={onClose}
          dataTestId="monomer-library-filter-close"
        />
      </FilterPopupHeader>
      <FilterPopupBody>
        <FilterPopupOption noIndent>
          {t('monomerLibrary.filterOriginDefaultLibrary')}
          <StyledCheckboxInput
            type="checkbox"
            checked={draftFilter.defaultLibrary}
            onChange={toggleDefaultLibrary}
            data-testid="filter-origin-default-library"
          />
          <span />
        </FilterPopupOption>
        <FilterPopupOption noIndent disabled={!draftFilter.defaultLibrary}>
          {t('monomerLibrary.filterOriginNaturalMonomers')}
          <StyledCheckboxInput
            type="checkbox"
            checked={draftFilter.naturalMonomers}
            disabled={!draftFilter.defaultLibrary}
            onChange={toggleNaturalMonomers}
            data-testid="filter-origin-natural-monomers"
          />
          <span />
        </FilterPopupOption>
        <FilterPopupOption noIndent>
          {t('monomerLibrary.filterOriginCustomLibrary')}
          <StyledCheckboxInput
            type="checkbox"
            checked={draftFilter.customLibrary}
            onChange={toggleCustomLibrary}
            data-testid="filter-origin-custom-library"
          />
          <span />
        </FilterPopupOption>
        <FilterPopupOption noIndent disabled={!draftFilter.customLibrary}>
          {t('monomerLibrary.filterOriginRecentlyCreated')}
          <StyledCheckboxInput
            type="checkbox"
            checked={draftFilter.recentlyCreated}
            disabled={!draftFilter.customLibrary}
            onChange={toggleRecentlyCreated}
            data-testid="filter-origin-recently-created"
          />
          <span />
        </FilterPopupOption>

        {availableTags.length > 0 && (
          <FilterMultiSelectDropdown
            options={availableTags.map((tag) => ({
              value: tag,
              label: tag,
            }))}
            selectedValues={draftFilter.tags}
            onToggleValue={(tag) => toggleTag(tag)()}
            onClearAll={() => setDraftFilter((prev) => ({ ...prev, tags: [] }))}
            placeholder="..."
            ariaLabel={t('monomerLibrary.filterTagsSectionTitle')}
            dataTestIdPrefix="filter-tag"
          />
        )}

        <FilterPopupSeparator />

        <FilterSectionTitle>
          {t('monomerLibrary.filterAttachmentPointsSectionTitle')}
        </FilterSectionTitle>
        <FilterMultiSelectDropdown
          options={attachmentPointOptions}
          selectedValues={draftFilter.attachmentPoints.names}
          onToggleValue={(name) =>
            toggleAttachmentPoint(name as AttachmentPointFilterOption)()
          }
          onClearAll={() =>
            setDraftFilter((prev) => ({
              ...prev,
              attachmentPoints: { ...prev.attachmentPoints, names: [] },
            }))
          }
          placeholder="..."
          ariaLabel={t('monomerLibrary.filterAttachmentPointsSectionTitle')}
          dataTestIdPrefix="filter-attachment-point"
          menuHeader={
            <ToggleGroup>
              <ToggleButton
                type="button"
                selected={draftFilter.attachmentPoints.mode === 'contains'}
                onClick={setAttachmentPointsMode('contains')}
                data-testid="filter-attachment-points-mode-contains"
              >
                {t('monomerLibrary.filterAttachmentPointsContains')}
              </ToggleButton>
              <ToggleButton
                type="button"
                selected={draftFilter.attachmentPoints.mode === 'only'}
                onClick={setAttachmentPointsMode('only')}
                data-testid="filter-attachment-points-mode-only"
              >
                {t('monomerLibrary.filterAttachmentPointsOnly')}
              </ToggleButton>
            </ToggleGroup>
          }
        />

        <FilterPopupSeparator />

        <FilterSectionTitle>
          {t('monomerLibrary.filterPropertiesSectionTitle')}
        </FilterSectionTitle>
        <FilterMultiSelectDropdown
          options={PROPERTY_OPTIONS.map(({ kind, labelKey }) => ({
            value: kind,
            label: t(labelKey),
          }))}
          selectedValues={draftFilter.properties}
          onToggleValue={(kind) =>
            toggleProperty(kind as MonomerLibraryFilterPropertyKind)()
          }
          onClearAll={() =>
            setDraftFilter((prev) => ({ ...prev, properties: [] }))
          }
          placeholder="..."
          ariaLabel={t('monomerLibrary.filterPropertiesSectionTitle')}
          dataTestIdPrefix="filter-property"
        />

        <FilterPopupSeparator />

        <FilterSectionTitle>
          {t('monomerLibrary.filterPhosphateSectionTitle')}
        </FilterSectionTitle>
        <FilterPopupOption>
          {t('monomerLibrary.fivePrimePhosphate')}
          <StyledCheckboxInput
            type="checkbox"
            checked={draftPhosphateFilter.fivePrime}
            onChange={togglePhosphate('fivePrime')}
            data-testid="filter-phosphate-5-prime"
          />
          <span />
        </FilterPopupOption>
        <FilterPopupOption>
          {t('monomerLibrary.threePrimePhosphate')}
          <StyledCheckboxInput
            type="checkbox"
            checked={draftPhosphateFilter.threePrime}
            onChange={togglePhosphate('threePrime')}
            data-testid="filter-phosphate-3-prime"
          />
          <span />
        </FilterPopupOption>
        <FilterPopupOption>
          {t('monomerLibrary.noPhosphateGroup')}
          <StyledCheckboxInput
            type="checkbox"
            checked={draftPhosphateFilter.noPhosphate}
            onChange={togglePhosphate('noPhosphate')}
            data-testid="filter-phosphate-no-phosphate"
          />
          <span />
        </FilterPopupOption>
      </FilterPopupBody>

      <FilterPopupFooter>
        <FilterPopupSeparator />
        <FilterPopupActions>
          <FilterPopupResetButton
            styleType="secondary"
            label={t('monomerLibrary.resetToDefault')}
            clickHandler={handleResetAll}
            data-testid="monomer-library-filter-reset"
          />
          <FilterPopupActionButton
            label={t('monomerLibrary.applyFilters')}
            clickHandler={handleApply}
            data-testid="monomer-library-filter-apply"
          />
        </FilterPopupActions>
      </FilterPopupFooter>
    </FilterPopup>
  );
};
