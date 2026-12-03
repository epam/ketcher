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

import { useState } from 'react';
import styled from '@emotion/styled';
import { useTranslation } from 'react-i18next';
import { Button, Popover } from '@mui/material';
import { Icon } from 'components';

// Container width (px) from which the mode switcher shows its text label.
// TopToolbar's collapseLimit must stay below the matching toolbar width.
export const MODE_LABEL_MIN_CONTAINER_WIDTH = 990;

interface IStyledIconProps {
  expanded?: boolean;
  hidden?: boolean;
  disabled?: boolean;
  name?: string;
}
const ElementAndDropdown = styled('div')`
  position: relative;
  width: 28px;
  padding: 2px;
  flexgrow: 1;
  display: flex;
  justifycontent: flex-end;

  @media only screen {
    @container (min-width: ${MODE_LABEL_MIN_CONTAINER_WIDTH}px) {
      width: 162px;
      padding: 6px 3px;
    }
  }
`;

const DropDownButton = styled(Button)(() => ({
  display: 'flex',
  justifyContent: 'space-between',
  color: '#000000',
  padding: '0px',
  width: '100%',
  minWidth: '0px',

  '& svg:first-of-type': {
    margin: '2px',
    width: '20px',
    height: '20px',
  },
}));

const StyledIcon = styled(Icon)<IStyledIconProps>`
  width: 16px;
  height: 16px;
  transform: ${({ expanded }) => (expanded ? 'rotate(180deg)' : 'none')};
  opacity: ${({ hidden }) => (hidden ? '0' : '100')};
`;

const StyledIconForMacromoleculesToggler = styled(StyledIcon)<IStyledIconProps>`
  display: none;
  @media only screen {
    @container (min-width: ${MODE_LABEL_MIN_CONTAINER_WIDTH}px) {
      display: flex;
    }
  }
`;

const ModeIconWrapper = styled('div')<IStyledIconProps>`
  display: inline-flex;
  align-items: center;
  opacity: ${({ disabled }) => (disabled ? '0.38' : '1')};
`;

const CornerIcon = styled(Icon)`
  display: block;
  width: 7px;
  height: 7px;
  position: absolute;
  right: 0;
  bottom: 0;
  fill: @main-color;
  @media only screen {
    @container (min-width: ${MODE_LABEL_MIN_CONTAINER_WIDTH}px) {
      display: none;
    }
  }
`;

const ModeLabel = styled('span')`
  display: none;
  text-transform: none;
  font-size: 12px;
  text-align: left;
  flex-grow: 1;
  @media only screen {
    @container (min-width: ${MODE_LABEL_MIN_CONTAINER_WIDTH}px) {
      display: inline;
    }
  }
`;

const ModeControlButton = styled('div')`
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 3px;

  :hover {
    background-color: #f3f8f9;
  }
`;

const ModeButtonLable = styled('span')`
  font-size: 12px;
  flex-grow: 1;
  text-align: start;
  text-transform: none;
`;

const Dropdown = styled(Popover)`
  & .MuiPopover-paper {
    padding: 3px 0px;
    width: 162px;
    border: none;
    border-radius: 0px 0px 4px 4px;
    box-shadow: 0px 30px 48px -17px rgba(160, 165, 174, 0.3);
    box-sizing: border-box;
  }
`;

const DropDownContent = styled('div')`
  display: flex;
  flex-direction: column;
  white-space: nowrap;
  word-break: keep-all;
  background: white;
  cursor: pointer;
`;

interface ModeProps {
  toggle: (isEnabled: boolean) => void;
  isPolymerEditor: boolean;
  disabled?: boolean;
}

export const ModeControl = ({
  toggle,
  isPolymerEditor,
  disabled = false,
}: ModeProps) => {
  const { t } = useTranslation('toolbars');
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [btnElement, setBtnElement] = useState<HTMLButtonElement | null>(null);

  const handleModeSwitch = (isPolymer: boolean) => {
    toggle(isPolymer);
    setIsExpanded(false);
    setTimeout(() => {
      btnElement?.blur();
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
      const canvas = document.querySelector('canvas') as HTMLElement;
      if (canvas) canvas.focus();
    }, 10);
  };

  const onClose = () => setIsExpanded(false);
  const onExpand = () => setIsExpanded(true);

  const modeLabel = isPolymerEditor
    ? t('modeControl.macromolecules')
    : t('modeControl.molecules');
  const modeIcon = isPolymerEditor ? 'macromolecules-mode' : 'molecules-mode';
  const title = isPolymerEditor
    ? t('modeControl.switchToKetcherMode')
    : t('modeControl.switchToMacromoleculeMode');

  return (
    <ElementAndDropdown title={title}>
      <DropDownButton
        data-testid="polymer-toggler"
        disabled={disabled}
        onClick={onExpand}
        ref={setBtnElement}
      >
        <ModeIconWrapper
          disabled={disabled}
          data-disabled={disabled}
          data-testid="mode-switcher-icon"
        >
          <Icon name={modeIcon} />
        </ModeIconWrapper>
        <ModeLabel>{modeLabel}</ModeLabel>
        <StyledIconForMacromoleculesToggler
          name="chevron"
          expanded={isExpanded}
        />
        <CornerIcon name="dropdown" />
      </DropDownButton>
      <Dropdown
        title=""
        open={isExpanded}
        onClose={onClose}
        anchorEl={btnElement}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'left',
        }}
        container={document.fullscreenElement}
      >
        <DropDownContent>
          <ModeControlButton
            data-testid="molecules_mode"
            onClick={() => {
              handleModeSwitch(false);
            }}
          >
            <Icon name="molecules-mode" />
            <ModeButtonLable>{t('modeControl.molecules')}</ModeButtonLable>
            {!isPolymerEditor && <StyledIcon name="check-mark" />}
          </ModeControlButton>

          <ModeControlButton
            data-testid="macromolecules_mode"
            onClick={() => {
              handleModeSwitch(true);
            }}
          >
            <Icon name="macromolecules-mode" />
            <ModeButtonLable>{t('modeControl.macromolecules')}</ModeButtonLable>
            {isPolymerEditor && <StyledIcon name="check-mark" />}
          </ModeControlButton>
        </DropDownContent>
      </Dropdown>
    </ElementAndDropdown>
  );
};
