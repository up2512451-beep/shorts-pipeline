import { describe, it, expect } from 'vitest';
import { formatValue } from './format';

describe('formatValue', () => {
  it('shows whole numbers without decimals', () => { expect(formatValue(13)).toBe('13'); });
  it('keeps two decimals for fractions', () => { expect(formatValue(0.64)).toBe('0.64'); });
});
