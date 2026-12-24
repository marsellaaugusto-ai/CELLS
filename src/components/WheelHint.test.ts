import { describe, expect, it } from 'vitest';
import { wheelZooms } from './WheelHint';

describe('wheelZooms', () => {
  it('zooms a chart only with Ctrl or ⌘ (a touchpad pinch sends Ctrl): the wheel alone scrolls', () => {
    expect(wheelZooms({ ctrlKey: false, metaKey: false })).toBe(false);
    expect(wheelZooms({ ctrlKey: true, metaKey: false })).toBe(true);
    expect(wheelZooms({ ctrlKey: false, metaKey: true })).toBe(true);
  });
});
