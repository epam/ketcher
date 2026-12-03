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

import {
  type Struct,
  type Editor,
  type CoreEditor,
  FormatterFactory,
  type ChemicalMimeType,
  SGroup,
  identifyStructFormat,
  SupportedFormat,
  isLongSequenceMonomerCount,
  macromoleculesFilesInputFormats,
  ketcherProvider,
  withEditorInstance,
  parseAndAddMacromoleculesOnCanvas,
  notifyRequestCompleted,
  KetcherLogger,
  SettingsManager,
  getSelectionFromStruct,
} from 'ketcher-core';
import { showSnackbarNotification } from './notifications';

import { supportedSGroupTypes } from './constants';
import { setAnalyzingFile } from './request';
import { restorePersistedSelectionTool } from './selectionToolPersistence';
import tools from '../action/tools';
import { isNumber } from 'lodash';

export function onAction(action) {
  if (action?.dialog) {
    return {
      type: 'MODAL_OPEN',
      data: { name: action.dialog, prop: action.prop },
    };
  }
  if (action?.thunk) {
    return action.thunk;
  }

  return {
    type: 'ACTION',
    action,
  };
}

export function loadStruct(struct) {
  return (_dispatch, getState) => {
    const editor = getState().editor;
    editor.struct(struct);
  };
}

export function isLongSequenceFasta(struct: string): boolean {
  if (identifyStructFormat(struct) !== SupportedFormat.fasta) {
    return false;
  }

  const sequence = getFastaSequence(struct);
  const isNucleotideSequence = isNucleotideFasta(sequence);
  // Nucleotides expand to sugar, base, and phosphate monomers.
  const monomerCount = sequence.length * (isNucleotideSequence ? 3 : 1);

  return isLongSequenceMonomerCount(monomerCount);
}

export function getFastaSequenceInputFormat(struct: string): ChemicalMimeType {
  const sequence = getFastaSequence(struct);
  if (!isNucleotideFasta(sequence)) {
    return macromoleculesFilesInputFormats.fasta.peptide;
  }

  const sequenceType =
    /U/i.test(sequence) && !/T/i.test(sequence) ? 'rna' : 'dna';
  return macromoleculesFilesInputFormats.fasta[sequenceType];
}

function getFastaSequence(struct: string): string {
  return struct
    .split(/\r?\n/)
    .filter((line) => !/^\s*>/.test(line))
    .join('')
    .replace(/\s/g, '');
}

function isNucleotideFasta(sequence: string): boolean {
  return /^[ACGTURYSWKMBDHVN]+$/i.test(sequence);
}

function waitForMacromoleculesMode(editor: CoreEditor): Promise<void> {
  return new Promise((resolve, reject) => {
    let timeout: ReturnType<typeof setTimeout>;
    const onModeActivated = () => {
      clearTimeout(timeout);
      editor.modeEvents.macromoleculesModeActivated.remove(onModeActivated);
      resolve();
    };
    timeout = setTimeout(() => {
      editor.modeEvents.macromoleculesModeActivated.remove(onModeActivated);
      reject(
        new Error('Timed out waiting for Macromolecules mode to activate'),
      );
    }, 10000);

    editor.modeEvents.macromoleculesModeActivated.add(onModeActivated);
  });
}

export function parseStruct(
  struct: string | Struct,
  server,
  options?,
): Promise<Struct> {
  if (typeof struct === 'string') {
    options = options || {};
    const {
      rescale: _rescale,
      fragment: _fragment,
      ...formatterOptions
    } = options;

    const format = identifyStructFormat(struct);
    if (format === SupportedFormat.cdx) {
      struct = `base64::${struct.split(/\s+/).join('')}`;
    }
    const factory = new FormatterFactory(server);
    const queryPropertiesAreUsed = format === 'mol' && struct.includes('MRV'); // temporary check if query properties are used
    const service = factory.create(
      format,
      formatterOptions,
      queryPropertiesAreUsed,
    );
    return service.getStructureFromStringAsync(struct);
  } else {
    return Promise.resolve(struct);
  }
}

