import type { D3SvgElementSelection } from 'application/render/types';
import { ImageRenderer } from 'application/render/renderers/ImageRenderer';
import { MultitailArrowRenderer } from 'application/render/renderers/MultitailArrowRenderer';
import { RxnArrowRenderer } from 'application/render/renderers/RxnArrowRenderer';
import { RxnPlusRenderer } from 'application/render/renderers/RxnPlusRenderer';
import { SimpleObjectRenderer } from 'application/render/renderers/SimpleObjectRenderer';
import { TextRenderer } from 'application/render/renderers/TextRenderer';
import type { DrawingEntity } from 'domain/entities/DrawingEntity';
import { Image } from 'domain/entities/CoreImage';
import { MultitailArrow } from 'domain/entities/CoreMultitailArrow';
import { RxnArrow } from 'domain/entities/CoreRxnArrow';
import { RxnPlus } from 'domain/entities/CoreRxnPlus';
import { SimpleObject } from 'domain/entities/CoreSimpleObject';
import { Text } from 'domain/entities/CoreText';
import { TransientView } from './TransientView';

export type PastePreviewViewParams = {
  entities: DrawingEntity[];
  theme: unknown;
};

type PreviewRenderer = {
  show(theme: unknown): void;
  rootNode?: SVGGElement;
};

const createRenderer = (entity: DrawingEntity): PreviewRenderer | undefined => {
  if (entity instanceof SimpleObject) {
    return new SimpleObjectRenderer(entity);
  }
  if (entity instanceof Image) {
    return new ImageRenderer(entity);
  }
  if (entity instanceof Text) {
    return new TextRenderer(entity);
  }
  if (entity instanceof RxnArrow) {
    return new RxnArrowRenderer(entity);
  }
  if (entity instanceof MultitailArrow) {
    return new MultitailArrowRenderer(entity);
  }
  if (entity instanceof RxnPlus) {
    return new RxnPlusRenderer(entity);
  }

  return undefined;
};

export class PastePreviewView extends TransientView {
  public static readonly viewName = 'PastePreviewView';

  public static show(
    transientLayer: D3SvgElementSelection<SVGGElement, void>,
    params: PastePreviewViewParams,
  ) {
    const previewLayer = transientLayer
      .append('g')
      .attr('data-testid', 'paste-preview')
      .attr('pointer-events', 'none');
    const previewNode = previewLayer.node();

    params.entities.forEach((entity) => {
      const renderer = createRenderer(entity);

      renderer?.show(params.theme);

      const rootNode = renderer?.rootNode;

      if (rootNode) {
        previewNode?.appendChild(rootNode);
      }
    });

    previewLayer.selectAll('*').attr('pointer-events', 'none');
  }
}
