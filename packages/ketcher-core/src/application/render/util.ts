/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import type { RaphaelAxisAlignedBoundingBox, RaphaelPaper } from 'raphael';
import { Atom } from 'domain/entities/atom';
import type { Bond } from 'domain/entities/bond';
import { Box2Abs } from 'domain/entities/box2Abs';
import type { HalfBond } from 'domain/entities/halfBond';
import { Vec2 } from 'domain/entities/vec2';
import { assert } from 'utilities';
import { LayerMap } from './restruct/generalEnumTypes';
import type ReStruct from './restruct/restruct';
import type Visel from './restruct/visel';
import type { RelativeBox, RenderOptions } from './render.types';
import { UsageInMacromolecule } from './render.constants';

function relativeBox(box: RaphaelAxisAlignedBoundingBox): RelativeBox {
  return {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
  };
}

/**
Finds intersection of a ray and a box and
Returns the shift magnitude to avoid it
*/
function shiftRayBox(p: Vec2, d: Vec2, bb: Box2Abs) {
  assert(!!p);
  assert(!!d);
  assert(!!bb);

  // four corner points of the box
  const b = [
    bb.p0,
    new Vec2(bb.p1.x, bb.p0.y),
    bb.p1,
    new Vec2(bb.p0.x, bb.p1.y),
  ];

  const r = b.map((v) => v.sub(p)); // b relative to p

  d = d.normalized();

  const rc = r.map((v) => Vec2.cross(v, d)); // cross prods
  const rd = r.map((v) => Vec2.dot(v, d)); // dot prods

  // find foremost points on the right and on the left of the ray
  let pid = -1;
  let nid = -1;

  for (let i = 0; i < 4; ++i) {
    if (rc[i] > 0) {
      if (pid < 0 || rd[pid] < rd[i]) pid = i;
    } else if (nid < 0 || rd[nid] < rd[i]) {
      nid = i;
    }
  }

  if (nid < 0 || pid < 0) {
    // no intersection, no shift
    return 0;
  }

  // check the order
  const id0 = rd[pid] > rd[nid] ? nid : pid;
  const id1 = rd[pid] > rd[nid] ? pid : nid;

  // simple proportion to calculate the shift

  return (
    rd[id0] +
    (Math.abs(rc[id0]) * (rd[id1] - rd[id0])) /
      (Math.abs(rc[id0]) + Math.abs(rc[id1]))
  );
}
function calcCoordinates(aPoint: Vec2, bPoint: Vec2, lengthHyp: number) {
  const object: {
    pos1: null | { x: number; y: number };
    pos2: null | { x: number; y: number };
  } = { pos1: null, pos2: null };
  const oPos2 = { x: bPoint.x - aPoint.x, y: bPoint.y - aPoint.y };
  const c =
    (lengthHyp ** 2 - oPos2.x * oPos2.x - oPos2.y * oPos2.y - lengthHyp ** 2) /
    -2;
  const a = oPos2.x * oPos2.x + oPos2.y * oPos2.y;
  if (oPos2.x === 0) {
    object.pos1 = { x: 0, y: 0 };
    object.pos2 = { x: 0, y: 0 };
    object.pos1.y = c / oPos2.y;
    object.pos2.y = c / oPos2.y;
    object.pos1.x = -Math.sqrt(lengthHyp ** 2 - c ** 2 / oPos2.y ** 2);
    object.pos2.x = Math.sqrt(lengthHyp ** 2 - c ** 2 / oPos2.y ** 2);
  } else {
    const b = -2 * oPos2.y * c;
    const constantTerm = c * c - lengthHyp * lengthHyp * oPos2.x * oPos2.x;
    const D = b * b - 4 * a * constantTerm;
    if (D > 0) {
      object.pos1 = { x: 0, y: 0 };
      object.pos2 = { x: 0, y: 0 };
      object.pos1.y = (-b + Math.sqrt(D)) / (2 * a);
      object.pos2.y = (-b - Math.sqrt(D)) / (2 * a);
      object.pos1.x = (c - object.pos1.y * oPos2.y) / oPos2.x;
      object.pos2.x = (c - object.pos2.y * oPos2.y) / oPos2.x;
    }
  }
  if (object.pos1 !== null) {
    object.pos1.x += aPoint.x;
    object.pos1.y += aPoint.y;
  }
  if (object.pos2 !== null) {
    object.pos2.x += aPoint.x;
    object.pos2.y += aPoint.y;
  }
  return object;
}

function getCIPValuePath({
  paper,
  cipLabelPosition,
  atomOrBond,
  options,
}: {
  paper: RaphaelPaper;
  cipLabelPosition: Vec2;
  atomOrBond: Atom | Bond;
  options: RenderOptions;
}) {
  const text = paper
    .text(cipLabelPosition.x, cipLabelPosition.y, `(${atomOrBond.cip})`)
    .attr({
      font: options.font,
      'font-size': options.fontszInPx,
    });
  const box = text.getBBox();
  const path = paper.set();
  const rect = paper
    .rect(box.x - 1, box.y - 1, box.width + 2, box.height + 2, 3, 3)
    .attr({ fill: '#fff', stroke: '#fff' });
  path.push(rect.toFront(), text.toFront());

  return {
    path,
    text,
    rectangle: rect,
  };
}

