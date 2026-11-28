import { AttachmentGroupAdd } from './AttachmentGroupAdd';
import { AttachmentGroupDelete } from './AttachmentGroupDelete';

AttachmentGroupAdd.InverseConstructor = AttachmentGroupDelete;
AttachmentGroupDelete.InverseConstructor = AttachmentGroupAdd;

export { AttachmentGroupAdd } from './AttachmentGroupAdd';
export { AttachmentGroupDelete } from './AttachmentGroupDelete';
export * from './AttachmentGroupAttribute';
