import type {
  CompletionResult,
  DiagnosticSeverity,
  HoverResult,
  PositionParams,
  SignatureHelpResult,
} from '../../../utils/protocol';
import { offsetAt, positionAt } from './text-positions.ts';

interface JavaEngineExports {
  loadClassLibrary(archive: Int8Array): void;
  diagnostics(text: string): string;
  completion(text: string, offset: number): string;
  hover(text: string, offset: number): string;
  signatureHelp(text: string, offset: number): string;
}

export interface JavaEngineRuntime {
  load(wasm: string | BufferSource): Promise<{ exports: JavaEngineExports }>;
}

interface OffsetDiagnostic {
  start: number;
  end: number;
  severity: DiagnosticSeverity;
  message: string;
}

export interface JavaEngineResults {
  completion: CompletionResult;
  hover: HoverResult;
  signatureHelp: SignatureHelpResult;
}

export type JavaFeature = keyof JavaEngineResults;

export function createJavaEngine(
  exports: JavaEngineExports,
  classLibrary: ArrayBuffer,
) {
  exports.loadClassLibrary(new Int8Array(classLibrary));
  return {
    diagnostics(text: string) {
      const diagnostics = JSON.parse(
        exports.diagnostics(text),
      ) as OffsetDiagnostic[];
      return diagnostics.map(({ start, end, severity, message }) => ({
        range: { start: positionAt(text, start), end: positionAt(text, end) },
        severity,
        message,
      }));
    },
    feature<F extends JavaFeature>(
      method: F,
      text: string,
      position: PositionParams,
    ): JavaEngineResults[F] {
      return JSON.parse(
        exports[method](text, offsetAt(text, position)),
      ) as JavaEngineResults[F];
    },
  };
}

export type JavaEngine = ReturnType<typeof createJavaEngine>;
export type JavaDiagnostic = ReturnType<JavaEngine['diagnostics']>[number];
