import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import svgr from 'vite-plugin-svgr';
import autoprefixer from 'autoprefixer';
import { license } from '../../license-banner.mjs';
import { BROWSER_BUILD_TARGET } from '../../build-config/browser-target.mjs';
import {
  mode,
  createReplaceValues,
} from '../../build-config/replace-values.mjs';
import { createTsconfigPathResolution } from '../../build-config/tsconfig-path-resolution.mjs';
import { createExternalPredicate } from '../../build-config/external-predicate.mjs';
import { createConsoleStripPlugin } from '../../build-config/console-strip-plugin.mjs';

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

const isProduction = process.env.NODE_ENV === mode.PRODUCTION;
const rootDir = fileURLToPath(new URL('.', import.meta.url));

// `ketcher-macromolecules` is listed in `dependencies`, so the predicate
// externalizes it. It is reached through the dynamic
// `import('ketcher-macromolecules')` in `src/Editor.tsx`, which stays a plain
// dynamic import (see `build.lib` below) in both outputs.
const { external } = createExternalPredicate({ pkg });

// Bundlers resolve `import()` with the `import` export condition, even in a CJS
// file. A bare `import('ketcher-macromolecules')` in the CJS output loaded its
// ES build into apps that `require()` this package, and that build imported
// this package's ES build: two ketcher-react copies with separate i18n
// instances, so Macromolecules mode showed translation keys (#13133). The CJS
// output names ketcher-macromolecules' CJS file instead, which requires this
// same file. It stays `import()`, not `require()`, so bundlers keep
// Macromolecules mode in its own lazily loaded chunk.
const cjsPaths = {
  'ketcher-macromolecules': 'ketcher-macromolecules/dist/index.js',
};

const valuesToReplace = createReplaceValues({
  version: pkg.version,
  isProduction,
});

const output = (format, entryFileNames) => ({
  dir: format === 'cjs' ? 'dist/cjs' : 'dist',
  format,
  exports: 'named',
  banner: license,
  entryFileNames,
  // Rollup 2 emitted the `__esModule` marker on CJS output; Rolldown does not
  // by default. Without it, TypeScript's and Babel's interop treat this as a
  // non-ES module and build a namespace of non-configurable getters, changing
  // behaviour for every CJS consumer using interop. Restored explicitly.
  // (Ignored for the `es` output, where it has no meaning.)
  esModule: true,
  paths: format === 'cjs' ? cjsPaths : undefined,
  // No code-split chunks are emitted today: `ketcher-macromolecules` is
  // external, so its dynamic import stays an `import()`. This is a guard
  // for when one appears. For the `es` format Rolldown names code-split chunks
  // `*.mjs` by default, while the Rollup baseline used `.js` for every emitted
  // file, so chunks are pinned to `.js`.
  chunkFileNames: '[name]-[hash].js',
});

export default defineConfig({
  // tsconfig.build.json limits resolution to the aliases used by this bundle;
  // tsconfig.json adds ketcher-core aliases for editor/typecheck support only.
  ...createTsconfigPathResolution(),
  css: {
    // rollup-plugin-postcss's default CSS-modules class name pattern -
    // Vite's own default differs, which would break consumers (and tests)
    // matching on class names like `App-module_canvas__<hash>`.
    modules: {
      generateScopedName: '[name]_[local]__[hash:base64:5]',
    },
    postcss: {
      plugins: [autoprefixer({ grid: 'autoplace' })],
    },
  },
  define: valuesToReplace,
  plugins: [
    svgr({ include: '**/*.svg' }),
    ...createConsoleStripPlugin({ root: rootDir, isProduction }),
  ],
  build: {
    target: BROWSER_BUILD_TARGET,
    // Rolldown minifies library output by default; Rollup did not. Publishing
    // minified library code breaks downstream stack traces and makes output
    // diffing impossible. See
    // .memory-bank/build.md.
    minify: false,
    // `build.cssMinify` tracks `isProduction`, mirroring
    // ketcher-macromolecules/vite.config.mjs - see that file's comment and
    // .memory-bank/build.md.
    cssMinify: isProduction,
    sourcemap: !isProduction,
    emptyOutDir: false,
    // Vite only skips wrapping dynamic import() in its browser-only preload
    // helper (window.dispatchEvent) when build.lib is set - modulePreload:
    // false alone does not suppress it. `src/Editor.tsx` dynamically imports
    // `ketcher-macromolecules`, and Rollup never injected this wrapper, so
    // that import must stay a plain dynamic import.
    lib: {
      entry: resolve(rootDir, pkg.source),
      formats: ['cjs', 'es'],
      // Single-file bundled output (no preserveModules here, matching the
      // Rollup baseline) - the CSS extracted alongside it must land at the
      // frozen `dist/index.css` path referenced by package.json's
      // `./dist/index.css` export.
      cssFileName: 'index',
    },
    modulePreload: false,
    rolldownOptions: {
      input: resolve(rootDir, pkg.source),
      external,
      // Tree-shaking is left at Rolldown's default - it was measured and
      // rejected for ketcher-core, and this package is not preserveModules
      // so the concern that motivated even trying it there does not apply
      // here.
      output: [output('cjs', 'index.js'), output('es', 'index.js')],
    },
  },
});
