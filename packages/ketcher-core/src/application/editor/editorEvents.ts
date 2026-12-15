import { Subscription } from 'subscription';
import type {
  IRnaPreset,
  ToolEventHandlerName,
} from 'application/editor/tools/Tool';
import type { CoreEditor } from 'application/editor/Editor';
import ZoomTool from 'application/editor/tools/Zoom';
import { SequenceType } from 'domain/entities/monomer-chains/types';
import { ToolName } from 'application/editor/tools/types';
import type {
  CreateBondViaModalPayload,
  CreateInsertionBondsViaModalPayload,
  SelectLayoutModePayload,
  MonomerCreationWizardRequest,
  MonomerLibraryTab,
} from './editor.types';
import type { HistoryOperationType } from './EditorHistory';
import type { AmbiguousMonomerType, MonomerItemType } from 'domain/types';

export interface IEditorEvents {
  selectMonomer: Subscription<MonomerItemType>;
  selectPreset: Subscription<IRnaPreset>;
  selectTool: Subscription;
  selectSelectionTool: Subscription;
  createBondViaModal: Subscription<CreateBondViaModalPayload>;
  cancelBondCreationViaModal: Subscription;
  selectMode: Subscription<SelectLayoutModePayload>;
  layoutModeChange: Subscription;
  selectHistory: Subscription<HistoryOperationType>;
  error: Subscription;
  openErrorModal: Subscription;
  openMonomerConnectionModal: Subscription;
  openInsertionConnectionModal: Subscription;
  createInsertionBondsViaModal: Subscription<CreateInsertionBondsViaModalPayload>;
  mouseOverPolymerBond: Subscription;
  mouseLeavePolymerBond: Subscription;
  mouseOnMovePolymerBond: Subscription;
  mouseOverMonomer: Subscription;
  mouseOnMoveMonomer: Subscription;
  mouseLeaveMonomer: Subscription;
  mouseOverAttachmentPoint: Subscription;
  mouseMoveAttachmentPoint: Subscription;
  mouseLeaveAttachmentPoint: Subscription;
  mouseUpAttachmentPoint: Subscription;
  mouseDownAttachmentPoint: Subscription;
  mouseOverDrawingEntity: Subscription;
  mouseLeaveDrawingEntity: Subscription;
  mouseUpMonomer: Subscription;
  rightClickSequence: Subscription;
  rightClickCanvas: Subscription;
  rightClickCanvasSequence: Subscription;
  rightClickPolymerBond: Subscription;
  rightClickSelectedMonomers: Subscription;
  keyDown: Subscription;
  editSequence: Subscription;
  startNewSequence: Subscription;
  establishHydrogenBond: Subscription;
  deleteHydrogenBond: Subscription;
  turnOnSequenceEditInRNABuilderMode: Subscription;
  turnOffSequenceEditInRNABuilderMode: Subscription;
  cancelSequenceEditInRNABuilderMode: Subscription;
  modifySequenceInRnaBuilder: Subscription;
  mouseOverSequenceItem: Subscription;
  mouseOnMoveSequenceItem: Subscription;
  mouseLeaveSequenceItem: Subscription;
  changeSequenceTypeEnterMode: Subscription;
  toggleSequenceEditMode: Subscription;
  toggleSequenceEditInRNABuilderMode: Subscription;
  toggleIsSequenceSyncEditMode: Subscription;
  resetSequenceEditMode: Subscription;
  clickOnSequenceItem: Subscription;
  mousedownBetweenSequenceItems: Subscription;
  mouseDownOnSequenceItem: Subscription;
  doubleClickOnSequenceItem: Subscription;
  openConfirmationDialog: Subscription;
  openTextEditor: Subscription;
  mouseUpAtom: Subscription;
  updateMonomersLibrary: Subscription;
  createAntisenseChain: Subscription;
  copySelectedStructure: Subscription;
  copySelectedStructureAs: Subscription;
  cutSelectedStructure: Subscription;
  pasteFromClipboard: Subscription;
  deleteSelectedStructure: Subscription;
  selectEntities: Subscription;
  modelChange: Subscription;
  toggleMacromoleculesPropertiesVisibility: Subscription;
  modifyAminoAcids: Subscription;
  setEditorLineLength: Subscription;
  toggleLineLengthHighlighting: Subscription;
  setLibraryItemDragState: Subscription;
  placeLibraryItemOnCanvas: Subscription;
  autochain: Subscription<MonomerItemType | AmbiguousMonomerType | IRnaPreset>;
  previewAutochain: Subscription<MonomerItemType | IRnaPreset>;
  removeAutochainPreview: Subscription;
  switchToMacromoleculesMode: Subscription;
  switchToMoleculesMode: Subscription;
  openMonomerCreationWizard: Subscription<MonomerCreationWizardRequest>;
  layoutCircular: Subscription;
  flipHorizontal: Subscription;
  flipVertical: Subscription;
  setLibraryTab: Subscription<MonomerLibraryTab>;
  hideLibrary: Subscription;
}

