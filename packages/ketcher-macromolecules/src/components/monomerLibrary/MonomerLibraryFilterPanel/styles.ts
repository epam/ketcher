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

// Shared by the "Filter library" panel (reachable from every library tab)
// and, previously, the presets-only phosphate-position popup it now
// absorbs. Moved out of `RnaBuilder/RnaElementsView/styles.ts` since the
// unified panel is no longer RNA-tab-specific.

import styled from '@emotion/styled';
import { ActionButton } from 'components/shared/actionButton';
import { Icon } from 'ketcher-react';

export const FilterTriggerWrapper = styled.div`
  position: relative;
  display: inline-flex;
  align-items: center;
`;

export const FilterIconButton = styled.button<{
  active?: boolean;
  hasIndicator?: boolean;
}>`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  background-color: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  color: #333333;

  > svg {
    width: 16px;
    height: 16px;
  }

  /* Indicator dot shown in the top-right corner of the filter icon when the
   * current filter state differs from the default (no filters applied). */
  ${({ hasIndicator, theme }) =>
    hasIndicator
      ? `
    &::after {
      content: '';
      position: absolute;
      top: 1px;
      inset-inline-end: 1px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      border: 1px solid #E1E5EA;
      background-color: ${theme.ketcher.color.button.primary.active};
    }
  `
      : ''}
`;

export const FilterPopup = styled.div`
  position: absolute;
  top: calc(100% + 4px);
  inset-inline-end: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  width: 240px;
  max-height: 70vh;
  overflow: hidden;
  background-color: #ffffff;
  border: 1px solid #cad3dd;
  border-radius: 4px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
  font-size: 12px;
  color: ${({ theme }) => theme.ketcher.color.text.primary};
`;

export const FilterPopupHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  padding: 10px 12px;
  background-color: ${({ theme }) => theme.ketcher.color.button.primary.active};
`;

export const FilterPopupHeaderTitle = styled.div`
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: #ffffff;
`;

export const FilterPopupCloseIcon = styled(Icon)`
  width: 14px;
  height: 14px;
  color: #ffffff;
  cursor: pointer;
`;

export const FilterPopupBody = styled.div`
  display: flex;
  flex-direction: column;
  /* No flex-grow: FilterPopup's height is indeterminate (bounded by
     max-height alone, no explicit height), and giving this flex-grow in
     that situation can make the browser size it to fill phantom "available"
     space before the max-height clamp applies, leaving dead space below a
     panel that still cuts content off. Default flex-shrink: 1 plus
     min-height: 0 and overflow-y: auto are what let it size to its content
     when there's room, and shrink (scrolling internally) only once the
     panel actually hits its max-height. */
  min-height: 0;
  overflow-y: auto;
  padding: 8px 12px;

  /* FilterPopupOption's margin-top spaces consecutive options apart, but on
     the first option (Default library) it stacks with this body's own top
     padding. A tag selector, not a component selector - see DropdownMenu. */
  & > label:first-of-type {
    margin-top: 0;
  }

  /* Whatever follows a FilterPopupSeparator (a checkbox row or a section
     title/dropdown) has its own margin-top, which otherwise stacks with the
     separator's margin-bottom and more than doubles the gap below it. */
  & > hr + label,
  & > hr + div {
    margin-top: 0;
  }
`;

export const FilterSectionTitle = styled.div`
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.2px;
  margin: 10px 0 4px 2px;
  color: #333333;
`;

// Label on the left, checkbox on the right - the checkbox (and its hidden
// native input, see `StyledCheckboxInput`) stays last in the DOM so the
// `& + span` sibling selector still applies; `space-between` is what pushes
// it to the row's right edge rather than just after the label text.
// `noIndent` drops the left offset for a group that isn't set off by its
// own `FilterSectionTitle` (the Origin checkboxes).
export const FilterPopupOption = styled.label<{
  disabled?: boolean;
  noIndent?: boolean;
}>`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  cursor: pointer;
  user-select: none;
  font-size: 14px;
  font-weight: 400;
  margin-inline-start: ${({ noIndent }) => (noIndent ? 0 : '6px')};
  margin-inline-end: 6px;
  margin-top: 10px;

  ${({ disabled }) =>
    disabled
      ? `
    cursor: not-allowed;
  `
      : ''}
