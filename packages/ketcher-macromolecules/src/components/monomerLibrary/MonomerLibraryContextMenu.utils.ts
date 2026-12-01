import type { TFunction } from 'i18next';
import {
  type CoreEditor,
  type IKetMonomerGroupTemplate,
  type MonomerItemType,
  setMonomerTemplatePrefix,
} from 'ketcher-core';
import { type IRnaPreset } from 'components/monomerLibrary/RnaBuilder/types';
import { getMonomerUniqueKey } from 'state/library';
import { getRnaPresetKey } from 'helpers/getPreset';

export const DELETE_CONFIRMATION = {
  onCanvas: {
    title: 'Monomer present on canvas',
    confirmationText:
      'Deleting the monomer will not delete the instances of the monomer present on canvas. Do you wish to proceed?',
  },
  inPreset: {
    title: 'Monomer participates in a preset',
    confirmationText:
      'This monomer participates in a preset. Deleting it will delete the library presets it participates in. Do you wish to proceed?',
  },
  onCanvasAndInPreset: {
    title: 'Monomer present on canvas and participates in a preset',
    confirmationText:
      'Deleting the monomer will not delete the instances of the monomer present on canvas, but will delete all library presets it participates in. Do you wish to proceed?',
  },
};

const getRevertConfirmationMessages = (t: TFunction) => ({
  onCanvas: {
    title: t('contextMenu.monomerLibrary.revertOnCanvasTitle'),
    confirmationText: t('contextMenu.monomerLibrary.revertOnCanvasMessage'),
  },
  inPreset: {
    title: t('contextMenu.monomerLibrary.revertInPresetTitle'),
    confirmationText: t('contextMenu.monomerLibrary.revertInPresetMessage'),
  },
  onCanvasAndInPreset: {
    title: t('contextMenu.monomerLibrary.revertOnCanvasAndInPresetTitle'),
    confirmationText: t(
      'contextMenu.monomerLibrary.revertOnCanvasAndInPresetMessage',
    ),
  },
});

/**
Shown instead of any `getRevertConfirmationMessages` variant when the bundled
default version of the monomer lacks an attachment point a referencing preset
requires — reverting is blocked outright rather than merely warned about,
regardless of canvas presence (issue #8926 §6.1.2.3/§6.1.2.4).
*/
export const getRevertBlockedByPresetError = (t: TFunction) => ({
  errorTitle: t('contextMenu.monomerLibrary.revertBlockedByPresetErrorTitle'),
  errorMessage: t(
    'contextMenu.monomerLibrary.revertBlockedByPresetErrorMessage',
  ),
});

/**
Removes the monomer from the library together with every preset that
references it, keeping the KET library data and the Redux custom presets
(and their localStorage cache) in sync.
*/
export const deleteMonomerWithPresets = (
  editor: CoreEditor,
  monomer: MonomerItemType,
  referencingPresets: IKetMonomerGroupTemplate[],
  customPresets: IRnaPreset[],
  deleteCustomPreset: (preset: IRnaPreset) => void,
) => {
  const parsedJson = editor.monomersLibraryParsedJson;

  referencingPresets.forEach((presetTemplate) => {
    const presetRef = parsedJson?.root.templates.find(
      ({ $ref }) => parsedJson[$ref] === presetTemplate,
    )?.$ref;
    if (presetRef) {
      editor.removePresetFromLibrary(presetRef);
    }

    const customPreset = customPresets.find(
      (preset) => getRnaPresetKey(preset) === getRnaPresetKey(presetTemplate),
    );
    deleteCustomPreset(
      customPreset ?? {
        id: presetTemplate.id,
        name: presetTemplate.name,
      },
    );
  });

  editor.removeMonomerFromLibrary(monomer);
};

/**
Custom RNA presets (created in the RNA Builder) are stored in Redux state
and localStorage, NOT in `_monomersLibraryParsedJson`. This function checks
those presets so the delete confirmation covers them too.
*/
export const getReferencingCustomPresets = (
  monomer: MonomerItemType,
  customPresets: IRnaPreset[],
): IRnaPreset[] => {
  const ref = setMonomerTemplatePrefix(
    monomer.props.id || getMonomerUniqueKey(monomer),
  );
  return customPresets.filter((preset) =>
    [preset.sugar, preset.base, preset.phosphate].some((component) => {
      return !component
        ? false
        : setMonomerTemplatePrefix(
            component.props.id || getMonomerUniqueKey(component),
          ) === ref;
    }),
  );
};

export const getDeleteConfirmation = (
  isOnCanvas: boolean,
  hasReferencingPresets: boolean,
) => {
  if (isOnCanvas && hasReferencingPresets) {
    return DELETE_CONFIRMATION.onCanvasAndInPreset;
  }
  if (isOnCanvas) return DELETE_CONFIRMATION.onCanvas;
  if (hasReferencingPresets) return DELETE_CONFIRMATION.inPreset;
  return;
};

/**
`hasSatisfiablePresets` must already exclude the incompatible case (the
caller checks `Editor.canDefaultMonomerSatisfyPresets` first and shows
`getRevertBlockedByPresetError` instead of calling this when it fails) —
this only chooses among the three confirmations, or no modal at all.
*/
export const getRevertConfirmation = (
  isOnCanvas: boolean,
  hasSatisfiablePresets: boolean,
  t: TFunction,
) => {
  const revertConfirmation = getRevertConfirmationMessages(t);
  if (isOnCanvas && hasSatisfiablePresets) {
    return revertConfirmation.onCanvasAndInPreset;
  }
  if (isOnCanvas) return revertConfirmation.onCanvas;
  if (hasSatisfiablePresets) return revertConfirmation.inPreset;
  return;
};
