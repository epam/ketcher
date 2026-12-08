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

import type { BondEndpoint } from 'domain/entities/bondEndpoint';
import { Bond } from 'domain/entities/bond';
import { FunctionalGroup } from 'domain/entities/functionalGroup';
import type { HalfBond } from 'domain/entities/halfBond';
import type { SGroup } from 'domain/entities/sgroup';
import type { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';
import { LayerMap, StereoColoringType } from './generalEnumTypes';
import { getColorFromStereoLabel } from './reatom';
import { ATOM_BOND_SELECTION_OUTLINE_STYLE } from 'application/render/renderers/constants';

import ReObject from './reobject';
import type ReStruct from './restruct';
import type { Render } from '../raphaelRender';
import { Scale } from 'domain/helpers';
import draw from '../draw';
import utility from '../util';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import type {
  RelativeBox,
  RenderPath,
  RenderOptions,
  RenderOptionStyles,
} from '../render.types';
import { isNumber } from 'lodash';
import Visel from './visel';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { Element, RaphaelPaper, RaphaelSet } from 'raphael';

type FragmentSelectionPreviewOptions = {
  disabled?: boolean;
};

// The drawn selection and hover plate is half as wide as the click hit area.
const DRAWN_PLATE_WIDTH_SCALE = 0.5;
// The drawn plate stops this share of the bond length short of each end, so
// two plates that meet at an unselected atom leave a visible gap.
const DRAWN_PLATE_END_INSET_RATIO = 0.1;

class ReBond extends ReObject {
  static isSelectable() {
    return true;
  }

  private static getAtomPositionForBond(
    struct: Struct,
    atomId: number,
    sgroup?: SGroup,
  ) {
    return sgroup?.isContracted()
      ? sgroup?.getContractedPosition(struct).atomId
      : atomId;
  }

  static bondRecalc(
    bond: ReBond,
    restruct: ReStruct,
    options: RenderOptions,
  ): void {
    const render = restruct.render;
    const sgroup1 = restruct.molecule.getGroupFromAtomId(bond.b.begin);
    const sgroup2 = restruct.molecule.getGroupFromAtomId(bond.b.end);
    const beginAtom = restruct.getBondEndpoint(
      this.getAtomPositionForBond(restruct.molecule, bond.b.begin, sgroup1),
    );
    const endAtom = restruct.getBondEndpoint(
      this.getAtomPositionForBond(restruct.molecule, bond.b.end, sgroup2),
    );

    if (
      !beginAtom ||
      !endAtom ||
      bond.b.hb1 === undefined ||
      bond.b.hb2 === undefined
    ) {
      return;
    }

    let p1: Vec2;
    let p2: Vec2;

    p1 =
      sgroup1 !== sgroup2 && sgroup1?.isContracted()
        ? sgroup1.getContractedPosition(restruct.molecule).position
        : beginAtom.a.pp;

    p2 =
      sgroup1 !== sgroup2 && sgroup2?.isContracted()
        ? sgroup2.getContractedPosition(restruct.molecule).position
        : endAtom.a.pp;

    const hb1 = restruct.molecule.halfBonds.get(bond.b.hb1);
    const hb2 = restruct.molecule.halfBonds.get(bond.b.hb2);

    if (!hb1?.dir || !hb2?.dir) return;

    bond.b.center = Vec2.lc2(p1, 0.5, p2, 0.5);
    bond.b.len = Vec2.dist(
      Scale.modelToCanvas(p1, render.options),
      Scale.modelToCanvas(p2, render.options),
    );

    hb1.p = beginAtom.getShiftedSegmentPosition(
      options,
      hb1.dir,
      p1,
      bond.b.len,
    );
    hb2.p = endAtom.getShiftedSegmentPosition(options, hb2.dir, p2, bond.b.len);

    bond.b.sb = options.lineWidth * 5;

    bond.b.sa = Math.max(bond.b.sb, bond.b.len / 2 - options.lineWidth * 2);

    bond.b.angle = (Math.atan2(hb1.dir.y, hb1.dir.x) * 180) / Math.PI;
  }

  b: Bond;
  doubleBondShift: number;
  // A bond's rendered path is a single Element for most bond types, or a
  // RaphaelSet (paper.set([...])) for aromatic bonds.
  path: RenderPath;
  neihbid1 = -1;
  neihbid2 = -1;
  boldStereo?: boolean;
  rbb?: RelativeBox;
  cip?: {
    // Raphael paths
    path: RaphaelSet;
    text: Element;
    rectangle: Element;
  };

  constructor(bond: Bond) {
    super('bond');
    this.b = bond; // TODO rename b to item
    this.doubleBondShift = 0;
  }
  drawHover(render: Render, shouldDrawOutline = true) {
    const returnValue = this.makeHoverPlate(render, shouldDrawOutline);
    render.ctab.addReObjectPath(LayerMap.hovering, this.visel, returnValue);
    return returnValue;
  }

  getSelectionPoints(render: Render, isHighlight = false) {
    return this.getContourPoints(render, isHighlight, false);
  }

  private getContourPoints(
    render: Render,
    isHighlight: boolean,
    trimEnds: boolean,
  ) {
    // please refer to: ketcher-core/docs/data/hover_selection_1.png
    const bond: Bond = this.b;
    const { ctab: restruct, options } = render;
    const { bondThickness, bondSpacingInPx, stereoBondWidth } = options;
    const regularSelectionThikness = bondSpacingInPx + bondThickness;

    // get half-bond positions, this is where the actual bond
    // image on the screen is drawn, it may be different e.g. if the
    // bond is connected to an atom with a label as opposed
    // to when it is connected to a Carbon atom w/o a label
    // please refer to: ketcher-core/docs/data/hover_selection_2.png
    const halfBondStart =
      bond.hb1 === undefined
        ? undefined
        : restruct.molecule.halfBonds.get(bond.hb1)?.p;
    const halfBondEnd =
      bond.hb2 === undefined
        ? undefined
        : restruct.molecule.halfBonds.get(bond.hb2)?.p;
    if (!halfBondStart || !halfBondEnd) return [];

    const isStereoBond =
      bond.stereo !== Bond.PATTERN.STEREO.NONE &&
      bond.stereo !== Bond.PATTERN.STEREO.CIS_TRANS;

    const highlightPadding = isHighlight ? -1 : 0;
    const stereoPadding = isStereoBond ? 0 : -2;
    const addPadding = trimEnds
      ? -DRAWN_PLATE_END_INSET_RATIO * Vec2.dist(halfBondStart, halfBondEnd)
      : highlightPadding + stereoPadding;

    const widthScale = trimEnds ? DRAWN_PLATE_WIDTH_SCALE : 1;
    const stereoBondStartHeightCoef = 0.5;
    const bondPadding = 0.5;
    const highlightBondPadding = isHighlight ? 0 : 2;
    const addStart =
      widthScale *
      ((isStereoBond
        ? stereoBondWidth * stereoBondStartHeightCoef
        : regularSelectionThikness + bondPadding) +
        highlightBondPadding);
    const stereoBondEndHeightCoef = 1;
    const addEnd =
      widthScale *
      ((isStereoBond
        ? stereoBondWidth +
          (regularSelectionThikness * stereoBondEndHeightCoef) / stereoBondWidth
        : regularSelectionThikness + bondPadding) +
        highlightBondPadding);

    // The rounded end cap reaches 0.75 * its depth beyond the contour point
    // (the Bezier midpoint). Moving the point inwards by that much puts the
    // cap tip on the bond end, so the plate does not cover the atom. On a
    // short bond (e.g. between two wide labels) both caps are made shallower
    // so they fit, leaving 10% of the span between the two contour points.
    const span = Math.max(
      0,
      Vec2.dist(halfBondStart, halfBondEnd) + 2 * addPadding,
    );
    const capScale = trimEnds
      ? Math.min(1, (0.9 * span) / (0.75 * (addEnd + addStart)))
      : 1;
    const depthStart = addEnd * capScale;
    const depthEnd = addStart * capScale;
    const trimStart = trimEnds ? 0.75 * depthStart : 0;
    const trimEnd = trimEnds ? 0.75 * depthEnd : 0;

    // find the points on the line where we will be drawing the curves
    const contourStart = Vec2.getLinePoint(
      halfBondEnd,
      halfBondStart,
      addPadding - trimStart,
    );
    const contourEnd = Vec2.getLinePoint(
      halfBondStart,
      halfBondEnd,
      addPadding - trimEnd,
    );

    const contourPaddedStart = Vec2.getLinePoint(
      contourStart,
      contourEnd,
      depthStart,
    );
    const contourPaddedEnd = Vec2.getLinePoint(
      contourEnd,
      contourStart,
      depthEnd,
    );

    // we need four points for each bezier curve
    // and two for each line that together form the selection contour
    // the padded values are for the curve points and the rest of
    // the values are for drawing the lines
    // please refer to: ketcher-core/docs/data/hover_selection_3.png
    const startPoint = contourStart.add(new Vec2(addEnd, 0));
    const endPoint = contourEnd.add(new Vec2(addStart, 0));
    const padStartPoint = contourPaddedStart.add(new Vec2(addEnd, 0));
    const padEndPoint = contourPaddedEnd.add(new Vec2(addStart, 0));

    const { angle } = bond;

    // rotate the points +/-90 degrees to find the
    // perpendicular points that will be used for actual drawing
    // of selection contour on canvas
    const startTop = startPoint.rotateAroundOrigin(
      angle + 90,
      new Vec2(contourStart.x, contourStart.y),
    );
    const startBottom = startPoint.rotateAroundOrigin(
      angle - 90,
      new Vec2(contourStart.x, contourStart.y),
    );
    const startPadTop = padStartPoint.rotateAroundOrigin(
      angle + 90,
      contourPaddedStart,
    );
    const startPadBottom = padStartPoint.rotateAroundOrigin(
      angle - 90,
      contourPaddedStart,
    );
    const endTop = endPoint.rotateAroundOrigin(angle + 90, contourEnd);
    const endBottom = endPoint.rotateAroundOrigin(angle - 90, contourEnd);
    const endPadTop = padEndPoint.rotateAroundOrigin(
      angle + 90,
      contourPaddedEnd,
    );
    const endPadBottom = padEndPoint.rotateAroundOrigin(
      angle - 90,
      contourPaddedEnd,
    );

    return [
      startPadTop,
      startTop,
      endTop,
      endPadTop,
      endPadBottom,
      endBottom,
      startPadBottom,
      startBottom,
    ];
  }

  getSelectionContour(render: Render, isHighlight: boolean) {
    const { paper } = render;
    const selectionPoints = this.getContourPoints(
      render,
      isHighlight,
      !isHighlight,
    );
    if (selectionPoints.length === 0) return null;
    const [
      startPadTop,
      startTop,
      endTop,
      endPadTop,
      endPadBottom,
      endBottom,
      startPadBottom,
      startBottom,
    ] = selectionPoints;

    // for a visual representation of the points
    // please refer to: ketcher-core/docs/data/hover_selection_exp.png
    const pathString = `
      M ${startTop.x} ${startTop.y}
      L ${endTop.x} ${endTop.y}
      C ${endPadTop.x} ${endPadTop.y}, ${endPadBottom.x} ${endPadBottom.y}, ${endBottom.x} ${endBottom.y}
      L ${startBottom.x} ${startBottom.y}
      C ${startPadBottom.x} ${startPadBottom.y}, ${startPadTop.x} ${startPadTop.y}, ${startTop.x} ${startTop.y}
    `;

    return paper.path(pathString);
  }

  makeHoverPlate(render: Render, shouldDrawOutline = true) {
    const restruct = render.ctab;
    const options = render.options;
    if (this.isPlateShouldBeHidden(restruct, options)) {
      return null;
    }

    const rect = this.getSelectionContour(render, false);
    if (!rect) return null;

    return rect.attr(
      shouldDrawOutline
        ? { ...options.hoverStyle }
        : { fill: options.hoverStyle.fill, stroke: 'none' },
    );
  }

  makeSelectionPlate(
    restruct: ReStruct,
    _paper: RaphaelPaper,
    options: RenderOptions,
  ) {
    if (this.isPlateShouldBeHidden(restruct, options)) {
      return null;
    }

    const rect = this.getSelectionContour(restruct.render, false);
    return rect
      ? rect.attr({ ...options.selectionStyle, stroke: 'none' })
      : null;
  }

  makeSelectionOutline(
    restruct: ReStruct,
    _paper: RaphaelPaper,
    options: RenderOptions,
  ) {
    if (this.isPlateShouldBeHidden(restruct, options)) {
      return null;
    }

    const rect = this.getSelectionContour(restruct.render, false);
    return rect ? rect.attr(ATOM_BOND_SELECTION_OUTLINE_STYLE) : null;
  }

  private readonly isPlateShouldBeHidden = (
    restruct: ReStruct,
    options: RenderOptions,
  ) => {
    ReBond.bondRecalc(this, restruct, options);
    const bond = this.b;
    const sgroups = restruct.render.ctab.sgroups;
    const functionalGroups = restruct.render.ctab.molecule.functionalGroups;

    // Hide hydrogen bonds if either connected monomer is expanded
    if (bond.type === Bond.PATTERN.TYPE.HYDROGEN) {
      const beginSgroup = restruct.molecule.getGroupFromAtomId(bond.begin);
      const endSgroup = restruct.molecule.getGroupFromAtomId(bond.end);

      if (
        beginSgroup instanceof MonomerMicromolecule &&
        beginSgroup.monomer.monomerItem.expanded
      ) {
        return true;
      }
      if (
        endSgroup instanceof MonomerMicromolecule &&
        endSgroup.monomer.monomerItem.expanded
      ) {
        return true;
      }
    }

    return (
      FunctionalGroup.isBondInContractedFunctionalGroup(
        bond,
        sgroups,
        functionalGroups,
      ) || Bond.isBondToHiddenLeavingGroup(restruct.molecule, bond)
    );
  };

  private makeHighlitePlate(
    restruct: ReStruct,
    highlightStyle: RenderOptionStyles,
  ) {
    const options = restruct.render.options;
    if (this.isPlateShouldBeHidden(restruct, options)) {
      return null;
    }

    const rect = this.getSelectionContour(restruct.render, true);
    return rect ? rect.attr(highlightStyle) : null;
  }

  show(restruct: ReStruct, bid: number, options: RenderOptions): void {
    const render = restruct.render;
    const struct = restruct.molecule;
    const bond = restruct.molecule.bonds.get(bid);
    if (!bond) return;
    const sgroups = restruct.molecule.sgroups;
    const functionalGroups = restruct.molecule.functionalGroups;

    if (Bond.isBondToHiddenLeavingGroup(struct, bond)) {
      return;
    }

    if (
      FunctionalGroup.isBondInContractedFunctionalGroup(
        bond,
        sgroups,
        functionalGroups,
      )
    ) {
      return;
    }

    if (
      bond.type === Bond.PATTERN.TYPE.HYDROGEN &&
      Bond.isBondToExpandedMonomer(struct, bond)
    ) {
      return;
    }

    const paper = render.paper;
    const hb1Id = this.b.hb1;
    const hb2Id = this.b.hb2;
    const hb1 = hb1Id === undefined ? undefined : struct.halfBonds.get(hb1Id);
    const hb2 = hb2Id === undefined ? undefined : struct.halfBonds.get(hb2Id);

    checkStereoBold(bid, this, restruct);
    ReBond.bondRecalc(this, restruct, options);
    setDoubleBondShift(this, struct);
    if (hb1Id === undefined || hb2Id === undefined || !hb1 || !hb2) return;
    const isSnapping = restruct.isSnappingBond(bid);
    this.path = getBondPath(restruct, this, hb1, hb2, isSnapping);
    this.rbb = utility.relBox(this.path.getBBox());
    // add layer for bond's skeleton:
    restruct.addReObjectPath(
      LayerMap.bondSkeleton,
      this.visel,
      this.path,
      undefined,
      true,
    );
    const reactingCenter: { path: Element | null; rbb?: RelativeBox } = {
      path: null,
    };
    reactingCenter.path = getReactingCenterPath(render, this, hb1, hb2);
    if (reactingCenter.path) {
      reactingCenter.rbb = utility.relBox(reactingCenter.path.getBBox());
      restruct.addReObjectPath(
        LayerMap.data,
        this.visel,
        reactingCenter.path,
        undefined,
        true,
      );
    }
    const topology: { path: Element | null; rbb?: RelativeBox } = {
      path: null,
    };
    topology.path = getBondMark(render, this, hb1, hb2);
    if (topology.path) {
      topology.rbb = utility.relBox(topology.path.getBBox());
      restruct.addReObjectPath(
        LayerMap.data,
        this.visel,
        topology.path,
        undefined,
        true,
      );
    }
    this.setHover(this.hover, render);

    let ipath: ReturnType<typeof getIdsPath>;
    const bondIndexOff = options.subFontSize * 0.6;
    if (options.showBondIds) {
      ipath = getIdsPath(
        bid,
        paper,
        hb1,
        hb2,
        bondIndexOff,
        0.5,
        0.5,
        hb1.norm,
      );
      restruct.addReObjectPath(LayerMap.indices, this.visel, ipath);
    }
    if (options.showHalfBondIds) {
      ipath = getIdsPath(
        hb1Id,
        paper,
        hb1,
        hb2,
        bondIndexOff,
        0.8,
        0.2,
        hb1.norm,
      );
      restruct.addReObjectPath(LayerMap.indices, this.visel, ipath);
      ipath = getIdsPath(
        hb2Id,
        paper,
        hb1,
        hb2,
        bondIndexOff,
        0.2,
        0.8,
        hb2.norm,
      );
      restruct.addReObjectPath(LayerMap.indices, this.visel, ipath);
    }
    if (options.showLoopIds && !options.showBondIds) {
      ipath = getIdsPath(
        hb1.loop,
        paper,
        hb1,
        hb2,
        bondIndexOff,
        0.5,
        0.5,
        hb2.norm,
      );
      restruct.addReObjectPath(LayerMap.indices, this.visel, ipath);
      ipath = getIdsPath(
        hb2.loop,
        paper,
        hb1,
        hb2,
        bondIndexOff,
        0.5,
        0.5,
        hb1.norm,
      );
      restruct.addReObjectPath(LayerMap.indices, this.visel, ipath);
    }

    // Checking whether bond is highlighted and what is the last color
    const highlights = restruct.molecule.highlights;
    let isHighlighted = false;
    let highlightColor = '';
    let hasHighlightOutline = false;
    highlights.forEach((highlight) => {
      const hasCurrentHighlight = highlight.bonds?.includes(bid);
      isHighlighted = isHighlighted || hasCurrentHighlight;
      if (!hasCurrentHighlight) {
        return;
      }

      highlightColor = highlight.color;
      hasHighlightOutline = highlight.outline;
    });

    // Drawing highlight. Outline highlights (#9441) are drawn as a single
    // merged contour by ReStruct.showHighlightOutlines, so skip them here;
    // only filled (active-tab) highlights are drawn per-bond.
    if (isHighlighted && !hasHighlightOutline) {
      const style: RenderOptionStyles = {
        fill: highlightColor,
        stroke: 'none',
      };

      const returnValue = this.makeHighlitePlate(restruct, style);
      render.ctab.addReObjectPath(LayerMap.hovering, this.visel, returnValue);
    }

    if (bond.cip) {
      this.cip = utility.drawCIPLabel({
        atomOrBond: bond,
        position: bond.center,
        restruct: render.ctab,
        visel: this.visel,
      });
    }

    this.addTestIds(restruct.molecule, bond);
  }

  private addTestIds(struct: Struct, bond: Bond) {
    const bondPathElement = this.path.items
      ? this.path.items[0].node
      : this.path.node;

    if (!bondPathElement) {
      return;
    }

    bondPathElement.dataset.testid = 'bond';
    bondPathElement.dataset.bondid = String(struct.bonds.keyOf(bond));
    bondPathElement.dataset.bondtype = String(
      bond.type + (bond.stereo ? 10 + 2 * bond.stereo : 0),
    );
    bondPathElement.dataset.bondstereo = String(bond.stereo);
    bondPathElement.dataset.fromatomid = String(bond.begin);
    bondPathElement.dataset.toatomid = String(bond.end);
    bondPathElement.dataset.topology = String(bond.topology);
    bondPathElement.dataset.reactingCenter = String(bond.reactingCenterStatus);

    const beginSGroupId = struct.getGroupIdFromAtomId(bond.begin);
    const endSGroupId = struct.getGroupIdFromAtomId(bond.end);

    if (beginSGroupId === endSGroupId) {
      return;
    }

    if (isNumber(beginSGroupId)) {
      bondPathElement.dataset.fromsgroupid = String(beginSGroupId);

      if (struct.sgroups.get(beginSGroupId) instanceof MonomerMicromolecule) {
        bondPathElement.dataset.frommonomerid = String(beginSGroupId);
      }
    }

    if (!isNumber(endSGroupId)) {
      return;
    }

    bondPathElement.dataset.tosgroupid = String(endSGroupId);

    if (struct.sgroups.get(endSGroupId) instanceof MonomerMicromolecule) {
      bondPathElement.dataset.tomonomerid = String(endSGroupId);
    }
  }

  public drawFragmentSelectionPreview(
    render: Render,
    atomIdToDrawArrows: number,
    options?: FragmentSelectionPreviewOptions,
  ) {
    this.hovering?.node?.remove();

    const halfBond1 =
      this.b.hb1 && render.ctab.molecule.halfBonds.get(this.b.hb1);
    const halfBond2 =
      this.b.hb2 && render.ctab.molecule.halfBonds.get(this.b.hb2);
    const atom1 = render.ctab.molecule.getBondEndpoint(this.b.begin);
    const atom2 = render.ctab.molecule.getBondEndpoint(this.b.end);

    if (!halfBond1 || !halfBond2 || !atom1 || !atom2) {
      return null;
    }

    const contourBorderRadius = 10;
    const arrowsOffsetFromContour = 5;
    const atom1Position = Coordinates.modelToCanvas(atom1.pp);
    const atom2Position = Coordinates.modelToCanvas(atom2.pp);
    const bondDirection = halfBond1.p.sub(halfBond2.p).normalized();
    const bondLength = Vec2.dist(atom2Position, atom1Position);
    const arrowsDirection =
      this.b.begin === atomIdToDrawArrows
        ? bondDirection
        : bondDirection.scaled(-1);
    const arrowStart =
      atomIdToDrawArrows === this.b.begin ? atom1Position : atom2Position;
    const arrowsOffset = 2;
    const arrowHeadLength = 4;
    const offsets = [0, -5, -10];
    const contourSize = new Vec2(bondLength, 20);
    const backgroundStart = new Vec2(
      atomIdToDrawArrows === this.b.begin
        ? atom1Position.x
        : atom1Position.x + bondLength / 2,
      atom1Position.y - contourSize.y / 2,
    );
    const newVisel = new Visel('fragment-selection-bond-preview');
    const backgroundRect = render.paper
      .rect(
        backgroundStart.x,
        backgroundStart.y,
        contourSize.x / 2,
        contourSize.y,
        contourBorderRadius,
      )
      .attr({ fill: '#fff', stroke: 'none', 'stroke-width': 0 });

    render.ctab.addReObjectPath(
      LayerMap.additionalInfo,
      newVisel,
      backgroundRect,
    );
    backgroundRect.rotate(this.b.angle, atom1Position.x, atom1Position.y);

    // Use gray color for blocked directions, blue for available directions
    const strokeColor = options?.disabled ? '#9ab5b8' : '#365CFF';

    const contour = render.paper
      .rect(
        atom1Position.x,
        atom1Position.y - contourSize.y / 2,
        contourSize.x,
        contourSize.y,
        contourBorderRadius,
      )
      .attr({ fill: 'none', stroke: strokeColor, 'stroke-width': 0.7 });

    render.ctab.addReObjectPath(LayerMap.additionalInfo, newVisel, contour);
    // TODO find another way instead of this.visel.paths[0] to move by Z only bond skeleton without selection, hover etc
    render.ctab.movePathOnTopOfLayer(
      this.visel.paths[0],
      LayerMap.bondSkeleton,
    );

    contour.rotate(this.b.angle, atom1Position.x, atom1Position.y);

    const arrowsSet = render.paper.set();

    offsets.forEach((delta) => {
      const start = new Vec2(
        arrowStart.x -
          arrowsOffsetFromContour * arrowsDirection.x +
          delta * arrowsDirection.x,
        arrowStart.y -
          arrowsOffsetFromContour * arrowsDirection.y +
          delta * arrowsDirection.y,
      );

      const path = render.paper
        .path(
          `M ${
            start.x -
            arrowsOffset * arrowsDirection.x +
            arrowHeadLength * arrowsDirection.y
          } ${
            start.y -
            arrowsOffset * arrowsDirection.y -
            arrowHeadLength * arrowsDirection.x
          }` +
            ` L ${start.x} ${start.y}` +
            ` L ${
              start.x -
              arrowsOffset * arrowsDirection.x -
              arrowHeadLength * arrowsDirection.y
            } ${
              start.y -
              arrowsOffset * arrowsDirection.y +
              arrowHeadLength * arrowsDirection.x
            }`,
        )
        .attr({
          stroke: strokeColor,
          'stroke-width': 2,
        });

      arrowsSet.push(path);
    });

    render.ctab.addReObjectPath(LayerMap.additionalInfo, newVisel, arrowsSet);

    return newVisel;
  }
}

function findIncomingStereoUpBond(
  atom: BondEndpoint,
  bid0: number,
  shouldIncludeBoldStereoBond: boolean,
  restruct: ReStruct,
): number {
  return atom.neighbors.findIndex((hbid) => {
    const hb = restruct.molecule.halfBonds.get(hbid);

    if (!hb || hb.bid === bid0) return false;

    const neibond = restruct.bonds.get(hb.bid);

    if (!neibond) return false;

    const isSingleUp =
      neibond.b.type === Bond.PATTERN.TYPE.SINGLE &&
      neibond.b.stereo === Bond.PATTERN.STEREO.UP;

    if (isSingleUp) {
      return Bond.isBondToHiddenLeavingGroup(restruct.molecule, neibond.b)
        ? false
        : neibond.b.end === hb.begin ||
            (neibond.boldStereo && shouldIncludeBoldStereoBond);
    }

    return neibond.b.type === Bond.PATTERN.TYPE.DOUBLE &&
      neibond.b.stereo === Bond.PATTERN.STEREO.NONE &&
      shouldIncludeBoldStereoBond &&
      neibond.boldStereo
      ? !Bond.isBondToHiddenLeavingGroup(restruct.molecule, neibond.b)
      : false;
  });
}

function findIncomingUpBonds(
  bid0: number,
  bond: ReBond,
  restruct: ReStruct,
): void {
  const halfbonds = [bond.b.begin, bond.b.end].map((aid) => {
    const atom = restruct.molecule.getBondEndpoint(aid);
    if (!atom) return -1;
    const pos = findIncomingStereoUpBond(atom, bid0, true, restruct);
    return pos < 0 ? -1 : atom.neighbors[pos];
  });

  // Keep bold stereo rendering independent from endpoint label visibility:
  // half-bond coordinates are already shifted away from visible labels.
  bond.neihbid1 =
    restruct.getBondEndpoint(bond.b.begin)?.showLabel && !bond.boldStereo
      ? -1
      : halfbonds[0];
  bond.neihbid2 =
    restruct.getBondEndpoint(bond.b.end)?.showLabel && !bond.boldStereo
      ? -1
      : halfbonds[1];
}

function checkStereoBold(bid0: number, bond: ReBond, restruct: ReStruct): void {
  const halfbonds = [bond.b.begin, bond.b.end].map((aid) => {
    const atom = restruct.molecule.getBondEndpoint(aid);
    if (!atom) return -1;
    const pos = findIncomingStereoUpBond(atom, bid0, false, restruct);
    return pos < 0 ? -1 : atom.neighbors[pos];
  });
  bond.boldStereo = halfbonds[0] >= 0 && halfbonds[1] >= 0;
}

function getBondPath(
  restruct: ReStruct,
  bond: ReBond,
  hb1: HalfBond,
  hb2: HalfBond,
  isSnapping: boolean,
): RenderPath | null {
  let path: RenderPath | null;
  const render = restruct.render;
  const struct = restruct.molecule;
  const shouldShiftA = !restruct.getBondEndpoint(hb1.begin)?.showLabel;
  const shouldShiftB = !restruct.getBondEndpoint(hb2.begin)?.showLabel;
  let newHalfBonds: [HalfBond, HalfBond];
  const xShiftMinus1 = -1;
  const xShiftPlus1 = 1;
  switch (bond.b.type) {
    case Bond.PATTERN.TYPE.SINGLE: {
      switch (bond.b.stereo) {
        case Bond.PATTERN.STEREO.UP: {
          findIncomingUpBonds(hb1.bid, bond, restruct);
          path =
            bond.boldStereo && bond.neihbid1 >= 0 && bond.neihbid2 >= 0
              ? getBondSingleStereoBoldPath(
                  render,
                  hb1,
                  hb2,
                  bond,
                  struct,
                  isSnapping,
                )
              : getBondSingleUpPath(render, hb1, hb2, bond, struct, isSnapping);
          break;
        }
        case Bond.PATTERN.STEREO.DOWN: {
          path = getBondSingleDownPath(
            render,
            hb1,
            hb2,
            bond,
            struct,
            isSnapping,
          );
          break;
        }
        case Bond.PATTERN.STEREO.EITHER: {
          path = getBondSingleEitherPath(
            render,
            hb1,
            hb2,
            bond,
            struct,
            isSnapping,
          );
          break;
        }
        default: {
          path = draw.bondSingle(
            render.paper,
            hb1,
            hb2,
            render.options,
            isSnapping,
            getStereoBondColor(render.options, bond, struct),
          );
          break;
        }
      }
      break;
    }
    case Bond.PATTERN.TYPE.DOUBLE: {
      findIncomingUpBonds(hb1.bid, bond, restruct);
      path =
        bond.b.stereo === Bond.PATTERN.STEREO.NONE &&
        bond.boldStereo &&
        bond.neihbid1 >= 0 &&
        bond.neihbid2 >= 0
          ? getBondDoubleStereoBoldPath(
              render,
              hb1,
              hb2,
              bond,
              struct,
              shouldShiftA,
              shouldShiftB,
              isSnapping,
            )
          : getBondDoublePath(
              render,
              hb1,
              hb2,
              bond,
              shouldShiftA,
              shouldShiftB,
              isSnapping,
            );
      break;
    }
    case Bond.PATTERN.TYPE.TRIPLE: {
      path = draw.bondTriple(
        render.paper,
        hb1,
        hb2,
        render.options,
        isSnapping,
      );
      break;
    }
    case Bond.PATTERN.TYPE.AROMATIC: {
      const isInAromaticLoop =
        (hb1.loop >= 0 && struct.loops.get(hb1.loop)?.aromatic) ||
        (hb2.loop >= 0 && struct.loops.get(hb2.loop)?.aromatic);
      path = isInAromaticLoop
        ? draw.bondSingle(render.paper, hb1, hb2, render.options, isSnapping)
        : getBondAromaticPath(
            render,
            hb1,
            hb2,
            bond,
            shouldShiftA,
            shouldShiftB,
            isSnapping,
          );
      break;
    }
    case Bond.PATTERN.TYPE.SINGLE_OR_DOUBLE: {
      newHalfBonds = utility.updateHalfBondCoordinates(hb1, hb2, xShiftPlus1);
      path = getSingleOrDoublePath(
        render,
        newHalfBonds[0],
        newHalfBonds[1],
        isSnapping,
      );
      break;
    }
    case Bond.PATTERN.TYPE.SINGLE_OR_AROMATIC: {
      path = getBondAromaticPath(
        render,
        hb1,
        hb2,
        bond,
        shouldShiftA,
        shouldShiftB,
        isSnapping,
      );
      break;
    }
    case Bond.PATTERN.TYPE.DOUBLE_OR_AROMATIC: {
      newHalfBonds = utility.updateHalfBondCoordinates(hb1, hb2, xShiftMinus1);
      path = getBondAromaticPath(
        render,
        newHalfBonds[0],
        newHalfBonds[1],
        bond,
        shouldShiftA,
        shouldShiftB,
        isSnapping,
      );
      break;
    }
    case Bond.PATTERN.TYPE.ANY: {
      newHalfBonds = utility.updateHalfBondCoordinates(hb1, hb2, xShiftMinus1);
      path = draw.bondAny(
        render.paper,
        newHalfBonds[0],
        newHalfBonds[1],
        render.options,
        isSnapping,
      );
      break;
    }
    case Bond.PATTERN.TYPE.HYDROGEN: {
      newHalfBonds = utility.updateHalfBondCoordinates(hb1, hb2, xShiftPlus1);
      path = draw.bondHydrogen(
        render.paper,
        newHalfBonds[0],
        newHalfBonds[1],
        render.options,
        isSnapping,
      );
      break;
    }
    case Bond.PATTERN.TYPE.DATIVE: {
      path = draw.bondDative(
        render.paper,
        hb1,
        hb2,
        render.options,
        isSnapping,
      );
      break;
    }
    case Bond.PATTERN.TYPE.HAPTIC: {
      path = draw.bondHaptic(
        render.paper,
        hb1,
        hb2,
        render.options,
        isSnapping,
      );
      break;
    }
    default: {
      throw new Error('Bond type ' + bond.b.type + ' not supported');
    }
  }
  if (path) {
    const { previewOpacity } = render.options;
    path.attr({ opacity: bond.b.isPreview ? previewOpacity : 1 });
  }
  return path;
}

/*
Get Path
*/
function getBondSingleUpPath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  bond: ReBond,
  struct: Struct,
  isSnapping: boolean,
) {
  const a = hb1.p;
  const b = hb2.p;
  const options = render.options;
  // Prefer the stored half-bond normal; fall back to a normal derived from
  // the actual rendered endpoints when hb1.norm is degenerate.
  // Root cause fixed in struct.ts: halfBondUpdate now runs before
  // atomAddNeighbor so hb.norm is always populated. This fallback is kept
  // as a safety net for any future re-init path that skips halfBondUpdate.
  const DEGENERATE_LENGTH = 1e-4;
  let n = hb1.norm;
  if (!n || n.length() < DEGENERATE_LENGTH) {
    const renderedDirection = b.sub(a);
    if (renderedDirection.length() < DEGENERATE_LENGTH) {
      // Both the stored normal and the rendered direction are degenerate —
      // the bond has zero length; skip drawing to avoid a zero-width wedge.
      return null;
    }
    n = renderedDirection.normalized().rotateSC(1, 0);
  }
  const bsp = 0.7 * options.stereoBond;
  let b2 = b.addScaled(n, bsp);
  let b3 = b.addScaled(n, -bsp);
  if (bond.neihbid2 >= 0) {
    // if the end is shared with another up-bond heading this way
    const coords = stereoUpBondGetCoordinates(
      hb2,
      bond.neihbid2,
      options.stereoBond,
      struct,
    );
    b2 = coords[0];
    b3 = coords[1];
  }
  return draw.bondSingleUp(
    render.paper,
    a,
    b2,
    b3,
    options,
    isSnapping,
    getStereoBondColor(options, bond, struct),
  );
}

