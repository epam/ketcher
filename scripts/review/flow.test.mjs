// Test of a whole review round with a fake GitHub and a fake model runner.
// It covers what the unit tests cannot see and what costs money or touches
// someone else's pull request when it breaks: the round limit, the dry run,
// label removal on failure, the reviewed label only after a posted brief, a
// review GitHub refuses, no repeat in a later round, and a round whose model
// runs failed, which must not read as a clean review. The prompts, rules and
// documents are the real ones of this checkout.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BOT_LOGIN, LABELS } from './config.mjs';
import { runReview } from './flow.mjs';
import { fingerprint } from './merge.mjs';
import { NO_TOKENS, sumTokens } from './runner.mjs';
import { readMarker, writeMarker } from './state.mjs';

const fixture = (name) =>
  readFileSync(new URL(`../fixtures/review/${name}`, import.meta.url), 'utf8');

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

const FILE = 'packages/ketcher-core/src/utilities/label.ts';
const BASE = 'b'.repeat(40);
const HEAD = 'c'.repeat(40);
const PREVIOUS_HEAD = 'd'.repeat(40);
const MODEL = 'claude-sonnet-5-5';

/** What the fake correctness finder reports. */
const FINDING = {
  file: FILE,
  line: 2,
  otherLocations: [],
  severity: 'major',
  id: 'none',
  claim: 'An atom without a label throws on trim.',
  scenario: 'Calling label on an atom whose label is undefined throws.',
  references: [],
};

/** What the fake verifier answers. */
const VERDICT = {
  verdict: 'confirmed',
  reason: 'Line 2 calls trim on atom.label.',
  line: 2,
  severity: 'major',
  id: 'none',
  scenario: 'Calling label on an atom whose label is undefined throws.',
  alsoCheck: 'none',
};

/**
 * An error in the shape Octokit throws, so the flow reads its status.
 * @param {number} status
 * @param {string} message
 */
const httpError = (status, message) =>
  Object.assign(new Error(message), { status });

/** The role of a run, read from its JSON Schema. */
function roleOf(args) {
  const schema = args[args.indexOf('--json-schema') + 1];
  if (schema.includes('"pairs"')) return 'duplicates';
  if (schema.includes('"fixesIssue"')) return 'linked-issue';
  if (schema.includes('"verdict"')) return 'verifier';
  return 'finder';
}

/** The lens of a finder run, read from its input. */
const lensOf = (input) => /through the `([^`]+)` lens/.exec(input)?.[1];

/** What a run answers when the account has run out of usage. */
const LOGGED_OUT = 'run failed (HTTP 401): Not logged in · Please run /login';

/** What a run answers when it used up its budget, as on a large diff. */
const OVER_BUDGET = 'run ended with error_max_budget_usd';

/** The tokens of each fake run that answers. */
const RUN_TOKENS = { input: 10, output: 200, cacheRead: 3000, cacheWrite: 400 };

/**
 * A fake model runner: a finder answers the given findings of its lens, the
 * other roles a fixed answer. Every call is recorded with its role and input.
 * A run that `fail` gives an error for fails with that error, after it spent
 * `spent`: nothing by default, as a run that cannot log in.
 * @param {Record<string, object[]>} [findings] findings per lens
 * @param {{ fail?: (call: { role: string, lens?: string }) => string | undefined, spent?: { costUsd: number, tokens: import('./runner.mjs').Tokens } }} [options]
 */
function fakeRunner(
  findings = {},
  { fail = () => undefined, spent = { costUsd: 0, tokens: NO_TOKENS } } = {},
) {
  const calls = [];
  const outputs = {
    finder: (input) => ({ findings: findings[lensOf(input)] ?? [] }),
    verifier: () => VERDICT,
    duplicates: () => ({ pairs: [] }),
    'linked-issue': () => ({ fixesIssue: 'partly', reason: 'Only trim.' }),
  };
  const run = async ({ args, input }) => {
    const role = roleOf(args);
    const call = { role, lens: role === 'finder' ? lensOf(input) : undefined };
    calls.push({ ...call, input });
    const error = fail(call);
    if (error) {
      return { ok: false, error, durationMs: 1, models: [], ...spent };
    }
    const output = outputs[role](input);
    return {
      ok: true,
      output,
      costUsd: 0.01,
      durationMs: 1,
      models: [MODEL],
      tokens: RUN_TOKENS,
    };
  };
  return { run, calls };
}

/** The brief of an earlier round, as the workflow account posted it. */
const earlierBrief = (state) => ({
  user: { login: BOT_LOGIN },
  created_at: '2026-11-01T10:00:00Z',
  body: `${writeMarker(state)}\n\n## Claude review`,
});

