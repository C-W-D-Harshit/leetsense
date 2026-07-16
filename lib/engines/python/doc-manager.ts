import type { Diagnostic } from 'vscode-languageserver-protocol';

import type { DiagnosticMarker, PositionParams } from '../../../utils/protocol';
import {
  PYTHON_PRELUDE,
  PYTHON_PRELUDE_LINE_COUNT,
  isPreludeRedeclarationDiagnostic,
} from './prelude';

export interface EngineRange {
  start: PositionParams;
  end: PositionParams;
}

export function createEngineDocument(editorText: string): string {
  return `${PYTHON_PRELUDE}${editorText}`;
}

export function toEnginePosition(position: PositionParams): PositionParams {
  return {
    line: position.line + PYTHON_PRELUDE_LINE_COUNT,
    character: position.character,
  };
}

export function toEditorPosition(
  position: PositionParams,
): PositionParams | null {
  if (position.line < PYTHON_PRELUDE_LINE_COUNT) return null;
  return {
    line: position.line - PYTHON_PRELUDE_LINE_COUNT,
    character: position.character,
  };
}

export function toEditorRange(range: EngineRange): EngineRange | null {
  const start = toEditorPosition(range.start);
  const end = toEditorPosition(range.end);
  if (!start || !end) return null;
  return { start, end };
}

export function diagnosticToMarker(
  diagnostic: Diagnostic,
): DiagnosticMarker | null {
  const message =
    typeof diagnostic.message === 'string'
      ? diagnostic.message
      : diagnostic.message.value;
  if (isPreludeRedeclarationDiagnostic(message)) return null;

  const range = toEditorRange(diagnostic.range);
  if (!range) return null;

  const severity =
    diagnostic.severity === 1 ||
    diagnostic.severity === 2 ||
    diagnostic.severity === 3 ||
    diagnostic.severity === 4
      ? diagnostic.severity
      : 3;
  const code =
    typeof diagnostic.code === 'string' || typeof diagnostic.code === 'number'
      ? String(diagnostic.code)
      : undefined;

  return {
    startLine: range.start.line,
    startCol: range.start.character,
    endLine: range.end.line,
    endCol: range.end.character,
    severity,
    message,
    ...(code ? { code } : {}),
  };
}
