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

import {
  Atom,
  AttachmentPoints,
  type AtomQueryProperties,
  StereoLabel,
} from 'domain/entities/atom';
import { Bond } from 'domain/entities/bond';
import { AttachmentGroup } from 'domain/entities/attachmentGroup';
import { FunctionalGroup } from 'domain/entities/functionalGroup';
import type { SGroup } from 'domain/entities/sgroup';
import type { Struct } from 'domain/entities/struct';
import { Box2Abs } from 'domain/entities/box2Abs';
import { StereoFlag } from 'domain/entities/fragment';
import { Vec2 } from 'domain/entities/vec2';
import { ElementColor, Elements } from 'domain/constants';
import {
  LayerMap,
  StereoLabelStyleType,
  StereoColoringType,
} from './generalEnumTypes';

import ReObject from './reobject';
import type ReStruct from './restruct';
import type Visel from './visel';
import type { Render } from '../raphaelRender';
import type { Element, RaphaelSet } from 'raphael';
import {
  Scale,
  isAttachmentGroupWithHapticBond,
  getRGroupAtomLabel,
} from 'domain/helpers';
import draw, {
  AP_PATH_SCALE,
  AP_WAVE_HALF_PERP,
  AP_WAVE_FAR_ALONG,
} from '../draw';
import utility from '../util';
import { assert, toFixed } from 'utilities';
import type {
  RelativeBox,
  RenderPath,
  RenderOptions,
  RenderOptionStyles,
} from 'application/render/render.types';
import { UsageInMacromolecule } from 'application/render/render.constants';
import { MonomerMicromolecule } from 'domain/entities/monomerMicromolecule';
import { type AttachmentPointName, attachmentPointNames } from 'domain/types';
import { getAttachmentPointLabel } from 'domain/helpers/attachmentPointCalculations';
import { VALENCE_MAP } from 'application/render/restruct/constants';
import { getAttachmentPointTooltip } from 'domain/helpers/attachmentPointTooltips';
import { ShowHydrogenLabels } from './showHydrogenLabels';
import type { ReBondEndpoint } from './rebondEndpoint';

interface ElementAttribute {
  text: string;
  path: RenderPath;
  rbb: RelativeBox;
  background?: Element;
}

const StereoLabelMinOpacity = 0.3;
const DEFAULT_ATOM_COLOR = '#000';
const DEFAULT_STEREO_COLOR = '#000';

type StereoLabelView = {
  // Raphael paths: the hover rectangle, plus the label itself once moved.
  path: RaphaelSet;
  rectangle: Element;
  // Drawn label box in model units, for hit-testing.
  box: Box2Abs;
};

type PaperBox = { x: number; y: number; width: number; height: number };
const MAX_LABEL_LENGTH = 8;
const monomerAttachmentPointNames = new Set(attachmentPointNames);

export enum ShowHydrogenLabelNames {
  Off = 'Off',
  Hetero = 'Hetero',
  Terminal = 'Terminal',
  TerminalAndHetero = 'Terminal and Hetero',
  On = 'On',
}

class ReAtom extends ReObject implements ReBondEndpoint {
  a: Atom;
  showLabel: boolean;
  showInfoLabel: boolean;
  hydrogenOnTheLeft: boolean;
  color: string;
  component: number;
  label?: ElementAttribute;
  infoLabel?: string;
  cip?: {
    // Raphael paths
    path: RaphaelSet;
    text: Element;
    rectangle: Element;
    // Drawn label box in model units, for hit-testing.
    box: Box2Abs;
  };

  // The enhanced-stereo label (&n, orn, abs), when shown.
  stereo?: StereoLabelView;

  static isSelectable(): boolean {
    return true;
  }

  private expandedMonomerAttachmentPoints?: Element | null;

  // Number of visel.boxes entries that belong to the atom's own label
  // (symbol, implicit H, isotope, radical, charge, …), recorded right
  // before the aam/stereo/query annotation is added to the visel.
  // Selection/hover contours union only these boxes instead of the full
  // visel bounding box, otherwise the contour ends up sized/positioned
  // around the annotation text instead of the atom label (see #3946).
  // Reading a slice of visel.boxes (rather than caching a Box2Abs) keeps
  // this correct even when the visel is translated/rotated in place
  // (e.g. dragging a fragment) without a full atom redraw.
  private labelBoxCount = 0;

  constructor(atom: Atom) {
    super('atom');
    this.a = atom; // TODO rename a to item
    this.showLabel = false;
    this.showInfoLabel = false;

    this.hydrogenOnTheLeft = false;

    this.color = '#000000';
    this.component = -1;
  }

  getVBoxObj(render: Render): Box2Abs | null {
    return this.visel.boundingBox
      ? ReObject.prototype.getVBoxObj.call(this, render)
      : new Box2Abs(this.a.pp, this.a.pp);
  }

  drawHover(render: Render, shouldDrawOutline = true) {
    const returnValue = this.makeHoverPlate(render, shouldDrawOutline);

    render.ctab.addReObjectPath(LayerMap.atom, this.visel, returnValue);
    this.attachHighlightTriggerForAttachmentPointAtom(returnValue, render);
    this.drawHoverForPotentialAttachmentPointAtomsInMonomerCreationWizard(
      render,
      shouldDrawOutline,
    );

    return returnValue;
  }

  private attachHighlightTriggerForAttachmentPointAtom(
    hoverElement: Element | null,
    render: Render,
  ) {
    if (!render.monomerCreationState) {
      return;
    }

    const atomId = render.ctab.molecule.atoms.keyOf(this.a);
    if (atomId === null) {
      return;
    }

    const { assignedAttachmentPoints } = render.monomerCreationState;

    const attachmentPointEntry = [...assignedAttachmentPoints.entries()].find(
      ([, atomsPair]) => {
        const [attachmentAtomId, leavingAtomId] = atomsPair;
        return attachmentAtomId === atomId || leavingAtomId === atomId;
      },
    );

    if (!attachmentPointEntry || !hoverElement) {
      return;
    }
    const [attachmentPointName] = attachmentPointEntry;
    hoverElement.hover(
      () => {
        globalThis.dispatchEvent(
          new CustomEvent<AttachmentPointName>(
            'highlightAttachmentPointControls',
            {
              detail: attachmentPointName,
            },
          ),
        );
      },
      () => {
        globalThis.dispatchEvent(
          new CustomEvent<AttachmentPointName>(
            'resetHighlightAttachmentPointControls',
            {
              detail: attachmentPointName,
            },
          ),
        );
      },
    );
  }

  private drawHoverForPotentialAttachmentPointAtomsInMonomerCreationWizard(
    render: Render,
    shouldDrawOutline = true,
  ) {
    if (!render.monomerCreationState || !shouldDrawOutline) {
      return;
    }

    const { potentialAttachmentPoints, assignedAttachmentPoints } =
      render.monomerCreationState;
    const atomId = render.ctab.molecule.atoms.keyOf(this.a);

    if (atomId === null) {
      return;
    }

    const potentialLeavingGroups = [...potentialAttachmentPoints.values()];

    const isAtomInAssignedAttachmentPoint = [
      ...assignedAttachmentPoints.values(),
    ].some((atomsPair) => {
      const [attachmentAtomId, leavingAtomId] = atomsPair;
      return attachmentAtomId === atomId || leavingAtomId === atomId;
    });

    if (isAtomInAssignedAttachmentPoint) {
      return;
    }

    const isPotentialAttachmentPointAtom =
      potentialAttachmentPoints.has(atomId) ||
      this.a.implicitH > 0 ||
      potentialLeavingGroups.some((leavingAtomIds) =>
        leavingAtomIds.has(atomId),
      );
    if (!isPotentialAttachmentPointAtom) {
      return;
    }

    const path = this.makeHighlightePlate(render.ctab, {
      stroke: '#43B5C0',
      'stroke-dasharray': '- ',
    });
    render.ctab.addReObjectPath(LayerMap.atom, this.visel, path);
  }

  setHover(isHovered: boolean, render: Render, shouldDrawOutline = true) {
    super.setHover(isHovered, render, shouldDrawOutline);

    if (!isHovered || this.selected) {
      this.expandedMonomerAttachmentPoints?.hide();

      return;
    }

    if (this.expandedMonomerAttachmentPoints?.removed) {
      this.expandedMonomerAttachmentPoints = undefined;
    }

    if (this.expandedMonomerAttachmentPoints) {
      this.expandedMonomerAttachmentPoints.show();
    } else {
      this.expandedMonomerAttachmentPoints =
        this.makeMonomerAttachmentPointHighlightPlate(render);
    }

    return this.hover;
  }

  public makeMonomerAttachmentPointHighlightPlate(render: Render) {
    const restruct = render.ctab;
    const struct = restruct.molecule;
    const aid = struct.atoms.keyOf(this.a) ?? undefined;
    const sgroup = struct.getGroupFromAtomId(aid);

    if (!(sgroup instanceof MonomerMicromolecule)) {
      return;
    }

    let style: RenderOptionStyles | undefined;

    if (Atom.isSuperatomAttachmentAtom(struct, aid)) {
      style = { fill: 'none', stroke: '#4da3f8', 'stroke-width': '2px' };
    }

    if (Atom.isSuperatomLeavingGroupAtom(struct, aid)) {
      style = {
        fill: '#fff8c5',
        stroke: '#f8dc8f',
        'stroke-width': '2px',
      };
    }

    if (!style) {
      return;
    }

    const path = this.makeHighlightePlate(restruct, style, -4);

    restruct.addReObjectPath(LayerMap.atom, this.visel, path);

    return path;
  }

  // Same coordinate transform as ReObject.prototype.getVBoxObj, but applied
  // to the union of only the atom's own label boxes rather than the full
  // visel bounding box (which also includes the aam/stereo/query
  // annotation).
  private getLabelVBoxObj(render: Render): Box2Abs | null {
    const labelBoxes = this.visel.boxes.slice(0, this.labelBoxCount);
    if (labelBoxes.length === 0) {
      return this.getVBoxObj(render);
    }
    let vbox = labelBoxes
      .slice(1)
      .reduce((union, box) => Box2Abs.union(union, box), labelBoxes[0]);
    if (render.options.offset) {
      vbox = vbox.translate(render.options.offset.negated());
    }
    return vbox.transform(Scale.canvasToModel, render.options);
  }

