import { describe, expect, it } from 'vitest';

import { offsetAt, positionAt } from '../lib/engines/java/text-positions';

const text = 'class A {\r\n  String s = "é😀";\n}';

describe('Java text positions', () => {
  it('round-trips every UTF-16 offset that Monaco can address', () => {
    for (let offset = 0; offset <= text.length; offset += 1) {
      expect(offsetAt(text, positionAt(text, offset))).toBe(offset);
    }
  });

  it('clamps positions beyond the line or document', () => {
    expect(offsetAt(text, { line: 0, character: 99 })).toBe(text.indexOf('\n'));
    expect(offsetAt(text, { line: 99, character: 0 })).toBe(text.length);
  });
});