function getStereoBondColor(
  options: RenderOptions,
  bond: ReBond,
  struct: Struct,
): string {
  const defaultColor = '#000';

  if (bond.b.stereo === 0) return defaultColor;

  const beginAtomStereoLabel = struct.atoms.get(bond.b.begin)?.stereoLabel;
  const endAtomStereoLabel = struct.atoms.get(bond.b.end)?.stereoLabel;

  let stereoLabel = '';
  if (beginAtomStereoLabel && !endAtomStereoLabel) {
    stereoLabel = beginAtomStereoLabel;
  } else if (!beginAtomStereoLabel && endAtomStereoLabel) {
    stereoLabel = endAtomStereoLabel;
  }

  // if no stereolabel presents or presents in both then use default color
  return !stereoLabel ||
    options.colorStereogenicCenters === StereoColoringType.Off ||
    options.colorStereogenicCenters === StereoColoringType.LabelsOnly
    ? defaultColor
    : (getColorFromStereoLabel(options, stereoLabel) ?? defaultColor);
}

function getBondSingleStereoBoldPath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  bond: ReBond,
  struct: Struct,
  isSnapping: boolean,
) {
  const options = render.options;
  const coords1 = stereoUpBondGetCoordinates(
    hb1,
    bond.neihbid1,
    options.stereoBond,
    struct,
  );
  const coords2 = stereoUpBondGetCoordinates(
    hb2,
    bond.neihbid2,
    options.stereoBond,
    struct,
  );
  const a1 = coords1[0];
  const a2 = coords1[1];
  const a3 = coords2[0];
  const a4 = coords2[1];
  return draw.bondSingleStereoBold(
    render.paper,
    a1,
    a2,
    a3,
    a4,
    options,
    isSnapping,
    getStereoBondColor(options, bond, struct),
  );
}

