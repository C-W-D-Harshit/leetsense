import { describe, expect, it, vi } from 'vitest';
import ts from 'typescript';

import {
  buildLeetCodeAmbientTypes,
  installTypeScriptDiagnostics,
  type TypeScriptDiagnosticsOptions,
  type TypeScriptLanguageDefaults,
} from '../lib/monaco/typescript-diagnostics';

function createDefaults(initialOptions: TypeScriptDiagnosticsOptions) {
  let appliedOptions = initialOptions;
  const extraLibDisposables: Array<{ dispose(): void }> = [];
  const defaults: TypeScriptLanguageDefaults = {
    getDiagnosticsOptions: () => appliedOptions,
    setDiagnosticsOptions(options) {
      appliedOptions = options;
    },
    addExtraLib: vi.fn(() => {
      const disposable = { dispose: vi.fn() };
      extraLibDisposables.push(disposable);
      return disposable;
    }),
  };
  const originalSetDiagnosticsOptions = defaults.setDiagnosticsOptions;

  return {
    defaults,
    extraLibDisposables,
    getAppliedOptions: () => appliedOptions,
    originalSetDiagnosticsOptions,
  };
}

function compileWithAmbient(userSource: string): number[] {
  const files = new Map([
    ['/leetsense-ambient.d.ts', buildLeetCodeAmbientTypes(userSource)],
    ['/main.ts', userSource],
  ]);
  const options: ts.CompilerOptions = {
    noEmit: true,
    strict: true,
    target: ts.ScriptTarget.ESNext,
  };
  const host = ts.createCompilerHost(options);
  host.fileExists = (fileName) =>
    files.has(fileName) || ts.sys.fileExists(fileName);
  host.readFile = (fileName) => files.get(fileName) ?? ts.sys.readFile(fileName);
  host.getSourceFile = (fileName, languageVersion) => {
    const source = files.get(fileName) ?? ts.sys.readFile(fileName);
    return source === undefined
      ? undefined
      : ts.createSourceFile(fileName, source, languageVersion, true);
  };

  return ts
    .getPreEmitDiagnostics(ts.createProgram([...files.keys()], options, host))
    .filter((diagnostic) => files.has(diagnostic.file?.fileName ?? ''))
    .map((diagnostic) => diagnostic.code);
}

describe('installTypeScriptDiagnostics', () => {
  it('forces error diagnostics, preserves page options, and restores the latest stock state', () => {
    const typescript = createDefaults({
      noSemanticValidation: true,
      noSyntaxValidation: true,
      onlyVisible: false,
    });
    const javascript = createDefaults({ noSyntaxValidation: true });

    const controller = installTypeScriptDiagnostics({
      typescriptDefaults: typescript.defaults,
      javascriptDefaults: javascript.defaults,
    });

    expect(typescript.getAppliedOptions()).toEqual({
      noSemanticValidation: false,
      noSyntaxValidation: false,
      noSuggestionDiagnostics: true,
      onlyVisible: false,
    });
    expect(javascript.getAppliedOptions()).toEqual({
      noSemanticValidation: false,
      noSyntaxValidation: false,
      noSuggestionDiagnostics: true,
    });

    typescript.defaults.setDiagnosticsOptions({
      noSemanticValidation: true,
      noSyntaxValidation: true,
      diagnosticCodesToIgnore: [6133],
    });
    expect(typescript.getAppliedOptions()).toEqual({
      noSemanticValidation: false,
      noSyntaxValidation: false,
      noSuggestionDiagnostics: true,
      diagnosticCodesToIgnore: [6133],
    });

    controller.dispose();

    expect(typescript.defaults.setDiagnosticsOptions).toBe(
      typescript.originalSetDiagnosticsOptions,
    );
    expect(typescript.getAppliedOptions()).toEqual({
      noSemanticValidation: true,
      noSyntaxValidation: true,
      diagnosticCodesToIgnore: [6133],
    });
    expect(javascript.defaults.setDiagnosticsOptions).toBe(
      javascript.originalSetDiagnosticsOptions,
    );
    expect(typescript.extraLibDisposables[0]?.dispose).toHaveBeenCalledOnce();
    expect(javascript.extraLibDisposables[0]?.dispose).toHaveBeenCalledOnce();
  });

  it('replaces ambient libraries only when their effective source changes', () => {
    const typescript = createDefaults({});
    const javascript = createDefaults({});
    const controller = installTypeScriptDiagnostics({
      typescriptDefaults: typescript.defaults,
      javascriptDefaults: javascript.defaults,
    });

    controller.refreshAmbientTypes('const answer = 42;');
    expect(typescript.defaults.addExtraLib).toHaveBeenCalledOnce();

    controller.refreshAmbientTypes('class ListNode {}');
    expect(typescript.defaults.addExtraLib).toHaveBeenCalledTimes(2);
    expect(typescript.extraLibDisposables[0]?.dispose).toHaveBeenCalledOnce();
    expect(typescript.defaults.addExtraLib).toHaveBeenLastCalledWith(
      expect.not.stringContaining('interface ListNode'),
      'file:///leetsense-typescript-ambient.d.ts',
    );
  });
});

describe('buildLeetCodeAmbientTypes', () => {
  it('provides LeetCode node types and constructors by default', () => {
    const source = buildLeetCodeAmbientTypes();

    expect(source).toContain('interface ListNode');
    expect(source).toContain('declare var ListNode');
    expect(source).toContain('interface TreeNode');
    expect(source).toContain('declare var TreeNode');
    expect(source).toContain('interface Node');
    expect(source).not.toContain('declare var Node');
    expect(source).toContain('neighbors: Node[]');
    expect(source).toContain('random: Node | null');
    expect(source).toContain('children: Node[]');
  });

  it('omits a type the user declares without treating template comments as declarations', () => {
    expect(buildLeetCodeAmbientTypes('class ListNode {}')).not.toContain(
      'ListNode',
    );
    expect(
      buildLeetCodeAmbientTypes(`
        /**
         * Definition for singly-linked list.
         * class ListNode {}
         */
        function solve() {}
      `),
    ).toContain('declare var ListNode');
  });

  it('type-checks judge nodes against the standard DOM library', () => {
    expect(
      compileWithAmbient(`
        const list = new ListNode();
        list.next = new ListNode(2);
        function inspect(node: Node) {
          return [node.val, node.children, node.random];
        }
      `),
    ).toEqual([]);
  });

  it('allows a user-provided ListNode class without duplicate identifiers', () => {
    expect(
      compileWithAmbient(`
        class ListNode {
          constructor(
            public val = 0,
            public next: ListNode | null = null,
          ) {}
        }
        const list = new ListNode(1);
      `),
    ).toEqual([]);
  });
});
