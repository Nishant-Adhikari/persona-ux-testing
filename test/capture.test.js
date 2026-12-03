import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { writeCapture, reviewerPrompt } from '../src/capture.js';

test('writes an isolated persona capture and screenshots folder', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'persona-'));
  const { record } = await writeCapture(dir, { name:'Busy Founder' }, { task:'Find pricing', outcome:'gave_up', steps:[], time_on_task_s:2, friction_points:[] });
  assert.equal(record.persona, 'Busy Founder');
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dir, 'busy-founder', 'capture.json'), 'utf8')), record);
  assert.ok((await fs.stat(path.join(dir, 'busy-founder', 'screenshots'))).isDirectory());
  await fs.rm(dir, { recursive:true, force:true });
});

test('assembles reviewer prompt with evidence and anti-invention rules', () => {
  const prompt = reviewerPrompt([{ persona:'P', steps:[{n:1, screenshot:'screenshots/step-01.png'}] }]);
  assert.match(prompt, /do not invent/i);
  assert.match(prompt, /step-01\.png/);
});
