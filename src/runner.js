import Anthropic from '@anthropic-ai/sdk';
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { writeCapture } from './capture.js';

const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5';
const patience = { low: 15, medium: 25, high: 40 };
const system = `You are a synthetic UX tester following one persona's goal. Inspect the page and choose exactly one action. Return JSON only: {"action":"goto|click|fill|press|done","selector":"CSS selector or empty","value":"URL/text/key or empty","reasoning":"one concise sentence","friction":"observed issue or null","outcome":"succeeded|blocked|null"}. Use visible DOM and current URL. Do not claim success without evidence. If stuck, use done with outcome blocked.`;

export async function runPersona({ url, task, persona, outDir, llm }) {
  const browser = await chromium.launch({ headless: true });
  const viewport = persona.viewport === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 900 };
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const screenshotDir = path.join(outDir, persona.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''), 'screenshots');
  await fs.mkdir(screenshotDir, { recursive: true });
  const started = Date.now(), steps = [], friction_points = [];
  let outcome = 'gave_up';
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const limit = patience[persona.patience] || Number(persona.patience) || 15;
    for (let n = 1; n <= limit; n++) {
      const snapshot = (await page.locator('body').innerText().catch(()=>'')).slice(0, 10000);
      const dom = (await page.locator('body').evaluate(el => el.innerHTML).catch(()=>'')).slice(0, 14000);
      const prompt = `Persona: ${JSON.stringify(persona)}\nTask: ${task}\nURL: ${page.url()}\nVisible text: ${snapshot}\nDOM: ${dom}`;
      const answer = llm ? await llm({ persona, task, n, snapshot, url: page.url() }) : await ask(prompt);
      const action = typeof answer === 'string' ? JSON.parse(answer) : answer;
      const filename = `step-${String(n).padStart(2,'0')}.png`;
      await page.screenshot({ path: path.join(screenshotDir, filename) });
      const step = { n, action: `${action.action}${action.selector ? ` ${action.selector}` : ''}${action.value ? `: ${action.value}` : ''}`, screenshot: `screenshots/${filename}`, reasoning: String(action.reasoning || 'Inspecting the page').split(/[.!?]/)[0].trim(), friction: action.friction || null };
      steps.push(step); if (step.friction) friction_points.push(step.friction);
      if (action.action === 'done') { outcome = action.outcome === 'succeeded' ? 'succeeded' : 'blocked'; break; }
      if (action.action === 'goto') await page.goto(new URL(action.value, page.url()).href, { waitUntil: 'domcontentloaded' });
      else if (action.action === 'click') await page.locator(action.selector).first().click({ timeout: 4000 });
      else if (action.action === 'fill') await page.locator(action.selector).first().fill(action.value, { timeout: 4000 });
      else if (action.action === 'press') await page.locator(action.selector || 'body').first().press(action.value, { timeout: 4000 });
      else throw new Error(`Unsupported action: ${action.action}`);
    }
  } catch (error) { outcome = 'blocked'; friction_points.push(`Browser blocked: ${error.message}`); }
  finally { await context.close(); await browser.close(); }
  const capture = { task, outcome, steps, time_on_task_s: Math.round((Date.now()-started)/1000), friction_points: [...new Set(friction_points)] };
  return (await writeCapture(outDir, persona, capture)).record;
}

async function ask(prompt) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const response = await client.messages.create({ model, max_tokens: 500, system, messages: [{ role: 'user', content: prompt }] });
  const text = response.content.find(x=>x.type==='text')?.text || '{}';
  return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g,''));
}

export async function review(captures) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const response = await client.messages.create({ model, max_tokens: 3000, messages: [{ role:'user', content: reviewerPrompt(captures) }] });
  return response.content.find(x=>x.type==='text')?.text || 'No findings returned.';
}
import { reviewerPrompt } from './capture.js';