`;

// Styled checkbox matching the project's default checkbox appearance
// (mirrors packages/ketcher-react/src/script/ui/component/form/Input/Input.module.less).
// The native input is visually hidden, and the adjacent span renders the SVG.
// TODO move checkbox to separate component
export const StyledCheckboxInput = styled.input`
  position: absolute;
  opacity: 0;
  cursor: pointer;

  & + span {
    display: inline-block;
    width: 16px;
    height: 16px;
    vertical-align: middle;
    background-image: url("data:image/svg+xml,%3Csvg width='16' height='16' viewBox='0 0 16 16' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Crect x='0.5' y='0.5' width='15' height='15' rx='3.5' fill='white' stroke='%23B4B9D6'/%3E%3C/svg%3E%0A");
    background-repeat: no-repeat;
    background-size: 100%;
  }

  &:checked + span {
    background-image: url("data:image/svg+xml,%3Csvg width='16' height='16' viewBox='0 0 16 16' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='16' height='16' rx='4' fill='%23167782'/%3E%3Cpath d='M6.33711 11.8079L2.42578 7.63124L3.39911 6.71991L6.36845 9.89124L12.6171 3.64258L13.5598 4.58524L6.33711 11.8079Z' fill='white'/%3E%3C/svg%3E%0A");
  }

  &:disabled + span {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;

export const FilterPopupSeparator = styled.hr`
  flex-shrink: 0;
  width: 100%;
  height: 1px;
  margin: 8px 0;
  border: none;
  background-color: #e1e5ea;
`;

// Outside FilterPopupBody's scroll area, so the Reset/Apply row stays
// visible even when the filter list above it needs to scroll.
export const FilterPopupFooter = styled.div`
  flex-shrink: 0;
  padding: 0 12px 8px;
`;

export const FilterPopupActions = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
`;

// Width-by-content overrides for the filter popup action buttons.
// ActionButton hard-codes a fixed width (62/72px); we widen the auto-sizing
// rule with min-width: unset so the button hugs its label + horizontal padding.
export const FilterPopupActionButton = styled(ActionButton)`
  &.MuiButtonBase-root {
    width: auto;
    min-width: unset;
    padding-inline: 7px;
    border-radius: 4px;
  }
`;

// Secondary variant of the filter popup action button without a border
// (per design spec for the "Reset to Default" button). Pushed to the far
// left of the actions row so the primary "Apply filters" button sits at the
// right.
export const FilterPopupResetButton = styled(FilterPopupActionButton)`
  &.MuiButtonBase-root {
    border: none;
    margin-inline-end: auto;
    padding-inline-start: 0;
    margin-inline-start: 6px;
    color: #167782;
  }
`;

export const ToggleGroup = styled.div`
  display: flex;
  flex-shrink: 0;
  width: fit-content;
  margin: 0 0 8px;
  border: 1px solid ${({ theme }) => theme.ketcher.color.button.primary.active};
  border-radius: 4px;
  overflow: hidden;
`;

export const ToggleButton = styled.button<{ selected?: boolean }>`
  padding: 3px 10px;
  font-size: 11px;
  cursor: pointer;
  border: none;
  background-color: ${({ selected, theme }) =>
    selected ? theme.ketcher.color.button.primary.active : '#ffffff'};
  color: ${({ selected, theme }) =>
    selected ? '#ffffff' : theme.ketcher.color.text.primary};
`;

// The "Filter library" panel's dropdown-with-removable-chips control, used
// for Tags, Properties assigned, and Attachment points (per the Figma mock,
// all three are collapsed comboboxes rather than always-visible chip lists).
export const DropdownWrapper = styled.div`
  position: relative;
  margin-top: 4px;
`;

export const DropdownTrigger = styled.button`
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-height: 34px;
  padding: 3px 6px;
  background-color: #ffffff;
  border: 1px solid #cad3dd;
  border-radius: 4px;
  cursor: pointer;
  text-align: start;
`;

export const DropdownChipList = styled.div`
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
`;

export const DropdownPlaceholder = styled.span`
  font-size: 12px;
  color: ${({ theme }) => theme.ketcher.color.text.light};
`;

export const DropdownChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 6px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 400;
  text-transform: none;
  background-color: #f3f8f9;
  color: ${({ theme }) => theme.ketcher.color.text.primary};
`;

export const DropdownChipRemoveIcon = styled(Icon)`
  width: 8px;
  height: 8px;
  cursor: pointer;
  color: ${({ theme }) => theme.ketcher.color.text.light};
`;

export const DropdownClearAllIcon = styled(Icon)`
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  cursor: pointer;
  color: ${({ theme }) => theme.ketcher.color.text.light};
`;

export const DropdownChevronIcon = styled(Icon)`
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  pointer-events: none;
`;

export const DropdownMenu = styled.div`
  position: absolute;
  top: calc(100% + 2px);
  inset-inline-start: 0;
  inset-inline-end: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  max-height: 200px;
  overflow-y: auto;
  padding: 6px 8px;
  background-color: #ffffff;
  border: 1px solid #cad3dd;
  border-radius: 4px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);

  /* FilterPopupOption (a <label>) uses margin-top to space consecutive
     options apart, but on the first option it stacks with this menu's own
     top padding, making the gap above the first option bigger than the gap
     below the last one. A tag selector, not a component selector, since
     this codebase's Emotion setup has no component-selector transform. */
  & > label:first-of-type {
    margin-top: 0;
  }
`;