function getBondDoubleStereoBoldPath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  bond: ReBond,
  struct: Struct,
  shouldShiftA: boolean,
  shouldShiftB: boolean,
  isSnapping: boolean,
) {
  const a = hb1.p;
  const b = hb2.p;
  const n = hb1.norm;
  const shift = bond.doubleBondShift;
  const bsp = 1.5 * render.options.stereoBond;
  let b1 = a.addScaled(n, bsp * shift);
  let b2 = b.addScaled(n, bsp * shift);
  if (shift > 0) {
    if (shouldShiftA) {
      b1 = b1.addScaled(
        hb1.dir,
        bsp * getBondLineShift(hb1.rightCos, hb1.rightSin),
      );
    }
    if (shouldShiftB) {
      b2 = b2.addScaled(
        hb1.dir,
        -bsp * getBondLineShift(hb2.leftCos, hb2.leftSin),
      );
    }
  } else if (shift < 0) {
    if (shouldShiftA) {
      b1 = b1.addScaled(
        hb1.dir,
        bsp * getBondLineShift(hb1.leftCos, hb1.leftSin),
      );
    }
    if (shouldShiftB) {
      b2 = b2.addScaled(
        hb1.dir,
        -bsp * getBondLineShift(hb2.rightCos, hb2.rightSin),
      );
    }
  }
  const sgBondPath = getBondSingleStereoBoldPath(
    render,
    hb1,
    hb2,
    bond,
    struct,
    isSnapping,
  );
  return draw.bondDoubleStereoBold(
    render.paper,
    sgBondPath,
    b1,
    b2,
    render.options,
    isSnapping,
    getStereoBondColor(render.options, bond, struct),
  );
}

