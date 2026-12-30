import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { Chem } from 'domain/entities/Chem';
import type { Peptide } from 'domain/entities/Peptide';
import type { Phosphate } from 'domain/entities/Phosphate';
import type { RNABase } from 'domain/entities/RNABase';
import type { Struct } from 'domain/entities/struct';
import type { Sugar } from 'domain/entities/Sugar';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import type {
  AmbiguousMonomerTransformation,
  IKetAttachmentPoint,
  IKetIdtAliases,
  KetAmbiguousMonomerTemplateOption,
  KetAmbiguousMonomerTemplateSubType,
  MonomerTransformation,
} from 'application/formatters/types/ket';
import type { KetMonomerClass } from 'domain/constants/monomers';
import type { D3SvgElementSelection } from 'application/render/types';
import type { IEditorEvents } from 'application/editor/editorEvents';
import type { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';

export type MonomerColorScheme = {
  regular: string;
  hover: string;
};

export enum AttachmentPointName {
  R1 = 'R1',
  R2 = 'R2',
  R3 = 'R3',
  R4 = 'R4',
  R5 = 'R5',
  R6 = 'R6',
  R7 = 'R7',
  R8 = 'R8',
  HYDROGEN = 'hydrogen',
}

export type MonomerItemBase = {
  label: string;
  seqId?: number;
  isAmbiguous?: boolean;
  favorite?: boolean;
};

export type MonomerItemType = MonomerItemBase & {
  colorScheme?: MonomerColorScheme;
  struct: Struct;
  props: {
    id?: string;
    MonomerNaturalAnalogThreeLettersCode?: string;
    MonomerNaturalAnalogCode: string;
    MonomerName: string;
    MonomerFullName?: string;
    Name: string;
    aliasHELM?: string;
    aliasBILN?: string;
    aliasAxoLabs?: string;
    // TODO determine whenever these props are optional or not
    BranchMonomer?: string;
    MonomerCaps?: Partial<Record<AttachmentPointName, string>>;
    MonomerCode?: string;
    MonomerType?: string;
    MonomerClass?: KetMonomerClass;
    isMicromoleculeFragment?: boolean;
    idtAliases?: IKetIdtAliases;
    unresolved?: boolean;
    modificationTypes?: string[];
    hidden?: boolean;
    tags?: string[];
  };
  attachmentPoints?: IKetAttachmentPoint[];
  isAntisense?: boolean;
  isSense?: boolean;
  expanded?: boolean;
  transformation?: MonomerTransformation;
};

export type AmbiguousMonomerType = MonomerItemBase & {
  id: string;
  monomers: BaseMonomer[];
  subtype: KetAmbiguousMonomerTemplateSubType;
  options: KetAmbiguousMonomerTemplateOption[];
  idtAliases?: IKetIdtAliases;
  isAmbiguous: true;
  transformation?: AmbiguousMonomerTransformation;
};

export type MonomerOrAmbiguousType = MonomerItemType | AmbiguousMonomerType;

export const attachmentPointNames = [
  'R1',
  'R2',
  'R3',
  'R4',
  'R5',
  'R6',
  'R7',
  'R8',
];

export type AttachmentPointEvents = Pick<
  IEditorEvents,
  | 'mouseOverAttachmentPoint'
  | 'mouseLeaveAttachmentPoint'
  | 'mouseMoveAttachmentPoint'
  | 'mouseDownAttachmentPoint'
  | 'mouseUpAttachmentPoint'
>;

export type AttachmentPointConstructorParams = {
  rootElement: D3SvgElementSelection<SVGGElement, void>;
  monomer: BaseMonomer;
  bodyWidth: number;
  bodyHeight: number;
  canvas: D3SvgElementSelection<SVGSVGElement, void>;
  attachmentPointName: AttachmentPointName;
  isUsed: boolean;
  angle: number;
  isSnake: boolean;
  applyZoomForPositionCalculation: boolean;
  isDragTarget?: boolean;
  isDragCircleHover?: boolean;
  // The live `editorEvents` object: `resetEditorEvents()` replaces its subscriptions, so they are read at event time.
  editorEvents: AttachmentPointEvents;
  isSnakeLayoutMode: () => boolean;
};

export type AttachmentPointLabelStyles = {
  color: string;
  fill: string;
  stroke: string;
};

export type PreviewAttachmentPointConstructorParams =
  AttachmentPointConstructorParams & {
    labelStyles: AttachmentPointLabelStyles;
  };

export type ConcreteMonomer = Peptide | Sugar | RNABase | Phosphate | Chem;

export type AttachmentPointsToBonds = Partial<
  Record<AttachmentPointName, PolymerBond | MonomerToAtomBond | null>
>;

export type MouseEventWithAttachmentPoint = MouseEvent & {
  attachmentPointName: AttachmentPointName;
};
