import { MAX_COMPLETION_ITEMS } from '../../utils/protocol.ts';
import { askAt, loadJavaEngine } from './engine.mjs';
import { invalidSnippets, validSnippets } from './snippets.mjs';

const startedAt = performance.now();
const engine = await loadJavaEngine();
const bootMs = Math.round(performance.now() - startedAt);
const failures = [];
let checks = 0;

function check(name, passed, actual) {
  checks += 1;
  if (!passed) failures.push({ name, actual });
}

function attempt(name, run) {
  try {
    run();
  } catch (error) {
    check(name, false, String(error?.stack ?? error).slice(0, 600));
  }
}

function ask(method, source) {
  const offset = source.indexOf('|');
  const text = source.slice(0, offset) + source.slice(offset + 1);
  return askAt(engine, method, text, offset);
}

const method = (body, parameters = '') =>
  `class Solution {\n    int solve(${parameters}) {\n        ${body}\n        return 0;\n    }\n}\n`;

for (const [name, source] of Object.entries(validSnippets)) {
  attempt(`valid: ${name}`, () => {
    const diagnostics = engine.diagnostics(source);
    const errors = diagnostics.filter(({ severity }) => severity === 1);
    check(`valid: ${name}`, errors.length === 0, errors);
  });
}

for (const [name, { source, expected }] of Object.entries(invalidSnippets)) {
  attempt(`invalid: ${name}`, () => {
    const actual = engine
      .diagnostics(source)
      .map(({ range, message }) => [
        range.start.line,
        range.start.character,
        range.end.character,
        message.split('\n')[0],
      ]);
    check(
      `invalid: ${name}`,
      JSON.stringify(actual) === JSON.stringify(expected),
      actual,
    );
  });
}

const completions = {
  'members of a generic map': [
    method('Map<Integer, List<String>> seen = new HashMap<>();\n        seen.|'),
    ['put(Integer, List<String>)', 'containsKey(Object)', 'getOrDefault(Object, List<String>)'],
    ['of()'],
  ],
  'partial member name': [method('Deque<int[]> q = new ArrayDeque<>(); q.pol|;'), ['pollFirst()', 'pollLast()']],
  'editing an existing call': [method('s.char|(0);', 'String s'), ['charAt(int)']],
  'stream chain': [method('l.stream().map(x -> x.length()).|', 'List<String> l'), ['filter(Predicate<? super Integer>)', 'toList()']],
  'chain continued on the next line': [method('l.stream()\n            .|\n            .toList();', 'List<String> l'), ['distinct()']],
  'lambda parameter': [method('l.stream().map(x -> x.|).toList();', 'List<String> l'), ['length()']],
  'typed comparator': [method('l.sort((a, b) -> Integer.|);', 'List<int[]> l'), ['compare(int, int)', 'MAX_VALUE'], ['intValue()']],
  'enhanced for variable': [method('for (var e : m.entrySet()) { e.| }', 'Map<String, Integer> m'), ['getKey()', 'getValue()']],
  'array length': [method('return g[0].|', 'int[][] g'), ['length', 'clone()']],
  'judge class fields': [method('while (h.|)', 'ListNode h'), ['next', 'val']],
  'unfinished document': ['class Solution { int f(String s) { if (s.|', ['isEmpty()']],
  'after an earlier syntax error': ['class Solution { int g() { int x = 1 return x; }\n int f(String s) {\n s.|\n return 1; } }', ['length()']],
  'pair accessors': [method('Pair<Integer, String> p = new Pair<>(1, ""); p.|'), ['getKey()', 'getValue()']],
  'user-defined class': ['class Solution { private static class Trie { private Trie[] next; void insert(String w) {} } void f(Trie t) { t.| } }', ['next', 'insert(String w)']],
  'enum constants': ['enum Color { RED, GREEN } class Solution { void f() { Color c = Color.| } }', ['RED', 'GREEN', 'values()']],
  'nested type': [method('Map.|'), ['Entry', 'of()']],
  'method reference': [method('l.stream().map(String::|)', 'List<String> l'), ['length', 'valueOf', 'new']],
  'import': ['import java.util.|\nclass Solution {}', ['ArrayList', 'concurrent']],
  'locals in scope': [method('int total = 0; for (int i = 0; i < 3; i++) { |\n }', 'int[] nums'), ['total', 'i', 'nums', 'solve(int[] nums)']],
  'pattern binding': [method('if (o instanceof String text && !text.isEmpty()) { | }', 'Object o'), ['text', 'o']],
  'out-of-scope locals': [method('for (int inner = 0; inner < 1; inner++) {}\n        |'), ['solve()'], ['inner']],
  'type name': [method('Ha|'), ['HashMap', 'HashSet']],
  'generic construction': [method('Map<Integer, Integer> m = new Ha|'), ['HashMap'], ['Map', 'hashCode()']],
  'keyword': [method('ret|'), ['return']],
};
for (const [name, [source, present, absent = []]] of Object.entries(completions)) {
  attempt(`completion: ${name}`, () => {
    const { items } = ask('completion', source);
    const labels = new Set(items.map(({ label }) => label));
    check(
      `completion: ${name}`,
      items.length <= MAX_COMPLETION_ITEMS &&
        present.every((label) => labels.has(label)) &&
        absent.every((label) => !labels.has(label)),
      { missing: present.filter((label) => !labels.has(label)), unwanted: absent.filter((label) => labels.has(label)), labels: [...labels].slice(0, 12) },
    );
  });
}

