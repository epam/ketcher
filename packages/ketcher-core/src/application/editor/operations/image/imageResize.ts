import { BaseOperation } from 'application/editor/operations/BaseOperation';
import type {
  ImageReferenceName,
  ImageReferencePositions,
} from 'domain/entities/image';
import { Vec2 } from 'domain/entities/vec2';
import type { ReStruct } from 'application/render';
import { OperationType } from 'application/editor/operations/OperationType';

const moveLeftPositions = new Set<ImageReferenceName>([
  'topLeftPosition',
  'leftMiddlePosition',
  'bottomLeftPosition',
]);

const moveRightPositions = new Set<ImageReferenceName>([
  'topRightPosition',
  'rightMiddlePosition',
  'bottomRightPosition',
]);

const moveTopPositions = new Set<ImageReferenceName>([
  'topLeftPosition',
  'topMiddlePosition',
  'topRightPosition',
]);

const moveBottomPositions = new Set<ImageReferenceName>([
  'bottomLeftPosition',
  'bottomMiddlePosition',
  'bottomRightPosition',
]);

const oppositeCorners: Partial<Record<ImageReferenceName, ImageReferenceName>> =
  {
    topLeftPosition: 'bottomRightPosition',
    topRightPosition: 'bottomLeftPosition',
    bottomRightPosition: 'topLeftPosition',
    bottomLeftPosition: 'topRightPosition',
  };

interface ImageBounds {
  topLeftPosition: Vec2;
  bottomRightPosition: Vec2;
}

export class ImageResize extends BaseOperation {
  private previousBounds: ImageBounds | null = null;
  constructor(
    private readonly id: number,
    private readonly position: Vec2,
    private readonly referencePositionName: ImageReferenceName,
    private bounds?: ImageBounds,
    private readonly preserveAspectRatio = false,
  ) {
    super(OperationType.IMAGE_RESIZE);
  }

  execute(reStruct: ReStruct) {
    const item = reStruct.molecule.images.get(this.id);
    const renderItem = reStruct.images.get(this.id);

    if (!item || !renderItem) {
      return;
    }
    const referencePositions = item.getReferencePositions();
    this.previousBounds = {
      topLeftPosition: new Vec2(referencePositions.topLeftPosition),
      bottomRightPosition: new Vec2(referencePositions.bottomRightPosition),
    };
    const topLeftPosition = new Vec2(
      this.bounds?.topLeftPosition ?? referencePositions.topLeftPosition,
    );
    const bottomRightPosition = new Vec2(
      this.bounds?.bottomRightPosition ??
        referencePositions.bottomRightPosition,
    );

    if (!this.bounds) {
      const position = this.preserveAspectRatio
        ? this.constrainCornerPosition(referencePositions)
        : this.position;
      const diff = Vec2.diff(
        position,
        referencePositions[this.referencePositionName],
      );
      if (moveTopPositions.has(this.referencePositionName)) {
        topLeftPosition.add_(new Vec2(0, diff.y));
      } else if (moveBottomPositions.has(this.referencePositionName)) {
        bottomRightPosition.add_(new Vec2(0, diff.y));
      }
      if (moveLeftPositions.has(this.referencePositionName)) {
        topLeftPosition.add_(new Vec2(diff.x, 0));
      } else if (moveRightPositions.has(this.referencePositionName)) {
        bottomRightPosition.add_(new Vec2(diff.x, 0));
      }
      // Redo reuses this operation, so retain the complete bounds it applied.
      this.bounds = { topLeftPosition, bottomRightPosition };
    }

    item.resize(topLeftPosition, bottomRightPosition);
    const next = renderItem.visel.paths[0].next;
    reStruct.clearVisel(renderItem.visel);
    renderItem.show(reStruct, reStruct.render.options, next);
  }

  private constrainCornerPosition(positions: ImageReferencePositions): Vec2 {
    const oppositeCorner = oppositeCorners[this.referencePositionName];
    if (!oppositeCorner) return this.position;

    const size = positions.bottomRightPosition.sub(positions.topLeftPosition);
    if (!(size.x > 0 && size.y > 0)) return this.position;

    const anchor = positions[oppositeCorner];
    const displacement = this.position.sub(anchor);
    const originalDisplacement =
      positions[this.referencePositionName].sub(anchor);
    const scale = Math.max(
      Math.abs(displacement.x) / size.x,
      Math.abs(displacement.y) / size.y,
    );
    return anchor.add(
      new Vec2(
        (Math.sign(displacement.x) || Math.sign(originalDisplacement.x)) *
          size.x *
          scale,
        (Math.sign(displacement.y) || Math.sign(originalDisplacement.y)) *
          size.y *
          scale,
      ),
    );
  }

  invert(): BaseOperation {
    // `previousBounds` is only null before `execute` has run. `invert` is
    // only ever called on an operation that has already been executed, so
    // reaching this with a null value indicates a programming error.
    if (!this.previousBounds) {
      throw new Error(
        'ImageResize: cannot invert an operation that has not been executed yet',
      );
    }

    return new ImageResize(
      this.id,
      this.previousBounds.topLeftPosition,
      this.referencePositionName,
      this.previousBounds,
    );
  }

  isDummy(restruct?: ReStruct) {
    if (!restruct) return false;
    const item = restruct.molecule.images.get(this.id);
    if (!item) return false;
    if (this.bounds) {
      const { topLeftPosition, bottomRightPosition } =
        item.getReferencePositions();
      return (
        this.bounds.topLeftPosition.x === topLeftPosition.x &&
        this.bounds.topLeftPosition.y === topLeftPosition.y &&
        this.bounds.bottomRightPosition.x === bottomRightPosition.x &&
        this.bounds.bottomRightPosition.y === bottomRightPosition.y
      );
    }
    const currentPosition =
      item.getReferencePositions()[this.referencePositionName];
    return (
      this.position.x === currentPosition.x &&
      this.position.y === currentPosition.y
    );
  }
}
