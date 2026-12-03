# persona-ux-testing

Run synthetic personas through real browser sessions to surface usability friction. Each persona gets its own Playwright context and raw capture; a separate Claude review groups findings. Personas are a first pass, not a replacement for real user testing.

## Quickstart

Requires Node.js 20+ and a working Anthropic API key.

```sh
npm install
npx playwright install chromium
export ANTHROPIC_API_KEY="your-key"
npm run demo
```

In a second terminal from this folder:

```sh
npx persona-test run --url http://127.0.0.1:4173 --tasks examples/tasks.yaml --personas examples/personas.yaml --out runs/demo --concurrency 5
```

`ANTHROPIC_MODEL` optionally selects the model (default `claude-sonnet-4-5`). The API key is read only from the environment.

## Captures

Each persona writes `<slug>/capture.json` and `<slug>/screenshots/`. A capture contains `persona`, `task`, `outcome` (`gave_up`, `succeeded`, or `blocked`), `steps` (`n`, `action`, `screenshot`, one-line `reasoning`, `friction`), `time_on_task_s`, and `friction_points`. Patience maps to a step budget (low 15, medium 25, high 40). Exhausting it is recorded as `gave_up`.

`findings.md` contains the independent review; `report.html` links the persona captures and summarizes outcomes and findings. Raw persona records are kept separate.

## Use as a Claude Code skill

Copy this repository's `SKILL.md` into `.claude/skills/persona-ux-testing/SKILL.md` in your project. The skill describes when and how to run persona testing; install this package separately to use the CLI.

## Limits

Personas are synthetic and can miss real user behavior. Findings depend on the model and visible page content. Runs can incur API charges, and screenshots may contain data displayed by the target site; use only approved test environments and synthetic data.

## Development

```sh
npm test
```

MIT licensed; see [LICENSE](LICENSE).
