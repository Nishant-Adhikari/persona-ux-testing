import fs from 'node:fs/promises';
import path from 'node:path';

export async function writeCapture(outDir, persona, capture) {
  const slug = persona.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const dir = path.join(outDir, slug);
  await fs.mkdir(path.join(dir, 'screenshots'), { recursive: true });
  const record = { persona: persona.name, task: capture.task, outcome: capture.outcome,
    steps: capture.steps, time_on_task_s: capture.time_on_task_s, friction_points: capture.friction_points };
  await fs.writeFile(path.join(dir, 'capture.json'), JSON.stringify(record, null, 2) + '\n');
  return { dir, record };
}

export function reviewerPrompt(captures) {
  return `Review these raw UX persona captures. Return Markdown findings only. Deduplicate shared issues; order by severity multiplied by number of personas affected. Each finding must include severity (high/medium/low), personas affected, a suggested fix, and evidence as persona + step number + screenshot path. Report only evidence present; do not invent.\n\n${JSON.stringify(captures, null, 2)}`;
}
