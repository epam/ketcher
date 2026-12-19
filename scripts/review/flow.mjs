// One review round, from the pull request to the posted brief. This is the
// hub's workflow: every step is code, and the model runs are the only steps
// that think. GitHub, git and the model runs come in as arguments, so the
// whole round runs in tests with fakes.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RULE_FILE } from '../agent-docs/rules.mjs';
import { panelFiles, pickPanel } from '../review-panel.mjs';
import {
  DUPLICATES_ROLE,
  LABELS,
  LINKED_ISSUE_ROLE,
  MAX_INLINE_COMMENTS,
  VERIFIER_ROLE,
} from './config.mjs';
import { runDeepening } from './deepen.mjs';
import { filePath, parseDiff } from './diff.mjs';
import { findingsToVerify } from './duplicates.mjs';
import {
  brief,
  inlineComment,
  limitComment,
  reasonText,
  splitForPosting,
} from './format.mjs';
import { ranModels, reviewLabels } from './models.mjs';
import { readRolePrompt, runFinderPasses } from './passes.mjs';
import { prType } from './pr-type.mjs';
import { redact, secretValues } from './redact.mjs';
import { rulesText, selectRules } from './rules.mjs';
import { DEEPENING_LENSES } from './schemas.mjs';
import { filterDiff, reviewRange } from './scope.mjs';
import { latestState, nextRound } from './state.mjs';
import { runLinkedIssue, runVerification } from './verify.mjs';

/** @typedef {import('./models.mjs').Models} Models */
/** @typedef {import('./merge.mjs').LensFinding} LensFinding */
/** @typedef {import('./merge.mjs').MergedFinding} MergedFinding */
/** @typedef {import('./diff.mjs').DiffFile} DiffFile */
/** @typedef {import('./passes.mjs').ReviewContext} ReviewContext */
/** @typedef {import('./passes.mjs').RunSettings} RunSettings */
/** @typedef {import('./runner.mjs').FailedPass} FailedPass */
/** @typedef {import('./github.mjs').PullRequest} PullRequest */
/** @typedef {ReturnType<import('./github.mjs').createGitHub>} GitHub */

/**
 * Everything a round needs from outside.
 * @typedef {object} ReviewOptions
 * @property {number} prNumber
 * @property {PullRequest} pr read before the round, for the models and labels
 * @property {GitHub} github
 * @property {string} [repo] `owner/name`, so a location can link to the code
 * @property {string} baseDir the base checkout: prompts, rules, documents
 * @property {string} prDir the pull request checkout: what the runs read
 * @property {Models} models
 * @property {string} authMode
 * @property {boolean} dryRun print instead of posting, change no label
 * @property {boolean} [local] a review outside the rounds, for /review-pr:
 *   the whole pull request whatever the earlier rounds reviewed, every
 *   finding in the brief, no marker, and nothing posted
 * @property {LensFinding[]} [savedFindings] finder output of an earlier run
 * @property {typeof import('./runner.mjs').runModel} [run] replaced in tests
 * @property {(text: string) => void} [print] where a dry run writes
 * @property {(line: string) => void} [warn] where the job log gets each
 *   failed pass
 * @property {NodeJS.ProcessEnv} [env] its secret values stay out of the log
 * @property {Record<string, unknown>} [log] filled while the round runs
 */

/**
 * What the round reviews, before any model runs.
 * @typedef {object} RoundInput
 * @property {{ round: number, previousHead?: string, posted: string[] }} plan
 * @property {import('./scope.mjs').Range} range
 * @property {string} base the merge base
 * @property {DiffFile[]} files every file of the reviewed range
 * @property {DiffFile[]} prFiles every file of the whole pull request
 * @property {ReturnType<typeof filterDiff>} diff the files the runs see
 * @property {string[]} lenses the panel
 * @property {ReviewContext} context
 * @property {{ number: number, type: string | null }[]} linkedIssues
 * @property {object[]} ruleErrors rule blocks that did not parse
 */

/** The review documents of the base checkout. */
const DOCS = {
  rules: RULE_FILE,
  invariants: '.memory-bank/invariants.md',
  acceptedPatterns: '.memory-bank/accepted-patterns.md',
};

/** @param {string} baseDir @param {string} path */
const readBase = (baseDir, path) => readFileSync(join(baseDir, path), 'utf8');

