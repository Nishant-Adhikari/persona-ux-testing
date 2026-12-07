import test from 'node:test';
import assert from 'node:assert/strict';
import {
  providerName,
  anthropicModel,
  geminiModel,
  buildGeminiArgs,
  parseGeminiOutput,
  completeText,
} from '../src/llm.js';

test('provider defaults to anthropic and honors LLM_PROVIDER', () => {
  assert.equal(providerName({}), 'anthropic');
  assert.equal(providerName({ LLM_PROVIDER: 'gemini' }), 'gemini');
  assert.equal(providerName({ LLM_PROVIDER: ' Gemini ' }), 'gemini');
  assert.throws(() => providerName({ LLM_PROVIDER: 'openai' }), /Unknown LLM_PROVIDER/);
});

test('model selection keeps the anthropic default and adds a gemini default', () => {
  assert.equal(anthropicModel({}), 'claude-sonnet-4-5');
  assert.equal(anthropicModel({ ANTHROPIC_MODEL: 'claude-opus-4-5' }), 'claude-opus-4-5');
  assert.equal(geminiModel({}), 'gemini-2.5-flash');
  assert.equal(geminiModel({ GEMINI_MODEL: 'gemini-2.5-pro' }), 'gemini-2.5-pro');
});

test('gemini invocation is headless and read-only', () => {
  const args = buildGeminiArgs('PROMPT', 'gemini-2.5-flash');
  assert.ok(args.includes('--skip-trust'));
  assert.deepEqual(args.slice(args.indexOf('--approval-mode'), args.indexOf('--approval-mode') + 2), ['--approval-mode', 'plan']);
  assert.deepEqual(args.slice(args.indexOf('-m'), args.indexOf('-m') + 2), ['-m', 'gemini-2.5-flash']);
  assert.deepEqual(args.slice(args.indexOf('-p'), args.indexOf('-p') + 2), ['-p', 'PROMPT']);
  assert.ok(args.includes('json'));
});

test('parses the response field out of gemini JSON output', () => {
  assert.equal(parseGeminiOutput('{"response":"PONG","stats":{}}'), 'PONG');
  assert.equal(parseGeminiOutput('Loaded cached credentials.\n{"response":"PONG"}'), 'PONG');
  assert.throws(() => parseGeminiOutput('no json here'), /no JSON output/);
  assert.throws(() => parseGeminiOutput('{"stats":{}}'), /no response text/);
});

test('gemini provider shells out with account auth only (API keys stripped)', async () => {
  let seen;
  const fakeExec = (file, args, options, callback) => {
    seen = { file, args, options };
    callback(null, '{"response":"{\\"action\\":\\"done\\"}"}', '');
  };
  const env = { LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'must-not-leak', GOOGLE_API_KEY: 'must-not-leak', PATH: '/usr/bin' };
  const text = await completeText({ system: 'SYS', prompt: 'PROMPT', env, execFileImpl: fakeExec });
  assert.equal(text, '{"action":"done"}');
  assert.equal(seen.file, 'gemini');
  assert.ok(seen.args.includes('SYS\n\nPROMPT'));
  assert.equal(seen.options.env.GEMINI_API_KEY, undefined);
  assert.equal(seen.options.env.GOOGLE_API_KEY, undefined);
  assert.equal(seen.options.env.PATH, '/usr/bin');
});

test('gemini provider surfaces CLI failures as errors', async () => {
  const failingExec = (_file, _args, _options, callback) => {
    callback(new Error('exit 1'), '', 'Ripgrep is not available. Falling back to GrepTool.\nline one\ncritical: nope');
  };
  await assert.rejects(
    completeText({ prompt: 'PROMPT', env: { LLM_PROVIDER: 'gemini' }, execFileImpl: failingExec }),
    /Gemini CLI failed: line one critical: nope/,
  );
});