export function getBondLineShift(cos: number, sin: number): number {
  return sin < 0 || Math.abs(cos) > 0.9 ? 0 : sin / (1 - cos);
}

function stereoUpBondGetCoordinates(
  hb: HalfBond,
  neihbid: number,
  bondSpace: number,
  struct: Struct,
): [Vec2, Vec2] {
  const neihb = struct.halfBonds.get(neihbid);
  if (!neihb) return [hb.p, hb.p];
  const cos = Vec2.dot(hb.dir, neihb.dir);
  const sin = Vec2.cross(hb.dir, neihb.dir);
  const cosHalf = Math.sqrt(0.5 * (1 - cos));
  const biss = neihb.dir.rotateSC(
    (sin >= 0 ? -1 : 1) * cosHalf,
    Math.sqrt(0.5 * (1 + cos)),
  );

  const denomAdd = 0.3;
  const scale = 0.7;
  const a1 = hb.p.addScaled(biss, (scale * bondSpace) / (cosHalf + denomAdd));
  const a2 = hb.p.addScaled(
    biss.negated(),
    (scale * bondSpace) / (cosHalf + denomAdd),
  );
  return sin > 0 ? [a1, a2] : [a2, a1];
}

function calculateLines(length: number, lineWidth: number, interval: number) {
  const usableLength = length - lineWidth;
  const linesCount = Math.max(
    Math.floor(usableLength / (lineWidth + interval)),
    0,
  );
  return linesCount + 2;
}

