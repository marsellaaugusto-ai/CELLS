import { describe, expect, it } from 'vitest';
import { opensTabs } from './windowApart';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';

describe('opensTabs', () => {
  it('a tablet or a phone, also with a mouse or a pen', () => {
    expect(opensTabs({ coarse: true, userAgent: '', touchPoints: 5 })).toBe(true);
    expect(opensTabs({ coarse: false, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/140', touchPoints: 5 })).toBe(true);
    expect(opensTabs({ coarse: false, userAgent: MAC, touchPoints: 5 })).toBe(true);
  });
  it('a computer, also with a touch screen', () => {
    expect(opensTabs({ coarse: false, userAgent: MAC, touchPoints: 0 })).toBe(false);
    expect(opensTabs({ coarse: false, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', touchPoints: 10 })).toBe(false);
  });
});
