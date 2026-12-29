import { LayerMap } from './generalEnumTypes';
import ReObject from './reobject';
import type ReStruct from './restruct';
import type { RaphaelPath } from './raphaelTypes';
import type {
  Image,
  ImageReferenceName,
  ImageReferencePositionInfo,
} from 'domain/entities/image';
import type { RenderOptions } from 'application/render/render.types';
import { Scale } from 'domain/helpers';
import { isImageBitmapCorrupted } from 'domain/helpers/imageIntegrity';
import type { RaphaelPaper, RaphaelSet } from 'raphael';
import { Box2Abs } from 'domain/entities/box2Abs';
import { Vec2 } from 'domain/entities/vec2';
import draw from 'application/render/draw';
import { BROKEN_IMAGE_PLACEHOLDER, IMAGE_KEY } from 'domain/constants';
import type { Render } from 'application/render/raphaelRender';

type GetReferencePositions = ReturnType<Image['getReferencePositions']>;
const REFERENCE_POINT_LINE_WIDTH_MULTIPLIER = 0.4;

type BitmapDecodeStatus = 'pending' | 'decoded' | 'broken';

interface BitmapDecodeResult {
  bitmap: string;
  status: BitmapDecodeStatus;
  // One per ReImage: a re-render replaces the listener of its stale element
  listeners: Map<ReImage, (status: BitmapDecodeStatus) => void>;
}

// Keyed by entity so results are dropped together with the image
const bitmapDecodeResults = new WeakMap<Image, BitmapDecodeResult>();

function getBitmapDecodeResult(image: Image): BitmapDecodeResult {
  const cached = bitmapDecodeResults.get(image);
  if (cached && cached.bitmap === image.bitmap) {
    return cached;
  }

  const result: BitmapDecodeResult = {
    bitmap: image.bitmap,
    status: 'pending',
    listeners: new Map(),
  };
  bitmapDecodeResults.set(image, result);

  // Browsers draw a damaged PNG partially and report it as loaded
  if (isImageBitmapCorrupted(image.bitmap)) {
    result.status = 'broken';
    return result;
  }

  // No DOM (e.g. headless rendering): leave the bitmap as is
  if (globalThis.Image === undefined) {
    result.status = 'decoded';
    return result;
  }

  const settle = (status: BitmapDecodeStatus) => {
    result.status = status;
    result.listeners.forEach((listener) => listener(status));
    result.listeners.clear();
  };
  const probe = new globalThis.Image();
  probe.onload = () => settle('decoded');
  probe.onerror = () => settle('broken');
  probe.src = image.bitmap;

  return result;
}

interface ClosestReferencePosition {
  distance: number;
  ref: ImageReferencePositionInfo | null;
}

export class ReImage extends ReObject {
  static isSelectable(): boolean {
    return true;
  }

  private selectionPointsSet: RaphaelSet;
  private selectionHitTargetsSet: RaphaelSet;

  constructor(public image: Image) {
    super(IMAGE_KEY);
  }

  private setSelectionPointsVisibility(isVisible: boolean) {
    this.selectionPointsSet?.attr({
      opacity: isVisible ? 1 : 0,
      'pointer-events': isVisible ? 'all' : 'none',
    });
  }

  private getScaledPointWithOffset(
    originalPoint: Vec2,
    renderOptions: RenderOptions,
  ): Vec2 {
    const scaledPoint: Vec2 = Scale.modelToCanvas(originalPoint, renderOptions);
    return scaledPoint.add(renderOptions.offset);
  }

  private getScale(renderOptions: RenderOptions) {
    return renderOptions.microModeScale / 8;
  }

  private getDimensions(renderOptions: RenderOptions): Vec2 {
    return Vec2.diff(
      this.getScaledPointWithOffset(
        this.image.getBottomRightPosition(),
        renderOptions,
      ),
      this.getScaledPointWithOffset(
        this.image.getTopLeftPosition(),
        renderOptions,
      ),
    );
  }

