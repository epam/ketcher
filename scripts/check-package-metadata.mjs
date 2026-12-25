#!/usr/bin/env node

import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXEC_TIMEOUT_MS, npmPack } from './npm-pack.mjs';

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const PACKAGE_NAMES = [
  'ketcher-core',
  'ketcher-standalone',
  'ketcher-macromolecules',
  'ketcher-react',
];
// ATW's Node 16 profile reports these exact ESM targets as ambiguous .js
// files; the packages' Node 24.20+ floor enables syntax detection, for
// `import` and for `require()` alike. The validator permits only these
// resolution/package/entrypoint/file combinations.
const ATW_NODE_24_ESM_TARGETS = {
  'node16-esm': {
    'ketcher-standalone': {
      '.': 'dist/main.js',
      './dist/binaryWasm': 'dist/binaryWasm/main.js',
      './dist/jsNoRender': 'dist/jsNoRender/main.js',
      './dist/binaryWasmNoRender': 'dist/binaryWasmNoRender/main.js',
    },
    'ketcher-macromolecules': {
      '.': 'dist/index.modern.js',
    },
    'ketcher-react': {
      '.': 'dist/index.js',
    },
  },
  // The binaryWasm variants are ESM-only, and their `default` condition
  // points `require` at the ESM file so CommonJS bundler builds resolve them.
  'node16-cjs': {
    'ketcher-standalone': {
      './dist/binaryWasm': 'dist/binaryWasm/main.js',
      './dist/binaryWasmNoRender': 'dist/binaryWasmNoRender/main.js',
    },
  },
};
const ATW_EXCLUDED_ENTRYPOINTS = {
  // ATW analyzes JS/types, not CSS export subpaths; publint still checks the tarball.
  'ketcher-macromolecules': ['./dist/index.css'],
  'ketcher-react': ['./dist/index.css'],
};
// A published .d.ts that declares runtime values must have a sibling .js. A
// bundler that drops the .js (for example Rolldown inlining a constant module)
// leaves consumers with a type for a value that is not there. Type-only .d.ts
// files need no .js. A `const enum` declaration has no runtime value, so it
// does not count. A barrel that re-exports a runtime value (`export * from`, or
// `export { x } from` without a `type` modifier) needs its .js too.
//
// Only the packages listed here are checked. Exemptions are the orphans
// measured at the time of writing: each declares runtime values that no
// emitted .js uses, and the list must shrink when they go. Stale entries fail
// the check.
const DTS_RUNTIME_CHECKED_PACKAGES = new Set(['ketcher-core']);
const DTS_RUNTIME_DECLARATION =
  /^export (?:declare )?(?:const (?!enum )|let |var |function |class |enum |abstract class |namespace |default )/m;
const DTS_REEXPORT = /^export (\*(?: as \w+)?|\{([^}]*)\}) from /gm;
const DTS_WITHOUT_JS_EXEMPTIONS = {
  'ketcher-core': [
    // AtomCIP and BondCIP enums; no emitted .js references them.
    'dist/domain/entities/types.d.ts',
    // Barrels that re-export runtime values but emit no .js. Each re-exported
    // value still ships from its own emitted .js, and no emitted .js imports
    // these paths. The package has no `exports` map, so a deep runtime import
    // of one of these paths would fail: a real gap, not just a type-only file.
    // Remove the entry once the barrel is emitted or deleted.
    'dist/domain/entities/internal.d.ts',
    'dist/domain/types/index.d.ts',
    'dist/application/editor/modes/internal.d.ts',
    'dist/application/render/renderers/TransientView/index.d.ts',
    // Type-only barrels: they re-export types, so no .js is emitted. The
    // syntactic rule above cannot tell them apart from runtime barrels.
    'dist/types/index.d.ts',
    'dist/domain/services/renderer/index.d.ts',
  ],
};
const packageDir = join(
  repoRoot,
  'node_modules',
  '.cache',
  'ketcher-package-metadata',
);

