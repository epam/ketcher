import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import type { Atom } from 'domain/entities/CoreAtom';
import type { Bond } from 'domain/entities/CoreBond';
import type { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';
import type { RxnArrow } from 'domain/entities/CoreRxnArrow';
import type { MultitailArrow } from 'domain/entities/CoreMultitailArrow';
import type { RxnPlus } from 'domain/entities/CoreRxnPlus';
import type { SimpleObject } from 'domain/entities/CoreSimpleObject';
import type { Image } from 'domain/entities/CoreImage';
import type { Text } from 'domain/entities/CoreText';
import type { SGroupDrawingEntity } from 'domain/entities/SGroupDrawingEntity';
import type { RGroupDrawingEntity } from 'domain/entities/RGroupDrawingEntity';
import type { RGroupAttachmentPointDrawingEntity } from 'domain/entities/RGroupAttachmentPointDrawingEntity';

export interface Operation {
  priority?: number;
  monomer?: BaseMonomer;
  atom?: Atom;
  bond?: Bond;
  monomerToAtomBond?: MonomerToAtomBond;
  polymerBond?: PolymerBond;
  rxnArrow?: RxnArrow;
  multitailArrow?: MultitailArrow;
  rxnPlus?: RxnPlus;
  simpleObject?: SimpleObject;
  image?: Image;
  text?: Text;
  sgroupDrawingEntity?: SGroupDrawingEntity;
  rgroupDrawingEntity?: RGroupDrawingEntity;
  rgroupAttachmentPointDrawingEntity?: RGroupAttachmentPointDrawingEntity;
  execute(renderersManager: RenderersManager): void;
  invert(renderersManager: RenderersManager): void;
  executeAfterAllOperations?(renderersManager: RenderersManager): void;
  invertAfterAllOperations?(renderersManager: RenderersManager): void;
}
