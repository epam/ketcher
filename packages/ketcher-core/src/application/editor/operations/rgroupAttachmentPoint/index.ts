import { RGroupAttachmentPointAdd } from './RGroupAttachmentPointAdd';
import { RGroupAttachmentPointRemove } from './RGroupAttachmentPointRemove';

RGroupAttachmentPointAdd.InverseConstructor = RGroupAttachmentPointRemove;
RGroupAttachmentPointRemove.InverseConstructor = RGroupAttachmentPointAdd;

export { RGroupAttachmentPointAdd } from './RGroupAttachmentPointAdd';
export { RGroupAttachmentPointRemove } from './RGroupAttachmentPointRemove';
