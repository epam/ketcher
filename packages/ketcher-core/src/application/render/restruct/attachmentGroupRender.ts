import type { AttachmentGroup } from 'domain/entities/attachmentGroup';
import { Vec2 } from 'domain/entities/vec2';
import type { Struct } from 'domain/entities/struct';
import {
  AG_CHARGE_FONT_SCALE,
  AG_MARKER_VIEWBOX_SIZE,
  getAttachmentGroupLabelOffset,
  getAttachmentGroupMarkerOuterRadius,
  getOccupiedLabelOffsets,
  getUnoccupiedLabelOffsets,
  Scale,
} from 'domain/helpers';
import { LayerMap } from './generalEnumTypes';
import type { Render } from '../raphaelRender';
import type Visel from './visel';
import type { Element as RaphaelElement, RaphaelSet } from 'raphael';
import draw from '../draw';
import { uniteHoverPaths } from './hoverPath';

const ATTACHMENT_GROUP_MARKER_VIEWBOX_SIZE = AG_MARKER_VIEWBOX_SIZE;
const ATTACHMENT_GROUP_MARKER_COLOR = '#000000';
const ATTACHMENT_GROUP_MARKER_HOVER_COLOR = '#0097A8';
const ATTACHMENT_GROUP_MARKER_HOVER_FILL = '#0097A8';
const ATTACHMENT_GROUP_MARKER_HOVER_FILL_OPACITY = 0.15;

export interface AttachmentGroupHoverHost {
  a: AttachmentGroup;
  visel: Visel;
}

export type AttachmentGroupMarkerState =
  | 'default'
  | 'selected'
  | 'hovered'
  | 'connectedSelected'
  | 'connectedHovered';

function getMarkerScale(render: Render, viewBoxSize: number) {
  return (render.options.atomSelectionPlateRadius * 2) / viewBoxSize;
}

function isHoverMarkerState(state: AttachmentGroupMarkerState) {
  return state === 'hovered' || state === 'connectedHovered';
}

function resolveMarkerBackgroundAttrs(
  state: AttachmentGroupMarkerState,
  backgroundColor: string,
): { fill: string; 'fill-opacity'?: number } {
  if (isHoverMarkerState(state)) {
    return {
      fill: ATTACHMENT_GROUP_MARKER_HOVER_FILL,
      'fill-opacity': ATTACHMENT_GROUP_MARKER_HOVER_FILL_OPACITY,
    };
  }
  return { fill: backgroundColor };
}

function drawDefaultMarker(
  render: Render,
  center: Vec2,
  backgroundAttrs: { fill: string; 'fill-opacity'?: number },
): RaphaelSet {
  const scale = getMarkerScale(render, ATTACHMENT_GROUP_MARKER_VIEWBOX_SIZE);
  const backgroundRadius = 20.5 * scale;
  const innerRadius = 6.5 * scale;
  const innerArm = 3.5 * scale;
  const outerArm = 11.5 * scale;
  const strokeWidth = 1.4 * scale;
  const marker = render.paper.set();
  const background = render.paper
    .circle(center.x, center.y, backgroundRadius)
    .attr({
      ...backgroundAttrs,
      stroke: 'none',
      cursor: 'default',
    });
  const cross = render.paper
    .path(
      [
        `M${center.x - outerArm},${center.y}`,
        `H${center.x - innerArm}`,
        `M${center.x + innerArm},${center.y}`,
        `H${center.x + outerArm}`,
        `M${center.x},${center.y - outerArm}`,
        `V${center.y - innerArm}`,
        `M${center.x},${center.y + innerArm}`,
        `V${center.y + outerArm}`,
      ].join(' '),
    )
    .attr({
      fill: 'none',
      stroke: ATTACHMENT_GROUP_MARKER_COLOR,
      'stroke-width': strokeWidth,
      'stroke-linecap': 'round',
      cursor: 'default',
    });
  const circle = render.paper.circle(center.x, center.y, innerRadius).attr({
    fill: 'none',
    stroke: ATTACHMENT_GROUP_MARKER_COLOR,
    'stroke-width': strokeWidth,
    cursor: 'default',
  });

  marker.push(background, cross, circle);
  return marker;
}