// Removing from what should be saved - structure, which was added to paste tool,
// but not yet rendered on canvas
export function removeStructAction(): {
  type: string;
  action?: Record<string, unknown>;
} {
  const savedSelectedTool = restorePersistedSelectionTool(
    SettingsManager.getSelectionTool('micro'),
  );

  return onAction(savedSelectedTool || tools['select-rectangle'].action);
}

export function load(struct: string | Struct, options?) {
  return async (dispatch, getState) => {
    const state = getState();
    const editor = state.editor as Editor;
    const server = state.server;
    const serverSettings = state.options.getServerSettings();
    const errorHandler = editor.errorHandler;
    options = options || {};
    let {
      isPaste,
      method,
      preserveViewport = false,
      skipCenter = false,
      ...otherOptions
    } = options;
    otherOptions = {
      ...serverSettings,
      ...otherOptions,
    };

    dispatch(setAnalyzingFile(true));

    try {
      if (
        !otherOptions.fragment &&
        !method &&
        typeof struct === 'string' &&
        isLongSequenceFasta(struct)
      ) {
        const macromoleculesEditor = ketcherProvider.getCoreEditor(
          editor.ketcherId,
        );
        if (!macromoleculesEditor) {
          throw new Error(
            `No Macromolecules editor is registered for Ketcher ${editor.ketcherId}`,
          );
        }
        if (!macromoleculesEditor.isMacromoleculesMode) {
          const modeActivated = waitForMacromoleculesMode(macromoleculesEditor);
          macromoleculesEditor.modeEvents.switchToMacromoleculesMode.dispatch();
          await modeActivated;
        }

        await parseAndAddMacromoleculesOnCanvas(
          struct,
          server,
          false,
          getFastaSequenceInputFormat(struct),
          true,
          macromoleculesEditor,
        );
        withEditorInstance(macromoleculesEditor, () =>
          macromoleculesEditor.zoomToStructuresIfNeeded(),
        );

        dispatch(setAnalyzingFile(false));
        dispatch({ type: 'MODAL_CLOSE' });
        return;
      }

      const parsedStruct = await parseStruct(struct, server, otherOptions);
      const { fragment } = otherOptions;
      const hasUnsupportedGroups = parsedStruct.sgroups.some(
        (sGroup) => !Object.hasOwn(supportedSGroupTypes, sGroup.type),
      );
      const hasMoleculeToMonomerConnections = parsedStruct.bonds.find(
        (_, bond) => {
          return (
            isNumber(bond.beginSuperatomAttachmentPointNumber) ||
            isNumber(bond.endSuperatomAttachmentPointNumber)
          );
        },
      );

      if (hasUnsupportedGroups) {
        await editor.event.confirm.dispatch();
        parsedStruct.sgroups = parsedStruct.sgroups.filter((_key, sGroup) =>
          Object.hasOwn(supportedSGroupTypes, sGroup.type),
        );
      }

      // scaling works bad with molecule-to-monomer connections.
      // preserveViewport also skips rescale so aromatize/dearomatize keep the
      // current canvas position instead of re-normalizing coordinates.
      if (!preserveViewport && !hasMoleculeToMonomerConnections) {
        parsedStruct.rescale(); // TODO: move out parsing?
      }

      if (editor.struct().atoms.size > 0) {
        // NB: reset id
        const oldStruct = editor.struct().clone();
        parsedStruct.sgroups.forEach((sg, sgId) => {
          const sgroup = oldStruct.sgroups.get(sgId);
          const offset = sgroup ? SGroup.getOffset(sgroup) : null;
          SGroup.bracketPos(sg, parsedStruct);
          if (offset) sg.updateOffset(offset);
        });
      }

      if (
        method === 'toggleExplicitHydrogens' &&
        editor.isMonomerCreationWizardActive &&
        editor.monomerCreationState
      ) {
        // If toggle explicit hydrogen is called, we should not apply it for marked leaving group atoms in monomer creation wizard
        const { assignedAttachmentPoints } = editor.monomerCreationState;

        // Find leaving group atoms in new struct
        const leavingGroupAtoms = parsedStruct.atoms.filter((atomId) =>
          [...assignedAttachmentPoints.values()].some(
            ([, leavingAtomId]) => leavingAtomId === atomId,
          ),
        );

        const currentStruct = editor.struct();

        // Find outgoing bonds to explicit hydrogens from leaving group atoms (they are not present in old struct)
        const newBondsToLeavingGroupAtoms = parsedStruct.bonds.filter(
          (_, bond) =>
            (leavingGroupAtoms.has(bond.begin) &&
              !currentStruct.atoms.has(bond.end)) ||
            (leavingGroupAtoms.has(bond.end) &&
              !currentStruct.atoms.has(bond.begin)),
        );

        // Find explicit hydrogen atoms
        const explicitHydrogenAtomsForLeavingGroupAtoms = new Set(
          [...newBondsToLeavingGroupAtoms.values()].map((bond) =>
            leavingGroupAtoms.has(bond.begin) ? bond.end : bond.begin,
          ),
        );

        // Filter out explicit hydrogen atoms for leaving atoms and bonds to these hydrogens from leaving group atoms
        parsedStruct.atoms = parsedStruct.atoms.filter(
          (atomId) => !explicitHydrogenAtomsForLeavingGroupAtoms.has(atomId),
        );
        parsedStruct.bonds = parsedStruct.bonds.filter(
          (bondId) => !newBondsToLeavingGroupAtoms.has(bondId),
        );

        // Rewrite leaving atoms in new struct by their original versions to persist implicit hydrogen count.
        // Atom ids may diverge after Indigo transformations, so skip stale ids defensively.
        leavingGroupAtoms.forEach((_, atomId) => {
          const originalAtom = currentStruct.atoms.get(atomId);
          if (!originalAtom || !parsedStruct.atoms.has(atomId)) {
            return;
          }
          parsedStruct.atoms.set(atomId, originalAtom);
        });
      }

      parsedStruct.findConnectedComponents();
      parsedStruct.setImplicitHydrogen();
      parsedStruct.setStereoLabelsToAtoms();
      parsedStruct.markFragments();
      parsedStruct.applyMonomersTransformations();

      if (fragment) {
        if (parsedStruct.isBlank()) {
          dispatch(removeStructAction());
          dispatch(showSnackbarNotification('No structure'));
        } else {
          dispatch(onAction({ tool: 'paste', opts: parsedStruct }));
        }
      } else {
        editor.struct(parsedStruct, method === 'layout');
        if (parsedStruct.isBlank()) {
          dispatch(showSnackbarNotification('No structure'));
        }
      }

      if (!preserveViewport) {
        editor.zoomAccordingContent(parsedStruct);
      }

      const isIndigoFunctionCalled = !!method;
      if (!fragment && !isPaste && !isIndigoFunctionCalled && !skipCenter) {
        editor.centerStruct();
      }
      if (!fragment) {
        // do not update selection if fragment is added
        editor.selection(getSelectionFromStruct(editor.struct()));
      }
      editor.struct().disableInitiallySelected();
      dispatch(setAnalyzingFile(false));
      dispatch({ type: 'MODAL_CLOSE' });
    } catch (error) {
      KetcherLogger.error('shared.ts::load', error);
      dispatch(setAnalyzingFile(false));
      if (error) {
        errorHandler?.(error instanceof Error ? error.message : String(error));
      }
    } finally {
      notifyRequestCompleted();
    }
  };
}

export function openInfoModal(command: 'Paste' | 'Copy' | 'Cut'): {
  type: 'MODAL_OPEN';
  data: { name: 'info-modal'; prop: { message: 'Paste' | 'Copy' | 'Cut' } };
} {
  return {
    type: 'MODAL_OPEN',
    data: { name: 'info-modal', prop: { message: command } },
  };
}

export function openInfoModalWithCustomMessage(message: string): {
  type: 'MODAL_OPEN';
  data: { name: 'info-modal'; prop: { customText: string } };
} {
  return {
    type: 'MODAL_OPEN',
    data: { name: 'info-modal', prop: { customText: message } },
  };
}
