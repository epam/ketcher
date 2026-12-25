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

import React, { useEffect, useRef, useState } from 'react';
import {
  DropdownChevronIcon,
  DropdownChip,
  DropdownChipList,
  DropdownChipRemoveIcon,
  DropdownClearAllIcon,
  DropdownMenu,
  DropdownPlaceholder,
  DropdownTrigger,
  DropdownWrapper,
  FilterPopupOption,
  StyledCheckboxInput,
} from './styles';

export type FilterMultiSelectOption = {
  value: string;
  label: string;
};

type Props = {
  options: FilterMultiSelectOption[];
  selectedValues: string[];
  onToggleValue: (value: string) => void;
  onClearAll: () => void;
  placeholder: string;
  dataTestIdPrefix: string;
  ariaLabel?: string;
  menuHeader?: React.ReactNode;
};

// The collapsed combobox used by the "Filter library" panel's Tags,
// Attachment points, and Properties assigned controls (per the Figma mock),
// replacing an always-visible chip/toggle list with a dropdown so all three
// controls share one closed-state footprint. The caller never renders this
// with an empty `options` list - Attachment points/Properties assigned are
// static, non-empty option sets, and Tags is hidden entirely by the panel
// when the library carries no tags.
export const FilterMultiSelectDropdown: React.FC<Props> = ({
  options,
  selectedValues,
  onToggleValue,
  onClearAll,
  placeholder,
  dataTestIdPrefix,
  ariaLabel,
  menuHeader,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && wrapperRef.current && wrapperRef.current.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const selectedOptions = options.filter((option) =>
    selectedValues.includes(option.value),
  );

  const removeValue = (value: string) => (event: React.MouseEvent) => {
    event.stopPropagation();
    onToggleValue(value);
  };

  const clearAll = (event: React.MouseEvent) => {
    event.stopPropagation();
    onClearAll();
  };

  return (
    <DropdownWrapper ref={wrapperRef}>
      <DropdownTrigger
        type="button"
        aria-label={ariaLabel}
        onClick={() => setIsOpen((prev) => !prev)}
        data-testid={`${dataTestIdPrefix}-trigger`}
      >
        <DropdownChipList>
          {selectedOptions.length === 0 ? (
            <DropdownPlaceholder>{placeholder}</DropdownPlaceholder>
          ) : (
            selectedOptions.map((option) => (
              <DropdownChip key={option.value}>
                {option.label}
                <DropdownChipRemoveIcon
                  name="close"
                  onClick={removeValue(option.value)}
                  dataTestId={`${dataTestIdPrefix}-remove-${option.value}`}
                />
              </DropdownChip>
            ))
          )}
        </DropdownChipList>
        {selectedOptions.length > 0 && (
          <DropdownClearAllIcon
            name="close"
            onClick={clearAll}
            dataTestId={`${dataTestIdPrefix}-clear`}
          />
        )}
        <DropdownChevronIcon name="chevron" />
      </DropdownTrigger>
      {isOpen && (
        <DropdownMenu data-testid={`${dataTestIdPrefix}-menu`}>
          {menuHeader}
          {options.map((option) => (
            <FilterPopupOption key={option.value}>
              {option.label}
              <StyledCheckboxInput
                type="checkbox"
                checked={selectedValues.includes(option.value)}
                onChange={() => onToggleValue(option.value)}
                data-testid={`${dataTestIdPrefix}-option-${option.value}`}
              />
              <span />
            </FilterPopupOption>
          ))}
        </DropdownMenu>
      )}
    </DropdownWrapper>
  );
};