/**
 * Converts a box drawn on the paper (before the scroll offset is applied)
 * to model units, so hit-tests can compare it with a model-space pointer.
 */
function canvasBoxToModel(
  box: RaphaelAxisAlignedBoundingBox,
  options: Pick<RenderOptions, 'microModeScale'>,
): Box2Abs {
  const scale = 1 / options.microModeScale;
  return new Box2Abs(
    new Vec2(box.x, box.y).scaled(scale),
    new Vec2(box.x + box.width, box.y + box.height).scaled(scale),
  );
}

/**
 * Adds a stereo label's drag offset (model units, times `scale`) to its
 * default position; returns the position unchanged when there is no offset.
 */
function addLabelOffset(point: Vec2, offset: Vec2 | undefined, scale = 1) {
  return offset ? point.add(offset.scaled(scale)) : point;
}

/** Marks a CIP label and its owner for E2E tests, as bonds and atoms are. */
function setCipLabelTestIds(
  text: { node?: Element | null },
  ownerAttribute: 'data-atom-id' | 'data-bond-id',
  ownerId: number,
) {
  text.node?.setAttribute('data-testid', 'cip-label');
  text.node?.setAttribute(ownerAttribute, String(ownerId));
}

function drawCIPLabel({
  atomOrBond,
  position,
  restruct,
  visel,
}: {
  atomOrBond: Bond | Atom;
  position: Vec2;
  restruct: ReStruct;
  visel: Visel;
}) {
  const { options, paper } = restruct.render;
  const path = paper.set();

  const cipLabelPosition = position.scaled(options.microModeScale);
  const cipValuePath = getCIPValuePath({
    paper,
    cipLabelPosition,
    atomOrBond,
    options,
  });

  if (atomOrBond instanceof Atom) {
    const box = relativeBox(cipValuePath.path.getBBox());

    cipValuePath.path.translateAbs(0.5 * box.width, -0.5 * box.height);
  }

  path.push(cipValuePath.path.toFront());
  // Read before addReObjectPath shifts the path by the scroll offset.
  const box = canvasBoxToModel(path.getBBox(), options);

  restruct.addReObjectPath(
    LayerMap.additionalInfo,
    visel,
    path,
    undefined,
    true,
  );

  return { ...cipValuePath, box };
}

function updateHalfBondCoordinates(
  hb1: HalfBond,
  hb2: HalfBond,
  xShift: number,
): [HalfBond, HalfBond] {
  if (hb1.p.y !== hb2.p.y) return [hb1, hb2];
  if (hb1.p.x < hb2.p.x && hb1.p.y === hb2.p.y) {
    hb1.p.x = hb1.p.x + xShift;
  } else if (hb1.p.x > hb2.p.x) {
    hb1.p.x = hb1.p.x - xShift;
  }

  return [hb1, hb2];
}

function escapeHtml(string_) {
  return string_.replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/**
`Settings.font`/`RenderOptions.font` carry a full CSS font shorthand (e.g.
'30px Arial', the value the Settings panel's font picker stores), used as-is
wherever the `font` shorthand attribute is set. Call sites that set
`font-family` separately from `font-size` (micro mode's superatom label,
macro mode's atom label) need just the family name, extracted here.
*/
function getFontFamily(font: string | undefined): string {
  if (!font) {
    return 'Arial';
  }
  return font.substr(font.indexOf(' ') + 1, font.length);
}

function useLabelStyles(
  isAttachmentPointSelected: boolean,
  isAttachmentPointUsed: boolean,
  usageInMacromolecule: UsageInMacromolecule,
): {
  color: string;
  fill: string;
  stroke: string;
} {
  let color = '#585858';
  let fill = '#FFF';
  let stroke = '#7C7C7F';

  switch (usageInMacromolecule) {
    case UsageInMacromolecule.MonomerPreview: {
      stroke = 'none';
      if (isAttachmentPointUsed) {
        fill = '#E1E5EA';
        color = '#B4B9D6';
      }
      break;
    }
    case UsageInMacromolecule.MonomerConnectionsModal:
    case UsageInMacromolecule.InsertionConnectionsModal: {
      if (isAttachmentPointSelected) {
        fill = '#167782';
        color = '#FFF';
      } else if (isAttachmentPointUsed) {
        fill = '#E1E5EA';
        color = '#B4B9D6';
        stroke = '#B4B9D6';
      }
      break;
    }
    case UsageInMacromolecule.BondPreview: {
      if (isAttachmentPointSelected) {
        fill = '#CDF1FC';
      } else if (isAttachmentPointUsed) {
        fill = '#E1E5EA';
        color = '#B4B9D6';
      }
      stroke = 'none';
      break;
    }
    default: {
      break;
    }
  }

  return { color, fill, stroke };
}

const util = {
  relBox: relativeBox,
  shiftRayBox,
  canvasBoxToModel,
  addLabelOffset,
  calcCoordinates,
  drawCIPLabel,
  setCipLabelTestIds,
  updateHalfBondCoordinates,
  escapeHtml,
  useLabelStyles,
  getFontFamily,
};

export default util;
