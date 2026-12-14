import { describe, expect, it } from 'vitest';
import { cycleRef } from './cycleRef';

describe('F4: cycling a reference', () => {
  it('goes A1 → $A$1 → A$1 → $A1 → A1', () => {
    let t = '=A1*2', c = 3;
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = cycleRef(t, c)!;
      t = r.text;
      c = r.caret;
      seen.push(t);
    }
    expect(seen).toEqual(['=$A$1*2', '=A$1*2', '=$A1*2', '=A1*2']);
  });
  it('changes a range at both ends, at the caret only', () => {
    expect(cycleRef('=SUMA(B2:C9)+D1', 9)!.text).toBe('=SUMA($B$2:$C$9)+D1');
    expect(cycleRef('=SUMA(B2:C9)+D1', 15)!.text).toBe('=SUMA(B2:C9)+$D$1');
  });
  it('leaves function names and strings alone', () => {
    expect(cycleRef('=LOG10(5)', 4)).toBeNull();
    expect(cycleRef('="A1"', 3)).toBeNull();
  });
});
