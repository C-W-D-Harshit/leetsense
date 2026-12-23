const [runtimePath, wasmPath, classLibraryPath, outputDirectory] = Deno.args;

const NativeFunction = globalThis.Function;
const recorded = new Map();
const record = (args) => {
  const strings = args.map(String);
  recorded.set(strings.join('\0'), strings);
};
globalThis.Function = new Proxy(NativeFunction, {
  construct(target, args) {
    record(args);
    return Reflect.construct(target, args);
  },
});

const { load } = await import(`file://${await Deno.realPath(runtimePath)}`);
const engine = (await load(await Deno.readFile(wasmPath))).exports;
engine.loadClassLibrary(new Int8Array(await Deno.readFile(classLibraryPath)));

const text = 'class Solution { void f(String s) { s.length(); int x = ""; s.charAt(0); } }';
engine.diagnostics(text);
engine.completion(text, text.indexOf('length'));
engine.hover(text, text.indexOf('length'));
engine.signatureHelp(text, text.indexOf('0)'));

const stubs = [...recorded.entries()]
  .sort(([left], [right]) => (left < right ? -1 : 1))
  .map(([key, strings]) => {
    const parameters = strings.slice(0, -1).join(', ');
    return `[${JSON.stringify(key)}, function (${parameters}) {\n${strings.at(-1)}\n}],`;
  });

await Deno.writeTextFile(
  `${outputDirectory}/function-stubs.js`,
  `const stubs = new Map([\n${stubs.join('\n')}\n]);

export function Function(...args) {
  const stub = stubs.get(args.join('\\0'));
  if (!stub) throw new Error(\`Missing precompiled function: \${args.join(' | ')}\`);
  return stub;
}
`,
);
await Deno.writeTextFile(
  `${outputDirectory}/runtime.js`,
  `import { Function } from './function-stubs.js';\n${await Deno.readTextFile(runtimePath)}`,
);
console.log(`${stubs.length} function stubs`);