  getLabeledSelectionContour(render: Render, highlightPadding = 0) {
    const { paper, ctab: restruct, options } = render;
    const { fontszInPx, radiusScaleFactor } = options;
    const padding = fontszInPx * radiusScaleFactor + highlightPadding;
    const radius = fontszInPx * radiusScaleFactor * 2 + highlightPadding;
    const box = this.getLabelVBoxObj(restruct.render);
    if (!box) {
      return this.getUnlabeledSelectionContour(render, highlightPadding);
    }
    const ps1 = Scale.modelToCanvas(box.p0, restruct.render.options);
    const ps2 = Scale.modelToCanvas(box.p1, restruct.render.options);
    const width = ps2.x - ps1.x;
    const height = ps2.y - ps1.y;
    return paper.rect(
      ps1.x - padding,
      ps1.y - padding,
      width + padding * 2,
      height + padding * 2,
      radius,
    );
  }

  getUnlabeledSelectionContour(render: Render, highlightPadding = 0) {
    const { paper, options } = render;
    const { atomSelectionPlateRadius } = options;
    const ps = Scale.modelToCanvas(this.a.pp, options);
    return paper.circle(
      ps.x,
      ps.y,
      atomSelectionPlateRadius + highlightPadding,
    );
  }

  getSelectionContour(render: Render, highlightPadding = 0) {
    const hasLabel =
      (this.a.pseudo?.length > 1 && !getQueryAttributesText(this)) ||
      (this.showLabel && this.a.implicitH !== 0) ||
      this.a.atomList !== null;

    return hasLabel
      ? this.getLabeledSelectionContour(render, highlightPadding)
      : this.getUnlabeledSelectionContour(render, highlightPadding);
  }

  private readonly isPlateShouldBeHidden = (atom: Atom, render: Render) => {
    const sgroups = render.ctab.sgroups;
    const functionalGroups = render.ctab.molecule.functionalGroups;
    const struct = render.ctab.molecule;
    const atomId = struct.atoms.keyOf(atom) as number;

    return (
      FunctionalGroup.isAtomInContractedFunctionalGroup(
        atom,
        sgroups,
        functionalGroups,
      ) || Atom.isHiddenLeavingGroupAtom(struct, atomId)
    );
  };

  private readonly makeHighlightePlate = (
    restruct: ReStruct,
    style: RenderOptionStyles,
    highlightPadding = -2,
  ) => {
    const atom = this.a;
    const { render } = restruct;
    return this.isPlateShouldBeHidden(atom, render)
      ? null
      : this.getSelectionContour(render, highlightPadding).attr(style);
  };

  makeHoverPlate(render: Render, shouldDrawOutline = true) {
    const atom = this.a;
    const { options } = render;
    if (this.isPlateShouldBeHidden(atom, render)) {
      return null;
    }

    return this.getSelectionContour(render).attr(
      shouldDrawOutline
        ? options.hoverStyle
        : { fill: options.hoverStyle.fill, stroke: 'none' },
    );
  }

  makeSelectionPlate(restruct: ReStruct) {
    const atom = this.a;
    const { render } = restruct;
    const { options } = render;

    return this.isPlateShouldBeHidden(atom, render)
      ? null
      : this.getSelectionContour(render).attr(options.selectionStyle);
  }

  // Keep atom available in DOM for tests even when the label is hidden
  private createInvisibleAtomTarget(
    restruct: ReStruct,
    render: Render,
    position: Vec2,
  ) {
    const invisibleAtomTarget = this.getSelectionContour(render).attr({
      opacity: 0,
      fill: DEFAULT_ATOM_COLOR,
      stroke: 'none',
      'stroke-width': 0,
    });

    restruct.addReObjectPath(
      LayerMap.data,
      this.visel,
      invisibleAtomTarget,
      position,
    );

    return invisibleAtomTarget;
  }

  private getRatio(
    renderOptions: RenderOptions,
    bondLength: number | null,
  ): number {
    const DEFAULT_BOND_LENGTH = 40;
    const DEFAULT_SUB_FONT_SIZE = 13;
    const subFontSize = renderOptions.fontszsubInPx ?? DEFAULT_SUB_FONT_SIZE;
    if (!bondLength) return 1;

    const DEFAULT_PROPORTION = DEFAULT_BOND_LENGTH / DEFAULT_SUB_FONT_SIZE;
    const currentProportion = bondLength / subFontSize;

    return Math.min(currentProportion / DEFAULT_PROPORTION, 1);
  }

  /**
  if atom is rendered as Abbreviation: O, NH, ...
  In this case we need to shift the bond render start position to free space for Atom,
  same for the Attachment point
  */
  getShiftedSegmentPosition(
    renderOptions: RenderOptions,
    direction: Vec2,
    _atomPosition?: Vec2,
    bondLength: number | null = null,
  ): Vec2 {
    const atomPosition = Scale.modelToCanvas(
      _atomPosition ?? this.a.pp,
      renderOptions,
    );
    let atomSymbolShift = 0;
    const extensions = this.visel.exts;
    const ratio = this.getRatio(renderOptions, bondLength);
    for (const extension of extensions) {
      const box = extension.translate(atomPosition);
      const shiftRayBox = utility.shiftRayBox(atomPosition, direction, box);
      const shift = shiftRayBox * ratio;
      atomSymbolShift = Math.max(atomSymbolShift, shift);
    }

    // A wide/multi-part label (e.g. an atom list, or several combined
    // properties like isotope+charge+valence) can otherwise compute a shift
    // larger than the bond itself, pushing the endpoint past the other atom
    // and making the bond look detached from the structure (#3508). Never
    // consume more than half the bond, so the two endpoints can't cross.
    if (bondLength) {
      const maxShift = Math.max(
        bondLength / 2 - 3 * renderOptions.lineWidth,
        0,
      );
      atomSymbolShift = Math.min(atomSymbolShift, maxShift);
    }

    return atomSymbolShift > 0
      ? atomPosition.addScaled(
          direction,
          atomSymbolShift + 3 * renderOptions.lineWidth,
        )
      : atomPosition;
  }

  hasAttachmentPoint(): boolean {
    return Boolean(this.a.attachmentPoints);
  }

