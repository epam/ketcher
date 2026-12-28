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

/**
 * Rollup's peerDepsExternal({ includeDependencies: true }) externalized every
 * entry in `dependencies` and `peerDependencies`. No plugin equivalent exists
 * for Rolldown, so it is reproduced by hand from package.json here, shared by
 * every library's Vite config so the predicate itself is not re-derived per
 * package.
 *
 * peerDepsExternal externalizes a package's deep imports too (e.g.
 * `ajv/dist/runtime/ucs2length`, `lodash/fp`), not just the bare package
 * name. Rolldown's `external` array only does exact-string matching, so this
 * is reproduced as a predicate function.
 *
 * Node builtins that a package imports (such as `events`) are externalized the
 * same way when the package lists them in `dependencies`, as ketcher-core and
 * ketcher-standalone do. Nothing else is needed for them.
 */

/**
 * Dependencies whose JavaScript is bundled into the output even though they
 * are listed in `dependencies`. Their deep imports (stylesheets) stay external.
 *
 * clsx 1.x has a `module` field and no `exports`, so webpack and rspack hand
 * every `require('clsx')` the ES module namespace instead of the function.
 * Apps that load Ketcher's CommonJS builds through `require()` then throw
 * "is not a function" in the context menu (#13132):
 * - `react-contexify`'s CommonJS build calls `require('clsx')` directly.
 * - Bundled from its ES build, `react-contexify` still reaches clsx through
 *   `require('clsx')` in our CommonJS output, with Node's interop, which takes
 *   the namespace as the default export.
 * Bundling both leaves no `require('clsx')` in the output. `react-contexify`
 * stays in `dependencies` for its types and `react-contexify/ReactContexify.css`.
 */
const BUNDLED_DEPENDENCIES = new Set(['react-contexify', 'clsx']);

export const createExternalPredicate = ({ pkg }) => {
  const allExternals = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.peerDependencies || {}),
  ];

  const external = (id) =>
    !BUNDLED_DEPENDENCIES.has(id) &&
    allExternals.some((dep) => id === dep || id.startsWith(`${dep}/`));

  return { external };
};
