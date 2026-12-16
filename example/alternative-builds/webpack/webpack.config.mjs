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

// ALTERNATIVE build of the Ketcher example application with Webpack.
// The official build is Vite: example/vite.config.js. See ../README.md.
//
// Bundling: webpack (../shared/webpack.base.mjs).
// TypeScript: ts-loader, transpile only - type checking stays in
// `npm run test:types -w example`.
// Minification: Terser (webpack's default minimizer).

import TerserPlugin from 'terser-webpack-plugin';
import { EXAMPLE_SRC, EXAMPLE_TSCONFIG } from '../shared/paths.mjs';
import { createWebpackConfig, resolveLoader } from '../shared/webpack.base.mjs';

export default createWebpackConfig({
  name: 'webpack',
  bundlerLabel: 'Webpack',
  scriptRule: {
    test: /\.tsx?$/,
    use: {
      loader: resolveLoader('ts-loader'),
      options: {
        configFile: EXAMPLE_TSCONFIG,
        transpileOnly: true,
        compilerOptions: {
          noEmit: false,
          declaration: false,
          sourceMap: false,
          module: 'esnext',
          // TypeScript 6 requires an explicit rootDir once output is emitted
          // (TS5011); example/tsconfig.json only type-checks, so has none.
          rootDir: EXAMPLE_SRC,
        },
      },
    },
  },
  minimizer: [new TerserPlugin()],
});