function drawConnectedMarker(
  render: Render,
  center: Vec2,
  backgroundAttrs: { fill: string; 'fill-opacity'?: number },
  shouldDrawOutline: boolean,
): RaphaelSet {
  const scale = getMarkerScale(render, ATTACHMENT_GROUP_MARKER_VIEWBOX_SIZE);
  const innerRadius = 6.5 * scale;
  const outerRadius = 20.5 * scale;
  const strokeWidth = 2 * scale;
  const marker = render.paper.set();
  const outerCircle = render.paper
    .circle(center.x, center.y, outerRadius)
    .attr({
      ...backgroundAttrs,
      stroke: shouldDrawOutline ? ATTACHMENT_GROUP_MARKER_HOVER_COLOR : 'none',
      'stroke-width': strokeWidth,
      cursor: 'default',
    });
  const innerCircle = render.paper
    .circle(center.x, center.y, innerRadius)
    .attr({
      fill: 'none',
      stroke: ATTACHMENT_GROUP_MARKER_HOVER_COLOR,
      'stroke-width': strokeWidth,
      cursor: 'default',
    });
  const innerCross = render.paper
    .path(
      [
        `M${center.x - innerRadius},${center.y}`,
        `H${center.x + innerRadius}`,
        `M${center.x},${center.y - innerRadius}`,
        `V${center.y + innerRadius}`,
      ].join(' '),
    )
    .attr({
      fill: 'none',
      stroke: ATTACHMENT_GROUP_MARKER_HOVER_COLOR,
      'stroke-width': strokeWidth,
      'stroke-linecap': 'round',
      cursor: 'default',
    });

  marker.push(outerCircle, innerCircle, innerCross);
  return marker;
}

function drawHighlightedMarker(
  render: Render,
  center: Vec2,
  backgroundAttrs: { fill: string; 'fill-opacity'?: number },
  shouldDrawOutline: boolean,
): RaphaelSet {
  const scale = getMarkerScale(render, ATTACHMENT_GROUP_MARKER_VIEWBOX_SIZE);
  const outerRadius = 20.5 * scale;
  const innerRadius = 6.5 * scale;
  const innerArm = 3.5 * scale;
  const outerArm = 11.5 * scale;
  const outlineStrokeWidth = 2 * scale;
  const glyphStrokeWidth = 1.4 * scale;
  const marker = render.paper.set();
  const background = render.paper.circle(center.x, center.y, outerRadius).attr({
    ...backgroundAttrs,
    stroke: shouldDrawOutline ? ATTACHMENT_GROUP_MARKER_HOVER_COLOR : 'none',
    'stroke-width': outlineStrokeWidth,
    cursor: 'default',
  });
  const cross = render.paper
    .path(
      [
        `M${center.x - outerArm},${center.y}`,
        `H${center.x - innerArm}`,
        `M${center.x + innerArm},${center.y}`,
        `H${center.x + outerArm}`,
        `M${center.x},${center.y - outerArm}`,
        `V${center.y - innerArm}`,
        `M${center.x},${center.y + innerArm}`,
        `V${center.y + outerArm}`,
      ].join(' '),
    )
    .attr({
      fill: 'none',
      stroke: ATTACHMENT_GROUP_MARKER_HOVER_COLOR,
      'stroke-width': glyphStrokeWidth,
      'stroke-linecap': 'round',
      cursor: 'default',
    });
  const circle = render.paper.circle(center.x, center.y, innerRadius).attr({
    fill: 'none',
    stroke: ATTACHMENT_GROUP_MARKER_HOVER_COLOR,
    'stroke-width': glyphStrokeWidth,
    cursor: 'default',
  });

  marker.push(background, cross, circle);
  return marker;
}

export function drawAttachmentGroupMarker(
  render: Render,
  position: Vec2,
  state: AttachmentGroupMarkerState,
  backgroundColor = '#FFFFFF',
): RaphaelSet {
  const center = Scale.modelToCanvas(position, render.options);
  const backgroundAttrs = resolveMarkerBackgroundAttrs(state, backgroundColor);
  let marker: RaphaelSet;
  if (state === 'connectedSelected' || state === 'connectedHovered') {
    marker = drawConnectedMarker(
      render,
      center,
      backgroundAttrs,
      state === 'connectedHovered',
    );
  } else if (state === 'selected' || state === 'hovered') {
    marker = drawHighlightedMarker(
      render,
      center,
      backgroundAttrs,
      state === 'hovered',
    );
  } else {
    marker = drawDefaultMarker(render, center, backgroundAttrs);
  }

  marker.forEach((element) => {
    element.node?.setAttribute('data-attachment-group-marker-state', state);
  });

  return marker;
}

function drawGroupAtomsHover(
  host: AttachmentGroupHoverHost,
  render: Render,
  shouldDrawOutline: boolean,
) {
  const hoversToCombine: Array<RaphaelElement | null | undefined> = [];
  const atomIds = new Set(host.a.atomIds);

  host.a.atomIds.forEach((atomId) => {
    const atom = render.ctab.atoms.get(atomId);
    const atomPlate = atom?.makeHoverPlate(render, false);

    if (atomPlate) {
      hoversToCombine.push(atomPlate);
    }
  });

  render.ctab.bonds.forEach((rebond) => {
    if (!atomIds.has(rebond.b.begin) || !atomIds.has(rebond.b.end)) {
      return;
    }

    const bondPlate = rebond.makeHoverPlate(render, false);

    if (bondPlate) {
      hoversToCombine.push(bondPlate);
    }
  });

  const combinedPathData = uniteHoverPaths(hoversToCombine);
  if (!combinedPathData) return null;

  const hoverPath = render.paper.path(combinedPathData).attr({
    ...render.options.hoverStyle,
    fill: 'none',
    stroke: shouldDrawOutline ? render.options.hoverStyle.stroke : 'none',
    cursor: 'default',
  });

  render.ctab.addReObjectPath(LayerMap.hovering, host.visel, hoverPath);
  return hoverPath;
}