for (const [name, source] of Object.entries({
  comment: method('// seen.|'),
  string: method('String s = "seen.|";'),
  'number literal': method('double d = 1.|;'),
  'declaration name': method('int cou|'),
})) {
  attempt(`no completion: ${name}`, () => {
    const { items } = ask('completion', source);
    check(`no completion: ${name}`, items.length === 0, items.slice(0, 3));
  });
}

attempt('completion snippets', () => {
  const insertText = (source, label) =>
    ask('completion', source).items.find((item) => item.label === label)?.insertText;
  const actual = [
    insertText(method('s.|', 'String s'), 'charAt(int)'),
    insertText(method('s.|', 'String s'), 'length()'),
    insertText(method('s.char|(0);', 'String s'), 'charAt(int)'),
    insertText(method('var m = new Ha|'), 'HashMap'),
  ];
  check('completion snippets', JSON.stringify(actual) === JSON.stringify(['charAt($0)', 'length()', 'charAt', 'HashMap<>($0)']), actual);
});

const hovers = {
  'local variable': [method('Map<Integer, String> seen = null; se|en.size();'), 'Map<Integer, String> seen'],
  'instantiated method': [method('Map<Integer, String> seen = null; seen.g|et(1);'), 'String Map.get(Object)'],
  'constant': [method('return Integer.MAX_|VALUE;'), 'int Integer.MAX_VALUE = 2147483647'],
  'class': [method('Hash|Map<Integer, String> seen;'), 'class HashMap<K, V>'],
  'inferred var': [method('var it|ems = List.of(1);'), 'List<Integer> items'],
  'user method': ['class Solution { int help|er(int left) { return left; } }', 'int Solution.helper(int left)'],
  'judge field': [method('h.ne|xt = null;', 'ListNode h'), 'ListNode ListNode.next'],
};
for (const [name, [source, expected]] of Object.entries(hovers)) {
  attempt(`hover: ${name}`, () => {
    const { contents } = ask('hover', source);
    check(`hover: ${name}`, contents === `\`\`\`java\n${expected}\n\`\`\``, contents);
  });
}
attempt('hover: whitespace', () => {
  const { contents } = ask('hover', 'class Solution { | }');
  check('hover: whitespace', contents === null, contents);
});

const signatures = {
  'first argument': [method('m.put(|)', 'Map<Integer, String> m'), 'put(Integer, String) : String', 0],
  'second argument': [method('m.put(1, |)', 'Map<Integer, String> m'), 'put(Integer, String) : String', 1],
  'nested call': [method('Math.max(1, Math.abs(|))'), 'abs(int) : int', 0],
  'after a nested call': [method('Math.max(Math.abs(1), |)'), 'max(int, int) : int', 1],
  'user method': ['class Solution { int helper(int left, int right) { return helper(left, |); } }', 'helper(int left, int right) : int', 1],
  'constructor': [method('var n = new ListNode(1, |);'), 'ListNode(int val, ListNode next)', 1],
};
for (const [name, [source, expected, parameter]] of Object.entries(signatures)) {
  attempt(`signature: ${name}`, () => {
    const result = ask('signatureHelp', source);
    const label = result.signatures[result.activeSignature]?.label;
    check(`signature: ${name}`, label === expected && result.activeParameter === parameter, { label, parameter: result.activeParameter, all: result.signatures.length });
  });
}

const timed = Array.from({ length: 40 }, () => {
  const start = performance.now();
  ask('completion', completions['members of a generic map'][0]);
  return performance.now() - start;
}).sort((left, right) => left - right);

const status = failures.length === 0 ? 'PASS' : 'FAIL';
console.log(
  JSON.stringify(
    { status, checks, bootMs, medianCompletionMs: Math.round(timed[20] * 10) / 10, failures },
    null,
    2,
  ),
);
if (failures.length > 0) Deno.exit(1);
