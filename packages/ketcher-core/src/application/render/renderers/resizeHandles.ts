import type { D3SvgElementSelection } from 'application/render/types';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { Vec2 } from 'domain/entities/vec2';

const HANDLE_RADIUS = 4;

export function appendResizeHandles(
  parent: D3SvgElementSelection<SVGGElement, void>,
  handles: Partial<Record<string, Vec2>>,
  testId: string,
) {
  const handlesElement = parent
    .append('g')
    .attr('class', 'dynamic-element') as never as D3SvgElementSelection<
    SVGGElement,
    void
  >;

  Object.entries(handles).forEach(([name, position]) => {
    if (!position) {
      return;
    }

    const canvasPosition = Coordinates.modelToCanvas(position);

    handlesElement
      .append('circle')
      .attr('data-testid', testId)
      .attr('data-handle', name)
      .attr('cx', canvasPosition.x)
      .attr('cy', canvasPosition.y)
      .attr('r', HANDLE_RADIUS)
      .attr('fill', '#000')
      .attr('pointer-events', 'all')
      .style('cursor', 'pointer');
  });

  return handlesElement;
}