  show(restruct: ReStruct, aid: number, options: RenderOptions): void {
    // Drop the last label so an atom drawn without one has no box to hit.
    this.cip = undefined;
    this.stereo = undefined;
    const struct = restruct.molecule;
    const atom = struct.atoms.get(aid);
    if (!atom) {
      return;
    }
    const sgroups = struct.sgroups;
    const functionalGroups = struct.functionalGroups;
    const render = restruct.render;
    const ps = Scale.modelToCanvas(this.a.pp, render.options);
    const sgroup = restruct.molecule.getGroupFromAtomId(aid);

    if (
      FunctionalGroup.isAtomInContractedFunctionalGroup(
        atom,
        sgroups,
        functionalGroups,
      )
    ) {
      if (sgroup) {
        const { atomId: contractedAtomId, position: contractedPosition } =
          sgroup.getContractedPosition(restruct.molecule);
        const isPositionAtom = contractedAtomId === aid;
        if (isPositionAtom) {
          // contractedPosition is geometric center for regular SGroups;
          // MonomerMicromolecule.getContractedPosition overrides it to sgroup.pp.
          const position = Scale.modelToCanvas(
            contractedPosition,
            render.options,
          );
          const fontFamily = options.font.substr(
            options.font.indexOf(' ') + 1,
            options.font.length,
          );
          const sGroupName = sgroup.superatomLabel;
          const path = render.paper
            .text(position.x, position.y, sGroupName)
            .attr({
              'font-weight': 700,
              'font-size': options.fontszInPx,
              'font-family': fontFamily,
            });

          path.node?.setAttribute('data-testid', 's-group-label');
          path.node?.setAttribute('data-label-text', sGroupName);
          path.node?.setAttribute('data-sgroup-id', String(sgroup.id));
          path.node?.setAttribute('data-sgroup-name', sGroupName);
          path.node?.setAttribute('data-sgroup-type', String(sgroup.type));

          restruct.addReObjectPath(
            LayerMap.data,
            this.visel,
            path,
            position,
            true,
          );
        }
        return;
      }
    }

    if (Atom.isHiddenLeavingGroupAtom(struct, aid)) {
      return;
    }

    this.hydrogenOnTheLeft = shouldHydrogenBeOnLeft(restruct.molecule, this);
    this.showLabel = isLabelVisible(restruct, render.options, this);
    this.color = 'black'; // reset color

    let delta = 0;
    let rightMargin = 0;
    let leftMargin = 0;
    let implh = 0;
    let isHydrogen = false;
    let label: ElementAttribute | undefined;
    let index: ElementAttribute | undefined;

    if (this.showLabel) {
      const data = buildLabel(this, render.paper, ps, options, aid, sgroup);
      delta = 0.5 * options.lineWidth;
      label = data.label;
      rightMargin = data.rightMargin;
      leftMargin = data.leftMargin;
      implh = Math.floor(this.a.implicitH);
      isHydrogen = label.text === 'H';

      if (label.background) {
        restruct.addReObjectPath(
          LayerMap.data,
          this.visel,
          label.background,
          ps,
          true,
        );
      }
      restruct.addReObjectPath(LayerMap.data, this.visel, label.path, ps, true);
    }

    if (options.showAtomIds) {
      const text = aid.toString();
      let idPos = this.hydrogenOnTheLeft
        ? Vec2.lc(ps, 1, new Vec2({ x: -2, y: 0, z: 0 }), 6)
        : Vec2.lc(ps, 1, new Vec2({ x: 2, y: 0, z: 0 }), 6);
      if (this.showLabel) {
        idPos = Vec2.lc(idPos, 1, new Vec2({ x: 1, y: -3, z: 0 }), 6);
      }
      const path = render.paper.text(idPos.x, idPos.y, text).attr({
        font: options.font,
        'font-size': options.fontszsubInPx,
        fill: '#070',
      });
      const rbb = utility.relBox(path.getBBox());
      draw.recenterText(path, rbb);
      index = { text, path, rbb };
      restruct.addReObjectPath(LayerMap.indices, this.visel, index.path, ps);
    }

    if (this.showLabel) {
      let hydroIndex: ElementAttribute | null = null;
      if (isHydrogen && implh > 0) {
        hydroIndex = showHydroIndex(this, render, implh, rightMargin);
        rightMargin += hydroIndex.rbb.width + delta;
        restruct.addReObjectPath(
          LayerMap.data,
          this.visel,
          hydroIndex.path,
          ps,
          true,
        );
      }

      if (this.a.radical !== 0) {
        const radical = showRadical(this, render);
        restruct.addReObjectPath(
          LayerMap.data,
          this.visel,
          radical.path,
          ps,
          true,
        );
      }
      if (this.a.isotope !== null) {
        const isotope = showIsotope(this, render, leftMargin);
        leftMargin -= isotope.rbb.width + delta;
        restruct.addReObjectPath(
          LayerMap.data,
          this.visel,
          isotope.path,
          ps,
          true,
        );
      }
      const isPreviewMode =
        options.usageInMacromolecule === UsageInMacromolecule.MonomerPreview ||
        options.usageInMacromolecule === UsageInMacromolecule.BondPreview ||
        options.usageInMacromolecule ===
          UsageInMacromolecule.MonomerConnectionsModal ||
        options.usageInMacromolecule ===
          UsageInMacromolecule.InsertionConnectionsModal ||
        (options.usageInMacromolecule === undefined && !sgroup);
      // can not use Atom.isSuperatomLeavingGroupAtom here, because in preview model there is no sgroups
      const isLeavingGroupAtom =
        this.a.rglabel !== null && this.a.rglabel !== 0;

      const shouldHideHydrogenInPreview = isPreviewMode && isLeavingGroupAtom;

      if (
        !isHydrogen &&
        !shouldHideHydrogenInPreview &&
        implh > 0 &&
        !this.a.alias &&
        shouldDisplayHydrogen(struct, this, options.showHydrogenLabels)
      ) {
        const data = showHydrogen(this, render, implh, {
          hydroIndex,
          rightMargin,
          leftMargin,
        });
        const hydrogen = data.hydrogen;
        hydroIndex = data.hydroIndex;
        rightMargin = data.rightMargin;
        leftMargin = data.leftMargin;
        restruct.addReObjectPath(
          LayerMap.data,
          this.visel,
          hydrogen.path,
          ps,
          true,
        );
        if (hydroIndex != undefined) {
          restruct.addReObjectPath(
            LayerMap.data,
            this.visel,
            hydroIndex.path,
            ps,
            true,
          );
        }
      }
      if (this.a.charge === 0) {
        this.a.charge = null;
      }
      if (this.a.charge && options.showCharge) {
        const charge = showCharge(this, render, rightMargin);
        rightMargin += charge.rbb.width + delta;
        restruct.addReObjectPath(
          LayerMap.data,
          this.visel,
          charge.path,
          ps,
          true,
        );
      }
      if (this.a.explicitValence >= 0 && options.showValence) {
        const valence = showExplicitValence(this, render, rightMargin);
        rightMargin += valence.rbb.width + delta;
        restruct.addReObjectPath(
          LayerMap.data,
          this.visel,
          valence.path,
          ps,
          true,
        );
      }

      if (this.a.badConn && options.showValenceWarnings) {
        const warning = showWarning(this, render, leftMargin, rightMargin);
        restruct.addReObjectPath(
          LayerMap.warnings,
          this.visel,
          warning.path,
          ps,
          true,
        );
      }
      if (index && label) {
        pathAndRBoxTranslate(
          index.path,
          index.rbb,
          -0.5 * label.rbb.width - 0.5 * index.rbb.width - delta,
          0.3 * label.rbb.height,
        );
      }
    }

    if (render.monomerCreationState) {
      const {
        assignedAttachmentPoints: allAssignedAttachmentPoints,
        visibleAssignedAttachmentPoints,
        problematicAttachmentPoints,
        problematicAtoms,
        connectionAttachmentPoints,
      } = render.monomerCreationState;
      // When visibleAssignedAttachmentPoints is set, only that subset is drawn;
      // otherwise all assigned attachment points are shown.
      const assignedAttachmentPoints =
        visibleAssignedAttachmentPoints ?? allAssignedAttachmentPoints;
      const restruct = render.ctab;
      const struct = restruct.molecule;
      const aid = struct.atoms.keyOf(this.a);

      if (aid !== null) {
        const [attachmentAtoms, leavingGroups] = [
          ...assignedAttachmentPoints.values(),
        ].reduce(
          (acc, currentPair) => {
            const attachmentAtomId = currentPair[0];
            acc[0].add(attachmentAtomId);

            const leavingAtomId = currentPair[1];
            acc[1].add(leavingAtomId);
            return acc;
          },
          [new Set<number>(), new Set<number>()] as [Set<number>, Set<number>],
        );

        let style: RenderOptionStyles | undefined;
        if (attachmentAtoms.has(aid)) {
          style = { fill: 'none', stroke: '#4da3f8', 'stroke-width': '2px' };
        } else if (leavingGroups.has(aid)) {
          style = {
            fill: '#fff8c5',
            stroke: '#f8dc8f',
            'stroke-width': '2px',
          };
        }

        if (style) {
          const path = this.makeHighlightePlate(restruct, style, -4);
          restruct.addReObjectPath(LayerMap.atom, this.visel, path);
        }

        if (problematicAtoms?.has(aid)) {
          const path = this.makeHighlightePlate(
            restruct,
            {
              fill: 'none',
              stroke: '#F40724',
              'stroke-width': '2px',
            },
            -4,
          );
          restruct.addReObjectPath(LayerMap.atom, this.visel, path);
        }

        const attachmentPointName = [...assignedAttachmentPoints.keys()].find(
          (key) => {
            const atomsPair = assignedAttachmentPoints.get(key);
            assert(atomsPair);
            return atomsPair[1] === aid;
          },
        );

        if (attachmentPointName) {
          const atomsPair = assignedAttachmentPoints.get(attachmentPointName);
          assert(atomsPair);
          const [attachmentAtomId, leavingGroupAtomId] = atomsPair;

          const attachmentAtom = struct.atoms.get(attachmentAtomId);
          const leavingGroupAtom = struct.atoms.get(leavingGroupAtomId);

          assert(attachmentAtom);
          assert(leavingGroupAtom);

          const attachmentPos = attachmentAtom.pp;
          const leavingGroupPos = leavingGroupAtom.pp;
          const direction = leavingGroupPos.sub(attachmentPos).normalized();

          // Use getShiftedSegmentPosition to account for atom label extent
          const shiftedPos = this.getShiftedSegmentPosition(
            render.options,
            direction,
            leavingGroupPos,
          );
          const labelPos = shiftedPos.addScaled(direction, 8);

          const isProblematic =
            problematicAttachmentPoints.has(attachmentPointName);

          const rLabelElement = render.paper
            .text(labelPos.x, labelPos.y, attachmentPointName)
            .attr({
              font: options.font,
              'font-size': options.fontszsubInPx,
              fill: isProblematic ? '#F40724' : '#333333',
              'font-weight': '700',
              cursor: 'pointer',
            });

          const selectedClass =
            render.monomerCreationState?.selectedMonomerClass;
          const apTooltip = getAttachmentPointTooltip(
            selectedClass,
            attachmentPointName,
          );
          if (apTooltip) {
            addTooltip(rLabelElement.node, apTooltip);
          }

          const labelBBox = rLabelElement.getBBox();
          const bgRadius = Math.max(labelBBox.width, labelBBox.height) / 2 + 5;
          const background = render.paper
            .circle(labelPos.x, labelPos.y, bgRadius)
            .attr({
              fill: '#167782',
              stroke: 'none',
              cursor: 'pointer',
              opacity: 0,
            });

          if (apTooltip) {
            background.node?.setAttribute('data-tooltip', apTooltip);
          }

          if (isProblematic) {
            background.attr({
              fill: 'none',
              stroke: '#F40724',
              'stroke-width': '2px',
              opacity: 1,
            });
          }

          // Create a group for the label and background
          const labelGroup = render.paper.set();
          labelGroup.push(background, rLabelElement);

          labelGroup.forEach((element: Element) => {
            element.node?.setAttribute(
              'data-attachment-point-alias',
              attachmentPointName,
            );
            element.node?.setAttribute(
              'data-testid',
              'monomer-attachment-point',
            );
          });

          // Add hover handlers
          labelGroup.hover(
            // Mouse enter
            () => {
              assert(render.monomerCreationState);

              if (
                isProblematic ||
                render.monomerCreationState.clickedAttachmentPoint ===
                  attachmentPointName
              ) {
                return;
              }

              background.attr({ opacity: 1 });
              rLabelElement.attr({ fill: '#ffffff' });

              globalThis.dispatchEvent(
                new CustomEvent<AttachmentPointName>(
                  'highlightAttachmentPointControls',
                  {
                    detail: attachmentPointName,
                  },
                ),
              );
            },
            // Mouse leave
            () => {
              assert(render.monomerCreationState);

              if (
                isProblematic ||
                render.monomerCreationState.clickedAttachmentPoint ===
                  attachmentPointName
              ) {
                return;
              }

              background.attr({ opacity: 0 });
              rLabelElement.attr({ fill: '#333333' });

              globalThis.dispatchEvent(
                new CustomEvent<AttachmentPointName>(
                  'resetHighlightAttachmentPointControls',
                  {
                    detail: attachmentPointName,
                  },
                ),
              );
            },
          );

          labelGroup.mousedown((event: PointerEvent) => {
            event.stopPropagation();

            // Right-click
            if (event.button !== 2) {
              return;
            }

            assert(render.monomerCreationState);

            render.monomerCreationState.clickedAttachmentPoint =
              attachmentPointName;

            background.attr({ opacity: 1 });
            rLabelElement.attr({ fill: '#ffffff' });
          });

          restruct.addReObjectPath(
            LayerMap.data,
            this.visel,
            labelGroup,
            ps,
            false,
          );
        }

        // Render connection (readonly) attachment points — blue circle around
        // the connection atom, same visual style as regular attachment atoms
        // but without an R-label. Hover syncs with the panel row.
        if (connectionAttachmentPoints) {
          const isConnectionAtom = [
            ...connectionAttachmentPoints.values(),
          ].some(([connectionAtomId]) => connectionAtomId === aid);

          if (isConnectionAtom && !problematicAtoms?.has(aid)) {
            // Draw the same blue outline ring used for regular attachment atoms
            const ringPath = this.makeHighlightePlate(
              restruct,
              {
                fill: 'none',
                stroke: '#4da3f8',
                'stroke-width': '2px',
              },
              -4,
            );
            restruct.addReObjectPath(LayerMap.atom, this.visel, ringPath);

            // Invisible hit-area circle for hover detection, centred on the
            // atom's screen-space position (ps is already computed above)
            const hitArea = render.paper.circle(ps.x, ps.y, 10).attr({
              fill: '#4da3f8',
              stroke: 'none',
              opacity: 0,
              cursor: 'pointer',
            });

            // Find the AP name(s) for this connection atom to drive panel sync
            const connectionApNames = [...connectionAttachmentPoints.entries()]
              .filter(([, [caid]]) => caid === aid)
              .map(([apName]) => apName);

            hitArea.hover(
              () => {
                hitArea.attr({ opacity: 0.15 });
                connectionApNames.forEach((apName) => {
                  globalThis.dispatchEvent(
                    new CustomEvent<AttachmentPointName>(
                      'highlightAttachmentPointControls',
                      { detail: apName },
                    ),
                  );
                });
              },
              () => {
                hitArea.attr({ opacity: 0 });
                connectionApNames.forEach((apName) => {
                  globalThis.dispatchEvent(
                    new CustomEvent<AttachmentPointName>(
                      'resetHighlightAttachmentPointControls',
                      { detail: apName },
                    ),
                  );
                });
              },
            );

            restruct.addReObjectPath(
              LayerMap.data,
              this.visel,
              hitArea,
              ps,
              false,
            );
          }
        }
      }
    }

    // draw hover after label is calculated
    this.setHover(this.hover, render);

    // Record how many boxes belong to the label itself before the
    // aam/stereo/query annotation below is added to the visel, so
    // selection/hover contours can be sized around the label instead of
    // the annotation.
    this.labelBoxCount = this.visel.boxes.length;

    const stereoLabel = this.a.stereoLabel; // Enhanced Stereo
    const aamText = getAamText(this);
    const customQueryText = checkIsSmartPropertiesExist(this.a)
      ? getOnlyQueryAttributesCustomQuery(this.a)
      : getQueryAttributesText(this);
    let shortenCustomQueryText = customQueryText;
    let customQueryTooltipText: string | undefined;

    if (shortenCustomQueryText.length > MAX_LABEL_LENGTH) {
      customQueryTooltipText = shortenCustomQueryText;
      shortenCustomQueryText = `${shortenCustomQueryText.substring(
        0,
        MAX_LABEL_LENGTH,
      )}...`;
    }

    // we render them together to avoid possible collisions

    const fragmentId = Number(this.a.fragment);
    // TODO: fragment should not be null
    const fragment = restruct.molecule.frags.get(fragmentId);

    const shouldShowStereoLabel = shouldDisplayStereoLabel(
      stereoLabel,
      options.stereoLabelStyle,
      options.ignoreChiralFlag,
      fragment?.enhancedStereoFlag,
    );

    let text = shouldShowStereoLabel ? `${stereoLabel}\n` : '';

    if (shortenCustomQueryText.length > 0) {
      text += `${shortenCustomQueryText}\n`;
    }

    if (aamText.length > 0) {
      text += `.${aamText}.`;
    }

    if (text.length > 0) {
      const element = Elements.get(this.a.label);
      const aamPath = render.paper.text(ps.x, ps.y, text).attr({
        font: options.font,
        'font-size': options.fontszsubInPx,
        fill:
          element && options.atomColoring
            ? ElementColor[this.a.label]
            : DEFAULT_ATOM_COLOR,
      });
      const aamBox = utility.relBox(aamPath.getBBox());
      draw.recenterText(aamPath, aamBox);
      const visel = this.visel;
      let t = 3;
      let direction = this.bisectLargestSector(restruct.molecule);
      // estimate the shift to clear the atom label
      for (const extension of visel.exts) {
        t = Math.max(
          t,
          utility.shiftRayBox(ps, direction, extension.translate(ps)),
        );
      }
      // estimate the shift backwards to account for the size of the aam/query text box itself
      t += utility.shiftRayBox(
        ps,
        direction.negated(),
        Box2Abs.fromRelBox(aamBox),
      );

      let perpShift = new Vec2(0, 0);

      if (
        this.hasAttachmentPoint() &&
        this.a.attachmentPoints !== AttachmentPoints.BothSides &&
        this.a.neighbors.length > 1
      ) {
        perpShift = computeLateralApLabelShift(
          ps,
          direction,
          8 + t,
          aamBox.width,
          aamBox.height,
          options.microModeScale,
          visel.exts,
        );
      }

      direction = direction.scaled(8 + t);
      pathAndRBoxTranslate(
        aamPath,
        aamBox,
        direction.x + perpShift.x,
        direction.y + perpShift.y,
      );
      // Before addReObjectPath, which shifts the block by the scroll offset.
      this.stereo = showEnhancedStereoLabel(restruct, this.visel, aamPath, {
        label: stereoLabel,
        isShown: shouldShowStereoLabel,
        offset: this.a.stereoLabelOffset,
        aid,
      });
      restruct.addReObjectPath(LayerMap.data, this.visel, aamPath, ps, true);

      if (customQueryTooltipText) {
        addTooltip(aamPath.node, customQueryTooltipText);
      }
    }

    // Checking whether atom is highlighted and what's the last color
    const highlights = restruct.molecule.highlights;
    let isHighlighted = false;
    let highlightColor = '';
    let hasHighlightOutline = false;
    highlights.forEach((highlight) => {
      const hasCurrentHighlight = highlight.atoms?.includes(aid);
      isHighlighted = isHighlighted || hasCurrentHighlight;
      if (!hasCurrentHighlight) {
        return;
      }

      highlightColor = highlight.color;
      hasHighlightOutline = highlight.outline;
    });

    // Drawing highlight. Outline highlights (#9441) are drawn as a single
    // merged contour by ReStruct.showHighlightOutlines, so skip them here;
    // only filled (active-tab) highlights are drawn per-atom.
    if (isHighlighted && !hasHighlightOutline) {
      const style: RenderOptionStyles = {
        fill: highlightColor,
        stroke: 'none',
      };

      const path = this.makeHighlightePlate(restruct, style);
      restruct.addReObjectPath(LayerMap.hovering, this.visel, path);
    }

    if (atom.cip) {
      const paper = render.paper;
      const options = render.options;
      const ps = Scale.modelToCanvas(this.a.pp, options);

      const cipText = paper.text(ps.x, ps.y, `(${this.a.cip})`).attr({
        font: options.font,
        'font-size': Math.floor(options.fontszInPx * 0.8),
        'pointer-events': 'none',
      });
      const cipTextBBox = cipText.getBBox();

      const rect = paper
        .rect(
          cipTextBBox.x - 1,
          cipTextBBox.y - 1,
          cipTextBBox.width + 2,
          cipTextBBox.height + 2,
          3,
          3,
        )
        .attr({ stroke: 'none' });

      const cipGroup = paper.set();
      cipGroup.push(rect, cipText);
      const cipGroupRelativeBox = utility.relBox(cipGroup.getBBox());

      let baseDistance = 3;
      const direction = this.bisectLargestSector(render.ctab.molecule);
      for (const extension of this.visel.exts) {
        baseDistance = Math.max(
          baseDistance,
          utility.shiftRayBox(ps, direction, extension.translate(ps)),
        );
      }
      const shiftDistance =
        baseDistance +
        utility.shiftRayBox(
          ps,
          direction.negated(),
          Box2Abs.fromRelBox(cipTextBBox),
        );
      const shiftVector = utility.addLabelOffset(
        direction.scaled(3 + shiftDistance),
        atom.cipLabelOffset,
        options.microModeScale,
      );
      pathAndRBoxTranslate(
        cipGroup,
        cipGroupRelativeBox,
        shiftVector.x,
        shiftVector.y,
      );
      // Read before addReObjectPath shifts the path by the scroll offset.
      const cipBox = utility.canvasBoxToModel(cipGroup.getBBox(), options);

      render.ctab.addReObjectPath(
        LayerMap.additionalInfo,
        this.visel,
        cipGroup,
        ps,
        false,
      );

      this.cip = {
        path: cipGroup,
        text: cipText,
        rectangle: rect,
        box: cipBox,
      };
      utility.setCipLabelTestIds(cipText, 'data-atom-id', aid);
    }

    if (this.showLabel && this.showInfoLabel) {
      const path = render.paper.text(ps.x, ps.y, this.infoLabel).attr({
        font: options.font,
        'font-size': options.fontszsubInPx * 0.75,
        fill: '#309BBF',
      });

      const bbTooltip = path.getBBox();
      const paddingX = 5;
      const paddingY = 2;

      const halfWidthInfoLabel = bbTooltip.width / 2 + paddingX;
      const halfHeightInfoLabel = bbTooltip.height / 2 + paddingY;

      path.translateAbs(
        rightMargin + halfWidthInfoLabel,
        -path.getBBox().height / 2 - halfHeightInfoLabel,
      );

      const rect = render.paper
        .rect(
          bbTooltip.x - paddingX,
          bbTooltip.y - paddingY,
          bbTooltip.width + paddingX * 2,
          bbTooltip.height + paddingY * 2,
          6,
        )
        .attr({ fill: '#CDF1FC', stroke: 'none' });

      restruct.addReObjectPath(
        LayerMap.data,
        this.visel,
        [rect, path],
        ps,
        true,
      );
    }

    const atomElement =
      label?.path ?? this.createInvisibleAtomTarget(restruct, render, ps);

    atomElement?.node?.setAttribute('data-testid', 'atom');
    atomElement?.node?.setAttribute(
      'data-atom-id',
      String(restruct.molecule.atoms.keyOf(this.a ?? '')),
    );
    atomElement?.node?.setAttribute(
      'data-atom-type',
      String(getAtomType(this.a)),
    );
    atomElement?.node?.setAttribute(
      'data-atomLabel',
      String(this.a.label ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomCharge',
      String(this.a.charge ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomIsotopeAtomicMass',
      String(this.a.isotope ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomValence',
      String(this.a.valence ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomRadical',
      String(this.a.radical ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomRingBondCount',
      String(this.a.ringBondCount ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomHCount',
      String(this.a.hCount ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomSubstitutionCount',
      String(this.a.substitutionCount ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomUnsaturated',
      String(this.a.unsaturatedAtom ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomAromaticity',
      String(this.a.queryProperties.aromaticity ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomImplicitHCount',
      String(this.a.implicitHCount ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomRingMembership',
      String(this.a.queryProperties.ringMembership ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomRingSize',
      String(this.a.queryProperties.ringSize ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomConnectivity',
      String(this.a.queryProperties.connectivity ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomChirality',
      String(this.a.queryProperties.chirality ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomInversion',
      String(this.a.invRet ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomExactChange',
      String(this.a.exactChangeFlag ?? ''),
    );
    atomElement?.node?.setAttribute(
      'data-atomCustomQuery',
      String(this.a.queryProperties.customQuery ?? ''),
    );
  }

  getLargestSectorFromNeighbors(struct: Struct): {
    neighborAngle: number;
    largestAngle: number;
  } {
    let angles: Array<number> = [];
    this.a.neighbors.forEach((halfBondId) => {
      const halfBond = struct.halfBonds.get(halfBondId);
      if (halfBond) {
        angles.push(halfBond.ang);
      }
    });
    angles = angles.sort((a, b) => a - b);
    const largeAngles: Array<number> = [];
    for (const [index, angle] of angles.entries()) {
      if (index < angles.length - 1) {
        largeAngles.push(angles[(index + 1) % angles.length] - angle);
      }
    }
    const firstAngle = angles.at(0);
    const lastAngle = angles.at(-1);

    if (firstAngle === undefined || lastAngle === undefined) {
      return { neighborAngle: -Math.PI / 2, largestAngle: 0 };
    }

    largeAngles.push(firstAngle - lastAngle + 2 * Math.PI);
    let largestAngle = 0;
    let neighborAngle = -Math.PI / 2;
    for (const [index, angle] of angles.entries()) {
      if (largeAngles[index] > largestAngle) {
        largestAngle = largeAngles[index];
        neighborAngle = angle;
      }
    }

    return { neighborAngle, largestAngle };
  }

  bisectLargestSector(struct: Struct): Vec2 {
    const { largestAngle, neighborAngle } =
      this.getLargestSectorFromNeighbors(struct);
    const bisectAngle = neighborAngle + largestAngle / 2;
    return newVectorFromAngle(bisectAngle);
  }
}

function getStereoAtomColor(
  options: RenderOptions,
  stereoLabel: string | null | undefined,
): string | undefined {
  return !stereoLabel ||
    options.colorStereogenicCenters === StereoColoringType.Off ||
    options.colorStereogenicCenters === StereoColoringType.BondsOnly
    ? DEFAULT_STEREO_COLOR
    : getColorFromStereoLabel(options, stereoLabel);
}

export function getColorFromStereoLabel(
  options: RenderOptions,
  stereoLabel: string,
): string | undefined {
  const stereoLabelType = stereoLabel.match(/\D+/g)?.[0] ?? '';

  switch (stereoLabelType) {
    case StereoLabel.And: {
      return options.colorOfAndCenters ?? DEFAULT_STEREO_COLOR;
    }
    case StereoLabel.Or: {
      return options.colorOfOrCenters ?? DEFAULT_STEREO_COLOR;
    }
    case StereoLabel.Abs: {
      return options.colorOfAbsoluteCenters;
    }
    default: {
      return DEFAULT_STEREO_COLOR;
    }
  }
}

function getStereoAtomOpacity(options: RenderOptions, stereoLabel: string) {
  const stereoLabelType = stereoLabel.match(/\D+/g)?.[0] ?? '';
  const stereoLabelNumber = +stereoLabel.replace(stereoLabelType, '');
  return !options.autoFadeOfStereoLabels ||
    stereoLabelType === StereoLabel.Abs ||
    options.colorStereogenicCenters === StereoColoringType.Off ||
    options.colorStereogenicCenters === StereoColoringType.BondsOnly
    ? 1
    : Math.max(1 - (stereoLabelNumber - 1) / 10, StereoLabelMinOpacity);
}

/**
 * Colors the enhanced-stereo label (&n, orn, abs), the first line of the
 * atom's annotation block, and records its box so it can be dragged. A moved
 * label is drawn on its own at the line's place plus its offset; the line
 * stays in the block unpainted, so the rest of the block does not shift.
 * Call it once the block is placed, before addReObjectPath adds the scroll
 * offset.
 */
function showEnhancedStereoLabel(
  restruct: ReStruct,
  visel: Visel,
  block: Element,
  stereo: {
    label: string | null | undefined;
    isShown: boolean;
    offset: Vec2 | undefined;
    aid: number;
  },
): StereoLabelView | undefined {
  const { label, isShown, offset, aid } = stereo;
  if (!label) return undefined;

  const { paper, options } = restruct.render;
  // The first line gets the stereo colors even when the label is hidden and
  // the line is the query text, as before.
  const line = block.node.firstChild as SVGTSpanElement;
  const color = getStereoAtomColor(options, label);
  if (color !== undefined) line.setAttribute('fill', color);
  const opacity = getStereoAtomOpacity(options, label);
  line.setAttribute('fill-opacity', String(opacity));
  if (!isShown) return undefined;

  const lineBox = getFirstLineBox(block, line);
  const path = paper.set();
  let labelBox: PaperBox = lineBox;
  let labelNode: SVGElement = line;
  if (offset) {
    const moved = paper.text(0, 0, label).attr({
      font: options.font,
      'font-size': options.fontszsubInPx,
      fill: color ?? block.attr('fill'),
      'fill-opacity': opacity,
    });
    moveCentreTo(
      moved,
      utility.addLabelOffset(
        boxCentre(lineBox),
        offset,
        options.microModeScale,
      ),
    );
    line.setAttribute('fill-opacity', '0');
    labelBox = moved.getBBox();
    labelNode = moved.node;
    path.push(moved);
  }

  const rectangle = paper
    .rect(
      labelBox.x - 1,
      labelBox.y - 1,
      labelBox.width + 2,
      labelBox.height + 2,
      3,
      3,
    )
    .attr({ stroke: 'none' });
  path.push(rectangle);
  const box = utility.canvasBoxToModel(rectangle.getBBox(), options);
  restruct.addReObjectPath(LayerMap.data, visel, path, null, false);

  labelNode.dataset.testid = 'stereo-label';
  labelNode.dataset.atomId = String(aid);
  return { path, rectangle, box };
}

// A line's own box is in the block's untransformed coordinates.
function getFirstLineBox(block: Element, line: SVGGraphicsElement): PaperBox {
  const placed = block.getBBox();
  const unplaced = block.getBBox(true);
  const { x, y, width, height } = line.getBBox();
  return {
    x: x + placed.x - unplaced.x,
    y: y + placed.y - unplaced.y,
    width,
    height,
  };
}

function boxCentre(box: PaperBox): Vec2 {
  return new Vec2(box.x + box.width / 2, box.y + box.height / 2);
}

function moveCentreTo(element: Element, target: Vec2) {
  const centre = boxCentre(element.getBBox());
  element.translateAbs(target.x - centre.x, target.y - centre.y);
}

function shouldDisplayStereoLabel(
  stereoLabel: string | null | undefined,
  labelStyle: StereoLabelStyleType | undefined,
  shouldIgnoreChiralFlag: boolean | undefined,
  flag: StereoFlag | undefined,
): boolean {
  if (!stereoLabel) {
    return false;
  }

  const stereoLabelType = stereoLabel.match(/\D+/g)?.[0] ?? '';

  if (shouldIgnoreChiralFlag && stereoLabelType === StereoLabel.Abs) {
    return false;
  }
  if (shouldIgnoreChiralFlag && stereoLabelType !== StereoLabel.Abs) {
    return true;
  }

  switch (labelStyle) {
    case StereoLabelStyleType.Off: {
      return false;
    }
    case StereoLabelStyleType.On: {
      return true;
    }
    case StereoLabelStyleType.Classic: {
      return !!(
        flag === StereoFlag.Mixed || stereoLabelType === StereoLabel.Or
      );
    }
    case StereoLabelStyleType.IUPAC: {
      return !!(
        flag === StereoFlag.Mixed && stereoLabelType !== StereoLabel.Abs
      );
    }
    default: {
      return true;
    }
  }
}

function isLabelVisible(
  restruct: ReStruct,
  options: RenderOptions,
  atom: ReAtom,
) {
  const attachmentGroupId =
    atom.a instanceof AttachmentGroup
      ? restruct.molecule.attachmentGroups.keyOf(atom.a)
      : null;

  if (
    attachmentGroupId !== null &&
    isAttachmentGroupWithHapticBond(restruct.molecule, attachmentGroupId)
  ) {
    return false;
  }

  const isAttachmentPointAtom = Boolean(atom.a.attachmentPoints);
  const isCarbon = atom.a.label.toLowerCase() === 'c';
  const visibleNeighbors = getVisibleNeighborHalfBondIds(
    restruct.molecule,
    atom,
  );
  const isTerminalVisible =
    options.showHydrogenLabels !== ShowHydrogenLabels.Off &&
    options.showHydrogenLabels !== ShowHydrogenLabels.Hetero;

  const hasVisibleTerminalLabel =
    visibleNeighbors.length === 0 ||
    (visibleNeighbors.length < 2 && isTerminalVisible);

  if (isAttachmentPointAtom && isCarbon) {
    return false;
  }

  const labelVisibilityCondition =
    hasVisibleTerminalLabel ||
    options.carbonExplicitly ||
    options.showHydrogenLabels === ShowHydrogenLabels.On ||
    atom.a.alias ||
    atom.a.isotope !== null ||
    atom.a.radical !== 0 ||
    atom.a.charge !== null ||
    atom.a.explicitValence >= 0 ||
    atom.a.atomList !== null ||
    atom.a.rglabel !== null ||
    (atom.a.badConn && options.showValenceWarnings) ||
    atom.a.label.toLowerCase() !== 'c';

  if (labelVisibilityCondition) return true;

  if (visibleNeighbors.length === 2) {
    const nei1 = visibleNeighbors[0];
    const nei2 = visibleNeighbors[1];
    const hb1 = restruct.molecule.halfBonds.get(nei1);
    const hb2 = restruct.molecule.halfBonds.get(nei2);
    if (!hb1 || !hb2) return false;
    const bond1 = restruct.bonds.get(hb1.bid);
    const bond2 = restruct.bonds.get(hb2.bid);
    if (!bond1 || !bond2) return false;

    const hasSameNonStereoBonds =
      bond1.b.type === bond2.b.type &&
      bond1.b.stereo === Bond.PATTERN.STEREO.NONE &&
      bond2.b.stereo === Bond.PATTERN.STEREO.NONE;

    if (hasSameNonStereoBonds && Math.abs(Vec2.cross(hb1.dir, hb2.dir)) < 0.2) {
      return true;
    }
  }

  return false;
}

function shouldDisplayHydrogen(
  struct: Struct,
  atom: ReAtom,
  hydrogenLabels: ShowHydrogenLabels,
) {
  const visibleNeighbors = getVisibleNeighborHalfBondIds(struct, atom);

  return (
    hydrogenLabels === ShowHydrogenLabels.On ||
    (hydrogenLabels === ShowHydrogenLabels.Terminal &&
      visibleNeighbors.length < 2) ||
    (hydrogenLabels === ShowHydrogenLabels.Hetero &&
      atom.label?.text.toLowerCase() !== 'c') ||
    (hydrogenLabels === ShowHydrogenLabels.TerminalAndHetero &&
      (visibleNeighbors.length < 2 || atom.label?.text.toLowerCase() !== 'c'))
  );
}

function shouldHydrogenBeOnLeft(struct: Struct, atom: ReAtom) {
  const visibleNeighbors = getVisibleNeighborHalfBondIds(struct, atom);

  if (visibleNeighbors.length === 0) {
    if (atom.a.label === 'D' || atom.a.label === 'T') {
      return false;
    } else {
      const element = Elements.get(atom.a.label);
      return !element || Boolean(element.leftH);
    }
  }

  if (visibleNeighbors.length === 1) {
    const neighbor = visibleNeighbors[0];
    const neighborHalfBond = struct.halfBonds.get(neighbor);
    const neighborDirectionX = neighborHalfBond?.dir.x ?? 0;

    return neighborDirectionX > 0;
  }

  return false;
}

function getVisibleNeighborHalfBondIds(struct: Struct, atom: ReAtom): number[] {
  return atom.a.neighbors.filter((neighborHalfBondId) => {
    const halfBond = struct.halfBonds.get(neighborHalfBondId);

    if (!halfBond) {
      return false;
    }

    const bond = struct.bonds.get(halfBond.bid);

    return !bond || !Bond.isBondToHiddenLeavingGroup(struct, bond);
  });
}

function getOnlyQueryAttributesCustomQuery(atom: Atom) {
  const queryText =
    atom.queryProperties.customQuery ?? getAtomCustomQuery(atom, true);
  return queryText;
}

function addTooltip(node: SVGElement, text: string) {
  const tooltip = text.split(/(?<=[;,])/).join(' ');
  (node.firstChild as SVGElement).dataset.tooltip = utility.escapeHtml(tooltip);
}

// Below 100% zoom, browsers round text metrics to whole screen pixels, which
// inflates the measured size of labels drawn while zoomed out. Measure them
// without hinting so the layout matches the one drawn at 100%.
function getTextRelBox(path: Element, options: RenderOptions) {
  if (options.zoom >= 1) {
    return utility.relBox(path.getBBox());
  }

  path.node.setAttribute('text-rendering', 'geometricPrecision');
  const rbb = utility.relBox(path.getBBox());
  path.node.removeAttribute('text-rendering');
  return rbb;
}

function buildLabel(
  atom: ReAtom,
  paper: Render['paper'],
  ps: Vec2,
  options: RenderOptions,
  atomId: number,
  sgroup?: SGroup,
): {
  rightMargin: number;
  leftMargin: number;
  label: ElementAttribute;
} {
  const {
    atomColoring: shouldColorAtoms,
    font,
    fontszInPx,
    currentlySelectedMonomerAttachmentPoint,
    connectedMonomerAttachmentPoints,
    usageInMacromolecule,
  } = options;

  let text = getLabelText(atom.a, atomId, sgroup, options) || 'R#';

  let tooltip: string | null = null;

  if (text === atom.a.label) {
    const element = Elements.get(text);
    if (shouldColorAtoms && element) {
      atom.color = ElementColor[text] ?? DEFAULT_ATOM_COLOR;
    }
  }

  const shouldStyleLabel = usageInMacromolecule !== undefined;
  const isMonomerAttachmentPoint = monomerAttachmentPointNames.has(text);
  const isMonomerAttachmentPointSelected =
    currentlySelectedMonomerAttachmentPoint === text;
  const isMonomerAttachmentPointUsed =
    connectedMonomerAttachmentPoints?.includes(text) ?? false;

  const { color, fill, stroke } = utility.useLabelStyles(
    isMonomerAttachmentPointSelected,
    isMonomerAttachmentPointUsed,
    usageInMacromolecule ?? UsageInMacromolecule.MonomerConnectionsModal,
  );

  if (isMonomerAttachmentPoint && shouldStyleLabel) {
    atom.color = color;
  }

  if (text.length > MAX_LABEL_LENGTH) {
    tooltip = text;
    text = `${text.substring(0, 8)}...`;
  }

  const { previewOpacity } = options;

  // not properly centered otherwise
  if (text === '*') {
    ps.x = ps.x - 1;
    ps.y = ps.y + 3;
  }

  const path = paper.text(ps.x, ps.y, text).attr({
    font,
    'font-size': fontszInPx,
    fill: atom.color,
    'font-style': atom.a.pseudo || atom.a.alias ? 'italic' : '',
    'fill-opacity': atom.a.isPreview ? previewOpacity : 1,
  });

  const background =
    isMonomerAttachmentPoint && shouldStyleLabel
      ? paper
          .rect(
            ps.x - (fontszInPx * 2) / 2,
            ps.y - (fontszInPx * 2) / 2,
            fontszInPx * 2,
            fontszInPx * 2,
            10,
          )
          .attr({ fill })
          .attr({ stroke })
      : undefined;

  if (tooltip) {
    addTooltip(path.node, tooltip);
  }

  const rbb = getTextRelBox(path, options);
  draw.recenterText(path, rbb);
  let rightMargin = rbb.width / 2;
  let leftMargin = -rbb.width / 2;

  if (atom.a.atomList !== null && !atom.a.alias) {
    const xShift =
      ((atom.hydrogenOnTheLeft ? -1 : 1) * (rbb.width - rbb.height)) / 2;
    pathAndRBoxTranslate(path, rbb, xShift, 0);
    rightMargin += xShift;
    leftMargin += xShift;
  }

  const label: ElementAttribute = { text, path, rbb, background };
  atom.label = label;
  return { label, rightMargin, leftMargin };
}

function getLabelText(
  atom: Atom,
  atomId: number,
  sgroup?: SGroup,
  options?: RenderOptions,
) {
  if (sgroup?.isSuperatomWithoutLabel) {
    const attachmentPoint = sgroup
      .getAttachmentPoints()
      .find((attachmentPoint) => {
        return attachmentPoint.leaveAtomId === atomId;
      });

    if (attachmentPoint?.attachmentPointNumber) {
      const result = getAttachmentPointLabel(
        attachmentPoint.attachmentPointNumber,
      );
      return result;
    }
  }

  if (atom.alias) return atom.alias;

  if (atom.atomList !== null) return atom.atomList.label();

  if (atom.pseudo) return atom.pseudo;

  if (
    atom.label &&
    atom.rglabel !== null &&
    sgroup instanceof MonomerMicromolecule
  ) {
    const expandedSgroup =
      options?.usageInMacromolecule === undefined && sgroup;

    if (expandedSgroup) {
      return atom.label;
    }
  }

  if (atom.label && atom.rglabel !== null) {
    const rglabelNumber = atom.rglabel as unknown as number;
    let text = getRGroupAtomLabel(rglabelNumber);
    if (
      sgroup instanceof MonomerMicromolecule &&
      Atom.isSuperatomLeavingGroupAtom(sgroup, atomId)
    ) {
      text = sgroup?.monomer?.monomerItem?.props?.MonomerCaps?.[text] ?? text;
    }
    return text;
  }
  return atom.label;
}

function showHydroIndex(
  atom: ReAtom,
  render: Render,
  implh: number,
  rightMargin: number,
): ElementAttribute {
  const ps = Scale.modelToCanvas(atom.a.pp, render.options);
  const options = render.options;
  const delta = 0.5 * options.lineWidth;
  const text = (implh + 1).toString();
  const path = render.paper.text(ps.x, ps.y, text).attr({
    font: options.font,
    'font-size': options.fontszsubInPx,
    fill: atom.color,
  });
  const rbb = getTextRelBox(path, options);
  draw.recenterText(path, rbb);
  const labelHeight = atom.label?.rbb.height ?? 0;

  pathAndRBoxTranslate(
    path,
    rbb,
    rightMargin + 0.5 * rbb.width + delta,
    0.2 * labelHeight,
  );

  return { text, path, rbb };
}

function showRadical(
  atom: ReAtom,
  render: Render,
): Omit<ElementAttribute, 'text'> {
  const ps: Vec2 = Scale.modelToCanvas(atom.a.pp, render.options);
  const options = render.options;
  const paper = render.paper;
  let path = paper.set();
  let hshift: number;
  switch (atom.a.radical) {
    case 1: {
      path = paper.set();
      hshift = 1.6 * options.lineWidth;
      path.push(
        draw.radicalBullet(paper, ps.add(new Vec2(-hshift, 0)), options),
        draw.radicalBullet(paper, ps.add(new Vec2(hshift, 0)), options),
      );
      path.attr('fill', atom.color);
      break;
    }
    case 2: {
      path = paper.set();
      path.push(draw.radicalBullet(paper, ps, options));
      path.attr('fill', atom.color);
      break;
    }
    case 3: {
      path = paper.set();
      hshift = 1.6 * options.lineWidth;
      path.push(
        draw.radicalCap(paper, ps.add(new Vec2(-hshift, 0)), options),
        draw.radicalCap(paper, ps.add(new Vec2(hshift, 0)), options),
      );
      path.attr('stroke', atom.color);
      break;
    }
    default: {
      break;
    }
  }
  const rbb = utility.relBox(path.getBBox());
  const labelHeight = atom.label?.rbb.height ?? 0;
  let vshift = -0.5 * (labelHeight + rbb.height);
  if (atom.a.radical === 3) vshift -= options.lineWidth / 2;
  pathAndRBoxTranslate(path, rbb, 0, vshift);
  return { path, rbb };
}

function showIsotope(
  atom: ReAtom,
  render: Render,
  leftMargin: number,
): ElementAttribute {
  const ps = Scale.modelToCanvas(atom.a.pp, render.options);
  const options = render.options;
  const delta = 0.5 * options.lineWidth;
  const text = atom.a.isotope?.toString() ?? '';
  const path = render.paper.text(ps.x, ps.y, text).attr({
    font: options.font,
    'font-size': options.fontszsubInPx,
    fill: atom.color,
  });
  const rbb = getTextRelBox(path, options);
  draw.recenterText(path, rbb);

  pathAndRBoxTranslate(
    path,
    rbb,
    leftMargin - 0.5 * rbb.width - delta,
    -0.3 * (atom.label?.rbb.height ?? 0),
  );

  return { text, path, rbb };
}

function showCharge(
  atom: ReAtom,
  render: Render,
  rightMargin: number,
): ElementAttribute {
  const ps = Scale.modelToCanvas(atom.a.pp, render.options);
  const options = render.options;
  const delta = 0.5 * options.lineWidth;
  let text = '';
  if (atom.a.charge !== null) {
    const absCharge = Math.abs(atom.a.charge);
    if (absCharge !== 1) text = absCharge.toString();
    if (atom.a.charge < 0) text += '\u2013';
    else text += '+';
  }
  const path = render.paper.text(ps.x, ps.y, text).attr({
    font: options.font,
    'font-size': options.fontszsubInPx,
    fill: atom.color,
  });
  const rbb = getTextRelBox(path, options);
  draw.recenterText(path, rbb);

  pathAndRBoxTranslate(
    path,
    rbb,
    rightMargin + 0.5 * rbb.width + delta,
    -0.3 * (atom.label?.rbb.height ?? 0),
  );

  return { text, path, rbb };
}

function showExplicitValence(
  atom: ReAtom,
  render: Render,
  rightMargin: number,
): ElementAttribute {
  const ps = Scale.modelToCanvas(atom.a.pp, render.options);
  const options = render.options;
  const delta = 0.5 * options.lineWidth;
  const baseText = VALENCE_MAP[atom.a.explicitValence];
  if (!baseText) {
    throw new Error('invalid valence ' + atom.a.explicitValence.toString());
  }
  const text = '(' + baseText + ')';
  const path = render.paper.text(ps.x, ps.y, text).attr({
    font: options.font,
    'font-size': options.fontszsubInPx,
    fill: atom.color,
  });
  const rbb = getTextRelBox(path, options);
  draw.recenterText(path, rbb);

  pathAndRBoxTranslate(
    path,
    rbb,
    rightMargin + 0.5 * rbb.width + delta,
    -0.3 * (atom.label?.rbb.height ?? 0),
  );

  return { text, path, rbb };
}

function showHydrogen(
  atom: ReAtom,
  render: Render,
  implh: number,
  data: {
    hydroIndex: ElementAttribute | null;
    rightMargin: number;
    leftMargin: number;
  },
): {
  hydrogen: ElementAttribute;
  hydroIndex: ElementAttribute | null;
  rightMargin: number;
  leftMargin: number;
} {
  let hydroIndex: ElementAttribute | null = data.hydroIndex;
  const isHydrogenOnLeft = atom.hydrogenOnTheLeft;
  const ps = Scale.modelToCanvas(atom.a.pp, render.options);
  const options = render.options;
  const delta = 0.5 * options.lineWidth;
  const hydrogenText = 'H';
  const hydrogenPath = render.paper.text(ps.x, ps.y, hydrogenText).attr({
    font: options.font,
    'font-size': options.fontszInPx,
    fill: atom.color,
  });
  const hydrogenRbb = getTextRelBox(hydrogenPath, options);
  draw.recenterText(hydrogenPath, hydrogenRbb);
  if (!isHydrogenOnLeft) {
    pathAndRBoxTranslate(
      hydrogenPath,
      hydrogenRbb,
      data.rightMargin + 0.35 * hydrogenRbb.width + delta,
      0,
    );
    data.rightMargin += hydrogenRbb.width + delta;
  }
  if (implh > 1) {
    const hydroIndexText = implh.toString();
    const hydroIndexPath = render.paper.text(ps.x, ps.y, hydroIndexText).attr({
      font: options.font,
      'font-size': options.fontszsubInPx,
      fill: atom.color,
    });
    const hydroIndexRbb = getTextRelBox(hydroIndexPath, options);
    draw.recenterText(hydroIndexPath, hydroIndexRbb);
    hydroIndex = {
      text: hydroIndexText,
      path: hydroIndexPath,
      rbb: hydroIndexRbb,
    };
    if (!isHydrogenOnLeft) {
      pathAndRBoxTranslate(
        hydroIndexPath,
        hydroIndexRbb,
        data.rightMargin + 0.15 * hydroIndexRbb.width + delta,
        0.2 * (atom.label?.rbb.height ?? 0),
      );
      data.rightMargin += hydroIndexRbb.width + delta;
    }
  }
  if (isHydrogenOnLeft) {
    if (hydroIndex != undefined) {
      pathAndRBoxTranslate(
        hydroIndex.path,
        hydroIndex.rbb,
        data.leftMargin - 0.4 * hydroIndex.rbb.width - delta,
        0.2 * (atom.label?.rbb.height ?? 0),
      );
      data.leftMargin -= hydroIndex.rbb.width + delta;
    }
    pathAndRBoxTranslate(
      hydrogenPath,
      hydrogenRbb,
      data.leftMargin - 0.4 * hydrogenRbb.width - delta,
      0,
    );
    data.leftMargin -= hydrogenRbb.width + delta;
  }
  const hydrogen: ElementAttribute = {
    text: hydrogenText,
    path: hydrogenPath,
    rbb: hydrogenRbb,
  };
  return Object.assign(data, { hydrogen, hydroIndex });
}

function showWarning(
  atom: ReAtom,
  render: Render,
  leftMargin: number,
  rightMargin: number,
): Omit<ElementAttribute, 'text'> {
  const ps = Scale.modelToCanvas(atom.a.pp, render.options);
  const delta = 0.5 * render.options.lineWidth;
  const labelHeight = atom.label?.rbb.height ?? 0;
  const y = ps.y + labelHeight / 2 + delta;
  const path = render.paper
    .path(
      'M{0},{1}L{2},{3}',
      toFixed(ps.x + leftMargin),
      toFixed(y),
      toFixed(ps.x + rightMargin),
      toFixed(y),
    )
    .attr(render.options.lineattr)
    .attr({ stroke: '#F00' });
  const rbb = utility.relBox(path.getBBox());
  return { path, rbb };
}

function getAamText(atom: ReAtom) {
  let aamText = '';
  if (atom.a.aam > 0) aamText += atom.a.aam;
  if (atom.a.invRet > 0) {
    if (aamText.length > 0) aamText += ',';
    if (atom.a.invRet === 1) aamText += 'Inv';
    else if (atom.a.invRet === 2) aamText += 'Ret';
    else throw new Error('Invalid value for the invert/retain flag');
  }
  if (atom.a.exactChangeFlag > 0) {
    if (aamText.length > 0) aamText += ',';
    if (atom.a.exactChangeFlag === 1) aamText += 'ext';
    else throw new Error('Invalid value for the exact change flag');
  }
  return aamText;
}

function getRingBondCountAttributeText(value: number) {
  let attributeText: string;
  if (value > 0) {
    attributeText = 'rb' + value.toString();
  } else if (value === -1) {
    attributeText = 'rb0';
  } else if (value === -2) {
    attributeText = 'rb*';
  } else {
    throw new Error('Ring bond count invalid');
  }
  return attributeText;
}

function getRingConnectivity(value: number) {
  if (value > 0) {
    return 'x' + value.toString();
  } else if (value === -1 || value === -2) {
    return 'x0';
  } else {
    return '';
  }
}

function getDegree(value: number) {
  if (value > 0) {
    return 'D' + value.toString();
  } else if (value === -1 || value === -2) {
    return 'D0';
  } else {
    return '';
  }
}

function getSubstitutionCountAttributeText(value: number) {
  let attributeText: string;
  if (value > 0) {
    attributeText = 's' + value.toString();
  } else if (value === -1) {
    attributeText = 's0';
  } else if (value === -2) {
    attributeText = 's*';
  } else {
    throw new Error('Substitution count invalid');
  }
  return attributeText;
}

type AtomCustomQueryValue = string | number | boolean;

/**
Minimum shape required by getAtomCustomQuery.
Satisfied by both a full Atom instance (query-specific fields nested
under queryProperties) and the flat Redux form state produced by the
Atom dialog (those fields hoisted to top level by fromAtom).
*/
type AtomQueryInput = Partial<
  Pick<
    Atom,
    | 'isotope'
    | 'charge'
    | 'explicitValence'
    | 'ringBondCount'
    | 'substitutionCount'
    | 'hCount'
    | 'implicitHCount'
  >
> & {
  unsaturatedAtom?: number | boolean; // number on Atom, boolean in form state
  queryProperties?: Partial<AtomQueryProperties>;
} & Partial<AtomQueryProperties>; // flat query fields (form state path)

/**
Maps atom properties and SMARTS/query-specific atom fields to the textual
Molfile query attributes rendered by getAtomCustomQuery().
*/
type AtomCustomQueryPropertyName =
  | 'aromaticity'
  | 'charge'
  | 'chirality'
  | 'connectivity'
  | 'explicitValence'
  | 'hCount'
  | 'implicitHCount'
  | 'isotope'
  | 'ringBondCount'
  | 'ringMembership'
  | 'ringSize'
  | 'substitutionCount'
  | 'unsaturatedAtom';
type AtomCustomQueryPattern = {
  /**
  Atom property name used to determine whether the query attribute applies.
  */
  propertyName: AtomCustomQueryPropertyName;
  /**
  Reads the raw atom/query-property value before text normalization.
  */
  getValue: (atom: AtomQueryInput) => AtomCustomQueryValue | null | undefined;
  /**
  Converts a normalized value to its Molfile query attribute representation.
  */
  format: (value: string) => string;
};

const EXCLUDED_QUERY_ATTRIBUTES = new Set<AtomCustomQueryPropertyName>([
  'charge',
  'explicitValence',
  'isotope',
]);

const atomCustomQueryPatterns: readonly AtomCustomQueryPattern[] = [
  {
    propertyName: 'isotope',
    getValue: (atom) => atom.isotope,
    format: (value) => value,
  },
  {
    propertyName: 'aromaticity',
    getValue: (atom) =>
      atom.queryProperties?.aromaticity ?? atom.aromaticity ?? null,
    format: (value) => (value === 'aromatic' ? 'a' : 'A'),
  },
  {
    propertyName: 'charge',
    getValue: (atom) => atom.charge,
    format: (value) => {
      if (value === '') return value;
      const regExpResult = /^([+-]?)(\d{1,3}|1000)([+-]?)$/.exec(value);
      const charge = regExpResult
        ? Number.parseInt(
            regExpResult[1] + regExpResult[3] + regExpResult[2],
          ).toString()
        : value;
      return charge.startsWith('-') ? charge : `+${charge}`;
    },
  },
  {
    propertyName: 'unsaturatedAtom',
    getValue: (atom) => atom.unsaturatedAtom,
    format: (value) => (value === 'true' || Number(value) === 1 ? 'u' : ''),
  },
  {
    propertyName: 'explicitValence',
    getValue: (atom) => atom.explicitValence,
    format: (value) => (Number(value) === -1 ? '' : `v${value}`),
  },
  {
    propertyName: 'ringBondCount',
    getValue: (atom) => atom.ringBondCount,
    format: (value) => getRingConnectivity(Number(value)),
  },
  {
    propertyName: 'substitutionCount',
    getValue: (atom) => atom.substitutionCount,
    format: (value) => getDegree(Number(value)),
  },
  {
    propertyName: 'hCount',
    getValue: (atom) => atom.hCount,
    // Molfile query hydrogen counts are encoded as H<count - 1>.
    format: (value) =>
      Number(value) > 0 ? 'H' + (Number(value) - 1).toString() : '',
  },
  {
    propertyName: 'implicitHCount',
    getValue: (atom) => atom.implicitHCount,
    format: (value) => `h${value}`,
  },
  {
    propertyName: 'ringMembership',
    getValue: (atom) =>
      atom.queryProperties?.ringMembership ?? atom.ringMembership ?? null,
    format: (value) => `R${value}`,
  },
  {
    propertyName: 'ringSize',
    getValue: (atom) => atom.queryProperties?.ringSize ?? atom.ringSize ?? null,
    format: (value) => `r${value}`,
  },
  {
    propertyName: 'connectivity',
    getValue: (atom) =>
      atom.queryProperties?.connectivity ?? atom.connectivity ?? null,
    format: (value) => `X${value}`,
  },
  {
    propertyName: 'chirality',
    getValue: (atom) =>
      atom.queryProperties?.chirality ?? atom.chirality ?? null,
    format: (value) => (value === 'clockwise' ? '@@' : '@'),
  },
];

export function getAtomType(atom: Atom) {
  if (atom.atomList) {
    return 'list';
  }

  if (atom.pseudo === atom.label) {
    return 'pseudo';
  }

  return 'single';
}

export function checkIsSmartPropertiesExist(atom: Atom) {
  const smartsSpecificProperties = [
    'ringMembership',
    'ringSize',
    'connectivity',
    'chirality',
    'aromaticity',
    'customQuery',
  ];
  return (
    atom.implicitHCount !== null ||
    smartsSpecificProperties.some((name) => {
      const value = atom.queryProperties?.[name];
      return Boolean(value) || value === 0;
    })
  );
}

export function getAtomCustomQuery(
  atom: AtomQueryInput,
  shouldIncludeOnlyQueryAttributes?: boolean,
) {
  let queryAttributesText = '';

  const addSemicolon = () => {
    if (queryAttributesText.length > 0) queryAttributesText += ';';
  };

  for (const { propertyName, getValue, format } of atomCustomQueryPatterns) {
    if (
      shouldIncludeOnlyQueryAttributes &&
      EXCLUDED_QUERY_ATTRIBUTES.has(propertyName)
    ) {
      continue;
    }

    const value = getValue(atom);
    if (value === null || value === undefined) {
      continue;
    }

    const attributeText = format(String(value));
    if (attributeText) {
      addSemicolon();
    }
    queryAttributesText += attributeText;
  }

  return queryAttributesText;
}

function getQueryAttributesText(atom: ReAtom): string {
  let queryAttributesText = '';

  const addSemicolon = () => {
    if (queryAttributesText.length > 0) queryAttributesText += ';';
  };

  const { ringBondCount, substitutionCount, unsaturatedAtom, hCount } = atom.a;

  if (ringBondCount !== 0) {
    queryAttributesText += getRingBondCountAttributeText(ringBondCount);
  }
  if (substitutionCount !== 0) {
    addSemicolon();
    queryAttributesText += getSubstitutionCountAttributeText(substitutionCount);
  }
  if (unsaturatedAtom > 0) {
    addSemicolon();
    if (unsaturatedAtom === 1) queryAttributesText += 'u';
    else throw new Error('Unsaturated atom invalid value');
  }
  if (hCount > 0) {
    addSemicolon();
    queryAttributesText += 'H' + (hCount - 1).toString();
  }
  return queryAttributesText;
}

function pathAndRBoxTranslate(
  path: RenderPath,
  rbb: RelativeBox,
  x: number,
  y: number,
) {
  path.translateAbs(x, y);
  rbb.x += x;
  rbb.y += y;
}

function newVectorFromAngle(angle: number): Vec2 {
  return new Vec2(Math.cos(angle), Math.sin(angle));
}

/**
Project an axis-aligned box onto AP-local along/perp axes.
*/
function projectBoxOnApAxes(
  W: number,
  H: number,
  apDirection: Vec2,
): { halfAlong: number; halfPerp: number } {
  const ax = Math.abs(apDirection.x);
  const ay = Math.abs(apDirection.y);
  return {
    halfAlong: (W / 2) * ax + (H / 2) * ay,
    halfPerp: (W / 2) * ay + (H / 2) * ax,
  };
}

/**
Count atom-relative visel extents that overlap the candidate canvas-space box.
*/
function countExtensionOverlaps(
  extensions: Box2Abs[],
  atomPos: Vec2,
  centerX: number,
  centerY: number,
  W: number,
  H: number,
): number {
  const box = new Box2Abs(
    centerX - W / 2,
    centerY - H / 2,
    centerX + W / 2,
    centerY + H / 2,
  );
  let count = 0;
  for (const extension of extensions) {
    const ab = extension.translate(atomPos);
    if (
      !(
        box.p1.x <= ab.p0.x ||
        box.p0.x >= ab.p1.x ||
        box.p1.y <= ab.p0.y ||
        box.p0.y >= ab.p1.y
      )
    ) {
      count++;
    }
  }
  return count;
}

/**
Returns the perpendicular shift that moves a property label clear of the AP
wave glyph when the label's proposed placement overlaps the nominal AP area
(#3268).  Returns Vec2(0,0) when no shift is needed.
*/
function computeLateralApLabelShift(
  atomPos: Vec2,
  apDirection: Vec2,
  proposedAlongDistribution: number,
  boxWidth: number,
  boxHeight: number,
  microModeScale: number,
  viselExtensions: Box2Abs[],
): Vec2 {
  const waveHalfPerp = (AP_WAVE_HALF_PERP / AP_PATH_SCALE) * microModeScale;
  const waveFarAlong = (AP_WAVE_FAR_ALONG / AP_PATH_SCALE) * microModeScale;
  const nominalLength = 0.85 * microModeScale;

  const { halfAlong, halfPerp } = projectBoxOnApAxes(
    boxWidth,
    boxHeight,
    apDirection,
  );

  const hasLongitudinalIntersection =
    proposedAlongDistribution - halfAlong < nominalLength + waveFarAlong &&
    proposedAlongDistribution + halfAlong > 0;

  if (!hasLongitudinalIntersection || halfPerp === 0) return new Vec2(0, 0);

  const shiftMag = waveHalfPerp + halfPerp + 2;
  const perpDirection = new Vec2(-apDirection.y, apDirection.x);

  const score = (sign: 1 | -1): number =>
    countExtensionOverlaps(
      viselExtensions,
      atomPos,
      atomPos.x +
        apDirection.x * proposedAlongDistribution +
        perpDirection.x * sign * shiftMag,
      atomPos.y +
        apDirection.y * proposedAlongDistribution +
        perpDirection.y * sign * shiftMag,
      boxWidth,
      boxHeight,
    );

  const posScore = score(1);
  const negScore = score(-1);
  const sign = negScore < posScore ? -1 : 1;
  return perpDirection.scaled(sign * shiftMag);
}

export default ReAtom;
