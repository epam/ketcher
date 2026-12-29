import { vi } from 'vitest';
import { ReImage } from '../reImage';
import { Image } from 'domain/entities/image';
import { Vec2 } from 'domain/entities/vec2';
import { BROKEN_IMAGE_PLACEHOLDER } from 'domain/constants';
import { Render } from 'application/render/raphaelRender';

// 1x1 PNG
const VALID_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
// Same PNG cut off in the middle of its pixel data
const TRUNCATED_PNG = VALID_PNG.slice(0, 80);
// Not checked structurally, so it is left to the browser's load events
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

// The probe stands in for the browser Image: tests settle load/error by hand
class ProbeImage {
  static readonly instances: ProbeImage[] = [];
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = '';

  constructor() {
    ProbeImage.instances.push(this);
  }
}

// A real render on a happy-dom node, so show() gets a complete ReStruct
function createRender() {
  const clientArea = document.createElement('div');
  document.body.appendChild(clientArea);
  const render = new Render(clientArea, { width: 100, height: 100 });
  const paperImage = vi.spyOn(render.paper, 'image');
  const drawnImages = () =>
    paperImage.mock.results.map((result) => result.value);
  return { render, paperImage, drawnImages };
}

function addImage(render: Render, bitmap: string) {
  const image = new Image(bitmap, new Vec2(1, 1), new Vec2(0.5, 0.5));
  render.ctab.molecule.images.add(image);
  return image;
}

function showImage(render: Render, reImage: ReImage) {
  reImage.show(render.ctab, render.options);
}

function lastImageSource(
  paperImage: ReturnType<typeof createRender>['paperImage'],
) {
  return paperImage.mock.calls[paperImage.mock.calls.length - 1][0];
}

describe('ReImage.show', () => {
  beforeEach(() => {
    ProbeImage.instances.length = 0;
    vi.stubGlobal('Image', ProbeImage);
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('draws the placeholder at once for a corrupted PNG', () => {
    const { render, paperImage, drawnImages } = createRender();
    const image = addImage(render, TRUNCATED_PNG);

    showImage(render, new ReImage(image));

    const [drawn] = drawnImages();
    expect(lastImageSource(paperImage)).toBe(BROKEN_IMAGE_PLACEHOLDER);
    expect(drawn.node.dataset.imagePlaceholder).toBe('true');
    expect(drawn.node.dataset.testid).toBe('image');
    expect(ProbeImage.instances).toHaveLength(0);
  });

  it('keeps the original bitmap in the model', () => {
    const { render } = createRender();
    const image = addImage(render, TRUNCATED_PNG);

    showImage(render, new ReImage(image));

    expect(image.bitmap).toBe(TRUNCATED_PNG);
    expect(image.toKetNode().data).toBe(TRUNCATED_PNG.split(',')[1]);
  });

  it('draws a valid image as is', () => {
    const { render, paperImage, drawnImages } = createRender();

    showImage(render, new ReImage(addImage(render, VALID_PNG)));
    ProbeImage.instances[0].onload?.();

    const [drawn] = drawnImages();
    expect(lastImageSource(paperImage)).toBe(VALID_PNG);
    expect(drawn.attr('src')).toBe(VALID_PNG);
    expect(drawn.node.dataset.imagePlaceholder).toBeUndefined();
  });

  it('swaps in the placeholder when the browser fails to load the image', () => {
    const { render, paperImage, drawnImages } = createRender();

    showImage(render, new ReImage(addImage(render, JPEG)));
    expect(lastImageSource(paperImage)).toBe(JPEG);

    ProbeImage.instances[0].onerror?.();

    const [drawn] = drawnImages();
    expect(drawn.attr('src')).toBe(BROKEN_IMAGE_PLACEHOLDER);
    expect(drawn.node.dataset.imagePlaceholder).toBe('true');
  });

  it('does not touch an element that was removed before loading failed', () => {
    const { render, drawnImages } = createRender();

    showImage(render, new ReImage(addImage(render, JPEG)));
    const [drawn] = drawnImages();
    drawn.node.remove();
    ProbeImage.instances[0].onerror?.();

    expect(drawn.attr('src')).toBe(JPEG);
    expect(drawn.node.dataset.imagePlaceholder).toBeUndefined();
  });

  it('keeps one pending listener per ReImage across re-renders', () => {
    const { render, drawnImages } = createRender();
    const reImage = new ReImage(addImage(render, JPEG));

    showImage(render, reImage);
    showImage(render, reImage);
    ProbeImage.instances[0].onerror?.();

    const [first, second] = drawnImages();
    expect(first.attr('src')).toBe(JPEG);
    expect(second.attr('src')).toBe(BROKEN_IMAGE_PLACEHOLDER);
  });

  it('draws the placeholder directly on re-render once loading failed', () => {
    const { render, paperImage } = createRender();
    const reImage = new ReImage(addImage(render, JPEG));

    showImage(render, reImage);
    ProbeImage.instances[0].onerror?.();
    showImage(render, reImage);

    expect(lastImageSource(paperImage)).toBe(BROKEN_IMAGE_PLACEHOLDER);
    expect(ProbeImage.instances).toHaveLength(1);
  });

  it('checks the bitmap again when it changes', () => {
    const { render, paperImage } = createRender();
    const image = addImage(render, TRUNCATED_PNG);
    const reImage = new ReImage(image);

    showImage(render, reImage);
    image.bitmap = VALID_PNG;
    showImage(render, reImage);

    expect(lastImageSource(paperImage)).toBe(VALID_PNG);
  });

  it('draws the bitmap as is when there is no browser Image', () => {
    vi.stubGlobal('Image', undefined);
    const { render, paperImage } = createRender();

    showImage(render, new ReImage(addImage(render, JPEG)));

    expect(lastImageSource(paperImage)).toBe(JPEG);
  });
});
