import type {
  MonomerItemType,
  Entities,
  MonomerOrAmbiguousType,
} from 'domain/types';
import type {
  IKetMonomerGroupTemplate,
  IKetTemplateConnection,
  IKetIdtAliases,
} from 'application/formatters/types/ket';
import type { CoreEditor } from 'application/editor/Editor';
import type { STRAND_TYPE } from 'domain/constants';

interface ToolEventHandler {
  click?(event: Event): void;

  dblclick?(event: Event): void;

  mousedown?(event: Event): void;

  mousemove?(event: Event): void;

  mouseup?(event: Event): void;

  mouseleave?(event: Event): void;

  mouseLeaveClientArea?(event: Event): void;

  mouseover?(event: Event): void;

  mouseOverPolymerBond?(event: Event): void;

  mouseLeavePolymerBond?(event: Event): void;

  mouseOnMovePolymerBond?(event: Event): void;

  mouseOverMonomer?(event: Event): void;

  mouseOverAttachmentPoint?(event: Event): void;

  mouseLeaveAttachmentPoint?(event: Event): void;

  mouseUpAttachmentPoint?(event: Event): void;

  mouseDownAttachmentPoint?(event: Event): void;

  mouseOnMoveMonomer?(event: Event): void;

  mouseLeaveMonomer?(event: Event): void;

  mouseOverDrawingEntity?(event: Event): void;

  mouseLeaveDrawingEntity?(event: Event): void;

  mouseUpMonomer?(event: Event): void;

  rightClickSequence?(event: Event): void;

  rightClickCanvas?(event: Event): void;

  rightClickCanvasSequence?(event: Event): void;

  rightClickPolymerBond?(event: Event): void;

  rightClickSelectedMonomers?(event: Event): void;

  editSequence?(): void;

  startNewSequence?(): void;

  turnOnSequenceEditInRNABuilderMode?(): void;

  turnOffSequenceEditInRNABuilderMode?(): void;

  modifySequenceInRnaBuilder?(): void;

  mouseOverSequenceItem?(event: Event): void;

  mouseOnMoveSequenceItem?(event: Event): void;

  mouseLeaveSequenceItem?(event: Event): void;

  changeSequenceTypeEnterMode?(event: Event): void;

  toggleSequenceEditMode?(event: Event): void;

  toggleSequenceEditInRNABuilderMode?(event: Event): void;

  clickOnSequenceItem?(event: Event): void;

  mousedownBetweenSequenceItems?(event: Event): void;

  mouseDownOnSequenceItem?(event: Event): void;

  doubleClickOnSequenceItem?(event: Event): void;

  mouseUpAtom?(event: Event): void;

  selectEntities?(event: Event): void;
}

export type RnaPhosphatePosition = 'left' | 'right';

export interface IRnaPreset {
  // The underlying monomer-group template's id - lets callers derive the
  // same template ref `CoreEditor.isPresetTemplateInDefaultLibrary`/
  // `isPresetTemplateRecentlyAdded` key off of.
  id?: string;
  name?: string;
  nameInList?: string;
  base?: MonomerItemType;
  sugar?: MonomerItemType;
  phosphate?: MonomerItemType;
  phosphatePosition?: 'left' | 'right';
  default?: boolean;
  favorite?: boolean;
  readonly idtAliases?: IKetIdtAliases;
  readonly aliasAxoLabs?: string;
  editedName?: boolean;
  connections?: IKetTemplateConnection[];
  tags?: string[];
}

export interface IRnaLabeledPreset
  extends
    Omit<IRnaPreset, 'base' | 'sugar' | 'phosphate' | 'connections'>,
    Pick<IKetMonomerGroupTemplate, 'templates' | 'connections'> {
  connections?: IKetTemplateConnection[];
}

export type LabeledNodesWithPositionInSequence = {
  type: Entities;
  nodeIndexOverall: number;
  strandType: STRAND_TYPE;
  isInSelectedAntisensePair?: boolean;
  baseLabel?: string;
  sugarLabel?: string;
  phosphateLabel?: string;
  rnaBaseMonomerItem?: MonomerOrAmbiguousType;
  isNucleosideConnectedAndSelectedWithPhosphate?: boolean;
  hasR1Connection?: boolean;
};

export interface Tool extends ToolEventHandler {
  cancel?(): void;

  isSelectionRunning?(): boolean;

  isNotActiveTool?: boolean;

  readonly name?: string;
}

export interface BaseTool extends Tool {
  destroy(): void;
}

export type PeptideToolOptions = MonomerItemType;

export type ToolConstructorInterface = new (
  editor: CoreEditor,
  ...arguments_: unknown[]
) => Tool | BaseTool;

export type ToolEventHandlerName = keyof ToolEventHandler;

export function isBaseTool(
  tool: Tool | BaseTool | undefined,
): tool is BaseTool {
  return (tool as BaseTool)?.destroy !== undefined;
}