export const editorEvents: IEditorEvents = {
  selectMonomer: new Subscription<MonomerItemType>(),
  selectPreset: new Subscription<IRnaPreset>(),
  selectTool: new Subscription(),
  selectSelectionTool: new Subscription(),
  createBondViaModal: new Subscription<CreateBondViaModalPayload>(),
  cancelBondCreationViaModal: new Subscription(),
  selectMode: new Subscription<SelectLayoutModePayload>(),
  layoutModeChange: new Subscription(),
  selectHistory: new Subscription<HistoryOperationType>(),
  error: new Subscription(),
  openErrorModal: new Subscription(),
  openMonomerConnectionModal: new Subscription(),
  openInsertionConnectionModal: new Subscription(),
  createInsertionBondsViaModal:
    new Subscription<CreateInsertionBondsViaModalPayload>(),
  mouseOverPolymerBond: new Subscription(),
  mouseLeavePolymerBond: new Subscription(),
  mouseOnMovePolymerBond: new Subscription(),
  mouseOverMonomer: new Subscription(),
  mouseOnMoveMonomer: new Subscription(),
  mouseLeaveMonomer: new Subscription(),
  mouseOverAttachmentPoint: new Subscription(),
  mouseMoveAttachmentPoint: new Subscription(),
  mouseLeaveAttachmentPoint: new Subscription(),
  mouseUpAttachmentPoint: new Subscription(),
  mouseDownAttachmentPoint: new Subscription(),
  mouseOverDrawingEntity: new Subscription(),
  mouseLeaveDrawingEntity: new Subscription(),
  mouseUpMonomer: new Subscription(),
  rightClickSequence: new Subscription(),
  rightClickCanvas: new Subscription(),
  rightClickCanvasSequence: new Subscription(),
  rightClickPolymerBond: new Subscription(),
  rightClickSelectedMonomers: new Subscription(),
  keyDown: new Subscription(),
  editSequence: new Subscription(),
  startNewSequence: new Subscription(),
  establishHydrogenBond: new Subscription(),
  deleteHydrogenBond: new Subscription(),
  turnOnSequenceEditInRNABuilderMode: new Subscription(),
  turnOffSequenceEditInRNABuilderMode: new Subscription(),
  cancelSequenceEditInRNABuilderMode: new Subscription(),
  modifySequenceInRnaBuilder: new Subscription(),
  mouseOverSequenceItem: new Subscription(),
  mouseOnMoveSequenceItem: new Subscription(),
  mouseLeaveSequenceItem: new Subscription(),
  changeSequenceTypeEnterMode: new Subscription(),
  toggleSequenceEditMode: new Subscription(),
  toggleSequenceEditInRNABuilderMode: new Subscription(),
  toggleIsSequenceSyncEditMode: new Subscription(),
  resetSequenceEditMode: new Subscription(),
  clickOnSequenceItem: new Subscription(),
  mousedownBetweenSequenceItems: new Subscription(),
  mouseDownOnSequenceItem: new Subscription(),
  doubleClickOnSequenceItem: new Subscription(),
  openConfirmationDialog: new Subscription(),
  openTextEditor: new Subscription(),
  mouseUpAtom: new Subscription(),
  updateMonomersLibrary: new Subscription(),
  createAntisenseChain: new Subscription(),
  copySelectedStructure: new Subscription(),
  copySelectedStructureAs: new Subscription(),
  cutSelectedStructure: new Subscription(),
  pasteFromClipboard: new Subscription(),
  deleteSelectedStructure: new Subscription(),
  selectEntities: new Subscription(),
  modelChange: new Subscription(),
  toggleMacromoleculesPropertiesVisibility: new Subscription(),
  modifyAminoAcids: new Subscription(),
  setEditorLineLength: new Subscription(),
  toggleLineLengthHighlighting: new Subscription(),
  setLibraryItemDragState: new Subscription(),
  placeLibraryItemOnCanvas: new Subscription(),
  autochain: new Subscription<
    MonomerItemType | AmbiguousMonomerType | IRnaPreset
  >(),
  previewAutochain: new Subscription<MonomerItemType | IRnaPreset>(),
  removeAutochainPreview: new Subscription(),
  switchToMacromoleculesMode: new Subscription(),
  switchToMoleculesMode: new Subscription(),
  openMonomerCreationWizard: new Subscription<MonomerCreationWizardRequest>(),
  layoutCircular: new Subscription(),
  flipHorizontal: new Subscription(),
  flipVertical: new Subscription(),
  setLibraryTab: new Subscription<MonomerLibraryTab>(),
  hideLibrary: new Subscription(),
};
export function resetEditorEvents() {
  const events: Record<keyof IEditorEvents, Subscription> = editorEvents;
  for (const key of Object.keys(events) as Array<keyof IEditorEvents>) {
    events[key] = new Subscription();
  }
}
export const renderersEvents: ToolEventHandlerName[] = [
  'mouseOverPolymerBond',
  'mouseLeavePolymerBond',
  'mouseOnMovePolymerBond',
  'mouseOverMonomer',
  'mouseOnMoveMonomer',
  'mouseOverAttachmentPoint',
  'mouseLeaveAttachmentPoint',
  'mouseUpAttachmentPoint',
  'mouseDownAttachmentPoint',
  'mouseLeaveMonomer',
  'mouseOverDrawingEntity',
  'mouseLeaveDrawingEntity',
  'mouseUpMonomer',
  'rightClickSequence',
  'rightClickCanvas',
  'rightClickCanvasSequence',
  'rightClickPolymerBond',
  'rightClickSelectedMonomers',
  'editSequence',
  'startNewSequence',
  'turnOnSequenceEditInRNABuilderMode',
  'turnOffSequenceEditInRNABuilderMode',
  'modifySequenceInRnaBuilder',
  'mouseOverSequenceItem',
  'mouseOnMoveSequenceItem',
  'mouseLeaveSequenceItem',
  'changeSequenceTypeEnterMode',
  'toggleSequenceEditMode',
  'toggleSequenceEditInRNABuilderMode',
  'clickOnSequenceItem',
  'mousedownBetweenSequenceItems',
  'mouseDownOnSequenceItem',
  'doubleClickOnSequenceItem',
  'mouseUpAtom',
  'selectEntities',
];