/** @param {string[]} items */
const unique = (items) => [...new Set(items)];

/** @param {{ costUsd: number }[]} runs */
const totalCost = (runs) => runs.reduce((sum, run) => sum + run.costUsd, 0);

/**
 * The fingerprints of the findings, with the ones merged into them, so a
 * later round skips every wording of a posted finding.
 * @param {MergedFinding[]} findings
 */
const fingerprints = (findings) =>
  findings.flatMap((finding) => [
    finding.fingerprint,
    ...(finding.absorbed ?? []),
  ]);

/**
 * The commit range of the round. A later round checks that the previous head
 * is still on the branch, and that the merge base is the one that round saw:
 * a base branch merged in since then moved the merge base, and its commits
 * are not this pull request's to review.
 *
 * The previous head comes from a comment, and a force push can drop it from
 * the checkout, where every other git command on it fails. So it reaches git
 * only through `isAncestor`, which never fails; after that only the checked
 * `previousHead` is used, and without it the round reviews the whole pull
 * request.
 * @param {GitHub} github
 * @param {PullRequest} pr
 * @param {{ round: number, previousHead?: string }} plan
 */
async function roundRange(github, pr, plan) {
  const base = await github.mergeBase(pr.baseSha, pr.headSha);
  const previousHead =
    plan.previousHead &&
    (await github.isAncestor(plan.previousHead, pr.headSha))
      ? plan.previousHead
      : undefined;
  const previousBase = previousHead
    ? await github.mergeBase(pr.baseSha, previousHead)
    : base;
  const range = reviewRange({
    round: plan.round,
    base,
    head: pr.headSha,
    previousHead,
    baseMoved: previousBase !== base,
  });
  return { base, range };
}

/**
 * What every run of the round reads: the reviewed diff and the review
 * documents from the base, with only the rules whose scope matches. Rule
 * blocks that do not parse come back in `ruleErrors` for the log.
 * @param {string} baseDir
 * @param {ReturnType<typeof filterDiff>} diff
 */
function reviewContext(baseDir, diff) {
  const paths = diff.reviewed.map(filePath);
  const selected = selectRules(readBase(baseDir, DOCS.rules), paths);
  /** @type {ReviewContext} */
  const context = {
    files: diff.reviewed,
    diffText: diff.text,
    rules: rulesText(selected.rules),
    invariants: readBase(baseDir, DOCS.invariants),
    acceptedPatterns: readBase(baseDir, DOCS.acceptedPatterns),
  };
  return { context, ruleErrors: selected.findings };
}

/**
 * The lenses the panel script picks for the reviewed files. The panel gets
 * the files this round already parsed, so it sees the same files as the
 * rest of the round.
 * @param {import('./diff.mjs').DiffFile[]} files
 */
const panelLenses = (files) =>
  pickPanel(panelFiles(files)).map((item) => item.lens);

/**
 * The files of the whole pull request, for the PR type and the linked
 * issue. A full round already has them, so the diff is not read twice.
 * @param {GitHub} github
 * @param {PullRequest} pr
 * @param {{ base: string, range: import('./scope.mjs').Range, files: DiffFile[] }} round
 */
async function pullRequestFiles(github, pr, { base, range, files }) {
  if (range.kind === 'full') {
    return files;
  }
  return parseDiff(await github.diff(base, pr.headSha));
}

/**
 * Reads everything the round reviews: the range, the diff, the panel, the
 * context and the linked issues.
 * @param {ReviewOptions} options
 * @param {PullRequest} pr
 * @param {RoundInput['plan']} plan
 * @returns {Promise<RoundInput>}
 */
async function readRound({ github, baseDir, prNumber }, pr, plan) {
  const { base, range } = await roundRange(github, pr, plan);
  const files = parseDiff(await github.diff(range.from, range.to));
  const prFiles = await pullRequestFiles(github, pr, { base, range, files });
  const diff = filterDiff(files);
  const { context, ruleErrors } = reviewContext(baseDir, diff);
  const linkedIssues = await github.linkedIssues(prNumber);
  const lenses = panelLenses(diff.reviewed);
  return {
    plan,
    range,
    base,
    files,
    prFiles,
    diff,
    lenses,
    context,
    linkedIssues,
    ruleErrors,
  };
}

