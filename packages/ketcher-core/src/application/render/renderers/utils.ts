import { assert } from 'utilities';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { Coordinates } from 'application/editor/shared/coordinates';
import { BaseMonomerRenderer } from 'application/render/renderers/BaseMonomerRenderer';
import { BaseSequenceItemRenderer } from 'application/render/renderers/sequence/BaseSequenceItemRenderer';
import { AtomRenderer } from 'application/render/renderers/AtomRenderer';
import { RxnArrowRenderer } from 'application/render/renderers/RxnArrowRenderer';
import { MultitailArrowRenderer } from 'application/render/renderers/MultitailArrowRenderer';
import { RxnPlusRenderer } from 'application/render/renderers/RxnPlusRenderer';
import { Chem } from 'domain/entities/Chem';
import type { DrawingEntity } from 'domain/entities/DrawingEntity';
import type { Vec2 } from 'domain/entities/vec2';
import { isMonomerSgroupWithAttachmentPoints } from '../../../utilities/monomers';

/*
 * Canvas points that outline an entity for the structures bounding box.
 * Monomers and atoms contribute their position; a reaction arrow contributes
 * both ends so the whole arrow fits; multitail arrows and pluses contribute
 * their selection points. Entities that are not rendered contribute
 * nothing. Arrow and plus points come from the model: their root `<g>` carries
 * a `translate`, so `rootBBox` would be relative to the arrow start.
 */
function getBoundingBoxPoints(drawingEntity: DrawingEntity): Vec2[] {
  const renderer = drawingEntity.baseRenderer;

  if (
    renderer instanceof BaseSequenceItemRenderer ||
    renderer instanceof BaseMonomerRenderer ||
    renderer instanceof AtomRenderer
  ) {
    const position = renderer.scaledPosition;

    assert(position);

    return [position];
  }

  if (renderer instanceof RxnArrowRenderer) {
    return [renderer.arrow.startPosition, renderer.arrow.endPosition].map(
      (position) => Coordinates.modelToCanvas(position),
    );
  }

  if (
    renderer instanceof MultitailArrowRenderer ||
    renderer instanceof RxnPlusRenderer
  ) {
    // The same points that selection uses (see DrawingEntity).
    return (
      renderer.selectionPoints ?? [
        Coordinates.modelToCanvas(drawingEntity.center),
      ]
    );
  }

  return [];
}

export function getRenderedStructuresBbox(
  drawingEntities?: DrawingEntity[],
  { includePolymerBonds = false } = {},
) {
  let left: number | undefined;
  let right: number | undefined;
  let top: number | undefined;
  let bottom: number | undefined;
  const editor = provideEditorInstance();
  const { drawingEntitiesManager } = editor;

  (
    drawingEntities || [
      ...[
        ...drawingEntitiesManager.monomers.values(),
        ...drawingEntitiesManager.atoms.values(),
      ].filter(
        (drawindEntity) =>
          !(
            drawindEntity instanceof Chem &&
            drawindEntity.monomerItem.props.isMicromoleculeFragment &&
            !isMonomerSgroupWithAttachmentPoints(drawindEntity)
          ),
      ),
      ...drawingEntitiesManager.rxnArrows.values(),
      ...drawingEntitiesManager.multitailArrows.values(),
      ...drawingEntitiesManager.rxnPluses.values(),
    ]
  ).forEach((drawingEntity) => {
    getBoundingBoxPoints(drawingEntity).forEach((point) => {
      left = left === undefined ? point.x : Math.min(left, point.x);
      right = right === undefined ? point.x : Math.max(right, point.x);
      top = top === undefined ? point.y : Math.min(top, point.y);
      bottom = bottom === undefined ? point.y : Math.max(bottom, point.y);
    });
  });

  if (includePolymerBonds) {
    drawingEntitiesManager.polymerBonds.forEach((polymerBond) => {
      const bondBbox = polymerBond.baseRenderer?.rootBBox;

      if (!bondBbox) {
        return;
      }

      left = Math.min(left ?? bondBbox.x, bondBbox.x);
      right = Math.max(right ?? bondBbox.x, bondBbox.x + bondBbox.width);
      top = Math.min(top ?? bondBbox.y, bondBbox.y);
      bottom = Math.max(bottom ?? bondBbox.y, bondBbox.y + bondBbox.height);
    });
  }

  assert(
    left !== undefined &&
      right !== undefined &&
      top !== undefined &&
      bottom !== undefined,
  );
  return {
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}
