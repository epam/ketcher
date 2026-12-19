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

// ALTERNATIVE build of the Ketcher example application with Rspack.
// The official build is Vite: example/vite.config.js. See ../README.md.
//
// Rspack takes webpack's configuration, so this build reuses
// ../shared/webpack.base.mjs with Rspack's own plugins. SWC is built into
// Rspack: builtin:swc-loader compiles example/src with the options in
// ../swc/.swcrc, and SwcJsMinimizerRspackPlugin minifies every chunk.

import { readFileSync } from 'node:fs';
import { rspack } from '@rspack/core';
import { createWebpackConfig } from '../shared/webpack.base.mjs';

const swcOptions = JSON.parse(
  readFileSync(new URL('../swc/.swcrc', import.meta.url), 'utf8'),
);

export default createWebpackConfig({
  name: 'rspack',
  bundlerLabel: 'Rspack',
  scriptRule: {
    test: /\.tsx?$/,
    use: { loader: 'builtin:swc-loader', options: swcOptions },
  },
  minimizer: [new rspack.SwcJsMinimizerRspackPlugin()],
  bundler: {
    DefinePlugin: rspack.DefinePlugin,
    CssExtractPlugin: rspack.CssExtractRspackPlugin,
  },
});