export function drawAttachmentGroupHover(
  host: AttachmentGroupHoverHost,
  render: Render,
  shouldDrawOutline: boolean,
  shouldShowMarker: boolean,
  markerState: Extract<
    AttachmentGroupMarkerState,
    'hovered' | 'connectedHovered'
  > = 'hovered',
  markerBackgroundColor = '#FFFFFF',
) {
  const groupAtomsHover = drawGroupAtomsHover(host, render, shouldDrawOutline);
  if (!shouldShowMarker) {
    return groupAtomsHover;
  }

  const marker = drawAttachmentGroupMarker(
    render,
    host.a.pp,
    markerState,
    markerBackgroundColor,
  );

  marker.forEach((element) => {
    render.ctab.addReObjectPath(LayerMap.data, host.visel, element);
  });
  return groupAtomsHover ?? marker;
}

function formatAttachmentGroupChargeText(charge: number): string {
  const absCharge = Math.abs(charge);
  let text = absCharge !== 1 ? absCharge.toString() : '';
  text += charge < 0 ? '\u2013' : '+';
  return text;
}

function drawAttachmentGroupRadical(
  render: Render,
  position: Vec2,
  radical: number,
): RaphaelSet | null {
  const paper = render.paper;
  const options = render.options;
  const path = paper.set();
  const hshift = 1.6 * options.lineWidth;

  switch (radical) {
    case 1: {
      path.push(
        draw.radicalBullet(paper, position.add(new Vec2(-hshift, 0)), options),
        draw.radicalBullet(paper, position.add(new Vec2(hshift, 0)), options),
      );
      path.attr('fill', '#000');
      break;
    }
    case 2: {
      path.push(draw.radicalBullet(paper, position, options));
      path.attr('fill', '#000');
      break;
    }
    case 3: {
      path.push(
        draw.radicalCap(paper, position.add(new Vec2(-hshift, 0)), options),
        draw.radicalCap(paper, position.add(new Vec2(hshift, 0)), options),
      );
      path.attr('stroke', '#000');
      break;
    }
    default:
      return null;
  }

  return path;
}

export function drawAttachmentGroupChargeAndRadical(
  render: Render,
  struct: Struct,
  attachmentGroupId: number,
  attachmentGroup: AttachmentGroup,
  visel: Visel,
  isOccupied: boolean,
) {
  const { charge, radical } = attachmentGroup;
  const showCharge = Boolean(charge) && render.options.showCharge;
  const showRadical = radical !== 0;
  if (!showCharge && !showRadical) {
    return;
  }

  const markerOuterRadius = getAttachmentGroupMarkerOuterRadius(
    render.options.atomSelectionPlateRadius,
  );
  const offsetCanvas = getAttachmentGroupLabelOffset(markerOuterRadius);
  const offsetModel = offsetCanvas / render.options.microModeScale;
  const probeRadiusModel = markerOuterRadius / render.options.microModeScale;

  const offsets = isOccupied
    ? getOccupiedLabelOffsets(struct, attachmentGroupId, offsetModel)
    : getUnoccupiedLabelOffsets(
        struct,
        attachmentGroupId,
        offsetModel,
        probeRadiusModel,
      );

  if (!offsets) {
    return;
  }

  const centerCanvas = Scale.modelToCanvas(attachmentGroup.pp, render.options);

  if (showCharge) {
    const chargePosition = centerCanvas.add(
      Scale.modelToCanvas(offsets.charge, render.options),
    );
    const chargePath = render.paper
      .text(
        chargePosition.x,
        chargePosition.y,
        formatAttachmentGroupChargeText(charge),
      )
      .attr({
        font: render.options.font,
        'font-size': render.options.fontszsubInPx * AG_CHARGE_FONT_SCALE,
        fill: '#000',
      });
    chargePath.node?.setAttribute('data-testid', 'attachment-group-charge');
    render.ctab.addReObjectPath(
      LayerMap.data,
      visel,
      chargePath,
      centerCanvas,
      true,
    );
  }

  if (showRadical) {
    const radicalPosition = centerCanvas.add(
      Scale.modelToCanvas(offsets.radical, render.options),
    );
    const radicalPath = drawAttachmentGroupRadical(
      render,
      radicalPosition,
      radical,
    );
    if (radicalPath) {
      radicalPath.forEach((element) => {
        element.node?.setAttribute('data-testid', 'attachment-group-radical');
      });
      render.ctab.addReObjectPath(
        LayerMap.data,
        visel,
        radicalPath,
        centerCanvas,
        true,
      );
    }
  }
}
