import { afterEach, vi } from 'vitest';
import { notifyRenderComplete } from './src/application/render/notifyRenderComplete';

vi.stubGlobal('ketcher', {});
vi.mock('paper', () => ({}));

afterEach(() => {
  notifyRenderComplete.cancel();
});
