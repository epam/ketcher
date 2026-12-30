import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import { Image } from 'domain/entities/CoreImage';
import type { Vec2 } from 'domain/entities/vec2';
import type {
  ResizableEntity,
  ResizeHandle,
} from 'domain/entities/ResizableEntity';
import { TransientView } from './TransientView';

export type ResizeHandlesViewParams = {
  entities: ResizableEntity[];
};

export type ResizeHandleMouseDownPayload = {
  entity: ResizableEntity;
  handle: ResizeHandle;
  event: MouseEvent;
};

const HANDLE_RADIUS = 4;

export class ResizeHandlesView extends TransientView {
  public static readonly viewName = 'ResizeHandlesView';

  private static readonly mouseDownSubscribers = new Set<
    (payload: ResizeHandleMouseDownPayload) => void
  >();

  public static subscribeMouseDown(
    listener: (payload: ResizeHandleMouseDownPayload) => void,
  ) {
    this.mouseDownSubscribers.add(listener);
    return () => this.mouseDownSubscribers.delete(listener);
  }

  public static show(
    transientLayer: D3SvgElementSelection<SVGGElement, void>,
    params: ResizeHandlesViewParams,
  ) {
    for (const entity of params.entities) {
      for (const [name, position] of Object.entries(entity.handles)) {
        if (position) {
          this.drawHandle(
            transientLayer,
            entity,
            name as ResizeHandle,
            position,
          );
        }
      }
    }
  }

  private static drawHandle(
    transientLayer: D3SvgElementSelection<SVGGElement, void>,
    entity: ResizableEntity,
    handle: ResizeHandle,
    position: Vec2,
  ) {
    const canvasPosition = Coordinates.modelToCanvas(position);

    transientLayer
      .append('circle')
      .attr(
        'data-testid',
        entity instanceof Image ? 'image-handle' : 'simple-object-handle',
      )
      .attr('data-handle', handle)
      .attr('cx', canvasPosition.x)
      .attr('cy', canvasPosition.y)
      .attr('r', HANDLE_RADIUS)
      .attr('fill', '#000')
      .attr('pointer-events', 'all')
      .style('cursor', 'pointer')
      .on('mousedown', (event: MouseEvent) =>
        this.notifyMouseDown({ entity, handle, event }),
      );
  }

  private static notifyMouseDown(payload: ResizeHandleMouseDownPayload) {
    payload.event.stopPropagation();
    payload.event.preventDefault();
    this.mouseDownSubscribers.forEach((listener) => listener(payload));
  }
}
