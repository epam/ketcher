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
import type { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';

export const AG_LABEL_OFFSET_FACTOR = 0.48;
/** Charge text size relative to `fontszsubInPx` (smaller than atom charge). */
export const AG_CHARGE_FONT_SCALE = 0.6;
/** Radical bullet/cap size relative to `lineWidth`. */
export const AG_RADICAL_SCALE = 0.6;
export const AG_MARKER_VIEWBOX_SIZE = 41;
export const AG_MARKER_OUTER_RADIUS_UNITS = 20.5;
/**
 * Unoccupied free-probe radius as a multiple of the marker outer radius.
 * Covers the marker plus top label anchors, with margin for bond stroke width.
 */
export const AG_CENTER_PROBE_RADIUS_FACTOR = 1.5;

/** Screen-top / priority order for unoccupied quadrant selection. */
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
  const snapped = getQuadrantOutwardDirection(snapDirectionToQuadrant(along));
  return getLabelOffsetsAlongDirection(snapped, offset);
}

function distancePointToSegment(point: Vec2, begin: Vec2, end: Vec2): number {
  const span = Vec2.diff(end, begin);
  const lengthSq = span.length() * span.length();
  if (lengthSq < 1e-16) {
    return Vec2.dist(point, begin);
  }
  const t = Math.max(
    0,
    Math.min(1, Vec2.dot(Vec2.diff(point, begin), span) / lengthSq),
  );
  return Vec2.dist(point, begin.add(span.scaled(t)));
}

/** Marker outer radius implied by a label offset (`offset = factor × radius`). */
function getMarkerOuterRadiusFromLabelOffset(labelOffset: number): number {
  return labelOffset / AG_LABEL_OFFSET_FACTOR;
}

function getAttachmentGroupCenterProbeRadius(labelOffset: number): number {
  return (
    AG_CENTER_PROBE_RADIUS_FACTOR *
    getMarkerOuterRadiusFromLabelOffset(labelOffset)
  );
}

/**
 * True when the center probe (1.5× marker radius) is free of member bonds and
 * non-member atoms. Member atoms are ignored — they define the ligand, not
 * obstacles inside the mark. Covers marker + top label anchors.
 */
function isAttachmentGroupCenterProbeFree(
  struct: Struct,
  attachmentGroupCenter: Vec2,
  memberAtomIds: ReadonlySet<number>,
  probeRadius: number,
): boolean {
  let blocked = false;

  struct.bonds.forEach((bond) => {
    if (blocked) {
      return;
    }
    if (
      !memberAtomIds.has(bond.begin) ||
      !memberAtomIds.has(bond.end) ||
      bond.type === Bond.PATTERN.TYPE.HAPTIC
    ) {
      return;
    }
    const begin = struct.getBondEndpoint(bond.begin)?.pp;
    const end = struct.getBondEndpoint(bond.end)?.pp;
    if (!begin || !end) {
      return;
    }
    if (
      distancePointToSegment(attachmentGroupCenter, begin, end) < probeRadius
    ) {
      blocked = true;
    }
  });
  if (blocked) {
    return false;
  }

  struct.atoms.forEach((atom, atomId) => {
    if (blocked || memberAtomIds.has(atomId)) {
      return;
    }
    if (Vec2.dist(atom.pp, attachmentGroupCenter) < probeRadius) {
      blocked = true;
    }
  });

  return !blocked;
}

/** Member-bond centerlines used for unoccupied label clearance. */
function getAttachmentGroupBondClearanceSegments(
  struct: Struct,
  memberAtomIds: ReadonlySet<number>,
): Array<{ begin: Vec2; end: Vec2 }> {
  const segments: Array<{ begin: Vec2; end: Vec2 }> = [];

  struct.bonds.forEach((bond) => {
    // Only this AG’s member bonds shape the V; other fragments are ignored.
    if (
      !memberAtomIds.has(bond.begin) ||
      !memberAtomIds.has(bond.end) ||
      bond.type === Bond.PATTERN.TYPE.HAPTIC
    ) {
      return;
    }
    const begin = struct.getBondEndpoint(bond.begin)?.pp;
    const end = struct.getBondEndpoint(bond.end)?.pp;
    if (!begin || !end) {
      return;
    }
    segments.push({ begin, end });
  });

  return segments;
}

function getQuadrantLabelClearance(
  center: Vec2,
  quadrant: AttachmentGroupQuadrant,
  offset: number,
  segments: Array<{ begin: Vec2; end: Vec2 }>,
): number {
  const { charge, radical } = getLabelOffsetsAlongDirection(
    getQuadrantOutwardDirection(quadrant),
    offset,
  );
  let minDistance = Infinity;
  for (const labelOffset of [charge, radical]) {
    const point = center.add(labelOffset);
    for (const segment of segments) {
      minDistance = Math.min(
        minDistance,
        distancePointToSegment(point, segment.begin, segment.end),
      );
    }
  }
  return minDistance;
}

/**
 * Prefer screen-top when the center probe is free (bonds stay outside
 * 1.5× marker radius). Otherwise pick the quadrant whose charge/radical
 * anchors sit farthest from member-bond centerlines (tie-break: screen-top
 * priority).
 */
export function selectUnoccupiedAttachmentGroupQuadrant(
  struct: Struct,
  attachmentGroupId: number,
  offset: number = AG_LABEL_OFFSET_FACTOR,
): AttachmentGroupQuadrant {
  const attachmentGroup = struct.attachmentGroups.get(attachmentGroupId);
  if (!attachmentGroup) {
    return 'top';
  }

  const memberAtomIds = new Set(attachmentGroup.atomIds);
  const probeRadius = getAttachmentGroupCenterProbeRadius(offset);
  if (
    isAttachmentGroupCenterProbeFree(
      struct,
      attachmentGroup.pp,
      memberAtomIds,
      probeRadius,
    )
  ) {
    return 'top';
  }

  const segments = getAttachmentGroupBondClearanceSegments(
    struct,
    memberAtomIds,
  );
  if (segments.length === 0) {
    return 'top';
  }

  let best: AttachmentGroupQuadrant = 'top';
  let bestClearance = -Infinity;
  for (const quadrant of AG_QUADRANT_PRIORITY) {
    const clearance = getQuadrantLabelClearance(
      attachmentGroup.pp,
      quadrant,
      offset,
      segments,
    );
    if (clearance > bestClearance) {
      bestClearance = clearance;
      best = quadrant;
    }
  }
  return best;
}

export function getUnoccupiedLabelOffsets(
  struct: Struct,
  attachmentGroupId: number,
  offset: number,
): AttachmentGroupLabelOffsets {
  const quadrant = selectUnoccupiedAttachmentGroupQuadrant(
    struct,
    attachmentGroupId,
    offset,
  );
  return getLabelOffsetsAlongDirection(
    getQuadrantOutwardDirection(quadrant),
    offset,
  );
}
