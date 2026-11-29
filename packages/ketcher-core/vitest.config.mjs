import { mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.mjs';

export default mergeConfig(viteConfig, {
  test: {
    environment: 'happy-dom',
    globals: true,
    testTimeout: 20_000,
    hookTimeout: 20_000,
    include: ['**/__tests__/**/*.{spec,test}.{ts,js}'],
    setupFiles: ['../vitest.happy-dom.setup.mjs', './vitest.setup.mjs'],
  },
});