  private getSelectionReferencePositions(
    renderOptions: RenderOptions,
  ): GetReferencePositions {
    // We need just one additional pixel for selection dots to not overlap with image
    const scale = this.getScale(renderOptions) + 1;
    const [
      topLeftPosition,
      topRightPosition,
      bottomRightPosition,
      bottomLeftPosition,
    ] = this.image
      .getCornerPositions()
      .map((position) => Scale.modelToCanvas(position, renderOptions));
    const selectionTopLeftPosition = topLeftPosition.sub(
      new Vec2(scale, scale),
    );
    const selectionTopRightPosition = topRightPosition.add(
      new Vec2(scale, -1 * scale),
    );
    const selectionBottomRightPosition = bottomRightPosition.add(
      new Vec2(scale, scale),
    );
    const selectionBottomLeftPosition = bottomLeftPosition.add(
      new Vec2(-1 * scale, scale),
    );

    return {
      topLeftPosition: selectionTopLeftPosition,
      topMiddlePosition: Vec2.centre(
        selectionTopLeftPosition,
        selectionTopRightPosition,
      ),
      topRightPosition: selectionTopRightPosition,
      rightMiddlePosition: Vec2.centre(
        selectionTopRightPosition,
        selectionBottomRightPosition,
      ),
      bottomRightPosition: selectionBottomRightPosition,
      bottomMiddlePosition: Vec2.centre(
        selectionBottomLeftPosition,
        selectionBottomRightPosition,
      ),
      bottomLeftPosition: selectionBottomLeftPosition,
      leftMiddlePosition: Vec2.centre(
        selectionTopLeftPosition,
        selectionBottomLeftPosition,
      ),
    };
  }

  private drawSelectionLine(
    paper: RaphaelPaper,
    renderOptions: RenderOptions,
  ): RaphaelSet {
    const selectionSet = paper.set();
    const scale = this.getScale(renderOptions);
    const {
      topLeftPosition,
      topRightPosition,
      bottomRightPosition,
      bottomLeftPosition,
    } = this.getSelectionReferencePositions(renderOptions);
    const polygon = [
      topLeftPosition,
      topRightPosition,
      bottomRightPosition,
      bottomLeftPosition,
    ];
    const styleOptions = renderOptions.selectionStyleSimpleObject;
    const strokeWidth =
      Number(styleOptions['stroke-width']) +
      scale * REFERENCE_POINT_LINE_WIDTH_MULTIPLIER;

    selectionSet.push(
      draw.selectionPolygon(paper, polygon, renderOptions).attr({
        ...renderOptions.selectionStyleSimpleObject,
        'stroke-linecap': 'square',
        'stroke-width': strokeWidth,
      }),
    );
    return selectionSet;
  }

  private drawSelectionPoints(
    reStruct: ReStruct,
    paper: RaphaelPaper,
    renderOptions: RenderOptions,
  ) {
    this.selectionPointsSet = paper.set();
    this.selectionHitTargetsSet = paper.set();
    const scale = this.getScale(renderOptions);
    const strokeWidth = scale * REFERENCE_POINT_LINE_WIDTH_MULTIPLIER;
    const imageId = reStruct.molecule.images.keyOf(this.image);
    const visibleHandleReferencePositions =
      this.getSelectionReferencePositions(renderOptions);

    (
      Object.keys(visibleHandleReferencePositions) as ImageReferenceName[]
    ).forEach((key) => {
      const visiblePosition = visibleHandleReferencePositions[key];
      const element = paper
        .circle(visiblePosition.x, visiblePosition.y, scale)
        .attr({
          fill: 'transparent',
          stroke: '#000',
          'stroke-width': strokeWidth,
          opacity: 0,
        });
      const hitTarget = paper
        .circle(visiblePosition.x, visiblePosition.y, scale)
        .attr({
          fill: '#000',
          stroke: '#000',
          'stroke-width': 0,
          'fill-opacity': 0,
          'stroke-opacity': 0,
          opacity: 1,
          'pointer-events': 'all',
        });
      if (element.node?.setAttribute) {
        element.node.setAttribute('pointer-events', 'none');
      }
      if (hitTarget.node?.setAttribute) {
        hitTarget.node.dataset.testid = `imageResize-${key}`;
        hitTarget.node.dataset.imageId = String(imageId);
        hitTarget.node.setAttribute('pointer-events', 'all');
      }

      this.selectionPointsSet.push(element);
      this.selectionHitTargetsSet.push(hitTarget);
    });
    this.setSelectionPointsVisibility(false);
    reStruct.addReObjectPath(
      LayerMap.indices,
      this.visel,
      this.selectionHitTargetsSet,
    );
    reStruct.addReObjectPath(
      LayerMap.indices,
      this.visel,
      this.selectionPointsSet,
    );
  }

