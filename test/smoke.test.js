import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { runPersona } from '../src/runner.js';

test('runs the local demo target with a mocked persona model', async () => {
  const html = await readFile(new URL('../demo/index.html', import.meta.url));
  const server = createServer((_req, res) => { res.writeHead(200, {'content-type':'text/html'}); res.end(html); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'persona-smoke-'));
  try {
    const { port } = server.address();
    const capture = await runPersona({ url:`http://127.0.0.1:${port}`, task:'Find pricing', persona:{name:'Smoke Persona', patience:'low', viewport:'desktop'}, outDir:dir, llm:async () => ({action:'done', outcome:'blocked', reasoning:'No pricing information is visible.', friction:'No pricing link is available.'}) });
    assert.equal(capture.outcome, 'blocked');
    assert.equal(capture.steps.length, 1);
    await fs.access(path.join(dir, 'smoke-persona', 'screenshots', 'step-01.png'));
  } finally { server.close(); await fs.rm(dir, {recursive:true,force:true}); }
});
