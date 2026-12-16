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

import { ChangeEvent, useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Tabs } from 'components/shared/Tabs';
import { tabsContent } from 'components/monomerLibrary/tabsContent';
import { useAppDispatch, useAppSelector } from 'hooks';
import {
  selectCurrentTabIndex,
  setSearchFilter,
  setSelectedTabIndex,
} from 'state/library';
import { IRnaPreset } from './RnaBuilder/types';
import {
  selectAllPresets,
  setActivePreset,
  startPresetDuplication,
  setIsEditMode,
  setUniqueNameError,
} from 'state/rna-builder';
import { scrollToSelectedPreset } from './RnaBuilder/RnaEditor/RnaEditorScroll';
import {
  MonomerLibraryContainer,
  MonomerLibraryHeader,
  MonomerLibraryInput,
  MonomerLibraryInputContainer,
  MonomerLibrarySearchIcon,
  MonomerLibraryToggle,
} from './styles';
import { Icon } from 'ketcher-react';
import { selectIsSettingsPanelOpen } from 'state/modal';
import { MonomerLibraryContextMenu } from './MonomerLibraryContextMenu';

const COPY = '_Copy';

type Props = {
  toggleLibraryVisibility: VoidFunction;
};

const MonomerLibrary = ({ toggleLibraryVisibility }: Props) => {
  const { t } = useTranslation('macromoleculesDialogs');
  const dispatch = useAppDispatch();
  const selectedTabIndex = useAppSelector(selectCurrentTabIndex);
  const presets = useAppSelector(selectAllPresets);
  const isSettingsPanelOpen = useAppSelector(selectIsSettingsPanelOpen);

  useEffect(() => {
    dispatch(setSearchFilter(''));
  }, [dispatch]);

  const filterResults = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      dispatch(setSearchFilter(event.target.value));
    },
    [dispatch],
  );

  const duplicatePreset = useCallback(
    (preset?: IRnaPreset) => {
      let name = `${preset?.name}${COPY}`;
      let presetWithSameName: IRnaPreset | undefined;

      do {
        presetWithSameName = presets.find((preset) => preset.name === name);
        if (presetWithSameName) name += COPY;
      } while (presetWithSameName);

      if (presetWithSameName) {
        dispatch(setUniqueNameError(name));
        return;
      }

      const nameToSet = presetWithSameName ? `${name}${COPY}` : name;
      const { id: _id, ...presetToDuplicate } = preset ?? {};
      const duplicatedPreset = {
        ...presetToDuplicate,
        name: nameToSet,
        nameInList: nameToSet,
        default: false,
        favorite: false,
      };
      dispatch(startPresetDuplication(duplicatedPreset));
      dispatch(setIsEditMode(true));
      scrollToSelectedPreset(preset?.name, preset?.id);
    },
    [dispatch, presets],
  );

  const editPreset = useCallback(
    (preset: IRnaPreset) => {
      dispatch(setActivePreset(preset));
      dispatch(setIsEditMode(true));
    },
    [dispatch],
  );

  const tabs = useMemo(
    () => tabsContent(t, duplicatePreset, editPreset),
    [t, duplicatePreset, editPreset],
  );

  const handleTabChange = useCallback(
    (_event, newTabIndex) => {
      dispatch(setSelectedTabIndex(newTabIndex));
    },
    [dispatch],
  );

  return (
    <MonomerLibraryContainer
      data-testid="monomer-library"
      isDisabled={isSettingsPanelOpen}
      aria-disabled={isSettingsPanelOpen}
    >
      <MonomerLibraryHeader>
        <MonomerLibraryInputContainer>
          <MonomerLibrarySearchIcon name="search" />
          <MonomerLibraryInput
            type="search"
            data-testid="monomer-library-input"
            onChange={filterResults}
            placeholder={t('monomerLibrary.searchPlaceholder')}
          />
        </MonomerLibraryInputContainer>
        <MonomerLibraryToggle
          title={t('monomerLibrary.hideLibrary')}
          onClick={toggleLibraryVisibility}
          data-testid="hide-monomer-library"
        >
          <Icon name="arrows-right" />
        </MonomerLibraryToggle>
      </MonomerLibraryHeader>
      <Tabs
        tabs={tabs}
        selectedTabIndex={selectedTabIndex}
        onChange={handleTabChange}
      />
      <MonomerLibraryContextMenu />
    </MonomerLibraryContainer>
  );
};

export { MonomerLibrary };