function getBondSingleDownPath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  bond: ReBond,
  struct: Struct,
  isSnapping: boolean,
) {
  const MIN_LINES = 4;
  const DEFAULT_HASH_SPACING_IN_PX = 1.2;
  const a = hb1.p;
  const b = hb2.p;
  const options = render.options;
  let d = b.sub(a);
  const length_ = d.length() + 0.2;
  d = d.normalized();
  let hashSpacingInPx = options.hashSpacingInPx ?? DEFAULT_HASH_SPACING_IN_PX;
  const interval = hashSpacingInPx * options.lineWidth;
  const gaps = MIN_LINES - 1;
  const isHashSpacingTooLarge = interval >= length_ / gaps;

  const nlines = calculateLines(length_, options.lineWidth, interval);

  if (isHashSpacingTooLarge && nlines < MIN_LINES) {
    const averageSpacing = (length_ - options.lineWidth) / gaps;
    hashSpacingInPx = averageSpacing / options.lineWidth;
  }

  const intervalAdjusted = hashSpacingInPx * options.lineWidth;

  const finalLines = calculateLines(
    length_,
    options.lineWidth,
    intervalAdjusted,
  );

  const step = length_ / (finalLines - 1);
  return draw.bondSingleDown(
    render.paper,
    hb1,
    d,
    finalLines,
    step,
    options,
    isSnapping,
    getStereoBondColor(options, bond, struct),
  );
}

