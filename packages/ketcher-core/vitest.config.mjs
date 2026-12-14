import { mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.mjs';

export default mergeConfig(viteConfig, {
  test: {
    environment: 'happy-dom',
    globals: true,
    // Higher concurrency can time out lazy monomer-library imports under load.
    maxWorkers: 4,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    include: ['**/__tests__/**/*.{spec,test}.{ts,js}'],
    setupFiles: ['../vitest.happy-dom.setup.mjs', './vitest.setup.mjs'],
  },
});