function main() {
  rmSync(packageDir, { recursive: true, force: true });
  mkdirSync(packageDir, { recursive: true });

  log('Checking internal dependencies pin the release version...');
  checkInternalDependencyVersions();

  log('Checking CommonJS entries load the CJS builds of packages...');
  checkCjsEntriesLoadCjsBuilds();

  try {
    for (const packageName of PACKAGE_NAMES) {
      const pkgDir = join(repoRoot, 'packages', packageName);
      log(`Packing ${packageName}...`);
      const tarball = npmPack(pkgDir, packageDir);

      if (DTS_RUNTIME_CHECKED_PACKAGES.has(packageName)) {
        log(
          `Checking runtime .d.ts files have .js siblings in ${packageName}...`,
        );
        checkRuntimeDtsHaveJs(
          tarball,
          packageName,
          join(packageDir, 'unpacked', packageName),
        );
      }

      log(`Running publint on ${packageName}...`);
      run(join(repoRoot, 'node_modules', '.bin', 'publint'), [
        'run',
        tarball,
        '--level',
        'error',
        '--pack=false',
      ]);

      log(`Running Are The Types Wrong on ${packageName}...`);
      const excludedEntrypoints = ATW_EXCLUDED_ENTRYPOINTS[packageName];
      const entrypoints = getAtwEntrypoints(pkgDir, excludedEntrypoints);
      checkAreTheTypesWrong(tarball, packageName, entrypoints);
    }

    log('All packed package metadata checks passed.');
  } finally {
    rmSync(packageDir, { recursive: true, force: true });
  }
}

function getAtwEntrypoints(pkgDir, excludedEntrypoints = []) {
  const { exports } = readJson(join(pkgDir, 'package.json'));
  const entrypoints =
    exports && typeof exports === 'object' && !Array.isArray(exports)
      ? Object.keys(exports)
      : ['.'];

  return entrypoints.filter(
    (entrypoint) => !excludedEntrypoints.includes(entrypoint),
  );
}

function checkAreTheTypesWrong(tarball, packageName, entrypoints) {
  const command = join(repoRoot, 'node_modules', '.bin', 'attw');
  const allowedFindings = [];

  for (const entrypoint of entrypoints) {
    const result = spawnSync(
      command,
      [
        tarball,
        '--profile',
        'strict',
        '--format',
        'json',
        '--entrypoints',
        entrypoint,
      ],
      {
        cwd: repoRoot,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        timeout: EXEC_TIMEOUT_MS,
      },
    );

    if (result.error) throw result.error;

    let report;
    try {
      report = JSON.parse(result.stdout);
    } catch {
      throw new Error(
        `Are The Types Wrong did not return JSON for ${packageName} ` +
          `${entrypoint}.\n${result.stderr || result.stdout}`,
      );
    }

    const entrypointFindings = validateAtwReport(report, packageName);
    if (result.status !== 0 && entrypointFindings.length === 0) {
      throw new Error(
        `Are The Types Wrong exited with status ${result.status} for ` +
          `${packageName} ${entrypoint}.`,
      );
    }
    if (result.status !== 0 && result.status !== 1) {
      throw new Error(
        `Are The Types Wrong exited with status ${result.status} for ` +
          `${packageName} ${entrypoint}.`,
      );
    }

    allowedFindings.push(...entrypointFindings);
  }

  if (allowedFindings.length) {
    log(
      `${packageName}: allowed ${allowedFindings.length} Node 24 ESM ` +
        `syntax finding(s) in the exact declared resolutions (${allowedFindings.join(', ')}).`,
    );
  } else {
    log(`${packageName}: no problems found.`);
  }
}

function validateAtwReport(report, packageName) {
  const problems = Object.entries(report.problems ?? {}).flatMap(
    ([rule, findings]) => findings.map((finding) => ({ rule, finding })),
  );
  const visibleProblemIds = new Set();
  const allowedFindings = [];
  const rejectedFindings = [];

  for (const [entrypoint, data] of Object.entries(
    report.analysis?.entrypoints ?? {},
  )) {
    for (const [resolutionName, resolution] of Object.entries(
      data.resolutions ?? {},
    )) {
      for (const problemId of resolution.visibleProblems ?? []) {
        visibleProblemIds.add(problemId);
        const problem = problems[problemId];
        if (!problem) {
          rejectedFindings.push(
            `${entrypoint} (${resolutionName}): unknown ATW problem ${problemId}`,
          );
          continue;
        }

        const expectedFile =
          ATW_NODE_24_ESM_TARGETS[resolutionName]?.[packageName]?.[entrypoint];
        const expectedFileSuffix = expectedFile
          ? `/${packageName}/${expectedFile}`
          : undefined;
        const reportedFile = problem.finding.fileName?.replaceAll('\\', '/');
        const implementationFile =
          resolution.implementationResolution?.fileName?.replaceAll('\\', '/');
        const isExpectedNode24EsmTarget =
          problem.rule === 'UnexpectedModuleSyntax' &&
          expectedFileSuffix &&
          reportedFile?.endsWith(expectedFileSuffix) &&
          implementationFile === reportedFile;

        if (isExpectedNode24EsmTarget) {
          allowedFindings.push(`${entrypoint} (${resolutionName})`);
        } else {
          rejectedFindings.push(
            `${problem.rule} at ${entrypoint} (${resolutionName}): ` +
              `${problem.finding.fileName ?? 'unknown file'}`,
          );
        }
      }
    }
  }

  for (const [problemId, problem] of problems.entries()) {
    if (!visibleProblemIds.has(problemId)) {
      rejectedFindings.push(
        `${problem.rule}: unscoped finding at ${problem.finding.fileName ?? 'unknown file'}`,
      );
    }
  }

  if (rejectedFindings.length > 0) {
    throw new Error(
      `Are The Types Wrong found unsupported metadata problems for ${packageName}:\n` +
        rejectedFindings.map((finding) => `- ${finding}`).join('\n'),
    );
  }

  return allowedFindings;
}

