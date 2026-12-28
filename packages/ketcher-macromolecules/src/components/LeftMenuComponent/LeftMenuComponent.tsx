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

import { Menu } from 'components/menu';
import {
  useAppSelector,
  useLayoutMode,
  useSequenceEditInRNABuilderMode,
} from 'hooks';
import { selectEditor, selectEditorActiveTool } from 'state/common';
import { selectIsSettingsPanelOpen } from 'state/modal';
import { hotkeysShortcuts } from 'components/ZoomControls/helpers';
import { SELECT_SUBMENU_ID } from 'components/menu/constants';
import { useTranslation } from 'react-i18next';
import { IMAGE_KEY } from 'ketcher-core';
import { StyledLeftMenu } from './StyledLeftMenu';

export type ButtonsConfig = Record<string, { hidden?: boolean } | undefined>;

type LeftMenuComponentProps = {
  buttons?: ButtonsConfig;
};

const SHAPES = [
  { id: 'shape-ellipse', titleKey: 'leftMenu.shapeEllipse' },
  { id: 'shape-rectangle', titleKey: 'leftMenu.shapeRectangle' },
  { id: 'shape-line', titleKey: 'leftMenu.shapeLine' },
] as const;

export function LeftMenuComponent({
  buttons,
}: Readonly<LeftMenuComponentProps>) {
  const { t } = useTranslation('macromolecules');
  const activeTool = useAppSelector(selectEditorActiveTool);
  const editor = useAppSelector(selectEditor);
  const isSequenceMode = useLayoutMode() === 'sequence-layout-mode';
  const isSettingsPanelOpen = useAppSelector(selectIsSettingsPanelOpen);
  const isDisabled = isSequenceMode || isSettingsPanelOpen;
  const isStaticObjectsDisabled =
    useSequenceEditInRNABuilderMode() || isSettingsPanelOpen;
  const activeMenuItems = [activeTool];
  const isVisible = (buttonName: string) => !buttons?.[buttonName]?.hidden;
  const visibleShapes = SHAPES.filter(({ id }) => isVisible(id));
  const isShapesVisible = isVisible('shapes') && visibleShapes.length > 0;
  const isTextVisible = isVisible('text');
  const isImageVisible = isVisible(IMAGE_KEY);

  const menuItemChanged = (name) => {
    editor?.events.selectTool.dispatch([name, { toolName: name }]);
  };

  return (
    <StyledLeftMenu data-testid="left-toolbar">
      <Menu onItemClick={menuItemChanged} activeMenuItems={activeMenuItems}>
        <Menu.Group divider={true}>
          <Menu.Item
            itemId="hand"
            title={t('leftMenu.handTool', { shortcut: hotkeysShortcuts.hand })}
            testId="hand"
            disabled={isSettingsPanelOpen}
          />
          <Menu.Submenu
            testId="select-drop-down-button"
            disabled={isSettingsPanelOpen}
            subMenuId={SELECT_SUBMENU_ID}
            needOpenByMenuItemClick={true}
            openByMenuItemClickOnlyWhenActive={true}
          >
            <Menu.Item
              itemId="select-rectangle"
              title={t('leftMenu.selectRectangle', {
                shortcut: hotkeysShortcuts.switchSelectTool,
              })}
              testId="select-rectangle"
              disabled={isSettingsPanelOpen}
            />
            <Menu.Item
              itemId="select-lasso"
              title={t('leftMenu.lassoSelection', {
                shortcut: hotkeysShortcuts.switchSelectTool,
              })}
              testId="select-lasso"
              disabled={isSettingsPanelOpen}
            />
            <Menu.Item
              itemId="select-structure"
              title={t('leftMenu.structureSelection', {
                shortcut: hotkeysShortcuts.switchSelectTool,
              })}
              testId="select-structure"
              disabled={isSettingsPanelOpen}
            />
          </Menu.Submenu>
          <Menu.Item
            itemId="erase"
            title={t('leftMenu.erase', { shortcut: hotkeysShortcuts.erase })}
            testId="erase"
            disabled={isDisabled}
          />
        </Menu.Group>
        <Menu.Group>
          <Menu.Submenu
            disabled={isDisabled}
            testId="bonds-drop-down-button"
            needOpenByMenuItemClick={false}
          >
            <Menu.Item
              itemId="bond-single"
              title={t('leftMenu.singleBond')}
              testId="single-bond"
              disabled={isDisabled}
            />
            <Menu.Item
              itemId="bond-hydrogen"
              title={t('leftMenu.hydrogenBond')}
              testId="hydrogen-bond"
              disabled={isDisabled}
            />
          </Menu.Submenu>
        </Menu.Group>
      </Menu>
      {(isShapesVisible || isTextVisible || isImageVisible) && (
        <Menu onItemClick={menuItemChanged} activeMenuItems={activeMenuItems}>
          <Menu.Group>
            {isShapesVisible && (
              <Menu.Submenu
                disabled={isStaticObjectsDisabled}
                testId="shapes-drop-down-button"
                needOpenByMenuItemClick={false}
              >
                {visibleShapes.map(({ id, titleKey }) => (
                  <Menu.Item
                    key={id}
                    itemId={id}
                    title={t(titleKey)}
                    testId={id}
                    disabled={isStaticObjectsDisabled}
                  />
                ))}
              </Menu.Submenu>
            )}
            {isTextVisible && (
              <Menu.Item
                itemId="text"
                title={t('leftMenu.addText')}
                testId="text"
                disabled={isStaticObjectsDisabled}
              />
            )}
            {isImageVisible && (
              <Menu.Item
                itemId={IMAGE_KEY}
                title={t('leftMenu.addImage')}
                testId={IMAGE_KEY}
                disabled={isStaticObjectsDisabled}
              />
            )}
          </Menu.Group>
        </Menu>
      )}
    </StyledLeftMenu>
  );
}
