import type { ReStruct } from 'application/render';
import { type ImageReferencePositionInfo, Image } from 'domain/entities/image';
import type { Vec2 } from 'domain/entities/vec2';
import {
  ImageDelete,
  ImageMove,
  ImageResize,
  ImageUpsert,
} from '../operations/image';
import { Action } from './action';

export function fromImageCreation(
  reStruct: ReStruct,
  bitmap: string,
  center: Vec2,
  halfSize: Vec2,
) {
  const action = new Action();
  const image = new Image(bitmap, center, halfSize);
  action.addOp(new ImageUpsert(image));
  return action.perform(reStruct);
}

export function fromImageDeletion(reStruct: ReStruct, id: number) {
  const action = new Action();
  action.addOp(new ImageDelete(id));
  return action.perform(reStruct);
}

export function fromImageMove(reStruct: ReStruct, id: number, offset: Vec2) {
  const action = new Action();
  action.addOp(new ImageMove(id, offset));
  return action.perform(reStruct);
}

export function fromImageResize(
  reStruct: ReStruct,
  id: number,
  position: Vec2,
  referencePositionInfo: ImageReferencePositionInfo,
  preserveAspectRatio = false,
) {
  const action = new Action();
  action.addOp(
    new ImageResize(
      id,
      position.add(referencePositionInfo.offset),
      referencePositionInfo.name,
      undefined,
      preserveAspectRatio,
    ),
  );
  return action.perform(reStruct);
}