/**
 * The role prompt of every panel lens and of both deepening lenses, from the
 * base checkout.
 * @param {string} baseDir
 * @param {string[]} lenses
 */
function lensPrompts(baseDir, lenses) {
  const names = unique([...lenses, ...DEEPENING_LENSES]);
  return Object.fromEntries(
    names.map((name) => [name, readRolePrompt(baseDir, name)]),
  );
}

/**
 * The run settings of both roles.
 * @param {ReviewOptions} options
 * @returns {{ finder: RunSettings, verifier: RunSettings }}
 */
function roleSettings({ models, authMode, prDir, run }) {
  const common = { authMode, cwd: prDir, run };
  return {
    finder: { ...common, model: models.finder },
    verifier: { ...common, model: models.verifier },
  };
}

/**
 * The finder findings of the round: the saved ones when given, else one pass
 * per lens.
 * @param {LensFinding[] | undefined} savedFindings
 * @param {Parameters<typeof runFinderPasses>[0]} pass
 */
async function finderFindings(savedFindings, pass) {
  if (savedFindings) {
    return { findings: savedFindings, failed: [], runs: [] };
  }
  return runFinderPasses(pass);
}

/**
 * What the linked-issue run reads: the diff of the whole pull request, not
 * of the round. Whether the pull request fixes its issue is a question about
 * all of its commits, and a later round's range can hold a single small
 * commit, or none, which no issue is fixed by.
 * @param {ReviewContext} context
 * @param {DiffFile[]} prFiles
 * @returns {ReviewContext}
 */
function linkedIssueContext(context, prFiles) {
  const whole = filterDiff(prFiles);
  return { ...context, files: whole.reviewed, diffText: whole.text };
}

/**
 * The linked-issue answer for the brief. The first linked issue is asked
 * about. A run without an answer still names the issue, so the brief says
 * that the check gave no answer.
 * @param {ReviewOptions} options
 * @param {{ linkedIssues: { number: number }[], confirmed: MergedFinding[], context: ReviewContext, settings: RunSettings }} step
 */
async function linkedIssueStep({ github, baseDir }, step) {
  const [first] = step.linkedIssues;
  const issue = first ? await github.issue(first.number) : undefined;
  const result = await runLinkedIssue({
    issue,
    confirmed: step.confirmed,
    prompt: readRolePrompt(baseDir, LINKED_ISSUE_ROLE),
    context: step.context,
    settings: step.settings,
  });
  const answer = result.answer ?? (issue && { number: issue.number });
  return { ...result, answer };
}

/**
 * The model runs of a round: finders, duplicates, verification, deepening
 * and the linked issue.
 * @param {ReviewOptions} options
 * @param {RoundInput} input
 */
async function runModels(
  options,
  { lenses, context, plan, linkedIssues, prFiles },
) {
  const settings = roleSettings(options);
  const prompts = lensPrompts(options.baseDir, lenses);
  const verifierPrompt = readRolePrompt(options.baseDir, VERIFIER_ROLE);

  const finders = await finderFindings(options.savedFindings, {
    lenses,
    prompts,
    context,
    settings: settings.finder,
  });
  const duplicatesPrompt = readRolePrompt(options.baseDir, DUPLICATES_ROLE);
  const prepared = await findingsToVerify({
    findings: finders.findings,
    posted: plan.posted,
    prompt: duplicatesPrompt,
    settings: settings.verifier,
  });
  const verification = await runVerification({
    findings: prepared.toVerify,
    prompt: verifierPrompt,
    context,
    settings: settings.verifier,
  });
  const merged = [...prepared.toVerify, ...prepared.overflow];
  const deepening = await runDeepening({
    confirmed: verification.confirmed,
    findings: finders.findings,
    known: [...plan.posted, ...fingerprints(merged)],
    round: merged,
    verified: prepared.toVerify.length,
    prompts,
    verifierPrompt,
    duplicatesPrompt,
    context,
    finderSettings: settings.finder,
    verifierSettings: settings.verifier,
  });
  const confirmed = [...verification.confirmed, ...deepening.confirmed];
  const linked = await linkedIssueStep(options, {
    linkedIssues,
    confirmed,
    context: linkedIssueContext(context, prFiles),
    settings: settings.verifier,
  });
  const { duplicates } = prepared;
  return { finders, duplicates, verification, deepening, confirmed, linked };
}

