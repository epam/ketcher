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

// Webpack configuration shared by the webpack-API alternative builds:
// "webpack" (ts-loader + Terser) and "swc" (swc-loader + SWC minifier) run on
// webpack 5; "rspack" runs on Rspack, which takes the same configuration.
// The builds differ only in the bundler API, the TypeScript transform and
// the JavaScript minifier passed in here.
//
// What webpack handles natively and therefore needs no configuration:
// - CommonJS dependencies, and the guarded `require("raphael")` inside
//   ketcher-core's ESM output (the packages have no "type": "module", so
//   their .js files are parsed as javascript/auto).
// - Dynamic import() of ketcher-macromolecules and Miew: split chunks.
// - The Indigo worker and .wasm of ketcher-standalone/dist/binaryWasm:
//   `new Worker(new URL(..., import.meta.url))` becomes a worker chunk, and
//   the worker's `new URL('./x.wasm', import.meta.url)` an asset module.

import { createRequire } from 'node:module';
import MiniCssExtractPlugin from 'mini-css-extract-plugin';
import webpack from 'webpack';
import { PROCESS_ENV_DEFINES, PUBLIC_PATH } from './env.mjs';
import { copyStaticFiles, renderPage } from './html.mjs';
import { ENTRIES, PAGES } from './pages.mjs';
import {
  CSS_DIR,
  EXAMPLE_ROOT,
  EXAMPLE_SRC,
  JS_DIR,
  MEDIA_DIR,
  getOutDir,
} from './paths.mjs';
import { runPreflightChecks } from './preflight.mjs';

const require = createRequire(import.meta.url);

/**
 * Webpack resolves loaders from `context` (example/) upwards, which never
 * reaches this folder's node_modules. Loaders are therefore given as
 * absolute paths resolved from here.
 */
export const resolveLoader = (name) => require.resolve(name);

// Writes one HTML page per entry with that entry's initial JS and CSS files in
// webpack's order, then copies example/public.
class HtmlPagesPlugin {
  constructor({ bundlerLabel, outDir }) {
    this.bundlerLabel = bundlerLabel;
    this.outDir = outDir;
  }

  apply(compiler) {
    const { RawSource } = compiler.webpack.sources;

    compiler.hooks.thisCompilation.tap(HtmlPagesPlugin.name, (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: HtmlPagesPlugin.name,
          stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE,
        },
        () => {
          for (const page of PAGES) {
            const files = compilation.entrypoints.get(page.name).getFiles();
            const html = renderPage({
              template: page.template,
              bundlerLabel: this.bundlerLabel,
              styles: files
                .filter((file) => file.endsWith('.css'))
                .map((file) => `${PUBLIC_PATH}${file}`),
              scripts: files
                .filter((file) => file.endsWith('.js'))
                .map((file) => ({
                  src: `${PUBLIC_PATH}${file}`,
                  module: false,
                })),
            });
            compilation.emitAsset(page.fileName, new RawSource(html));
          }
        },
      );
    });

    compiler.hooks.afterEmit.tap(HtmlPagesPlugin.name, () => {
      copyStaticFiles(this.outDir);
    });
  }
}

/**
 * @param {object} options
 * @param {string} options.name output folder under dist/, e.g. "webpack"
 * @param {string} options.bundlerLabel shown in the page title
 * @param {import('webpack').RuleSetRule} options.scriptRule transpiles example/src
 * @param {import('webpack').WebpackPluginInstance[]} options.minimizer JS minifier
 * @param {object} [options.bundler] the bundler's plugin API. Defaults to
 *   webpack 5. Rspack passes its own DefinePlugin and CssExtractRspackPlugin,
 *   because plugin instances of one bundler do not run in the other.
 */
export const createWebpackConfig = ({
  name,
  bundlerLabel,
  scriptRule,
  minimizer,
  bundler = {
    DefinePlugin: webpack.DefinePlugin,
    CssExtractPlugin: MiniCssExtractPlugin,
  },
}) => {
  runPreflightChecks();
  const outDir = getOutDir(name);

  return {
    name,
    mode: 'production',
    target: 'web',
    context: EXAMPLE_ROOT,
    entry: ENTRIES,
    output: {
      path: outDir,
      publicPath: PUBLIC_PATH,
      filename: `${JS_DIR}/[name]-[contenthash:8].js`,
      chunkFilename: `${JS_DIR}/[name]-[contenthash:8].js`,
      assetModuleFilename: `${MEDIA_DIR}/[name]-[contenthash:8][ext]`,
      clean: true,
    },
    resolve: {
      extensions: ['.tsx', '.ts', '.mjs', '.js', '.json'],
    },
    module: {
      rules: [
        { ...scriptRule, include: EXAMPLE_SRC },
        {
          // Plain global CSS. The packages ship compiled dist/index.css, so
          // no Less and no CSS Modules here. css-loader resolves
          // example/src/index.css's `@import '@csstools/normalize.css'`.
          test: /\.css$/i,
          // Stylesheets imported for their side effects only (for example
          // react-contexify's, from ketcher-react) must never be
          // tree-shaken.
          sideEffects: true,
          use: [bundler.CssExtractPlugin.loader, resolveLoader('css-loader')],
        },
      ],
    },
    plugins: [
      // `mode: 'production'` already defines process.env.NODE_ENV with the
      // same value.
      new bundler.DefinePlugin(PROCESS_ENV_DEFINES),
      new bundler.CssExtractPlugin({
        filename: `${CSS_DIR}/[name]-[contenthash:8].css`,
        chunkFilename: `${CSS_DIR}/[name]-[contenthash:8].css`,
      }),
      new HtmlPagesPlugin({ bundlerLabel, outDir }),
    ],
    optimization: {
      minimize: true,
      minimizer,
      runtimeChunk: 'single',
      splitChunks: { chunks: 'all' },
    },
    // The Indigo .wasm (~12 MB) and the editor bundles are large by design;
    // chunk-size budgets are the official Vite build's concern.
    performance: { hints: false },
    ignoreWarnings: [
      // ketcher-core's published dist/ contains Rolldown's `__require`
      // runtime helper, which webpack cannot analyse statically. The helper
      // is exported but never called anywhere in that dist/, so the warning
      // is harmless; any webpack consumer of ketcher-core sees it. Only this
      // exact module and message are ignored, so new warnings still show.
      {
        module: /ketcher-core[\\/]dist[\\/]_virtual[\\/]_rolldown[\\/]runtime/,
        message: /Critical dependency: require function is used in a way/,
      },
    ],
    devtool: false,
    stats: 'errors-warnings',
  };
};
