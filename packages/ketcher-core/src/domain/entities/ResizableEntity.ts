import type { DrawingEntity } from 'domain/entities/DrawingEntity';
import { Vec2 } from 'domain/entities/vec2';

export type BoxHandle =
  | 'topLeft'
  | 'top'
  | 'topRight'
  | 'right'
  | 'bottomRight'
  | 'bottom'
  | 'bottomLeft'
  | 'left';

export type LineHandle = 'start' | 'end';

export type ResizeHandle = BoxHandle | LineHandle;

export interface ResizableEntity extends DrawingEntity {
  pos: [Vec2, Vec2];
  readonly handles: Partial<Record<ResizeHandle, Vec2>>;
  getResizedPositions(handle: ResizeHandle, point: Vec2): [Vec2, Vec2];
}

function getBox([first, second]: [Vec2, Vec2]) {
  return {
    left: Math.min(first.x, second.x),
    top: Math.min(first.y, second.y),
    right: Math.max(first.x, second.x),
    bottom: Math.max(first.y, second.y),
  };
}

export function getBoxHandles(pos: [Vec2, Vec2]): Record<BoxHandle, Vec2> {
  const { left, top, right, bottom } = getBox(pos);
  const middleX = (left + right) / 2;
  const middleY = (top + bottom) / 2;

  return {
    topLeft: new Vec2(left, top),
    top: new Vec2(middleX, top),
    topRight: new Vec2(right, top),
    right: new Vec2(right, middleY),
    bottomRight: new Vec2(right, bottom),
    bottom: new Vec2(middleX, bottom),
    bottomLeft: new Vec2(left, bottom),
    left: new Vec2(left, middleY),
  };
}
