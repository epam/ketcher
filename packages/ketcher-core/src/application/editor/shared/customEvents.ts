import type { Vec2 } from 'domain/entities/vec2';

export const MonomerCreationAttachmentPointClickEvent =
  'MonomerCreationAttachmentPointClick';

export const MonomerCreationComponentStructureUpdateEvent =
  'MonomerCreationComponentStructureUpdate';

export type AttachmentPointClickData = {
  attachmentPointId: number;
  position: Vec2;
};

export type RnaPresetComponentKey = 'base' | 'sugar' | 'phosphate';

export type ComponentStructureUpdateData = {
  componentKey: RnaPresetComponentKey;
  atomIds: number[];
  bondIds: number[];
};