/** @typedef {Awaited<ReturnType<typeof runModels>>} ModelResults */

/**
 * Every model run of the round, for the cost and the models that ran.
 * @param {ModelResults} results
 */
function allRuns({ finders, duplicates, verification, deepening, linked }) {
  const singleRuns = [duplicates.run, linked.run].filter(Boolean);
  return [
    ...finders.runs,
    ...verification.runs,
    ...deepening.runs,
    ...singleRuns,
  ];
}

/**
 * The passes that gave no result, with the reason, for the log and the
 * brief. Each failed pass is one run of `allRuns`.
 * @param {ModelResults} results
 * @returns {FailedPass[]}
 */
function failedPasses({
  finders,
  duplicates,
  verification,
  deepening,
  linked,
}) {
  return [
    ...finders.failed,
    ...duplicates.failed,
    ...verification.failed,
    ...deepening.failed,
    ...linked.failed,
  ];
}

/**
 * Why the round has no result to post, or undefined when it has one.
 *
 * A round has no result when its finder passes ran and none answered, when
 * findings went to verification and no verifier answered, or when it made
 * model runs and none answered. A brief of such a round would read as a
 * clean review of code that nobody reviewed, and an account out of usage
 * fails every run the same way. A linked-issue answer alone is not a
 * result: it says nothing about the code. A round that needed no model run,
 * because no lens applies and no issue is linked, has nothing to miss.
 * @param {ModelResults} results
 */
function missingResult(results) {
  const stages = [
    ['no finder pass gave a result', results.finders],
    ['no verifier run gave a verdict', results.verification],
    [
      'no model run gave a result',
      { runs: allRuns(results), failed: failedPasses(results) },
    ],
  ];
  const empty = stages.find(
    ([, stage]) =>
      stage.runs.length > 0 && stage.failed.length === stage.runs.length,
  );
  return empty?.[0];
}

/**
 * The error of a round that has no result. The round posts nothing, so it
 * writes no marker and does not count against the round limit, and the
 * review labels stay on the pull request, since the review is still due.
 * The message names each distinct reason, so the job log says why.
 */
export class NoResultError extends Error {
  /**
   * @param {number | undefined} round undefined for a local review, which
   *   has no round and no label
   * @param {string} why from missingResult
   * @param {string[]} reasons the reasons of the failed passes, safe to log
   */
  constructor(round, why, reasons) {
    const what =
      round === undefined
        ? `The local review has no result: ${why}. Nothing was written; run it again once the reason is fixed.`
        : `Round ${round} has no result: ${why}. It posted no brief and is not counted, and the review label stays on the pull request. Take the label off and add it again to run the round once more.`;
    super([what, `Reasons: ${unique(reasons).join('; ')}`].join('\n'));
    this.name = 'NoResultError';
  }
}

/**
 * Writes the reason of every failed pass to the job log: a round that
 * failed only in part posts its brief, and the log is where a maintainer
 * looks for the cause. Each line has the pass and the run's error, cut to
 * one line and without a secret value; never the run's input or answer, so
 * neither the pull request nor a finding reaches the log. Gives back the
 * reasons as logged.
 * @param {ReviewOptions & { warn: (line: string) => void }} options
 * @param {FailedPass[]} failed
 */
function logFailedPasses({ warn, env = process.env }, failed) {
  const secrets = secretValues(env);
  return failed.map(({ pass, reason }) => {
    const text = redact(reasonText(reason), secrets);
    warn(`Pass without a result: ${pass}: ${text}`);
    return text;
  });
}

/**
 * What the round posts: the inline comments and the brief.
 * @param {ReviewOptions} options
 * @param {PullRequest} pr
 * @param {RoundInput} input
 * @param {ModelResults} results
 */
