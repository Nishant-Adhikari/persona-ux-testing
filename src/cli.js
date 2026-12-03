#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { runPersona, review } from './runner.js';
import { writeReport } from './report.js';

const args = process.argv.slice(2);
if (args[0] !== 'run') { console.error('Usage: persona-test run --url URL --tasks tasks.yaml --personas personas.yaml --out DIR [--concurrency N]'); process.exit(2); }
const opts = Object.fromEntries(args.slice(1).reduce((a, x, i, xs) => x.startsWith('--') ? (a.push([x.slice(2), xs[i+1]]), a) : a, []));
const required = ['url','tasks','personas','out'];
for (const key of required) if (!opts[key]) throw new Error(`Missing --${key}`);
if (!process.env.ANTHROPIC_API_KEY) throw new Error('Set ANTHROPIC_API_KEY in the environment.');
const readYaml = async file => yaml.load(await fs.readFile(file, 'utf8'));
const taskDoc = await readYaml(opts.tasks), personaDoc = await readYaml(opts.personas);
const tasks = Array.isArray(taskDoc) ? taskDoc : taskDoc.tasks;
const personas = Array.isArray(personaDoc) ? personaDoc : personaDoc.personas;
if (!tasks?.length || !personas?.length) throw new Error('Task and persona YAML must contain non-empty lists.');
const concurrency = Math.max(1, Number(opts.concurrency || 5));
await fs.mkdir(opts.out, { recursive: true });
const captures = new Array(personas.length); let next = 0;
await Promise.all(Array.from({ length: Math.min(concurrency, personas.length) }, async () => {
  while (next < personas.length) { const i = next++; const task = tasks[i % tasks.length]; captures[i] = await runPersona({ url: opts.url, task: typeof task === 'string' ? task : task.description || task.task, persona: personas[i], outDir: opts.out }); }
}));
const findings = await review(captures);
await fs.writeFile(path.join(opts.out, 'findings.md'), findings + '\n');
await writeReport(opts.out, captures, findings);
console.log(`Wrote ${personas.length} persona captures to ${opts.out}`);
