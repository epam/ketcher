import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from './stateHooks';
import { selectEditor } from 'state/common';
import { IRnaPreset } from 'components/monomerLibrary/RnaBuilder/types';
import { getPresets } from 'helpers';
import {
  getCachedCustomRnaPresets,
  setCachedCustomRnaPreset,
} from 'helpers/manipulateCachedRnaPresets';
import {
  clearFavorites,
  setCustomPresets,
  setDefaultPresets,
  setFavoritePresetsFromLocalStorage,
} from 'state/rna-builder';
import {
  loadMonomerLibrary,
  selectDefaultRnaPresets,
  setFavoriteMonomersFromLocalStorage,
} from 'state/library';

function useSetRnaPresets() {
  const dispatch = useAppDispatch();
  const editor = useAppSelector(selectEditor);
  const defaultRnaPresets = useAppSelector(selectDefaultRnaPresets);

  useEffect(() => {
    if (!editor) return;

    const monomersLibrary = editor.monomersLibrary;
    const defaultPresetsTemplates = (
      defaultRnaPresets.length > 0
        ? defaultRnaPresets
        : editor.defaultRnaPresetsLibraryItems
    ).filter((preset) => !preset.hidden);
    const defaultPresets: IRnaPreset[] = [
      ...getPresets(
        monomersLibrary,
        defaultPresetsTemplates,
        true,
        editor.monomersLibraryParsedJson,
      ),
    ];
    let customLabeledPresets = getCachedCustomRnaPresets();
    let customPresets: IRnaPreset[] = [];
    const presetsDefaultNames = new Set(
      defaultPresets.map((preset) => preset.name),
    );

    if (customLabeledPresets) {
      const presetsNames = new Set([
        ...presetsDefaultNames,
        ...customLabeledPresets.map((preset) => preset.name),
      ]);
      // If preset with the same name already exists:
      //   add '_Copy' (again and again) to custom preset, and update in LocalStorage
      for (const customLabeledPreset of customLabeledPresets) {
        if (
          customLabeledPreset.id ||
          !presetsDefaultNames.has(customLabeledPreset.name)
        )
          continue;
        let i = 0;
        let presetUniqName = customLabeledPreset.name;

        while (presetsNames.has(presetUniqName)) {
          i++;
          presetUniqName = `${customLabeledPreset.name}${'_Copy'.repeat(i)}`;
        }

        if (presetUniqName !== customLabeledPreset.name) {
          presetsNames.add(presetUniqName);
          setCachedCustomRnaPreset({
            ...customLabeledPreset,
            name: presetUniqName,
          });
        }
      }

      customLabeledPresets =
        getCachedCustomRnaPresets() ?? customLabeledPresets;
      customPresets = getPresets(
        monomersLibrary,
        customLabeledPresets,
        false,
        editor.monomersLibraryParsedJson,
      ).filter(
        (preset) =>
          !preset.id || !defaultPresets.some((item) => item.id === preset.id),
      );
    }

    dispatch(loadMonomerLibrary(monomersLibrary));
    dispatch(setFavoriteMonomersFromLocalStorage(undefined));

    dispatch(setDefaultPresets(defaultPresets));
    if (customLabeledPresets) {
      dispatch(setCustomPresets(customPresets));
    }
    dispatch(setFavoritePresetsFromLocalStorage());

    return () => {
      dispatch(loadMonomerLibrary([]));
      dispatch(clearFavorites());
    };
  }, [editor, defaultRnaPresets, dispatch]);
}

export default useSetRnaPresets;