function checkRuntimeDtsHaveJs(tarball, packageName, unpackDir) {
  rmSync(unpackDir, { recursive: true, force: true });
  mkdirSync(unpackDir, { recursive: true });
  execFileSync('tar', ['-xzf', tarball, '-C', unpackDir], {
    timeout: EXEC_TIMEOUT_MS,
  });

  const packageRoot = join(unpackDir, 'package');
  const orphans = readdirSync(join(packageRoot, 'dist'), { recursive: true })
    .map((entry) => `dist/${entry.replaceAll('\\', '/')}`)
    .filter((file) => file.endsWith('.d.ts'))
    .filter(
      (file) => !existsSync(join(packageRoot, file.replace(/\.d\.ts$/, '.js'))),
    )
    .filter((file) => {
      const source = readFileSync(join(packageRoot, file), 'utf8');
      return (
        DTS_RUNTIME_DECLARATION.test(source) || declaresRuntimeReexport(source)
      );
    });

  const exemptions = DTS_WITHOUT_JS_EXEMPTIONS[packageName] ?? [];
  const problems = [
    ...orphans
      .filter((file) => !exemptions.includes(file))
      .map(
        (file) => `- ${file} declares runtime values but has no sibling .js`,
      ),
    ...exemptions
      .filter((file) => !orphans.includes(file))
      .map(
        (file) =>
          `- ${file} is in DTS_WITHOUT_JS_EXEMPTIONS but no longer lacks a .js; remove the exemption`,
      ),
  ];
  if (problems.length) {
    throw new Error(
      `Runtime .d.ts check failed for ${packageName}:\n${problems.join('\n')}`,
    );
  }
}

// `export * from` and named re-exports are runtime unless every specifier is
// `type`-only (`export type * from` is a separate form that does not match).
function declaresRuntimeReexport(source) {
  for (const [, starOrClause, specifierList] of source.matchAll(DTS_REEXPORT)) {
    if (starOrClause.startsWith('*')) return true;
    const specifiers = specifierList
      .split(',')
      .map((specifier) => specifier.trim())
      .filter(Boolean);
    if (specifiers.some((specifier) => !/^type\s/.test(specifier))) {
      return true;
    }
  }
  return false;
}

// The four packages ship together, so each must depend on the others at the
// exact version it is published with. A range such as "*" lets npm resolve a
// consumer's install to a different published version, for example
// ketcher-macromolecules@latest next to ketcher-core@3.23.0-dev.2, and the
// older package then imports exports that no longer exist.
function checkInternalDependencyVersions() {
  const manifests = PACKAGE_NAMES.map((packageName) =>
    readJson(join(repoRoot, 'packages', packageName, 'package.json')),
  );
  const versions = new Set(manifests.map((manifest) => manifest.version));
  if (versions.size !== 1) {
    throw new Error(
      `The packages must share one version, found: ${[...versions].join(', ')}.`,
    );
  }
  const [version] = versions;
  const problems = [];

  for (const manifest of manifests) {
    for (const field of [
      'dependencies',
      'peerDependencies',
      'optionalDependencies',
    ]) {
      for (const [dependency, range] of Object.entries(manifest[field] ?? {})) {
        if (PACKAGE_NAMES.includes(dependency) && range !== version) {
          problems.push(
            `${manifest.name} ${field}.${dependency} is "${range}", expected "${version}"`,
          );
        }
      }
    }
  }

  if (problems.length) {
    throw new Error(
      `Internal dependencies must pin the release version:\n  ${problems.join('\n  ')}`,
    );
  }
}

