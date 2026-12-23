import type { PositionParams } from '../../../utils/protocol';

export function offsetAt(text: string, position: PositionParams): number {
  let lineStart = 0;
  for (let line = 0; line < position.line; line += 1) {
    const newline = text.indexOf('\n', lineStart);
    if (newline < 0) return text.length;
    lineStart = newline + 1;
  }
  const newline = text.indexOf('\n', lineStart);
  const lineEnd = newline < 0 ? text.length : newline;
  return Math.min(lineStart + position.character, lineEnd);
}

export function positionAt(text: string, offset: number): PositionParams {
  const before = text.slice(0, offset);
  return {
    line: before.split('\n').length - 1,
    character: before.length - (before.lastIndexOf('\n') + 1),
  };
}