/**
 * A fake GitHub. Reads answer from the options; writes are recorded.
 * Every range has the diff of flow-source.diff.
 *
 * Its git knows the commits of `mergeBases`, each with its merge base with
 * the base branch, and fails as git does on any other commit; git calls are
 * recorded. A force-pushed checkout is one without the previous head.
 * @param {object} [options]
 * @param {object[]} [options.comments] earlier comments on the pull request
 * @param {Error} [options.failLinkedIssues] thrown by linkedIssues
 * @param {Error} [options.failPostReview] thrown by postReview
 * @param {Error} [options.failPostComment] thrown by postComment
 * @param {Error} [options.failAddLabel] thrown by addLabel
 * @param {(comment: object) => boolean} [options.refuseComment] refused alone
 * @param {string} [options.previousBase] merge base of the previous head
 * @param {string[]} [options.missing] commits the checkout does not have
 * @param {string | ((from: string, to: string) => string)} [options.diffText]
 *   the diff of every range, or of the given range, instead of the fixture
 * @param {number[]} [options.linkedIssues] the issues the pull request links
 */
function fakeGitHub({
  comments = [],
  failLinkedIssues,
  failPostReview,
  failPostComment,
  failAddLabel,
  refuseComment,
  previousBase,
  missing = [],
  diffText,
  linkedIssues = [],
} = {}) {
  const writes = [];
  const diffs = [];
  const gitCalls = [];
  // Every known commit is on the branch, so each is an ancestor of HEAD.
  const mergeBases = {
    [BASE]: BASE,
    [PREVIOUS_HEAD]: previousBase ?? BASE,
    [HEAD]: BASE,
  };
  for (const sha of missing) delete mergeBases[sha];
  const known = (sha) => Object.hasOwn(mergeBases, sha);
  const check = (...shas) => {
    const unknown = shas.find((sha) => !known(sha));
    if (unknown) throw new Error(`fatal: Not a valid commit name ${unknown}`);
  };
  const github = {
    comments: async () => comments,
    mergeBase: async (base, sha) => {
      gitCalls.push(['mergeBase', base, sha]);
      check(base, sha);
      return mergeBases[sha];
    },
    // Never throws: an unknown commit is no ancestor, as git's exit code 128
    // is with reject: false.
    isAncestor: async (ancestor, commit) => {
      gitCalls.push(['isAncestor', ancestor, commit]);
      return known(ancestor) && known(commit) && commit === HEAD;
    },
    diff: async (from, to) => {
      gitCalls.push(['diff', from, to]);
      check(from, to);
      diffs.push([from, to]);
      const text =
        typeof diffText === 'function' ? diffText(from, to) : diffText;
      return text ?? fixture('flow-source.diff');
    },
    linkedIssues: async () => {
      if (failLinkedIssues) throw failLinkedIssues;
      return linkedIssues.map((number) => ({ number, type: null }));
    },
    issue: async (number) => ({ number, title: 'Label', body: 'Fix label.' }),
    postReview: async (number, review) => {
      if (failPostReview) throw failPostReview;
      writes.push(['review', review]);
    },
    postReviewComment: async (number, { comment }) => {
      if (refuseComment?.(comment)) {
        throw httpError(422, 'line must be part of the diff');
      }
      writes.push(['reviewComment', comment]);
    },
    postComment: async (number, body) => {
      if (failPostComment) throw failPostComment;
      writes.push(['comment', body]);
    },
    removeLabel: async (number, label) => writes.push(['label', label]),
    addLabel: async (number, label) => {
      if (failAddLabel) throw failAddLabel;
      writes.push(['addLabel', label]);
    },
  };
  return { github, writes, diffs, gitCalls };
}