  show(
    restruct: ReStruct,
    renderOptions: RenderOptions,
    nextPath?: RaphaelPath,
  ) {
    const scaledTopLeftWithOffset = this.getScaledPointWithOffset(
      this.image.getTopLeftPosition(),
      renderOptions,
    );
    const dimensions = this.getDimensions(renderOptions);
    this.drawSelectionPoints(restruct, restruct.render.paper, renderOptions);

    const decodeResult = getBitmapDecodeResult(this.image);
    const image = restruct.render.paper.image(
      decodeResult.status === 'broken'
        ? BROKEN_IMAGE_PLACEHOLDER
        : this.image.bitmap,
      scaledTopLeftWithOffset.x,
      scaledTopLeftWithOffset.y,
      dimensions.x,
      dimensions.y,
    );
    image.node.dataset.testid = 'image';
    image.node.dataset.imageId = String(
      restruct.molecule.images.keyOf(this.image),
    );
    if (decodeResult.status === 'broken') {
      image.node.dataset.imagePlaceholder = 'true';
    } else if (decodeResult.status === 'pending') {
      decodeResult.listeners.set(this, (status) => {
        // The element may have been redrawn or removed meanwhile
        if (status === 'broken' && image.node.isConnected) {
          image.attr({ src: BROKEN_IMAGE_PLACEHOLDER });
          image.node.dataset.imagePlaceholder = 'true';
        }
      });
    }
    restruct.addReObjectPath(LayerMap.images, this.visel, image);

    if (nextPath) {
      image.insertBefore(nextPath);
    }
  }

  drawHover(render: Render) {
    const offset =
      this.getScale(render.options) *
      (1 + REFERENCE_POINT_LINE_WIDTH_MULTIPLIER);
    const STROKE_WIDTH = 0.6;
    const FILL_WIDTH = 2 * offset - STROKE_WIDTH;
    const { topLeftPosition, bottomRightPosition } =
      this.getSelectionReferencePositions(render.options);
    const outerBorderOffset = new Vec2(offset, offset);
    const topLeftCorner = topLeftPosition.sub(outerBorderOffset);
    const dimensions = bottomRightPosition.sub(topLeftPosition);
    const dimensionsWithBorders = dimensions.add(outerBorderOffset.scaled(2));

    const paths = [
      render.paper
        .rect(
          topLeftCorner.x,
          topLeftCorner.y,
          dimensionsWithBorders.x,
          dimensionsWithBorders.y,
        )
        .attr({ ...render.options.hoverStyle, fill: 'none' }),
      render.paper
        .rect(topLeftPosition.x, topLeftPosition.y, dimensions.x, dimensions.y)
        .attr({
          ...render.options.innerHoverStyle,
          'stroke-width': FILL_WIDTH,
        }),
    ];

    render.ctab.addReObjectPath(LayerMap.hovering, this.visel, paths);

    return paths;
  }

  makeSelectionPlate(
    _reStruct: ReStruct,
    paper: RaphaelPaper,
    options: RenderOptions,
  ) {
    return this.drawSelectionLine(paper, options);
  }

  getVBoxObj(): Box2Abs | null {
    return new Box2Abs(
      this.image.getTopLeftPosition(),
      this.image.getBottomRightPosition(),
    );
  }

  showPoints() {
    this.setSelectionPointsVisibility(true);
  }

  hidePoints() {
    this.setSelectionPointsVisibility(false);
  }

  calculateDistanceToPoint(point: Vec2, renderOptions: RenderOptions): number {
    if (this.isPointInsidePolygon(point, renderOptions)) {
      return 0;
    }
    const {
      topLeftPosition,
      topRightPosition,
      bottomRightPosition,
      bottomLeftPosition,
    } = this.getSelectionReferencePositions(renderOptions);

    return Math.min(
      point.calculateDistanceToLine([topLeftPosition, topRightPosition]),
      point.calculateDistanceToLine([topRightPosition, bottomRightPosition]),
      point.calculateDistanceToLine([bottomRightPosition, bottomLeftPosition]),
      point.calculateDistanceToLine([bottomLeftPosition, topLeftPosition]),
    );
  }

  calculateClosestReferencePosition(
    point: Vec2,
    renderOptions: RenderOptions,
  ): ClosestReferencePosition {
    const entries = Object.entries(
      this.getSelectionReferencePositions(renderOptions),
    ) as Array<[ImageReferenceName, Vec2]>;
    return entries.reduce(
      (acc, [key, position]) => {
        const offset = Vec2.diff(position, point);
        const distance = offset.length();
        if (distance < acc.distance) {
          return {
            distance,
            ref: {
              name: key,
              offset: Scale.canvasToModel(offset, renderOptions),
            },
          };
        } else {
          return acc;
        }
      },
      {
        ref: null,
        distance: Number.POSITIVE_INFINITY,
      } as ClosestReferencePosition,
    );
  }

  isPointInsidePolygon(point: Vec2, renderOptions: RenderOptions): boolean {
    const referencePositions =
      this.getSelectionReferencePositions(renderOptions);

    return point.isInsidePolygon([
      referencePositions.topLeftPosition,
      referencePositions.topRightPosition,
      referencePositions.bottomRightPosition,
      referencePositions.bottomLeftPosition,
    ]);
  }
}