function getBondSingleEitherPath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  bond: ReBond,
  struct: Struct,
  isSnapping: boolean,
) {
  const a = hb1.p;
  const b = hb2.p;
  const options = render.options;
  let d = b.sub(a);
  const length_ = d.length();
  d = d.normalized();
  const interval = 0.6 * options.lineWidth;
  const nlines =
    Math.max(
      Math.floor(
        (length_ - options.lineWidth) / (options.lineWidth + interval),
      ),
      0,
    ) + 2;
  const step = length_ / (nlines - 0.5);
  return draw.bondSingleEither(
    render.paper,
    hb1,
    d,
    nlines,
    step,
    options,
    isSnapping,
    getStereoBondColor(options, bond, struct),
  );
}

function getBondDoublePath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  bond: ReBond,
  shouldShiftA: boolean,
  shouldShiftB: boolean,
  isSnapping: boolean,
) {
  const isCisTrans = bond.b.stereo === Bond.PATTERN.STEREO.CIS_TRANS;

  const a = hb1.p;
  const b = hb2.p;
  const n = hb1.norm;
  const shift = isCisTrans ? 0 : bond.doubleBondShift;

  const options = render.options;
  const bsp = options.bondSpace / 2;
  const s1 = bsp + shift * bsp;
  const s2 = -bsp + shift * bsp;

  let a1 = a.addScaled(n, s1);
  let b1 = b.addScaled(n, s1);
  let a2 = a.addScaled(n, s2);
  let b2 = b.addScaled(n, s2);

  if (shift > 0) {
    if (shouldShiftA) {
      a1 = a1.addScaled(
        hb1.dir,
        options.bondSpace * getBondLineShift(hb1.rightCos, hb1.rightSin),
      );
    }
    if (shouldShiftB) {
      b1 = b1.addScaled(
        hb1.dir,
        -options.bondSpace * getBondLineShift(hb2.leftCos, hb2.leftSin),
      );
    }
  } else if (shift < 0) {
    if (shouldShiftA) {
      a2 = a2.addScaled(
        hb1.dir,
        options.bondSpace * getBondLineShift(hb1.leftCos, hb1.leftSin),
      );
    }
    if (shouldShiftB) {
      b2 = b2.addScaled(
        hb1.dir,
        -options.bondSpace * getBondLineShift(hb2.rightCos, hb2.rightSin),
      );
    }
  }

  return draw.bondDouble(
    render.paper,
    a1,
    a2,
    b1,
    b2,
    isCisTrans,
    options,
    isSnapping,
  );
}

