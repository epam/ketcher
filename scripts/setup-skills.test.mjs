import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  DEFAULT_OPENSPEC_TOOLS,
  DEFAULT_SKILLS_AGENT,
  buildSteps,
  parseArgs,
  removeEmptySpecsDir,
  runSetupSkills,
} from './setup-skills.mjs';

test('parseArgs returns defaults when given no flags', () => {
  assert.deepEqual(parseArgs([]), {
    openspecTools: DEFAULT_OPENSPEC_TOOLS,
    skillsAgent: DEFAULT_SKILLS_AGENT,
    skipOpenspec: false,
    skipCommunity: false,
    help: false,
  });
});

test('parseArgs accepts tool overrides and skip flags', () => {
  assert.deepEqual(
    parseArgs([
      '--openspec-tools',
      'agents,cursor',
      '--skills-agent',
      'cursor',
      '--skip-community',
    ]),
    {
      openspecTools: 'agents,cursor',
      skillsAgent: 'cursor',
      skipOpenspec: false,
      skipCommunity: true,
      help: false,
    },
  );
});

test('parseArgs rejects unknown flags and missing values', () => {
  assert.throws(() => parseArgs(['--bogus']), /unknown option/);
  assert.throws(() => parseArgs(['--openspec-tools']), /requires a value/);
  assert.throws(
    () => parseArgs(['--skills-agent', '--skip-openspec']),
    /requires a value/,
  );
});

test('buildSteps builds OpenSpec and community commands for POSIX and Windows', () => {
  const options = parseArgs([]);
  const posix = buildSteps(options, 'darwin');
  assert.equal(posix.length, 2);
  assert.equal(posix[0].command, 'npx');
  assert.deepEqual(posix[0].args, [
    '--no-install',
    'openspec',
    'init',
    '--tools',
    'agents,claude',
    '--scope',
    'project',
    '--force',
    '--no-copilot-cloud',
  ]);
  assert.equal(posix[1].command, 'npx');
  assert.deepEqual(posix[1].args, ['skills', 'install', '-a', 'claude-code']);

  const win = buildSteps(options, 'win32');
  assert.equal(win[0].command, 'npx.cmd');
  assert.equal(win[1].command, 'npx.cmd');
});

test('buildSteps honors skip flags', () => {
  assert.equal(buildSteps(parseArgs(['--skip-openspec']), 'linux').length, 1);
  assert.equal(buildSteps(parseArgs(['--skip-community']), 'linux').length, 1);
  assert.equal(
    buildSteps(parseArgs(['--skip-openspec', '--skip-community']), 'linux')
      .length,
    0,
  );
});

test('runSetupSkills runs all steps and stops on first failure', () => {
  const calls = [];
  const out = [];
  const err = [];
  const status = runSetupSkills(parseArgs([]), {
    root: '/repo',
    platform: 'linux',
    exec(command, args, opts) {
      calls.push({ command, args, cwd: opts.cwd });
      return { status: calls.length === 1 ? 1 : 0 };
    },
    stdout: { write: (s) => out.push(s) },
    stderr: { write: (s) => err.push(s) },
  });
  assert.equal(status, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cwd, '/repo');
  assert.match(err.join(''), /exited with code 1/);
});

test('runSetupSkills returns 0 when all steps succeed', () => {
  const calls = [];
  const status = runSetupSkills(parseArgs([]), {
    root: '/repo',
    platform: 'linux',
    exec(command, args) {
      calls.push([command, ...args].join(' '));
      return { status: 0 };
    },
    stdout: { write() {} },
    stderr: { write() {} },
  });
  assert.equal(status, 0);
  assert.equal(calls.length, 2);
});

test('removeEmptySpecsDir removes placeholder openspec/specs but keeps real specs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-skills-'));
  try {
    const specsDir = join(dir, 'openspec', 'specs');
    mkdirSync(specsDir, { recursive: true });
    writeFileSync(join(specsDir, '.gitkeep'), '');
    assert.equal(removeEmptySpecsDir(dir), true);
    assert.equal(existsSync(specsDir), false);

    mkdirSync(specsDir, { recursive: true });
    writeFileSync(join(specsDir, 'feature.md'), '# real spec\n');
    assert.equal(removeEmptySpecsDir(dir), false);
    assert.equal(existsSync(specsDir), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