const pullRequest = {
  number: 7,
  title: '#5 - Upper-case labels',
  body: '',
  baseSha: BASE,
  headSha: HEAD,
  labels: [LABELS.standard],
};

/** The options of one round with the fakes. */
const roundOptions = ({
  github,
  run,
  dryRun = false,
  print,
  warn = () => {},
  env = {},
  labels = pullRequest.labels,
}) => ({
  prNumber: 7,
  pr: { ...pullRequest, labels },
  github,
  baseDir: repoRoot,
  prDir: '/pr',
  models: { finder: MODEL, verifier: MODEL, strong: 'claude-opus-5-5' },
  authMode: 'oauth',
  dryRun,
  run,
  print,
  warn,
  env,
});

/** Runs one round with the fakes. */
const review = (options) => runReview(roundOptions(options));

/** The writes of one kind. */
const writesOf = (writes, kind) =>
  writes.filter(([name]) => name === kind).map(([, value]) => value);

test('after the last round only the limit comment is posted, and no model runs', async () => {
  const comments = [
    earlierBrief({ round: 3, head: PREVIOUS_HEAD, posted: [] }),
  ];
  const { github, writes } = fakeGitHub({ comments });
  const { run, calls } = fakeRunner();
  const log = await review({ github, run });

  assert.equal(calls.length, 0);
  assert.equal(log.limitReached, true);
  const [limit] = writesOf(writes, 'comment');
  assert.match(limit, /round limit reached/);
  assert.equal(readMarker(limit), undefined);
  assert.deepEqual(writesOf(writes, 'label'), [LABELS.standard]);
  // Only a brief of the hub leads here, so the pull request was reviewed.
  assert.deepEqual(writesOf(writes, 'addLabel'), [LABELS.reviewed]);
});

test('a round that posts its brief adds the reviewed label, also when it is already on', async () => {
  const { github, writes } = fakeGitHub();
  const { run } = fakeRunner();
  await review({ github, run, labels: [LABELS.standard, LABELS.reviewed] });

  assert.equal(writesOf(writes, 'comment').length, 1);
  assert.deepEqual(writesOf(writes, 'label'), [LABELS.standard]);
  assert.deepEqual(writesOf(writes, 'addLabel'), [LABELS.reviewed]);
});

test('a reviewed label GitHub refuses goes to the log and does not fail the round', async () => {
  const { github, writes } = fakeGitHub({
    failAddLabel: httpError(403, 'Resource not accessible by integration'),
  });
  const { run } = fakeRunner();
  const log = await review({ github, run });

  assert.equal(writesOf(writes, 'comment').length, 1);
  assert.deepEqual(writesOf(writes, 'label'), [LABELS.standard]);
  assert.match(String(log.labelErrors), /Resource not accessible/);
});

