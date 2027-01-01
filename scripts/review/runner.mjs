// Starts one model run: a `claude -p` process with a JSON Schema, and reads
// its validated answer. Every finder pass, verification and linked-issue
// question goes through runModel, so the isolation options live in one place.
//
// The options that isolate a run from the pull request are fixed here, not in
// config.mjs, so that no configuration can turn them off. A test checks them.

import { execa } from 'execa';

/**
 * Limits of one run, from RUN_LIMITS in config.mjs.
 * @typedef {{ maxTurns: number, maxBudgetUsd: number }} RunLimits
 */

/**
 * What one run gives back. `ok: false` is a failed pass: the review goes on,
 * and the brief names the pass.
 * @typedef {object} RunResult
 * @property {boolean} ok
 * @property {unknown} [output] the validated `structured_output`, when ok
 * @property {string} [error] why the run failed, for the log, when not ok
 * @property {number} costUsd
 * @property {number} durationMs
 * @property {string[]} models the models that ran, from `modelUsage`
 * @property {Tokens} tokens what the models read and wrote, from `modelUsage`
 */

/**
 * The tokens of one run or of several. `input` counts only what the model
 * read past the prompt cache; `cacheRead` is what it read from the cache, and
 * `cacheWrite` what it wrote into it. Each count sums every request of the
 * run, so a run of several turns reads its context once per turn.
 * @typedef {{ input: number, output: number, cacheRead: number, cacheWrite: number }} Tokens
 */

/** The tokens of a run that never reached a model. */
export const NO_TOKENS = Object.freeze({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
});

/**
 * The sum of token counts, such as the runs of a round.
 * @param {Tokens[]} counts
 * @returns {Tokens}
 */
export function sumTokens(counts) {
  const sum = { ...NO_TOKENS };
  for (const count of counts) {
    for (const key of Object.keys(sum)) {
      sum[key] += count[key];
    }
  }
  return sum;
}

/**
 * The tokens of a run, summed over the models of its `modelUsage`. A run can
 * use more than one model, for example after a fallback. A count the output
 * does not have is 0.
 * @param {Record<string, Record<string, number>> | undefined} modelUsage
 * @returns {Tokens}
 */
export function tokenUsage(modelUsage) {
  const perModel = Object.values(modelUsage ?? {}).map((usage) => ({
    input: usage.inputTokens ?? 0,
    output: usage.outputTokens ?? 0,
    cacheRead: usage.cacheReadInputTokens ?? 0,
    cacheWrite: usage.cacheCreationInputTokens ?? 0,
  }));
  return sumTokens(perModel);
}

/**
 * A pass that gave no result, with the reason, for the log and the brief.
 * @typedef {{ pass: string, reason: string }} FailedPass
 */

/**
 * The failed pass of a run. A run that ended well but whose answer the hub
 * cannot use has no error of its own, so it gets a reason here.
 * @param {string} pass the name the brief gives the pass
 * @param {RunResult} result
 * @returns {FailedPass}
 */
export function failedPass(pass, result) {
  return { pass, reason: result.error ?? 'no usable answer' };
}

/** The only tools a run gets: read files, search them, list them. */
export const READ_ONLY_TOOLS = 'Read,Grep,Glob';

/** Longest time a run may take before the hub stops it. */
const RUN_TIMEOUT_MS = 15 * 60 * 1000;

/** How much of stderr goes into the error of a failed run. */
const STDERR_TAIL = 500;

/**
 * The isolation flag per `authMode`. Safe mode reads the OAuth token, bare
 * mode reads only ANTHROPIC_API_KEY; both skip the checked-out tree's
 * CLAUDE.md, hooks, skills, plugins and MCP servers.
 */
const ISOLATION_FLAGS = {
  oauth: '--safe-mode',
  'api-key': '--bare',
};

/**
 * Variables a run does not get. The model has no use for them, and a run that
 * reads untrusted pull request content should hold no token that can write.
 */
const HIDDEN_ENV = [
  'GITHUB_TOKEN',
  'GH_TOKEN',
  'ACTIONS_RUNTIME_TOKEN',
  'ACTIONS_ID_TOKEN_REQUEST_TOKEN',
  'ACTIONS_ID_TOKEN_REQUEST_URL',
];

/**
 * The isolation flag for an auth mode. An unknown mode is an error, so a typo
 * cannot start a run without isolation.
 * @param {string} authMode
 */
export function isolationFlag(authMode) {
  const flag = ISOLATION_FLAGS[authMode];
  if (!flag) {
    throw new Error(`Unknown authMode: ${authMode}`);
  }
  return flag;
}

/**
 * The family alias of a model ID, for `--fallback-model`, so a retired ID
 * falls back to the current model of the same family.
 * @param {string} model an exact ID such as `claude-sonnet-5-5`
 */
export function familyAlias(model) {
  const match = /^claude-([a-z]+)-\d/.exec(model);
  if (!match) {
    throw new Error(`Not a model ID: ${model}`);
  }
  return match[1];
}

