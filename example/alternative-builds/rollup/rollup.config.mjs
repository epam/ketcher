/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

// ALTERNATIVE build of the Ketcher example application with Rollup.
// The official build is Vite: example/vite.config.js. See ../README.md.
//
// Bundles the unchanged example/src against the built dist/ output of the
// Ketcher packages (run `npm run build:packages` from the repository root
// first), the way a downstream application consumes them.

import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import commonjs from '@rollup/plugin-commonjs';
import nodeResolve from '@rollup/plugin-node-resolve';
import replace from '@rollup/plugin-replace';
import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import { PROCESS_ENV_DEFINES, PUBLIC_PATH } from '../shared/env.mjs';
import { copyStaticFiles, renderPage } from '../shared/html.mjs';
import { ENTRIES, PAGES } from '../shared/pages.mjs';
import {
  CSS_DIR,
  EXAMPLE_SRC,
  EXAMPLE_TSCONFIG,
  JS_DIR,
  MEDIA_DIR,
  getOutDir,
} from '../shared/paths.mjs';
import { runPreflightChecks } from '../shared/preflight.mjs';
import { cssExtractPlugin } from './css-extract-plugin.mjs';
import { indigoAssetsPlugin } from './indigo-assets-plugin.mjs';

const BUNDLER_LABEL = 'Rollup';
const OUT_DIR = getOutDir('rollup');
const CSS_FILE_NAME = `${CSS_DIR}/main.css`;

runPreflightChecks();
rmSync(OUT_DIR, { recursive: true, force: true });

// Writes the four HTML pages and copies example/public. Runs after the CSS
// plugin has emitted the extracted stylesheet (plugins run in array order).
const htmlPagesPlugin = () => ({
  name: 'ketcher-html-pages',
  generateBundle(_options, bundle) {
    const outputs = Object.values(bundle);
    const styles = outputs
      .filter((output) => output.fileName.endsWith('.css'))
      .map((output) => `${PUBLIC_PATH}${output.fileName}`);

    for (const page of PAGES) {
      const entryChunk = outputs.find(
        (output) =>
          output.type === 'chunk' &&
          output.isEntry &&
          output.name === page.name,
      );
      if (!entryChunk) {
        this.error(`No entry chunk was emitted for the "${page.name}" page.`);
      }
      this.emitFile({
        type: 'asset',
        fileName: page.fileName,
        source: renderPage({
          template: page.template,
          bundlerLabel: BUNDLER_LABEL,
          styles,
          scripts: [
            { src: `${PUBLIC_PATH}${entryChunk.fileName}`, module: true },
          ],
        }),
      });
    }
  },
  writeBundle() {
    copyStaticFiles(OUT_DIR);
  },
});

// Known, harmless warnings from third-party code in node_modules.
const IGNORED_WARNINGS = new Set([
  // "use client" directives (MUI, Emotion) mean nothing outside React Server
  // Components.
  'MODULE_LEVEL_DIRECTIVE',
  // Top-level `this` in transpiled third-party ESM is undefined, as in browsers.
  'THIS_IS_UNDEFINED',
]);

export default {
  input: ENTRIES,
  output: {
    dir: OUT_DIR,
    format: 'es',
    entryFileNames: `${JS_DIR}/[name]-[hash].js`,
    chunkFileNames: `${JS_DIR}/[name]-[hash].js`,
    assetFileNames: `${MEDIA_DIR}/[name]-[hash][extname]`,
    sourcemap: false,
  },
  // Third-party packages (React, MUI, lodash, ...) have many harmless
  // circular imports; Rollup orders them correctly.
  onwarn(warning, warn) {
    if (IGNORED_WARNINGS.has(warning.code)) return;
    if (
      warning.code === 'CIRCULAR_DEPENDENCY' &&
      warning.ids?.every((id) => id.includes('node_modules'))
    ) {
      return;
    }
    warn(warning);
  },
  plugins: [
    replace({
      preventAssignment: true,
      values: PROCESS_ENV_DEFINES,
    }),
    nodeResolve({
      browser: true,
      // `events` is an npm dependency of ketcher-core/standalone, not Node's
      // built-in module.
      preferBuiltins: false,
      dedupe: ['react', 'react-dom'],
      extensions: ['.mjs', '.js', '.json', '.ts', '.tsx'],
    }),
    // React and most of its ecosystem are CommonJS. ketcher-core's ESM
    // output also keeps one guarded `require("raphael")`
    // (dist/application/render/raphael-extension.modern.js), so mixed
    // ESM/CommonJS modules must be transformed too.
    commonjs({
      transformMixedEsModules: true,
    }),
    // Transpiles example/src only; the packages' dist/ is already JavaScript.
    // Type checking stays where it is: `npm run test:types -w example`.
    typescript({
      tsconfig: EXAMPLE_TSCONFIG,
      include: [
        resolve(EXAMPLE_SRC, '**/*.ts'),
        resolve(EXAMPLE_SRC, '**/*.tsx'),
      ],
      noEmitOnError: false,
      noForceEmit: false,
      compilerOptions: {
        noEmit: false,
        declaration: false,
        sourceMap: false,
        module: 'esnext',
        importHelpers: false,
        // example/tsconfig.json sets outDir "dist" for its own no-emit type
        // check; the plugin requires both to describe Rollup's output.
        rootDir: EXAMPLE_SRC,
        outDir: OUT_DIR,
      },
    }),
    // All imported stylesheets, extracted to one file (see the plugin for
    // the order and the @import handling).
    cssExtractPlugin({
      fileName: CSS_FILE_NAME,
      entryNames: Object.keys(ENTRIES),
    }),
    indigoAssetsPlugin({
      importer: resolve(EXAMPLE_SRC, 'utils.ts'),
      chunkDir: JS_DIR,
    }),
    terser(),
    htmlPagesPlugin(),
  ],
};
