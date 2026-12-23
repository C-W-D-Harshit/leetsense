import { askAt, loadJavaEngine } from './engine.mjs';
import { validSnippets } from './snippets.mjs';

const KEYSTROKE_STRIDE = 3;
const FEATURES = ['completion', 'hover', 'signatureHelp'];

const engine = await loadJavaEngine();
const failures = new Map();
const nextKeystroke = () => new Promise((resolve) => setTimeout(resolve));
let requests = 0;
let slowestMs = 0;

function attempt(method, text, run) {
  requests += 1;
  const startedAt = performance.now();
  try {
    run();
  } catch (error) {
    const reason = `${method}: ${String(error?.message ?? error).slice(0, 200)}`;
    const known = failures.get(reason);
    if (known) known.count += 1;
    else failures.set(reason, { count: 1, text });
  }
  slowestMs = Math.max(slowestMs, performance.now() - startedAt);
}

for (const source of Object.values(validSnippets)) {
  for (let typed = 0; typed <= source.length; typed += KEYSTROKE_STRIDE) {
    const unfinished = source.slice(0, typed);
    attempt('diagnostics', unfinished, () => engine.diagnostics(unfinished));
    for (const method of FEATURES) {
      attempt(method, unfinished, () =>
        askAt(engine, method, unfinished, typed),
      );
    }
    await nextKeystroke();
  }
}

console.log(
  JSON.stringify(
    {
      status: failures.size === 0 ? 'PASS' : 'FAIL',
      requests,
      slowestMs: Math.round(slowestMs),
      failures: Object.fromEntries(failures),
    },
    null,
    2,
  ),
);
if (failures.size > 0) Deno.exit(1);