// A bundler resolves `import()` with the `import` export condition, even inside
// a CommonJS file. When a CJS entry loads a package through `import()` and that
// package's `exports` give `import` and `require` different files, an app that
// `require()`s the entry bundles the package's ESM build next to its CJS one:
// ketcher-react's CJS build loaded ketcher-macromolecules' ESM build, which
// imported ketcher-react's ESM build, so the app held two ketcher-react copies
// with separate i18n instances (#13133). Relative imports are the package's own
// chunks and are fine. Only single-file `require` targets in `exports` are
// read: ketcher-core publishes one CJS file per module through `main`.
const BARE_DYNAMIC_IMPORT =
  /\bimport\(\s*(?:\/\*[\s\S]*?\*\/\s*)*["']([^"'./][^"']*)["']\s*\)/g;

function checkCjsEntriesLoadCjsBuilds() {
  const problems = [];

  for (const packageName of PACKAGE_NAMES) {
    const pkgDir = join(repoRoot, 'packages', packageName);
    const { exports } = readJson(join(pkgDir, 'package.json'));
    for (const file of collectRequireTargets(exports)) {
      if (!file.endsWith('.js')) continue;
      const source = readFileSync(join(pkgDir, file), 'utf8');
      for (const [, specifier] of source.matchAll(BARE_DYNAMIC_IMPORT)) {
        const importTarget = resolveExport(pkgDir, specifier, 'import');
        const requireTarget = resolveExport(pkgDir, specifier, 'require');
        const site = `${packageName}/${file.replace(/^\.\//, '')}: import("${specifier}")`;
        if (importTarget === null || requireTarget === null) {
          problems.push(`${site} names a subpath its package does not export`);
        } else if (importTarget !== requireTarget) {
          problems.push(
            `${site} resolves to ${importTarget}, require() to ${requireTarget}`,
          );
        }
      }
    }
  }

  if (problems.length) {
    throw new Error(
      'CommonJS entries must import() the CJS build of each package: name ' +
        'an exported CJS file (Rolldown `output.paths`) when `import` and ' +
        `\`require\` resolve apart:\n  ${problems.join('\n  ')}`,
    );
  }
}

// Files reached through a `require` condition, at any depth of `exports`.
function collectRequireTargets(exportsField, underRequire = false) {
  if (typeof exportsField === 'string')
    return underRequire ? [exportsField] : [];
  if (!exportsField || typeof exportsField !== 'object') return [];
  return Object.entries(exportsField).flatMap(([key, value]) =>
    key === 'types'
      ? []
      : collectRequireTargets(value, underRequire || key === 'require'),
  );
}

// The file `exports` maps `specifier` to under `condition`; null when the
// package has `exports` but none matches; undefined when it has no `exports`
// (webpack and rspack then read the same `mainFields` for `import()` and
// `require()`). Reads only the `import`, `require` and `default` conditions,
// not subpath patterns (`*`), arrays, or `module`/`browser`/`node`; none of the
// packages these entries load needs them.
function resolveExport(fromDir, specifier, condition) {
  const segments = specifier.split('/');
  const nameLength = specifier.startsWith('@') ? 2 : 1;
  const name = segments.slice(0, nameLength).join('/');
  const subpath = ['.', ...segments.slice(nameLength)].join('/');
  const manifestPath = [
    join(fromDir, 'node_modules'),
    join(repoRoot, 'node_modules'),
  ]
    .map((dir) => join(dir, name, 'package.json'))
    .find((path) => existsSync(path));
  if (!manifestPath) throw new Error(`Cannot find package "${name}".`);
  const { exports } = readJson(manifestPath);
  if (exports === undefined) return undefined;
  const isSubpathMap =
    typeof exports === 'object' && Object.keys(exports)[0]?.startsWith('.');
  const entry = isSubpathMap
    ? exports[subpath]
    : subpath === '.'
      ? exports
      : undefined;
  return pickCondition(entry, condition) ?? null;
}

function pickCondition(entry, condition) {
  if (typeof entry === 'string' || !entry) return entry;
  for (const [key, value] of Object.entries(entry)) {
    if (key !== condition && key !== 'default') continue;
    const target = pickCondition(value, condition);
    if (target) return target;
  }
  return undefined;
}

function run(command, args) {
  execFileSync(command, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    timeout: EXEC_TIMEOUT_MS,
  });
}

function log(message) {
  console.log(`[check-package-metadata] ${message}`);
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

try {
  main();
} catch (err) {
  console.error(`\n❌ [check-package-metadata] ${err.message}\n`);
  process.exitCode = 1;
}