/**
 * The arguments of `claude` for one run.
 * @param {object} options
 * @param {string} options.authMode `oauth` or `api-key`
 * @param {object} options.schema JSON Schema of the answer
 * @param {string} options.model exact model ID
 * @param {RunLimits} options.limits
 * @param {string} options.systemPrompt role prompt, from the base checkout
 * @returns {string[]}
 */
export function buildArgs({ authMode, schema, model, limits, systemPrompt }) {
  return [
    '-p',
    isolationFlag(authMode),
    '--restricted',
    '--tools',
    READ_ONLY_TOOLS,
    '--permission-mode',
    'dontAsk',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--output-format',
    'json',
    '--json-schema',
    JSON.stringify(schema),
    '--model',
    model,
    '--fallback-model',
    familyAlias(model),
    '--max-turns',
    String(limits.maxTurns),
    '--max-budget-usd',
    String(limits.maxBudgetUsd),
    '--append-system-prompt',
    systemPrompt,
  ];
}

/**
 * The environment of a run: the hub's environment without HIDDEN_ENV.
 * @param {NodeJS.ProcessEnv} env
 */
export function runEnv(env) {
  const copy = { ...env };
  for (const name of HIDDEN_ENV) {
    delete copy[name];
  }
  return copy;
}

/** @param {string} text */
const tail = (text) => text.trim().slice(-STDERR_TAIL);

/** @param {string} stdout */
function parseJson(stdout) {
  try {
    return JSON.parse(stdout);
  } catch {
    return undefined;
  }
}

/**
 * The error of a run that ended with `success` but reports an error, such as
 * a failed login: `result` holds the message, `api_error_status` the HTTP
 * status.
 * @param {any} data the parsed JSON output
 */
function apiError(data) {
  const status = data.api_error_status
    ? ` (HTTP ${data.api_error_status})`
    : '';
  return `run failed${status}: ${data.result}`;
}

/**
 * Why a finished run gave no usable answer, or undefined when it did.
 * @param {number | null} exitCode
 * @param {any} data the parsed JSON output
 */
function failureReason(exitCode, data) {
  if (data === undefined) {
    return 'no JSON output';
  }
  if (data.subtype !== 'success') {
    return `run ended with ${data.subtype ?? 'an error'}`;
  }
  if (data.is_error) {
    return apiError(data);
  }
  if (data.structured_output === undefined) {
    return 'no structured output';
  }
  if (exitCode !== 0) {
    return `exit code ${exitCode}`;
  }
  return undefined;
}

/**
 * Reads the output of a finished run. A failed run keeps its cost and its
 * tokens when the output has them, as a run stopped by its budget does.
 * @param {{ exitCode: number | null, stdout: string, stderr: string, durationMs: number }} run
 * @returns {RunResult}
 */
export function parseResult({ exitCode, stdout, stderr, durationMs }) {
  const data = parseJson(stdout);
  const common = {
    costUsd: data?.total_cost_usd ?? 0,
    durationMs: data?.duration_ms ?? durationMs,
    models: Object.keys(data?.modelUsage ?? {}),
    tokens: tokenUsage(data?.modelUsage),
  };
  const reason = failureReason(exitCode, data);
  if (reason) {
    const details = tail(stderr);
    const error = details ? `${reason}: ${details}` : reason;
    return { ok: false, error, ...common };
  }
  return { ok: true, output: data.structured_output, ...common };
}

/**
 * Why the process itself failed, or undefined when it ran to its end: it did
 * not start, it hit the time limit, or a signal stopped it.
 * @param {{ timedOut: boolean, signal?: string, exitCode?: number, shortMessage?: string }} child
 * @param {number} timeoutMs
 */
function processFailure(child, timeoutMs) {
  if (child.timedOut) {
    return `stopped after ${timeoutMs} ms`;
  }
  if (child.signal) {
    return `stopped by ${child.signal}`;
  }
  if (child.exitCode === undefined) {
    return `could not start claude: ${child.shortMessage}`;
  }
  return undefined;
}

/**
 * Runs `claude` once, without a shell, with the input on stdin. Never throws:
 * a run that cannot start, times out or fails gives `ok: false`.
 * @param {object} options
 * @param {string[]} options.args from buildArgs
 * @param {string} options.input the text the model reads
 * @param {string} options.cwd the pull request checkout, read only
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {typeof execa} [options.exec] replaced in tests
 * @param {number} [options.timeoutMs]
 * @returns {Promise<RunResult>}
 */
export async function runModel({
  args,
  input,
  cwd,
  env = process.env,
  exec = execa,
  timeoutMs = RUN_TIMEOUT_MS,
}) {
  const started = Date.now();
  const child = await exec('claude', args, {
    cwd,
    env: runEnv(env),
    // Without this, execa adds process.env back, GITHUB_TOKEN included.
    extendEnv: false,
    input,
    timeout: timeoutMs,
    reject: false,
  });
  const durationMs = Date.now() - started;
  const failure = processFailure(child, timeoutMs);
  if (failure) {
    return {
      ok: false,
      error: failure,
      costUsd: 0,
      durationMs,
      models: [],
      tokens: NO_TOKENS,
    };
  }
  return parseResult({
    exitCode: child.exitCode,
    stdout: child.stdout,
    stderr: child.stderr,
    durationMs,
  });
}
