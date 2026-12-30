#!/usr/bin/env node
// Installs contributor-local OpenSpec and community agent skills.
// Run with `npm run setup:skills` after `npm install`.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_OPENSPEC_TOOLS = 'agents,claude';
export const DEFAULT_SKILLS_AGENT = 'claude-code';

const USAGE = `usage: setup-skills [options]

Install contributor-local OpenSpec and community agent skills.

Options:
  --openspec-tools <tools>  Comma-separated OpenSpec tool IDs (default: ${DEFAULT_OPENSPEC_TOOLS})
  --skills-agent <agent>    Agent passed to \`npx skills install -a\` (default: ${DEFAULT_SKILLS_AGENT})
  --skip-openspec           Skip generating local OpenSpec skills
  --skip-community          Skip installing community skills from skills-lock.json
  -h, --help                Show this help
`;

export function parseArgs(argv) {
  const options = {
    openspecTools: DEFAULT_OPENSPEC_TOOLS,
    skillsAgent: DEFAULT_SKILLS_AGENT,
    skipOpenspec: false,
    skipCommunity: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (arg === '--skip-openspec') {
      options.skipOpenspec = true;
    } else if (arg === '--skip-community') {
      options.skipCommunity = true;
    } else if (arg === '--openspec-tools') {
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        throw new Error('--openspec-tools requires a value');
      }
      options.openspecTools = value;
      i += 1;
    } else if (arg === '--skills-agent') {
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        throw new Error('--skills-agent requires a value');
      }
      options.skillsAgent = value;
      i += 1;
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }

  return options;
}

export function buildSteps(options, platform = process.platform) {
  const npx = platform === 'win32' ? 'npx.cmd' : 'npx';
  const steps = [];

  if (!options.skipOpenspec) {
    steps.push({
      label: `OpenSpec skills (${options.openspecTools})`,
      isOpenspec: true,
      command: npx,
      args: [
        '--no-install',
        'openspec',
        'init',
        '--tools',
        options.openspecTools,
        '--scope',
        'project',
        '--force',
        '--no-copilot-cloud',
      ],
    });
  }

  if (!options.skipCommunity) {
    steps.push({
      label: `Community skills (${options.skillsAgent})`,
      command: npx,
      args: ['skills', 'install', '-a', options.skillsAgent],
    });
  }

  return steps;
}

export function removeEmptySpecsDir(root) {
  const specsDir = join(root, 'openspec', 'specs');
  if (!existsSync(specsDir)) return false;
  const entries = readdirSync(specsDir);
  if (
    entries.length === 0 ||
    (entries.length === 1 && entries[0] === '.gitkeep')
  ) {
    rmSync(specsDir, { recursive: true, force: true });
    return true;
  }
  return false;
}

export function runSetupSkills(
  options,
  {
    root = ROOT,
    platform = process.platform,
    exec = defaultExec,
    cleanupSpecs = removeEmptySpecsDir,
    stdout = process.stdout,
    stderr = process.stderr,
  } = {},
) {
  const hadSpecsDir = existsSync(join(root, 'openspec', 'specs'));
  const steps = buildSteps(options, platform);
  for (const step of steps) {
    stdout.write(`Installing ${step.label}...\n`);
    const result = exec(step.command, step.args, { cwd: root });
    if (result.error) {
      stderr.write(
        `setup-skills: ${step.label} failed: ${result.error.message}\n`,
      );
      return 1;
    }
    if (result.status !== 0) {
      stderr.write(
        `setup-skills: ${step.label} exited with code ${result.status ?? 1}\n`,
      );
      return result.status ?? 1;
    }
    if (step.isOpenspec && !hadSpecsDir) {
      cleanupSpecs(root);
    }
  }
  return 0;
}

function defaultExec(command, args, { cwd }) {
  return spawnSync(command, args, { cwd, stdio: 'inherit' });
}

function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`setup-skills: ${error.message}\n${USAGE}`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  return runSetupSkills(options);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  process.exitCode = main(process.argv.slice(2));
}
