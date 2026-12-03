---
name: persona-ux-testing
description: Persona-based usability testing for web apps, run in parallel. Multiple AI personas — each with its own goal, patience, and context — attempt real tasks in separate browser sessions at the same time. Every step is captured per persona (screenshot, action, reasoning, outcome), and an independent reviewer pass turns the sessions into prioritised findings with suggested fixes. Use alongside webapp-testing: that skill is the functional pass/fail gate; this one is the user's-eye view. Trigger when asked to usability-test a site, run persona tests, check a flow "as a user would", or add persona testing to a PR pipeline.
license: Original work. Built on the Playwright approach used by Anthropic's webapp-testing skill (Apache-2.0).
---

# Persona UX Testing

Functional tests answer "does it work?" Persona tests answer "can a person actually
get it done, and where do they struggle?" Run this **in parallel** with the functional
suite, not instead of it.

## Inputs

- **Target**: a URL, or a local app (start it with the `webapp-testing` skill's
  `scripts/with_server.py` helper so server lifecycle is managed).
- **Tasks**: 1–5 real user tasks in plain language, each with a clear success state.
  Example: "Find the pricing for the team plan", "Sign up using an email address".
  If no tasks are given, read the site first (nav, sitemap, main CTAs) and propose
  the 3 most valuable tasks before running.
- **Personas**: the default set below, or caller-supplied ones. 3–5 per run —
  more than 5 rarely adds findings, it adds cost.

## Persona schema

Each persona is a small record. Patience is a step budget: when it runs out, the
persona gives up — that is a finding, not a failure of the test.

```yaml
- name: Busy Founder
  role: Non-technical decision maker, on a phone, between meetings
  goal: Decide in under 2 minutes whether this product is worth a trial
  patience: low        # ~15 steps
  tech_level: low
  viewport: mobile
  success: Reaches pricing and can state what the product costs
```

Default set (adapt goals to the site under test):

1. **Busy Founder** — low patience, mobile, wants price + value fast.
2. **Budget Owner** — medium patience, desktop, hunts for hidden costs and terms.
3. **Technical Evaluator** — high patience, desktop, reads docs, checks details.
4. **First-Time Visitor** — medium patience, no prior context, follows labels literally.
5. **Returning Power User** — high patience, goes straight for advanced features.

## Parallel workflow

1. **Fan out.** Start one isolated browser session per persona (separate browser
   contexts — no shared cookies or state). Run all personas **concurrently**;
   wall-clock time should be roughly one persona's run, not the sum.
2. **Per-persona run.** The persona attempts its task step by step. At each step it
   records: the action taken, a screenshot, its reasoning in one line, and what it
   expected to happen. It stops on success, on giving up (patience exhausted), or
   on a hard blocker (error page, dead end, required info it cannot have).
3. **Capture per persona** — never merge raw sessions. Write one record per persona:

```json
{
  "persona": "Busy Founder",
  "task": "Find the pricing for the team plan",
  "outcome": "gave_up | succeeded | blocked",
  "steps": [
    {"n": 1, "action": "Opened homepage", "screenshot": "p1-step01.png",
     "reasoning": "Looking for a Pricing link in the nav", "friction": null}
  ],
  "time_on_task_s": 74,
  "friction_points": ["No pricing link in mobile nav", "CTA says 'Get started' — unclear if free"]
}
```

4. **Reviewer pass.** A *separate* agent (not one of the persona runners) reads all
   per-persona captures and produces the findings: deduplicated across personas,
   prioritised by severity × how many personas hit it, each with a suggested fix
   and the evidence (persona + step + screenshot).

## Report

- One card per persona: outcome, time on task, friction points, link to its capture.
- One aggregate table: finding → severity → personas affected → suggested fix.
- Attach both to the PR / ticket. Keep the raw captures as artifacts of the run.

## Gate guidance

- Functional suite (`webapp-testing`) = **hard gate**. A failed flow blocks merge.
- Persona track = **advisory by default**. Promote to a soft gate only with an
  explicit threshold, e.g. "the core task must succeed for at least 3 of 5 personas".
  Never block a merge on a single persona's opinion.

## Cost notes

- Token cost scales ~linearly with personas × steps. Keep tasks tight and step
  budgets honest — patience limits are also cost limits.
- Screenshots dominate artifact size; capture on meaningful steps, not every click.

## Honesty rules

- Personas are a first pass that catches obvious friction. They are **not** a
  replacement for real user testing — say so in every report header.
- Report only what the captures show. Never invent a friction point, a quote,
  or a success that is not in a persona's record.
