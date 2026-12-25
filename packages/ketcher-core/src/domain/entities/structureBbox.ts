import type { DrawingEntity } from 'domain/entities/DrawingEntity';

export interface StructureBbox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

// TODO create separate class for BoundingBox
export function getStructureBbox(
  drawingEntities: DrawingEntity[],
): StructureBbox {
  const firstPosition = drawingEntities[0]?.position;
  let left = firstPosition?.x ?? 0;
  let right = left;
  let top = firstPosition?.y ?? 0;
  let bottom = top;

  drawingEntities.forEach((drawingEntity) => {
    const monomerPosition = drawingEntity.position;

    left = Math.min(left, monomerPosition.x);
    right = Math.max(right, monomerPosition.x);
    top = Math.min(top, monomerPosition.y);
    bottom = Math.max(bottom, monomerPosition.y);
  });

  return {
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}
