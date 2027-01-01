import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { NoResultError } from './flow.mjs';
import { errorReport, keepLabels, parseCommandLine } from './index.mjs';

test('the command line gives the settings of a run', () => {
  const settings = parseCommandLine(
    ['--pr', '12533', '--dry-run', '--finder-model', 'f', '--pr-dir', '../pr'],
    { GITHUB_REPOSITORY: 'someone/ketcher' },
  );
  assert.equal(settings.prNumber, 12533);
  assert.equal(settings.repo, 'someone/ketcher');
  assert.equal(settings.dryRun, true);
  assert.deepEqual(settings.flags, {
    finderModel: 'f',
    verifierModel: undefined,
  });
  assert.equal(settings.prDir, resolve('../pr'));
  assert.equal(settings.baseDir, resolve('.'));
  assert.equal(settings.logPath, 'review-run.json');
});

test('a local run saves its brief, by default next to the run log', () => {
  const settings = parseCommandLine(['--pr', '7', '--local']);
  assert.equal(settings.local, true);
  assert.equal(settings.dryRun, false);
  assert.equal(settings.briefPath, 'review-brief.md');
  const other = parseCommandLine(['--pr', '7', '--local', '--brief', 'b.md']);
  assert.equal(other.briefPath, 'b.md');
});

test('a run without a pull request number does not start', () => {
  assert.throws(() => parseCommandLine([]), /--pr <number> is required/);
  assert.throws(() => parseCommandLine(['--pr', 'abc']), /--pr <number>/);
});

test('an unknown option does not start a run', () => {
  assert.throws(
    () => parseCommandLine(['--pr', '1', '--dryrun']),
    /Unknown option/,
  );
});

test('a round without a result tells the workflow to keep the labels', () => {
  const output = join(mkdtempSync(join(tmpdir(), 'review-')), 'output');
  writeFileSync(output, 'other=1\n');
  keepLabels({ GITHUB_OUTPUT: output });
  assert.equal(readFileSync(output, 'utf8'), 'other=1\nkeep-labels=true\n');
  assert.doesNotThrow(() => keepLabels({}));
});

test('the job log gets the message of a round without a result, not its stack', () => {
  const error = new NoResultError(2, 'no finder pass gave a result', [
    'run failed (HTTP 401): Not logged in',
    'run failed (HTTP 401): Not logged in',
  ]);
  assert.equal(
    errorReport(error),
    [
      'Round 2 has no result: no finder pass gave a result. It posted no brief and is not counted, and the review label stays on the pull request. Take the label off and add it again to run the round once more.',
      'Reasons: run failed (HTTP 401): Not logged in',
    ].join('\n'),
  );
  const other = new Error('GitHub is down');
  assert.equal(errorReport(other), other);
});