test('a refused review is sent comment by comment, and only what stays out goes in the brief', async () => {
  const other = { ...FINDING, claim: 'The trim drops a space that matters.' };
  const { github, writes } = fakeGitHub({
    failPostReview: httpError(422, 'line must be part of the diff'),
    refuseComment: (comment) => comment.body.includes('trim drops'),
  });
  const { run } = fakeRunner({ correctness: [FINDING, other] });
  await review({ github, run });

  const posted = writesOf(writes, 'reviewComment');
  assert.equal(posted.length, 1);
  assert.ok(posted[0].body.includes(FINDING.claim));

  const [briefText] = writesOf(writes, 'comment');
  assert.match(briefText, /### Findings without an inline comment/);
  assert.ok(briefText.includes(other.claim));
  assert.ok(!briefText.includes(FINDING.claim));
});

test('a review GitHub refuses still gets a brief that carries the findings', async () => {
  const { github, writes } = fakeGitHub({
    failPostReview: new Error('line must be part of the diff'),
  });
  const { run } = fakeRunner({ correctness: [FINDING] });
  await review({ github, run });

  const [briefText] = writesOf(writes, 'comment');
  assert.notEqual(readMarker(briefText), undefined);
  assert.match(briefText, /### Findings without an inline comment/);
  assert.match(briefText, /line must be part of the diff/);
  assert.ok(briefText.includes(FINDING.claim));
  assert.deepEqual(writesOf(writes, 'label'), [LABELS.standard]);
});

test('a round that fails still removes the label, adds no reviewed label, and the error goes on', async () => {
  const { github, writes } = fakeGitHub({
    failLinkedIssues: new Error('GitHub is down'),
  });
  const { run } = fakeRunner();
  await assert.rejects(review({ github, run }), /GitHub is down/);

  assert.deepEqual(writesOf(writes, 'label'), [LABELS.standard]);
  assert.deepEqual(writesOf(writes, 'comment'), []);
  assert.deepEqual(writesOf(writes, 'addLabel'), []);
});

test('a brief GitHub refuses adds no reviewed label', async () => {
  const { github, writes } = fakeGitHub({
    failPostComment: new Error('GitHub is down'),
  });
  const { run } = fakeRunner();
  await assert.rejects(review({ github, run }), /GitHub is down/);

  assert.deepEqual(writesOf(writes, 'label'), [LABELS.standard]);
  assert.deepEqual(writesOf(writes, 'addLabel'), []);
});

test('a later round reviews the new commits and does not repeat a posted finding', async () => {
  const posted = fingerprint({
    file: FILE,
    id: 'none',
    claim: FINDING.claim,
  });
  const comments = [
    earlierBrief({ round: 1, head: PREVIOUS_HEAD, posted: [posted] }),
  ];
  const { github, writes, diffs } = fakeGitHub({ comments });
  const { run, calls } = fakeRunner({ correctness: [FINDING] });
  const log = await review({ github, run });

  assert.equal(log.round, 2);
  assert.deepEqual(diffs[0], [PREVIOUS_HEAD, HEAD]);
  assert.equal(calls.filter((call) => call.role === 'verifier').length, 0);
  assert.deepEqual(writesOf(writes, 'review')[0].comments, []);
  const [briefText] = writesOf(writes, 'comment');
  assert.match(briefText, /round 2 of 3/);
  assert.deepEqual(readMarker(briefText).posted, [posted]);
});

test('a later round reviews the whole pull request after a merge of master', async () => {
  const comments = [
    earlierBrief({ round: 1, head: PREVIOUS_HEAD, posted: [] }),
  ];
  const { github, diffs } = fakeGitHub({
    comments,
    previousBase: 'e'.repeat(40),
  });
  const { run } = fakeRunner();
  const log = await review({ github, run });

  assert.equal(log.round, 2);
  assert.equal(log.range.kind, 'full');
  assert.deepEqual(diffs[0], [BASE, HEAD]);
});

test('a later round reviews the whole pull request after a force push dropped the previous head', async () => {
  const comments = [
    earlierBrief({ round: 1, head: PREVIOUS_HEAD, posted: [] }),
  ];
  const { github, writes, diffs, gitCalls } = fakeGitHub({
    comments,
    missing: [PREVIOUS_HEAD],
  });
  const { run } = fakeRunner();
  const log = await review({ github, run });

  // The missing commit reaches git only in the ancestor check.
  assert.deepEqual(
    gitCalls.filter((call) => call.includes(PREVIOUS_HEAD)),
    [['isAncestor', PREVIOUS_HEAD, HEAD]],
  );
  assert.equal(log.round, 2);
  assert.equal(log.range.kind, 'full');
  assert.deepEqual(diffs[0], [BASE, HEAD]);
  const [briefText] = writesOf(writes, 'comment');
  assert.match(briefText, /\*\*Reviewed:\*\* the whole pull request\./);
});

test('a source file whose name git quotes gets the lenses of a source change', async () => {
  // git quotes a path with non-ASCII characters and escapes them in octal.
  const quoted = String.raw`"b/packages/ketcher-core/src/\303\251.ts"`;
  const diffText = [
    `diff --git ${quoted.replace('"b/', '"a/')} ${quoted}`,
    'index 1111111..2222222 100644',
    `--- ${quoted.replace('"b/', '"a/')}`,
    `+++ ${quoted}`,
    '@@ -1 +1,2 @@',
    ' const a = 1;',
    '+const b = a.trim();',
  ].join('\n');
  const { github } = fakeGitHub({ diffText });
  const { run, calls } = fakeRunner();
  await review({ github, run });
  const lenses = calls
    .filter((call) => call.role === 'finder')
    .map((call) => call.lens);
  assert.deepEqual(lenses.toSorted(), ['code-quality', 'correctness', 'reuse']);
});

test('a dry run prints the round and writes nothing to GitHub, no label either', async () => {
  const { github, writes } = fakeGitHub();
  const { run } = fakeRunner({ correctness: [FINDING] });
  const printed = [];
  await review({
    github,
    run,
    dryRun: true,
    print: (text) => printed.push(text),
  });

  assert.deepEqual(writes, []);
  assert.ok(printed.some((text) => text.startsWith(`--- ${FILE}:2`)));
  assert.ok(printed.some((text) => text.includes('round 1 of 3')));
});

test('a round in which every model run fails posts nothing, keeps the label and fails with the reason', async () => {
  const { github, writes } = fakeGitHub({ linkedIssues: [5] });
  const { run, calls } = fakeRunner({}, { fail: () => LOGGED_OUT });
  const warnings = [];
  await assert.rejects(
    review({ github, run, warn: (line) => warnings.push(line) }),
    (error) => {
      assert.match(error.message, /no result/);
      assert.ok(error.message.includes(LOGGED_OUT));
      return true;
    },
  );

  assert.ok(calls.length > 0);
  // No brief, so no marker and no counted round; no inline review; and the
  // label stays, so the pull request shows that the review is still due.
  assert.deepEqual(writes, []);
  for (const lens of ['correctness', 'reuse', 'code-quality']) {
    assert.ok(
      warnings.some((line) => line.includes(lens) && line.includes(LOGGED_OUT)),
      `no log line names ${lens} with its reason`,
    );
  }
});

test('a linked-issue answer alone is no result: the round fails when every finder pass fails', async () => {
  const { github, writes } = fakeGitHub({ linkedIssues: [5] });
  const { run, calls } = fakeRunner(
    {},
    { fail: ({ role }) => (role === 'finder' ? LOGGED_OUT : undefined) },
  );
  await assert.rejects(review({ github, run }), /no finder pass gave a result/);

  assert.ok(calls.some((call) => call.role === 'linked-issue'));
  assert.deepEqual(writes, []);
});

test('findings that no verifier could check are no result either', async () => {
  const { github, writes } = fakeGitHub();
  const { run } = fakeRunner(
    { correctness: [FINDING] },
    { fail: ({ role }) => (role === 'verifier' ? LOGGED_OUT : undefined) },
  );
  const log = {};
  await assert.rejects(
    runReview({ ...roundOptions({ github, run }), log }),
    /no verifier run gave a verdict/,
  );

  assert.deepEqual(writes, []);
  assert.equal(log.noResult, 'no verifier run gave a verdict');
});

test('the run log keeps the tokens of each run and sums them next to the cost, also when every verifier ran out of budget', async () => {
  const { github } = fakeGitHub();
  const spent = {
    costUsd: 0.5,
    tokens: { input: 5, output: 900, cacheRead: 60000, cacheWrite: 140000 },
  };
  const { run, calls } = fakeRunner(
    { correctness: [FINDING] },
    {
      fail: ({ role }) => (role === 'verifier' ? OVER_BUDGET : undefined),
      spent,
    },
  );
  const log = {};
  await assert.rejects(
    runReview({ ...roundOptions({ github, run }), log }),
    /no verifier run gave a verdict/,
  );

  const verifierCalls = calls.filter((call) => call.role === 'verifier');
  const answeredCalls = calls.length - verifierCalls.length;
  assert.equal(verifierCalls.length, 1);
  assert.ok(answeredCalls > 0);
  // The per-run record of the failed verifier keeps what it spent.
  assert.equal(log.verifierRuns.length, 1);
  assert.equal(log.verifierRuns[0].error, OVER_BUDGET);
  assert.deepEqual(log.verifierRuns[0].tokens, spent.tokens);
  // The round totals count every run, the failed one included.
  assert.deepEqual(
    log.tokens,
    sumTokens([...Array(answeredCalls).fill(RUN_TOKENS), spent.tokens]),
  );
  assert.ok(Math.abs(log.costUsd - (answeredCalls * 0.01 + 0.5)) < 1e-9);
});

test('a round that fails in part posts its brief, and names each failed pass with its reason in the brief and the log', async () => {
  const { github, writes } = fakeGitHub();
  const { run } = fakeRunner(
    { correctness: [FINDING] },
    { fail: ({ lens }) => (lens === 'reuse' ? LOGGED_OUT : undefined) },
  );
  const warnings = [];
  await review({ github, run, warn: (line) => warnings.push(line) });

  const [briefText] = writesOf(writes, 'comment');
  assert.notEqual(readMarker(briefText), undefined);
  assert.match(
    briefText,
    /### Passes without a result\n\n- `reuse`: run failed \(HTTP 401\): Not logged in/,
  );
  assert.deepEqual(warnings, [`Pass without a result: reuse: ${LOGGED_OUT}`]);
  assert.deepEqual(writesOf(writes, 'label'), [LABELS.standard]);
});

test('a round that needs no model run still posts its brief', async () => {
  // A lock file is left out of the finder passes, so no lens applies; and
  // no issue is linked, so no model runs at all.
  const diffText = [
    'diff --git a/package-lock.json b/package-lock.json',
    '--- a/package-lock.json',
    '+++ b/package-lock.json',
    '@@ -1 +1 @@',
    '-{ "version": "1" }',
    '+{ "version": "2" }',
  ].join('\n');
  const { github, writes } = fakeGitHub({ diffText });
  const { run, calls } = fakeRunner({}, { fail: () => LOGGED_OUT });
  await review({ github, run });

  assert.equal(calls.length, 0);
  const [briefText] = writesOf(writes, 'comment');
  assert.notEqual(readMarker(briefText), undefined);
  assert.match(briefText, /\*\*Panel:\*\* no lens applies\./);
});

test('a round whose only run is the linked issue has no result when that run fails', async () => {
  const { github, writes } = fakeGitHub({ diffText: '', linkedIssues: [5] });
  const { run, calls } = fakeRunner({}, { fail: () => LOGGED_OUT });
  await assert.rejects(review({ github, run }), /no model run gave a result/);

  assert.deepEqual(
    calls.map((call) => call.role),
    ['linked-issue'],
  );
  assert.deepEqual(writes, []);
});

test('the linked-issue run reads the whole pull request, also in a later round whose range is empty', async () => {
  const comments = [
    earlierBrief({ round: 1, head: PREVIOUS_HEAD, posted: [] }),
  ];
  // No commit since the previous round: its range has no file.
  const { github, writes, diffs } = fakeGitHub({
    comments,
    linkedIssues: [5],
    diffText: (from) => (from === PREVIOUS_HEAD ? '' : undefined),
  });
  const { run, calls } = fakeRunner();
  await review({ github, run });

  assert.deepEqual(diffs, [
    [PREVIOUS_HEAD, HEAD],
    [BASE, HEAD],
  ]);
  const [linked] = calls.filter((call) => call.role === 'linked-issue');
  assert.ok(linked.input.includes(`- \`${FILE}\` (modified, +2 -1)`));
  assert.ok(linked.input.includes('const text = atom.label.trim();'));
  const [briefText] = writesOf(writes, 'comment');
  assert.match(
    briefText,
    /\*\*Linked issue:\*\* #5: the diff fixes it in part\./,
  );
});

test('the log line of a failed pass holds no secret value', async () => {
  const token = 'sk-ant-oat01-secret-value';
  const { github } = fakeGitHub();
  const { run } = fakeRunner(
    {},
    {
      fail: ({ lens }) =>
        lens === 'reuse' ? `no JSON output: token ${token} refused` : undefined,
    },
  );
  const warnings = [];
  await review({
    github,
    run,
    warn: (line) => warnings.push(line),
    env: { CLAUDE_CODE_OAUTH_TOKEN: token },
  });

  assert.deepEqual(warnings, [
    'Pass without a result: reuse: no JSON output: token [redacted] refused',
  ]);
});