function getSingleOrDoublePath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  isSnapping: boolean,
) {
  const a = hb1.p;
  const b = hb2.p;
  const options = render.options;

  let nSect =
    Vec2.dist(a, b) / Number((options.bondSpace + options.lineWidth).toFixed());
  if (!(nSect & 1)) nSect += 1;
  return draw.bondSingleOrDouble(
    render.paper,
    hb1,
    hb2,
    nSect,
    options,
    isSnapping,
  );
}

function getBondAromaticPath(
  render: Render,
  hb1: HalfBond,
  hb2: HalfBond,
  bond: ReBond,
  shouldShiftA: boolean,
  shouldShiftB: boolean,
  isSnapping: boolean,
) {
  const dashdotPattern = [0.125, 0.125, 0.005, 0.125];
  let mask = 0;
  let dash: number[] | null = null;
  const options = render.options;
  const bondShift = bond.doubleBondShift;

  if (bond.b.type === Bond.PATTERN.TYPE.SINGLE_OR_AROMATIC) {
    mask = bondShift > 0 ? 1 : 2;
    dash = dashdotPattern.map((v) => v * options.microModeScale);
  }
  if (bond.b.type === Bond.PATTERN.TYPE.DOUBLE_OR_AROMATIC) {
    mask = 3;
    dash = dashdotPattern.map((v) => v * options.microModeScale);
  }
  const paths = getAromaticBondPaths(
    hb1,
    hb2,
    bondShift,
    shouldShiftA,
    shouldShiftB,
    options.bondSpace,
    mask,
    dash,
  );
  return draw.bondAromatic(render.paper, paths, bondShift, options, isSnapping);
}

function getAromaticBondPaths(
  hb1: HalfBond,
  hb2: HalfBond,
  shift: number,
  shouldShiftA: boolean,
  shouldShiftB: boolean,
  bondSpace: number,
  mask: number,
  dash: number[] | null,
) {
  const a = hb1.p;
  const b = hb2.p;
  const n = hb1.norm;
  const bsp = bondSpace / 2;
  const s1 = bsp + shift * bsp;
  const s2 = -bsp + shift * bsp;
  let a2 = a.addScaled(n, s1);
  let b2 = b.addScaled(n, s1);
  let a3 = a.addScaled(n, s2);
  let b3 = b.addScaled(n, s2);
  if (shift > 0) {
    if (shouldShiftA) {
      a2 = a2.addScaled(
        hb1.dir,
        bondSpace * getBondLineShift(hb1.rightCos, hb1.rightSin),
      );
    }
    if (shouldShiftB) {
      b2 = b2.addScaled(
        hb1.dir,
        -bondSpace * getBondLineShift(hb2.leftCos, hb2.leftSin),
      );
    }
  } else if (shift < 0) {
    if (shouldShiftA) {
      a3 = a3.addScaled(
        hb1.dir,
        bondSpace * getBondLineShift(hb1.leftCos, hb1.leftSin),
      );
    }
    if (shouldShiftB) {
      b3 = b3.addScaled(
        hb1.dir,
        -bondSpace * getBondLineShift(hb2.rightCos, hb2.rightSin),
      );
    }
  }
  return draw.aromaticBondPaths(a2, a3, b2, b3, mask, dash);
}

function getReactingCenterPath(
  render: Render,
  bond: ReBond,
  hb1: HalfBond,
  hb2: HalfBond,
) {
  const a = hb1.p;
  const b = hb2.p;
  const c = b.add(a).scaled(0.5);
  const d = b.sub(a).normalized();
  const n = d.rotateSC(1, 0);

  const p: Array<Vec2> = [];

  const lw = render.options.lineWidth;
  const bs = render.options.bondSpace / 2;
  const alongIntRc = lw; // half interval along for CENTER
  const alongIntMadeBroken = 2 * lw; // half interval between along for MADE_OR_BROKEN
  const alongSz = 1.5 * bs; // half size along for CENTER
  const acrossInt = 1.5 * bs; // half interval across for CENTER
  const acrossSz = 3 * bs; // half size across for all
  const tiltTan = 0.2; // tangent of the tilt angle

  switch (bond.b.reactingCenterStatus) {
    case Bond.PATTERN.REACTING_CENTER.NOT_CENTER: {
      // X
      p.push(
        c.addScaled(n, acrossSz).addScaled(d, tiltTan * acrossSz),
        c.addScaled(n, -acrossSz).addScaled(d, -tiltTan * acrossSz),
        c.addScaled(n, acrossSz).addScaled(d, -tiltTan * acrossSz),
        c.addScaled(n, -acrossSz).addScaled(d, tiltTan * acrossSz),
      );
      break;
    }
    case Bond.PATTERN.REACTING_CENTER.CENTER: {
      // #
      p.push(
        c
          .addScaled(n, acrossSz)
          .addScaled(d, tiltTan * acrossSz)
          .addScaled(d, alongIntRc),
        c
          .addScaled(n, -acrossSz)
          .addScaled(d, -tiltTan * acrossSz)
          .addScaled(d, alongIntRc),
        c
          .addScaled(n, acrossSz)
          .addScaled(d, tiltTan * acrossSz)
          .addScaled(d, -alongIntRc),
        c
          .addScaled(n, -acrossSz)
          .addScaled(d, -tiltTan * acrossSz)
          .addScaled(d, -alongIntRc),
        c.addScaled(d, alongSz).addScaled(n, acrossInt),
        c.addScaled(d, -alongSz).addScaled(n, acrossInt),
        c.addScaled(d, alongSz).addScaled(n, -acrossInt),
        c.addScaled(d, -alongSz).addScaled(n, -acrossInt),
      );
      break;
    }
    // case Bond.PATTERN.REACTING_CENTER.UNCHANGED: draw a circle
    case Bond.PATTERN.REACTING_CENTER.MADE_OR_BROKEN: {
      p.push(
        c.addScaled(n, acrossSz).addScaled(d, alongIntMadeBroken),
        c.addScaled(n, -acrossSz).addScaled(d, alongIntMadeBroken),
        c.addScaled(n, acrossSz).addScaled(d, -alongIntMadeBroken),
        c.addScaled(n, -acrossSz).addScaled(d, -alongIntMadeBroken),
      );
      break;
    }
    case Bond.PATTERN.REACTING_CENTER.ORDER_CHANGED: {
      p.push(c.addScaled(n, acrossSz), c.addScaled(n, -acrossSz));
      break;
    }
    case Bond.PATTERN.REACTING_CENTER.MADE_OR_BROKEN_AND_CHANGED: {
      p.push(
        c.addScaled(n, acrossSz).addScaled(d, alongIntMadeBroken),
        c.addScaled(n, -acrossSz).addScaled(d, alongIntMadeBroken),
        c.addScaled(n, acrossSz).addScaled(d, -alongIntMadeBroken),
        c.addScaled(n, -acrossSz).addScaled(d, -alongIntMadeBroken),
        c.addScaled(n, acrossSz),
        c.addScaled(n, -acrossSz),
      );
      break;
    }
    default: {
      return null;
    }
  }
  return draw.reactingCenter(render.paper, p, render.options);
}

