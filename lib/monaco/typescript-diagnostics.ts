export interface Disposable {
  dispose(): void;
}

export interface TypeScriptDiagnosticsOptions {
  noSemanticValidation?: boolean;
  noSyntaxValidation?: boolean;
  noSuggestionDiagnostics?: boolean;
  [key: string]: unknown;
}

export interface TypeScriptLanguageDefaults {
  getDiagnosticsOptions(): TypeScriptDiagnosticsOptions;
  setDiagnosticsOptions(options: TypeScriptDiagnosticsOptions): void;
  addExtraLib(content: string, filePath?: string): Disposable;
}

export interface TypeScriptLanguageApi {
  typescriptDefaults: TypeScriptLanguageDefaults;
  javascriptDefaults: TypeScriptLanguageDefaults;
}

export interface TypeScriptDiagnosticsController extends Disposable {
  refreshAmbientTypes(userSource?: string): void;
}

const FORCED_DIAGNOSTICS_OPTIONS: TypeScriptDiagnosticsOptions = {
  noSemanticValidation: false,
  noSyntaxValidation: false,
  noSuggestionDiagnostics: true,
};

const AMBIENT_LIBRARIES = [
  {
    key: 'typescript',
    path: 'file:///leetsense-typescript-ambient.d.ts',
  },
  {
    key: 'javascript',
    path: 'file:///leetsense-javascript-ambient.d.ts',
  },
] as const;

interface DefaultsInstallation {
  defaults: TypeScriptLanguageDefaults;
  originalSetDiagnosticsOptions: TypeScriptLanguageDefaults['setDiagnosticsOptions'];
  wrappedSetDiagnosticsOptions: TypeScriptLanguageDefaults['setDiagnosticsOptions'];
  getLatestPageOptions(): TypeScriptDiagnosticsOptions;
  extraLib?: Disposable;
  path: string;
}

export function installTypeScriptDiagnostics(
  api: TypeScriptLanguageApi,
): TypeScriptDiagnosticsController {
  const defaultsByKey = {
    typescript: api.typescriptDefaults,
    javascript: api.javascriptDefaults,
  };
  const installations = AMBIENT_LIBRARIES.map(({ key, path }) =>
    installDefaults(defaultsByKey[key], path),
  );
  let ambientSource: string | undefined;
  let disposed = false;

  function refreshAmbientTypes(userSource = ''): void {
    if (disposed) return;
    const nextAmbientSource = buildLeetCodeAmbientTypes(userSource);
    if (nextAmbientSource === ambientSource) return;
    ambientSource = nextAmbientSource;

    for (const installation of installations) {
      installation.extraLib?.dispose();
      installation.extraLib = installation.defaults.addExtraLib(
        nextAmbientSource,
        installation.path,
      );
    }
  }

  refreshAmbientTypes();

  return {
    refreshAmbientTypes,
    dispose() {
      if (disposed) return;
      disposed = true;

      for (const installation of installations) {
        installation.extraLib?.dispose();
        if (
          installation.defaults.setDiagnosticsOptions ===
          installation.wrappedSetDiagnosticsOptions
        ) {
          installation.defaults.setDiagnosticsOptions =
            installation.originalSetDiagnosticsOptions;
        }
        installation.originalSetDiagnosticsOptions.call(
          installation.defaults,
          installation.getLatestPageOptions(),
        );
      }
    },
  };
}

function installDefaults(
  defaults: TypeScriptLanguageDefaults,
  path: string,
): DefaultsInstallation {
  const originalSetDiagnosticsOptions = defaults.setDiagnosticsOptions;
  let latestPageOptions = cloneOptions(defaults.getDiagnosticsOptions());

  function wrappedSetDiagnosticsOptions(
    options: TypeScriptDiagnosticsOptions,
  ): void {
    latestPageOptions = cloneOptions(options);
    originalSetDiagnosticsOptions.call(defaults, forceDiagnostics(options));
  }

  defaults.setDiagnosticsOptions = wrappedSetDiagnosticsOptions;
  originalSetDiagnosticsOptions.call(
    defaults,
    forceDiagnostics(latestPageOptions),
  );

  return {
    defaults,
    originalSetDiagnosticsOptions,
    wrappedSetDiagnosticsOptions,
    getLatestPageOptions: () => cloneOptions(latestPageOptions),
    path,
  };
}

function forceDiagnostics(
  options: TypeScriptDiagnosticsOptions,
): TypeScriptDiagnosticsOptions {
  return {
    ...options,
    ...FORCED_DIAGNOSTICS_OPTIONS,
  };
}

function cloneOptions(
  options: TypeScriptDiagnosticsOptions,
): TypeScriptDiagnosticsOptions {
  return { ...options };
}

export function buildLeetCodeAmbientTypes(userSource = ''): string {
  const sourceWithoutComments = stripComments(userSource);
  const declarations = [
    ambientDeclaration(
      'ListNode',
      `interface ListNode {
  val: number;
  next: ListNode | null;
}`,
      `declare var ListNode: {
  new (val?: number, next?: ListNode | null): ListNode;
};`,
      sourceWithoutComments,
    ),
    ambientDeclaration(
      'TreeNode',
      `interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}`,
      `declare var TreeNode: {
  new (
    val?: number,
    left?: TreeNode | null,
    right?: TreeNode | null,
  ): TreeNode;
};`,
      sourceWithoutComments,
    ),
    ambientDeclaration(
      'Node',
      `interface Node {
  val: number;
  neighbors: Node[];
  next: Node | null;
  random: Node | null;
  children: Node[];
  left: Node | null;
  right: Node | null;
}`,
      undefined,
      sourceWithoutComments,
    ),
  ].filter((declaration): declaration is string => declaration !== undefined);

  return `${declarations.join('\n\n')}\n`;
}

function ambientDeclaration(
  name: string,
  typeDeclaration: string,
  valueDeclaration: string | undefined,
  userSource: string,
): string | undefined {
  if (hasDeclaration(userSource, ['class', 'interface', 'type', 'enum'], name)) {
    return undefined;
  }

  if (
    hasDeclaration(
      userSource,
      ['class', 'function', 'const', 'let', 'var', 'enum'],
      name,
    )
  ) {
    return typeDeclaration;
  }

  return valueDeclaration
    ? `${typeDeclaration}\n${valueDeclaration}`
    : typeDeclaration;
}

function hasDeclaration(
  source: string,
  keywords: string[],
  name: string,
): boolean {
  return new RegExp(`\\b(?:${keywords.join('|')})\\s+${name}\\b`).test(source);
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}