const selectTools = [
  ToolName.selectRectangle,
  ToolName.selectLasso,
  ToolName.selectStructure,
];
let currentSelectToolIndex = 0;

// Bond tools require toolName in options to select the bond type.
const selectBondTool = (editor: CoreEditor, toolName: ToolName) => {
  editor.events.selectTool.dispatch([toolName, { toolName }]);
};

export const hotkeysConfig = {
  RNASequenceType: {
    shortcut: ['Ctrl+Alt+r', 'Mod+Alt+r'],
    handler: (editor: CoreEditor) => {
      editor.events.changeSequenceTypeEnterMode.dispatch(SequenceType.RNA);
    },
  },
  DNASequenceType: {
    shortcut: ['Ctrl+Alt+d', 'Mod+Alt+d'],
    handler: (editor: CoreEditor) => {
      editor.events.changeSequenceTypeEnterMode.dispatch(SequenceType.DNA);
    },
  },
  PEPTIDESequenceTYpe: {
    shortcut: ['Ctrl+Alt+p', 'Mod+Alt+p'],
    handler: (editor: CoreEditor) => {
      editor.events.changeSequenceTypeEnterMode.dispatch(SequenceType.PEPTIDE);
    },
  },
  exit: {
    shortcut: ['Escape'],
    handler: (editor: CoreEditor) => {
      currentSelectToolIndex = 0;
      editor.events.selectSelectionTool.dispatch();
      editor.cancelLibraryItemDrag();
    },
  },
  switchSelectTool: {
    shortcut: ['Shift+Tab'],
    handler: (editor: CoreEditor) => {
      currentSelectToolIndex =
        (currentSelectToolIndex + 1) % selectTools.length;
      editor.events.selectTool.dispatch([selectTools[currentSelectToolIndex]]);
      editor.cancelLibraryItemDrag();
    },
  },
  undo: {
    shortcut: 'Mod+z',
    handler: (editor: CoreEditor) => {
      editor.onSelectHistory('undo');
    },
  },
  redo: {
    shortcut: ['Mod+Shift+z', 'Mod+y'],
    handler: (editor: CoreEditor) => {
      editor.onSelectHistory('redo');
    },
  },
  erase: {
    shortcut: ['Delete', 'Backspace'],
    handler: (editor: CoreEditor) => {
      const hasSelectedEntities =
        editor.drawingEntitiesManager.selectedEntities.length > 0;

      // Select hovered entities so the erase tool deletes them
      if (!hasSelectedEntities) {
        const hoveredEntities =
          editor.drawingEntitiesManager.allEntities.filter(
            ([, entity]) => entity.hovered,
          );
        hoveredEntities.forEach(([, entity]) => entity.turnOnSelection());
      }

      const hasEntitiesToDelete =
        editor.drawingEntitiesManager.selectedEntities.length > 0;
      editor.events.selectTool.dispatch([ToolName.erase]);
      if (hasEntitiesToDelete) {
        editor.events.selectTool.dispatch([ToolName.selectRectangle]);
      }
    },
  },
  bondSingle: {
    shortcut: '1',
    handler: (editor: CoreEditor) => {
      if (editor.isSequenceMode) return;
      selectBondTool(editor, ToolName.bondSingle);
    },
  },
  bondHydrogen: {
    shortcut: '2',
    handler: (editor: CoreEditor) => {
      if (editor.isSequenceMode) return;
      selectBondTool(editor, ToolName.bondHydrogen);
    },
  },
  clear: {
    shortcut: ['Mod+Delete', 'Mod+Backspace'],
    handler: (editor: CoreEditor) => {
      editor.events.selectTool.dispatch([ToolName.clear]);
      editor.events.selectTool.dispatch([ToolName.selectRectangle]);
    },
  },
  'zoom-plus': {
    shortcut: ['Mod+Equal', 'Mod+NumpadAdd'],
    handler: () => {
      ZoomTool.instance.zoomIn();
    },
  },
  'zoom-minus': {
    shortcut: ['Mod+Minus', 'Mod+NumpadSubtract'],
    handler: () => {
      ZoomTool.instance.zoomOut();
    },
  },
  'zoom-reset': {
    shortcut: 'Mod+0',
    handler: () => {
      ZoomTool.instance.resetZoom();
    },
  },
  'select-all': {
    shortcut: 'Mod+a',
    handler: (editor: CoreEditor) => {
      const modelChanges =
        editor.drawingEntitiesManager.selectAllDrawingEntities();
      editor.renderersContainer.update(modelChanges);
    },
  },
  hand: {
    shortcut: 'Mod+Alt+h',
    handler: (editor: CoreEditor) => {
      editor.events.selectTool.dispatch([ToolName.hand]);
    },
  },
  'hide-scrollbars': {
    shortcut: 'Mod+b',
    handler: () => {
      ZoomTool.instance.drawScrollBars(true);
    },
  },
  createRnaAntisenseStrand: {
    shortcut: ['Shift+Alt+r'],
    handler: (editor: CoreEditor) => {
      editor.events.createAntisenseChain.dispatch(false);
    },
  },
  createDnaAntisenseStrand: {
    shortcut: ['Shift+Alt+d'],
    handler: (editor: CoreEditor) => {
      editor.events.createAntisenseChain.dispatch(true);
    },
  },
  toggleMacromoleculesPropertiesVisibility: {
    shortcut: 'Alt+c',
    handler: (editor: CoreEditor) => {
      editor.events.toggleMacromoleculesPropertiesVisibility.dispatch();
    },
  },
  arrangeRing: {
    shortcut: ['Shift+Alt+c'],
    handler: (editor: CoreEditor) => {
      editor.events.layoutCircular.dispatch();
    },
  },
  copyAsKet: {
    shortcut: 'Mod+Shift+k',
    handler: (editor: CoreEditor) => {
      editor.events.copySelectedStructureAs.dispatch('ket');
    },
  },
  copyAsMol: {
    shortcut: 'Mod+Shift+m',
    handler: (editor: CoreEditor) => {
      editor.events.copySelectedStructureAs.dispatch('mol');
    },
  },
  copyImage: {
    shortcut: 'Mod+Shift+f',
    handler: (editor: CoreEditor) => {
      editor.events.copySelectedStructureAs.dispatch('image');
    },
  },
};