function getBondMark(
  render: Render,
  bond: ReBond,
  hb1: HalfBond,
  hb2: HalfBond,
) {
  const options = render.options;
  let mark: string;
  let tooltip: string | undefined;
  if (bond.b.customQuery) {
    mark = bond.b.customQuery;
    if (bond.b.customQuery.length > 8) {
      tooltip = bond.b.customQuery;
      mark = `${bond.b.customQuery.substring(0, 8)}...`;
    }
  } else if (bond.b.topology === Bond.PATTERN.TOPOLOGY.RING) {
    mark = 'rng';
  } else if (bond.b.topology === Bond.PATTERN.TOPOLOGY.CHAIN) {
    mark = 'chn';
  } else {
    return null;
  }

  const a = hb1.p;
  const b = hb2.p;
  const c = b.add(a).scaled(0.5);
  const d = b.sub(a).normalized();
  let n = d.rotateSC(1, 0);
  let fixed = options.lineWidth;
  if (bond.doubleBondShift > 0) n = n.scaled(-bond.doubleBondShift);
  else if (bond.doubleBondShift === 0) fixed += options.bondSpace / 2;

  const s = new Vec2(2, 1).scaled(options.bondSpace);
  if (bond.b.type === Bond.PATTERN.TYPE.TRIPLE) fixed += options.bondSpace;
  const p = c.add(new Vec2(n.x * (s.x + fixed), n.y * (s.y + fixed)));
  const path = draw.bondMark(render.paper, p, mark, options);
  if (tooltip) {
    (path.node.firstChild as SVGElement).dataset.tooltip =
      utility.escapeHtml(tooltip);
  }

  return path;
}

function getIdsPath(
  bid: number,
  paper: RaphaelPaper,
  hb1: HalfBond,
  hb2: HalfBond,
  bondIndexOff: number,
  parameter1: number,
  parameter2: number,
  norm: Vec2,
) {
  const pb = Vec2.lc(hb1.p, parameter1, hb2.p, parameter2, norm, bondIndexOff);
  const ipath = paper.text(pb.x, pb.y, bid.toString());
  const irbb = utility.relBox(ipath.getBBox());
  draw.recenterText(ipath, irbb);
  return ipath;
}
/*
-----
*/

function setDoubleBondShift(bond: ReBond, struct: Struct): void {
  const hb1 = bond.b.hb1;
  const hb2 = bond.b.hb2;

  if (hb1 === undefined || hb2 === undefined) {
    bond.doubleBondShift = selectDoubleBondShiftChain(struct, bond);
    return;
  }

  const halfBond1 = struct.halfBonds.get(hb1);
  const halfBond2 = struct.halfBonds.get(hb2);
  if (!halfBond1 || !halfBond2) {
    bond.doubleBondShift = selectDoubleBondShiftChain(struct, bond);
    return;
  }
  const loop1 = halfBond1.loop;
  const loop2 = halfBond2.loop;
  if (loop1 >= 0 && loop2 >= 0) {
    const loopData1 = struct.loops.get(loop1);
    const loopData2 = struct.loops.get(loop2);
    if (!loopData1 || !loopData2) {
      bond.doubleBondShift = selectDoubleBondShiftChain(struct, bond);
      return;
    }
    const d1 = loopData1.dblBonds;
    const d2 = loopData2.dblBonds;
    const n1 = loopData1.hbs.length;
    const n2 = loopData2.hbs.length;
    bond.doubleBondShift = selectDoubleBondShift(n1, n2, d1, d2);
  } else if (loop1 >= 0) {
    bond.doubleBondShift = -1;
  } else if (loop2 >= 0) {
    bond.doubleBondShift = 1;
  } else {
    bond.doubleBondShift = selectDoubleBondShiftChain(struct, bond);
  }
}

function selectDoubleBondShift(
  n1: number,
  n2: number,
  d1: number,
  d2: number,
): number {
  if (n1 === 6 && n2 !== 6 && (d2 === 1 || d1 > 1)) return -1;
  if (n2 === 6 && n1 !== 6 && (d1 === 1 || d2 > 1)) return 1;
  if (n2 * d1 > n1 * d2) return -1;
  if (n2 * d1 < n1 * d2) return 1;
  if (n2 > n1) return -1;
  return 1;
}

function selectDoubleBondShiftChain(struct: Struct, bond: ReBond): number {
  if ((!bond.b.hb1 && bond.b.hb1 !== 0) || (!bond.b.hb2 && bond.b.hb2 !== 0)) {
    return 0;
  }

  const hb1 = struct.halfBonds.get(bond.b.hb1);
  const hb2 = struct.halfBonds.get(bond.b.hb2);
  if (!hb1 || !hb2) return 0;
  const nLeft = (hb1.leftSin > 0.3 ? 1 : 0) + (hb2.rightSin > 0.3 ? 1 : 0);
  const nRight = (hb2.leftSin > 0.3 ? 1 : 0) + (hb1.rightSin > 0.3 ? 1 : 0);
  if (nLeft > nRight) return -1;
  if (nLeft < nRight) return 1;
  if ((hb1.leftSin > 0.3 ? 1 : 0) + (hb1.rightSin > 0.3 ? 1 : 0) === 1)
    return 1;
  return 0;
}

export default ReBond;