async function roundOutput(options, pr, input, results) {
  // A local review posts no inline comment, so every finding goes in the
  // brief, which is the one comment a person can post by hand.
  const split = splitForPosting(
    results.confirmed,
    input.diff.reviewed,
    options.local ? 0 : MAX_INLINE_COMMENTS,
  );
  const posted = unique([
    ...input.plan.posted,
    ...fingerprints(results.confirmed),
  ]);
  const source = options.repo
    ? { repo: options.repo, head: pr.headSha }
    : undefined;
  /** @type {import('./format.mjs').BriefInput} */
  const briefInput = {
    state: { round: input.plan.round, head: pr.headSha, posted },
    local: options.local,
    source,
    range: input.range,
    linkedIssue: results.linked.answer,
    prType: prType({
      linkedIssues: input.linkedIssues,
      files: input.prFiles,
      labels: pr.labels,
    }),
    panel: input.lenses,
    models: ranModels(allRuns(results), options.models),
    findings: results.confirmed,
    overflow: split.overflow,
    outsideDiff: split.outsideDiff,
    failedPasses: failedPasses(results),
    skippedFiles: input.diff.skipped.length,
  };
  return {
    comments: split.inline.map((finding) => inlineComment(finding, source)),
    findings: split.inline,
    briefText: (failure) =>
      brief({
        ...briefInput,
        inlineFailure: failure?.error,
        inline: failure?.findings,
      }),
  };
}

/**
 * Posts the round, or prints it on a dry run, and keeps the brief in the
 * log. The brief is written after the inline review, so that it can name a
 * review GitHub refused and carry the findings that got no inline comment.
 * @param {ReviewOptions} options
 * @param {PullRequest} pr
 * @param {{ comments: { path: string, line: number, body: string }[], briefText: (inlineFailure?: string) => string }} output
 * @returns {Promise<boolean>} whether the top-level comment was posted
 */
async function publish({ github, prNumber, dryRun, print, log }, pr, output) {
  if (dryRun) {
    for (const comment of output.comments) {
      print(`--- ${comment.path}:${comment.line}\n${comment.body}\n`);
    }
    log.brief = output.briefText();
    print(log.brief);
    return false;
  }
  const failure = await postInline(github, prNumber, pr, output);
  log.brief = output.briefText(failure);
  await github.postComment(prNumber, log.brief);
  return true;
}

/** @typedef {{ error: string, findings: MergedFinding[] }} InlineFailure */

/** @param {any} error */
const message = (error) => String(error?.message ?? error);

/** @param {any} error the HTTP status of a GitHub error, when it has one */
const httpStatus = (error) => error?.status ?? error?.response?.status;

/**
 * Sends the inline comments as one review, and gives back what stayed out
 * instead of throwing. The brief carries the round state in its marker, so it
 * has to go out even when GitHub takes no comment: a round that posts nothing
 * is paid for, is not counted, and is repeated by the next round.
 *
 * GitHub answers 422 for a review whose comments it will not take, and it
 * takes a review whole or not at all, so one comment on a line the pull
 * request diff does not hold would keep every other finding off the pull
 * request. The comments are then sent one by one, and only the ones GitHub
 * refuses again go to the brief. Another status is not about a single
 * comment, so it is reported as it is.
 * @param {GitHub} github
 * @param {number} prNumber
 * @param {PullRequest} pr
 * @param {{ comments: { path: string, line: number, body: string }[], findings: MergedFinding[] }} output
 * @returns {Promise<InlineFailure | undefined>}
 */
async function postInline(github, prNumber, pr, output) {
  try {
    await github.postReview(prNumber, {
      commitId: pr.headSha,
      comments: output.comments,
    });
    return undefined;
  } catch (error) {
    if (httpStatus(error) === 422) {
      return postOneByOne(github, prNumber, pr, output);
    }
    return { error: message(error), findings: output.findings };
  }
}

/**
 * Posts each inline comment on its own, after GitHub refused them as one
 * review, and gives back the findings whose comment it refused again.
 * @param {GitHub} github
 * @param {number} prNumber
 * @param {PullRequest} pr
 * @param {{ comments: { path: string, line: number, body: string }[], findings: MergedFinding[] }} output
 * @returns {Promise<InlineFailure | undefined>}
 */
async function postOneByOne(github, prNumber, pr, output) {
  const refused = [];
  for (const [index, comment] of output.comments.entries()) {
    try {
      await github.postReviewComment(prNumber, {
        commitId: pr.headSha,
        comment,
      });
    } catch (error) {
      refused.push({ finding: output.findings[index], error });
    }
  }
  if (refused.length === 0) {
    return undefined;
  }
  return {
    error: message(refused[0].error),
    findings: refused.map((item) => item.finding),
  };
}

