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

// ALTERNATIVE build of the Ketcher example application with SWC.
// The official build is Vite: example/vite.config.js. See ../README.md.
//
// SWC is a compiler, not a bundler: it transforms one file at a time and does
// not resolve packages, link modules, split chunks, extract CSS, or emit the
// Indigo worker and .wasm. Webpack is therefore the bundler of this build
// (../shared/webpack.base.mjs, the same bundling as the "webpack" build), and
// SWC does all JavaScript processing:
// - compilation: swc-loader transforms example/src (TypeScript + JSX) with
//   the options in ./.swcrc;
// - minification: terser-webpack-plugin runs SWC's minifier (swcMinify) over
//   every emitted chunk instead of Terser.

import { readFileSync } from 'node:fs';
import TerserPlugin from 'terser-webpack-plugin';
import { createWebpackConfig, resolveLoader } from '../shared/webpack.base.mjs';

// Read explicitly (`swcrc: false`) so that SWC does not search for other
// .swcrc files relative to the working directory.
const swcOptions = JSON.parse(
  readFileSync(new URL('./.swcrc', import.meta.url), 'utf8'),
);

export default createWebpackConfig({
  name: 'swc',
  bundlerLabel: 'SWC',
  scriptRule: {
    test: /\.tsx?$/,
    use: {
      loader: resolveLoader('swc-loader'),
      options: { ...swcOptions, swcrc: false },
    },
  },
  minimizer: [
    new TerserPlugin({
      minify: TerserPlugin.swcMinify,
      // SWC minifier options (Terser-compatible names).
      terserOptions: {
        compress: true,
        mangle: true,
      },
    }),
  ],
});
