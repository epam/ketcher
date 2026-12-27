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

// ALTERNATIVE build of the Ketcher example application with Next.js 16 and
// Turbopack (the default bundler of `next build` since Next.js 16).
// The official build is Vite: example/vite.config.js. See ../README.md.
//
// Run through ./build.mjs, which runs the preflight checks first and copies
// example/public and example/serve.json into the output afterwards.
//
// - `output: 'export'` writes a static site into distDir: one HTML file per
//   route in ./app, so the same smoke test serves it like the other builds.
//   Build intermediates stay in ./.next (git-ignored).
// - The pages in ./app render the unchanged components from example/src
//   through `next/dynamic` with `ssr: false`, so Next.js prerenders only the
//   loading fallback and the editor mounts in the browser. Without it the
//   build fails: on the server `paper` loads its Node build, which requires
//   jsdom. example-ssr/ is the check for server rendering.
// - turbopack.root is the repository root: example/src, packages/*/dist and
//   the root node_modules all lie outside this folder, and Turbopack resolves
//   no file outside its root.

import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODE, PUBLIC_URL } from '../shared/env.mjs';
import { getOutDir, PACKAGES_ROOT, REPO_ROOT } from '../shared/paths.mjs';

const PROJECT_DIR = fileURLToPath(new URL('.', import.meta.url));

// Next.js inlines these `process.env.*` values into client code, as
// ../shared/env.mjs gives them to the other builds. Next.js sets NODE_ENV
// itself, and `env` accepts only string values.
const env = Object.fromEntries(
  Object.entries({
    MODE,
    PUBLIC_URL,
    REACT_APP_API_PATH: process.env.REACT_APP_API_PATH || '',
    API_PATH: process.env.API_PATH || process.env.REACT_APP_API_PATH,
    KETCHER_ENABLE_REDUX_LOGGER: 'false',
  }).filter(([, value]) => value !== undefined),
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  distDir: relative(PROJECT_DIR, getOutDir('nextjs')),
  basePath: PUBLIC_URL.replace(/\/$/, ''),
  env,
  turbopack: {
    root: REPO_ROOT,
    resolveAlias: {
      // Turbopack applies the `paths` of the tsconfig.json nearest to each
      // file, also to files in packages/*/dist. packages/ketcher-react/
      // tsconfig.json maps `ketcher-core` to ../ketcher-core/src, so without
      // this alias ketcher-react/dist would bundle ketcher-core's sources.
      // Only this monorepo has the problem: the published packages contain
      // no tsconfig.json.
      'ketcher-core': relative(
        PROJECT_DIR,
        resolve(PACKAGES_ROOT, 'ketcher-core/dist/index.modern.js'),
      ),
    },
  },
};

export default nextConfig;
