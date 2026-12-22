import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import { Image } from 'domain/entities/CoreImage';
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
    params.entities.forEach((entity) => {
      const testId =
        entity instanceof Image ? 'image-handle' : 'simple-object-handle';

      Object.entries(entity.handles).forEach(([name, position]) => {
        if (!position) {
          return;
        }

        const canvasPosition = Coordinates.modelToCanvas(position);

        transientLayer
          .append('circle')
          .attr('data-testid', testId)
          .attr('data-handle', name)
          .attr('cx', canvasPosition.x)
          .attr('cy', canvasPosition.y)
          .attr('r', HANDLE_RADIUS)
          .attr('fill', '#000')
          .attr('pointer-events', 'all')
          .style('cursor', 'pointer')
          .on('mousedown', (event: MouseEvent) => {
            event.stopPropagation();
            event.preventDefault();
            this.mouseDownSubscribers.forEach((listener) =>
              listener({ entity, handle: name as ResizeHandle, event }),
            );
          });
      });
    });
  }
}
