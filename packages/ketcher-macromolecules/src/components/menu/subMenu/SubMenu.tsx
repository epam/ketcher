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
import { ClickAwayListener } from '@mui/material';
import { MenuItem } from '../menuItem';
import { useMenuContext } from '../../../hooks/useMenuContext';
import {
  OptionsContainer,
  OptionsItemsCollapse,
  RootContainer,
  StyledDropdownIcon,
  VisibleItem,
} from './styles';
import { EmptyFunction } from 'helpers';
import {
  IconName,
  KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR,
  usePortalStyle,
} from 'ketcher-react';
import { createPortal } from 'react-dom';
import { selectEditor, selectSelectedMenuGroupItem } from 'state/common';
import { useAppSelector } from 'hooks';

type SubMenuProps = {
  vertical?: boolean;
  autoSize?: boolean;
  disabled?: boolean;
  needOpenByMenuItemClick?: boolean;
  openByMenuItemClickOnlyWhenActive?: boolean;
  testId?: string;
  layoutModeButton?: boolean;
  generalTitle?: string;
  activeItem?: IconName;
  subMenuId?: string;
};

type MenuItemElement = React.ReactElement<
  React.ComponentProps<typeof MenuItem>
>;

const SubMenu = ({
  children,
  vertical = false,
  autoSize = false,
  disabled = false,
  needOpenByMenuItemClick = false,
  openByMenuItemClickOnlyWhenActive = false,
  testId,
  layoutModeButton = false,
  generalTitle,
  activeItem,
  subMenuId,
}: React.PropsWithChildren<SubMenuProps>) => {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { isActive } = useMenuContext();
  const [portalStyle] = usePortalStyle([
    ref,
    open,
    vertical,
    KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR,
  ]);

  const selectedMenuGroupItem = useAppSelector(
    selectSelectedMenuGroupItem(subMenuId),
  );
  const lastActiveOption = subMenuId ? selectedMenuGroupItem : undefined;
  const editor = useAppSelector(selectEditor);

  // Starting a sequence (typing or the "+" button) and other canvas edits
  // happen without a click the ClickAwayListener could see, so the dropdown
  // closes on the editor's own events instead
  useEffect(() => {
    if (!open) {
      return;
    }

    const close = () => setOpen(false);
    editor?.events.startNewSequence.add(close);
    editor?.events.modelChange.add(close);

    return () => {
      editor?.events.startNewSequence.remove(close);
      editor?.events.modelChange.remove(close);
    };
  }, [open, editor]);

  const handleDropDownClick = () => {
    if (disabled) return;
    setOpen((previous) => !previous);
  };

  const hideCollapse = () => {
    if (open) {
      setOpen(false);
    }
  };

  const subComponents = React.Children.toArray(children).filter(
    (child): child is MenuItemElement =>
      React.isValidElement(child) && child.type === MenuItem,
  );

  const options = subComponents
    .map((item) => item.props.itemId)
    .filter(Boolean);
  const activeOption = options.find((itemKey) => isActive(itemKey));

  const visibleItemId =
    activeItem ?? (activeOption || lastActiveOption || options[0]);
  const visibleItem = subComponents.find(
    (option) => option.props.itemId === visibleItemId,
  );
  const visibleItemTestId = visibleItem?.props.testId;
  const visibleItemTitle = generalTitle ?? visibleItem?.props.title;
  const ketcherEditorRootElement = document.querySelector(
    KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR,
  );
  const handleMenuItemClick = () => {
    if (!openByMenuItemClickOnlyWhenActive || isActive(visibleItemId)) {
      handleDropDownClick();
    }
  };

  return (
    <RootContainer
      data-testid={testId}
      data-is-selected={isActive(visibleItemId) ? 'true' : 'false'}
      ref={ref}
    >
      <>
        <VisibleItem>
          <MenuItem
            disabled={disabled}
            itemId={visibleItemId}
            title={visibleItemTitle}
            testId={visibleItemTestId}
            onClick={
              needOpenByMenuItemClick ? handleMenuItemClick : EmptyFunction
            }
          />
          {open || (
            <StyledDropdownIcon
              className="dropdown"
              name="dropdown"
              onClick={handleDropDownClick}
              isActive={isActive(visibleItemId)}
              dataTestId="dropdown-expand"
            />
          )}
        </VisibleItem>
        {ketcherEditorRootElement &&
          createPortal(
            <OptionsItemsCollapse
              in={open}
              timeout={0}
              style={{ ...portalStyle }}
              unmountOnExit
              onClick={hideCollapse}
            >
              <ClickAwayListener onClickAway={hideCollapse}>
                <OptionsContainer
                  isVertical={vertical}
                  isAutoSize={autoSize}
                  islayoutModeButton={layoutModeButton}
                  data-testid="multi-tool-dropdown"
                >
                  {subComponents.map((component) =>
                    React.cloneElement(component, {
                      key: component.props.itemId,
                    }),
                  )}
                </OptionsContainer>
              </ClickAwayListener>
            </OptionsItemsCollapse>,
            ketcherEditorRootElement,
          )}
      </>
    </RootContainer>
  );
};

export { SubMenu };
