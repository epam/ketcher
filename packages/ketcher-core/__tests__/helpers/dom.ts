import { vi } from 'vitest';
import { RenderersManager } from 'application/render/renderers/RenderersManager';

export const createSvgElement = (qualifiedName: string): SVGElement => {
  return document.createElementNS('http://www.w3.org/2000/svg', qualifiedName);
};

export const createPolymerEditorCanvas = (): SVGSVGElement => {
  const canvas = createSvgElement('svg');

  canvas.setAttribute('id', 'polymer-editor-canvas');
  canvas.setAttribute('width', '500');
  canvas.setAttribute('height', '500');
  document.body.appendChild(canvas);

  const defs = createSvgElement('defs');

  canvas.appendChild(defs);

  const drawnStructuresWrapper = createSvgElement('g');
  drawnStructuresWrapper.classList.add('drawn-structures');

  canvas.appendChild(drawnStructuresWrapper);

  const peptideSymbol = createSvgElement('symbol');

  peptideSymbol.setAttribute('id', 'peptide');

  const peptideBody = createSvgElement('path');

  peptideBody.classList.add('monomer-body');

  defs.appendChild(peptideSymbol);

  peptideSymbol.appendChild(peptideBody);

  return canvas as SVGSVGElement;
};

export const createRenderersManager = (theme = {}): RenderersManager => {
  return new RenderersManager({ theme });
};

// jsdom has no ResizeObserver and no SVG layout, so the editor needs these stubs
export const mockEditorDomApis = () => {
  globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }));

  SVGElement.prototype.getBBox = vi.fn().mockReturnValue({
    x: 0,
    y: 0,
    width: 12,
    height: 12,
  });
};

export const stubCanvasDimensions = (canvas: SVGSVGElement, size = 500) => {
  for (const dimension of ['width', 'height']) {
    Object.defineProperty(canvas, dimension, {
      configurable: true,
      value: { baseVal: { value: size } },
    });
  }
};
