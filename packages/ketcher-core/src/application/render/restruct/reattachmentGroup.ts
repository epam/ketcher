import type { AttachmentGroup } from 'domain/entities/attachmentGroup';
import type { RenderOptions } from 'application/render/render.types';
import type { Render } from '../raphaelRender';
import type ReStruct from './restruct';
import {
  ATTACHMENT_GROUP_HIGHLIGHT_COLOR,
  drawAttachmentGroupMarker,
  drawAttachmentGroupHover,
  drawAttachmentGroupChargeAndRadical,
} from './attachmentGroupRender';
import { LayerMap } from './generalEnumTypes';
import { isAttachmentGroupWithHapticBond, Scale } from 'domain/helpers';
import ReObject from './reobject';
import { Box2Abs } from 'domain/entities/box2Abs';
import type { ReBondEndpoint } from './rebondEndpoint';
import type { Vec2 } from 'domain/entities/vec2';

export class ReAttachmentGroup extends ReObject implements ReBondEndpoint {
  static isSelectable(): true {
    return true;
  }

  private centerMarkerHovered = false;
  private hapticTargeted = false;
  a: AttachmentGroup;
  showLabel = false;

  constructor(attachmentGroup: AttachmentGroup) {
    super('attachmentGroup');
    this.a = attachmentGroup;
  }

  private shouldShowMarker(render: Render) {
    const id = render.ctab.molecule.attachmentGroups.keyOf(this.a);
    return (
      id !== null && !isAttachmentGroupWithHapticBond(render.ctab.molecule, id)
    );
  }

  private getMarkerBackgroundColor(render: Render) {
    return this.selected
      ? String(render.options.selectionStyle.fill)
      : '#FFFFFF';
  }

  drawHover(render: Render, shouldDrawOutline = true) {
    const isUnoccupied = this.shouldShowMarker(render);
    // Plain unoccupied hover does not re-draw the marker; selected /
    // haptic-targeted / occupied still overlay one.
    const shouldShowMarker =
      !isUnoccupied || this.hapticTargeted || this.selected;
    const markerState = !shouldShowMarker
      ? undefined
      : isUnoccupied
        ? this.hapticTargeted
          ? 'hapticTargeted'
          : 'selected'
        : 'connectedHovered';

    const hoverPath = drawAttachmentGroupHover(
      this,
      render,
      shouldDrawOutline,
      shouldShowMarker,
      markerState,
      this.getMarkerBackgroundColor(render),
    );

    // Teal marker highlight also tints charge/radical labels.
    if (
      markerState === 'connectedHovered' ||
      markerState === 'hapticTargeted'
    ) {
      const id = render.ctab.molecule.attachmentGroups.keyOf(this.a);
      if (id !== null) {
        drawAttachmentGroupChargeAndRadical(
          render,
          render.ctab.molecule,
          id,
          this.a,
          this.visel,
          !isUnoccupied,
          ATTACHMENT_GROUP_HIGHLIGHT_COLOR,
        );
      }
    }

    return hoverPath;
  }

  getVBoxObj(render: Render): Box2Abs | null {
    return this.visel.boundingBox
      ? super.getVBoxObj(render)
      : new Box2Abs(this.a.pp, this.a.pp);
  }

  getShiftedSegmentPosition(
    renderOptions: RenderOptions,
    _direction: Vec2,
    atomPosition = this.a.pp,
  ): Vec2 {
    return Scale.modelToCanvas(atomPosition, renderOptions);
  }

  setSelected(isSelected: boolean, restruct: ReStruct) {
    if (this.selected === isSelected) {
      return;
    }

    this.selected = isSelected;
    const id = restruct.molecule.attachmentGroups.keyOf(this.a);
    if (id !== null) {
      restruct.markAttachmentGroup(id, 0);
    }
  }

  makeSelectionPlate() {
    return null;
  }

  private redrawHover(render: Render, shouldDrawOutline = true) {
    const previousHoverPaths = new Set<unknown>();
    if (this.hovering?.type === 'set') {
      this.hovering.forEach((path) => previousHoverPaths.add(path));
    } else if (this.hovering) {
      previousHoverPaths.add(this.hovering);
    }

    this.hovering?.remove();
    this.hovering = null;
    this.visel.paths = this.visel.paths.filter(
      (path) => !previousHoverPaths.has(path),
    );

    if (!this.centerMarkerHovered) {
      return;
    }

    render.paper.setStart();
    this.drawHover(render, shouldDrawOutline);
    this.hovering = render.paper.setFinish();
  }

  setHover(
    isHovered: boolean,
    render: Render,
    shouldDrawOutline = true,
    isHapticTarget = false,
  ): boolean {
    this.hover = isHovered;
    this.centerMarkerHovered = isHovered;
    this.hapticTargeted = isHovered && isHapticTarget;
    this.redrawHover(render, shouldDrawOutline);

    return this.hover;
  }

  show(restruct: ReStruct, id: number, _options: RenderOptions): void {
    this.a.recalculatePosition(restruct.molecule.atoms);

    const isConnected = isAttachmentGroupWithHapticBond(restruct.molecule, id);
    const unconnectedState = this.selected ? 'selected' : 'default';
    const markerState = isConnected ? 'connectedSelected' : unconnectedState;
    if (!isConnected || this.selected) {
      const markerPosition = Scale.modelToCanvas(
        this.a.pp,
        restruct.render.options,
      );
      const marker = drawAttachmentGroupMarker(
        restruct.render,
        this.a.pp,
        markerState,
        this.getMarkerBackgroundColor(restruct.render),
      );
      restruct.addReObjectPath(
        LayerMap.data,
        this.visel,
        marker,
        markerPosition,
        true,
      );
    }

    drawAttachmentGroupChargeAndRadical(
      restruct.render,
      restruct.molecule,
      id,
      this.a,
      this.visel,
      isConnected,
    );

    this.redrawHover(restruct.render);
  }
}
