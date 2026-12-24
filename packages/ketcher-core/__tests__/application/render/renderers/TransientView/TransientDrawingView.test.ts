import { type Mock } from 'vitest';
import { Coordinates } from 'application/editor/shared/coordinates';
import { TransientDrawingView } from 'application/render/renderers/TransientView/TransientDrawingView';
import { AutochainPreviewView } from 'application/render/renderers/TransientView/AutochainPreviewView';
import type { MonomerItemType } from 'domain/types';
import { type BaseMonomer, Vec2 } from 'domain/entities';

// The monomer highlight reads the layout mode from the editor
vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: () => ({ mode: { modeName: 'flex-layout-mode' } }),
}));

const createCanvas = () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const drawingLayer = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'g',
  );
  drawingLayer.classList.add('drawn-structures');
  svg.appendChild(drawingLayer);
  document.body.appendChild(svg);

  return drawingLayer;
};

const createMonomer = (x: number, y: number): BaseMonomer =>
  Object.assign(Object.create(null), { renderer: { center: new Vec2(x, y) } });

const getTopLayerMarkup = (drawingLayer: Element) =>
  drawingLayer.querySelector('.transient-views-top-layer')?.innerHTML;

describe('TransientDrawingView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('keeps the autochain view class context when rendering its callback', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const drawingLayer = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'g',
    );
    drawingLayer.classList.add('drawn-structures');
    svg.appendChild(drawingLayer);
    document.body.appendChild(svg);

    vi.spyOn(Coordinates, 'modelToCanvas').mockImplementation(
      (position) => position,
    );
    const autochainView = AutochainPreviewView as unknown as {
      showSingleMonomerPreview: Mock;
    };
    const showSingleMonomerPreview = vi
      .spyOn(autochainView, 'showSingleMonomerPreview')
      .mockReturnValue({ width: 10, height: 10 });
    const transientDrawingView = new TransientDrawingView();

    transientDrawingView.showAutochainPreview(
      {} as MonomerItemType,
      new Vec2(0, 0),
    );
    transientDrawingView.update();

    expect(showSingleMonomerPreview).toHaveBeenCalledTimes(1);
  });

  it('draws the Edit all highlight with the Modify amino acids styles (#12191)', () => {
    const drawingLayer = createCanvas();
    const monomers = [createMonomer(10, 20), createMonomer(30, 40)];
    const transientDrawingView = new TransientDrawingView();

    transientDrawingView.showModifyAminoAcidsView({
      monomersToModify: monomers,
    });
    transientDrawingView.update();
    const modifyAminoAcidsMarkup = getTopLayerMarkup(drawingLayer);
    transientDrawingView.hideModifyAminoAcidsView();

    transientDrawingView.showEditAllMonomersView({ monomersToEdit: monomers });
    transientDrawingView.update();

    expect(drawingLayer.querySelectorAll('circle')).toHaveLength(2);
    expect(getTopLayerMarkup(drawingLayer)).toBe(modifyAminoAcidsMarkup);
  });

  it('hides the Edit all highlight without the Modify amino acids one (#12191)', () => {
    const drawingLayer = createCanvas();
    const transientDrawingView = new TransientDrawingView();

    transientDrawingView.showModifyAminoAcidsView({
      monomersToModify: [createMonomer(10, 20)],
    });
    transientDrawingView.showEditAllMonomersView({
      monomersToEdit: [createMonomer(30, 40)],
    });
    transientDrawingView.hideEditAllMonomersView();
    transientDrawingView.update();

    const circles = drawingLayer.querySelectorAll('circle');
    expect(circles).toHaveLength(1);
    expect(circles[0].getAttribute('cx')).toBe('10');
  });
});
