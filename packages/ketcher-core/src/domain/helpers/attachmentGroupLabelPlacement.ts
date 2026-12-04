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

import { Bond } from 'domain/entities/bond';
import { Box2Abs } from 'domain/entities/box2Abs';
import type { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';

export const AG_LABEL_OFFSET_FACTOR = 0.48;
/** Charge text size relative to `fontszsubInPx` (smaller than atom charge). */
export const AG_CHARGE_FONT_SCALE = 0.6;
/** Radical bullet/cap size relative to `lineWidth`. */
export const AG_RADICAL_SCALE = 0.6;
export const AG_MARKER_VIEWBOX_SIZE = 41;
export const AG_MARKER_OUTER_RADIUS_UNITS = 20.5;

/** Screen-top / priority order for unoccupied free-quadrant selection. */
export const AG_QUADRANT_PRIORITY = ['top', 'bottom', 'left', 'right'] as const;

export type AttachmentGroupQuadrant = (typeof AG_QUADRANT_PRIORITY)[number];

export type AttachmentGroupLabelOffsets = {
  charge: Vec2;
  radical: Vec2;
};

export function getAttachmentGroupMarkerOuterRadius(
  atomSelectionPlateRadius: number,
): number {
  return (
    AG_MARKER_OUTER_RADIUS_UNITS *
    ((atomSelectionPlateRadius * 2) / AG_MARKER_VIEWBOX_SIZE)
  );
}

export function getAttachmentGroupLabelOffset(
  markerOuterRadius: number,
): number {
  return AG_LABEL_OFFSET_FACTOR * markerOuterRadius;
}

/**
 * Offsets from the AG center for charge (right of "along") and radical (left).
 * `along` points from the center toward the label side (haptic bond direction
 * or the chosen quadrant outward). Screen-up is negative Y.
 */
export function getLabelOffsetsAlongDirection(
  along: Vec2,
  offset: number,
): AttachmentGroupLabelOffsets {
  const unit = along.length() < 1e-8 ? new Vec2(0, -1) : along.normalized();
  // 90° CCW of along: for screen-up (0,-1) this is screen-right (1,0).
  const right = new Vec2(-unit.y, unit.x);
  const alongOffset = unit.scaled(offset);
  return {
    charge: alongOffset.add(right.scaled(offset)),
    radical: alongOffset.add(right.scaled(-offset)),
  };
}

export function findFirstHapticBondIdForAttachmentGroup(
  struct: Struct,
  attachmentGroupId: number,
): number | null {
  return struct.bonds.find(
    (_bondId, bond) =>
      bond.type === Bond.PATTERN.TYPE.HAPTIC &&
      (bond.begin === attachmentGroupId || bond.end === attachmentGroupId),
  );
}

export function getOccupiedLabelAlongDirection(
  struct: Struct,
  attachmentGroupId: number,
): Vec2 | null {
  const bondId = findFirstHapticBondIdForAttachmentGroup(
    struct,
    attachmentGroupId,
  );
  if (bondId === null) {
    return null;
  }

  const bond = struct.bonds.get(bondId);
  const attachmentGroup = struct.attachmentGroups.get(attachmentGroupId);
  if (!bond || !attachmentGroup) {
    return null;
  }

  const otherEndpointId =
    bond.begin === attachmentGroupId ? bond.end : bond.begin;
  const otherEndpoint = struct.getBondEndpoint(otherEndpointId);
  if (!otherEndpoint) {
    return null;
  }

  return Vec2.diff(otherEndpoint.pp, attachmentGroup.pp);
}

const QUADRANT_OUTWARD: Record<AttachmentGroupQuadrant, Vec2> = {
  // Negative Y is toward the top of the SVG canvas.
  top: new Vec2(0, -1),
  bottom: new Vec2(0, 1),
  left: new Vec2(-1, 0),
  right: new Vec2(1, 0),
};

export function getQuadrantOutwardDirection(
  quadrant: AttachmentGroupQuadrant,
): Vec2 {
  return QUADRANT_OUTWARD[quadrant];
}

/** Snap a continuous direction to the nearest axis-aligned quadrant outward. */
export function snapDirectionToQuadrant(along: Vec2): AttachmentGroupQuadrant {
  if (along.length() < 1e-8) {
    return 'top';
  }
  const unit = along.normalized();
  let best: AttachmentGroupQuadrant = 'top';
  let bestDot = -Infinity;
  for (const quadrant of AG_QUADRANT_PRIORITY) {
    const dot = Vec2.dot(unit, QUADRANT_OUTWARD[quadrant]);
    if (dot > bestDot) {
      bestDot = dot;
      best = quadrant;
    }
  }
  return best;
}

export function getOccupiedLabelOffsets(
  struct: Struct,
  attachmentGroupId: number,
  offset: number,
): AttachmentGroupLabelOffsets | null {
  const along = getOccupiedLabelAlongDirection(struct, attachmentGroupId);
  if (!along) {
    return null;
  }
  // Prototype: snap to one of four quadrants instead of continuous rotation.
  const snapped = getQuadrantOutwardDirection(snapDirectionToQuadrant(along));
  return getLabelOffsetsAlongDirection(snapped, offset);
}

function getQuadrantProbeBox(
  center: Vec2,
  quadrant: AttachmentGroupQuadrant,
  probeRadius: number,
): Box2Abs {
  switch (quadrant) {
    case 'top':
      return new Box2Abs(
        center.x - probeRadius,
        center.y - probeRadius,
        center.x + probeRadius,
        center.y,
      );
    case 'bottom':
      return new Box2Abs(
        center.x - probeRadius,
        center.y,
        center.x + probeRadius,
        center.y + probeRadius,
      );
    case 'left':
      return new Box2Abs(
        center.x - probeRadius,
        center.y - probeRadius,
        center.x,
        center.y + probeRadius,
      );
    case 'right':
      return new Box2Abs(
        center.x,
        center.y - probeRadius,
        center.x + probeRadius,
        center.y + probeRadius,
      );
  }
}

function bondIntersectsQuadrant(
  struct: Struct,
  bond: { begin: number; end: number },
  probe: Box2Abs,
): boolean {
  const begin = struct.getBondEndpoint(bond.begin)?.pp;
  const end = struct.getBondEndpoint(bond.end)?.pp;
  if (!begin || !end) {
    return false;
  }
  if (probe.contains(begin) || probe.contains(end)) {
    return true;
  }

  const topLeft = probe.p0;
  const topRight = new Vec2(probe.p1.x, probe.p0.y);
  const bottomRight = probe.p1;
  const bottomLeft = new Vec2(probe.p0.x, probe.p1.y);

  return (
    Box2Abs.segmentIntersection(begin, end, topLeft, topRight) ||
    Box2Abs.segmentIntersection(begin, end, topRight, bottomRight) ||
    Box2Abs.segmentIntersection(begin, end, bottomRight, bottomLeft) ||
    Box2Abs.segmentIntersection(begin, end, bottomLeft, topLeft)
  );
}

export function isAttachmentGroupQuadrantFree(
  struct: Struct,
  attachmentGroupId: number,
  quadrant: AttachmentGroupQuadrant,
  probeRadius: number,
): boolean {
  const attachmentGroup = struct.attachmentGroups.get(attachmentGroupId);
  if (!attachmentGroup) {
    return false;
  }

  const probe = getQuadrantProbeBox(attachmentGroup.pp, quadrant, probeRadius);
  const memberAtomIds = new Set(attachmentGroup.atomIds);

  let atomBlocks = false;
  struct.atoms.forEach((atom, atomId) => {
    if (atomBlocks || memberAtomIds.has(atomId)) {
      return;
    }
    if (probe.contains(atom.pp)) {
      atomBlocks = true;
    }
  });
  if (atomBlocks) {
    return false;
  }

  return !struct.bonds.some((bond) => {
    // Skip haptic bonds that terminate on this AG — they are not present when unoccupied,
    // and when occupied we do not use this helper.
    if (
      bond.type === Bond.PATTERN.TYPE.HAPTIC &&
      (bond.begin === attachmentGroupId || bond.end === attachmentGroupId)
    ) {
      return false;
    }
    return bondIntersectsQuadrant(struct, bond, probe);
  });
}

export function selectFreeAttachmentGroupQuadrant(
  struct: Struct,
  attachmentGroupId: number,
  probeRadius: number,
): AttachmentGroupQuadrant {
  for (const quadrant of AG_QUADRANT_PRIORITY) {
    if (
      isAttachmentGroupQuadrantFree(
        struct,
        attachmentGroupId,
        quadrant,
        probeRadius,
      )
    ) {
      return quadrant;
    }
  }
  return 'top';
}

export function getUnoccupiedLabelOffsets(
  struct: Struct,
  attachmentGroupId: number,
  offset: number,
  probeRadius: number,
): AttachmentGroupLabelOffsets {
  const quadrant = selectFreeAttachmentGroupQuadrant(
    struct,
    attachmentGroupId,
    probeRadius,
  );
  return getLabelOffsetsAlongDirection(
    getQuadrantOutwardDirection(quadrant),
    offset,
  );
}
