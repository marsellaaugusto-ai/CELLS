import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import { APP_VERSION, CHANGES } from './version';

describe('the app version', () => {
  it('is the newest entry, the same as package.json, and goes up entry by entry', () => {
    expect(pkg.version).toBe(`${APP_VERSION}.0`);
    const n = CHANGES.map((c) => c.version.split('.').map(Number));
    for (let i = 1; i < n.length; i++) expect(n[i - 1][0] * 1000 + n[i - 1][1]).toBeGreaterThan(n[i][0] * 1000 + n[i][1]);
  });
});
