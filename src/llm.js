import Anthropic from '@anthropic-ai/sdk';
import { execFile, execFileSync } from 'node:child_process';
import os from 'node:os';

// Provider selection: LLM_PROVIDER=anthropic (default) or LLM_PROVIDER=gemini.
// - anthropic: Anthropic API via ANTHROPIC_API_KEY (env only), model from
//   ANTHROPIC_MODEL (default claude-sonnet-4-5). This is the original path.
// - gemini: the locally installed Gemini CLI, signed in with a Google account
//   (e.g. Google AI Pro). No API key is used: the child process environment
//   has GEMINI_API_KEY and GOOGLE_API_KEY removed, so the CLI always falls
//   back to its signed-in account auth. Model from GEMINI_MODEL.

export const ANTHROPIC_DEFAULT_MODEL = 'claude-sonnet-4-5';
export const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 180_000;

export function providerName(env = process.env) {
  const name = String(env.LLM_PROVIDER || 'anthropic').trim().toLowerCase();
  if (name !== 'anthropic' && name !== 'gemini') {
    throw new Error(`Unknown LLM_PROVIDER "${name}". Use "anthropic" or "gemini".`);
  }
  return name;
}

export function anthropicModel(env = process.env) {
  return env.ANTHROPIC_MODEL || ANTHROPIC_DEFAULT_MODEL;
}

export function geminiModel(env = process.env) {
  return env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;
}

// Headless, read-only invocation: --skip-trust lets it run unattended outside
// a pre-trusted folder, --approval-mode plan means the model cannot edit
// files or run shell commands; it only answers the prompt. JSON output mode
// wraps the answer in a { response, stats } object.
export function buildGeminiArgs(prompt, model) {
  return ['--skip-trust', '--approval-mode', 'plan', '-m', model, '-p', prompt, '--output-format', 'json'];
}

export function parseGeminiOutput(stdout) {
  const start = String(stdout).indexOf('{');
  if (start === -1) throw new Error('Gemini CLI returned no JSON output.');
  const data = JSON.parse(String(stdout).slice(start));
  if (typeof data.response !== 'string') throw new Error('Gemini CLI JSON output had no response text.');
  return data.response;
}

function geminiChildEnv(env) {
  const child = { ...env };
  delete child.GEMINI_API_KEY;
  delete child.GOOGLE_API_KEY;
  return child;
}

function runGeminiCli(prompt, model, env, execFileImpl) {
  return new Promise((resolve, reject) => {
    execFileImpl('gemini', buildGeminiArgs(prompt, model), {
      timeout: GEMINI_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024,
      cwd: os.tmpdir(),
      env: geminiChildEnv(env),
    }, (error, stdout, stderr) => {
      if (error) {
        const tail = String(stderr || '').split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('Ripgrep is not available')).slice(-3).join(' ');
        reject(new Error(`Gemini CLI failed: ${tail || error.message}`));
        return;
      }
      try { resolve(parseGeminiOutput(stdout)); } catch (parseError) { reject(parseError); }
    });
  });
}

export async function completeText({ system, prompt, maxTokens = 500, env = process.env, execFileImpl = execFile }) {
  if (providerName(env) === 'gemini') {
    const fullPrompt = system ? `${system}\n\n${prompt}` : prompt;
    return runGeminiCli(fullPrompt, geminiModel(env), env, execFileImpl);
  }
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const request = { model: anthropicModel(env), max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] };
  if (system) request.system = system;
  const response = await client.messages.create(request);
  return response.content.find(x => x.type === 'text')?.text || '';
}

// Fail fast at CLI startup with a message that names the fix, instead of
// failing inside the first persona step.
export function assertProviderReady(env = process.env) {
  if (providerName(env) === 'gemini') {
    try {
      execFileSync('gemini', ['--version'], { stdio: 'pipe', timeout: 15_000 });
    } catch {
      throw new Error('LLM_PROVIDER=gemini needs the Gemini CLI installed and signed in. Install it, then run `gemini` once and sign in with your Google account.');
    }
    return;
  }
  if (!env.ANTHROPIC_API_KEY) throw new Error('Set ANTHROPIC_API_KEY in the environment.');
}