/**
 * The run log of a reviewed round.
 * @param {RoundInput} input
 * @param {ModelResults} results
 * @param {Models} models
 */
function roundLog(input, results, models) {
  const runs = allRuns(results);
  return {
    range: input.range,
    panel: input.lenses,
    skipped: input.diff.skipped,
    ruleErrors: input.ruleErrors,
    findings: results.finders.findings,
    duplicates: results.duplicates.merged,
    verifierRuns: results.verification.runs,
    dropped: results.verification.dropped,
    deepening: results.deepening.passes,
    confirmed: results.confirmed,
    linkedIssue: results.linked.answer,
    failed: failedPasses(results),
    ranModels: ranModels(runs, models),
    costUsd: totalCost(runs),
  };
}

/**
 * The round between reading the pull request and removing the labels.
 * After the last round it posts the limit comment and runs no model. The
 * limit comment counts as posted like a brief: it follows only a brief of
 * the hub, so the pull request was reviewed. A round without a result throws
 * NoResultError before it posts anything.
 * @param {ReviewOptions & { log: Record<string, unknown>, warn: (line: string) => void }} options
 * @param {PullRequest} pr
 * @returns {Promise<boolean>} whether the brief or the limit comment was posted
 */
async function reviewRound(options, pr) {
  const { github, prNumber, models, log } = options;
  // A local review reads no round state: it is not one of the rounds.
  const previous = options.local
    ? undefined
    : latestState(await github.comments(prNumber));
  const plan = nextRound(previous);
  Object.assign(log, {
    pr: prNumber,
    head: pr.headSha,
    round: plan.round,
    models,
  });
  if (plan.limitReached) {
    log.limitReached = true;
    return publish(options, pr, {
      comments: [],
      findings: [],
      briefText: () => limitComment(),
    });
  }
  const input = await readRound(options, pr, plan);
  const results = await runModels(options, input);
  Object.assign(log, roundLog(input, results, models));
  const reasons = logFailedPasses(options, failedPasses(results));
  const missing = missingResult(results);
  if (missing) {
    log.noResult = missing;
    throw new NoResultError(
      options.local ? undefined : plan.round,
      missing,
      reasons,
    );
  }
  const output = await roundOutput(options, pr, input, results);
  return publish(options, pr, output);
}

/**
 * Removes the review labels and adds the given ones. A failed call goes to
 * the log, so it does not hide an error of the round itself, and a label the
 * repository does not have cannot fail a round that already posted.
 * @param {ReviewOptions & { log: Record<string, unknown> }} options
 * @param {{ remove: string[], add: string[] }} labels
 */
async function updateLabels(
  { github, prNumber, dryRun, log },
  { remove, add },
) {
  if (dryRun) {
    return;
  }
  const results = await Promise.allSettled([
    ...remove.map((label) => github.removeLabel(prNumber, label)),
    ...add.map((label) => github.addLabel(prNumber, label)),
  ]);
  log.labelErrors = results
    .filter((result) => result.status === 'rejected')
    .map((result) => String(result.reason));
}

/**
 * Runs one review round. The review labels come off at the end, also when
 * the round fails, so adding a label again starts the next round. A round
 * without a result leaves them on: nothing was reviewed, and the label shows
 * that the review is still due. The reviewed label goes on only when the
 * round posted: a run that fails before that reviewed nothing.
 * @param {ReviewOptions} options
 * @returns {Promise<Record<string, unknown>>} the run log
 */
export async function runReview(options) {
  const log = options.log ?? {};
  const settings = {
    ...options,
    // A local review never writes to GitHub, whatever dryRun says.
    dryRun: options.dryRun || Boolean(options.local),
    print: options.print ?? console.log,
    warn: options.warn ?? console.warn,
    log,
  };
  let keepLabels = false;
  let posted = false;
  try {
    posted = await reviewRound(settings, options.pr);
  } catch (error) {
    keepLabels = error instanceof NoResultError;
    throw error;
  } finally {
    if (!keepLabels) {
      await updateLabels(settings, {
        remove: reviewLabels(options.pr.labels),
        add: posted ? [LABELS.reviewed] : [],
      });
    }
  }
  return log;
}
